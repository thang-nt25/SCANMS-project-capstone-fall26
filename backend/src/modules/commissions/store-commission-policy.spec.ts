import { Prisma } from '@prisma/client';
import { readStorePolicies, readStoreCommissionPolicy, storeStandardRate, assertDealRate, monthlyRewardLimit, resolveStoreProductCommission } from './store-commission-policy';
import { ENTRY_CATEGORIES, CATEGORY_POLICY_ACTION } from './category-commission-policy';

function fixture(code:string) {
 const category=ENTRY_CATEGORIES.find(row=>row.code===code)!;
 const values={...category,baseRate:Number(category.baseRate),shopApprovalMaxRate:Number(category.shopApprovalMaxRate),adminCeilingRate:Number(category.adminCeilingRate),tierMultipliers:{bronze:1,silver:1.08,gold:1.16,diamond:1.25}};
 const db:any={store:{findUnique:jest.fn(async()=>({id:'store',categoryName:category.name}))},$queryRaw:jest.fn(async()=>[]),
  auditLog:{findMany:jest.fn(async()=>[]),findFirst:jest.fn(async({where})=>where.action.in.includes(CATEGORY_POLICY_ACTION)?{id:'industry-v1',details:{after:values}}:null)}};
 return {db,values};
}
describe('shared store industry policy',()=>{
 it.each(ENTRY_CATEGORIES)('uses the published $code policy in Deal, voucher, rewards and new order calculations',async category=>{
  const {db}=fixture(category.code);const policy=await readStoreCommissionPolicy(db,'store',true);
  expect(policy).toMatchObject({baseRate:category.baseRate,approvalThreshold:category.shopApprovalMaxRate,maxRate:category.adminCeilingRate,maxVoucherRate:category.maxVoucherRate,maxMonthlyBonusRate:category.maxMonthlyBonusRate,version:'industry-v1'});
  const standard=storeStandardRate(policy,'Diamond');expect(standard).toBe(Math.round(category.baseRate*1.25*10)/10);
  expect(()=>assertDealRate(policy,standard,standard)).toThrow();
  expect(()=>assertDealRate(policy,category.adminCeilingRate+0.1,standard)).toThrow();
  expect(()=>assertDealRate(policy,category.adminCeilingRate,standard)).not.toThrow();
  expect(monthlyRewardLimit(policy,10000000)?.toNumber()).toBe(category.maxMonthlyBonusRate*100000);
  expect(resolveStoreProductCommission(policy,{},'Diamond').standardRate).toBe(standard);
 });
 it('reads updated industry limits for a pending decision without rewriting a captured order policy',async()=>{
  const {db,values}=fixture('COSMETICS');const before=await readStoreCommissionPolicy(db,'store');
  const snapshot=resolveStoreProductCommission(before,{},'Silver');
  values.shopApprovalMaxRate=16;values.baseRate=11;
  const after=await readStoreCommissionPolicy(db,'store');
  expect(after.approvalThreshold).toBe(16);expect(snapshot.standardRate).toBe(13);
  expect(storeStandardRate(after,'Silver')).toBe(11.9);
 });
 it('activates per-category default rates immediately when Admin has not saved an override and falls back for unknown categories',async()=>{
  const {db}=fixture('ELECTRONICS');db.auditLog.findFirst.mockResolvedValue(null);
  const policy=await readStoreCommissionPolicy(db,'store');expect(policy.baseRate).toBe(4);
  expect(policy.approvalThreshold).toBe(7);expect(policy.maxRate).toBe(10);expect(policy.version).toBe('industry-default');
  db.store.findUnique.mockResolvedValueOnce({id:'unknown',categoryName:'Khác'});
  const unknown=await readStoreCommissionPolicy(db,'unknown');expect(unknown.baseRate).toBe(10);
  expect(unknown.categoryPolicy).toBeNull();expect(unknown.maxMonthlyBonusRate).toBeNull();
 });
 it('allows Admin-configured Shop approval above 16% and Admin ceiling above 25% without clipping',async()=>{
  const {db,values}=fixture('COSMETICS');values.shopApprovalMaxRate=18;values.adminCeilingRate=30;
  const policy=await readStoreCommissionPolicy(db,'store');
  expect(policy.approvalThreshold).toBe(18);expect(policy.maxRate).toBe(30);
 });
 it('fails closed for a damaged published industry policy',async()=>{
  const {db,values}=fixture('COSMETICS');values.adminCeilingRate=99;
  await expect(readStoreCommissionPolicy(db,'store')).rejects.toThrow();
 });
});

it('shares industry reads across 21 stores and keeps individual limits', async()=>{
 const category=ENTRY_CATEGORIES[0];
 const {db}=fixture(category.code);
 const stores=Array.from({length:21},(_,i)=>({id:String(i),categoryName:category.name}));
 const event={id:'v2',action:'DEAL_LIMITS:1',details:{after:{approval:13,ceiling:20}}};
 db.auditLog.findMany.mockImplementation(async ({where}:any)=>
   where.action==='DEAL_LIMITS:1'||where.action?.in?.includes(event.action)?[event]:[]);
 const batch=await readStorePolicies(db,stores);
 expect(db.auditLog.findFirst).toHaveBeenCalledTimes(1);
 expect(batch[1].storeVersion).toBe('v2');
 expect(batch).toEqual(await Promise.all(stores.map(store=>readStoreCommissionPolicy(db,store))));
});
