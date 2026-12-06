export const ORDERS_QUEUE = 'orders';

export enum OrderJob {
  Confirm = 'order.confirm',
}

export interface ConfirmOrderJobData {
  orderId: string;
}
