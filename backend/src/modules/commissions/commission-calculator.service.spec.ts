import { Prisma } from '@prisma/client';
import { CommissionCalculatorService } from './commission-calculator.service';

describe('CommissionCalculatorService dynamic tier rate', () => {
  const service = new CommissionCalculatorService();
  const d = (value: number | string) => new Prisma.Decimal(value);

  it('multiplies each product base and falls back to the store base', () => {
    const result = service.calculateOrderCommission([
      { id: 'cosmetics', quantity: 1, unitPrice: d(100000), customCommissionRate: d(12) },
      { id: 'default', quantity: 1, unitPrice: d(100000), customCommissionRate: null },
    ], d(10), d(1.25));
    expect(result.items.map(item => Number(item.appliedCommissionRate))).toEqual([15, 12.5]);
    expect(result.totalCommissionAmount.toString()).toBe('27500');
  });

  it('caps the base before the multiplier and the result at the store ceiling', () => {
    const result = service.calculateOrderCommission([
      { id: 'legacy', quantity: 1, unitPrice: d(100000), customCommissionRate: d(99) },
    ], d(10), d(1.25), d(0), d(0), d(18));
    expect(Number(result.items[0].appliedCommissionRate)).toBe(18);
  });

  it('does not reduce commission for a shop funded voucher but subtracts a refund', () => {
    const input = [{ id: 'item', quantity: 1, unitPrice: d(100000), customCommissionRate: null }];
    expect(Number(service.calculateOrderCommission(input, d(10), d(1), d(50000)).totalCommissionAmount)).toBe(10000);
    expect(Number(service.calculateOrderCommission(input, d(10), d(1), d(50000), d(20000)).totalCommissionAmount)).toBe(8000);
  });

  it('preserves the recorded order item when policy changes', () => {
    const result = service.calculateOrderCommission([
      { id: 'old', quantity: 1, unitPrice: d(100000), customCommissionRate: d(20),
        appliedCommissionRate: d(16), calculatedCommissionAmount: d(16000), commissionSnapshotAt: new Date() },
    ], d(4), d(1), d(0), d(0), d(10));
    expect(Number(result.items[0].appliedCommissionRate)).toBe(16);
    expect(Number(result.totalCommissionAmount)).toBe(16000);
  });
});
