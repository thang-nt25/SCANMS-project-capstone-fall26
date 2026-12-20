import test from 'node:test';
import assert from 'node:assert/strict';
import type { Order } from '../src/types/contracts';
import { OrderSchema } from '../src/types/contracts';
import { mayRequestItemReturn, remainingReturnItems } from '../src/features/orders/return-availability';

const order = { id: 'order-1', externalOrderSn: 'DH-QA', status: 'RETURN_REQUESTED', finalAmount: 600000, createdAt: new Date().toISOString(), deliveredAt: new Date().toISOString(),
  orderItems: [{ id: 'a', quantity: 1 }, { id: 'b', quantity: 3 }],
  returnRequests: [{ id: 'case-1', status: 'REQUESTED', items: [{ orderItemId: 'a', quantity: 1 }, { orderItemId: 'b', quantity: 1 }] }],
} as Order;
test('Mobile keeps the item snapshots and allows only the remaining units during another return', () => {
  const parsed = OrderSchema.parse(order);
  assert.equal(parsed.returnRequests?.[0].items?.length, 2);
  assert.deepEqual(remainingReturnItems(parsed).map(item => item.remaining), [0, 2]);
  assert.equal(mayRequestItemReturn(parsed), true);
  parsed.returnRequests!.push({ id: 'case-2', status: 'DISPUTED', items: [{ orderItemId: 'b', quantity: 2 }] });
  assert.equal(mayRequestItemReturn(parsed), false);
});
test('closed/expired requests release reservations, without renewing the delivery window', () => {
  const parsed = OrderSchema.parse(order);
  parsed.returnRequests![0].status = 'EXPIRED';
  assert.deepEqual(remainingReturnItems(parsed).map(item => item.remaining), [1, 3]);
  assert.equal(mayRequestItemReturn(parsed, Date.parse(parsed.deliveredAt!) + 14 * 86400000), false);
});
