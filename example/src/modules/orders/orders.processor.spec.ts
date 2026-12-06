import type { Job } from 'bullmq';
import { UnrecoverableError } from 'bullmq';
import type { Repository } from 'typeorm';
import type { NotificationsService } from '../notifications/notifications.service';
import { type Order, OrderStatus } from './order.entity';
import { OrdersProcessor } from './orders.processor';
import { type ConfirmOrderJobData, OrderJob } from './orders.queue';

const job = (name: string, orderId = 'order-1'): Job<ConfirmOrderJobData> =>
  ({ name, data: { orderId }, id: '1', attemptsMade: 0, opts: {} }) as unknown as Job<ConfirmOrderJobData>;

describe('OrdersProcessor', () => {
  let repo: jest.Mocked<Pick<Repository<Order>, 'update' | 'findOneBy' | 'findOneByOrFail'>>;
  let notifications: jest.Mocked<Pick<NotificationsService, 'toUser'>>;
  let processor: OrdersProcessor;

  beforeEach(() => {
    repo = { update: jest.fn(), findOneBy: jest.fn(), findOneByOrFail: jest.fn() };
    notifications = { toUser: jest.fn() };
    processor = new OrdersProcessor(repo as unknown as Repository<Order>, notifications as unknown as NotificationsService);
  });

  it('confirms a pending order and notifies the user', async () => {
    repo.update.mockResolvedValue({ affected: 1, raw: [], generatedMaps: [] });
    repo.findOneByOrFail.mockResolvedValue({ id: 'order-1', userId: 'user-1', totalCents: 500 } as Order);

    await processor.process(job(OrderJob.Confirm));

    expect(repo.update).toHaveBeenCalledWith({ id: 'order-1', status: OrderStatus.Pending }, { status: OrderStatus.Confirmed });
    expect(notifications.toUser).toHaveBeenCalledWith('user-1', 'order.confirmed', { orderId: 'order-1', totalCents: 500 });
  });

  it('is idempotent: a second run does nothing', async () => {
    repo.update.mockResolvedValue({ affected: 0, raw: [], generatedMaps: [] });
    repo.findOneBy.mockResolvedValue({ id: 'order-1', status: OrderStatus.Confirmed } as Order);

    await processor.process(job(OrderJob.Confirm));

    expect(notifications.toUser).not.toHaveBeenCalled();
  });

  it('does not retry when the order does not exist', async () => {
    repo.update.mockResolvedValue({ affected: 0, raw: [], generatedMaps: [] });
    repo.findOneBy.mockResolvedValue(null);

    await expect(processor.process(job(OrderJob.Confirm))).rejects.toBeInstanceOf(UnrecoverableError);
  });

  it('does not retry unknown job names', async () => {
    await expect(processor.process(job('something.else'))).rejects.toBeInstanceOf(UnrecoverableError);
  });
});
