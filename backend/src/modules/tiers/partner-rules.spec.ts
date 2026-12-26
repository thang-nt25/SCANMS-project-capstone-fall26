import { TiersService } from './tiers.service';
import { readStoreCommissionPolicy } from '../commissions/store-commission-policy';

function fixture(){
  const history:any[]=[];
  const db:any={
    $queryRaw:jest.fn(),store:{findUnique:async()=>({id:'shop',name:'Sora'})},
    auditLog:{
      findMany:async({where}:any)=>history.filter(row=>typeof where.action==='string'
        ? row.action===where.action : row.action.startsWith(where.action.startsWith)),
      findFirst:async({where}:any)=>history.find(row=>row.action===where.action),
      create:async({data}:any)=>{history.unshift({...data,id:String(history.length+1)});return history[0]},
    },
    collaboratorTier:{
      findMany:async()=>['Đồng','Bạc','Vàng'].map((name,i)=>({name,id:String(i),minRevenueThreshold:i*1000,extraBonusPercentage:i})),
      updateMany:jest.fn(),
    },
  };
  db.$transaction=(run:any)=>run(db);
  return {db,history,service:new TiersService(db)};
}
test('store limits are scoped and versioned, with actor and prior values',async()=>{
  const {db,history,service}=fixture();
  const input={version:'default',first:13,second:19};
  await service.changeRule('admin','store','shop',input);
  expect(history[0]).toMatchObject({userId:'admin',details:{before:{first:16,second:25},after:{first:13,second:19}}});
  expect(await readStoreCommissionPolicy(db,{id:'shop'})).toMatchObject({approvalThreshold:13,maxRate:19});
  expect(await readStoreCommissionPolicy(db,{id:'other'})).toMatchObject({approvalThreshold:16,maxRate:25});
  await expect(service.changeRule('admin','store','shop',input)).rejects.toThrow('đã đổi');
});
test.each([[17,24],[16,26],[15,14],[9,8]])('reject limits %s / %s',async(first,second)=>{
  const {service}=fixture();
  await expect(service.changeRule('admin','store','shop',{version:'default',first,second})).rejects.toThrow();
});
test('maintenance uses saved percentage and checks tier ordering',async()=>{
  const {db,service}=fixture();
  const input={version:'default',first:1000,second:75};
  await expect(service.changeRule('admin','tier','1',{...input,first:2000})).rejects.toThrow();
  await service.changeRule('admin','tier','1',input);
  expect(db.collaboratorTier.updateMany).toHaveBeenCalledTimes(1);
  const tiers=await service.getAllTiers();
  expect(service.getMaintenanceThreshold(tiers[1])).toBe(750);
  expect(service.getMaintenanceThreshold(tiers[2])).toBe(1200);
  await expect(service.changeRule('admin','tier','1',input)).rejects.toThrow('đã đổi');
});

test('schedule is versioned and allows cross-month delays', async ()=>{
  const {service,history}=fixture();
  const input={version:'default',day:3,grace:7,enabled:true};
  await expect(service.changeSchedule('admin',{...input,day:32})).rejects.toThrow();
  await service.changeSchedule('admin',input);
  expect(history[0]).toMatchObject({userId:'admin',details:{after:{day:3,grace:7,enabled:true}}});
  await expect(service.changeSchedule('admin',input)).rejects.toThrow();
});

test('partial schedule edits preserve other settings', async()=>{
  const {service,history}=fixture();
  const original={day:25,grace:10,enabled:true,startMonth:'2099-02'};
  await service.changeSchedule('admin',{version:'default',...original});
  let expected=original;
  for(const patch of [{grace:0},{day:0},{startMonth:'2099-03'},{enabled:false}]){
    await service.changeSchedule('admin',{version:history[0].id,...patch});
    expected={...expected,...patch};
    expect(history[0].details.after).toEqual(expected);
  }
});
