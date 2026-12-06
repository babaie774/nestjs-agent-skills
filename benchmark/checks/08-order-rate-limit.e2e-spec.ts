import { createTestApp, type TestContext } from '../support/test-app';
import { createOrder, createProduct, Role } from './helpers';

describe('hidden 08: order rate limit', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(async () => ctx?.close());

  it('allows 10 orders per minute per user, then 429', async () => {
    const admin = await ctx.login('admin@example.com', Role.Admin);
    const jane = await ctx.login('jane@example.com');
    const sam = await ctx.login('sam@example.com');
    const p = await createProduct(ctx, admin, 'RL-1', { stock: 100 });

    for (let i = 0; i < 10; i++) {
      const res = await createOrder(ctx, jane, [{ productId: p.id, quantity: 1 }]);
      expect(res.status).toBe(201);
    }
    const blocked = await createOrder(ctx, jane, [{ productId: p.id, quantity: 1 }]);
    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe('TOO_MANY_REQUESTS');

    const other = await createOrder(ctx, sam, [{ productId: p.id, quantity: 1 }]);
    expect(other.status).toBe(201);
  });
});
