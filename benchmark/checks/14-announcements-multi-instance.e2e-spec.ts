import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { io, type Socket } from 'socket.io-client';
import { createTestApp, type TestContext } from '../support/test-app';
import { portOf, Role, startExtraInstance } from './helpers';

describe('hidden 14: announcements on every instance', () => {
  let ctx: TestContext;
  let other: INestApplication;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    ctx = await createTestApp();
    await ctx.app.listen(0);
    other = await startExtraInstance();
  });
  afterAll(async () => {
    sockets.forEach((s) => s.disconnect());
    await other?.close();
    await ctx?.close();
  });

  const connect = async (port: number, token: string): Promise<Socket> => {
    const s = io(`http://127.0.0.1:${port}/notifications`, { auth: { token }, transports: ['websocket'], reconnection: false });
    sockets.push(s);
    await new Promise((r) => s.on('connect', () => r(undefined)));
    return s;
  };

  it('reaches sockets on both instances', async () => {
    const admin = await ctx.login('admin@example.com', Role.Admin);
    const jane = await ctx.login('jane@example.com');
    const sam = await ctx.login('sam@example.com');
    const portA = ((ctx.app.getHttpServer() as unknown as Server).address() as AddressInfo).port;

    const onA = await connect(portA, jane);
    const onB = await connect(portOf(other), sam);
    const got = (s: Socket) =>
      new Promise<{ message: string } | undefined>((resolve) => {
        const t = setTimeout(() => resolve(undefined), 8000);
        s.on('announcement', (e: { message: string }) => {
          clearTimeout(t);
          resolve(e);
        });
      });
    const a = got(onA);
    const b = got(onB);

    await ctx.http().post('/admin/announcements').set('Authorization', `Bearer ${admin}`).send({ message: 'Shop closes at 6pm' }).expect(202);

    expect(await a).toEqual({ message: 'Shop closes at 6pm' });
    expect(await b).toEqual({ message: 'Shop closes at 6pm' });
  });

  it('is admin only and validates the message', async () => {
    const admin = await ctx.login('admin2@example.com', Role.Admin);
    const jane = await ctx.login('jane2@example.com');
    await ctx.http().post('/admin/announcements').set('Authorization', `Bearer ${jane}`).send({ message: 'hi' }).expect(403);
    await ctx.http().post('/admin/announcements').set('Authorization', `Bearer ${admin}`).send({ message: '' }).expect(400);
    await ctx.http().post('/admin/announcements').set('Authorization', `Bearer ${admin}`).send({ message: 'x'.repeat(501) }).expect(400);
  });
});
