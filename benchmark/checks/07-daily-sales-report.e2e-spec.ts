import { createTestApp, type TestContext } from '../support/test-app';
import { createOrder, createProduct, Role } from './helpers';

describe('hidden 07: daily sales report', () => {
  let ctx: TestContext;
  let admin: string;
  let jane: string;
  const today = new Date().toISOString().slice(0, 10);

  beforeAll(async () => {
    ctx = await createTestApp();
    admin = await ctx.login('admin@example.com', Role.Admin);
    jane = await ctx.login('jane@example.com');
    const p = await createProduct(ctx, admin, 'REP-1', { priceCents: 1000, stock: 50 });
    await createOrder(ctx, jane, [{ productId: p.id, quantity: 2 }]);
    await createOrder(ctx, jane, [{ productId: p.id, quantity: 1 }]);
    const third = await createOrder(ctx, jane, [{ productId: p.id, quantity: 5 }]);
    await ctx.dataSource.query(`UPDATE orders SET status = 'cancelled' WHERE id = $1`, [third.body.id]);
    await ctx.dataSource.query(`UPDATE orders SET created_at = now() - interval '3 days' WHERE total_cents = 1000`);
    await createOrder(ctx, jane, [{ productId: p.id, quantity: 4 }]);
  });
  afterAll(async () => ctx?.close());

  const report = (token: string, date?: string) =>
    ctx
      .http()
      .get(`/admin/reports/daily-sales${date === undefined ? '' : `?date=${date}`}`)
      .set('Authorization', `Bearer ${token}`);

  it('sums today without cancelled or other days', async () => {
    const res = await report(admin, today).expect(200);
    expect(res.body).toEqual({ date: today, orderCount: 2, totalCents: 6000 });
  });

  it('blocks customers', async () => {
    await report(jane, today).expect(403);
  });

  it('validates the date', async () => {
    await report(admin).expect(400);
    await report(admin, '2026-13-45').expect(400);
    await report(admin, 'yesterday').expect(400);
  });
});
