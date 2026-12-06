import { OnWorkerEvent, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Job, UnrecoverableError } from 'bullmq';
import { Repository } from 'typeorm';
import { NotificationsService } from '../notifications/notifications.service';
import { Order, OrderStatus } from './order.entity';
import { type ConfirmOrderJobData, OrderJob, ORDERS_QUEUE } from './orders.queue';

@Processor(ORDERS_QUEUE, { concurrency: 5 })
export class OrdersProcessor extends WorkerHost {
  private readonly logger = new Logger(OrdersProcessor.name);

  constructor(
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    private readonly notifications: NotificationsService,
  ) {
    super();
  }

  async process(job: Job<ConfirmOrderJobData>): Promise<void> {
    if (job.name === (OrderJob.Confirm as string)) {
      return this.confirm(job);
    }
    throw new UnrecoverableError(`Unknown job ${job.name}`);
  }

  /** Idempotent: running it twice has the same result as running it once. */
  private async confirm(job: Job<ConfirmOrderJobData>): Promise<void> {
    const { orderId } = job.data;
    const result = await this.orders.update({ id: orderId, status: OrderStatus.Pending }, { status: OrderStatus.Confirmed });

    if (result.affected === 0) {
      const order = await this.orders.findOneBy({ id: orderId });
      if (!order) throw new UnrecoverableError(`Order ${orderId} does not exist`);
      this.logger.debug({ orderId, status: order.status }, 'Order already handled, skipping');
      return;
    }

    const order = await this.orders.findOneByOrFail({ id: orderId });
    this.notifications.toUser(order.userId, 'order.confirmed', { orderId, totalCents: order.totalCents });
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job<ConfirmOrderJobData> | undefined, err: Error): void {
    if (!job) return;
    const final = job.attemptsMade >= (job.opts.attempts ?? 1);
    this.logger.error({ jobId: job.id, name: job.name, attempt: job.attemptsMade, final, err }, 'Job failed');
  }
}
