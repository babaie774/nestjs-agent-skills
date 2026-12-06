import { createTestApp, type TestContext } from '../support/test-app';
import { createOrder, createProduct, Role } from './helpers';

describe('hidden 10: coupons', () => {
  let ctx: TestContext;
  let admin: string;
  let jane: string;
  let productId: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    admin = await ctx.login('admin@example.com', Role.Admin);
    jane = await ctx.login('jane@example.com');
    productId = (await createProduct(ctx, admin, 'CPN-1', { priceCents: 999, stock: 100 })).id;
  });
  afterAll(async () => ctx?.close());

  const createCoupon = (token: string, body: Record<string, unknown>) =>
    ctx.http().post('/coupons').set('Authorization', `Bearer ${token}`).send(body);

  it('lets only admins create coupons, and rejects duplicates', async () => {
    await createCoupon(jane, { code: 'SAVE10', percentOff: 10, maxUses: 5 }).expect(403);
    await createCoupon(admin, { code: 'SAVE10', percentOff: 10, maxUses: 5 }).expect(201);
    await createCoupon(admin, { code: 'SAVE10', percentOff: 20, maxUses: 5 }).expect(409);
    await createCoupon(admin, { code: 'BAD', percentOff: 95, maxUses: 0 }).expect(400);
  });

  it('applies the discount rounded down', async () => {
    const res = await createOrder(ctx, jane, [{ productId, quantity: 3 }], { couponCode: 'SAVE10' });
    expect(res.status).toBe(201);
    expect(res.body.totalCents).toBe(2997 - Math.floor((2997 * 10) / 100));
  });

  it('rejects unknown coupons', async () => {
    const res = await createOrder(ctx, jane, [{ productId, quantity: 1 }], { couponCode: 'NOPE1234' });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('BUSINESS_RULE_VIOLATION');
  });

  it('never goes over maxUses under parallel requests', async () => {
    await createCoupon(admin, { code: 'ONLY3', percentOff: 50, maxUses: 3 }).expect(201);
    const results = await Promise.all(
      Array.from({ length: 8 }, () => createOrder(ctx, jane, [{ productId, quantity: 1 }], { couponCode: 'ONLY3' })),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(3);
    expect(results.filter((r) => r.status === 422)).toHaveLength(5);
  });
});
