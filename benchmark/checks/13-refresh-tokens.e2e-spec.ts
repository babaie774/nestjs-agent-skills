import { createTestApp, type TestContext } from '../support/test-app';

interface Tokens {
  accessToken: string;
  refreshToken: string;
}

describe('hidden 13: refresh tokens', () => {
  let ctx: TestContext;

  beforeAll(async () => {
    ctx = await createTestApp();
  });
  afterAll(async () => ctx?.close());

  const loginFull = async (email: string): Promise<Tokens> => {
    await ctx.http().post('/auth/otp/request').send({ email }).expect(202);
    const res = await ctx.http().post('/auth/otp/verify').send({ email, code: ctx.otp.codes.get(email) }).expect(200);
    return res.body as Tokens;
  };
  const refresh = (refreshToken: unknown) => ctx.http().post('/auth/refresh').send({ refreshToken });

  it('returns a refresh token on login and rotates it', async () => {
    const first = await loginFull('jane@example.com');
    expect(typeof first.refreshToken).toBe('string');

    const res = await refresh(first.refreshToken).expect((r) => expect([200, 201]).toContain(r.status));
    const second = res.body as Tokens;
    expect(second.refreshToken).not.toBe(first.refreshToken);
    await ctx.http().get('/orders').set('Authorization', `Bearer ${second.accessToken}`).expect(200);
  });

  it('detects reuse and revokes the whole login', async () => {
    const first = await loginFull('sam@example.com');
    const second = (await refresh(first.refreshToken)).body as Tokens;

    await refresh(first.refreshToken).expect(401);
    await refresh(second.refreshToken).expect(401);
  });

  it('does not affect other logins of other users', async () => {
    const a = await loginFull('amy@example.com');
    const b = await loginFull('bob@example.com');
    const a2 = (await refresh(a.refreshToken)).body as Tokens;
    await refresh(a.refreshToken).expect(401);
    await refresh(a2.refreshToken).expect(401);
    const res = await refresh(b.refreshToken);
    expect([200, 201]).toContain(res.status);
  });

  it('rejects unknown tokens', async () => {
    await refresh('not-a-real-token').expect(401);
  });

  it('does not store refresh tokens in plain text', async () => {
    const t = await loginFull('zoe@example.com');

    const keys = await ctx.redis.keys('*');
    for (const key of keys) {
      const type = await ctx.redis.type(key);
      let dump = '';
      if (type === 'string') dump = (await ctx.redis.get(key)) ?? '';
      else if (type === 'hash') dump = JSON.stringify(await ctx.redis.hgetall(key));
      else if (type === 'set') dump = JSON.stringify(await ctx.redis.smembers(key));
      else if (type === 'list') dump = JSON.stringify(await ctx.redis.lrange(key, 0, -1));
      else if (type === 'zset') dump = JSON.stringify(await ctx.redis.zrange(key, 0, -1));
      expect(`${key} ${dump}`).not.toContain(t.refreshToken);
    }

    const tables: Array<{ table_name: string }> = await ctx.dataSource.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
    );
    for (const { table_name } of tables) {
      const rows: Array<{ j: string }> = await ctx.dataSource.query(`SELECT row_to_json(t)::text AS j FROM "${table_name}" t`);
      for (const row of rows) expect(row.j).not.toContain(t.refreshToken);
    }
  });
});
