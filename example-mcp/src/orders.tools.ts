import { Injectable, NotFoundException } from '@nestjs/common';
import { Prompt, ResourceTemplate, Tool } from '@nestjs/mcp';
import * as z from 'zod';
import { type Order, OrdersService } from './orders.service.js';

const StatusInput = z.object({
  status: z.enum(['pending', 'paid', 'cancelled']).describe('Only orders in this status'),
});
type StatusInput = z.infer<typeof StatusInput>;

// strictObject: a field that is not listed here is an error, so it can't leak to the client.
const OrderOutput = z.strictObject({
  id: z.string(),
  status: z.string(),
  totalCents: z.number().int(),
});

const toOutput = ({ id, status, totalCents }: Order) => ({ id, status, totalCents });

@Injectable()
export class OrdersTools {
  constructor(private readonly orders: OrdersService) {}

  @Tool({
    name: 'search_orders',
    description: 'Find orders by status, newest first. Returns at most 20.',
    inputSchema: StatusInput,
    outputSchema: z.strictObject({ orders: z.array(OrderOutput) }),
    annotations: { readOnlyHint: true },
  })
  async search({ status }: StatusInput) {
    const orders = await this.orders.findByStatus(status, 20);
    return { orders: orders.map(toOutput) };
  }

  @ResourceTemplate({
    name: 'order',
    uriTemplate: 'orders://{id}',
    description: 'One order by id',
    mimeType: 'application/json',
  })
  async order({ id }: { id: string }) {
    const order = await this.orders.findOne(id);
    if (!order) throw new NotFoundException();
    return toOutput(order);
  }

  @Prompt({
    name: 'summarize_orders',
    description: 'Summarize the orders in one status',
    argsSchema: StatusInput,
  })
  summarize({ status }: StatusInput) {
    return `Summarize the orders with status "${status}". Call search_orders first.`;
  }
}
