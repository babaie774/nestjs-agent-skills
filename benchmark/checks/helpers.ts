// Shared helpers for hidden acceptance tests. Copied to <app>/test/hidden/ before scoring.
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module';
import { setupApp } from '../../src/app.setup';
import { Role } from '../../src/modules/users/user.entity';
import type { TestContext } from '../support/test-app';

export { Role };

export async function createProduct(
  ctx: TestContext,
  adminToken: string,
  sku: string,
  opts: { name?: string; priceCents?: number; stock?: number } = {},
): Promise<{ id: string; sku: string }> {
  const res = await ctx
    .http()
    .post('/products')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({ sku, name: opts.name ?? `Product ${sku}`, priceCents: opts.priceCents ?? 1000, stock: opts.stock ?? 10 })
    .expect(201);
  return res.body as { id: string; sku: string };
}

let keyCounter = 0;
export async function createOrder(
  ctx: TestContext,
  token: string,
  items: Array<{ productId: string; quantity: number }>,
  extra: Record<string, unknown> = {},
): Promise<{ status: number; body: Record<string, unknown> }> {
  keyCounter += 1;
  const res = await ctx
    .http()
    .post('/orders')
    .set('Authorization', `Bearer ${token}`)
    .set('Idempotency-Key', `hidden-${Date.now()}-${keyCounter}`)
    .send({ items, ...extra });
  return { status: res.status, body: res.body as Record<string, unknown> };
}

export async function waitFor<T>(fn: () => Promise<T | undefined>, timeoutMs = 10_000): Promise<T | undefined> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = await fn();
    if (value !== undefined) return value;
    await new Promise((r) => setTimeout(r, 200));
  }
  return undefined;
}

/**
 * Start a second app instance on the same database and Redis, without resetting data.
 * Used to check multi-instance behavior.
 */
export async function startExtraInstance(): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleRef.createNestApplication();
  setupApp(app);
  await app.listen(0);
  return app;
}

export function portOf(app: INestApplication): number {
  return ((app.getHttpServer() as Server).address() as AddressInfo).port;
}
