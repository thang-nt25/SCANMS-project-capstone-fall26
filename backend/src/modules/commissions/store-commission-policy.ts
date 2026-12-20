import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { readCommissionSettings } from './commission-settings';
import { tierBonusByName } from './commission-policy';
import { resolveProductCommission, productTierCode } from '../products/applied-product-commission';
import { entryCategory, validateEntryPolicy, industryReserve } from './category-commission-policy';
import { categoryState } from './category-notice';

export async function readStoreCommissionPolicy(db: Prisma.TransactionClient, store: string | { id: string; categoryName?: string | null }, lock = false) {
  const record = typeof store === 'string' ? await db.store.findUnique({ where: { id: store }, select: { id: true, categoryName: true } }) : store;
  if (!record) throw new NotFoundException('Không tìm thấy cửa hàng.');
  const code = entryCategory(record.categoryName || '');
  if (lock && code) await db.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${`entry-policy:${code}`},0))`;
  const global = await readCommissionSettings(db);
  const current = code ? (await categoryState(db,code)).current : null;
  const category = current && {
    baseRate:current.baseRate, shopApprovalMaxRate:current.shopApprovalMaxRate, adminCeilingRate:current.adminCeilingRate,
    maxVoucherRate:current.maxVoucherRate, maxMonthlyBonusRate:current.maxMonthlyBonusRate, tierMultipliers:current.tierMultipliers
  };
  if (category) validateEntryPolicy(category);
  return {
    ...global, storeId: record.id, categoryCode: code, categoryPolicy: category,
    pricing:industryReserve(code,category,global),
    version: current?.version ?? global.version,
    baseRate: category?.baseRate ?? global.baseRate,
    approvalThreshold: category?.shopApprovalMaxRate ?? global.approvalThreshold,
    maxRate: category?.adminCeilingRate ?? global.maxRate,
    maxVoucherRate: category?.maxVoucherRate ?? 20,
    maxMonthlyBonusRate: category?.maxMonthlyBonusRate ?? null,
  };
}
export type StoreCommissionPolicy = Awaited<ReturnType<typeof readStoreCommissionPolicy>>;
export function storeStandardRate(policy: StoreCommissionPolicy, tierName = '') {
  const multiplier = policy.categoryPolicy?.tierMultipliers[productTierCode(tierName)];
  return Math.min(policy.maxRate, multiplier == null
    ? policy.baseRate + tierBonusByName(tierName, policy)
    : Math.round(policy.baseRate * multiplier * 10) / 10);
}
export function assertDealRate(policy: StoreCommissionPolicy, rate: number, standard: number) {
  if (!Number.isFinite(rate) || rate <= standard || rate > policy.maxRate)
    throw new BadRequestException(`Hoa hồng Deal phải cao hơn ${standard}% tiêu chuẩn và không vượt ${policy.maxRate}% của ngành.`);
}
export function monthlyRewardLimit(policy: StoreCommissionPolicy, target: Prisma.Decimal.Value) {
  return policy.maxMonthlyBonusRate == null ? null : new Prisma.Decimal(target).mul(policy.maxMonthlyBonusRate).div(100);
}

export function resolveStoreProductCommission(policy: StoreCommissionPolicy, attributes: unknown, tierName: string) {
  if(!policy.categoryPolicy)return resolveProductCommission(attributes,tierName,policy);
  const tierCode=productTierCode(tierName);
  return {baseRate:policy.baseRate,maxRate:policy.maxRate,standardRate:storeStandardRate(policy,tierName),tierCode,
    multiplier:policy.categoryPolicy.tierMultipliers[tierCode],categoryCode:policy.categoryCode,version:policy.version};
}
