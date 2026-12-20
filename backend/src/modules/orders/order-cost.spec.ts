import { Prisma } from '@prisma/client';
import { snapshotOrderCost } from './order-cost';

describe('order cost snapshot', () => {
  const prices = ['12.25', '0'].map((amount, i) => ({ recordedById: 'manager', productId: String(i), amount: new Prisma.Decimal(amount) }));
  function transaction(values = prices, count = 1) {
    return {
      orderItem: { findMany: async () => [{ productId: '0', quantity: 3 }, { productId: '1', quantity: 1 }] },
      productUnitCost: { findMany: jest.fn().mockResolvedValue(values) },
      financeCostDetail: { create: jest.fn() },
      financeCostEntry: { findUniqueOrThrow: async () => ({ id: 'entry' }), createMany: jest.fn().mockResolvedValue({ count }) },
      auditLog: { create: jest.fn() },
    };
  }
  it('uses full quantities, accepts zero and scopes unit costs to the store', async () => {
    const tx = transaction();
    await snapshotOrderCost(tx as any, 'order', 'shop');
    expect(tx.productUnitCost.findMany.mock.calls[0][0].where.storeId).toBe('shop');
    const data = tx.financeCostEntry.createMany.mock.calls[0][0].data[0];
    expect(data.amount.toFixed(2)).toBe('36.75');
    expect(tx.auditLog.create).toHaveBeenCalledTimes(1);
  });
  it('does not record partial costs', async () => {
    const tx = transaction(prices.slice(0,1));
    await snapshotOrderCost(tx as any, 'order', 'shop');
    expect(tx.financeCostEntry.createMany).not.toHaveBeenCalled();
  });
  it('preserves existing entries without adding a duplicate audit event', async () => {
    const tx = transaction(prices, 0);
    await snapshotOrderCost(tx as any, 'order', 'shop');
    expect(tx.financeCostEntry.createMany.mock.calls[0][0].skipDuplicates).toBe(true);
    expect(tx.auditLog.create).not.toHaveBeenCalled();
  });
});
