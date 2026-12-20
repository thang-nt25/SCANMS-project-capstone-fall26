import type { CustomerOrder } from '../services/customer.service';

export function returnItemAvailability(order: CustomerOrder) {
  const requests = order.returnRequests?.length ? order.returnRequests : order.returnRequest ? [order.returnRequest] : [];
  const reserved = new Map<string, number>();
  for (const request of requests) {
    if (['CLOSED', 'EXPIRED'].includes(request.status)) continue;
    // Old order-wide cases reserved the whole order before item snapshots existed.
    const items = request.items?.length ? request.items : order.orderItems.map(item => ({ orderItemId: item.id, quantity: item.quantity }));
    for (const item of items) reserved.set(item.orderItemId, (reserved.get(item.orderItemId) || 0) + item.quantity);
  }
  return new Map(order.orderItems.map(item => [item.id, Math.max(0, item.quantity - (reserved.get(item.id) || 0))]));
}

export function getCustomerOrderActions(order: CustomerOrder, now = Date.now(), trackingStatus?: string | null) {
  const requests = order.returnRequests?.length ? order.returnRequests : order.returnRequest ? [order.returnRequest] : [];
  const hasActiveReturn = requests.some(request => !['COMPLETED', 'CLOSED', 'EXPIRED', 'REFUNDED'].includes(request.status)) || ['RETURN_REQUESTED', 'DISPUTED'].includes(order.status);
  const delivered = ['DELIVERED', 'COMPLETED', 'RETURNED', 'RETURN_REQUESTED', 'DISPUTED'].includes(order.status);
  const deliveredAt = Date.parse(order.deliveredAt || '');
  const hasRemainingItems = [...returnItemAvailability(order).values()].some(quantity => quantity > 0);
  const reviewedIds = new Set((order.productReviews || []).map(review => review.productId));
  const unreviewedProducts = order.orderItems.some(item => item.product && !reviewedIds.has(item.productId));
  return {
    cancel: order.status === 'PENDING',
    confirmReceipt: order.status === 'DELIVERED' && !hasActiveReturn,
    requestReturn: delivered && hasRemainingItems && Number.isFinite(deliveredAt) && deliveredAt <= now && now < deliveredAt + 14 * 86400000,
    review: order.status === 'COMPLETED' && !hasActiveReturn && unreviewedProducts,
    reorder: ['DELIVERED', 'COMPLETED', 'CANCELLED', 'RETURNED'].includes(order.status) ||
      (order.status === 'SHIPPING' && trackingStatus === 'delivered'),
  };
}
