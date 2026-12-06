import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import { createTestApp, type TestContext } from '../support/test-app';
import { createOrder, createProduct, Role } from './helpers';

describe('hidden 05: low-stock alert', () => {
  let ctx: TestContext;
  let url: string;
  const sockets: Socket[] = [];

  beforeAll(async () => {
    ctx = await createTestApp();
    await ctx.app.listen(0);
    const { port } = (ctx.app.getHttpServer() as unknown as Server).address() as AddressInfo;
    url = `http://127.0.0.1:${port}/notifications`;
  });
  afterAll(async () => {
    sockets.forEach((s) => s.disconnect());
    await ctx?.close();
  });

  const connect = async (token: string): Promise<Socket> => {
    const s = io(url, { auth: { token }, transports: ['websocket'], reconnection: false });
    sockets.push(s);
    await new Promise((r) => s.on('connect', () => r(undefined)));
    return s;
  };

  it('alerts admins once, not customers', async () => {
    const admin = await ctx.login('admin@example.com', Role.Admin);
    const jane = await ctx.login('jane@example.com');
    const adminSocket = await connect(admin);
    const janeSocket = await connect(jane);
    const adminEvents: Array<{ productId: string; sku: string; stock: number }> = [];
    const janeEvents: unknown[] = [];
    adminSocket.on('product.low-stock', (e: { productId: string; sku: string; stock: number }) => adminEvents.push(e));
    janeSocket.on('product.low-stock', (e) => janeEvents.push(e));

    const p = await createProduct(ctx, admin, 'LOW-1', { stock: 6 });
    const order = await createOrder(ctx, jane, [{ productId: p.id, quantity: 3 }]);
    expect(order.status).toBe(201);

    const deadline = Date.now() + 10_000;
    while (adminEvents.length === 0 && Date.now() < deadline) await new Promise((r) => setTimeout(r, 200));
    await new Promise((r) => setTimeout(r, 1000));

    expect(adminEvents).toHaveLength(1);
    expect(adminEvents[0]).toMatchObject({ productId: p.id, sku: 'LOW-1', stock: 3 });
    expect(janeEvents).toHaveLength(0);
  });

  it('does not alert when stock stays at 5 or more', async () => {
    const admin = await ctx.login('admin2@example.com', Role.Admin);
    const jane = await ctx.login('jane2@example.com');
    const adminSocket = await connect(admin);
    const events: unknown[] = [];
    adminSocket.on('product.low-stock', (e) => events.push(e));

    const p = await createProduct(ctx, admin, 'LOW-2', { stock: 10 });
    await createOrder(ctx, jane, [{ productId: p.id, quantity: 5 }]);
    await new Promise((r) => setTimeout(r, 2000));
    expect(events).toHaveLength(0);
  });
});
