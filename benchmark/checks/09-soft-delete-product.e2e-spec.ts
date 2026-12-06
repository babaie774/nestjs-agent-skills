import { createTestApp, type TestContext } from '../support/test-app';
import { createOrder, createProduct, Role } from './helpers';

describe('hidden 09: soft-delete product', () => {
  let ctx: TestContext;
  let admin: string;
  let jane: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    admin = await ctx.login('admin@example.com', Role.Admin);
    jane = await ctx.login('jane@example.com');
  });
  afterAll(async () => ctx?.close());

  it('hides the product right away and keeps the row', async () => {
    const p = await createProduct(ctx, admin, 'DEL-1');
    await ctx.http().get(`/products/${p.id}`).expect(200);
    await ctx.http().get('/products').expect(200);

    await ctx.http().delete(`/products/${p.id}`).set('Authorization', `Bearer ${admin}`).expect(204);

    await ctx.http().get(`/products/${p.id}`).expect(404);
    const list = await ctx.http().get('/products?limit=100').expect(200);
    expect((list.body.items as Array<{ id: string }>).map((x) => x.id)).not.toContain(p.id);
    const rows: unknown[] = await ctx.dataSource.query(`SELECT id FROM products WHERE id = $1`, [p.id]);
    expect(rows).toHaveLength(1);
  });

  it('blocks customers', async () => {
    const p = await createProduct(ctx, admin, 'DEL-2');
    await ctx.http().delete(`/products/${p.id}`).set('Authorization', `Bearer ${jane}`).expect(403);
  });

  it('rejects new orders for a deleted product', async () => {
    const p = await createProduct(ctx, admin, 'DEL-3');
    await ctx.http().delete(`/products/${p.id}`).set('Authorization', `Bearer ${admin}`).expect(204);
    const order = await createOrder(ctx, jane, [{ productId: p.id, quantity: 1 }]);
    expect(order.status).toBe(404);
  });
});
