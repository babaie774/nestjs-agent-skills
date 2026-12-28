import { Injectable } from '@nestjs/common';

export type OrderStatus = 'pending' | 'paid' | 'cancelled';

export interface Order {
  id: string;
  status: OrderStatus;
  totalCents: number;
  /** Internal: must never reach a client. */
  costCents: number;
  createdAt: string;
}

/** Test data in memory. In a real app this is a repository. */
const ORDERS: Order[] = [
  { id: 'o-1', status: 'paid', totalCents: 2400, costCents: 500, createdAt: '2026-12-01T09:00:00Z' },
  { id: 'o-2', status: 'pending', totalCents: 900, costCents: 500, createdAt: '2026-12-02T09:00:00Z' },
  { id: 'o-3', status: 'paid', totalCents: 5100, costCents: 500, createdAt: '2026-12-03T09:00:00Z' },
];

@Injectable()
export class OrdersService {
  async findByStatus(status: OrderStatus, limit: number): Promise<Order[]> {
    return ORDERS.filter((order) => order.status === status)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))
      .slice(0, limit);
  }

  async findOne(id: string): Promise<Order | undefined> {
    return ORDERS.find((order) => order.id === id);
  }
}
