import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { StoresService } from './stores.service';
import { UpdateStoreDto } from './dto/update-store.dto';
import { CreateProductDto } from '../products/dto/create-product.dto';
import { UpdateProductDto } from '../products/dto/update-product.dto';

describe('Shop commission input', () => {
  const store = { id: 's1', slug: 'shop', name: 'Shop', adminCeilingRate: 18, defaultCommissionRate: 7.5 };
  function setup() {
    const prisma: any = {
      user: { findUnique: jest.fn().mockResolvedValue({ storeId: 's1' }) },
      store: {
        findFirst: jest.fn().mockResolvedValue({ ...store }),
        update: jest.fn().mockImplementation(async ({ data }) => ({ ...store, ...data })),
      },
    };
    return { prisma, service: new StoresService(prisma) };
  }

  it.each([0, 4, 7.5, 18])('persists the shop-entered store rate %s', async rate => {
    const { service } = setup();
    const result = await service.updateMyStore('owner', { defaultCommissionRate: rate });
    expect(result.store.defaultCommissionRate).toBe(rate);
  });

  it('does not reset commission when editing the store profile', async () => {
    const { service, prisma } = setup();
    await service.updateMyStore('owner', { description: 'New description' });
    expect(prisma.store.update.mock.calls[0][0].data).not.toHaveProperty('defaultCommissionRate');
  });

  it.each([-1, 19, NaN, Infinity])('rejects invalid or over-ceiling rates %s before writing', async rate => {
    const { service, prisma } = setup();
    await expect(service.updateMyStore('owner', { defaultCommissionRate: rate })).rejects.toThrow();
    expect(prisma.store.update).not.toHaveBeenCalled();
  });

  it.each([0, 4, 12.5, 25])('accepts configurable rates in API validation: %s', async rate => {
    for (const [Dto, field] of [[UpdateStoreDto, 'defaultCommissionRate'], [CreateProductDto, 'customCommissionRate'], [UpdateProductDto, 'customCommissionRate']] as const) {
      const errors = await validate(plainToInstance(Dto as any, { [field]: rate }) as object);
      expect(errors.filter(error => error.property === field)).toEqual([]);
    }
  });
});
