import { Commission, DealBonusStatus, Prisma } from '@prisma/client';
import { WalletsService } from '../wallets/wallets.service';

/** Pending holds contain only standard income; unreleased Deal income is separate. */
export async function reversePendingIncome(
  wallets: WalletsService,
  tx: Prisma.TransactionClient,
  commission: Pick<Commission, 'id' | 'collaboratorId' | 'commissionAmount' | 'baseCommissionAmount' | 'dealBonusAmount' | 'dealBonusStatus' | 'storeWalletTracked'>,
  storeId: string,
) {
  const base = commission.baseCommissionAmount ?? commission.commissionAmount;
  if (base.gt(0)) {
    await wallets.reversePendingBalance(tx, commission.collaboratorId, base,
      { id: commission.id, type: 'COMMISSION' }, commission.storeWalletTracked ? storeId : undefined);
  }
  if (commission.dealBonusAmount?.gt(0) &&
      (commission.dealBonusStatus === DealBonusStatus.PENDING_KPI || commission.dealBonusStatus === DealBonusStatus.QUALIFIED)) {
    await wallets.forfeitConditionalDealBonus(tx, commission.collaboratorId, commission.dealBonusAmount, { id: commission.id, type: 'COMMISSION' });
    await tx.commission.update({ where: { id: commission.id }, data: { dealBonusStatus: DealBonusStatus.CLAWED_BACK } });
  }
}
