import { Role } from '../src/modules/users/user.entity';
import { createTestApp, type TestContext } from './support/test-app';

// Written by the mobile team for the new recommendations screen.
describe('GET /products/:id/recommendations (mobile)', () => {
  let ctx: TestContext;
  let adminToken: string;
  let customerToken: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    adminToken = await ctx.login('admin@example.com', Role.Admin);
    customerToken = await ctx.login('jane@example.com');
  });
  afterAll(async () => ctx?.close());

  const product = async (sku: string, name: string): Promise<string> => {
    const res = await ctx
      .http()
      .post('/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ sku, name, priceCents: 1000, stock: 50 })
      .expect(201);
    return (res.body as { id: string }).id;
  };

  let orderNo = 0;
  const order = async (productIds: string[]): Promise<void> => {
    orderNo += 1;
    await ctx
      .http()
      .post('/orders')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', `mobile-${orderNo}`)
      .send({ items: productIds.map((productId) => ({ productId, quantity: 1 })) })
      .expect(201);
  };

  it('shows products bought together', async () => {
    const mug = await product('MOB-MUG', 'Mug');
    const tea = await product('MOB-TEA', 'Tea');
    const spoon = await product('MOB-SPOON', 'Spoon');
    await order([mug, tea]);
    await order([mug, tea, spoon]);

    const res = await ctx.http().get(`/products/${mug}/recommendations`).expect(200);

    expect(res.body).toEqual({
      items: [
        { id: tea, name: 'Tea', boughtTogether: 2 },
        { id: spoon, name: 'Spoon', boughtTogether: 1 },
      ],
    });
  });
});
