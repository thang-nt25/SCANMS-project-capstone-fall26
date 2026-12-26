jest.mock('../../commissions/commission-settings', () => { const actual = jest.requireActual('../../commissions/commission-settings'); return { ...actual, readCommissionSettings: jest.fn(async () => ({ ...actual.DEFAULT_COMMISSION_SETTINGS, version: 'default', effectiveAt: null })) }; });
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
import { ChatGateway } from '../../chat/chat.gateway';

describe('CouponsService (FR-12 Unit Tests)', () => {
  let service: CouponsService;
  let prisma: PrismaService;
  const chatGateway = { broadcastNewMessage: jest.fn().mockResolvedValue(undefined) };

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
    conversation: { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
    chatMessage: { create: jest.fn() },
    user: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn().mockResolvedValue([{ id: 'ops-manager' }]),
    },
    store: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
    },
    storeCollaborator: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
    },
    exclusiveDealProposal: {
      findFirst: jest.fn(),
      findMany: jest.fn(),
    },
    coupon: {
      aggregate: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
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
      findMany: jest.fn().mockResolvedValue([]),
    },
    auditLog: {
      findMany:jest.fn(async()=>[]),
      findFirst:jest.fn(async()=>null),
      create: jest.fn(),
    },
    $transaction: jest.fn((cb) => cb({ ...mockPrisma })),
    $queryRaw: jest.fn(),
  };

  it('enforces industry voucher limits for percentages and fixed discounts',async()=>{
    mockPrisma.store.findUnique.mockResolvedValue({id:'store',categoryName:'Điện tử & Gia dụng'});
    mockPrisma.auditLog.findFirst.mockResolvedValue({id:'industry-v1',details:{after:{baseRate:4,shopApprovalMaxRate:7,adminCeilingRate:10,maxVoucherRate:5,maxMonthlyBonusRate:2,tierMultipliers:{bronze:1,silver:1.08,gold:1.16,diamond:1.25}}}} as any);
    await expect((service as any).validateKolCouponBounds(DiscountType.PERCENTAGE,6,200000,50000,'store')).rejects.toThrow('5%');
    await expect((service as any).validateKolCouponBounds(DiscountType.PERCENTAGE,5,200000,50000,'store')).resolves.toBeUndefined();
    await expect((service as any).validateKolCouponBounds(DiscountType.FIXED_AMOUNT,20000,200000,20000,'store')).rejects.toThrow('5%');
    await expect((service as any).validateKolCouponBounds(DiscountType.FIXED_AMOUNT,10000,200000,10000,'store')).resolves.toBeUndefined();
  });
  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CouponsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: CacheService, useValue: mockCache },
        { provide: ChatGateway, useValue: chatGateway },
      ],
    }).compile();

    service = module.get<CouponsService>(CouponsService);
    prisma = module.get<PrismaService>(PrismaService);
    jest.clearAllMocks();
    mockPrisma.product.findMany.mockResolvedValue([]);
  });

  it('includes global KOL metrics with a filtered admin page', async () => {
    const store = { id: 's1', name: 'Sora' };
    const db = mockPrisma.coupon;
    db.count.mockResolvedValueOnce(1).mockResolvedValueOnce(8).mockResolvedValueOnce(2);
    db.findMany.mockResolvedValueOnce([{ id: 'c1' }]).mockResolvedValueOnce([{ store }]);
    db.aggregate.mockResolvedValueOnce({ _count: 12, _sum: { usageCount: 36 } });
    const result = await service.getAdminCoupons({ page: 1, limit: 5, status: 'PENDING_BLOCK_APPROVAL' });
    expect(result.meta.total).toBe(1);
    expect(result.summary).toEqual({ total: 12, active: 8, pending: 2, uses: 36, stores: [store] });
    expect(db.aggregate.mock.calls[0][0].where).not.toHaveProperty('status');
  });

  it('paginates the latest code of each store after filtering the pending queue', async () => {
    mockPrisma.coupon.findMany
      .mockResolvedValueOnce([{ id: 'code-new', storeId: 'shop-1' }])
      .mockResolvedValueOnce([{ id: 'code-new', orders: [] }])
      .mockResolvedValueOnce([]);
    mockPrisma.coupon.count.mockResolvedValueOnce(1);

    const result = await service.getMyCoupons('kol-latest', {
      view: 'latest', queue: 'pending', page: 1, limit: 20,
    });
    expect(mockPrisma.coupon.findMany).toHaveBeenNthCalledWith(1, expect.objectContaining({
      distinct: ['storeId'],
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    }));
    expect(mockPrisma.coupon.count).toHaveBeenCalledWith({ where: expect.objectContaining({
      id: { in: ['code-new'] },
      AND: [{ status: { in: ['PENDING_APPROVAL', 'PENDING_ADMIN_APPROVAL', 'PENDING_BLOCK_APPROVAL'] } }],
    }) });
    expect(result.data.map(coupon => coupon.id)).toEqual(['code-new']);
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

  it('lists shops with an approved cooperation without requiring any deal', async () => {
    mockPrisma.storeCollaborator.findMany.mockResolvedValue([{ store: { id: 'partner-shop' } }]);
    await expect(service.getEligibleStores('kol')).resolves.toEqual([{ id: 'partner-shop' }]);
    expect(mockPrisma.storeCollaborator.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        collaboratorId: 'kol',
        status: 'APPROVED',
        store: { isDeleted: false },
      },
    }));
  });

  describe('Section 5 & 6: proposeCoupon', () => {
    const collaboratorId = 'collab-uuid-1';
    const storeId = 'store-uuid-1';
    const productIds = ['selected-product'];
    beforeEach(() => mockPrisma.product.findMany.mockResolvedValue([{ id: productIds[0], title: 'Sản phẩm thử' }]));

    it.each(['PENDING', 'REJECTED', 'TERMINATED', 'BLOCKED'])('rejects coupon proposals while cooperation is %s', async (status) => {
      mockPrisma.user.findUnique.mockResolvedValue({ id: collaboratorId, isActive: true, isDeleted: false });
      mockPrisma.store.findUnique.mockResolvedValue({ id: storeId, isDeleted: false });
      mockPrisma.storeCollaborator.findUnique.mockResolvedValue({ status });
      await expect(service.proposeCoupon(collaboratorId, { storeId, code: 'THANGVIP10' }))
        .rejects.toThrow(ForbiddenException);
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
      await expect(service.proposeCoupon(collaboratorId, { storeId, code: 'NHICHOICE', productIds }))
        .rejects.toThrow('Mã KOL mới áp dụng toàn cửa hàng');
      expect(mockPrisma.product.findMany).not.toHaveBeenCalled();
      expect(mockPrisma.coupon.create).not.toHaveBeenCalled();
    });

    it('requires a selection for product-scoped proposals and rejects conflicting scope', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({ id: collaboratorId, isActive: true, isDeleted: false });
      mockPrisma.store.findUnique.mockResolvedValue({ id: storeId, isDeleted: false });
      mockPrisma.storeCollaborator.findUnique.mockResolvedValue({ status: 'APPROVED' });
      await expect(service.proposeCoupon(collaboratorId, { storeId, code: 'NHICHOICE', scopeType: 'PRODUCTS' }))
        .rejects.toThrow('Mã KOL mới áp dụng toàn cửa hàng');
      await expect(service.proposeCoupon(collaboratorId, { storeId, code: 'NHICHOICE', scopeType: 'STORE_WIDE', productIds }))
        .rejects.toThrow('Mã KOL mới áp dụng toàn cửa hàng');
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
          scopeType: CouponScope.STORE_WIDE,
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('accepts a store-wide proposal without selecting products or requiring a deal', async () => {
      mockPrisma.conversation.findFirst.mockResolvedValue({ id: 'proposal-conversation' });
      const storedMessage = { id: 'proposal-message', conversationId: 'proposal-conversation', senderId: collaboratorId, messageText: '{}' };
      mockPrisma.chatMessage.create.mockResolvedValue(storedMessage);
      mockPrisma.user.findUnique.mockResolvedValue({
        id: collaboratorId,
        isActive: true,
        isDeleted: false,
      });
      mockPrisma.store.findUnique.mockResolvedValue({
        id: storeId,
        name: 'Sora Skin Official',
        ownerId: 'shop-owner',
        isDeleted: false,
        defaultCommissionRate: 0,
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
        scopeType: CouponScope.STORE_WIDE,
      });

      expect(result.coupon.status).toBe(CouponStatus.PENDING_APPROVAL);
      expect(chatGateway.broadcastNewMessage).toHaveBeenCalledWith('proposal-conversation', storedMessage, [collaboratorId, 'shop-owner']);
      expect(result.chatMessage).toBe(storedMessage);
      const [{ data }] = mockPrisma.coupon.create.mock.calls[0];
      expect(data.scopeType).toBe(CouponScope.STORE_WIDE);
      expect(data.couponProducts).toBeUndefined();
      expect(mockPrisma.exclusiveDealProposal.findFirst).not.toHaveBeenCalled();
      expect(mockPrisma.commissionRule.findFirst).not.toHaveBeenCalled();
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
      { status: CouponStatus.PAUSED, expired: false, blocked: true },
      { status: CouponStatus.ACTIVE, expired: true, blocked: false },
      { status: CouponStatus.ACTIVE, expired: false, blocked: true },
      { status: CouponStatus.PENDING_BLOCK_APPROVAL, expired: false, blocked: true },
      { status: CouponStatus.PENDING_ADMIN_APPROVAL, expired: false, blocked: true },
    ])('checks replacement eligibility for $status (expired=$expired)', async ({ status, expired, blocked }) => {
      mockPrisma.user.findUnique.mockResolvedValue({ id: collaboratorId, isActive: true, isDeleted: false });
      mockPrisma.store.findUnique.mockResolvedValue({ id: storeId, isDeleted: false });
      mockPrisma.storeCollaborator.findUnique.mockResolvedValue({ status: 'APPROVED' });
      mockPrisma.coupon.findUnique.mockResolvedValue(null);
      mockPrisma.coupon.create.mockResolvedValue({ id: 'replacement', status: CouponStatus.PENDING_APPROVAL });
      const expiresAt = new Date(Date.now() + (expired ? -60_000 : 60_000));
      mockPrisma.coupon.count.mockImplementation(async ({ where }) => {
        const matchesStatus = typeof where.status === 'string' ? where.status === status
          : where.status?.in.includes(status) ?? [CouponStatus.ACTIVE, CouponStatus.PENDING_BLOCK_APPROVAL].includes(status as never);
        const deadline = where.OR?.find((condition) => condition.expiresAt?.gt)?.expiresAt.gt;
        return Number(matchesStatus && (!deadline || expiresAt > deadline));
      });

      const result = service.proposeCoupon(collaboratorId, { storeId, code: 'NHIREPLACE5', scopeType: CouponScope.STORE_WIDE });
      if (blocked) {
        await expect(result).rejects.toThrow(BadRequestException);
        expect(mockPrisma.coupon.create).not.toHaveBeenCalled();
      } else {
        await expect(result).resolves.toMatchObject({ coupon: { status: CouponStatus.PENDING_APPROVAL } });
      }
      expect(mockPrisma.coupon.update).not.toHaveBeenCalled();
    });
  });

  describe('Cooperation-based coupon eligibility', () => {
    it('lists approved partner stores without looking up deals', async () => {
      const store = { id: 'store-1', name: 'Sora', defaultCommissionRate: 0 };
      mockPrisma.storeCollaborator.findMany.mockResolvedValue([{ store }]);

      await expect(service.getEligibleStores('kol-1')).resolves.toEqual([store]);
      expect(mockPrisma.storeCollaborator.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { collaboratorId: 'kol-1', status: 'APPROVED', store: { isDeleted: false } },
      }));
      expect(mockPrisma.exclusiveDealProposal.findMany).not.toHaveBeenCalled();
    });

    it.each([
      ['APPROVED', true],
      ['PENDING', false],
      ['REJECTED', false],
    ])('allows shop issuance only for approved cooperation (%s)', async (status, allowed) => {
      mockPrisma.store.findUnique.mockResolvedValue({ id: 'store-1', ownerId: 'shop-1' });
      mockPrisma.user.findUnique.mockResolvedValue({ id: 'kol-1', role: UserRole.COLLABORATOR, isActive: true, isDeleted: false });
      mockPrisma.storeCollaborator.findUnique.mockResolvedValue({ status });
      mockPrisma.coupon.findUnique.mockResolvedValue(null);
      mockPrisma.coupon.count.mockResolvedValue(0);
      mockPrisma.coupon.create.mockResolvedValue({ id: 'issued-code', status: CouponStatus.ACTIVE });

      const result = service.createStoreCoupon('store-1', 'shop-1', UserRole.SHOP_MANAGER, {
        collaboratorId: 'kol-1',
        code: 'THANGVIP10',
        discountType: DiscountType.PERCENTAGE,
        discountValue: 10,
        maximumDiscountAmount: 50000,
      });
      if (allowed) {
        await expect(result).resolves.toMatchObject({ coupon: { status: CouponStatus.ACTIVE } });
      } else {
        await expect(result).rejects.toThrow(ForbiddenException);
        expect(mockPrisma.coupon.create).not.toHaveBeenCalled();
      }
      expect(mockPrisma.exclusiveDealProposal.findFirst).not.toHaveBeenCalled();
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
        status: CouponStatus.PENDING_ADMIN_APPROVAL,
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

      expect(result.coupon.status).toBe(CouponStatus.PENDING_ADMIN_APPROVAL);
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

    it('prevents Shop approval from narrowing a store-wide KOL code to selected products', async () => {
      mockPrisma.store.findUnique.mockResolvedValue({ id: storeId, ownerId: userId });
      mockPrisma.coupon.findFirst.mockResolvedValue({
        id: couponId, storeId, status: CouponStatus.PENDING_APPROVAL, scopeType: CouponScope.STORE_WIDE,
        benefitType: 'GOODS', fundingSource: CouponFundingSource.SHOP_FUNDED,
        collaborator: { role: UserRole.COLLABORATOR },
      });
      await expect(service.approveCoupon(storeId, couponId, userId, UserRole.SHOP_MANAGER, {
        discountType: DiscountType.PERCENTAGE, discountValue: 10, maximumDiscountAmount: 50000,
        scopeType: CouponScope.PRODUCTS, productIds: ['product'],
      })).rejects.toThrow('phải giữ nguyên phạm vi toàn cửa hàng');
      expect(mockPrisma.coupon.update).not.toHaveBeenCalled();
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
      mockPrisma.coupon.update.mockResolvedValue({ id: couponId, storeId, status: CouponStatus.ACTIVE });

      await service.approveCoupon(storeId, couponId, userId, UserRole.SHOP_MANAGER, {
        discountType: DiscountType.PERCENTAGE,
        discountValue: 10,
        maximumDiscountAmount: 50000,
        scopeType: CouponScope.STORE_WIDE,
      });

      expect(mockPrisma.coupon.update).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ scopeType: CouponScope.PRODUCTS, status: CouponStatus.PENDING_ADMIN_APPROVAL }),
      }));
      expect(mockPrisma.couponProduct.deleteMany).not.toHaveBeenCalled();
      expect(mockPrisma.user.findMany).toHaveBeenCalledWith({
        where: { role: UserRole.SYSTEM_MANAGER, isActive: true, isDeleted: false },
        select: { id: true },
      });
      expect(mockPrisma.notification.create).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          userId: 'ops-manager',
          type: 'COUPON_PENDING_APPROVAL',
        }),
      }));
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
