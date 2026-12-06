# Example app: shop API

A small NestJS API used to test the skills and as the starting point for the benchmark.
All data is generic test data.

**Stack:** NestJS 11, TypeORM + PostgreSQL, Redis (ioredis), BullMQ, socket.io, pino, OpenTelemetry, Jest.

**Features:** email OTP login → JWT, roles (customer/admin), products with Redis cache,
orders with transactions + idempotency keys + a BullMQ confirmation job, real-time
notifications over WebSocket, one error format, structured logs.

## Run

```bash
docker compose up -d                       # PostgreSQL (+ shop_test DB) and Redis
cp .env.example .env
npm ci
npm run migration:run
npm run start:dev
```

Log in: `POST /auth/otp/request {"email":"you@example.com"}`, read the code in the dev log,
then `POST /auth/otp/verify {"email":"you@example.com","code":"123456"}`.

## Test

```bash
npm run typecheck && npm run lint
npm test            # unit tests, no services needed
npm run test:e2e    # needs PostgreSQL + Redis, runs the real migrations
```

## Map

```
src/
  main.ts, app.module.ts, app.setup.ts
  config/env.validation.ts           validated env (app does not start with bad config)
  common/                            domain errors, error filter, pagination, validation pipe
  infra/                             database, redis + cache, queue, logging, tracing
  modules/
    auth/                            OTP, JWT, global guards, @Public, @Roles, @CurrentUser
    users/  products/  orders/  notifications/
  migrations/
test/                                e2e tests + helpers
```
