import { createHash } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import { readStoreCommissionPolicy, readStorePolicies } from '../commissions/store-commission-policy';
import { readCommissionSettings } from '../commissions/commission-settings';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import {
  CacheService,
  NOOP_CACHE_SERVICE,
} from '../../core/cache/cache.service';
import { Prisma, type CollaboratorTier } from '@prisma/client';
import { Cron } from '@nestjs/schedule';
import { tierBonusByName } from '../commissions/commission-policy';
import { ENTRY_CATEGORIES, defaultEntryPolicy, entryCategory, entryTierRates } from '../commissions/category-commission-policy';
import { categoryState } from '../commissions/category-notice';
import { goodsDiscount } from '../coupons/voucher-pricing';

@Injectable()
export class TiersService implements OnApplicationBootstrap {
  private readonly logger = new Logger(TiersService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService = NOOP_CACHE_SERVICE,
  ) {}

  private async schedule(db: Pick<Prisma.TransactionClient,'auditLog'> = this.prisma) {
    const entries = await db.auditLog.findMany({
      where:{action:'TIER_SCHEDULE'},orderBy:[{createdAt:'desc'},{id:'desc'}],
      select:{id:true,createdAt:true,details:true},
    });
    const versions=entries.map(entry=>{
      const values=(entry.details as {after:{day:number;grace:number;enabled:boolean;startMonth?:string}}).after;
      const savedAt=entry.createdAt?.getTime() ?? 0;
      return {...values,savedAt,startMonth:values.startMonth ?? new Date(savedAt+7*3600000).toISOString().slice(0,7)};
    });
    versions.push({day:1,grace:0,enabled:true,savedAt:0,startMonth:'1970-01'});
    return {version:entries[0]?.id ?? 'default',...versions[0],versions};
  }

  async changeSchedule(actor:string, body:{version:string;day?:number;grace?:number;enabled?:boolean;startMonth?:string}) {
    if (!body || !['day','grace','enabled','startMonth'].some(key=>Object.prototype.hasOwnProperty.call(body,key)))
      throw new BadRequestException('Chưa có thay đổi.');
    return this.prisma.$transaction(async tx=>{
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended('tier-settings',0))`;
      const {versions,...before}=await this.schedule(tx);
      const {day=before.day,grace=before.grace,enabled=before.enabled}=body;
      if (typeof enabled!=='boolean' || !Number.isInteger(day) || !Number.isInteger(grace) ||
          day<0 || day>31 || grace<0 || grace>30)
        throw new BadRequestException('Chọn ngày 01–31 hoặc cuối tháng và số ngày chờ từ 0 đến 30.');
      const now=new Date(Date.now()+7*3600000);
      const y=now.getUTCFullYear(), m=now.getUTCMonth();
      const lastDay=new Date(Date.UTC(y,m+1,0)).getUTCDate();
      const past=Date.UTC(y,m,Math.min(before.day||lastDay,lastDay),0,15)<=now.getTime();
      const nextMonth=new Date(Date.UTC(y,m+Number(past),1)).toISOString().slice(0,7);
      const {startMonth=before.startMonth>nextMonth?before.startMonth:nextMonth}=body;
      if(startMonth!==undefined){
        if(typeof startMonth!=='string'|| !/^\d{4}-(0[1-9]|1[0-2])$/.test(startMonth))
          throw new BadRequestException('Tháng áp dụng không hợp lệ.');
        const [year,month]=startMonth.split('-').map(Number);
        const last=new Date(Date.UTC(year,month,0)).getUTCDate();
        const firstReview=Date.UTC(year,month-1,Math.min(day||last,last),0,15)-7*3600000;
        if(firstReview<=Date.now()) throw new BadRequestException('Ngày xét đã qua. Hãy chọn tháng hoặc ngày khác.');
      }
      if(before.version!==body.version) throw new ConflictException('Lịch đã thay đổi. Vui lòng tải lại.');
      return tx.auditLog.create({data:{userId:actor,action:'TIER_SCHEDULE',
        details:{kind:'schedule',name:'Lịch xét hạng',before,after:{day,grace,enabled,...(startMonth?{startMonth}:{})}}},select:{id:true}});
    });
  }

  async adminRules() {
    const stores = await this.prisma.store.findMany({where:{isDeleted:false},select:{id:true,name:true,categoryName:true,logoUrl:true},orderBy:{name:'asc'}});
    const [history, tiers, policies] = await Promise.all([this.prisma.auditLog.findMany({
      where:{OR:[{action:{startsWith:'DEAL_LIMITS:'}},{action:'TIER_SCHEDULE'},{action:{startsWith:'TIER_RULE:'}}]},
      orderBy:{createdAt:'desc'},take:30,select:{id:true,createdAt:true,details:true,user:{select:{fullName:true}}},
    }), this.getAllTiers(), readStorePolicies(this.prisma,stores)]);
    const config=await this.schedule();
    const {versions,...schedule}=config;
    const pending=this.reviewCalendar(config).filter(e=>e.review<=Date.now() && Number.isFinite(e.demote) && e.demote>Date.now());
    const demotions=await this.prisma.auditLog.findMany({
      where:{action:'TIER_DEMOTION'},orderBy:{createdAt:'desc'},take:30,
      select:{id:true,createdAt:true,details:true,user:{select:{fullName:true}}},
    });
    return {schedule:{...schedule,pending},history,demotions, tiers:tiers.map(t=>({kind:'tier',id:t.id,name:t.name,version:t.ruleVersion,
      first:Number(t.minRevenueThreshold),second:t.maintenancePercent})),
      stores:stores.map((store,i)=>{
        const p=policies[i];
        return {kind:'store',id:store.id,name:store.name,logoUrl:store.logoUrl,categoryName:store.categoryName,version:p.storeVersion,
          first:p.limits?.approval ?? p.approvalThreshold,second:p.limits?.ceiling ?? p.maxRate,
          approval:p.approvalThreshold,ceiling:p.maxRate,base:p.baseRate,
          industryApproval:p.industryApproval,industryMax:p.industryMax};
      })};
  }

  async changeRule(actor:string, kind:string, id:string, body:{version:string;first:number;second:number}) {
    if (!['store','tier'].includes(kind) || !body || ![body.first,body.second].every(n=>
      Number.isFinite(n) && n>=0 && Math.abs(n*100-Math.round(n*100))<1e-6))
      throw new BadRequestException('Giá trị không hợp lệ.');
    const {first,second,version}=body;
    const result=await this.prisma.$transaction(async tx=>{
      let name:string, before:{first:number;second:number}, action:string;
      let after:Record<string,number>={first,second};
      if(kind==='store'){
        const store=await tx.store.findUnique({where:{id},select:{id:true,name:true,categoryName:true,isDeleted:true}});
        if(!store || store.isDeleted) throw new NotFoundException('Không tìm thấy cửa hàng.');
        const policy=await readStoreCommissionPolicy(tx,store,true);
        if(version!==policy.storeVersion) throw new ConflictException('Chính sách đã đổi. Hãy tải lại.');
        if(first>policy.industryApproval || second>policy.industryMax || first>second || second<policy.baseRate)
          throw new BadRequestException(`Ngưỡng tự duyệt tối đa ${policy.industryApproval}%. Trần phải từ mức cơ bản (${policy.baseRate}%) đến ${policy.industryMax}% và không dưới ngưỡng tự duyệt.`);
        name=store.name;
        action='DEAL_LIMITS:'+id;
        before={first:policy.limits?.approval ?? policy.approvalThreshold,second:policy.limits?.ceiling ?? policy.maxRate};
        after={first,second,approval:first,ceiling:second};
      }else{
        await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended('tier-settings',0))`;
        const records=await tx.collaboratorTier.findMany({orderBy:[{minRevenueThreshold:'asc'},{createdAt:'asc'},{id:'asc'}]});
        const tiers=records.filter((row,index)=>records.findIndex(t=>this.policyKey(t)===this.policyKey(row))===index);
        const i=tiers.findIndex(t=>t.id===id);
        if(i<0) throw new NotFoundException('Không tìm thấy bậc.');
        action='TIER_RULE:'+id;
        const prev=await tx.auditLog.findFirst({where:{action},orderBy:[{createdAt:'desc'},{id:'desc'}]});
        if(version!==(prev?.id ?? 'default')) throw new ConflictException('Cấu hình bậc đã đổi. Hãy tải lại.');
        if(!Number.isSafeInteger(first)||first>=1e13||second>100||(i===0?first!==0:first<=Number(tiers[i-1].minRevenueThreshold))||
          (tiers[i+1] && first>=Number(tiers[i+1].minRevenueThreshold)))
          throw new BadRequestException('Bậc đầu phải bằng 0, doanh thu tăng dần theo bậc và tỷ lệ duy trì từ 0 đến 100%.');
        name=tiers[i].name;
        before={first:Number(tiers[i].minRevenueThreshold),second:(prev?.details as any)?.after?.second ?? 60};
        const ids=records.filter(t=>this.policyKey(t)===this.policyKey(tiers[i])).map(t=>t.id);
        await tx.collaboratorTier.updateMany({where:{id:{in:ids}},data:{minRevenueThreshold:first}});
      }
      return tx.auditLog.create({data:{userId:actor,action,details:{kind,name,before,after,previousVersion:version}},select:{id:true}});
    });
    return result;
  }

  async onApplicationBootstrap() {
    if (process.env.SKIP_STARTUP_TIER_EVALUATION === 'true' || process.env.DISABLE_SCHEDULED_JOBS === 'true') {
      this.logger.log('Bỏ qua xét hạng khi khởi động theo cấu hình runtime.');
      return;
    }
    try {
      await this.evaluateAllCollaborators();
    } catch (error) {
      this.logger.error(
        'Chưa đồng bộ được cấp bậc KOL khi khởi động.',
        error instanceof Error ? error.stack : undefined,
      );
    }
  }

  // Day 0 denotes the last calendar day. A 30-day delay can span February.
  private reviewCalendar(config:Awaited<ReturnType<TiersService['schedule']>>, now=Date.now()) {
    const local = new Date(now + 7*3600000);
    return [-2,-1,0,1,2].map(offset=>{
      const month = local.getUTCMonth()+offset;
      const year = local.getUTCFullYear();
      const key=new Date(Date.UTC(year,month,1)).toISOString().slice(0,7);
      const schedule=config.versions.find(v=>v.startMonth<=key)!;
      const last = new Date(Date.UTC(year,month+1,0)).getUTCDate();
      const day = Math.min(schedule.day || last,last);
      const review = Date.UTC(year,month,day,0,15)-7*3600000;
      const demote = schedule.enabled ? review+schedule.grace*86400000 : Infinity;
      return {offset,review,demote,savedAt:schedule.savedAt};
    }).filter(event=>event.review>=event.savedAt);
  }

  private previousMonthWindow(now = new Date()) {
    // Tháng doanh số được tính theo múi giờ Việt Nam (UTC+7).
    const vietnamTime = new Date(now.getTime() + 7 * 60 * 60 * 1000);
    const year = vietnamTime.getUTCFullYear();
    const month = vietnamTime.getUTCMonth();
    return {
      gte: new Date(Date.UTC(year, month - 1, 1) - 7 * 60 * 60 * 1000),
      lt: new Date(Date.UTC(year, month, 1) - 7 * 60 * 60 * 1000),
    };
  }

  private tierBonus(tier: CollaboratorTier) {
    return Number(tier.extraBonusPercentage);
  }

  /**
   * Lấy danh mục tất cả cấp bậc KOL
   */
  async getAllTiers() {
    const policy = await readCommissionSettings(this.prisma);
    const revisions = await this.prisma.auditLog.findMany({
      where:{action:{startsWith:'TIER_RULE:'}},orderBy:[{createdAt:'desc'},{id:'desc'}],distinct:['action'],
    });
    const tiers = await this.prisma.collaboratorTier.findMany({
      orderBy: [
        { minRevenueThreshold: 'asc' },
        { createdAt: 'asc' },
        { id: 'asc' },
      ],
    });
    // Older seed runs may have created identical policies with different IDs.
    // Collapse those policies for display without deleting or reassigning profiles.
    const seen = new Set<string>();
    const result = tiers
      .map((tier) => ({
        ...tier,
        maintenancePercent: (revisions.find(r=>r.action==='TIER_RULE:'+tier.id)?.details as any)?.after?.second ?? 60,
        ruleVersion: revisions.find(r=>r.action==='TIER_RULE:'+tier.id)?.id ?? 'default',
        extraBonusPercentage: new Prisma.Decimal(tierBonusByName(tier.name, policy)),
      }))
      .filter((tier) => {
        const key = this.policyKey(tier);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });


    return result;
  }

  private policyKey(tier: CollaboratorTier) {
    return `${tier.name.trim().toLowerCase()}|${Number(tier.minRevenueThreshold)}|${this.tierBonus(tier)}`;
  }

  private async previousMonthSales(
    userId: string,
    period = this.previousMonthWindow(),
  ) {
    return (await this.salesByCreator(period,userId)).get(userId) ?? {revenue:0,orderCount:0};
  }

  private async salesByCreator(period:{gte:Date;lt:Date},userId?:string) {
    const totals=new Map<string,{revenue:number;orderCount:number}>();
    let cursor: string | undefined;
    while (true) {
      const orders = await this.prisma.order.findMany({
        where: {
          attributedCollaboratorId: userId ?? {not:null},
          status: { in: ['COMPLETED', 'DELIVERED'] },
          createdAt: period,
        },
        select: {
          id: true,
          attributedCollaboratorId:true,
          subtotalAmount: true,
          discountAmount: true,
          couponDiscountAmount: true,
          finalAmount: true,
          refundedAmount: true,
        },
        orderBy: { id: 'asc' },
        take: 500,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      });
      for (const order of orders) {
        const netGoods = Math.max(
          0,
          Number(order.subtotalAmount) - goodsDiscount(order),
        );
        const paid = Math.max(0, Number(order.finalAmount));
        const refunded = Math.min(
          paid,
          Math.max(0, Number(order.refundedAmount || 0)),
        );
        // Refund records contain an amount for the whole order, without a goods/shipping split.
        // Allocate a partial refund proportionally, as the commission refund flow does.
        const netRevenue = paid > 0 ? (netGoods * (paid - refunded)) / paid : 0;
        const id=userId ?? order.attributedCollaboratorId;
        if(!id) continue;
        const total=totals.get(id) ?? {revenue:0,orderCount:0};
        total.revenue+=netRevenue;
        if(netRevenue>0) total.orderCount++;
        totals.set(id,total);
      }
      if (orders.length < 500) break;
      cursor = orders[orders.length - 1].id;
    }
    return totals;
  }

  async preview(month:string) {
    if(!/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month)) throw new BadRequestException('Tháng không hợp lệ');
    const period=this.previousMonthWindow(new Date(month+'-01T00:15:00+07:00'));
    const [tiers,profiles]=await Promise.all([this.getAllTiers(),this.prisma.collaboratorProfile.findMany({
      where:{user:{role:'COLLABORATOR'}},
      select:{tier:true,userId:true,avatarUrl:true,user:{select:{fullName:true,avatarUrl:true}}}
    })]);
    if(!tiers.length) throw new NotFoundException('Chưa thiết lập bậc KOL');
    const future=period.gte.getTime()>Date.now();
    const totals=future?null:await this.salesByCreator(period);
    const rows:{id:string;name:string;avatar:string|null;current:string;target:string;
      status:'up'|'down'|'keep';orders:number;revenue:number;threshold:number;missing:number}[]=[];
    for(const p of profiles){
      if(!totals) break;
      const current=tiers.find(t=>t.id===p.tier?.id || t.name===p.tier?.name) ?? tiers[0];
      const revenue=totals.get(p.userId)?.revenue ?? 0;
      const missing=this.getMaintenanceThreshold(current)-revenue;
      const higher=this.qualifiedTier(tiers,revenue);
      const status=Number(higher.minRevenueThreshold)>Number(current.minRevenueThreshold)?'up':missing>0?'down':'keep';
      const target=status==='up'?higher:status==='down'?this.getStepDownTier(tiers,current):current;
      rows.push({id:p.userId,name:p.user.fullName,avatar:p.avatarUrl||p.user.avatarUrl,current:current.name,
        target:target.name,status,orders:totals.get(p.userId)?.orderCount??0,revenue:Math.round(revenue),threshold:this.getMaintenanceThreshold(current),
        missing:Math.max(0,Math.ceil(missing))});
    }
    rows.sort((a,b)=>b.revenue-a.revenue||a.name.localeCompare(b.name,'vi')||a.id.localeCompare(b.id));
    const promoted=rows.filter(row=>row.status==='up').length;
    const risks=rows.filter(row=>row.status==='down');
    return {future,partial:period.lt.getTime()>Date.now(),total:profiles.length,promoted,risks,rows};

  }

  private qualifiedTier(tiers: CollaboratorTier[], revenue: number) {
    return (
      [...tiers]
        .reverse()
        .find((tier) => revenue >= Number(tier.minRevenueThreshold)) || tiers[0]
    );
  }

  getMaintenanceThreshold(tier: CollaboratorTier & {maintenancePercent?:number}): number {
    return Math.round(Number(tier.minRevenueThreshold) * (tier.maintenancePercent ?? 60) / 100);
  }

  getStepDownTier(
    tiers: CollaboratorTier[],
    currentTier: CollaboratorTier,
  ): CollaboratorTier {
    const sorted = [...tiers].sort(
      (a, b) => Number(a.minRevenueThreshold) - Number(b.minRevenueThreshold),
    );
    const currentIndex = sorted.findIndex(
      (t) => t.id === currentTier.id || t.name === currentTier.name,
    );
    if (currentIndex <= 0) return sorted[0];
    return sorted[currentIndex - 1];
  }

  private async synchronizeTier(
    profile: { id: string; userId: string; tier: CollaboratorTier | null },
    matchedTier: CollaboratorTier,
    revenue: number,
    period: { gte: Date; lt: Date },
    maintenanceThreshold?:number,
  ) {
    if (
      profile.tier &&
      this.policyKey(profile.tier) === this.policyKey(matchedTier)
    )
      return false;
    const month = new Intl.DateTimeFormat('en-GB', {
      month: '2-digit',
      year: 'numeric',
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(period.gte);
    const promoted =
      profile.tier &&
      Number(matchedTier.minRevenueThreshold) >
        Number(profile.tier.minRevenueThreshold);
    return this.prisma.$transaction(async (tx) => {
      const demotion = profile.tier &&
        Number(matchedTier.minRevenueThreshold) < Number(profile.tier.minRevenueThreshold);
      if (demotion) {
        // Serialize monthly demotions across cron, restarts and multiple instances.
        // The profile CAS below alone cannot stop a later run using the new tier.
        await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${profile.id}))`;
        const changes = await tx.notification.findMany({
          where: {
            userId: profile.userId,
            type: 'TIER_UPDATED',
            AND: [
              { data: { path: ['periodStart'], equals: period.gte.toISOString() } },
              { data: { path: ['periodEnd'], equals: period.lt.toISOString() } },
            ],
          },
          select: { data: true },
        });
        const alreadyDemoted = changes.some(({ data }) => {
          const change = data as Record<string, Prisma.JsonValue> | null;
          return typeof change?.previousBonus === 'number' &&
            typeof change?.newBonus === 'number' &&
            change.newBonus < change.previousBonus;
        });
        if (alreadyDemoted) return false;
      }
      const result = await tx.collaboratorProfile.updateMany({
        where: { id: profile.id, tierId: profile.tier?.id || null },
        data: { tierId: matchedTier.id },
      });
      if (!result.count) {
        const persisted = await tx.collaboratorProfile.findUnique({
          where: { id: profile.id },
          include: { tier: true },
        });
        if (
          persisted?.tier &&
          this.policyKey(persisted.tier) === this.policyKey(matchedTier)
        )
          return false;
        throw new ConflictException(
          'Cấp bậc vừa được cập nhật ở nơi khác. Vui lòng tải lại.',
        );
      }
      if(demotion && maintenanceThreshold!==undefined){
        await tx.auditLog.create({data:{action:'TIER_DEMOTION',userId:profile.userId,details:{
          month,from:profile.tier!.name,to:matchedTier.name,revenue:Math.round(revenue),
          maintenanceThreshold,reason:'Doanh thu dưới mức duy trì',
        }}});
      }
      await tx.notification.create({
        data: {
          userId: profile.userId,
          type: 'TIER_UPDATED',
          title: promoted
            ? `Bạn đã lên hạng ${matchedTier.name}`
            : `Cấp bậc chuyển tiếp Soft Landing: ${matchedTier.name}`,
          message: promoted
            ? `Chúc mừng! GMV hợp lệ tháng ${month} đạt ${revenue.toLocaleString('vi-VN')} đ, bạn đã thăng hạng ${matchedTier.name}. Thưởng thù lao cấp bậc áp dụng +${this.tierBonus(matchedTier)}%.`
            : `Kỳ đánh giá tháng ${month}: Hệ thống đã áp dụng quy chế Soft Landing chuyển tiếp sang hạng ${matchedTier.name} (+${this.tierBonus(matchedTier)}% thù lao). Hãy tiếp tục tích lũy GMV để sớm lấy lại vị thế VIP.`,
          data: {
            actionUrl: '/collaborator/tiers',
            oldTier: profile.tier?.name || null,
            newTier: matchedTier.name,
            previousBonus: profile.tier ? this.tierBonus(profile.tier) : 0,
            newBonus: this.tierBonus(matchedTier),
            revenue,
            threshold: Number(matchedTier.minRevenueThreshold),
            periodStart: period.gte.toISOString(),
            periodEnd: period.lt.toISOString(),
          },
        },
      });
      return true;
    });
  }

  /**
   * Xem cấp bậc hiện tại và tiến độ lên hạng của KOL (Hỗ trợ Ngưỡng duy trì 60% & Ân hạn 30 ngày)
   */
  async getMyTierStatus(userId: string) {
    const commissionPolicy = await readCommissionSettings(this.prisma);
    const profile = await this.prisma.collaboratorProfile.findUnique({
      where: { userId },
      include: { tier: true },
    });

    if (!profile) {
      throw new NotFoundException('Không tìm thấy hồ sơ cộng tác viên');
    }

    const tiers = await this.getAllTiers();
    if (!tiers.length) {
      throw new NotFoundException('Chưa có chính sách cấp bậc được cấu hình');
    }

    // Tính tổng doanh thu từ các đơn hàng thành công mà KOL này mang lại
    const period = this.previousMonthWindow();
    const sales = await this.previousMonthSales(userId, period);
    const calendar=this.reviewCalendar(await this.schedule());
    const currentReview=calendar.find(event=>event.offset===0);
    const nextEvaluationAt=new Date(Math.min(...calendar.flatMap(event=>[event.review,event.demote])
      .filter(time=>time>Date.now())));
    const currentRevenue = sales.revenue;
    const totalOrders = sales.orderCount;

    let currentTier: CollaboratorTier & {maintenancePercent?:number} = profile.tier ? {...profile.tier, maintenancePercent:tiers.find(t=>t.id===profile.tier?.id || t.name===profile.tier?.name)?.maintenancePercent ?? 60} : tiers[0];
    if (!profile.tier) {
      await this.synchronizeTier(profile, currentTier, currentRevenue, period);
    }

    // Kiểm tra thăng hạng nếu GMV đạt ngưỡng cao hơn
    const higherTierCandidate = this.qualifiedTier(tiers, currentRevenue);
    if (
      currentReview && Date.now()>=currentReview.review &&
      Number(higherTierCandidate.minRevenueThreshold) >
      Number(currentTier.minRevenueThreshold)
    ) {
      await this.synchronizeTier(
        profile,
        higherTierCandidate,
        currentRevenue,
        period,
      );
      // A concurrent writer is accepted only when it selected the same policy.
      currentTier = tiers.find(t=>t.id===higherTierCandidate.id) ?? higherTierCandidate;
    }

    const maintenanceThreshold = this.getMaintenanceThreshold(currentTier);
    const isMaintained = currentRevenue >= maintenanceThreshold;
    const revenueNeededToMaintain = Math.max(
      0,
      maintenanceThreshold - currentRevenue,
    );
    const maintenanceProgressPercentage =
      maintenanceThreshold > 0
        ? Math.min(
            100,
            Math.max(
              0,
              Math.round((currentRevenue / maintenanceThreshold) * 100),
            ),
          )
        : 100;

    const nextTier =
      tiers.find(
        (tier) =>
          Number(tier.minRevenueThreshold) >
          Number(currentTier.minRevenueThreshold),
      ) || null;

    let progressPercentage = 100;
    let revenueNeeded = 0;

    if (nextTier) {
      const nextThreshold = Number(nextTier.minRevenueThreshold);
      progressPercentage = Math.min(
        100,
        Math.max(0, Math.round((currentRevenue / nextThreshold) * 100)),
      );
      revenueNeeded = Math.max(0, nextThreshold - currentRevenue);
    }

    const cycleStatus: 'PROMOTED_OR_EXCEEDED' | 'MAINTAINED' | 'GRACE_PERIOD' =
      currentRevenue >= Number(currentTier.minRevenueThreshold)
        ? 'PROMOTED_OR_EXCEEDED'
        : isMaintained
          ? 'MAINTAINED'
          : 'GRACE_PERIOD';

    const stepDownTier = this.getStepDownTier(tiers, currentTier);
    const nowTime = Date.now();
    const evalTime = nextEvaluationAt.getTime();
    const daysRemaining = Math.max(
      1,
      Math.ceil((evalTime - nowTime) / (24 * 60 * 60 * 1000)),
    );

    let recommendedProducts: any[] = [];
    if (typeof this.prisma?.product?.findMany === 'function') {
      try {
        recommendedProducts = await this.prisma.product.findMany({
          where: {
            isActive: true,
            isAffiliateEnabled: true,
            moderationStatus: 'APPROVED',
            deletedAt: null,
          },
          select: {
            id: true,
            title: true,
            price: true,
            imageUrl: true,
            customCommissionRate: true,
            store: { select: { id: true, name: true, logoUrl: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 4,
        });
      } catch {
        recommendedProducts = [];
      }
    }

    const canReadCategoryState = typeof this.prisma.auditLog?.findFirst === 'function';
    const industryTierRates = await Promise.all(
      ENTRY_CATEGORIES.map(async (cat) => {
        const state = canReadCategoryState
          ? await categoryState(this.prisma, cat.code).catch(() => ({
              current: null,
              pending: null,
            }))
          : { current: null, pending: null };
        const effective = state.current ?? defaultEntryPolicy(cat.code)!;
        const rates = entryTierRates(effective);
        return {
          code: cat.code,
          name: cat.name,
          baseRate: effective.baseRate,
          shopApprovalMaxRate: effective.shopApprovalMaxRate,
          adminCeilingRate: effective.adminCeilingRate,
          isDefault: !state.current,
          tierRates: {
            bronze: rates.bronze,
            silver: rates.silver,
            gold: rates.gold,
            diamond: rates.diamond,
          },
        };
      }),
    );

    let defaultIndustryCode: string = ENTRY_CATEGORIES[0].code;
    if (typeof (this.prisma as any).storeCollaborator?.findMany === 'function') {
      try {
        const approvedStores = await (this.prisma as any).storeCollaborator.findMany({
          where: { collaboratorId: userId, status: 'APPROVED' },
          select: { store: { select: { categoryName: true } } },
          orderBy: { createdAt: 'asc' },
          take: 5,
        });
        for (const rel of approvedStores) {
          const matched = entryCategory(rel?.store?.categoryName || '');
          if (matched) {
            defaultIndustryCode = matched;
            break;
          }
        }
      } catch {
        defaultIndustryCode = ENTRY_CATEGORIES[0].code;
      }
    }

    return {
      commissionPolicy,
      industryTierRates,
      defaultIndustryCode,
      currentTier: {
        id: currentTier.id,
        name: currentTier.name,
        extraBonusPercentage: tierBonusByName(currentTier.name, commissionPolicy),
        minRevenueThreshold: Number(currentTier.minRevenueThreshold),
        maintenancePercent: currentTier.maintenancePercent ?? 60,
        maintenanceThreshold,
      },
      currentRevenue,
      totalOrders,
      revenueBasis: 'PREVIOUS_MONTH_VIETNAM',
      assessmentPeriod: {
        startsAt: period.gte.toISOString(),
        endsAt: period.lt.toISOString(),
      },
      nextEvaluationAt: nextEvaluationAt.toISOString(),
      qualifiedTier: {
        id: currentTier.id,
        name: currentTier.name,
        extraBonusPercentage: tierBonusByName(currentTier.name, commissionPolicy),
        minRevenueThreshold: Number(currentTier.minRevenueThreshold),
      },
      nextTier: nextTier
        ? {
            id: nextTier.id,
            name: nextTier.name,
            minRevenueThreshold: Number(nextTier.minRevenueThreshold),
            extraBonusPercentage: tierBonusByName(nextTier.name, commissionPolicy),
          }
        : null,
      progressPercentage,
      revenueNeeded,
      // Governance: Duy trì theo bậc & Ân hạn 30 ngày Soft Landing
      maintenanceThreshold,
      maintenanceProgressPercentage,
      revenueNeededToMaintain,
      isMaintained,
      cycleStatus,
      daysRemaining,
      stepDownTier:
        stepDownTier && stepDownTier.id !== currentTier.id
          ? {
              id: stepDownTier.id,
              name: stepDownTier.name,
              extraBonusPercentage: tierBonusByName(stepDownTier.name, commissionPolicy),
            }
          : null,
      recommendedProducts,
    };
  }

  /**
   * Xếp hạng KOL theo GMV tháng trước, áp dụng Ngưỡng duy trì 60% và Soft Landing.
   */
  @Cron('15 0 * * *', { timeZone: 'Asia/Ho_Chi_Minh' })
  async runScheduledReview() {
    if(process.env.DISABLE_SCHEDULED_JOBS==='true') return;
    await this.evaluateAllCollaborators(true);
  }

  async evaluateAllCollaborators(scheduled=false) {
    const now=Date.now();
    const calendar=this.reviewCalendar(await this.schedule(),now);
    const today=(time:number)=>time<=now && now-time<86400000;
    const due=calendar.filter(event=>today(event.review)||today(event.demote));
    if(scheduled && !due.length) return {updatedCount:0,details:[]};
    const latest=calendar.filter(event=>event.demote<=now).pop();
    const events=scheduled ? due : calendar.filter(event=>
      (event.offset===0 && event.review<=now) ||
      (event===latest && event.offset<0 && event.demote>=this.previousMonthWindow().lt.getTime()));
    const results: Awaited<ReturnType<TiersService['evaluatePeriod']>>[]=[];
    for(const event of events) {
      results.push(await this.evaluatePeriod(this.previousMonthWindow(new Date(event.review)),event.demote<=now,event.offset<0,event.demote));
    }
    if(!events.length && !scheduled) {
      if(!(await this.getAllTiers()).length) throw new NotFoundException('Chưa có chính sách cấp bậc được cấu hình');
    }
    return {message:'Đã hoàn tất xét hạng',updatedCount:results.reduce((n,r)=>n+r.updatedCount,0),details:results.flatMap(r=>r.details)};
  }

  private async evaluatePeriod(period:{gte:Date;lt:Date},canDemote:boolean,delayed:boolean,demoteAt:number) {
    const tiers = await this.getAllTiers();
    if (!tiers.length) {
      throw new NotFoundException('Chưa có chính sách cấp bậc được cấu hình');
    }

    const profiles = await this.prisma.collaboratorProfile.findMany({
      where:{user:{role:'COLLABORATOR'}},
      include: { tier: true },
    });

    let updatedCount = 0;
    const details: any[] = [];
    for (const p of profiles) {
      const totalRevenue = (await this.previousMonthSales(p.userId, period))
        .revenue;
      const currentTier = p.tier ? {...p.tier, maintenancePercent:tiers.find(t=>t.id===p.tier?.id || t.name===p.tier?.name)?.maintenancePercent ?? 60} : tiers[0];
      const maintenanceThreshold = this.getMaintenanceThreshold(currentTier);

      let targetTier: CollaboratorTier = currentTier;
      const higherTier = this.qualifiedTier(tiers, totalRevenue);

      if (
        Number(higherTier.minRevenueThreshold) >
        Number(currentTier.minRevenueThreshold)
      ) {
        if(delayed) continue;
        // Thăng hạng mới
        targetTier = higherTier;
      } else if (!canDemote && Number.isFinite(demoteAt) && totalRevenue<maintenanceThreshold) {
        const lower=this.getStepDownTier(tiers,currentTier);
        const deadline=new Date(demoteAt).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});
        const id=createHash('sha256').update('tier-warning:'+p.userId+':'+period.gte.toISOString()).digest('hex').slice(0,32);
        await this.prisma.notification.createMany({skipDuplicates:true,data:[{
          id,userId:p.userId,type:'TIER_WARNING',title:'Có nguy cơ hạ bậc '+currentTier.name,
          message: `Doanh thu kỳ xét còn thiếu ${Math.ceil(maintenanceThreshold-totalRevenue).toLocaleString('vi-VN')} ₫. Nếu vẫn chưa đạt, bạn sẽ chuyển xuống bậc ${lower.name} vào ${deadline}.`,
          data:{actionUrl:'/collaborator/tiers',demoteAt,periodStart:period.gte.toISOString()}
        }]});
      } else if (!canDemote || totalRevenue >= maintenanceThreshold) {
        // Đạt ngưỡng duy trì 60% -> Giữ nguyên hạng
        targetTier = currentTier;
      } else {
        // Dưới ngưỡng duy trì -> Áp dụng Soft Landing: Hạ 1 bậc thay vì rớt sốc xuống Đồng
        targetTier = this.getStepDownTier(tiers, currentTier);
      }

      if (this.policyKey(currentTier) !== this.policyKey(targetTier)) {
        const changed = await this.synchronizeTier(
          p,
          targetTier,
          totalRevenue,
          period,
          maintenanceThreshold,
        );
        if (!changed) continue;
        updatedCount++;
        details.push({
          userId: p.userId,
          oldTier: currentTier.name,
          newTier: targetTier.name,
          revenue: totalRevenue,
        });
      }
    }

    return {
      message: `Đã hoàn tất quét và đánh giá cấp bậc cho ${profiles.length} cộng tác viên (Quy chế Duy trì theo bậc & Soft Landing)`,
      updatedCount,
      details,
    };
  }
}
