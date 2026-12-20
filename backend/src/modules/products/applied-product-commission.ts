import { BadRequestException } from '@nestjs/common';
import { type CommissionSettings } from '../commissions/commission-settings';
import { tierBonusByName } from '../commissions/commission-policy';

export const PRODUCT_CATEGORY_POLICY_SCOPE = 'PRODUCT_CATEGORY_POLICY_V1';
export const PRODUCT_TIERS = ['bronze', 'silver', 'gold', 'diamond'] as const;
export type ProductTier = typeof PRODUCT_TIERS[number];
export function knownProductTier(name=''):ProductTier | null {
  const key=name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  if(/diamond|kim cuong/.test(key))return 'diamond';
  if(/gold|vang/.test(key))return 'gold';
  if(/silver|bac/.test(key))return 'silver';
  return /bronze|[dđ]ong/.test(key) ? 'bronze' : null;
}
export function productTierCode(name=''):ProductTier {
  return knownProductTier(name) ?? 'bronze';
}

/** A server-authored product policy. Legacy estimate snapshots never change earnings. */
export function appliedProductPolicy(attributes:unknown) {
  const raw=(attributes as any)?.entryPolicySnapshot;
  if(typeof raw!=='string')return null;
  let snapshot:any;
  try{snapshot=JSON.parse(raw);}catch{return null;}
  if(snapshot.scope!==PRODUCT_CATEGORY_POLICY_SCOPE)return null;
  const policy=snapshot.categoryPolicy;
  if(!policy)return null;
  const multipliers=PRODUCT_TIERS.map(key=>policy.tierMultipliers?.[key]);
  if(!Number.isFinite(policy.baseRate)||policy.baseRate<=0||!Number.isFinite(policy.adminCeilingRate)||
    policy.adminCeilingRate<policy.baseRate||policy.adminCeilingRate>25||
    multipliers.some(n=>!Number.isFinite(n)||n<1||n>2))
    throw new BadRequestException('Chính sách ngành lưu trên sản phẩm không hợp lệ. Cần quản trị kiểm tra.');
  return {version:String(snapshot.version),categoryCode:String(snapshot.categoryCode),baseRate:Number(policy.baseRate),
    maxRate:Number(policy.adminCeilingRate),tierMultipliers:policy.tierMultipliers as Record<ProductTier,number>};
}

export function resolveProductCommission(attributes:unknown, tierName:string, fallback:CommissionSettings) {
  const policy=appliedProductPolicy(attributes);
  const tierCode=productTierCode(tierName);
  if(!policy)return {baseRate:fallback.baseRate,maxRate:fallback.maxRate,
    standardRate:Math.min(fallback.maxRate,fallback.baseRate+tierBonusByName(tierName,fallback)),
    tierCode,multiplier:null,categoryCode:null,version:null};
  const multiplier=policy.tierMultipliers[tierCode];
  return {...policy,tierCode,multiplier,standardRate:Math.min(policy.maxRate,Math.round(policy.baseRate*multiplier*10)/10)};
}

export function productPolicyAttributes(product:{variants?:Array<{attributes?:unknown;isActive?:boolean}>},variant?:{attributes?:unknown}|null) {
  return variant?.attributes ?? product.variants?.find(item=>item.isActive!==false)?.attributes;
}
