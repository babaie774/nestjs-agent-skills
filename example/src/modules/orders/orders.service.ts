import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import type { Queue } from 'bullmq';
import { DataSource, In, Repository } from 'typeorm';
import { isUniqueViolation } from '../../common/errors/db-errors';
import { BusinessRuleError, NotFoundError } from '../../common/errors/domain.error';
import { paginate, type Paginated, PaginationQueryDto } from '../../common/pagination/pagination.dto';
import { Product } from '../products/product.entity';
import { ProductsService } from '../products/products.service';
import { CreateOrderDto, OrderResponseDto } from './dto/order.dto';
import { Order, OrderItem, OrderStatus } from './order.entity';
import { type ConfirmOrderJobData, OrderJob, ORDERS_QUEUE } from './orders.queue';

@Injectable()
export class OrdersService {
  private readonly logger = new Logger(OrdersService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    @InjectQueue(ORDERS_QUEUE) private readonly queue: Queue<ConfirmOrderJobData>,
    private readonly products: ProductsService,
  ) {}

  /**
   * Creates an order in one transaction:
   * lock products (fixed order to avoid deadlocks) -> check stock -> decrement -> insert.
   * The same Idempotency-Key from the same user returns the first order.
   */
  async create(userId: string, idempotencyKey: string, dto: CreateOrderDto): Promise<OrderResponseDto> {
    const existing = await this.findByIdempotencyKey(userId, idempotencyKey);
    if (existing) return OrderResponseDto.from(existing);

    const quantities = mergeQuantities(dto);
    const productIds = [...quantities.keys()].sort();

    let order: Order;
    try {
      order = await this.dataSource.transaction(async (manager) => {
        const products = await manager.getRepository(Product).find({
          where: { id: In(productIds), isActive: true },
          order: { id: 'ASC' },
          lock: { mode: 'pessimistic_write' },
        });
        if (products.length !== productIds.length) {
          const found = new Set(products.map((p) => p.id));
          const missing = productIds.find((id) => !found.has(id)) ?? 'unknown';
          throw new NotFoundError('Product', missing);
        }

        let totalCents = 0;
        const items: OrderItem[] = [];
        for (const product of products) {
          const quantity = quantities.get(product.id) ?? 0;
          if (product.stock < quantity) {
            throw new BusinessRuleError(`Not enough stock for ${product.sku}`, { productId: product.id, available: product.stock });
          }
          product.stock -= quantity;
          totalCents += product.priceCents * quantity;
          items.push(manager.create(OrderItem, { productId: product.id, quantity, unitPriceCents: product.priceCents }));
        }
        await manager.save(products);

        return manager.save(manager.create(Order, { userId, idempotencyKey, totalCents, items, status: OrderStatus.Pending }));
      });
    } catch (err) {
      // Two requests with the same key raced: return the winner.
      if (isUniqueViolation(err)) {
        const winner = await this.findByIdempotencyKey(userId, idempotencyKey);
        if (winner) return OrderResponseDto.from(winner);
      }
      throw err;
    }

    // Side effects only after commit. jobId = order id, so a retry never adds a second job.
    await this.queue.add(OrderJob.Confirm, { orderId: order.id }, { jobId: `confirm-${order.id}` });
    await this.products.invalidate(productIds);
    this.logger.log({ orderId: order.id, userId, totalCents: order.totalCents }, 'Order created');
    return OrderResponseDto.from(order);
  }

  async listForUser(userId: string, query: PaginationQueryDto): Promise<Paginated<OrderResponseDto>> {
    const [rows, total] = await this.orders.findAndCount({
      where: { userId },
      relations: { items: true },
      order: { createdAt: 'DESC', id: 'ASC' },
      skip: query.offset,
      take: query.limit,
    });
    return paginate(rows.map((o) => OrderResponseDto.from(o)), total, query);
  }

  async getForUser(userId: string, orderId: string): Promise<OrderResponseDto> {
    const order = await this.orders.findOne({ where: { id: orderId, userId }, relations: { items: true } });
    // Same error for "not found" and "not yours", so ids cannot be probed.
    if (!order) throw new NotFoundError('Order', orderId);
    return OrderResponseDto.from(order);
  }

  private findByIdempotencyKey(userId: string, idempotencyKey: string): Promise<Order | null> {
    return this.orders.findOne({ where: { userId, idempotencyKey }, relations: { items: true } });
  }
}

function mergeQuantities(dto: CreateOrderDto): Map<string, number> {
  const map = new Map<string, number>();
  for (const item of dto.items) {
    map.set(item.productId, (map.get(item.productId) ?? 0) + item.quantity);
  }
  return map;
}
