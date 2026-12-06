---
name: nestjs-testing
description: Use when writing or fixing unit tests or end-to-end tests with Jest in a NestJS app, or before finishing any feature. Covers what to test, test structure, fakes vs real Postgres/Redis, and a script that lists untested code.
---

# Jest unit and e2e tests for NestJS

> `<skills-dir>` is the folder where these skills are installed: `.claude/skills` for Claude Code, `.agents/skills` for Codex.

A feature is **not done** until it has tests and the whole suite passes.

## Two levels

| | Unit (`*.spec.ts` next to the code) | E2E (`test/*.e2e-spec.ts`) |
|---|---|---|
| Scope | One class: service, guard, processor, filter | Full app over HTTP / WebSocket |
| Dependencies | Hand-written fakes and `jest.fn()` | Real PostgreSQL + Redis (Docker / CI services) |
| Speed | Milliseconds | Seconds |
| Covers | Business rules, edge cases, error mapping | Wiring, validation, auth, SQL, transactions, jobs |

## Unit test rules

1. Build the class with `new` and pass fakes. Use `Test.createTestingModule` only when you need DI.
2. Type mocks narrowly: `jest.Mocked<Pick<Repository<Order>, 'findOneBy' | 'save'>>`.
3. One behavior per test. Name it as a sentence: `it('burns the code after 5 wrong attempts')`.
4. Arrange / act / assert, with blank lines between them.
5. Test the unhappy paths: not found, conflict, forbidden, Redis down, job runs twice.
6. Assert on **behavior** (return value, thrown error class, calls to collaborators), not on
   private methods.
7. No real timers or network. No `setTimeout` sleeps in unit tests.

## E2E rules

1. Start the real `AppModule`, then call the **same `setupApp(app)`** as `main.ts`
   (pipes, filters). Otherwise tests pass while production fails.
2. Override only edges you cannot run: email/SMS senders, payment APIs
   (`.overrideProvider(OTP_SENDER).useValue(fake)`).
3. Fresh state: `dataSource.dropDatabase()` + `runMigrations()` + `redis.flushdb()` in `beforeAll`.
   This also tests your migrations.
4. Use a separate database (`shop_test`) and Redis DB index (`/1`). Set them in a jest
   `setupFiles` script, before the app module is imported.
5. Log in through the real flow (helper `login(email, role)`), not by signing tokens by hand.
6. For async work (queues), poll with a deadline instead of a fixed sleep.
7. Run e2e serially (`maxWorkers: 1`) when suites share one database.
8. Assert both status **and** error `code` for error cases.

```ts
it('creates an order once per Idempotency-Key and decrements stock once', async () => {
  const product = await createProduct('MUG-1', 5, 1200);
  const send = () => ctx.http().post('/orders')
    .set('Authorization', `Bearer ${customerToken}`)
    .set('Idempotency-Key', 'order-key-0001')
    .send({ items: [{ productId: product.id, quantity: 2 }] });

  const first = await send().expect(201);
  const second = await send().expect(201);

  expect(second.body.id).toBe(first.body.id);
  const after = await ctx.http().get(`/products/${product.id}`).expect(200);
  expect(after.body.stock).toBe(3);
});
```

## What every feature needs

- Service: unit tests for each rule and each thrown error.
- Guard / filter / processor: unit tests.
- Route: e2e happy path + validation error + auth (401/403/404-for-others).
- Bug fix: a test that fails before the fix.

## Find gaps

```bash
node <skills-dir>/nestjs-testing/scripts/find-untested.mjs src test
```

It lists services, guards, processors, gateways, filters, pipes and interceptors with no
unit spec, and says if an e2e test covers them. `--strict` makes it fail CI.

## Never

- Skip, `.only`, or delete a failing test to get green.
- Assert on log output or snapshot whole responses that contain timestamps/ids.
- Share state between tests through module-level variables that tests mutate.
