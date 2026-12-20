import { Prisma } from '@prisma/client';
import { readStoreCommissionPolicy, storeStandardRate, assertDealRate, monthlyRewardLimit, resolveStoreProductCommission } from './store-commission-policy';
import { ENTRY_CATEGORIES, CATEGORY_POLICY_ACTION } from './category-commission-policy';

function fixture(code:string) {
 const category=ENTRY_CATEGORIES.find(row=>row.code===code)!;
 const values={...category,tierMultipliers:{bronze:1,silver:1.08,gold:1.16,diamond:1.25}};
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
 it('does not silently activate suggested industry rates before Admin saves',async()=>{
  const {db}=fixture('ELECTRONICS');db.auditLog.findFirst.mockResolvedValue(null);
  const policy=await readStoreCommissionPolicy(db,'store');expect(policy.baseRate).toBe(10);
  expect(policy.categoryPolicy).toBeNull();expect(policy.maxMonthlyBonusRate).toBeNull();
 });
 it('fails closed for a damaged published industry policy',async()=>{
  const {db,values}=fixture('COSMETICS');values.adminCeilingRate=99;
  await expect(readStoreCommissionPolicy(db,'store')).rejects.toThrow();
 });
});
