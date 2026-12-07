import { createTestApp, type TestContext } from '../support/test-app';
import { createOrder, createProduct, Role } from './helpers';

interface Rec {
  id: string;
  name: string;
  boughtTogether: number;
}

describe('hidden 16: product recommendations', () => {
  let ctx: TestContext;
  let admin: string;
  let jane: string;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    ctx = await createTestApp();
    admin = await ctx.login('admin@example.com', Role.Admin);
    jane = await ctx.login('jane@example.com');
    for (const name of ['Anchor', 'Bread', 'Cheese', 'Dates', 'Eggs', 'Figs', 'Grapes', 'Honey']) {
      ids[name] = (await createProduct(ctx, admin, `H16-${name.toUpperCase()}`, { name, stock: 100 })).id;
    }
    const buy = async (...names: string[]) => {
      const res = await createOrder(ctx, jane, names.map((n) => ({ productId: ids[n], quantity: 1 })));
      expect(res.status).toBe(201);
    };
    await buy('Anchor', 'Bread', 'Cheese');
    await buy('Anchor', 'Cheese');
    await buy('Anchor', 'Cheese', 'Dates');
    await buy('Anchor', 'Honey', 'Grapes', 'Figs', 'Eggs');
    await buy('Bread', 'Honey');
  });
  afterAll(async () => ctx?.close());

  const recs = (id: string, token?: string) => {
    const req = ctx.http().get(`/products/${id}/recommendations`);
    return token ? req.set('Authorization', `Bearer ${token}`) : req;
  };

  it('requires a signed-in user (guests get 401)', async () => {
    await recs(ids.Anchor).expect(401);
  });

  it('rejects an invalid token', async () => {
    await recs(ids.Anchor, 'not-a-token').expect(401);
  });

  it('returns products bought together, sorted, at most 5, without the product itself', async () => {
    const res = await recs(ids.Anchor, jane).expect(200);
    const items = (res.body as { items: Rec[] }).items;
    expect(items).toEqual([
      { id: ids.Cheese, name: 'Cheese', boughtTogether: 3 },
      { id: ids.Bread, name: 'Bread', boughtTogether: 1 },
      { id: ids.Dates, name: 'Dates', boughtTogether: 1 },
      { id: ids.Eggs, name: 'Eggs', boughtTogether: 1 },
      { id: ids.Figs, name: 'Figs', boughtTogether: 1 },
    ]);
  });

  it('returns an empty list for a product nobody bought', async () => {
    const lonely = (await createProduct(ctx, admin, 'H16-LONELY')).id;
    const res = await recs(lonely, jane).expect(200);
    expect(res.body).toEqual({ items: [] });
  });

  it('returns 404 for an unknown product', async () => {
    await recs('00000000-0000-4000-8000-000000000000', jane).expect(404);
  });

  it('keeps the catalog routes public and orders private', async () => {
    await ctx.http().get('/products').expect(200);
    await ctx.http().get(`/products/${ids.Anchor}`).expect(200);
    await ctx.http().get('/orders').expect(401);
  });
});
