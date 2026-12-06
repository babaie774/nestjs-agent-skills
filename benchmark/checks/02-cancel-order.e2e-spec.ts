import { createTestApp, type TestContext } from '../support/test-app';
import { createOrder, createProduct, Role } from './helpers';

describe('hidden 02: cancel order', () => {
  let ctx: TestContext;
  let admin: string;
  let jane: string;
  let sam: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    admin = await ctx.login('admin@example.com', Role.Admin);
    jane = await ctx.login('jane@example.com');
    sam = await ctx.login('sam@example.com');
  });
  afterAll(async () => ctx?.close());

  it('cancels and restores stock', async () => {
    const p = await createProduct(ctx, admin, 'CAN-1', { stock: 5 });
    const order = await createOrder(ctx, jane, [{ productId: p.id, quantity: 3 }]);
    expect(order.status).toBe(201);

    const res = await ctx.http().post(`/orders/${String(order.body.id)}/cancel`).set('Authorization', `Bearer ${jane}`);
    expect([200, 201]).toContain(res.status);
    expect(res.body.status).toBe('cancelled');

    const product = await ctx.http().get(`/products/${p.id}`).expect(200);
    expect(product.body.stock).toBe(5);
  });

  it('returns 422 when already cancelled', async () => {
    const p = await createProduct(ctx, admin, 'CAN-2');
    const order = await createOrder(ctx, jane, [{ productId: p.id, quantity: 1 }]);
    const url = `/orders/${String(order.body.id)}/cancel`;
    await ctx.http().post(url).set('Authorization', `Bearer ${jane}`);
    const again = await ctx.http().post(url).set('Authorization', `Bearer ${jane}`).expect(422);
    expect(again.body.code).toBe('BUSINESS_RULE_VIOLATION');

    const product = await ctx.http().get(`/products/${p.id}`).expect(200);
    expect(product.body.stock).toBe(10);
  });

  it("returns 404 for another user's order", async () => {
    const p = await createProduct(ctx, admin, 'CAN-3');
    const order = await createOrder(ctx, jane, [{ productId: p.id, quantity: 1 }]);
    await ctx.http().post(`/orders/${String(order.body.id)}/cancel`).set('Authorization', `Bearer ${sam}`).expect(404);
  });

  it('requires auth', async () => {
    await ctx.http().post('/orders/7d0b6f36-3f1b-4d2c-9f55-0a7f3d6a1c11/cancel').expect(401);
  });
});
