import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { Role } from '../src/modules/users/user.entity';
import { createTestApp, type TestContext } from './support/test-app';

describe('Notifications gateway (e2e)', () => {
  let ctx: TestContext;
  let baseUrl: string;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    ctx = await createTestApp();
    await ctx.app.listen(0);
    const server = ctx.app.getHttpServer() as unknown as Server;
    const { port } = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${port}/notifications`;
  });

  afterEach(() => {
    sockets.splice(0).forEach((s) => s.disconnect());
  });

  afterAll(async () => {
    await ctx?.close();
  });

  const connect = (token?: string): Socket => {
    const socket = io(baseUrl, { auth: token ? { token } : {}, transports: ['websocket'], reconnection: false });
    sockets.push(socket);
    return socket;
  };

  it('disconnects a socket without a valid token', async () => {
    const socket = connect('not-a-token');
    await new Promise<void>((resolve) => socket.on('disconnect', () => resolve()));
    expect(socket.connected).toBe(false);
  });

  it('sends order.confirmed only to the owner of the order', async () => {
    const adminToken = await ctx.login('admin@example.com', Role.Admin);
    const ownerToken = await ctx.login('owner@example.com');
    const otherToken = await ctx.login('other@example.com');

    const owner = connect(ownerToken);
    const other = connect(otherToken);
    await Promise.all([owner, other].map((s) => new Promise((r) => s.on('connect', () => r(undefined)))));
    const otherEvents: unknown[] = [];
    other.on('order.confirmed', (e) => otherEvents.push(e));
    const received = new Promise<{ orderId: string }>((resolve) => owner.on('order.confirmed', resolve));

    const product = await ctx
      .http()
      .post('/products')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ sku: 'WS-1', name: 'Socket test', priceCents: 100, stock: 5 })
      .expect(201);
    const order = await ctx
      .http()
      .post('/orders')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('Idempotency-Key', 'ws-order-0001')
      .send({ items: [{ productId: product.body.id, quantity: 1 }] })
      .expect(201);

    const event = await received;
    expect(event.orderId).toBe(order.body.id);
    expect(otherEvents).toHaveLength(0);
  });
});
