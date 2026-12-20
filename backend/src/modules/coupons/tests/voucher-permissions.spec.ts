import { BadRequestException, ConflictException, ForbiddenException, GoneException } from '@nestjs/common';
import { CouponStatus, UserRole } from '@prisma/client';
import { Reflector } from '@nestjs/core';
import { CouponsService } from '../coupons.service';
import { StoreCouponsController, CollaboratorCouponsController, AdminCouponsController, PublicCouponsController } from '../coupons.controller';
import { RolesGuard } from '../../../common/guards/roles.guard';

describe('Word section 7 voucher ownership and lifecycle', () => {
  function fixture(overrides: any = {}) {
    let clock = 0;
    const coupon: any = { id: 'coupon', storeId: 'shop', collaboratorId: 'kol', collaborator: {role:'COLLABORATOR'}, codeNormalized: 'AUDIT5',
      status: CouponStatus.ACTIVE, fundingSource: 'SHOP_FUNDED', benefitType: 'GOODS', scopeType: 'STORE_WIDE',
      discountType: 'PERCENTAGE', discountValue: 5, maximumDiscountAmount: 50000,
      shopFundingRate: 100, platformFundingRate: 0, approvedBy: 'owner', approvedAt: new Date('2026-10-01'),
      updatedAt: new Date('2026-10-01'), statusBeforeBlock: null, expiresAt: new Date('2099-01-01'), ...overrides };
    const prisma: any = {
      product: { findMany: jest.fn().mockResolvedValue([]) },
      user: { findMany: jest.fn().mockResolvedValue([]) },
      store: { findUnique: jest.fn().mockResolvedValue({ id: 'shop', ownerId: 'owner' }) },
      coupon: {
        findFirst: jest.fn(async ({ where }: any) => (!where.collaboratorId || where.collaboratorId === coupon.collaboratorId) ? { ...coupon } : null),
        findUnique: jest.fn(async ({ where }: any) => where.id ? { ...coupon } : null),
        create: jest.fn(async ({ data }: any) => ({ id: 'new-coupon', ...data })),
        count: jest.fn().mockResolvedValue(0),
        updateMany: jest.fn().mockResolvedValue({ count: 0 }),
        update: jest.fn(async ({ where, data }: any) => {
          for (const [key, value] of Object.entries(where)) {
            if (value === undefined) continue;
            const actual = coupon[key];
            if (key === 'updatedAt' && typeof value === 'object' && !(value instanceof Date)) {
              const range = value as { gte: Date; lt: Date };
              if (actual < range.gte || actual >= range.lt) throw { code: 'P2025' };
              continue;
            }
            if (value instanceof Date ? actual?.getTime() !== value.getTime() : actual !== value) throw { code: 'P2025' };
          }
          Object.assign(coupon, data, { updatedAt: new Date(Date.parse('2026-10-16') + ++clock) });
          return { ...coupon };
        }),
      },
      auditLog: { findMany: jest.fn().mockResolvedValue([]), create: jest.fn() }, notification: { create: jest.fn() }, order: { count: jest.fn().mockResolvedValue(0) },
      $transaction: jest.fn((callback: any) => callback(prisma)),
      $queryRaw: jest.fn(),
    };
    const service: any = new CouponsService(prisma, { get: jest.fn(), set: jest.fn(), del: jest.fn() } as any);
    service.checkRateLimit = jest.fn();
    return { service, prisma, coupon };
  }

  it.each(['other-owner', '6e9eb89c-f544-4f87-b724-1fe7aace2edc', 'df25d2c6-706a-4ff1-973e-17b222626764'])(
    'rejects foreign store management, including former demo exceptions (%s)', async userId => {
      const { service, prisma } = fixture();
      await expect(service.getStoreCoupons('shop', userId, 'SHOP_MANAGER', {})).rejects.toBeInstanceOf(ForbiddenException);
      expect(prisma.coupon.update).not.toHaveBeenCalled();
    });

  it('only loads shareable codes for the manager of the requested store', async () => {
    const { service } = fixture();
    const loadCoupons = jest.spyOn(service, 'getPublicStoreCoupons').mockResolvedValue([]);
    await expect(service.getShareableStoreCoupons('shop', 'other-owner', UserRole.SHOP_MANAGER)).rejects.toBeInstanceOf(ForbiddenException);
    expect(loadCoupons).not.toHaveBeenCalled();
    await expect(service.getShareableStoreCoupons('shop', 'owner', UserRole.SHOP_MANAGER)).resolves.toEqual([]);
    expect(loadCoupons).toHaveBeenCalledWith('shop');
  });

  it.each(['PLATFORM_FUNDED', 'CO_FUNDED'])('denies Shop policy writes against stored %s funding', async fundingSource => {
    const { service, prisma } = fixture({ fundingSource, platformFundingRate: 100 });
    for (const payload of [{ budgetTotal: 999999999 }, { discountValue: 99 }, { minimumOrderAmount: 0 }, { fundingSource: 'SHOP_FUNDED' }]) {
      await expect(service.updateCouponPolicy('shop', 'coupon', 'owner', 'SHOP_MANAGER', payload)).rejects.toBeInstanceOf(GoneException);
    }
    expect(prisma.coupon.update).not.toHaveBeenCalled();
  });

  it('only applies proposed conditions after System Manager approval', async () => {
    const { service, prisma, coupon } = fixture({
      displayCode: 'AUDIT5',
      store: { id: 'shop', name: 'Shop kiểm thử' },
      couponProducts: [], couponCategories: [], usageLimitTotal: null,
      usageCount: 0, budgetTotal: null, budgetUsed: 0,
    });
    prisma.product.findMany.mockResolvedValue([{ id: 'product', storeId: 'shop', price: 500000, variants: [] }]);
    prisma.exclusiveDealProposal = { findMany: jest.fn().mockResolvedValue([]) };
    prisma.coupon.findMany = jest.fn().mockResolvedValue([coupon]);
    prisma.coupon.findUnique.mockImplementation(async ({ where }: any) =>
      where.codeNormalized === coupon.codeNormalized ? { ...coupon } : null);
    const cart = { code: 'AUDIT5', items: [{ productId: 'product', quantity: 1 }] };
    const extendedDate = new Date('2099-06-01T00:00:00.000Z').toISOString();
    await service.updateCouponPolicy('shop', 'coupon', 'owner', 'SHOP_MANAGER', {
      budgetTotal: 1000000,
      discountValue: 15,
      maximumDiscountAmount: 70000,
      minimumOrderAmount: 200000,
      expiresAt: extendedDate,
    });
    expect(coupon.discountValue).toBe(5);
    expect(coupon.expiresAt?.toISOString()).not.toBe(extendedDate);
    await expect(service.validateCoupon(cart)).resolves.toMatchObject({ code: 'AUDIT5', discountAmount: 25000 });
    await expect(service.updateCouponPolicy('shop', 'coupon', 'admin', 'SYSTEM_ADMIN', {}, undefined, { approve: true })).rejects.toBeInstanceOf(ForbiddenException);
    await service.updateCouponPolicy('shop', 'coupon', 'manager', 'SYSTEM_MANAGER', {}, undefined, { approve: true });
    expect(Number(coupon.budgetTotal)).toBe(1000000);
    expect(Number(coupon.discountValue)).toBe(15);
    expect(Number(coupon.maximumDiscountAmount)).toBe(70000);
    expect(Number(coupon.minimumOrderAmount)).toBe(200000);
    expect(coupon.expiresAt?.toISOString()).toBe(extendedDate);
    expect(Number(coupon.shopFundingRate)).toBe(100);
    expect(Number(coupon.platformFundingRate)).toBe(0);
    await expect(service.validateCoupon(cart)).resolves.toMatchObject({ code: 'AUDIT5', discountAmount: 70000 });
  });

  it('keeps the live conditions when the System Manager rejects edits', async () => {
    const { service, coupon } = fixture({ discountValue: 10 });
    await service.updateCouponPolicy('shop', 'coupon', 'owner', 'SHOP_MANAGER', { discountValue: 3 });
    await expect(service.updateCouponPolicy('shop', 'coupon', 'owner', 'SHOP_MANAGER', { minimumOrderAmount: 500000 })).rejects.toBeInstanceOf(BadRequestException);
    await service.updateCouponPolicy('shop', 'coupon', 'manager', 'SYSTEM_MANAGER', {}, undefined, { approve: false });
    expect(coupon.discountValue).toBe(10);
  });

  it('notifies both the shop owner and System Manager when the KOC requests cancellation', async () => {
    const { service, prisma, coupon } = fixture({
      displayCode: 'AUDIT5', store: { name: 'Shop', ownerId: 'owner' },
    });
    prisma.user = { findMany: jest.fn().mockResolvedValue([{ id: 'manager' }]) };
    prisma.notification.createMany = jest.fn();
    const request = { reason: 'Muốn chuyển sang mã mới' };
    await expect(service.requestKolCouponCancellation('other-kol', 'coupon', request)).rejects.toMatchObject({ status: 404 });
    await service.requestKolCouponCancellation('kol', 'coupon', request);
    expect(coupon).toMatchObject({
      status: CouponStatus.PENDING_BLOCK_APPROVAL, statusBeforeBlock: CouponStatus.ACTIVE,
      blockedReason: request.reason,
    });
    expect(prisma.notification.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ userId: 'manager' }), expect.objectContaining({ userId: 'owner' })],
    });
    await expect(service.requestKolCouponCancellation('kol', 'coupon', request)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.adminBlockCoupon('coupon', 'admin', request)).rejects.toBeInstanceOf(BadRequestException);
    await service.adminReviewBlockRequest('coupon', 'manager', true);
    expect(coupon.status).toBe(CouponStatus.BLOCKED);
  });

  it('restores paused status when the System Manager declines a KOC cancellation', async () => {
    const { service, coupon } = fixture({
      status: CouponStatus.PENDING_BLOCK_APPROVAL, statusBeforeBlock: CouponStatus.PAUSED,
      store: { name: 'Shop', ownerId: 'owner' },
    });
    await service.adminReviewBlockRequest('coupon', 'manager', false);
    expect(coupon).toMatchObject({ status: CouponStatus.PAUSED, blockedReason: null });
  });

  it("Admin cannot reactivate platform voucher policy through the legacy edit API", async () => {const {service,coupon}=fixture({fundingSource:'PLATFORM_FUNDED',shopFundingRate:0,platformFundingRate:100});await expect(service.updateCouponPolicy('shop','coupon','admin','SYSTEM_ADMIN',{budgetTotal:2000000})).rejects.toBeInstanceOf(ForbiddenException);expect(coupon.fundingSource).toBe('PLATFORM_FUNDED');});

  it.each(['SYSTEM_ADMIN', 'SYSTEM_MANAGER', 'COLLABORATOR', 'CUSTOMER'])(
    'does not let %s approve a KOL proposal or spend Shop budget by issuing a Shop coupon', async role => {
      const { service, prisma } = fixture({ status: 'PENDING_APPROVAL' });
      await expect(service.approveCoupon('shop', 'coupon', 'owner', role, { discountType: 'PERCENTAGE', discountValue: 5 })).rejects.toBeInstanceOf(ForbiddenException);
      await expect(service.createStoreCoupon('shop', 'owner', role, { code: 'AUDIT5' })).rejects.toBeInstanceOf(GoneException);
      expect(prisma.coupon.update).not.toHaveBeenCalled(); expect(prisma.coupon.create).not.toHaveBeenCalled();
    });

  it('only the owner Shop can approve and fund a pending proposal', async () => {
    const { service, coupon } = fixture({ status: 'PENDING_APPROVAL', approvedBy: null, approvedAt: null });
    await service.approveCoupon('shop', 'coupon', 'owner', 'SHOP_MANAGER', { discountType: 'PERCENTAGE', discountValue: 5, maximumDiscountAmount: 50000 });
    expect(coupon.status).toBe('PENDING_ADMIN_APPROVAL'); expect(coupon.approvedBy).toBe('owner');
    expect(coupon.fundingSource).toBe('SHOP_FUNDED'); expect(Number(coupon.shopFundingRate)).toBe(100);
  });

  it.each(['ACTIVE', 'PAUSED', 'PENDING_APPROVAL', 'REJECTED'])(
    'restores %s after blocking without inventing an approval', async status => {
      const unapproved = status === 'PENDING_APPROVAL' || status === 'REJECTED';
      const { service, coupon } = fixture({ status, ...(unapproved ? { approvedBy: null, approvedAt: null } : {}) });
      await service.adminBlockCoupon('coupon', 'admin', { reason: 'Audit security hold' });
      expect(coupon.status).toBe('BLOCKED'); expect(coupon.statusBeforeBlock).toBe(status);
      await service.adminUnblockCoupon('coupon', 'admin');
      expect(coupon.status).toBe(status); expect(coupon.statusBeforeBlock).toBeNull();
      if (unapproved) expect(coupon.approvedBy).toBeNull();
    });

  it('keeps a never-approved legacy blocked proposal pending and does not allow KOL activation', async () => {
    const { service, coupon } = fixture({ status: 'BLOCKED', approvedBy: null, approvedAt: null });
    await service.adminUnblockCoupon('coupon', 'admin');
    expect(coupon.status).toBe('PENDING_APPROVAL');
    await expect(service.setStoreCouponPaused('shop', 'coupon', 'owner', UserRole.SHOP_MANAGER, false))
      .rejects.toBeInstanceOf(BadRequestException);
  });

  it('does not auto-activate legacy approved blocked coupons when their former state is unknown', async () => {
    const { service, coupon } = fixture({ status: 'BLOCKED' });
    await service.adminUnblockCoupon('coupon', 'admin'); expect(coupon.status).toBe('PAUSED');
  });

  it('rejects repeated blocking, unblocking a non-blocked coupon, and expired activation', async () => {
    const { service, coupon } = fixture({ expiresAt: new Date('2000-01-01') });
    await expect(service.adminUnblockCoupon('coupon', 'admin')).rejects.toBeInstanceOf(BadRequestException);
    await service.adminBlockCoupon('coupon', 'admin', { reason: 'Audit' });
    await expect(service.adminBlockCoupon('coupon', 'admin', { reason: 'Again' })).rejects.toBeInstanceOf(BadRequestException);
    expect(coupon.statusBeforeBlock).toBe('ACTIVE');
    await service.adminUnblockCoupon('coupon', 'admin'); expect(coupon.status).toBe('EXPIRED');
  });

  it('a stale Shop pause cannot overwrite an Admin block', async () => {
    const { service, prisma, coupon } = fixture();
    prisma.coupon.findFirst.mockImplementationOnce(async () => {
      const snapshot = { ...coupon }; coupon.status = 'BLOCKED'; return snapshot;
    });
    await expect(service.setStoreCouponPaused('shop', 'coupon', 'owner', UserRole.SHOP_MANAGER, true))
      .rejects.toBeInstanceOf(ConflictException);
    expect(coupon.status).toBe('BLOCKED'); expect(prisma.auditLog.create).not.toHaveBeenCalled();
  });

  it.each([CouponStatus.ACTIVE, CouponStatus.PAUSED])('denies KOL and foreign shop writes for %s', async status => {
    const { service, prisma } = fixture({ status });
    expect(() => new CollaboratorCouponsController(service).togglePause()).toThrow(ForbiddenException);
    await expect(service.setStoreCouponPaused('shop', 'coupon', 'kol', UserRole.COLLABORATOR, true)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.setStoreCouponPaused('shop', 'coupon', 'other-owner', UserRole.SHOP_MANAGER, false)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.coupon.update).not.toHaveBeenCalled();
  });

  it('lets the owner pause and resume and treats repeated writes as the same requested state', async () => {
    const { service, prisma, coupon } = fixture();
    await service.setStoreCouponPaused('shop', 'coupon', 'owner', UserRole.SHOP_MANAGER, true);
    expect(coupon.status).toBe(CouponStatus.PAUSED);
    await service.setStoreCouponPaused('shop', 'coupon', 'owner', UserRole.SHOP_MANAGER, true);
    expect(prisma.coupon.update).toHaveBeenCalledTimes(1);
    prisma.coupon.findFirst.mockResolvedValueOnce({ ...coupon }).mockResolvedValueOnce(null);
    await service.setStoreCouponPaused('shop', 'coupon', 'owner', UserRole.SHOP_MANAGER, false);
    expect(coupon.status).toBe(CouponStatus.ACTIVE);
    expect(prisma.auditLog.create).toHaveBeenCalledTimes(2);
  });

  it('a stale Shop approval cannot overwrite an Admin block', async () => {
    const { service, prisma, coupon } = fixture({ status: 'PENDING_APPROVAL', approvedBy: null, approvedAt: null });
    prisma.coupon.findFirst.mockImplementationOnce(async () => {
      const snapshot = { ...coupon }; coupon.status = 'BLOCKED'; return snapshot;
    });
    await expect(service.approveCoupon('shop', 'coupon', 'owner', 'SHOP_MANAGER', { discountType: 'PERCENTAGE', discountValue: 5, maximumDiscountAmount: 50000 })).rejects.toBeInstanceOf(ConflictException);
    expect(coupon.status).toBe('BLOCKED'); expect(coupon.approvedBy).toBeNull();
  });

  it('KOL cannot delete an active/blocked voucher to bypass Shop/Admin controls', async () => {
    const { service, prisma, coupon } = fixture();
    await expect(service.softDeleteCoupon('kol', 'coupon', {})).rejects.toBeInstanceOf(BadRequestException);
    coupon.status = 'BLOCKED';
    await expect(service.softDeleteCoupon('kol', 'coupon', {})).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.coupon.update).not.toHaveBeenCalled();
  });

  it('enforces the voucher role matrix using actual controller metadata and RolesGuard', () => {
    const guard = new RolesGuard(new Reflector());
    const matrix: Array<[any, string, UserRole[]]> = [
      [StoreCouponsController, 'getShareableStoreCoupons', [UserRole.SHOP_MANAGER]],
      [StoreCouponsController, 'createStoreCoupon', [UserRole.SHOP_MANAGER]],
      [StoreCouponsController, 'approveCoupon', [UserRole.SHOP_MANAGER]],
      [StoreCouponsController, 'setCouponPaused', [UserRole.SHOP_MANAGER]],
      [AdminCouponsController, 'approveExceptionCoupon', [UserRole.SYSTEM_MANAGER]],
      [AdminCouponsController, 'reviewCouponPolicy', [UserRole.SYSTEM_MANAGER]],
      [AdminCouponsController, 'reviewBlockRequest', [UserRole.SYSTEM_MANAGER]],
      [CollaboratorCouponsController, 'proposeCoupon', [UserRole.COLLABORATOR]],
      [CollaboratorCouponsController, 'requestCancellation', [UserRole.COLLABORATOR]],
      [
        AdminCouponsController,
        'createPlatformCoupon',
        [UserRole.SYSTEM_ADMIN, UserRole.SYSTEM_MANAGER],
      ],
      [PublicCouponsController, 'getSavedCouponIds', Object.values(UserRole)],
      [
        PublicCouponsController,
        'getSavedAvailableCoupons',
        Object.values(UserRole),
      ],
      [
        PublicCouponsController,
        'getSavedExpiredCoupons',
        Object.values(UserRole),
      ],
      [PublicCouponsController, 'saveCoupon', Object.values(UserRole)],
      [PublicCouponsController, 'removeSavedCoupon', Object.values(UserRole)],
    ];
    for (const [Controller, method, permitted] of matrix) for (const role of Object.values(UserRole)) {
      const context: any = { getClass: () => Controller, getHandler: () => Controller.prototype[method],
        switchToHttp: () => ({ getRequest: () => ({ user: { id: 'audit', role } }) }) };
      if (permitted.includes(role)) expect(guard.canActivate(context)).toBe(true);
      else expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
    }
  });

  it("Customer cannot retrieve or mutate retired saved voucher inventories", async () => {const {service,prisma}=fixture();prisma.customerSavedCoupon={findMany:jest.fn(),deleteMany:jest.fn()};await expect(service.getSavedCouponIds('customer-a')).resolves.toEqual([]);await expect(service.removeSavedCoupon('customer-a','voucher-a')).rejects.toBeInstanceOf(GoneException);expect(prisma.customerSavedCoupon.findMany).not.toHaveBeenCalled();expect(prisma.customerSavedCoupon.deleteMany).not.toHaveBeenCalled();});

  it('routes both 10% and 15% Shop codes to System Manager', async () => {
    const { service, prisma } = fixture();
    prisma.user = { findUnique: jest.fn().mockResolvedValue({ id: 'kol', fullName: 'Thảo Nhi', role: 'COLLABORATOR', isActive: true, isDeleted: false }) };
    prisma.storeCollaborator = { findUnique: jest.fn().mockResolvedValue({ status: 'APPROVED' }) };
    prisma.coupon.count = jest.fn().mockResolvedValue(0);

    const issued = await service.createStoreCoupon('shop', 'owner', 'SHOP_MANAGER', {
      collaboratorId: 'kol',
      code: 'THAONHINEW',
      discountType: 'PERCENTAGE',
      discountValue: 10,
      maximumDiscountAmount: 50000,
      expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
    });
    expect(issued.coupon.status).toBe(CouponStatus.PENDING_ADMIN_APPROVAL);
    expect(prisma.coupon.updateMany).not.toHaveBeenCalled();

    const escalated = await service.createStoreCoupon('shop', 'owner', 'SHOP_MANAGER', {
      collaboratorId: 'kol',
      code: 'THAONHI15',
      discountType: 'PERCENTAGE',
      discountValue: 15,
      maximumDiscountAmount: 80000,
    });
    expect(escalated.coupon.status).toBe(CouponStatus.PENDING_ADMIN_APPROVAL);
  });

  it.each([[1, 1], [0, 3]])('rejects activation when store usage is %i and total usage is %i', async (storeCount, totalCount) => {
    const { service, prisma } = fixture({ status: CouponStatus.PENDING_ADMIN_APPROVAL });
    prisma.coupon.count.mockResolvedValueOnce(storeCount).mockResolvedValueOnce(totalCount);
    await expect(service.adminApproveExceptionCoupon('coupon', 'manager', true)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.coupon.update).not.toHaveBeenCalled();
  });

  it('activates a Manager-approved coupon when space remains', async () => {
    const { service, prisma, coupon } = fixture({ status: CouponStatus.PENDING_ADMIN_APPROVAL });
    prisma.coupon.count.mockResolvedValueOnce(0).mockResolvedValueOnce(2);
    await service.adminApproveExceptionCoupon('coupon', 'manager', true);
    expect(coupon.status).toBe(CouponStatus.ACTIVE);
    expect(coupon.approvedBy).toBe('manager');
  });

  it.each([CouponStatus.PENDING_APPROVAL, CouponStatus.PENDING_ADMIN_APPROVAL])('requires Shop terms before Manager can activate %s', async status => {
    const { service, prisma } = fixture({ status, approvedBy: null, approvedAt: null });
    await expect(service.adminApproveExceptionCoupon('coupon', 'manager', true)).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.coupon.update).not.toHaveBeenCalled();
  });
});
