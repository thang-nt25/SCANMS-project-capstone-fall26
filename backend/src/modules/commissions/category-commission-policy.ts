import { BadRequestException } from '@nestjs/common';

export const CATEGORY_POLICY_ACTION = 'CATEGORY_PRODUCT_ENTRY_POLICY_PUBLISHED';
export const ENTRY_CATEGORIES = [
  {code:'COSMETICS',name:'Mỹ phẩm & Chăm sóc da',baseRate:12,shopApprovalMaxRate:18,adminCeilingRate:25,maxVoucherRate:10,maxMonthlyBonusRate:5},
  {code:'HEALTH',name:'Dinh dưỡng & Sức khỏe',baseRate:10,shopApprovalMaxRate:15,adminCeilingRate:20,maxVoucherRate:10,maxMonthlyBonusRate:4},
  {code:'FASHION',name:'Thời trang & Đồ thể thao',baseRate:8,shopApprovalMaxRate:13,adminCeilingRate:18,maxVoucherRate:8,maxMonthlyBonusRate:3},
  {code:'ELECTRONICS',name:'Điện tử & Gia dụng thông minh',baseRate:4,shopApprovalMaxRate:7,adminCeilingRate:10,maxVoucherRate:5,maxMonthlyBonusRate:2},
] as const;
export type EntryCategory = typeof ENTRY_CATEGORIES[number]['code'];

// Pricing estimates only. Never change payable commission, Deal or voucher limits here.
export function industryReserve(code:EntryCategory|null, current:EntryPolicyValues|null,
  actual:{baseRate:number;maxRate:number;tierBonuses:Record<string,number>},
  fallback?:{voucherPercent:number;commissionPercent:number}){
  const rates=current??ENTRY_CATEGORIES.find(c=>c.code===code);
  if(!rates)return {
    voucherPercent:fallback?.voucherPercent??20,
    commissionPercent:fallback?.commissionPercent??actual.maxRate,monthlyBonusPercent:0,
  };
  // A new industry estimate must cover the highest still-effective standard tier.
  const standard=current?0:Math.min(actual.maxRate,actual.baseRate+Math.max(0,...Object.values(actual.tierBonuses)));
  return {voucherPercent:rates.maxVoucherRate,commissionPercent:Math.max(standard,rates.adminCeilingRate),
    monthlyBonusPercent:rates.maxMonthlyBonusRate};
}
export interface EntryPolicyValues {
  baseRate:number;shopApprovalMaxRate:number;adminCeilingRate:number;maxVoucherRate:number;maxMonthlyBonusRate:number;
  tierMultipliers: {bronze:number;silver:number;gold:number;diamond:number};
}
export const DEFAULT_TIER_MULTIPLIERS: EntryPolicyValues['tierMultipliers'] = {
  bronze: 1, silver: 1.08, gold: 1.16, diamond: 1.25,
};
export function defaultEntryPolicy(code: EntryCategory | null): EntryPolicyValues | null {
  const row = ENTRY_CATEGORIES.find((c) => c.code === code);
  if (!row) return null;
  return {
    baseRate: row.baseRate,
    shopApprovalMaxRate: row.shopApprovalMaxRate,
    adminCeilingRate: row.adminCeilingRate,
    maxVoucherRate: row.maxVoucherRate,
    maxMonthlyBonusRate: row.maxMonthlyBonusRate,
    tierMultipliers: { ...DEFAULT_TIER_MULTIPLIERS },
  };
}
export function entryCategory(category = ''): EntryCategory | null {
  const value=category.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
  const exact=ENTRY_CATEGORIES.find(c=>c.code.toLowerCase()===value.trim());
  if(exact)return exact.code;
  if (/suc khoe|dinh duong|thuc pham|nutrition|health/.test(value)) return 'HEALTH';
  if (/my pham|cham soc|trang diem|skincare|beauty/.test(value)) return 'COSMETICS';
  if (/thoi trang|do tap|the thao|apparel|activewear/.test(value)) return 'FASHION';
  if (/dien tu|gia dung|cong nghe|thiet bi|smart|living/.test(value)) return 'ELECTRONICS';
  return null;
}
const tiers = ['bronze','silver','gold','diamond'] as const;
export function validateEntryPolicy(value: EntryPolicyValues) {
  const rates=[value.baseRate,value.shopApprovalMaxRate,value.adminCeilingRate,value.maxVoucherRate,value.maxMonthlyBonusRate];
  if (rates.some(n=>typeof n!=='number'||!Number.isFinite(n)||n<0||n>99.99||Math.abs(n*100-Math.round(n*100))>1e-7) ||
    value.baseRate<=0 || value.baseRate>value.shopApprovalMaxRate || value.shopApprovalMaxRate>value.adminCeilingRate ||
    value.adminCeilingRate>50 || value.maxVoucherRate>20 || value.adminCeilingRate+value.maxVoucherRate+value.maxMonthlyBonusRate>=100)
    throw new BadRequestException('Khung dự toán không hợp lệ: cơ bản ≤ ngưỡng Shop & Vận hành tự duyệt ≤ trần Admin (tối đa 50%); tổng dự phòng dưới 100%.');
  const multipliers=tiers.map(key=>value.tierMultipliers?.[key]);
  if (multipliers.some((n,index)=>typeof n!=='number'||!Number.isFinite(n)||n<1||n>2||Math.abs(n*1000000-Math.round(n*1000000))>1e-7||
    (index>0&&n<multipliers[index-1])||Math.round(value.baseRate*n*10)/10>value.adminCeilingRate))
    throw new BadRequestException('Hệ số bậc phải tăng dần, từ 1 đến 2 và không làm vượt trần Admin.');
}
export function entryTierRates(value: EntryPolicyValues) {
  return Object.fromEntries(tiers.map(tier=>[tier,Math.min(value.adminCeilingRate,Math.round(value.baseRate*value.tierMultipliers[tier]*10)/10)]));
}

