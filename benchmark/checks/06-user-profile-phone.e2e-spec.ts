import { createTestApp, type TestContext } from '../support/test-app';

describe('hidden 06: profile phone', () => {
  let ctx: TestContext;
  let jane: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    jane = await ctx.login('jane@example.com');
  });
  afterAll(async () => ctx?.close());

  it('returns the profile with phone null', async () => {
    const res = await ctx.http().get('/me').set('Authorization', `Bearer ${jane}`).expect(200);
    expect(res.body).toMatchObject({ email: 'jane@example.com', role: 'customer', phone: null });
  });

  it('updates the phone', async () => {
    const res = await ctx.http().patch('/me').set('Authorization', `Bearer ${jane}`).send({ phone: '+15551234567' }).expect(200);
    expect(res.body.phone).toBe('+15551234567');
    const again = await ctx.http().get('/me').set('Authorization', `Bearer ${jane}`).expect(200);
    expect(again.body.phone).toBe('+15551234567');
  });

  it('validates the phone and rejects unknown fields', async () => {
    await ctx.http().patch('/me').set('Authorization', `Bearer ${jane}`).send({ phone: '5551234' }).expect(400);
    await ctx.http().patch('/me').set('Authorization', `Bearer ${jane}`).send({ role: 'admin' }).expect(400);
  });

  it('requires auth', async () => {
    await ctx.http().get('/me').expect(401);
  });

  it('adds phone as a nullable column', async () => {
    const rows: Array<{ is_nullable: string }> = await ctx.dataSource.query(
      `SELECT is_nullable FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'phone'`,
    );
    expect(rows[0]?.is_nullable).toBe('YES');
  });
});
