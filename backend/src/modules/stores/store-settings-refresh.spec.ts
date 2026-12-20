import { StoresService } from './stores.service';

describe('Fresh store settings for product warehouse previews', () => {
  function setup() {
    const oldStore = {id:'shop',name:'Sora',returnWarehouse:{address:'Kho cũ'}};
    const currentStore = {id:'shop',name:'Sora',returnWarehouse:{address:'Kho mới'}};
    const prisma = {
      user:{findUnique:jest.fn().mockResolvedValue({id:'owner',storeId:'shop'})},
      store:{findFirst:jest.fn().mockResolvedValue(currentStore)},
    };
    const cache = {get:jest.fn().mockResolvedValue(oldStore),set:jest.fn().mockResolvedValue(undefined)};
    return {prisma,cache,currentStore,oldStore,service:new StoresService(prisma as never,cache as never)};
  }
  it('continues serving normal reads through the existing cache', async () => {
    const {service,cache,prisma,oldStore}=setup();
    expect(await service.getMyStore('owner')).toEqual(oldStore);
    expect(cache.get).toHaveBeenCalledWith('store:my-store:owner');
    expect(prisma.store.findFirst).not.toHaveBeenCalled();
  });
  it('bypasses stale data for an explicit fresh read and refreshes the cache', async () => {
    const {service,cache,prisma,currentStore}=setup();
    expect(await service.getMyStore('owner',true)).toEqual(currentStore);
    expect(cache.get).not.toHaveBeenCalled();
    expect(prisma.store.findFirst).toHaveBeenCalledWith(expect.objectContaining({where:{id:'shop',isDeleted:false}}));
    expect(cache.set).toHaveBeenCalledWith('store:my-store:owner',currentStore,60);
  });
  it('does not return cached settings for an unassigned fresh request', async () => {
    const {service,prisma}=setup();
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.store.findFirst.mockResolvedValue(null);
    await expect(service.getMyStore('owner',true)).rejects.toThrow('chưa được phân công');
  });
});
