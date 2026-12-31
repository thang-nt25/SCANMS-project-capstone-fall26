import { BadRequestException } from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';
import { CATEGORY_POLICY_ACTION, ENTRY_CATEGORIES, entryCategory, entryTierRates, EntryPolicyValues } from './category-commission-policy';

export const SCHEDULE = 'CATEGORY_POLICY_ANNOUNCED';
export const REVOKE = 'CATEGORY_POLICY_WITHDRAWN';
export const FEEDBACK = 'CATEGORY_POLICY_FEEDBACK';
const offset = 7 * 3600000;
export function noticeDate(now: Date, requested?: string) {
  const local = new Date(now.getTime()+offset);
  const year = local.getUTCFullYear(), month = local.getUTCMonth();
  const last = new Date(Date.UTC(year,month+2,0)).getUTCDate();
  const earliest = new Date(local);
  earliest.setUTCMonth(month+1, Math.min(last,local.getUTCDate()));
  const day = requested ?? earliest.toISOString().slice(0,10);
  const at = new Date(day+local.toISOString().slice(10));
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(+at) || at.toISOString().slice(0,10)!==day || at<earliest)
    throw new BadRequestException('Ngày áp dụng phải cách ngày công bố ít nhất một tháng theo giờ Việt Nam.');
  return new Date(+at-offset);
}

export const categoryEvents = (code:string) => ({
  action:{in:[CATEGORY_POLICY_ACTION,SCHEDULE]},details:{path:['code'],equals:code}
});
export type Snapshot = EntryPolicyValues & {version:string;updatedAt:string;reason:string};
// Older published snapshots allowed a 30% ceiling. Keep the audit record intact.
function effectiveSnapshot(snapshot: Snapshot): Snapshot {
  if (snapshot.adminCeilingRate !== 30) return snapshot;
  return { ...snapshot, adminCeilingRate: 25 };
}
// Resolve at read time, including after a restart. A withdrawn announcement never becomes active.
export async function categoryState(db:Pick<Prisma.TransactionClient,'auditLog'>,code:string) {
  const latest=await db.auditLog.findFirst({where:categoryEvents(code),orderBy:[{createdAt:'desc'},{id:'desc'}]});
  if(!latest)return {current:null,pending:null};
  const d=latest.details as any;
  if(latest.action===SCHEDULE){
    if(!Number.isFinite(Date.parse(d?.effectiveAt)))throw new BadRequestException('Thiếu thời điểm áp dụng chính sách.');
    const withdrawn=await db.auditLog.findFirst({where:{action:REVOKE,details:{path:['policyId'],equals:latest.id}},select:{id:true}});
    if(withdrawn || Date.parse(d.effectiveAt)>Date.now())return {
      current:d.previous ? effectiveSnapshot(d.previous) : null,
      pending:withdrawn?null:{id:latest.id,code,name:ENTRY_CATEGORIES.find(c=>c.code===code)!.name,
        publishedAt:latest.createdAt.toISOString(),effectiveAt:d.effectiveAt as string,reason:d.reason as string,
        changes:d.changes as ReturnType<typeof compareRates>,after:d.after as EntryPolicyValues}
    };
  }
  if(!d?.after)throw new BadRequestException('Dữ liệu chính sách ngành không hợp lệ.');
  return {current:effectiveSnapshot({...d.after,version:latest.id,updatedAt:d.effectiveAt??latest.createdAt?.toISOString(),reason:d.reason}),pending:null};
}

export function compareRates(before:EntryPolicyValues,after:EntryPolicyValues) {
  const rates=(p:EntryPolicyValues)=>{
    const t=entryTierRates(p);
    return [t.bronze,t.silver,t.gold,t.diamond,p.shopApprovalMaxRate,p.adminCeilingRate,p.maxVoucherRate,p.maxMonthlyBonusRate];
  };
  const old=rates(before),next=rates(after);
  return ['Đồng','Bạc','Vàng','Kim Cương','Shop tự duyệt','Trần hoa hồng','Voucher tối đa','Thưởng tháng']
    .map((label,i)=>({label,before:old[i],after:next[i],delta:Number((next[i]-old[i]).toFixed(2))}));
}

export async function audience(db:Prisma.TransactionClient,code:string,actor?:string){
  const stores=await db.store.findMany({where:{isDeleted:false,deletedAt:null},select:{id:true,categoryName:true}});
  const ids=stores.filter(s=>entryCategory(s.categoryName??'')===code).map(s=>s.id);
  return db.user.findMany({where:{id:actor,isDeleted:false,isActive:true,OR:[
    {role:{in:[UserRole.SYSTEM_ADMIN,UserRole.SYSTEM_MANAGER]}},
    {role:UserRole.SHOP_MANAGER,OR:[{storeId:{in:ids}},{stores:{some:{id:{in:ids}}}}]},
    {role:UserRole.COLLABORATOR,OR:[
      {storeCollaborations:{some:{storeId:{in:ids},status:'APPROVED'}}},
      {referralLinks:{some:{storeId:{in:ids},status:'ACTIVE',OR:[{expiresAt:null},{expiresAt:{gt:new Date()}}]}}}
    ]}
  ]},select:{id:true}});
}

export async function notifyPolicy(db:Prisma.TransactionClient,code:string,policyId:string,message:string,withdrawn=false){
  const recipients=await audience(db,code);
  if(withdrawn){
    const original=await db.notification.findMany({where:{type:SCHEDULE,data:{path:['policyId'],equals:policyId},
      user:{isActive:true,isDeleted:false,role:{not:UserRole.CUSTOMER}}},select:{userId:true}});
    const ids=new Set(recipients.map(r=>r.id));
    for(const {userId} of original)if(!ids.has(userId)){recipients.push({id:userId});ids.add(userId);}
  }
  const name=ENTRY_CATEGORIES.find(c=>c.code===code)!.name;
  await db.notification.createMany({data:recipients.map(({id})=>({
    userId:id,title:(withdrawn?'Đã thu hồi thay đổi hoa hồng · ':'Sắp thay đổi hoa hồng · ')+name,
    message,type:withdrawn?REVOKE:SCHEDULE,data:{code,policyId}
  }))});
}
