import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { CouponsService } from './coupons.service';

describe('coupon chat live status', () => {
  const coupon = { id: 'coupon', collaboratorId: 'kol', storeId: 'store', displayCode: 'SORA4',
    status: 'ACTIVE', discountType: 'PERCENTAGE', discountValue: '10',
    minimumOrderAmount: '200000', maximumDiscountAmount: '50000',
    scopeType: 'STORE_WIDE', expiresAt: null, couponProducts: [] };
  let db: any;
  let service: CouponsService;
  beforeEach(() => {
    db = { coupon: { findUnique: jest.fn().mockResolvedValue(coupon) },
      store: { findUnique: jest.fn().mockResolvedValue({ ownerId: 'shop' }) } };
    service = new CouponsService(db);
  });
  it.each([UserRole.COLLABORATOR, UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER])(
    'returns the current approved policy for authorized %s', async role => {
      const user = role === UserRole.COLLABORATOR ? 'kol' : role === UserRole.SHOP_MANAGER ? 'shop' : 'manager';
      expect(await service.getCouponChatStatus('coupon', user, role)).toMatchObject({
        code: 'SORA4', status: 'ACTIVE', discountValue: 10, minimumOrderAmount: 200000,
      });
    });
  it.each([[UserRole.COLLABORATOR, 'other-kol'], [UserRole.SHOP_MANAGER, 'other-shop'], [UserRole.CUSTOMER, 'kol']])(
    'rejects an unrelated %s', async (role, user) => {
      await expect(service.getCouponChatStatus('coupon', user, role as UserRole)).rejects.toBeInstanceOf(ForbiddenException);
    });
  it('reads each transition from storage instead of retaining the original proposal', async () => {
    for (const status of ['PENDING_APPROVAL', 'PENDING_ADMIN_APPROVAL', 'ACTIVE', 'PAUSED', 'REJECTED']) {
      db.coupon.findUnique.mockResolvedValue({ ...coupon, status });
      expect((await service.getCouponChatStatus('coupon', 'kol', UserRole.COLLABORATOR)).status).toBe(status);
    }
  });
  it('rejects missing records', async () => {
    db.coupon.findUnique.mockResolvedValue(null);
    await expect(service.getCouponChatStatus('missing', 'kol', UserRole.COLLABORATOR)).rejects.toBeInstanceOf(NotFoundException);
  });
});
