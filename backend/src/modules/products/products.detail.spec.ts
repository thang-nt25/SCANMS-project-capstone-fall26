import { UserRole } from '@prisma/client';
import { ProductsService } from './products.service';

describe('Product detail for moderation', () => {
  it('returns all active variants so the reviewer sees each SKU, price and stock', async () => {
    const variants = [
      { id: 'variant-a', name: 'Mẫu A', sku: 'QA-A', price: 220000, stockQuantity: 100 },
      { id: 'variant-b', name: 'Mẫu B', sku: 'QA-B', price: 210000, stockQuantity: 100 },
    ];
    const findFirst = jest.fn().mockResolvedValue({
      id: 'product-id',
      isDeleted: false,
      variants,
    });
    const service = new ProductsService(
      {
        product: { findFirst },
        mediaAsset: { findMany: jest.fn().mockResolvedValue([]) },
      } as never,
      {} as never,
    );

    const detail = await service.findOne('product-id', {
      id: 'reviewer-id',
      role: UserRole.SYSTEM_MANAGER,
    });

    expect(findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        include: expect.objectContaining({
          variants: expect.objectContaining({
            where: { isActive: true },
            select: expect.objectContaining({
              sku: true,
              price: true,
              stockQuantity: true,
            }),
          }),
        }),
      }),
    );
    expect(detail.variants).toEqual(variants);
  });
});
