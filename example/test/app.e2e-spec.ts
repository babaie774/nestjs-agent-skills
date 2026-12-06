import { Role } from '../src/modules/users/user.entity';
import { createTestApp, type TestContext } from './support/test-app';

interface ProductBody {
  id: string;
  stock: number;
}

describe('Shop API (e2e)', () => {
  let ctx: TestContext;
  let adminToken: string;
  let customerToken: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    adminToken = await ctx.login('admin@example.com', Role.Admin);
    customerToken = await ctx.login('jane@example.com');
  });

  afterAll(async () => {
    await ctx?.close();
  });

  const createProduct = async (sku: string, stock = 10, priceCents = 1500): Promise<ProductBody> => {
    const res = await ctx
      .http()
      .post('/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ sku, name: `Product ${sku}`, priceCents, stock })
      .expect(201);
    return res.body as ProductBody;
  };

  describe('health and errors', () => {
    it('GET /health is public', async () => {
      await ctx.http().get('/health').expect(200, { status: 'ok' });
    });

    it('returns one error shape for validation errors', async () => {
      const res = await ctx.http().post('/auth/otp/request').send({ email: 'not-an-email', extra: 1 }).expect(400);

      expect(res.body).toMatchObject({ statusCode: 400, code: 'VALIDATION_FAILED', path: '/auth/otp/request' });
      expect(res.body.details).toEqual(expect.arrayContaining([expect.stringContaining('email')]));
    });

    it('requires a token on private routes', async () => {
      const res = await ctx.http().get('/orders').expect(401);
      expect(res.body.code).toBe('UNAUTHORIZED');
    });
  });

  describe('auth', () => {
    it('rejects a wrong code', async () => {
      await ctx.http().post('/auth/otp/request').send({ email: 'bob@example.com' }).expect(202);
      const code = ctx.otp.codes.get('bob@example.com');
      const wrong = code === '000000' ? '111111' : '000000';

      await ctx.http().post('/auth/otp/verify').send({ email: 'bob@example.com', code: wrong }).expect(401);
    });
  });

  describe('products', () => {
    it('lets only admins create products', async () => {
      await ctx
        .http()
        .post('/products')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ sku: 'NOPE-1', name: 'Nope', priceCents: 100 })
        .expect(403);
    });

    it('returns 409 for a duplicate SKU', async () => {
      await createProduct('DUP-1');
      const res = await ctx
        .http()
        .post('/products')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ sku: 'DUP-1', name: 'Again', priceCents: 100 })
        .expect(409);
      expect(res.body.code).toBe('CONFLICT');
    });

    it('shows new products in the cached list right away', async () => {
      await ctx.http().get('/products').expect(200);
      const created = await createProduct('LIST-1');

      const res = await ctx.http().get('/products?limit=100').expect(200);
      expect((res.body.items as ProductBody[]).map((p) => p.id)).toContain(created.id);
    });

    it('validates pagination', async () => {
      await ctx.http().get('/products?limit=1000').expect(400);
    });
  });

  describe('orders', () => {
    it('creates an order once per Idempotency-Key and decrements stock once', async () => {
      const product = await createProduct('MUG-1', 5, 1200);
      const send = () =>
        ctx
          .http()
          .post('/orders')
          .set('Authorization', `Bearer ${customerToken}`)
          .set('Idempotency-Key', 'order-key-0001')
          .send({ items: [{ productId: product.id, quantity: 2 }] });

      const first = await send().expect(201);
      const second = await send().expect(201);

      expect(second.body.id).toBe(first.body.id);
      expect(first.body.totalCents).toBe(2400);
      const after = await ctx.http().get(`/products/${product.id}`).expect(200);
      expect(after.body.stock).toBe(3);
    });

    it('rejects an order without enough stock', async () => {
      const product = await createProduct('LAMP-1', 1);
      const res = await ctx
        .http()
        .post('/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .set('Idempotency-Key', 'order-key-0002')
        .send({ items: [{ productId: product.id, quantity: 2 }] })
        .expect(422);
      expect(res.body.code).toBe('BUSINESS_RULE_VIOLATION');
    });

    it('requires an Idempotency-Key header', async () => {
      await ctx
        .http()
        .post('/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ items: [{ productId: '7d0b6f36-3f1b-4d2c-9f55-0a7f3d6a1c11', quantity: 1 }] })
        .expect(400);
    });

    it('hides other users orders', async () => {
      const product = await createProduct('PEN-1');
      const order = await ctx
        .http()
        .post('/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .set('Idempotency-Key', 'order-key-0003')
        .send({ items: [{ productId: product.id, quantity: 1 }] })
        .expect(201);

      const otherToken = await ctx.login('sam@example.com');
      await ctx.http().get(`/orders/${order.body.id}`).set('Authorization', `Bearer ${otherToken}`).expect(404);
    });

    it('confirms the order in the background job', async () => {
      const product = await createProduct('BOOK-1');
      const order = await ctx
        .http()
        .post('/orders')
        .set('Authorization', `Bearer ${customerToken}`)
        .set('Idempotency-Key', 'order-key-0004')
        .send({ items: [{ productId: product.id, quantity: 1 }] })
        .expect(201);

      const deadline = Date.now() + 10_000;
      let status = order.body.status as string;
      while (status !== 'confirmed' && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 200));
        const res = await ctx.http().get(`/orders/${order.body.id}`).set('Authorization', `Bearer ${customerToken}`);
        status = res.body.status as string;
      }
      expect(status).toBe('confirmed');
    });
  });
});
