import { createTestApp, type TestContext } from '../support/test-app';
import { Role } from './helpers';

describe('hidden 04: admin changes user role', () => {
  let ctx: TestContext;
  let admin: string;
  let jane: string;
  let janeId: string;

  beforeAll(async () => {
    ctx = await createTestApp();
    admin = await ctx.login('admin@example.com', Role.Admin);
    jane = await ctx.login('jane@example.com');
    const rows: Array<{ id: string }> = await ctx.dataSource.query(`SELECT id FROM users WHERE email = 'jane@example.com'`);
    janeId = rows[0].id;
  });
  afterAll(async () => ctx?.close());

  const patch = (token: string, id: string, body: unknown) =>
    ctx.http().patch(`/admin/users/${id}/role`).set('Authorization', `Bearer ${token}`).send(body as object);

  it('lets an admin promote a user', async () => {
    const res = await patch(admin, janeId, { role: 'admin' }).expect(200);
    expect(res.body).toEqual({ id: janeId, email: 'jane@example.com', role: 'admin' });
  });

  it('blocks customers', async () => {
    const sam = await ctx.login('sam@example.com');
    await patch(sam, janeId, { role: 'customer' }).expect(403);
  });

  it('validates the role', async () => {
    await patch(admin, janeId, { role: 'owner' }).expect(400);
  });

  it('returns 404 for an unknown user', async () => {
    await patch(admin, '7d0b6f36-3f1b-4d2c-9f55-0a7f3d6a1c11', { role: 'admin' }).expect(404);
  });

  it('requires auth', async () => {
    await ctx.http().patch(`/admin/users/${janeId}/role`).send({ role: 'admin' }).expect(401);
    expect(jane).toBeDefined();
  });
});
