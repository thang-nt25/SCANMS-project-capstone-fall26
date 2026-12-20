import { ForbiddenException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { ProductsService } from '../products.service';

describe('Internal catalogue boundaries',()=>{
  const setup=()=>{
    const prisma={store:{findFirst:jest.fn(async()=>({id:'store-a',categoryName:'Mỹ phẩm & Chăm sóc da'}))},product:{findMany:jest.fn(async()=>[]),count:jest.fn(async()=>13)}};
    return {prisma,service:new ProductsService(prisma as any,{} as any)};
  };
  it('rejects customers and collaborators before querying the catalogue',async()=>{
    const {prisma,service}=setup();
    await expect(service.internalCatalogue('u',UserRole.CUSTOMER,{storeId:'store-a'})).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.store.findFirst).not.toHaveBeenCalled();
  });
  it('rejects a target store the caller cannot manage',async()=>{
    const {prisma,service}=setup();prisma.store.findFirst.mockResolvedValueOnce(null as any);
    await expect(service.internalCatalogue('u',UserRole.SHOP_MANAGER,{storeId:'other'})).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.product.findMany).not.toHaveBeenCalled();
  });
  it('only exposes approved same-industry specifications without stock, pricing or private proof',async()=>{
    const {prisma,service}=setup();const result=await service.internalCatalogue('u',UserRole.SHOP_MANAGER,{storeId:'store-a',search:'serum',page:2});
    const query=(prisma.product.findMany.mock.calls as any)[0][0];
    expect(query.where).toMatchObject({isDeleted:false,isActive:true,moderationStatus:'APPROVED',categoryName:'Mỹ phẩm & Chăm sóc da',store:{isVerified:true,isDeleted:false,isActive:true}});
    expect(query.skip).toBe(12);expect(query.take).toBe(12);
    for(const field of ['price','floorPrice','stockQuantity','originProofImages','labelProofImages','mediaAssets','variants'])expect(query.select[field]).toBeUndefined();
    expect(result.totalPages).toBe(2);expect(result.targetStoreId).toBe('store-a');
    expect(prisma.store.findFirst).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({id:'store-a'})}));
  });
});
