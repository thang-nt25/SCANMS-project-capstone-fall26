import { Test, TestingModule } from '@nestjs/testing';
import { CouponsService } from '../coupons.service';
import { PrismaService } from '../../../core/database/prisma.service';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import {
  CouponStatus,
  DiscountType,
  CouponScope,
  CouponFundingSource,
  UserRole,
  Prisma,
} from '@prisma/client';

import { CacheService } from '../../../core/cache/cache.service';

describe('CouponsService (FR-12 Unit Tests)', () => {
  let service: CouponsService;
  let prisma: PrismaService;

  const mockCache = {
    get: jest.fn(),
    set: jest.fn(),
    del: jest.fn(),
    checkRateLimit: jest.fn().mockResolvedValue({
      allowed: true,
      remaining: 10,
      resetTime: Date.now() + 60000,
    }),
  };

  const mockPrisma = {
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
    },
    store: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
    },
    storeCollaborator: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    exclusiveDealProposal: {
      findFirst: jest.fn().mockResolvedValue({ id: 'approved-deal' }),
    },
    coupon: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
    },
    couponProduct: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    couponCategory: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    couponRedemption: {
      count: jest.fn(),
      create: jest.fn(),
    },
    notification: {
      create: jest.fn(),
    },
    commissionRule: {
      findFirst: jest.fn(),
    },
    order: {
      count: jest.fn(),
    },
    product: {
      findMany: jest.fn(),
    },
    auditLog: {
      create: jest.fn(),
    },
    $transaction: jest.fn((cb) => cb(mockPrisma)),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CouponsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: CacheService, useValue: mockCache },
      ],
    }).compile();

    service = module.get<CouponsService>(CouponsService);
    prisma = module.get<PrismaService>(PrismaService);
    jest.clearAllMocks();
  });

  describe('Public store coupon list', () => {
    it('returns only shareable fields and converts monetary values for customers', async () => {
      mockPrisma.coupon.findMany.mockResolvedValue([
        {
          id: 'coupon-uuid-1',
          code: 'SORA15',
          displayCode: 'SORA15',
          codeNormalized: 'SORA15',
          discountType: DiscountType.PERCENTAGE,
          discountValue: new Prisma.Decimal(15),
          minimumOrderAmount: new Prisma.Decimal(200000),
          maximumDiscountAmount: new Prisma.Decimal(80000),
          usageLimitTotal: 20,
          usageCount: 3,
          budgetTotal: null,
          budgetUsed: new Prisma.Decimal(0),
          expiresAt: new Date('2026-12-31T00:00:00.000Z'),
          scopeType: CouponScope.STORE_WIDE,
          fundingSource: CouponFundingSource.SHOP_FUNDED,
          couponProducts: [],
          couponCategories: [],
          store: { name: 'Sora Skin' },
        },
        {
          id: 'coupon-uuid-full',
          usageLimitTotal: 2,
          usageCount: 2,
        },
      ]);

      const result = await service.getPublicStoreCoupons('store-uuid-1');

      expect(result).toEqual([
        {
          id: 'coupon-uuid-1',
          code: 'SORA15',
          displayCode: 'SORA15',
          codeNormalized: 'SORA15',
          discountType: DiscountType.PERCENTAGE,
          discountValue: 15,
          minimumOrderAmount: 200000,
          maximumDiscountAmount: 80000,
          remainingUses: 17,
          expiresAt: new Date('2026-12-31T00:00:00.000Z'),
          scopeType: CouponScope.STORE_WIDE,
          fundingSource: CouponFundingSource.SHOP_FUNDED,
          products: [],
          categories: [],
          storeName: 'Sora Skin', couponType:'KOL_EXCLUSIVE',
        },
      ]);
      expect(mockPrisma.coupon.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            storeId: 'store-uuid-1',
            fundingSource: CouponFundingSource.SHOP_FUNDED,
            benefitType: 'GOODS',
            collaborator: { role: UserRole.COLLABORATOR },
            status: CouponStatus.ACTIVE,
            deletedAt: null,
          }),
        }),
      );
    });
  });

  describe('Section 8 & 9: normalizeAndValidateCode', () => {
    it('should trim and uppercase valid alphanumeric code', () => {
      expect(service.normalizeAndValidateCode('  thangvip10  ')).toBe(
        'THANGVIP10',
      );
      expect(service.normalizeAndValidateCode('kol2026')).toBe('KOL2026');
      expect(service.normalizeAndValidateCode('nhatxinh')).toBe('NHATXINH');
    });

    it('should reject code shorter than 4 characters', () => {
      expect(() => service.normalizeAndValidateCode('ABC')).toThrow(
        BadRequestException,
      );
    });

    it('should reject code longer than 20 characters', () => {
      expect(() =>
        service.normalizeAndValidateCode('A123456789012345678901'),
      ).toThrow(BadRequestException);
    });

    it('should reject code containing special characters, spaces, or Vietnamese accents', () => {
      expect(() => service.normalizeAndValidateCode('THẮNG10')).toThrow(
        BadRequestException,
      );
      expect(() => service.normalizeAndValidateCode('VIP 10')).toThrow(
        BadRequestException,
      );
      expect(() => service.normalizeAndValidateCode('CODE-10')).toThrow(
        BadRequestException,
      );
      expect(() => service.normalizeAndValidateCode('<SCRIPT>')).toThrow(
        BadRequestException,
      );
      expect(() => service.normalizeAndValidateCode('KOL🎉10')).toThrow(
        BadRequestException,
      );
    });

    it('should reject code composed solely of numbers', () => {
      expect(() => service.normalizeAndValidateCode('123456')).toThrow(
        BadRequestException,
      );
    });

    it('should reject banned keywords (Section 10)', () => {
      expect(() => service.normalizeAndValidateCode('ADMIN123')).toThrow(
        BadRequestException,
      );
      expect(() => service.normalizeAndValidateCode('SCANMSVIP')).toThrow(
        BadRequestException,
      );
      expect(() => service.normalizeAndValidateCode('OFFICIAL99')).toThrow(
        BadRequestException,
      );
      expect(() => service.normalizeAndValidateCode('SYSTEM2026')).toThrow(
        BadRequestException,
      );
      expect(() => service.normalizeAndValidateCode('SUPPORTME')).toThrow(
        BadRequestException,
      );
    });
  });

  it('requires the same KOL to have an approved deal in each eligible partner Shop, irrespective of scope', async () => {
    mockPrisma.storeCollaborator.findMany.mockResolvedValue([{ store: { id: 'shop-with-approved-deal' } }]);
    await expect(service.getEligibleStores('kol')).resolves.toEqual([{ id: 'shop-with-approved-deal' }]);
    expect(mockPrisma.storeCollaborator.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        collaboratorId: 'kol',
        status: 'APPROVED',
        store: {
          isDeleted: false,
          exclusiveDealProposals: { some: { collaboratorId: 'kol', status: 'APPROVED', closedAt: null } },
        },
      },
    }));
  });

  describe('Section 5 & 6: proposeCoupon', () => {
    const collaboratorId = 'collab-uuid-1';
    const storeId = 'store-uuid-1';
    const productIds = ['selected-product'];

    beforeEach(() => {
      mockPrisma.product.findMany.mockResolvedValue([{ id: productIds[0], title: 'Serum' }]);
      mockPrisma.exclusiveDealProposal.findFirst.mockResolvedValue({ id: 'approved-deal' });
    });

    it.each(['PENDING', 'REJECTED', 'TERMINATED'])('rejects a %s partnership even with an approved deal', async status => {
      mockPrisma.user.findUnique.mockResolvedValue({ id: collaboratorId, isActive: true, isDeleted: false });
      mockPrisma.store.findUnique.mockResolvedValue({ id: storeId, isDeleted: false });
      mockPrisma.storeCollaborator.findUnique.mockResolvedValue({ status });
      await expect(service.proposeCoupon(collaboratorId, { storeId, code: 'THANGVIP10' })).rejects.toThrow(ForbiddenException);
      expect(mockPrisma.coupon.create).not.toHaveBeenCalled();
    });

    it('should throw ForbiddenException if KOL not approved by Shop', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: collaboratorId,
        isActive: true,
        isDeleted: false,
      });
      mockPrisma.store.findUnique.mockResolvedValue({
        id: storeId,
        isDeleted: false,
      });
      mockPrisma.storeCollaborator.findUnique.mockResolvedValue(null);

      await expect(
        service.proposeCoupon(collaboratorId, {
          storeId,
          code: 'THANGVIP10',
        }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects a product outside the approved Shop', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ id: collaboratorId, isActive: true, isDeleted: false });
      mockPrisma.store.findUnique.mockResolvedValue({ id: storeId, isDeleted: false });
      mockPrisma.storeCollaborator.findUnique.mockResolvedValue({ status: 'APPROVED' });
      mockPrisma.product.findMany.mockResolvedValueOnce([]);
      await expect(service.proposeCoupon(collaboratorId, { storeId, code: 'NHICHOICE', productIds }))
        .rejects.toThrow('Danh sách có sản phẩm không thuộc cửa hàng');
      expect(mockPrisma.product.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ storeId, id: { in: productIds }, isActive: true, isDeleted: false }),
      }));
      expect(mockPrisma.coupon.create).not.toHaveBeenCalled();
    });

    it.each(['missing', 'pending', 'rejected', 'admin-pending', 'closed', 'other-shop'] as const)(
      'blocks coupon proposals when the deal is %s',
      async (state) => {
        mockPrisma.user.findUnique.mockResolvedValue({ id: collaboratorId, isActive: true, isDeleted: false });
        mockPrisma.store.findUnique.mockResolvedValue({ id: storeId, isDeleted: false });
        mockPrisma.storeCollaborator.findUnique.mockResolvedValue({ status: 'APPROVED' });
        const deal: Record<string, unknown> | null = state === 'missing' ? null : {
          id: 'deal', collaboratorId,
          storeId: state === 'other-shop' ? 'other-shop-id' : storeId,
          status: state === 'pending' ? 'PENDING' : state === 'rejected' ? 'REJECTED'
            : state === 'admin-pending' ? 'PENDING_ADMIN_APPROVAL' : 'APPROVED',
          closedAt: state === 'closed' ? new Date() : null,
        };
        mockPrisma.exclusiveDealProposal.findFirst.mockImplementation(async ({ where }) =>
          deal && Object.entries(where).every(([key, value]) => deal[key] === value) ? deal : null,
        );

        await expect(service.proposeCoupon(collaboratorId, { storeId, code: 'NHICHOICE', productIds }))
          .rejects.toThrow('ít nhất một thỏa thuận sản phẩm');
        expect(mockPrisma.coupon.create).not.toHaveBeenCalled();
      },
    );

    it('requires product selection and rejects a store-wide request', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ id: collaboratorId, isActive: true, isDeleted: false });
      mockPrisma.store.findUnique.mockResolvedValue({ id: storeId, isDeleted: false });
      mockPrisma.storeCollaborator.findUnique.mockResolvedValue({ status: 'APPROVED' });
      await expect(service.proposeCoupon(collaboratorId, { storeId, code: 'NHICHOICE' }))
        .rejects.toThrow('Vui lòng chọn');
      await expect(service.proposeCoupon(collaboratorId, { storeId, code: 'NHICHOICE', scopeType: 'STORE_WIDE', productIds }))
        .rejects.toThrow('Mã đề xuất chỉ áp dụng');
      expect(mockPrisma.coupon.create).not.toHaveBeenCalled();
    });

    it('should throw ConflictException if code already exists in DB', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: collaboratorId,
        isActive: true,
        isDeleted: false,
      });
      mockPrisma.store.findUnique.mockResolvedValue({
        id: storeId,
        isDeleted: false,
        defaultCommissionRate: 15,
      });
      mockPrisma.storeCollaborator.findUnique.mockResolvedValue({
        status: 'APPROVED',
      });
      mockPrisma.coupon.count.mockResolvedValue(0);
      mockPrisma.coupon.findUnique.mockResolvedValue({ ...{benefitType:'GOODS',fundingSource:CouponFundingSource.SHOP_FUNDED,collaborator:{role:UserRole.COLLABORATOR}},
        id: 'existing-uuid',
        codeNormalized: 'THANGVIP10',
      });

      await expect(
        service.proposeCoupon(collaboratorId, {
          storeId,
          code: 'THANGVIP10',
          productIds,
        }),
      ).rejects.toThrow(ConflictException);
    });

    it.each(['SINGLE_PRODUCT', 'SELECTED_PRODUCTS'])('allows an approved %s deal to qualify for a product coupon proposal', async scopeType => {
      const deal: Record<string, unknown> = { id: 'approved-deal', collaboratorId, storeId, status: 'APPROVED', closedAt: null, scopeType };
      mockPrisma.exclusiveDealProposal.findFirst.mockImplementation(async ({ where }) =>
        Object.entries(where).every(([key, value]) => deal[key] === value) ? deal : null,
      );
      mockPrisma.user.findUnique.mockResolvedValue({
        id: collaboratorId,
        isActive: true,
        isDeleted: false,
      });
      mockPrisma.store.findUnique.mockResolvedValue({
        id: storeId,
        name: 'Sora Skin Official',
        isDeleted: false,
        defaultCommissionRate: 15,
      });
      mockPrisma.storeCollaborator.findUnique.mockResolvedValue({
        status: 'APPROVED',
      });
      mockPrisma.coupon.count.mockResolvedValue(0);
      mockPrisma.coupon.findUnique.mockResolvedValue(null);
      mockPrisma.coupon.create.mockResolvedValue({
        id: 'new-coupon-uuid',
        codeNormalized: 'THANGVIP10',
        displayCode: 'THANGVIP10',
        status: CouponStatus.PENDING_APPROVAL,
        collaboratorId,
        storeId,
      });

      const result = await service.proposeCoupon(collaboratorId, {
        storeId,
        code: 'thangvip10',
        productIds,
      });

      expect(result.coupon.status).toBe(CouponStatus.PENDING_APPROVAL);
      expect(mockPrisma.coupon.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          scopeType: CouponScope.PRODUCTS,
          couponProducts: { create: [{ productId: productIds[0] }] },
        }),
      }));
      expect(mockPrisma.exclusiveDealProposal.findFirst).toHaveBeenCalledWith({
        where: { collaboratorId, storeId, status: 'APPROVED', closedAt: null },
        select: { id: true },
      });
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'COUPON_PROPOSED',
            userId: collaboratorId,
          }),
        }),
      );
    });

    it.each([
      { status: CouponStatus.PAUSED, expired: false, blocked: false },
      { status: CouponStatus.ACTIVE, expired: true, blocked: false },
      { status: CouponStatus.ACTIVE, expired: false, blocked: true },
      { status: CouponStatus.PENDING_BLOCK_APPROVAL, expired: false, blocked: true },
      { status: CouponStatus.PENDING_APPROVAL, expired: false, blocked: true },
    ])('checks replacement eligibility for $status (expired=$expired)', async ({ status, expired, blocked }) => {
      mockPrisma.user.findUnique.mockResolvedValue({ id: collaboratorId, isActive: true, isDeleted: false });
      mockPrisma.store.findUnique.mockResolvedValue({ id: storeId, isDeleted: false });
      mockPrisma.storeCollaborator.findUnique.mockResolvedValue({ status: 'APPROVED' });
      mockPrisma.coupon.findUnique.mockResolvedValue(null);
      mockPrisma.coupon.create.mockResolvedValue({ id: 'replacement', status: CouponStatus.PENDING_APPROVAL });
      const expiresAt = new Date(Date.now() + (expired ? -60_000 : 60_000));
      mockPrisma.coupon.count.mockImplementation(async ({ where }) => {
        const matchesStatus = typeof where.status === 'string' ? where.status === status : where.status.in.includes(status);
        const deadline = where.OR?.find((condition) => condition.expiresAt?.gt)?.expiresAt.gt;
        return Number(matchesStatus && (!deadline || expiresAt > deadline));
      });

      const result = service.proposeCoupon(collaboratorId, { storeId, code: 'NHIREPLACE5', productIds });
      if (blocked) {
        await expect(result).rejects.toThrow(BadRequestException);
        expect(mockPrisma.coupon.create).not.toHaveBeenCalled();
      } else {
        await expect(result).resolves.toMatchObject({ coupon: { status: CouponStatus.PENDING_APPROVAL } });
      }
      expect(mockPrisma.coupon.update).not.toHaveBeenCalled();
    });
  });

  describe('Section 6, 7, 13, 14, 15: approveCoupon & policy', () => {
    const storeId = 'store-uuid-1';
    const couponId = 'coupon-uuid-1';
    const userId = 'shop-owner-uuid';

    it('should reject if user is not store owner', async () => {
      mockPrisma.store.findUnique.mockResolvedValue({
        id: storeId,
        ownerId: 'other-user',
      });

      await expect(
        service.approveCoupon(
          storeId,
          couponId,
          userId,
          UserRole.SHOP_MANAGER,
          {
            discountType: DiscountType.PERCENTAGE,
            discountValue: 15,
          },
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('should reject invalid percentage (> 100 or <= 0)', async () => {
      mockPrisma.store.findUnique.mockResolvedValue({
        id: storeId,
        ownerId: userId,
      });
      mockPrisma.coupon.findFirst.mockResolvedValue({ ...{benefitType:'GOODS',fundingSource:CouponFundingSource.SHOP_FUNDED,collaborator:{role:UserRole.COLLABORATOR}},
        id: couponId,
        storeId,
        status: CouponStatus.PENDING_APPROVAL,
      });

      await expect(
        service.approveCoupon(
          storeId,
          couponId,
          userId,
          UserRole.SHOP_MANAGER,
          {
            discountType: DiscountType.PERCENTAGE,
            discountValue: 120,
          },
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('should approve coupon and set status to ACTIVE with policy config', async () => {
      mockPrisma.store.findUnique.mockResolvedValue({
        id: storeId,
        ownerId: userId,
      });
      mockPrisma.coupon.findFirst.mockResolvedValue({ ...{benefitType:'GOODS',fundingSource:CouponFundingSource.SHOP_FUNDED,collaborator:{role:UserRole.COLLABORATOR}},
        id: couponId,
        storeId,
        codeNormalized: 'THANGVIP10',
        status: CouponStatus.PENDING_APPROVAL,
      });
      mockPrisma.coupon.update.mockResolvedValue({
        id: couponId,
        status: CouponStatus.ACTIVE,
        discountType: DiscountType.PERCENTAGE,
        discountValue: new Prisma.Decimal(10),
      });

      const result = await service.approveCoupon(
        storeId,
        couponId,
        userId,
        UserRole.SHOP_MANAGER,
        {
          discountType: DiscountType.PERCENTAGE,
          discountValue: 10,
          maximumDiscountAmount: 50000,
          minimumOrderAmount: 200000,
          budgetTotal: 5000000,
          usageLimitTotal: 100,
        },
      );

      expect(result.coupon.status).toBe(CouponStatus.ACTIVE);
      expect(mockPrisma.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'COUPON_APPROVED',
          }),
        }),
      );
    });

    it('should reject Shop attempting to assign PLATFORM_FUNDED or CO_FUNDED without Admin authority', async () => {
      mockPrisma.store.findUnique.mockResolvedValue({
        id: storeId,
        ownerId: userId,
      });
      mockPrisma.coupon.findFirst.mockResolvedValue({ ...{benefitType:'GOODS',fundingSource:CouponFundingSource.SHOP_FUNDED,collaborator:{role:UserRole.COLLABORATOR}},
        id: couponId,
        storeId,
        status: CouponStatus.PENDING_APPROVAL,
      });

      await expect(
        service.approveCoupon(
          storeId,
          couponId,
          userId,
          UserRole.SHOP_MANAGER,
          {
            discountType: DiscountType.PERCENTAGE,
            discountValue: 15,
            fundingSource: CouponFundingSource.PLATFORM_FUNDED,
          },
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('preserves the submitted products when Shop approves using an older store-wide payload', async () => {
      mockPrisma.store.findUnique.mockResolvedValue({ id: storeId, ownerId: userId });
      mockPrisma.coupon.findFirst.mockResolvedValue({
        id: couponId,
        storeId,
        status: CouponStatus.PENDING_APPROVAL,
        scopeType: CouponScope.PRODUCTS,
        benefitType: 'GOODS',
        fundingSource: CouponFundingSource.SHOP_FUNDED,
        collaborator: { role: UserRole.COLLABORATOR },
      });
      mockPrisma.coupon.update.mockResolvedValue({ id: couponId, status: CouponStatus.ACTIVE });

      await service.approveCoupon(storeId, couponId, userId, UserRole.SHOP_MANAGER, {
        discountType: DiscountType.PERCENTAGE,
        discountValue: 10,
        maximumDiscountAmount: 50000,
        scopeType: CouponScope.STORE_WIDE,
      });

      expect(mockPrisma.coupon.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ scopeType: CouponScope.PRODUCTS, status: CouponStatus.ACTIVE }),
      }));
      expect(mockPrisma.couponProduct.deleteMany).not.toHaveBeenCalled();
    });
  });

  describe('Section 19 & 20: validateCoupon', () => {
    const storeId = 'store-uuid-1';
    const prod1Id = 'prod-uuid-1';

    it('should throw COUPON_NOT_FOUND when coupon does not exist or is deleted', async () => {
      mockPrisma.coupon.findUnique.mockResolvedValue(null);

      await expect(
        service.validateCoupon({
          code: 'NONEXISTENT',
          items: [{ productId: prod1Id, quantity: 1 }],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should calculate percentage discount correctly with cap', async () => {
      mockPrisma.coupon.findUnique.mockResolvedValue({ ...{benefitType:'GOODS',fundingSource:CouponFundingSource.SHOP_FUNDED,collaborator:{role:UserRole.COLLABORATOR}},
        id: 'coupon-uuid-1',
        codeNormalized: 'THANGVIP10',
        displayCode: 'THANGVIP10',
        storeId,
        collaboratorId: 'collab-uuid-1',
        status: CouponStatus.ACTIVE,
        discountType: DiscountType.PERCENTAGE,
        discountValue: new Prisma.Decimal(20), // 20%
        maximumDiscountAmount: new Prisma.Decimal(50000), // Cap at 50k
        minimumOrderAmount: new Prisma.Decimal(100000),
        usageLimitTotal: 100,
        usageCount: 10,
        budgetTotal: new Prisma.Decimal(5000000),
        budgetUsed: new Prisma.Decimal(500000),
        scopeType: CouponScope.STORE_WIDE,
        startsAt: null,
        expiresAt: null,
        collaborator: { id: 'collab-uuid-1', role: UserRole.COLLABORATOR, fullName: 'KOL Test' },
        store: { id: storeId, name: 'Sora Skin Official', isDeleted: false },
        couponProducts: [],
        couponCategories: [],
      });

      mockPrisma.product.findMany.mockResolvedValue([
        {
          id: prod1Id,
          storeId,
          price: new Prisma.Decimal(400000), // 400k * 20% = 80k -> Capped at 50k
          isActive: true,
          isDeleted: false,
        },
      ]);

      const result = await service.validateCoupon({
        code: 'THANGVIP10',
        items: [{ productId: prod1Id, quantity: 1 }],
      });

      expect(result.valid).toBe(true);
      expect(result.discountAmount).toBe(50000);
      expect(result.eligibleSubtotal).toBe(400000);
    });

    it('only discounts the selected product when the cart also contains a different product from the same Shop', async () => {
      const otherId = 'prod-uuid-2';
      mockPrisma.coupon.findUnique.mockResolvedValue({
        id: 'product-coupon',
        storeId,
        status: CouponStatus.ACTIVE,
        scopeType: CouponScope.PRODUCTS,
        discountType: DiscountType.PERCENTAGE,
        discountValue: new Prisma.Decimal(10),
        stackableWithProductDiscount: true,
        minimumOrderAmount: null,
        maximumDiscountAmount: new Prisma.Decimal(50000),
        budgetTotal: null,
        benefitType: 'GOODS',
        fundingSource: CouponFundingSource.SHOP_FUNDED,
        collaborator: { role: UserRole.COLLABORATOR },
        store: { id: storeId, name: 'Sora', isDeleted: false },
        couponProducts: [{ productId: prod1Id }],
        couponCategories: [],
      });
      mockPrisma.product.findMany.mockResolvedValue([
        { id: prod1Id, storeId, price: new Prisma.Decimal(200000), isActive: true },
        { id: otherId, storeId, price: new Prisma.Decimal(300000), isActive: true },
      ]);

      const result = await service.validateCoupon({
        code: 'PRODUCT10',
        items: [{ productId: prod1Id, quantity: 1 }, { productId: otherId, quantity: 1 }],
      });
      expect(result).toMatchObject({ valid: true, eligibleSubtotal: 200000, discountAmount: 20000 });
    });

    it('should calculate fixed amount discount correctly', async () => {
      mockPrisma.coupon.findUnique.mockResolvedValue({ ...{benefitType:'GOODS',fundingSource:CouponFundingSource.SHOP_FUNDED,collaborator:{role:UserRole.COLLABORATOR}},
        id: 'coupon-uuid-2',
        codeNormalized: 'FIXED50K',
        displayCode: 'FIXED50K',
        storeId,
        collaboratorId: 'collab-uuid-1',
        status: CouponStatus.ACTIVE,
        discountType: DiscountType.FIXED_AMOUNT,
        discountValue: new Prisma.Decimal(50000), // 50k
        maximumDiscountAmount: null,
        minimumOrderAmount: new Prisma.Decimal(100000),
        usageLimitTotal: null,
        usageCount: 0,
        budgetTotal: null,
        budgetUsed: new Prisma.Decimal(0),
        scopeType: CouponScope.STORE_WIDE,
        startsAt: null,
        expiresAt: null,
        collaborator: { id: 'collab-uuid-1', role: UserRole.COLLABORATOR, fullName: 'KOL Test' },
        store: { id: storeId, name: 'Sora Skin Official', isDeleted: false },
        couponProducts: [],
        couponCategories: [],
      });

      mockPrisma.product.findMany.mockResolvedValue([
        {
          id: prod1Id,
          storeId,
          price: new Prisma.Decimal(300000),
          isActive: true,
          isDeleted: false,
        },
      ]);

      const result = await service.validateCoupon({
        code: 'FIXED50K',
        items: [{ productId: prod1Id, quantity: 1 }],
      });

      expect(result.valid).toBe(true);
      expect(result.discountAmount).toBe(50000);
    });

    it('should reject if minimum order amount is not met', async () => {
      mockPrisma.coupon.findUnique.mockResolvedValue({ ...{benefitType:'GOODS',fundingSource:CouponFundingSource.SHOP_FUNDED,collaborator:{role:UserRole.COLLABORATOR}},
        id: 'coupon-uuid-3',
        codeNormalized: 'MINORDER',
        displayCode: 'MINORDER',
        storeId,
        collaboratorId: 'collab-uuid-1',
        status: CouponStatus.ACTIVE,
        discountType: DiscountType.PERCENTAGE,
        discountValue: new Prisma.Decimal(10),
        minimumOrderAmount: new Prisma.Decimal(500000),
        usageLimitTotal: null,
        usageCount: 0,
        budgetTotal: null,
        budgetUsed: new Prisma.Decimal(0),
        scopeType: CouponScope.STORE_WIDE,
        startsAt: null,
        expiresAt: null,
        store: { id: storeId, name: 'Sora Skin Official', isDeleted: false },
        couponProducts: [],
        couponCategories: [],
      });

      mockPrisma.product.findMany.mockResolvedValue([
        {
          id: prod1Id,
          storeId,
          price: new Prisma.Decimal(200000), // 200k < 500k
          isActive: true,
          isDeleted: false,
        },
      ]);

      await expect(
        service.validateCoupon({
          code: 'MINORDER',
          items: [{ productId: prod1Id, quantity: 1 }],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject expired coupon', async () => {
      mockPrisma.coupon.findUnique.mockResolvedValue({ ...{benefitType:'GOODS',fundingSource:CouponFundingSource.SHOP_FUNDED,collaborator:{role:UserRole.COLLABORATOR}},
        id: 'coupon-uuid-expired',
        codeNormalized: 'EXPIRED10',
        displayCode: 'EXPIRED10',
        storeId,
        collaboratorId: 'collab-uuid-1',
        status: CouponStatus.ACTIVE,
        discountType: DiscountType.PERCENTAGE,
        discountValue: new Prisma.Decimal(10),
        startsAt: new Date(Date.now() - 100000),
        expiresAt: new Date(Date.now() - 50000),
        store: { id: storeId, name: 'Sora Skin Official', isDeleted: false },
        couponProducts: [],
        couponCategories: [],
      });

      await expect(
        service.validateCoupon({
          code: 'EXPIRED10',
          items: [{ productId: prod1Id, quantity: 1 }],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should reject coupon when total usage limit is exhausted', async () => {
      mockPrisma.coupon.findUnique.mockResolvedValue({ ...{benefitType:'GOODS',fundingSource:CouponFundingSource.SHOP_FUNDED,collaborator:{role:UserRole.COLLABORATOR}},
        id: 'coupon-uuid-limit',
        codeNormalized: 'LIMITOUT',
        displayCode: 'LIMITOUT',
        storeId,
        collaboratorId: 'collab-uuid-1',
        status: CouponStatus.ACTIVE,
        discountType: DiscountType.PERCENTAGE,
        discountValue: new Prisma.Decimal(10),
        usageLimitTotal: 10,
        usageCount: 10,
        store: { id: storeId, name: 'Sora Skin Official', isDeleted: false },
        couponProducts: [],
        couponCategories: [],
      });

      await expect(
        service.validateCoupon({
          code: 'LIMITOUT',
          items: [{ productId: prod1Id, quantity: 1 }],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('allows a returning customer to reuse a creator attribution coupon', async () => {
      mockPrisma.coupon.findUnique.mockResolvedValue({ ...{benefitType:'GOODS',fundingSource:CouponFundingSource.SHOP_FUNDED,collaborator:{role:UserRole.COLLABORATOR}},
        id: 'coupon-uuid-cust',
        codeNormalized: 'CUSTLIMIT',
        displayCode: 'CUSTLIMIT',
        storeId,
        collaboratorId: 'collab-uuid-1',
        status: CouponStatus.ACTIVE,
        discountType: DiscountType.PERCENTAGE,
        discountValue: new Prisma.Decimal(10),
        usageLimitPerCustomer: 1,
        usageLimitTotal: 100,
        usageCount: 1,
        budgetTotal: null,
        budgetUsed: new Prisma.Decimal(0),
        minimumOrderAmount: null,
        maximumDiscountAmount: null,
        scopeType: CouponScope.STORE_WIDE,
        startsAt: null,
        expiresAt: null,
        collaborator: { id: 'collab-uuid-1', role: UserRole.COLLABORATOR, fullName: 'KOL Test' },
        store: { id: storeId, name: 'Sora Skin Official', isDeleted: false },
        couponProducts: [],
        couponCategories: [],
      });

      mockPrisma.product.findMany.mockResolvedValue([{
        id: prod1Id,
        storeId,
        price: new Prisma.Decimal(300000),
        isActive: true,
        isDeleted: false,
      }]);

      await expect(
        service.validateCoupon({
          code: 'CUSTLIMIT',
          customerPhone: '0987654321',
          items: [{ productId: prod1Id, quantity: 1 }],
        }, undefined, undefined, 'customer-uuid'),
      ).resolves.toMatchObject({ valid: true, discountAmount: 30000 });
      expect(mockPrisma.couponRedemption.count).not.toHaveBeenCalled();
    });

    it('should reject coupon when not stackable with product discount', async () => {
      mockPrisma.coupon.findUnique.mockResolvedValue({ ...{benefitType:'GOODS',fundingSource:CouponFundingSource.SHOP_FUNDED,collaborator:{role:UserRole.COLLABORATOR}},
        id: 'coupon-uuid-nostack',
        codeNormalized: 'NOSTACK',
        displayCode: 'NOSTACK',
        storeId,
        collaboratorId: 'collab-uuid-1',
        status: CouponStatus.ACTIVE,
        discountType: DiscountType.PERCENTAGE,
        discountValue: new Prisma.Decimal(10),
        stackableWithProductDiscount: false,
        store: { id: storeId, name: 'Sora Skin Official', isDeleted: false },
        couponProducts: [],
        couponCategories: [],
      });

      mockPrisma.product.findMany.mockResolvedValue([
        {
          id: prod1Id,
          storeId,
          price: new Prisma.Decimal(100000),
          originalPrice: new Prisma.Decimal(150000),
          isActive: true,
          isDeleted: false,
        },
      ]);

      await expect(
        service.validateCoupon({
          code: 'NOSTACK',
          items: [{ productId: prod1Id, quantity: 1 }],
        }),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('Section 33: softDeleteCoupon', () => {
    it('should set status to DELETED with deletedAt and deletedBy', async () => {
      const collaboratorId = 'collab-uuid-1';
      const couponId = 'coupon-uuid-1';

      mockPrisma.coupon.findFirst.mockResolvedValue({ ...{benefitType:'GOODS',fundingSource:CouponFundingSource.SHOP_FUNDED,collaborator:{role:UserRole.COLLABORATOR}},
        id: couponId,
        collaboratorId,
        codeNormalized: 'THANGVIP10',
        status: CouponStatus.PENDING_APPROVAL,
      });
      mockPrisma.coupon.update.mockResolvedValue({
        id: couponId,
        status: CouponStatus.DELETED,
      });

      const result = await service.softDeleteCoupon(collaboratorId, couponId, {
        reason: 'Kết thúc chiến dịch',
      });

      expect(result.coupon.status).toBe(CouponStatus.DELETED);
      expect(mockPrisma.coupon.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: couponId, status: CouponStatus.PENDING_APPROVAL }),
          data: expect.objectContaining({
            status: CouponStatus.DELETED,
            deletedBy: collaboratorId,
            deleteReason: 'Kết thúc chiến dịch',
          }),
        }),
      );
    });
  });
});
