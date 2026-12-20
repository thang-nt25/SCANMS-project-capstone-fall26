import { OrderStatus } from '@prisma/client';
import { aggregateReturnOrderStatus, reservesReturnQuantity } from './return-order-state';

describe('independent item return cases in one order', () => {
  const items = [{ id: 'a', quantity: 1 }, { id: 'b', quantity: 2 }];
  const request = (status: string, line = 'a', quantity = 1, resolution = 'REFUND') => ({ status, resolution, items: [{ orderItemId: line, quantity }], originalOrderStatus: 'DELIVERED' });
  it('keeps the order open while a sibling request still needs handling', () => {
    expect(aggregateReturnOrderStatus([request('COMPLETED'), request('REQUESTED', 'b')], items, 'COMPLETED')).toBe(OrderStatus.RETURN_REQUESTED);
    expect(aggregateReturnOrderStatus([request('EXPIRED'), request('SHOP_APPROVED', 'b')], items, 'DELIVERED')).toBe(OrderStatus.RETURN_REQUESTED);
  });
  it('does not hide another dispute when a case completes or closes', () => {
    expect(aggregateReturnOrderStatus([request('COMPLETED'), request('DISPUTED', 'b')], items, 'DELIVERED')).toBe(OrderStatus.DISPUTED);
    expect(aggregateReturnOrderStatus([request('CLOSED'), request('DISPUTED', 'b')], items, 'DELIVERED')).toBe(OrderStatus.DISPUTED);
  });
  it('marks returned only when refunds across all cases cover every purchased unit', () => {
    expect(aggregateReturnOrderStatus([request('COMPLETED'), request('COMPLETED', 'b', 1)], items, 'DELIVERED')).toBe(OrderStatus.COMPLETED);
    expect(aggregateReturnOrderStatus([request('COMPLETED'), request('COMPLETED', 'b', 2)], items, 'DELIVERED')).toBe(OrderStatus.RETURNED);
    expect(aggregateReturnOrderStatus([request('COMPLETED'), request('COMPLETED', 'b', 2, 'EXCHANGE')], items, 'DELIVERED')).toBe(OrderStatus.COMPLETED);
  });
  it('releases cancelled/expired quantities but retains active, rejected and fulfilled quantities', () => {
    for (const status of ['CLOSED', 'EXPIRED']) expect(reservesReturnQuantity(status)).toBe(false);
    for (const status of ['REQUESTED', 'SHOP_REJECTED', 'DISPUTED', 'REFUND_FAILED', 'COMPLETED', 'REFUNDED']) expect(reservesReturnQuantity(status)).toBe(true);
  });
});
