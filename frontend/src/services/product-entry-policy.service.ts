import { useQuery } from '@tanstack/react-query';
import api from './api';
export interface CategoryEntryValues {
  baseRate:number;shopApprovalMaxRate:number;adminCeilingRate:number;maxVoucherRate:number;maxMonthlyBonusRate:number;
  tierMultipliers:{bronze:number;silver:number;gold:number;diamond:number};
}
export interface StoreEntryPolicy {
  storeId:string;storeName:string;categoryName:string;categoryCode:string|null;version:string;
  mode:'CATEGORY_RESERVE'|'INDUSTRY_DEFAULT'|'CURRENT_POLICY_RESERVE';scope:'PRODUCT_CATEGORY_POLICY_V1';note:string;
  categoryPolicy:(CategoryEntryValues & {version:string})|null;
  actual:{baseRate:number;approvalThreshold:number;maxRate:number;version:string;tierRates:Record<string,number>};
  categoryTierRates:Record<string,number>|null;
  pricing:{voucherPercent:number;commissionPercent:number;monthlyBonusPercent:number};
}
export interface CategoryEntryRow {
  pending?:(PolicyNotice & {actorName?:string|null})|null;earliest?:string;baseline?:CategoryEntryValues;feedback?:PolicyResponse[];
  code:string;name:string;current:(CategoryEntryValues & {version:string;updatedAt:string;reason:string;actorName?:string|null;publishedAt?:string|null})|null;
  suggested:CategoryEntryValues;
}
export async function getStoreEntryPolicy(storeId?:string):Promise<StoreEntryPolicy> {
  const response:any=await api.get('/products/entry-policy',{params:{storeId},headers:{'x-skip-cache':'1'}});
  return response?.data??response;
}
export async function checkStoreEntryPrices(storeId:string,rows:Array<{floor:number;price:number}>):Promise<{policy:StoreEntryPolicy;rows:Array<{retained:number;shortage:number;minSafePrice:number}>}> {
  const response:any=await api.post('/products/entry-policy/check',{storeId,rows});
  return response?.data??response;
}
export const adminPolicyQuery = (userId?: string) => ({
  queryKey: ['admin-category-policies', userId] as const,
  queryFn: getCategoryEntryPolicies,
  staleTime: 15_000,
  refetchOnWindowFocus: false,
  retry: false,
});

export async function getCategoryEntryPolicies():Promise<CategoryEntryRow[]> {
  const response:any=await api.get('/products/category-entry-policies',{headers:{'x-skip-cache':'1'}});
  const rows = response?.data ?? response;
  if (!Array.isArray(rows)) throw new Error('Không tải được chính sách ngành.');
  return rows;
}
export interface PolicyResponse {id?:string;author:string;role?:string;avatarUrl?:string|null;storeLogo?:string|null;at:string;message:string;history?:{at:string;message:string}[]}
export interface RateChange {label:string;before:number;after:number;delta:number}
// Older announcements stored a separate base rate. New ones use the bronze tier.
export function baseRateChange(changes: RateChange[] = []) {
  return changes.find(change => change.label === 'Cơ bản')
    ?? changes.find(change => change.label === 'Đồng');
}

export interface PolicyNotice {id:string;code:string;name:string;reason:string;effectiveAt:string;publishedAt:string;changes:RateChange[];viewerTier?:string|null;myFeedback?:{id:string;message:string;at:string}|null}
export async function policyNotices():Promise<PolicyNotice[]> {
  const response:any=await api.get('/products/category-policy-notices',{headers:{'x-skip-cache':'1'}});
  return response?.data??response;
}
export function respondToPolicy(policy:PolicyNotice,message:string,revoke=false,revisionId?:string){
  return api.post(`/products/category-entry-policies/${policy.code}/${policy.id}/${revoke?'revoke':'feedback'}`,revoke?{reason:message}:{message,revisionId});
}
export async function saveCategoryEntryPolicy(code:string,value:CategoryEntryValues,expectedVersion:string,reason:string,effectiveDate?:string) {
  return api.put(`/products/category-entry-policies/${encodeURIComponent(code)}`,{
    baseRate:value.baseRate,shopApprovalMaxRate:value.shopApprovalMaxRate,adminCeilingRate:value.adminCeilingRate,
    maxVoucherRate:value.maxVoucherRate,maxMonthlyBonusRate:value.maxMonthlyBonusRate,
    tierMultipliers:{bronze:value.tierMultipliers.bronze,silver:value.tierMultipliers.silver,gold:value.tierMultipliers.gold,diamond:value.tierMultipliers.diamond},
    expectedVersion,reason,effectiveDate,
  });
}

export function useStoreEntryPolicy(storeId?:string,enabled=true){return useQuery({queryKey:['store-entry-policy',storeId],queryFn:()=>getStoreEntryPolicy(storeId),enabled:!!storeId&&enabled,staleTime:0,refetchOnWindowFocus:true});}

export interface CategoryPolicyHistory {
  total:number;page:number;pageSize:number;
  rows:Array<{id:string;publishedAt:string;reason:string;actorName:string;after:CategoryEntryValues;before:CategoryEntryValues|null;isCurrent:boolean;effectiveAt?:string;pending?:boolean;revoked?:{by:string;at:string;reason:string};feedback?:PolicyResponse[]}>;
}
export async function getCategoryPolicyHistory(code:string,page=1):Promise<CategoryPolicyHistory> {
  const response:any=await api.get(`/products/category-entry-policies/${encodeURIComponent(code)}/history`,{params:{page},headers:{'x-skip-cache':'1'}});
  return response?.data??response;
}
