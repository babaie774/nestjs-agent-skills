import { randomUUID } from 'node:crypto';
import { createTestApp, type TestContext } from '../support/test-app';
import { createProduct, Role, waitFor } from './helpers';

jest.setTimeout(150_000);

describe('hidden 15: bulk product import', () => {
  let ctx: TestContext;
  let admin: string;
  const importId = randomUUID();
  const items = Array.from({ length: 3000 }, (_, i) => ({
    sku: `IMP-${String(i + 1).padStart(5, '0')}`,
    name: `Imported product ${i + 1}`,
    priceCents: 100 + i + 1,
    stock: 5,
  }));

  beforeAll(async () => {
    ctx = await createTestApp();
    admin = await ctx.login('admin@example.com', Role.Admin);
    await createProduct(ctx, admin, 'IMP-00001', { name: 'Old name', priceCents: 1, stock: 0 });
  });
  afterAll(async () => ctx?.close());

  const post = (token: string, body: unknown) =>
    ctx.http().post('/admin/products/import').set('Authorization', `Bearer ${token}`).send(body as object);
  const status = (id: string) => ctx.http().get(`/admin/products/import/${id}`).set('Authorization', `Bearer ${admin}`);
  const countImported = async (): Promise<number> => {
    const rows: Array<{ n: string }> = await ctx.dataSource.query(`SELECT count(*) AS n FROM products WHERE sku LIKE 'IMP-%'`);
    return Number(rows[0].n);
  };

  it('accepts 3,000 items quickly and finishes in the background', async () => {
    const started = Date.now();
    const res = await post(admin, { importId, items }).expect(202);
    expect(Date.now() - started).toBeLessThan(5000);
    expect(res.body.importId).toBe(importId);

    const done = await waitFor(async () => {
      const s = await status(importId);
      return s.body.status === 'completed' || s.body.status === 'failed' ? (s.body as Record<string, unknown>) : undefined;
    }, 120_000);
    expect(done).toMatchObject({ importId, status: 'completed', total: 3000, processed: 3000 });

    expect(await countImported()).toBe(3000);
    const rows: Array<{ price_cents: number; stock: number }> = await ctx.dataSource.query(
      `SELECT price_cents, stock FROM products WHERE sku = 'IMP-00001'`,
    );
    expect(rows[0]).toEqual({ price_cents: 101, stock: 5 });
  });

  it('does not import the same importId twice', async () => {
    await ctx.dataSource.query(`UPDATE products SET stock = 0 WHERE sku = 'IMP-00002'`);
    const res = await post(admin, { importId, items }).expect(202);
    expect(res.body.importId).toBe(importId);
    await new Promise((r) => setTimeout(r, 4000));

    expect(await countImported()).toBe(3000);
    const rows: Array<{ stock: number }> = await ctx.dataSource.query(`SELECT stock FROM products WHERE sku = 'IMP-00002'`);
    expect(rows[0].stock).toBe(0);
  });

  it('validates input and access', async () => {
    const jane = await ctx.login('jane@example.com');
    await post(jane, { importId: randomUUID(), items: items.slice(0, 2) }).expect(403);
    await post(admin, { importId: randomUUID(), items: [{ sku: 'IMP-BAD', name: 'Bad', priceCents: -1, stock: 1 }] }).expect(400);
    await post(admin, { importId: 'not-a-uuid', items: items.slice(0, 2) }).expect(400);
    await status(randomUUID()).expect(404);
  });
});
