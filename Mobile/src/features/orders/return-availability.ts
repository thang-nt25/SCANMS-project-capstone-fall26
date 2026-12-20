import type { Order } from '../../types/contracts';

export function remainingReturnItems(order: Order) {
  const items = order.orderItems || [];
  const reserved = new Map<string, number>();
  const cases = order.returnRequests?.length ? order.returnRequests : order.returnRequest ? [order.returnRequest] : [];
  for (const request of cases) {
    if (['CLOSED', 'EXPIRED'].includes(request.status)) continue;
    for (const item of request.items?.length ? request.items : items.map(item => ({ orderItemId: item.id, quantity: item.quantity })))
      reserved.set(item.orderItemId, (reserved.get(item.orderItemId) || 0) + item.quantity);
  }
  return items.map(item => ({ ...item, remaining: Math.max(0, item.quantity - (reserved.get(item.id) || 0)) }));
}

export function mayRequestItemReturn(order: Order, now = Date.now()) {
  const deliveredAt = Date.parse(order.deliveredAt || '');
  return ['DELIVERED', 'COMPLETED', 'RETURNED', 'RETURN_REQUESTED', 'DISPUTED'].includes(order.status)
    && Number.isFinite(deliveredAt) && deliveredAt <= now && now < deliveredAt + 14 * 86400000
    && remainingReturnItems(order).some(item => item.remaining > 0);
}
