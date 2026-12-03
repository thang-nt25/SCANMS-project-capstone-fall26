import { Prisma, DealBonusStatus } from '@prisma/client';
import { reversePendingIncome } from './reverse-pending-income';

describe('pending income reversal', () => {
  it.each(['PENDING_KPI', 'QUALIFIED'] as const)('separates base and %s Deal holds', async status => {
    const wallets = { reversePendingBalance: jest.fn(), forfeitConditionalDealBonus: jest.fn() };
    const tx = { commission: { update: jest.fn() } };
    await reversePendingIncome(wallets as any, tx as any, {
      id: 'commission', collaboratorId: 'kol', commissionAmount: new Prisma.Decimal(62400),
      baseCommissionAmount: new Prisma.Decimal(42900), dealBonusAmount: new Prisma.Decimal(19500),
      dealBonusStatus: status, storeWalletTracked: true,
    }, 'shop');
    expect(wallets.reversePendingBalance.mock.calls[0][2].toString()).toBe('42900');
    expect(wallets.forfeitConditionalDealBonus.mock.calls[0][2].toString()).toBe('19500');
    expect(tx.commission.update).toHaveBeenCalledWith({ where: { id: 'commission' }, data: { dealBonusStatus: DealBonusStatus.CLAWED_BACK } });
  });
  it('supports legacy unsplit standard income without creating Deal deductions', async () => {
    const wallets = { reversePendingBalance: jest.fn(), forfeitConditionalDealBonus: jest.fn() };
    await reversePendingIncome(wallets as any, {} as any, {
      id: 'legacy', collaboratorId: 'kol', commissionAmount: new Prisma.Decimal(100),
      baseCommissionAmount: null, dealBonusAmount: null, dealBonusStatus: 'NONE', storeWalletTracked: false,
    }, 'shop');
    expect(wallets.reversePendingBalance.mock.calls[0][2].toString()).toBe('100');
    expect(wallets.forfeitConditionalDealBonus).not.toHaveBeenCalled();
  });
});
