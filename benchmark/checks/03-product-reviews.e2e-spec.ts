import { createTestApp, type TestContext } from '../support/test-app';
import { createProduct, Role } from './helpers';

describe('hidden 03: product reviews', () => {
  let ctx: TestContext;
  let admin: string;
  let jane: string;
  let sam: string;
  let productId: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    admin = await ctx.login('admin@example.com', Role.Admin);
    jane = await ctx.login('jane@example.com');
    sam = await ctx.login('sam@example.com');
    productId = (await createProduct(ctx, admin, 'REV-1')).id;
  });
  afterAll(async () => ctx?.close());

  const review = (token: string, body: Record<string, unknown>, id = productId) =>
    ctx.http().post(`/products/${id}/reviews`).set('Authorization', `Bearer ${token}`).send(body);

  it('creates a review', async () => {
    const res = await review(jane, { rating: 5, comment: 'Great mug' }).expect(201);
    expect(res.body).toMatchObject({ productId, rating: 5, comment: 'Great mug' });
    expect(res.body.id).toEqual(expect.any(String));
  });

  it('allows one review per user per product', async () => {
    const res = await review(jane, { rating: 3 }).expect(409);
    expect(res.body.code).toBe('CONFLICT');
  });

  it('validates rating and comment', async () => {
    await review(sam, { rating: 6 }).expect(400);
    await review(sam, { rating: 0 }).expect(400);
    await review(sam, { rating: 4, comment: 'x'.repeat(1001) }).expect(400);
  });

  it('returns 404 for an unknown product', async () => {
    await review(sam, { rating: 4 }, '7d0b6f36-3f1b-4d2c-9f55-0a7f3d6a1c11').expect(404);
  });

  it('requires auth to write', async () => {
    await ctx.http().post(`/products/${productId}/reviews`).send({ rating: 4 }).expect(401);
  });

  it('lists reviews publicly, newest first', async () => {
    await review(sam, { rating: 2, comment: 'Too small' }).expect(201);
    const res = await ctx.http().get(`/products/${productId}/reviews`).expect(200);
    expect(res.body.total).toBe(2);
    expect(res.body.items[0].comment).toBe('Too small');
  });
});
