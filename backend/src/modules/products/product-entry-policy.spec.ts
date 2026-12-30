import { UserRole } from '@prisma/client';
import { noticeDate,categoryState,SCHEDULE,REVOKE,FEEDBACK } from '../commissions/category-notice';
import { ProductEntryPolicyService, validateEntryPolicy, entryCategory, entryTierRates } from './product-entry-policy.service';

const values={baseRate:4,shopApprovalMaxRate:7,adminCeilingRate:10,maxVoucherRate:5,maxMonthlyBonusRate:2,
  tierMultipliers:{bronze:1,silver:1.08,gold:1.16,diamond:1.25}};
describe('category product entry reserves',()=>{
  let prisma:any, service:ProductEntryPolicyService;
  beforeEach(()=>{
    prisma={store:{findFirst:jest.fn(async()=>({id:'store-1',name:'Lumière',categoryName:'Điện tử & Gia dụng thông minh'}))},
      auditLog:{findMany:jest.fn(async()=>[]),findFirst:jest.fn(async()=>null),create:jest.fn(async({data})=>({id:'v2',...data}))},
      $queryRaw:jest.fn(async()=>[])};
    prisma.store.findMany=jest.fn(async()=>[]);
    prisma.user={findMany:jest.fn(async()=>[{id:'admin'}])};
    prisma.notification={createMany:jest.fn(),findMany:jest.fn(async()=>[])};
    prisma.$transaction=jest.fn(async callback=>callback(prisma));
    service=new ProductEntryPolicyService(prisma,{read:jest.fn(async()=>({voucherPercent:20,commissionPercent:25,version:'default'}))} as any);
  });
  it('maps store industries and leaves unsupported industries unconfigured',()=>{
    expect(entryCategory('Mỹ phẩm & Chăm sóc da chuyên sâu')).toBe('COSMETICS');
    expect(entryCategory('Thực phẩm chức năng & Sức khỏe')).toBe('HEALTH');
    expect(entryCategory('Thời trang & Đồ tập thể thao')).toBe('FASHION');
    expect(entryCategory('Điện tử & Gia dụng thông minh')).toBe('ELECTRONICS');
    expect(entryCategory('Khác')).toBeNull();
  });
  it('activates industry default rates immediately when no administrator override exists and falls back for unknown categories',async()=>{
    const policy=await service.forStore('owner',UserRole.SHOP_MANAGER,'store-1');
    expect(policy.mode).toBe('INDUSTRY_DEFAULT');
    expect(policy.categoryPolicy).toMatchObject({baseRate:4,shopApprovalMaxRate:7,adminCeilingRate:10,version:'industry-default'});
    expect(policy.actual).toMatchObject({baseRate:4,approvalThreshold:7,maxRate:10});
    expect(policy.pricing).toEqual({voucherPercent:5,commissionPercent:10,monthlyBonusPercent:2});
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
    expect(prisma.store.findFirst.mock.calls[0][0].where).toEqual(expect.objectContaining({id:'store-1'}));
    prisma.store.findFirst.mockResolvedValueOnce({id:'store-unknown',name:'Other',categoryName:'Khác'});
    const fallback=await service.forStore('owner',UserRole.SHOP_MANAGER,'store-unknown');
    expect(fallback.categoryPolicy).toBeNull();
    expect(fallback.actual.baseRate).toBe(10);
  });
  it('uses the published category policy and includes monthly bonus once',async()=>{
    prisma.auditLog.findFirst.mockResolvedValue({id:'category-v1',createdAt:new Date(),details:{after:values,reason:'Budget approved'}});
    const result=await service.check('owner',UserRole.SHOP_MANAGER,'store-1',[{floor:100000,price:200000}]);
    expect(result.policy.actual.baseRate).toBe(4);expect(result.policy.categoryTierRates?.diamond).toBe(5);
    expect(result.policy.pricing).toEqual({voucherPercent:5,commissionPercent:10,monthlyBonusPercent:2});
    expect(result.rows[0]).toEqual({floor:100000,price:200000,retained:166000,shortage:0,minSafePrice:120482});
  });
  it('uses the active cosmetics reserve for each SKU, not the industry default',async()=>{
    prisma.store.findFirst.mockResolvedValue({id:'store-1',categoryName:'Mỹ phẩm & Chăm sóc da'});
    prisma.auditLog.findFirst.mockResolvedValue({id:'current',createdAt:new Date(),details:{
      after:{...values,baseRate:10,shopApprovalMaxRate:17,adminCeilingRate:25,maxVoucherRate:9,maxMonthlyBonusRate:4}
    }});
    const {rows}=await service.check('owner',UserRole.SHOP_MANAGER,'store-1',[{floor:224000,price:320000},{floor:378000,price:540000}]);
    expect(rows[0]).toMatchObject({retained:198400,shortage:25600,minSafePrice:361291});
    expect(rows[1]).toMatchObject({retained:334800,shortage:43200,minSafePrice:609678});
  });
  it('blocks prices below the safe floor even when the browser validation is bypassed',async()=>{
    prisma.store.findFirst.mockResolvedValue({id:'store-1',categoryName:'Khác'});
    await expect(service.assertSubmission('owner',UserRole.SHOP_MANAGER,'store-1',[{floor:100000,price:180000,sku:'SKU-1'}])).rejects.toThrow('181.819');
    await expect(service.assertSubmission('owner',UserRole.SHOP_MANAGER,'store-1',[{floor:100000,price:200000,sku:'SKU-1'}])).resolves.toEqual(expect.objectContaining({storeId:'store-1'}));
  });
  it.each([['Mỹ phẩm',40,12],['Sức khỏe',34,10],['Thời trang',29,8],['Điện tử',17,4]] as const)('uses industry defaults and reserve for %s',async(categoryName,reserve,expectedBase)=>{
    prisma.store.findFirst.mockResolvedValue({id:'store-1',categoryName});
    const row={floor:(100-reserve)*1000,price:100000};
    const {policy,rows}=await service.check('owner',UserRole.SHOP_MANAGER,'store-1',[row]);
    expect(policy.actual.baseRate).toBe(expectedBase);
    expect(rows[0].retained).toBe(row.floor);
    expect(rows[0].minSafePrice).toBe(row.price);
    await expect(service.assertSubmission('owner',UserRole.SHOP_MANAGER,'store-1',[{...row,price:99999}])).rejects.toThrow();
  });
  it('uses one-decimal tier rounding, allows configurable thresholds up to 50%, and rejects invalid policies',()=>{
    expect(entryTierRates(values)).toEqual({bronze:4,silver:4.3,gold:4.6,diamond:5});
    expect(()=>validateEntryPolicy({...values,baseRate:12,shopApprovalMaxRate:18,adminCeilingRate:30})).not.toThrow();
    for(const invalid of [{...values,adminCeilingRate:51},{...values,baseRate:11},{...values,tierMultipliers:{...values.tierMultipliers,gold:.9}},{...values,maxVoucherRate:NaN}])
      expect(()=>validateEntryPolicy(invalid)).toThrow();
  });
  it('preserves directly entered percentage rates using precise internal multipliers',()=>{
    const policy={...values,baseRate:12,shopApprovalMaxRate:18,adminCeilingRate:25,
      tierMultipliers:{bronze:1,silver:1.025,gold:1.166667,diamond:1.25}};
    expect(()=>validateEntryPolicy(policy)).not.toThrow();
    expect(entryTierRates(policy)).toEqual({bronze:12,silver:12.3,gold:14,diamond:15});
  });
  it('enforces store access and administrator-only changes',async()=>{
    prisma.store.findFirst.mockResolvedValue(null);
    await expect(service.forStore('owner',UserRole.SHOP_MANAGER,'other')).rejects.toThrow();
    await expect(service.publish('owner',UserRole.SHOP_MANAGER,'ELECTRONICS',{...values,expectedVersion:'unconfigured',reason:'Budget approved'})).rejects.toThrow();
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });
  it('appends a versioned estimate event and rejects a stale administrator version',async()=>{
    await service.publish('admin',UserRole.SYSTEM_ADMIN,'ELECTRONICS',{...values,expectedVersion:'unconfigured',reason:'Budget approved'});
    expect(prisma.auditLog.create.mock.calls[0][0].data.details).toEqual(expect.objectContaining({scope:'PRODUCT_CATEGORY_POLICY_V1',code:'ELECTRONICS',after:values}));
    prisma.auditLog.findFirst.mockResolvedValue({id:'newer',createdAt:new Date(),details:{after:values}});
    await expect(service.publish('admin',UserRole.SYSTEM_ADMIN,'ELECTRONICS',{...values,expectedVersion:'old',reason:'Budget approved'})).rejects.toThrow('vừa thay đổi');
  });
  it('keeps category audit history private and rejects invalid category/page requests',async()=>{
    await expect(service.history(UserRole.SHOP_MANAGER,'COSMETICS')).rejects.toThrow();
    await expect(service.history(UserRole.SYSTEM_ADMIN,'OTHER')).rejects.toThrow();
    for(const page of [0,-1,NaN,1.5,100001])await expect(service.history(UserRole.SYSTEM_ADMIN,'COSMETICS',page)).rejects.toThrow();
    expect(prisma.auditLog.findMany).not.toHaveBeenCalled();
  });
  it('returns bounded history for only the selected industry with previous values and actor name',async()=>{
    prisma.auditLog.count=jest.fn(async()=>12);
    prisma.auditLog.findMany.mockResolvedValue([{id:'old-v1',createdAt:new Date('2026-12-10T13:00:00Z'),user:{fullName:'Admin A'},details:{code:'ELECTRONICS',after:values,before:{...values,baseRate:3},reason:'Điều chỉnh theo ngân sách'}}]);
    const result=await service.history(UserRole.SYSTEM_ADMIN,'ELECTRONICS',2);
    expect(prisma.auditLog.count).toHaveBeenCalledWith({where:expect.objectContaining({action:{in:['CATEGORY_PRODUCT_ENTRY_POLICY_PUBLISHED',SCHEDULE]},details:{path:['code'],equals:'ELECTRONICS'}})});
    expect(prisma.auditLog.findMany).toHaveBeenCalledWith(expect.objectContaining({skip:10,take:10,orderBy:[{createdAt:'desc'},{id:'desc'}]}));
    expect(result).toEqual(expect.objectContaining({total:12,page:2,pageSize:10,rows:[expect.objectContaining({actorName:'Admin A',before:expect.objectContaining({baseRate:3}),isCurrent:false})]}));
    expect(prisma.auditLog.create).not.toHaveBeenCalled();
    prisma.auditLog.findFirst.mockResolvedValue({id:'old-v1',createdAt:new Date(),details:{after:values}});
    const first=await service.history(UserRole.SYSTEM_ADMIN,'ELECTRONICS',1);
    expect(first.rows[0].isCurrent).toBe(true);
  });
  it('clamps a calendar month in Vietnam and rejects a day too early',()=>{
    const now=new Date('2028-01-30T18:15:00Z');
    expect(noticeDate(now).toISOString()).toBe('2028-02-28T18:15:00.000Z');
    expect(()=>noticeDate(now,'2028-02-28')).toThrow();
    expect(()=>noticeDate(now,'2028-02-31')).toThrow();
  });
  it('guards pending versions and restarts notice after withdrawal',async()=>{
    jest.useFakeTimers().setSystemTime(new Date('2026-12-12T03:00:00Z'));
    try{
      const events:any[]=[];
      prisma.auditLog.create.mockImplementation(async({data})=>{
        const event={...data,id:String(events.length+1)};events.unshift(event);return event;
      });
      prisma.auditLog.findFirst.mockImplementation(async({where})=>events.find(e=>where.action===FEEDBACK
        ?e.action===FEEDBACK&&e.userId===where.userId&&e.details.policyId===where.details.equals:where.action===REVOKE
        ?e.action===REVOKE&&e.details.policyId===where.details.equals:e.action===SCHEDULE));
      const publish=()=>service.publish('admin',UserRole.SYSTEM_ADMIN,'HEALTH',{...values,expectedVersion:'unconfigured',reason:'Budget approved'});
      const first=await publish();
      expect(await service.notices('customer',UserRole.CUSTOMER)).toEqual([]);
      expect(await service.notices('admin',UserRole.SYSTEM_ADMIN)).toEqual(expect.arrayContaining([expect.objectContaining({id:first.id})]));
      prisma.user.findMany.mockResolvedValueOnce([]);
      await expect(service.respond('other',UserRole.COLLABORATOR,'HEALTH',first.id,'Not affected')).rejects.toThrow();
      expect((await categoryState(prisma,'HEALTH')).current).toBeNull();
      await expect(publish()).rejects.toThrow();
      await expect(service.respond('shop',UserRole.SHOP_MANAGER,'HEALTH',first.id,'not allowed',true)).rejects.toThrow();
      jest.setSystemTime(new Date('2026-12-25T03:00:00Z'));
      await service.respond('admin',UserRole.SYSTEM_ADMIN,'HEALTH',first.id,'Withdraw policy',true);
      expect(await categoryState(prisma,'HEALTH')).toEqual({pending:null,current:null});
      const next=await publish();
      expect(next.effectiveAt).toBe('2027-01-25T03:00:00.000Z');
      const post=(message:string,revision?:string)=>service.respond('kol',UserRole.COLLABORATOR,'HEALTH',next.id,message,false,revision);
      const original=(await post('Please reconsider')).feedback!;
      await expect(post('Second comment')).rejects.toThrow();
      await expect(post(original.message,original.id)).rejects.toThrow();
      const edit=(await post('Updated comment',original.id)).feedback!;
      await expect(post('Stale edit',original.id)).rejects.toThrow();
      prisma.collaboratorProfile={findUnique:jest.fn()};
      for(const [name,viewerTier] of [['Đồng','Đồng'],['Silver','Bạc'],['Vàng','Vàng'],['Kim Cương','Kim Cương'],['Khác',null],[null,null]]){
        prisma.collaboratorProfile.findUnique.mockResolvedValueOnce({tier:name?{name}:null});
        expect(await service.notices('kol',UserRole.COLLABORATOR)).toContainEqual(expect.objectContaining({myFeedback:edit,viewerTier}));
      }
      expect(prisma.collaboratorProfile.findUnique).toHaveBeenCalledWith(expect.objectContaining({where:{userId:'kol'}}));
      expect(await service.notices('shop',UserRole.SHOP_MANAGER)).toContainEqual(expect.objectContaining({myFeedback:null}));
      prisma.auditLog.findMany.mockResolvedValue(events.filter(e=>e.action===FEEDBACK));
      expect(await service['responses'](prisma,next.id)).toEqual([expect.objectContaining({message:edit.message,history:[{message:original.message,at:original.at}]})]);
      jest.setSystemTime(new Date(next.effectiveAt));
      await expect(post('Expired edit',edit.id)).rejects.toThrow();
      expect((await categoryState(prisma,'HEALTH')).current?.version).toBe(next.id);
      await expect(service.respond('admin',UserRole.SYSTEM_ADMIN,'HEALTH',next.id,'Too late',true)).rejects.toThrow();
      expect(prisma.notification.createMany).toHaveBeenCalledTimes(5);
    }finally{jest.useRealTimers();}
  });
  it.each([{rows:[]},{rows:[null]},{rows:[{floor:0,price:100}]},{rows:[{floor:100,price:Infinity}]}])('rejects invalid price requests %o',async({rows}:any)=>{
    await expect(service.check('owner',UserRole.SHOP_MANAGER,'store-1',rows)).rejects.toThrow();
  });
  it('applies Admin category threshold changes immediately when requested and supersedes a pending schedule',async()=>{
    const events:any[]=[];
    prisma.auditLog.create.mockImplementation(async({data}:any)=>{const row={id:`ev-${events.length+1}`,...data,createdAt:data.createdAt??new Date()};events.push(row);return row;});
    prisma.auditLog.findFirst.mockImplementation(async({where}:any)=>{
      const actions=where?.action?.in??(where?.action?[where.action]:[]);
      return [...events].reverse().find(e=>actions.includes(e.action)&&(!where?.details?.path||
        (where.details.path[0]==='code'?e.details?.code===where.details.equals:e.details?.policyId===where.details.equals)))??null;
    });
    const custom={...values,baseRate:12,shopApprovalMaxRate:18,adminCeilingRate:30};
    await service.publish('admin',UserRole.SYSTEM_ADMIN,'COSMETICS',{...values,expectedVersion:'unconfigured',reason:'Scheduled change first'});
    expect((await categoryState(prisma,'COSMETICS')).pending).not.toBeNull();
    const applied=await service.publish('admin',UserRole.SYSTEM_ADMIN,'COSMETICS',{...custom,expectedVersion:'unconfigured',reason:'Áp dụng ngay cho ngành mỹ phẩm',applyImmediately:true});
    const state=await categoryState(prisma,'COSMETICS');
    expect(state.pending).toBeNull();
    expect(state.current).toMatchObject({version:applied.id,baseRate:12,shopApprovalMaxRate:18,adminCeilingRate:30});
    expect(events.some(e=>e.action===REVOKE)).toBe(true);
  });
});
