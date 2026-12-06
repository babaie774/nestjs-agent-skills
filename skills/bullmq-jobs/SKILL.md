---
name: bullmq-jobs
description: Use when adding background jobs, queues, workers, retries, scheduled tasks or async side effects (emails, notifications, webhooks, reports) in a NestJS app with BullMQ.
---

# BullMQ background jobs

Jobs run **at least once**. A job can run twice (retry after crash, stalled worker).
Every processor must be **idempotent**.

## Layout

```ts
// orders.queue.ts: one place for names and payload types
export const ORDERS_QUEUE = 'orders';
export enum OrderJob { Confirm = 'order.confirm' }
export interface ConfirmOrderJobData { orderId: string }
```

```ts
// queue.module.ts: defaults for every queue
BullModule.forRootAsync({
  useFactory: (config) => ({
    connection: { /* from REDIS_URL */ },
    defaultJobOptions: {
      attempts: 5,
      backoff: { type: 'exponential', delay: 1000 },
      removeOnComplete: { age: 3600, count: 1000 },
      removeOnFail: { age: 7 * 24 * 3600 },   // keep failed jobs: this is your dead-letter list
    },
  }),
})
```

```ts
// feature module
imports: [BullModule.registerQueue({ name: ORDERS_QUEUE })]
```

## Producer rules

1. **Enqueue after the transaction commits**, never inside it. If the transaction rolls back,
   the job must not exist.
2. Use a **deterministic `jobId`** (`confirm-${order.id}`) so a retried request does not add a
   second job.
3. Payload = ids only (`{ orderId }`). The worker loads fresh data. No entities, no secrets.
4. Type the queue: `Queue<ConfirmOrderJobData>`.

```ts
const order = await this.dataSource.transaction(async (m) => { /* ... */ });
await this.queue.add(OrderJob.Confirm, { orderId: order.id }, { jobId: `confirm-${order.id}` });
```

## Worker rules

```ts
@Processor(ORDERS_QUEUE, { concurrency: 5 })
export class OrdersProcessor extends WorkerHost {
  async process(job: Job<ConfirmOrderJobData>): Promise<void> {
    if (job.name === OrderJob.Confirm) return this.confirm(job);
    throw new UnrecoverableError(`Unknown job ${job.name}`);
  }

  private async confirm(job: Job<ConfirmOrderJobData>) {
    // Conditional update = idempotent. A second run changes nothing.
    const res = await this.orders.update(
      { id: job.data.orderId, status: OrderStatus.Pending },
      { status: OrderStatus.Confirmed },
    );
    if (res.affected === 0) return; // already done or gone
    // side effects after the state change
  }
}
```

- **Idempotency**: conditional updates (`WHERE status = 'pending'`), unique constraints, or a
  "processed" table keyed by job id. Never "read, then write" without a guard.
- **Permanent errors** (missing record, bad payload, unknown job name) throw `UnrecoverableError`
  so BullMQ does not retry them.
- **Temporary errors** (network, 5xx, timeouts) just throw. Retries with backoff handle them.
- External calls get a timeout. Pass an idempotency key to external APIs that support it
  (payment providers, email APIs).
- Log failures with `@OnWorkerEvent('failed')`, including `jobId`, `name`, `attemptsMade`,
  and whether it was the final attempt.
- Set `concurrency` on purpose. Keep it low for jobs that hit rate-limited APIs.
- Recurring jobs: `queue.upsertJobScheduler('daily-report', { pattern: '0 2 * * *' }, {...})`,
  not `setInterval`.

## Dead-letter handling

Failed jobs stay in the failed set (`removeOnFail` with an age). Add an admin script or route
to list and retry them (`job.retry()`), and an alert when the failed count grows.

## Testing

- Unit-test `process()` directly with a fake `Job` object: success, second run is a no-op,
  missing record → `UnrecoverableError`, unknown name → `UnrecoverableError`.
- E2E: create the thing over HTTP, then poll until the job's effect is visible (with a deadline).

## Done checklist

- [ ] Job enqueued after commit, with a deterministic `jobId`
- [ ] Processor is idempotent and has a "runs twice" unit test
- [ ] Permanent failures use `UnrecoverableError`
- [ ] Failed jobs are kept and logged with context
