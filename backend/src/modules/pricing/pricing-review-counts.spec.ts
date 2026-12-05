import { ForbiddenException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { PricingService } from './pricing.service';

describe('Pricing review queue counts', () => {
  function setup(catalog: any[] = []) {
    const prisma = {
      product: { count: jest.fn().mockResolvedValue(3), findMany: jest.fn().mockResolvedValue(catalog) },
      productPricePromotion: { count: jest.fn().mockResolvedValue(207) },
      productReport: { count: jest.fn().mockResolvedValue(2) },
      $transaction: jest.fn().mockImplementation(queries => Promise.all(queries)),
    };
    return { prisma, service: new PricingService(prisma as any, {} as any) };
  }
  it('counts missing effective floors once per product and respects variant inheritance', async () => {
    const { service, prisma } = setup([
      { floorPrice: 100, variants: [{ floorPrice: null }] },
      { floorPrice: null, variants: [{ floorPrice: 50 }, { floorPrice: 80 }] },
      { floorPrice: null, variants: [{ floorPrice: null }, { floorPrice: 0 }] },
      { floorPrice: 100, variants: [{ floorPrice: 0 }] },
      { floorPrice: null, variants: [] },
      { floorPrice: 10, variants: [] },
    ]);
    expect(await service.reviewCounts(UserRole.SYSTEM_MANAGER)).toEqual({ moderation: 3, pricing: 3, promotions: 207, reports: 2 });
    expect(prisma.product.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { moderationStatus: 'APPROVED', isDeleted: false, deletedAt: null },
      select: expect.objectContaining({ variants: expect.objectContaining({ where: { isActive: true } }) }),
    }));
    expect(prisma.productReport.count).toHaveBeenCalledWith({ where: { status: { in: ['PENDING', 'ESCALATED'] } } });
    expect(prisma.productPricePromotion.count).toHaveBeenCalledWith({ where: { status: 'PENDING' } });
  });
  it('supports Admin and an empty floor queue', async () => {
    const { service } = setup();
    expect((await service.reviewCounts(UserRole.SYSTEM_ADMIN)).pricing).toBe(0);
  });
  it.each([UserRole.SHOP_MANAGER, UserRole.COLLABORATOR, UserRole.CUSTOMER])('rejects role %s before reading queue data', async role => {
    const { service, prisma } = setup();
    await expect(service.reviewCounts(role)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.product.count).not.toHaveBeenCalled();
  });
});
