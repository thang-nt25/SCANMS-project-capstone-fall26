import { BadRequestException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { PricingService } from './pricing.service';

describe('PricingService promotion creation', () => {
  function setup() {
    const tx = {
      store:{findUnique:jest.fn(async()=>({id:'store',categoryName:null}))},
      $queryRaw: jest.fn().mockResolvedValue([]),
      product: { findFirst: jest.fn().mockResolvedValue({ id: 'product', storeId: 'store', moderationStatus: 'APPROVED', isActive: true, title: 'Cleanser', floorPrice: 150000, listPrice: 235000, variants: [] }) },
      productPricePromotion: { create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'promotion', ...data })) },
      auditLog: { findMany:jest.fn(async()=>[]), create: jest.fn().mockResolvedValue({}) },
      user: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const prisma = { $transaction: jest.fn().mockImplementation(callback => callback(tx)) };
    return { tx, prisma, service: new PricingService(prisma as any, {} as any) };
  }
  const request = () => ({ productId: 'product', proposedPrice: 212000, startsAt: new Date(Date.now() + 60000), endsAt: new Date(Date.now() + 86400000), reason: 'Test promotion request' });

  it('persists a positive budget when the Shop form omits it', async () => {
    const { service, tx } = setup();
    const result = await service.create('shop', UserRole.SHOP_MANAGER, request());
    expect(result.budgetTotal).toBe(1000000000000);
    expect(tx.productPricePromotion.create).toHaveBeenCalledWith({ data: expect.objectContaining({ proposedPrice: 212000, budgetTotal: 1000000000000 }) });
  });
  it('preserves an explicitly supplied budget', async () => {
    const { service } = setup();
    expect((await service.create('shop', UserRole.SHOP_MANAGER, { ...request(), budgetTotal: 500000 })).budgetTotal).toBe(500000);
  });
  it.each([0, -1, Infinity, NaN, 1000000000001])('rejects invalid budget %s before writing', async budgetTotal => {
    const { service, prisma } = setup();
    await expect(service.create('shop', UserRole.SHOP_MANAGER, { ...request(), budgetTotal })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
  it('uses the same default for batch requests', async () => {
    const { service } = setup();
    const dto = request();
    const result = await service.batchCreate('shop', UserRole.SHOP_MANAGER, { startsAt: dto.startsAt, endsAt: dto.endsAt, reason: dto.reason, items: [{ productId: dto.productId, proposedPrice: dto.proposedPrice }] });
    expect(result.promotions[0].budgetTotal).toBe(1000000000000);
  });
});
