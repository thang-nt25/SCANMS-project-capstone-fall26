import { OrderStatus } from '@prisma/client';

export const RELEASED_RETURN_STATUSES = ['CLOSED', 'EXPIRED'] as const;
export const FINISHED_RETURN_STATUSES = ['COMPLETED', 'REFUNDED', ...RELEASED_RETURN_STATUSES] as const;

export function reservesReturnQuantity(status: string): boolean {
  return !(RELEASED_RETURN_STATUSES as readonly string[]).includes(status);
}

export interface OrderReturnCase {
  status: string;
  resolution?: string | null;
  originalOrderStatus?: string;
  items: Array<{ orderItemId: string; quantity: number }>;
}

export function aggregateReturnOrderStatus(
  requests: OrderReturnCase[],
  orderItems: Array<{ id: string; quantity: number }>,
  originalStatus: string,
): OrderStatus {
  if (requests.some(request => request.status === 'DISPUTED')) return OrderStatus.DISPUTED;
  if (requests.some(request => !(FINISHED_RETURN_STATUSES as readonly string[]).includes(request.status)))
    return OrderStatus.RETURN_REQUESTED;
  const refunded = new Map<string, number>();
  for (const request of requests) {
    if (!['COMPLETED', 'REFUNDED'].includes(request.status) || request.resolution !== 'REFUND') continue;
    if (!request.items.length) return OrderStatus.RETURNED; // Legacy full-order refund.
    for (const item of request.items) refunded.set(item.orderItemId, (refunded.get(item.orderItemId) || 0) + item.quantity);
  }
  if (orderItems.length && orderItems.every(item => (refunded.get(item.id) || 0) >= item.quantity)) return OrderStatus.RETURNED;
  if (requests.some(request => ['COMPLETED', 'REFUNDED'].includes(request.status))) return OrderStatus.COMPLETED;
  return originalStatus === OrderStatus.COMPLETED || requests.some(request => request.originalOrderStatus === OrderStatus.COMPLETED)
    ? OrderStatus.COMPLETED : OrderStatus.DELIVERED;
}
