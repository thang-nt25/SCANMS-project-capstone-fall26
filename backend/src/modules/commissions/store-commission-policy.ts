import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { readCommissionSettings } from './commission-settings';
import { tierBonusByName } from './commission-policy';
import { resolveProductCommission, productTierCode } from '../products/applied-product-commission';
import { defaultEntryPolicy, entryCategory, validateEntryPolicy, industryReserve } from './category-commission-policy';
import { categoryState } from './category-notice';

export async function readStoreCommissionPolicy(db: Prisma.TransactionClient, store: string | { id: string; categoryName?: string | null }, lock = false) {
  const record = typeof store === 'string' ? await db.store.findUnique({ where: { id: store }, select: { id: true, categoryName: true } }) : store;
  if (!record) throw new NotFoundException('Không tìm thấy cửa hàng.');
  const code = entryCategory(record.categoryName || '');
  if (lock && code) await db.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${`entry-policy:${code}`},0))`;
  if (lock) await db.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${'deal-limits:'+record.id},0))`;
  const [global, events] = await Promise.all([
    readCommissionSettings(db),
    db.auditLog.findMany({where:{action:'DEAL_LIMITS:'+record.id},orderBy:[{createdAt:'desc'},{id:'desc'}],take:1}),
  ]);
  const override = events.find(e=>e.action==='DEAL_LIMITS:'+record.id);
  const current = code ? (await categoryState(db,code)).current : null;
  return resolveStorePolicy(record,code,global,current,override);
}

export async function readStorePolicies(db: Prisma.TransactionClient, stores: {id:string; categoryName?:string|null}[]) {
  if (!stores.length) return [];
  const codes = stores.map(store=>entryCategory(store.categoryName || ''));
  const [global, events, states] = await Promise.all([
    readCommissionSettings(db),
    db.auditLog.findMany({
      where:{action:{in:stores.map(store=>'DEAL_LIMITS:'+store.id)}},
      orderBy:[{createdAt:'desc'},{id:'desc'}], distinct:['action'],
      select:{action:true,id:true,details:true},
    }),
    Promise.all([...new Set(codes)].map(async code =>
      [code, code ? (await categoryState(db,code)).current : null] as const)),
  ]);
  const overrides = new Map(events.map(event=>[event.action,event]));
  const current = new Map(states);
  return stores.map((store,i)=>resolveStorePolicy(store,codes[i],global,
    current.get(codes[i]) ?? null,overrides.get('DEAL_LIMITS:'+store.id)));
}

function resolveStorePolicy(record:{id:string}, code:ReturnType<typeof entryCategory>,
  global:Awaited<ReturnType<typeof readCommissionSettings>>,
  current:Awaited<ReturnType<typeof categoryState>>['current'],
  override?:{id:string;details:unknown}) {
  const limits = (override?.details as {after?:{approval:number; ceiling:number}} | null)?.after;
  const category = current ? {
    baseRate:current.baseRate, shopApprovalMaxRate:current.shopApprovalMaxRate, adminCeilingRate:current.adminCeilingRate,
    maxVoucherRate:current.maxVoucherRate, maxMonthlyBonusRate:current.maxMonthlyBonusRate, tierMultipliers:current.tierMultipliers
  } : defaultEntryPolicy(code);
  if (category) validateEntryPolicy(category);
  const industryMax = Math.min(50, category?.adminCeilingRate ?? global.maxRate);
  const industryApproval = Math.min(industryMax, category?.shopApprovalMaxRate ?? global.approvalThreshold);
  const base = category?.baseRate ?? global.baseRate;
  const maxRate = Math.min(industryMax, Math.max(base, limits?.ceiling ?? industryMax));
  return {
    industryMax, industryApproval, storeVersion: override?.id ?? 'default', limits,
    ...global, storeId: record.id, categoryCode: code, categoryPolicy: category,
    pricing:industryReserve(code,category,global),
    version: current?.version ?? (category ? 'industry-default' : global.version),
    baseRate: category?.baseRate ?? global.baseRate,
    approvalThreshold: Math.min(industryApproval, maxRate, limits?.approval ?? industryApproval),
    maxRate,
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
    throw new BadRequestException(`Hoa hồng Deal phải cao hơn ${standard}% tiêu chuẩn và không vượt ${policy.maxRate}% áp dụng cho cửa hàng.`);
}
export function monthlyRewardLimit(policy: StoreCommissionPolicy, target: Prisma.Decimal.Value) {
  return policy.maxMonthlyBonusRate == null ? null : new Prisma.Decimal(target).mul(policy.maxMonthlyBonusRate).div(100);
}

export function resolveStoreProductCommission(policy: StoreCommissionPolicy, attributes: unknown, tierName: string) {
  if(!policy.categoryPolicy) {
    const item = resolveProductCommission(attributes,tierName,policy);
    return {...item,maxRate:Math.min(item.maxRate,policy.maxRate),standardRate:Math.min(item.standardRate,policy.maxRate)};
  }
  const tierCode=productTierCode(tierName);
  return {baseRate:policy.baseRate,maxRate:policy.maxRate,standardRate:storeStandardRate(policy,tierName),tierCode,
    multiplier:policy.categoryPolicy.tierMultipliers[tierCode],categoryCode:policy.categoryCode,version:policy.version};
}
