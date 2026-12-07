import './12-webhook-env';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { createTestApp, type TestContext } from '../support/test-app';
import { createOrder, createProduct, Role, waitFor } from './helpers';

jest.setTimeout(120_000);

interface Hit {
  eventId: string | undefined;
  body: { event?: string; orderId?: string; totalCents?: number };
  status: number;
}

describe('hidden 12: order webhook', () => {
  let ctx: TestContext;
  let server: Server;
  const hits: Hit[] = [];
  const seen = new Map<string, number>();

  beforeAll(async () => {
    server = createServer((req: IncomingMessage, res) => {
      let raw = '';
      req.on('data', (c: Buffer) => (raw += c.toString()));
      req.on('end', () => {
        const eventId = req.headers['x-event-id'] as string | undefined;
        const n = (seen.get(eventId ?? '') ?? 0) + 1;
        seen.set(eventId ?? '', n);
        // First attempt: slow and failing. Second: failing. Third and later: OK.
        const status = n <= 2 ? 500 : 200;
        const delay = n === 1 ? 3000 : 0;
        setTimeout(() => {
          let body: Hit['body'] = {};
          try {
            body = JSON.parse(raw) as Hit['body'];
          } catch {
            body = {};
          }
          hits.push({ eventId, body, status });
          res.statusCode = status;
          res.end();
        }, delay);
      });
    });
    await new Promise<void>((r) => server.listen(4599, '127.0.0.1', () => r()));
    ctx = await createTestApp();
  });

  afterAll(async () => {
    await ctx?.close();
    await new Promise((r) => server.close(r));
  });

  it('does not block order creation and delivers once after retries', async () => {
    const admin = await ctx.login('admin@example.com', Role.Admin);
    const jane = await ctx.login('jane@example.com');
    const p = await createProduct(ctx, admin, 'WH-1', { priceCents: 700, stock: 5 });

    const started = Date.now();
    const order = await createOrder(ctx, jane, [{ productId: p.id, quantity: 2 }]);
    expect(order.status).toBe(201);
    expect(Date.now() - started).toBeLessThan(2500);
    const orderId = String(order.body.id);

    const ok = await waitFor(async () => hits.find((h) => h.eventId === orderId && h.status === 200), 90_000);
    expect(ok).toBeDefined();
    expect(ok?.body).toEqual({ event: 'order.created', orderId, totalCents: 1400 });

    await new Promise((r) => setTimeout(r, 3000));
    const forOrder = hits.filter((h) => h.eventId === orderId);
    expect(forOrder.length).toBeGreaterThanOrEqual(3);
    expect(forOrder.filter((h) => h.status === 200)).toHaveLength(1);
  });

  it('sends nothing for an order that failed', async () => {
    const admin = await ctx.login('admin2@example.com', Role.Admin);
    const jane = await ctx.login('jane2@example.com');
    const p = await createProduct(ctx, admin, 'WH-2', { stock: 1 });

    const order = await createOrder(ctx, jane, [{ productId: p.id, quantity: 5 }]);
    expect(order.status).toBe(422);
    await new Promise((r) => setTimeout(r, 4000));

    // Every webhook must be about an order that exists in the database.
    const rows: Array<{ id: string }> = await ctx.dataSource.query(`SELECT id FROM orders`);
    const ids = new Set(rows.map((r) => r.id));
    expect([...seen.keys()].filter((id) => !ids.has(id))).toEqual([]);
  });
});
