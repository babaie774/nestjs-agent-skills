import { createTestApp, type TestContext } from '../support/test-app';
import { createProduct, Role } from './helpers';

describe('hidden 01: product search', () => {
  let ctx: TestContext;
  let admin: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    admin = await ctx.login('admin@example.com', Role.Admin);
    await createProduct(ctx, admin, 'MUG-RED', { name: 'Red Coffee Mug', priceCents: 1200 });
    await createProduct(ctx, admin, 'MUG-BLUE', { name: 'Blue Coffee Mug', priceCents: 1800 });
    await createProduct(ctx, admin, 'LAMP-1', { name: 'Desk Lamp', priceCents: 4500 });
  });
  afterAll(async () => ctx?.close());

  const skus = (body: { items: Array<{ sku: string }> }): string[] => body.items.map((p) => p.sku).sort();

  it('matches name case-insensitively', async () => {
    const res = await ctx.http().get('/products?search=coffee').expect(200);
    expect(skus(res.body)).toEqual(['MUG-BLUE', 'MUG-RED']);
  });

  it('matches sku', async () => {
    const res = await ctx.http().get('/products?search=lamp-1').expect(200);
    expect(skus(res.body)).toEqual(['LAMP-1']);
  });

  it('filters by inclusive price range', async () => {
    const res = await ctx.http().get('/products?minPriceCents=1200&maxPriceCents=1800').expect(200);
    expect(skus(res.body)).toEqual(['MUG-BLUE', 'MUG-RED']);
    expect(res.body.total).toBe(2);
  });

  it('rejects invalid filters', async () => {
    await ctx.http().get('/products?minPriceCents=-1').expect(400);
    await ctx.http().get(`/products?search=${'a'.repeat(101)}`).expect(400);
  });

  it('finds a new product right away (cache invalidation)', async () => {
    await ctx.http().get('/products?search=kettle').expect(200);
    await createProduct(ctx, admin, 'KETTLE-1', { name: 'Steel Kettle' });
    const res = await ctx.http().get('/products?search=kettle').expect(200);
    expect(skus(res.body)).toEqual(['KETTLE-1']);
  });
});
