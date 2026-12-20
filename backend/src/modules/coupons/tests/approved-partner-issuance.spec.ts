import { CouponsService } from '../coupons.service';
import { UserRole, DiscountType } from '@prisma/client';

describe('Exclusive code issuance for approved partners', () => {
  function fixture(status: string | null = 'APPROVED') {
    const db: any = {
      store: { findUnique: jest.fn().mockImplementation(async ({where}) => ({id: where.id})) },
      storeCollaborator: { findUnique: jest.fn().mockResolvedValue(status ? { status } : null) },
      user: { findUnique: jest.fn().mockResolvedValue({ role: UserRole.COLLABORATOR, isActive: true, isDeleted: false }) },
      coupon: {
        findUnique: jest.fn().mockResolvedValue(null),
        count: jest.fn().mockResolvedValue(0),
        create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'new-code', ...data })),
        updateMany: jest.fn(),
      },
      auditLog: { findMany: jest.fn().mockResolvedValue([]), create: jest.fn() },
      notification: { create: jest.fn() },
      $transaction: jest.fn(async cb => cb(db)),
      $queryRaw: jest.fn(),
    };
    const service = new CouponsService(db);
    jest.spyOn(service as any, 'verifyStoreAccess').mockResolvedValue(undefined);
    const dto = { collaboratorId: 'kol', code: 'PARTNER10', discountType: DiscountType.PERCENTAGE, discountValue: 10, maximumDiscountAmount: 50000 };
    const run = () => service.createStoreCoupon('shop', 'owner', UserRole.SHOP_MANAGER, dto);
    return { db, service, dto, run };
  }

  it('submits a code without requiring a deal and leaves activation to System Manager', async () => {
    const { db, run } = fixture();
    await expect(run()).resolves.toMatchObject({ coupon: { status: 'PENDING_ADMIN_APPROVAL', collaboratorId: 'kol', storeId: 'shop' } });
    expect(db.coupon.updateMany).not.toHaveBeenCalled();
  });

  it.each([null, 'PENDING', 'REJECTED', 'TERMINATED'])('blocks unapproved partnership %s', async status => {
    const { db, run } = fixture(status);
    await expect(run()).rejects.toMatchObject({ status: 403 });
    expect(db.coupon.create).not.toHaveBeenCalled();
  });

  it('keeps high discounts pending Admin review without replacing the active code', async () => {
    const { db, dto, run } = fixture(); dto.discountValue = 15;
    await expect(run()).resolves.toMatchObject({ coupon: { status: 'PENDING_ADMIN_APPROVAL' } });
    expect(db.coupon.updateMany).not.toHaveBeenCalled();
  });

  it('blocks duplicate codes without expiring the existing code', async () => {
    const { db, run } = fixture(); db.coupon.findUnique.mockResolvedValue({ id: 'existing' });
    await expect(run()).rejects.toMatchObject({ status: 409 });
    expect(db.coupon.create).not.toHaveBeenCalled();
    expect(db.coupon.updateMany).not.toHaveBeenCalled();
  });

  it('still verifies shop ownership', async () => {
    const { db, service, run } = fixture();
    jest.spyOn(service as any, 'verifyStoreAccess').mockRejectedValue(new Error('No access'));
    await expect(run()).rejects.toThrow('No access');
    expect(db.coupon.create).not.toHaveBeenCalled();
  });
});
