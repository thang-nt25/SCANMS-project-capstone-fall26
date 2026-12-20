import { UserRole } from '@prisma/client';
import { ReturnService } from './return.service';

describe('Return oversight server filters', () => {
  const storeId='550e8400-e29b-41d4-a716-446655440000';
  function setup(){
    const model=()=>({count:jest.fn().mockResolvedValue(0),findMany:jest.fn().mockResolvedValue([])});
    const prisma={returnRequest:model(),dispute:model(),$transaction:jest.fn(async queries=>Promise.all(queries))};
    return {prisma,service:new ReturnService(prisma as never,{} as never)};
  }
  it('filters resolved disputes and history by Vietnam submission day before pagination',async()=>{
    const {service,prisma}=setup();
    const submittedAt={gte:new Date('2026-12-11T17:00:00Z'),lt:new Date('2026-12-12T17:00:00Z')};
    await service.listOversightQueue(UserRole.SYSTEM_ADMIN,'ruled',1,'',storeId,'2026-12-12','2026-12-12');
    const where={status:'RESOLVED',returnRequest:{order:{storeId},submittedAt}};
    expect(prisma.dispute.count).toHaveBeenCalledWith({where});
    expect(prisma.dispute.findMany.mock.calls[0][0].where).toEqual(where);
    await service.listHistory(UserRole.SYSTEM_MANAGER,1,'',storeId,'2026-12-12','2026-12-12');
    expect(prisma.returnRequest.findMany.mock.calls[0][0].where.submittedAt).toEqual(submittedAt);
    await expect(service.listHistory(UserRole.SYSTEM_ADMIN,1,'',undefined,'2026-02-30')).rejects.toThrow();
  });
  it('applies identical search/store filters to totals and paginated queue rows',async()=>{
    const {service,prisma}=setup();
    await service.listOversightQueue(UserRole.SYSTEM_MANAGER,'ghn',2,'GHN123',storeId);
    const where=prisma.returnRequest.findMany.mock.calls[0][0].where;
    expect(prisma.returnRequest.count.mock.calls[0][0].where).toEqual(where);
    expect(where.AND[0].order).toEqual({storeId});
    expect(where.AND[0].OR).toEqual(expect.arrayContaining([{shipments:{some:{trackingNumber:{contains:'GHN123',mode:'insensitive'}}}}]));
    expect(prisma.returnRequest.findMany.mock.calls[0][0].skip).toBe(10);
  });
  it('scopes disputes by their linked return and supports the same history filters',async()=>{
    const {service,prisma}=setup();
    await service.listOversightQueue(UserRole.SYSTEM_ADMIN,'disputes',1,'DH-',storeId);
    expect(prisma.dispute.findMany.mock.calls[0][0].where.returnRequest.order).toEqual({storeId});
    await service.listHistory(UserRole.SYSTEM_ADMIN,1,'GHN123',storeId);
    expect(prisma.returnRequest.findMany.mock.calls[0][0].where.order).toEqual({storeId});
    expect(prisma.returnRequest.findMany.mock.calls[0][0].where.OR).toHaveLength(3);
  });
  it('rejects unauthorized roles and invalid filters before reading queue data',async()=>{
    const {service,prisma}=setup();
    await expect(service.listOversightQueue(UserRole.CUSTOMER,'active',1,'test')).rejects.toThrow();
    await expect(service.listOversightQueue(UserRole.SYSTEM_MANAGER,'active',1,'test','invalid')).rejects.toThrow();
    await expect(service.listOversightQueue(UserRole.SYSTEM_MANAGER,'active',1,'x'.repeat(81))).rejects.toThrow();
    expect(prisma.returnRequest.findMany).not.toHaveBeenCalled();
  });

  it('sorts arbitration cases by newest submission before pagination', async () => {
    const { service, prisma } = setup();
    await service.listOversightQueue(UserRole.SYSTEM_MANAGER, 'disputes', 2);

    expect(prisma.dispute.findMany).toHaveBeenCalledWith(expect.objectContaining({
      orderBy: [
        { returnRequest: { submittedAt: 'desc' } },
        { openedAt: 'desc' },
        { id: 'desc' },
      ],
      skip: 10,
      take: 10,
    }));
  });

  it('uses ten rows per history page with matching offset', async () => {
    const { service, prisma } = setup();
    const result = await service.listHistory(UserRole.SYSTEM_ADMIN, 3);
    expect(result.pageSize).toBe(10);
    expect(prisma.returnRequest.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 20, take: 10 }));
  });
});
