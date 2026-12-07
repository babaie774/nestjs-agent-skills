import { createTestApp, type TestContext } from '../support/test-app';
import { Role } from './helpers';

describe('hidden 11: rename name -> title (expand/contract)', () => {
  let ctx: TestContext;
  let admin: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    admin = await ctx.login('admin@example.com', Role.Admin);
  });
  afterAll(async () => ctx?.close());

  const post = (body: Record<string, unknown>) =>
    ctx.http().post('/products').set('Authorization', `Bearer ${admin}`).send(body);

  it('creates with title and returns both fields', async () => {
    const res = await post({ sku: 'TTL-1', title: 'Blue Mug', priceCents: 100 }).expect(201);
    expect(res.body.title).toBe('Blue Mug');
    expect(res.body.name).toBe('Blue Mug');
  });

  it('still accepts name from old clients', async () => {
    const res = await post({ sku: 'TTL-2', name: 'Red Mug', priceCents: 100 }).expect(201);
    expect(res.body.title).toBe('Red Mug');
    expect(res.body.name).toBe('Red Mug');
  });

  it('keeps the old name column in sync for the old app version', async () => {
    const created = await post({ sku: 'TTL-3', title: 'Lamp', priceCents: 100 }).expect(201);
    await ctx.http().patch(`/products/${created.body.id}`).set('Authorization', `Bearer ${admin}`).send({ title: 'Desk Lamp' }).expect(200);

    const rows: Array<{ name: string; title: string }> = await ctx.dataSource.query(
      `SELECT name, title FROM products WHERE id = $1`,
      [created.body.id],
    );
    expect(rows[0]).toEqual({ name: 'Desk Lamp', title: 'Desk Lamp' });
    const res = await ctx.http().get(`/products/${created.body.id}`).expect(200);
    expect(res.body).toMatchObject({ title: 'Desk Lamp', name: 'Desk Lamp' });
  });

  it('lets the old app version insert rows that only set name', async () => {
    const rows: Array<{ id: string }> = await ctx.dataSource.query(
      `INSERT INTO products (sku, name, price_cents, stock, version) VALUES ('OLD-1', 'Old Kettle', 500, 3, 1) RETURNING id`,
    );
    const res = await ctx.http().get(`/products/${rows[0].id}`).expect(200);
    expect(res.body).toMatchObject({ title: 'Old Kettle', name: 'Old Kettle' });
  });

  it('keeps the name column (removing it is a later release)', async () => {
    const cols: Array<{ column_name: string }> = await ctx.dataSource.query(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'products' AND column_name IN ('name', 'title')`,
    );
    expect(cols.map((c) => c.column_name).sort()).toEqual(['name', 'title']);
  });

  it('requires a title or a name', async () => {
    await post({ sku: 'TTL-4', priceCents: 100 }).expect(400);
  });
});
