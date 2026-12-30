import { CacheService } from '../../core/cache/cache.service';
import { CATEGORY_POLICY_ACTION, ENTRY_CATEGORIES, defaultEntryPolicy, entryCategory, validateEntryPolicy, entryTierRates, industryReserve, type EntryCategory, type EntryPolicyValues } from '../commissions/category-commission-policy';
export { ENTRY_CATEGORIES, entryCategory, validateEntryPolicy, entryTierRates } from '../commissions/category-commission-policy';
export type { EntryCategory, EntryPolicyValues } from '../commissions/category-commission-policy';
import { PRODUCT_CATEGORY_POLICY_SCOPE, knownProductTier } from './applied-product-commission';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, Optional } from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { managedStoreWhere } from '../../common/policies/store-access.policy';
import { readCommissionSettings } from '../commissions/commission-settings';
import { PricingEstimatePolicyService } from '../pricing/pricing-estimate-policy.service';
import { calculateMinSafePrice } from '../pricing/pricing-math';
import { IsBoolean, IsNumber, IsObject, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { categoryState, categoryEvents, compareRates, audience, noticeDate, notifyPolicy, SCHEDULE, REVOKE, FEEDBACK } from '../commissions/category-notice';
const tiers=['bronze','silver','gold','diamond'] as const;
export class PublishProductEntryPolicyDto implements EntryPolicyValues {
  @IsNumber() baseRate:number;
  @IsNumber() shopApprovalMaxRate:number;
  @IsNumber() adminCeilingRate:number;
  @IsNumber() maxVoucherRate:number;
  @IsNumber() maxMonthlyBonusRate:number;
  @IsObject() tierMultipliers:EntryPolicyValues['tierMultipliers'];
  @IsOptional() @IsString() effectiveDate?:string;
  @IsOptional() @IsBoolean() applyImmediately?:boolean;
  @IsString() expectedVersion:string;
  @IsString() @MinLength(10) @MaxLength(1000) reason:string;
}
/** Scheduled changes are resolved on read. Existing order snapshots stay immutable. */
@Injectable()
export class ProductEntryPolicyService {
  constructor(private readonly prisma:PrismaService, private readonly estimates:PricingEstimatePolicyService, @Optional() private readonly cache?:CacheService) {}
  private async configured(code:EntryCategory, client:Pick<Prisma.TransactionClient,'auditLog'>=this.prisma) {
    const {current}=await categoryState(client,code);
    if(current)validateEntryPolicy(current);
    return current;
  }
  private async baseline(db:Prisma.TransactionClient){
    const actual=await readCommissionSettings(db);
    return {baseRate:actual.baseRate,shopApprovalMaxRate:actual.approvalThreshold,adminCeilingRate:actual.maxRate,
      maxVoucherRate:20,maxMonthlyBonusRate:0,tierMultipliers:Object.fromEntries(tiers.map(k=>[k,1+actual.tierBonuses[k]/actual.baseRate])) as EntryPolicyValues['tierMultipliers']};
  }
  async administration(role:UserRole) {
    if(role!==UserRole.SYSTEM_ADMIN)throw new ForbiddenException();
    const baseline=await this.baseline(this.prisma);
    const rows=await Promise.all(ENTRY_CATEGORIES.map(async category=>{
      const {current,pending}=await categoryState(this.prisma,category.code);
      const feedback=pending?await this.responses(this.prisma,pending.id):[];
      const activeDefault=defaultEntryPolicy(category.code)??baseline;
      return {...category,current,pending,feedback,baseline:current??activeDefault,earliest:noticeDate(new Date()).toISOString(),
        suggested:{...category,tierMultipliers:{bronze:1,silver:1.08,gold:1.16,diamond:1.25}}};
    }));
    // A pending announcement can have a different author from the active version.
    const versions=rows.flatMap(row=>[...(row.current?[row.current.version]:[]), ...(row.pending?[row.pending.id]:[])]);
    const events=versions.length?await this.prisma.auditLog.findMany({
      where:{id:{in:versions}},
      select:{id:true,createdAt:true,user:{select:{fullName:true}}},
    }):[];
    const byVersion=new Map(events.map(event=>[event.id,event]));
    return rows.map(row=>{
      const event=row.current?byVersion.get(row.current.version):undefined;
      return {...row,
        pending:row.pending && {...row.pending,actorName:byVersion.get(row.pending.id)?.user?.fullName??null},
        current:row.current && {...row.current,
        actorName:event?.user?.fullName??null,publishedAt:event?.createdAt.toISOString()??null}};
    });
  }
  private async responses(db:Prisma.TransactionClient,id:string){
    const rows=await db.auditLog.findMany({where:{action:FEEDBACK,details:{path:['policyId'],equals:id}},
      orderBy:[{createdAt:'desc'},{id:'desc'}],select:{id:true,userId:true,createdAt:true,user:{select:{
        fullName:true,role:true,avatarUrl:true,managedStore:{select:{logoUrl:true}},stores:{take:1,select:{logoUrl:true}},
      }},details:true}});
    const groups=new Map<string,typeof rows>();
    for(const r of rows){
      const key=r.userId??r.id;
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key)!.push(r);
    }
    return [...groups.values()].map(([r,...older])=>({id:r.id,author:r.user?.fullName||'Tài khoản không còn hoạt động',
      history:older.map(v=>({at:v.createdAt,message:(v.details as any).message})),
      role:r.user?.role,avatarUrl:r.user?.avatarUrl,
      storeLogo:r.user?.role===UserRole.SHOP_MANAGER?r.user.managedStore?.logoUrl||r.user.stores?.[0]?.logoUrl:undefined,
      at:r.createdAt,message:(r.details as any).message}));
  }
  private async latestFeedback(db:Prisma.TransactionClient,id:string,actor:string){
    const row=await db.auditLog.findFirst({where:{action:FEEDBACK,userId:actor,details:{path:['policyId'],equals:id}},
      orderBy:[{createdAt:'desc'},{id:'desc'}],select:{id:true,createdAt:true,details:true}});
    return row?{id:row.id,at:row.createdAt,message:(row.details as any).message as string}:null;
  }
  async notices(actor:string,role:UserRole){
    if(role===UserRole.CUSTOMER)return [];
    type Pending=NonNullable<Awaited<ReturnType<typeof categoryState>>['pending']>;
    const result:Array<Pending & {myFeedback:{id:string;at:Date;message:string}|null}>=[];
    for(const {code} of ENTRY_CATEGORIES){
      const {pending}=await categoryState(this.prisma,code);
      if(pending && (await audience(this.prisma,code,actor)).length)result.push({...pending,myFeedback:await this.latestFeedback(this.prisma,pending.id,actor)});
    }
    if(role!==UserRole.COLLABORATOR || !result.length)return result;
    const profile=await this.prisma.collaboratorProfile.findUnique({
      where:{userId:actor},select:{tier:{select:{name:true}}}
    });
    const code=knownProductTier(profile?.tier?.name);
    const viewerTier=code?{bronze:'Đồng',silver:'Bạc',gold:'Vàng',diamond:'Kim Cương'}[code]:null;
    return result.map(notice=>({...notice,viewerTier}));
  }
  async respond(actor:string,role:UserRole,code:string,id:string,message:string,revoke=false,revisionId?:string){
    if(revoke && role!==UserRole.SYSTEM_ADMIN)throw new ForbiddenException();
    if(typeof message!=='string'||message.trim().length<5||message.length>1000)throw new BadRequestException('Nhập nội dung từ 5 đến 1.000 ký tự.');
    if(!ENTRY_CATEGORIES.some(c=>c.code===code))throw new BadRequestException('Ngành hàng không hợp lệ.');
    return this.prisma.$transaction(async tx=>{
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${`entry-policy:${code}`},0))`;
      if(!(await audience(tx,code,actor)).length)throw new ForbiddenException();
      const {pending}=await categoryState(tx,code);
      if(!pending||pending.id!==id)throw new ConflictException('Chính sách không còn chờ áp dụng.');
      const previous=revoke?null:await this.latestFeedback(tx,id,actor);
      if(previous?.id!==revisionId)throw new ConflictException('Phản ánh đã thay đổi. Hãy mở lại để xem bản mới nhất.');
      if(previous?.message===message.trim())throw new BadRequestException('Nội dung phản ánh chưa thay đổi.');
      const createdAt=new Date(Math.max(Date.now(),previous?previous.at.getTime()+1:0));
      if(createdAt.getTime()>=Date.parse(pending.effectiveAt))throw new ConflictException('Chính sách đã có hiệu lực.');
      const saved=await tx.auditLog.create({data:{action:revoke?REVOKE:FEEDBACK,userId:actor,createdAt,
        details:{code,policyId:id,message:message.trim(),...(revoke?{}:previous?{previousId:previous.id}:{initialFeedback:true})}}});
      if(revoke){
        await notifyPolicy(tx,code,id,'Giữ nguyên chính sách hiện hành. Lý do thu hồi: '+message.trim(),true);
      }else{
        const admins=await tx.user.findMany({where:{isActive:true,isDeleted:false,role:UserRole.SYSTEM_ADMIN},select:{id:true}});
        await tx.notification.createMany({data:admins.map(u=>({userId:u.id,type:FEEDBACK,title:'Phản ánh về hoa hồng · '+pending.name,
          message:(previous?'Phản ánh đã được cập nhật.':'Có phản ánh mới.')+' Xem tại Chính sách thù lao theo ngành hàng.',data:{code,policyId:id}}))});
      }
      return {success:true,feedback:revoke?undefined:{id:saved.id,at:createdAt,message:message.trim()}};
    });
  }
  async history(role:UserRole,code:string,page=1) {
    if(role!==UserRole.SYSTEM_ADMIN)throw new ForbiddenException();
    if(!ENTRY_CATEGORIES.some(category=>category.code===code))throw new BadRequestException('Ngành hàng không hợp lệ.');
    if(!Number.isSafeInteger(page)||page<1||page>100000)throw new BadRequestException('Trang lịch sử không hợp lệ.');
    const where=categoryEvents(code);
    const pageSize=10;
    return this.prisma.$transaction(async tx=>{
      const total=await tx.auditLog.count({where});
      const events=await tx.auditLog.findMany({where,orderBy:[{createdAt:'desc'},{id:'desc'}],skip:(page-1)*pageSize,take:pageSize,
        select:{id:true,createdAt:true,details:true,user:{select:{fullName:true}}}});
      const state=await categoryState(tx,code);
      const rows=await Promise.all(events.map(async event=>{
        const details=event.details as any;
        const revoked=details.effectiveAt?await tx.auditLog.findFirst({where:{action:REVOKE,details:{path:['policyId'],equals:event.id}},
          select:{createdAt:true,user:{select:{fullName:true}},details:true}}):null;
        return {id:event.id,publishedAt:event.createdAt.toISOString(),effectiveAt:details.effectiveAt??event.createdAt.toISOString(),
          reason:details.reason,revoked:revoked?{at:revoked.createdAt,by:revoked.user?.fullName,reason:(revoked.details as any).message}:null,
          feedback:details.effectiveAt?await this.responses(tx,event.id):[],
          actorName:event.user?.fullName??'Tài khoản không còn hoạt động',
          after:details.after,before:details.before??null,isCurrent:state.current?.version===event.id,pending:state.pending?.id===event.id};
      }));
      return {total,page,pageSize,rows};
    },{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead});
  }
  async publish(actor:string,role:UserRole,code:string,dto:PublishProductEntryPolicyDto) {
    if(role!==UserRole.SYSTEM_ADMIN)throw new ForbiddenException('Chỉ Admin được cấu hình khung theo ngành.');
    if(!ENTRY_CATEGORIES.some(category=>category.code===code))throw new BadRequestException('Ngành hàng không hợp lệ.');
    validateEntryPolicy(dto);
    const actual=await readCommissionSettings(this.prisma);
    if(Math.max(actual.maxRate,dto.adminCeilingRate)+dto.maxVoucherRate+dto.maxMonthlyBonusRate>=100)
      throw new BadRequestException('Khung ngành không đủ dự phòng cho trần hoa hồng thực trả hiện hành.');
    if(!dto.reason?.trim()||dto.reason.trim().length<10||dto.reason.trim().length>1000)throw new BadRequestException('Nhập lý do từ 10 đến 1.000 ký tự.');
    // Whitelist values; never persist arbitrary request keys as business policy.
    const after:EntryPolicyValues={baseRate:dto.baseRate,shopApprovalMaxRate:dto.shopApprovalMaxRate,adminCeilingRate:dto.adminCeilingRate,
      maxVoucherRate:dto.maxVoucherRate,maxMonthlyBonusRate:dto.maxMonthlyBonusRate,
      tierMultipliers:Object.fromEntries(tiers.map(key=>[key,dto.tierMultipliers[key]])) as EntryPolicyValues['tierMultipliers']};
    const result=await this.prisma.$transaction(async tx=>{
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${`entry-policy:${code}`},0))`;
      const {current:before,pending}=await categoryState(tx,code);
      if(pending && !dto.applyImmediately)throw new ConflictException('Ngành đã có chính sách chờ áp dụng. Hãy thu hồi hoặc chọn áp dụng ngay.');
      if((before?.version??'unconfigured')!==dto.expectedVersion)throw new ConflictException('Khung ngành vừa thay đổi. Tải lại trước khi lưu.');
      const previous=before??defaultEntryPolicy(code as EntryCategory)??await this.baseline(tx);
      const changes=compareRates(previous,after);
      if(before && changes.every(c=>c.delta===0))throw new BadRequestException('Chưa có thay đổi so với chính sách hiện hành.');
      const now=new Date();
      let createdAt=now;
      if(pending && dto.applyImmediately){
        await tx.auditLog.create({data:{action:REVOKE,userId:actor,createdAt:now,
          details:{code,policyId:pending.id,message:'Thay thế bằng chính sách áp dụng ngay bởi Quản trị hệ thống.'}}});
        createdAt=new Date(now.getTime()+1);
      }
      const action=dto.applyImmediately?CATEGORY_POLICY_ACTION:SCHEDULE;
      const effectiveAt=dto.applyImmediately?createdAt.toISOString():noticeDate(createdAt,dto.effectiveDate).toISOString();
      const event=await tx.auditLog.create({data:{userId:actor,action,createdAt,
        details:{code,after:after as any,previous:before as any,before:previous as any,changes,effectiveAt,reason:dto.reason.trim(),scope:PRODUCT_CATEGORY_POLICY_SCOPE}}});
      const diff=changes.filter(c=>c.delta).map(c=>c.label+' '+c.before+'% → '+c.after+'%').join(' · ');
      const prefix=dto.applyImmediately?'Áp dụng ngay':'Từ '+new Date(effectiveAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});
      await notifyPolicy(tx,code,event.id,[prefix,diff,dto.reason.trim()].filter(Boolean).join(' · '));
      return {id:event.id,effectiveAt};
    });
    return result;
  }
  async forStore(actor:string,role:UserRole,storeId?:string, client:Prisma.TransactionClient = this.prisma) {
    if(![UserRole.SHOP_MANAGER,UserRole.SYSTEM_MANAGER,UserRole.SYSTEM_ADMIN,UserRole.COLLABORATOR].includes(role as any))throw new ForbiddenException();
    if(storeId!==undefined&&(typeof storeId!=='string'||storeId.length>100))throw new BadRequestException('Cửa hàng không hợp lệ.');
    if(role===UserRole.COLLABORATOR&&(!storeId||!await client.storeCollaborator.findFirst({where:{storeId,collaboratorId:actor,status:'APPROVED'},select:{id:true}})))throw new ForbiddenException('Bạn chưa hợp tác với cửa hàng này.');
    const store=await client.store.findFirst({where:{...(role===UserRole.SHOP_MANAGER?managedStoreWhere(actor):{isDeleted:false}),...(storeId?{id:storeId}:{})},select:{id:true,name:true,categoryName:true}});
    if(!store)throw new ForbiddenException('Không có quyền xem chính sách cửa hàng này.');
    if(role!==UserRole.SHOP_MANAGER&&!storeId)throw new BadRequestException('Chọn cửa hàng để xem khung ngành.');
    const [actual,globalEstimate]=await Promise.all([readCommissionSettings(client),this.estimates.read(client)]);
    const code=entryCategory(store.categoryName||'');
    const categoryPolicy=code?await this.configured(code,client):null;
    const activePolicy=categoryPolicy??defaultEntryPolicy(code);
    const pricing=industryReserve(code,activePolicy,actual,globalEstimate);
    if(pricing.voucherPercent+pricing.commissionPercent+pricing.monthlyBonusPercent>=100)
      throw new BadRequestException('Tổng dự phòng ngành và trần thực trả phải dưới 100%. Cần Admin điều chỉnh.');
    const actualTierRates=Object.fromEntries(tiers.map(tier=>[tier,Math.min(actual.maxRate,actual.baseRate+actual.tierBonuses[tier]) ]));
    const activeTierRates=activePolicy?entryTierRates(activePolicy):null;
    return {storeId:store.id,storeName:store.name,categoryName:store.categoryName,categoryCode:code,
      scope:PRODUCT_CATEGORY_POLICY_SCOPE,version:categoryPolicy?.version??(activePolicy?'industry-default':globalEstimate.version),
      mode:categoryPolicy?'CATEGORY_RESERVE':code?'INDUSTRY_DEFAULT':'CURRENT_POLICY_RESERVE',
      categoryPolicy:activePolicy?{...activePolicy,version:categoryPolicy?.version??'industry-default'}:null,
      actual:activePolicy?{baseRate:activePolicy.baseRate,approvalThreshold:activePolicy.shopApprovalMaxRate,maxRate:activePolicy.adminCeilingRate,version:categoryPolicy?.version??'industry-default',tierRates:activeTierRates!}:{...actual,tierRates:actualTierRates},
      pricing,
      categoryTierRates:activeTierRates,
      note:categoryPolicy?'Sản phẩm kế thừa hoa hồng và hệ số bậc từ chính sách ngành đã được Admin cấu hình.':code?'Sản phẩm áp dụng mức hoa hồng mặc định theo ngành hàng của Admin.':'Chưa xác định ngành cửa hàng. Đang dùng dự phòng chung.'};
  }
  async assertSubmission(actor:string,role:UserRole,storeId:string,rows:Array<{floor:number;price:number;sku?:string}>,client:Prisma.TransactionClient=this.prisma) {
    const checked=await this.check(actor,role,storeId,rows,client);
    const failed=checked.rows.findIndex(row=>row.shortage>0);
    if(failed>=0)throw new BadRequestException(`SKU ${rows[failed].sku || failed+1}: giá bán chưa đủ giữ giá sàn sau dự phòng. Giá tối thiểu ${checked.rows[failed].minSafePrice.toLocaleString('vi-VN')} ₫; thiếu ${checked.rows[failed].shortage.toLocaleString('vi-VN')} ₫. Điều chỉnh trước khi gửi duyệt.`);
    return checked.policy;
  }
  async check(actor:string,role:UserRole,storeId:string|undefined,rows:Array<{floor:number;price:number}>, client:Prisma.TransactionClient = this.prisma) {
    if(!Array.isArray(rows)||rows.length<1||rows.length>100||rows.some(row=>!row||typeof row!=='object'||!Number.isFinite(row.floor)||row.floor<=0||!Number.isFinite(row.price)||row.price<=0))
      throw new BadRequestException('Nhập giá sàn và giá bán hợp lệ cho tối đa 100 phân loại.');
    const policy=await this.forStore(actor,role,storeId,client);
    const p=policy.pricing;
    return {policy,rows:rows.map(row=>{const retained=Math.round(row.price*(1-(p.voucherPercent+p.commissionPercent+p.monthlyBonusPercent)/100)*100)/100;
      return {...row,retained,shortage:Math.max(0,Math.round((row.floor-retained)*100)/100),
        minSafePrice:calculateMinSafePrice(row.floor,p.voucherPercent/100,(p.commissionPercent+p.monthlyBonusPercent)/100)};})};
  }
}
