import { readStoreCommissionPolicy } from '../commissions/store-commission-policy';
import { assertConfiguredRetainedFloors, MAX_KOL_VOUCHER_PERCENT } from '../pricing/retained-floor.policy';
import {
  isKolExclusiveCoupon,
  retiredVoucherFeature,
} from './kol-coupon.policy';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  Injectable,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  HttpException,
  HttpStatus,
  Logger,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import {
  CouponStatus,
  CouponBenefitType,
  DiscountType,
  CouponScope,
  CouponFundingSource,
  CouponRedemptionStatus,
  UserRole,
  OrderStatus,
  Prisma,
} from '@prisma/client';
import { CreateCouponDto } from './dto/create-coupon.dto';
import { CreateStoreCouponDto } from './dto/create-store-coupon.dto';
import { CreatePlatformCouponDto } from './dto/create-platform-coupon.dto';
import { PreviewStackedVoucherDto } from './dto/preview-stacked-voucher.dto';
import { RecordPlatformReimbursementDto } from './dto/record-platform-reimbursement.dto';
import { ApproveCouponDto } from './dto/approve-coupon.dto';
import { RejectCouponDto } from './dto/reject-coupon.dto';
import { BlockCouponDto } from './dto/block-coupon.dto';
import { UpdateCouponPolicyDto } from './dto/update-policy.dto';
import { SoftDeleteCouponDto } from './dto/soft-delete-coupon.dto';
import { ValidateCouponDto } from './dto/validate-coupon.dto';
import { QueryCouponsDto } from './dto/query-coupons.dto';
import {
  CacheService,
  NOOP_CACHE_SERVICE,
} from '../../core/cache/cache.service';
import { ProductCouponQueryDto } from './dto/product-coupon-query.dto';
import {
  voucherMatchesProduct,
  voucherProductWhere,
} from './voucher-discovery';
import { calculateMinSafePrice } from '../pricing/pricing-math';
import { ChatGateway } from '../chat/chat.gateway';

// Banned words list as per Section 10
const BANNED_CODE_WORDS = [
  'ADMIN',
  'SCANMS',
  'OFFICIAL',
  'SYSTEM',
  'SUPPORT',
  'ROOT',
  'MODERATOR',
  'STAFF',
  'HELPDESK',
  'VOUCHER',
  'PROMO',
  'DISCOUNT',
  'SUPERADMIN',
];

@Injectable()
export class CouponsService {
  private readonly logger = new Logger(CouponsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly cacheService: CacheService = NOOP_CACHE_SERVICE,
    @Optional() private readonly chatGateway?: ChatGateway,
  ) {}

  private couponSlotWhere(collaboratorId: string): Prisma.CouponWhereInput {
    return {
      collaboratorId, deletedAt: null,
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    };
  }

  private async checkCouponSlot(
    tx: Prisma.TransactionClient, collaboratorId: string, storeId: string,
    excludeCouponId?: string,
  ) {
    await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${`kol-coupon:${collaboratorId}`}, 0))`;
    const where = this.couponSlotWhere(collaboratorId);
    const active = [CouponStatus.ACTIVE, CouponStatus.PENDING_BLOCK_APPROVAL];
    const current = await tx.coupon.count({
      where: { ...where, storeId, id: excludeCouponId ? { not: excludeCouponId } : undefined,
        status: { in: [...active, CouponStatus.PAUSED, CouponStatus.PENDING_APPROVAL, CouponStatus.PENDING_ADMIN_APPROVAL] } },
    });
    if (current) throw new BadRequestException('KOL đã có mã tại cửa hàng này. Mã cũ phải hết hạn hoặc được duyệt ngừng trước khi cấp mã mới.');
    const used = await tx.coupon.count({
      where: { ...where, AND: [this.activeCouponSlotWhere()] },
    });
    if (used >= 3) throw new BadRequestException('KOL đã đạt tối đa 3 mã hoạt động trên tất cả cửa hàng.');
  }

  private activeCouponSlotWhere(): Prisma.CouponWhereInput {
    return { OR: [
      { status: CouponStatus.ACTIVE },
      { status: CouponStatus.PENDING_BLOCK_APPROVAL, OR: [
        { statusBeforeBlock: null }, { statusBeforeBlock: CouponStatus.ACTIVE },
      ] },
    ] };
  }

  private async updateCurrentCoupon(
    coupon: {
      id: string;
      status: CouponStatus;
      updatedAt?: Date;
      fundingSource?: CouponFundingSource;
    },
    data: Prisma.CouponUpdateArgs['data'],
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const changesPricing = data.status === CouponStatus.ACTIVE ||
      data.discountValue !== undefined || data.discountType !== undefined ||
      data.minimumOrderAmount !== undefined || data.maximumDiscountAmount !== undefined;
    const persist = async (db: Prisma.TransactionClient | PrismaService) => {
      try {
        const updated = await db.coupon.update({
          // PostgreSQL stores microseconds; JS Dates retain only milliseconds.
          where: {
            id: coupon.id,
            status: coupon.status,
            fundingSource: coupon.fundingSource,
            updatedAt: coupon.updatedAt
              ? {
                  gte: coupon.updatedAt,
                  lt: new Date(coupon.updatedAt.getTime() + 1),
                }
              : undefined,
          },
          data,
        });
        if (changesPricing && updated.fundingSource === CouponFundingSource.SHOP_FUNDED)
          await this.validateKolCouponBounds(updated.discountType, Number(updated.discountValue),Number(updated.minimumOrderAmount||0),Number(updated.maximumDiscountAmount||0),updated.storeId,db as Prisma.TransactionClient);
        if (changesPricing && (updated.status === CouponStatus.ACTIVE ||
            updated.status === CouponStatus.PAUSED ||
            (updated.status === CouponStatus.PENDING_ADMIN_APPROVAL && updated.approvedBy)))
          await assertConfiguredRetainedFloors(db as Prisma.TransactionClient, updated.storeId, { candidateCouponId: updated.id });
        await this.cacheService?.delPrefix?.('coupons:');
        return updated;
      } catch (error: any) {
        if (error?.code === 'P2025')
          throw new ConflictException(
            'Voucher vừa được thay đổi hoặc khóa ở nơi khác. Vui lòng tải lại.',
          );
        throw error;
      }
    };
    return client === this.prisma && changesPricing
      ? this.prisma.$transaction(tx => persist(tx)) : persist(client);
  }

  private assertShopFundedPolicy(
    coupon: {
      fundingSource?: CouponFundingSource;
      platformFundingRate?: unknown;
    },
    role: UserRole,
  ) {
    if (role === UserRole.SYSTEM_ADMIN || role === UserRole.SYSTEM_MANAGER)
      return;
    if (
      (coupon.fundingSource &&
        coupon.fundingSource !== CouponFundingSource.SHOP_FUNDED) ||
      Number(coupon.platformFundingRate || 0) > 0
    ) {
      throw new ForbiddenException(
        'Chỉ quản trị viên được sửa voucher do Sàn tài trợ hoặc đồng tài trợ.',
      );
    }
  }

  private blockCurrentCoupon(
    coupon: {
      id: string;
      status: CouponStatus;
      updatedAt?: Date;
      fundingSource?: CouponFundingSource;
    },
    reason: string,
  ) {
    if (coupon.status === CouponStatus.BLOCKED)
      throw new BadRequestException('Voucher đã bị khóa.');
    if (coupon.status === CouponStatus.PENDING_BLOCK_APPROVAL)
      throw new BadRequestException('Yêu cầu hủy đang chờ System Manager xét duyệt.');
    return this.updateCurrentCoupon(coupon, {
      status: CouponStatus.BLOCKED,
      statusBeforeBlock: coupon.status,
      blockedReason: reason,
    });
  }

  private async assertVoucherCampaign(
    storeId: string,
    campaignId?: string | null,
  ) {
    if (!campaignId)
      throw new BadRequestException('Cần chọn chiến dịch cho voucher.');
    const campaign = await this.prisma.campaign.findFirst({
      where: { id: campaignId, storeId },
      select: { isActive: true, startDate: true, endDate: true },
    });
    if (!campaign || !campaign.isActive || campaign.endDate <= new Date())
      throw new BadRequestException('Chiến dịch không còn hiệu lực.');
  }

  async previewStackedVoucher(dto: PreviewStackedVoucherDto) {
    return retiredVoucherFeature();
  }

  async getSavedCouponIds(userId: string) {
    return [];
  }

  async getSavedAvailableCoupons(userId: string) {
    return [];
  }

  async getSavedExpiredCoupons(userId: string) {
    return [];
  }

  async saveCoupon(userId: string, couponId: string) {
    return retiredVoucherFeature();
  }

  async removeSavedCoupon(userId: string, couponId: string) {
    return retiredVoucherFeature();
  }

  async getPublicAvailableCoupons(ids?: string[]) {
    const now = new Date();
    const coupons = await this.prisma.coupon.findMany({
      where: {
        ...(ids ? { id: { in: ids } } : {}),
        fundingSource: CouponFundingSource.SHOP_FUNDED,
        benefitType: 'GOODS',
        collaborator: { role: UserRole.COLLABORATOR },
        status: { in: [CouponStatus.ACTIVE, CouponStatus.PENDING_BLOCK_APPROVAL] },
        deletedAt: null,
        store: { isActive: true, isDeleted: false },
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
        ],
      },
      select: {
        id: true,
        displayCode: true,
        discountType: true,
        discountValue: true,
        minimumOrderAmount: true,
        maximumDiscountAmount: true,
        usageLimitTotal: true,
        usageCount: true,
        expiresAt: true,
        budgetTotal: true,
        budgetUsed: true,
        scopeType: true,
        fundingSource: true,
        benefitType: true,
        campaign: {
          select: { isActive: true, startDate: true, endDate: true },
        },
        store: { select: { id: true, name: true, slug: true } },
      },
      orderBy: [{ expiresAt: 'asc' }, { createdAt: 'desc' }],
      ...(!ids ? { take: 100 } : {}),
    });
    return coupons
      .filter(
        (coupon) =>
          (coupon.usageLimitTotal === null ||
            coupon.usageCount < coupon.usageLimitTotal) &&
          (coupon.budgetTotal === null ||
            Number(coupon.budgetUsed) < Number(coupon.budgetTotal)) &&
          (coupon.scopeType !== CouponScope.CAMPAIGN ||
            (coupon.campaign?.isActive &&
              coupon.campaign.startDate <= now &&
              coupon.campaign.endDate > now)),
      )
      .map((coupon) => ({
        couponType: 'KOL_EXCLUSIVE',
        id: coupon.id,
        code: coupon.displayCode,
        discountType: coupon.discountType,
        discountValue: Number(coupon.discountValue),
        minimumOrderAmount: Number(coupon.minimumOrderAmount || 0),
        maximumDiscountAmount:
          coupon.maximumDiscountAmount === null
            ? null
            : Number(coupon.maximumDiscountAmount),
        remainingUses:
          coupon.usageLimitTotal === null
            ? null
            : coupon.usageLimitTotal - coupon.usageCount,
        expiresAt: coupon.expiresAt,
        scopeType: coupon.scopeType,
        fundingSource: coupon.fundingSource,
        benefitType: coupon.benefitType,
        store: coupon.store,
      }));
  }

  async getEligibleProductCoupons(
    storeId: string,
    query: ProductCouponQueryDto,
    userId?: string,
    ip?: string,
  ) {
    await this.checkRateLimit(`suggest_${userId || ip || 'anon'}`, 60, 60000);
    const product = await this.prisma.product.findFirst({
      where: {
        id: query.productId,
        storeId,
        isDeleted: false,
        isActive: true,
        moderationStatus: 'APPROVED',
        store: {
          isActive: true,
          isDeleted: false,
          isVerified: true,
          onboardingStatus: 'VERIFIED',
          owner: { isActive: true, isDeleted: false },
        },
      },
      include: { variants: true },
    });
    if (!product) return [];
    const variant = query.variantId
      ? product.variants.find(
          (row) => row.id === query.variantId && row.isActive,
        )
      : null;
    if (
      (product.variants.length && !variant) ||
      (query.variantId && !variant) ||
      query.quantity > (variant?.stockQuantity ?? product.stockQuantity)
    )
      return [];
    const now = new Date();
    const coupons = await this.prisma.coupon.findMany({
      where: {
        storeId,
        status: CouponStatus.ACTIVE,
        deletedAt: null,
        benefitType: 'GOODS',
        fundingSource: CouponFundingSource.SHOP_FUNDED,
        collaborator: { role: UserRole.COLLABORATOR },
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
        ],
        OR: [
          { scopeType: CouponScope.STORE_WIDE },
          {
            scopeType: CouponScope.PRODUCTS,
            couponProducts: { some: { productId: product.id } },
          },
          {
            scopeType: CouponScope.CATEGORIES,
            couponCategories: {
              some: {
                categoryName: {
                  equals: product.categoryName || '',
                  mode: 'insensitive',
                },
              },
            },
          },
          { scopeType: CouponScope.CAMPAIGN },
        ],
      },
      include: {
        collaborator: { select: { role: true } },
        store: { select: { id: true, name: true, isDeleted: true } },
        couponProducts: true,
        couponCategories: true,
        campaign: {
          include: { campaignProducts: { select: { productId: true } } },
        },
      },
      orderBy: [{ expiresAt: 'asc' }, { createdAt: 'desc' }],
      take: 100,
    });
    const results = await Promise.all(
      coupons.map(async (coupon) => {
        try {
          const evaluated = await this.evaluateCoupon(
            {
              code: coupon.displayCode,
              storeId,
              items: [
                {
                  productId: product.id,
                  variantId: variant?.id,
                  quantity: query.quantity,
                },
              ],
            },
            undefined,
            userId,
            { coupon, products: [product], variants: variant ? [variant] : [] },
          );
          if (evaluated.discountAmount <= 0) return null;
          return {
            couponType: 'KOL_EXCLUSIVE',
            id: coupon.id,
            displayCode: coupon.displayCode,
            code: coupon.displayCode,
            discountAmount: evaluated.discountAmount,
            discountType: coupon.discountType,
            discountValue: Number(coupon.discountValue),
            minimumOrderAmount: Number(coupon.minimumOrderAmount || 0),
            maximumDiscountAmount:
              coupon.maximumDiscountAmount === null
                ? null
                : Number(coupon.maximumDiscountAmount),
            expiresAt: coupon.expiresAt,
            fundingSource: coupon.fundingSource,
            benefitType: coupon.benefitType,
          };
        } catch (error) {
          if (error instanceof BadRequestException) return null;
          throw error;
        }
      }),
    );
    return results
      .filter((result): result is NonNullable<typeof result> => result !== null)
      .sort((left, right) => right.discountAmount - left.discountAmount);
  }

  async getVoucherProducts(couponId: string, page = 1) {
    if (!Number.isInteger(page) || page < 1 || page > 10000)
      throw new BadRequestException('Trang sản phẩm không hợp lệ.');
    const available = await this.getPublicAvailableCoupons([couponId]);
    if (!available.length)
      throw new NotFoundException(
        'Voucher đã hết hạn hoặc không còn khả dụng.',
      );
    const coupon = await this.prisma.coupon.findUnique({
      where: { id: couponId },
      include: {
        couponCategories: true,
        campaign: { include: { campaignProducts: true } },
      },
    });
    if (!coupon) throw new NotFoundException('Không tìm thấy voucher.');
    const products = await this.prisma.product.findMany({
      where: voucherProductWhere(coupon),
      select: {
        id: true,
        title: true,
        imageUrl: true,
        price: true,
        stockQuantity: true,
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      skip: (page - 1) * 24,
      take: 25,
    });
    return {
      voucher: available[0],
      products: products.slice(0, 24),
      page,
      hasMore: products.length > 24,
    };
  }

  async getShareableStoreCoupons(storeId: string, userId: string, role: UserRole) {
    await this.verifyStoreAccess(storeId, userId, role);
    const coupons = await this.getPublicStoreCoupons(storeId);
    if (!coupons.length) return [];
    const owners = await this.prisma.coupon.findMany({
      where: {
        storeId, id: { in: coupons.map((coupon: { id: string }) => coupon.id) },
        collaborator: { role: UserRole.COLLABORATOR, isActive: true, isDeleted: false },
      },
      select: { id: true, collaborator: { select: {
        fullName: true, avatarUrl: true, collaboratorProfile: { select: { avatarUrl: true } },
      } } },
    });
    const byId = new Map(owners.map(row => [row.id, row.collaborator]));
    return coupons.flatMap((coupon: { id: string }) => {
      const kol = byId.get(coupon.id);
      return kol ? [{ ...coupon, kolName: kol.fullName, kolAvatar: kol.collaboratorProfile?.avatarUrl || kol.avatarUrl }] : [];
    });
  }

  async getPublicStoreCoupons(storeId: string, productId?: string) {
    const cacheKey = `coupons:kol-only:v1:${storeId}:${productId || 'all'}`;
    const cached = this.cacheService?.get
      ? await this.cacheService.get<any>(cacheKey)
      : null;
    if (cached) return cached;

    const now = new Date();
    let selectedProduct: { id: string; categoryName: string | null } | null =
      null;
    if (productId) {
      selectedProduct = await this.prisma.product.findFirst({
        where: {
          id: productId,
          storeId,
          isActive: true,
          isDeleted: false,
          moderationStatus: 'APPROVED',
        },
        select: { id: true, categoryName: true },
      });
      if (!selectedProduct)
        throw new NotFoundException(
          'Sản phẩm không thuộc gian hàng hoặc không còn bán.',
        );
    }
    const coupons = await this.prisma.coupon.findMany({
      where: {
        status: CouponStatus.ACTIVE,
        deletedAt: null,
        storeId,
        fundingSource: CouponFundingSource.SHOP_FUNDED,
        benefitType: 'GOODS',
        collaborator: { role: UserRole.COLLABORATOR },
        store: {
          isDeleted: false,
          isActive: true,
          owner: { isActive: true, isDeleted: false },
        },
        AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
        ],
      },
      select: {
        id: true,
        displayCode: true,
        codeNormalized: true,
        discountType: true,
        discountValue: true,
        minimumOrderAmount: true,
        maximumDiscountAmount: true,
        usageLimitTotal: true,
        usageCount: true,
        budgetTotal: true,
        budgetUsed: true,
        storeId: true,
        campaignId: true,
        expiresAt: true,
        scopeType: true,
        fundingSource: true,
        benefitType: true,
        campaign: {
          select: {
            isActive: true,
            startDate: true,
            endDate: true,
            campaignProducts: { select: { productId: true } },
          },
        },
        couponProducts: {
          where: { product: { isDeleted: false, isActive: true } },
          select: { product: { select: { id: true, title: true } } },
        },
        couponCategories: { select: { categoryName: true } },
        store: { select: { name: true } },
      },
      orderBy: [{ expiresAt: 'asc' }, { createdAt: 'desc' }],
    });

    const result = coupons
      .filter(
        (coupon) =>
          (!selectedProduct ||
            voucherMatchesProduct(coupon, selectedProduct)) &&
          (coupon.budgetTotal === null ||
            Number(coupon.budgetUsed) < Number(coupon.budgetTotal)) &&
          (coupon.usageLimitTotal === null ||
            coupon.usageCount < coupon.usageLimitTotal) &&
          (coupon.scopeType !== CouponScope.CAMPAIGN ||
            (coupon.campaign?.isActive &&
              coupon.campaign.startDate <= now &&
              coupon.campaign.endDate > now)),
      )
      .map((coupon) => ({
        couponType: 'KOL_EXCLUSIVE',
        id: coupon.id,
        code: coupon.displayCode,
        displayCode: coupon.displayCode,
        codeNormalized: coupon.codeNormalized,
        discountType: coupon.discountType,
        discountValue: Number(coupon.discountValue),
        minimumOrderAmount: coupon.minimumOrderAmount
          ? Number(coupon.minimumOrderAmount)
          : null,
        maximumDiscountAmount: coupon.maximumDiscountAmount
          ? Number(coupon.maximumDiscountAmount)
          : null,
        remainingUses:
          coupon.usageLimitTotal === null
            ? null
            : Math.max(0, coupon.usageLimitTotal - coupon.usageCount),
        expiresAt: coupon.expiresAt,
        scopeType: coupon.scopeType,
        fundingSource: coupon.fundingSource,
        benefitType: coupon.benefitType,
        products: coupon.couponProducts.map((item) => item.product),
        categories: coupon.couponCategories.map((item) => item.categoryName),
        storeName: coupon.store.name,
      }));

    await this.cacheService?.set?.(cacheKey, result, 45);
    return result;
  }

  // =========================================================================
  // 1. UTILITY & NORMALIZATION METHODS
  // =========================================================================

  /**
   * Normalizes code: trim, uppercase, check alphanumeric and length (4-20),
   * ensure not all digits, check against banned keywords.
   */
  normalizeAndValidateCode(rawCode: string): string {
    if (!rawCode || typeof rawCode !== 'string') {
      throw new BadRequestException('Mã coupon không hợp lệ');
    }

    const trimmed = rawCode.trim().toUpperCase();

    if (trimmed.length < 4 || trimmed.length > 20) {
      throw new BadRequestException(
        'Độ dài mã coupon phải từ 4 đến 20 ký tự (Section 8)',
      );
    }

    if (!/^[A-Z0-9]+$/.test(trimmed)) {
      throw new BadRequestException(
        'Mã coupon chỉ được chứa chữ cái Latin (A-Z) và số (0-9), không có dấu cách hay ký tự đặc biệt',
      );
    }

    if (/^[0-9]+$/.test(trimmed)) {
      throw new BadRequestException(
        'Mã coupon không được chỉ toàn chữ số, bắt buộc có ít nhất một chữ cái',
      );
    }

    for (const banned of BANNED_CODE_WORDS) {
      if (trimmed === banned || trimmed.includes(banned)) {
        throw new BadRequestException(
          `Mã coupon không được chứa từ khóa cấm hoặc gây nhầm lẫn: ${banned}`,
        );
      }
    }

    return trimmed;
  }

  /**
   * Redis-backed rate limiting check (Section 34)
   */
  private async checkRateLimit(
    key: string,
    maxRequests: number,
    windowMs: number,
    isValidation = false,
  ) {
    const windowSeconds = Math.max(1, Math.ceil(windowMs / 1000));
    const lockoutKey = `coupon_lockout:${key}`;
    const isLocked = await this.cacheService.get<boolean>(lockoutKey);
    if (isLocked) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message:
            'Thao tác quá nhiều lần. Vui lòng thử lại sau 15 phút (Lockout).',
          retryAfter: 900,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const { allowed, resetTime } = await this.cacheService.checkRateLimit(
      `coupon_${key}`,
      maxRequests,
      windowSeconds,
    );

    if (!allowed) {
      const retryAfter = Math.max(
        1,
        Math.ceil((resetTime - Date.now()) / 1000),
      );
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          message: 'Vượt quá giới hạn tần suất yêu cầu. Vui lòng chờ giây lát.',
          retryAfter,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  private async recordValidationFailure(key?: string) {
    if (!key) return;
    const failKey = `coupon_fail:${key}`;
    const current = (await this.cacheService.get<number>(failKey)) || 0;
    const next = current + 1;
    if (next >= 10) {
      await this.cacheService.set(`coupon_lockout:${key}`, true, 15 * 60);
      await this.cacheService.del(failKey);
    } else {
      await this.cacheService.set(failKey, next, 15 * 60);
    }
  }

  private async resetValidationFailure(key?: string) {
    if (!key) return;
    await this.cacheService.del(`coupon_fail:${key}`);
  }

  /**
   * Helper tạo bản ghi thông báo In-app
   */
  async createNotification(
    userId: string,
    title: string,
    message: string,
    type: string,
    data?: any,
  ) {
    try {
      return await this.prisma.notification.create({
        data: {
          userId,
          title,
          message,
          type,
          data: data || {},
        },
      });
    } catch (e) {
      this.logger.warn(`Lỗi tạo thông báo: ${e}`);
    }
  }

  // =========================================================================
  // 2. KOL / CTV METHODS (Sections 4.1, 5, 6, 7, 33, 34, 38)
  // =========================================================================

  /**
   * Lấy danh sách gian hàng đang hợp tác với KOL.
   */
  async getEligibleStores(collaboratorId: string) {
    const storeCollabs = await this.prisma.storeCollaborator.findMany({
      where: {
        collaboratorId,
        status: 'APPROVED',
        store: {
          isDeleted: false,
        },
      },
      include: {
        store: {
          select: {
            id: true,
            name: true,
            slug: true,
            logoUrl: true,
            description: true,
            defaultCommissionRate: true,
            owner: {
              select: { avatarUrl: true },
            },
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    return storeCollabs
      .map((sc) => sc.store)
      .filter((s): s is NonNullable<typeof s> => Boolean(s));
  }

  /**
   * KOL proposes a new coupon code for an approved shop.
   */
  async proposeCoupon(
    collaboratorId: string,
    dto: CreateCouponDto,
    ipAddress?: string,
  ) {
    // 1. Rate limiting checks: 5 req/min, 20 req/day
    await this.checkRateLimit(`kol_create_min_${collaboratorId}`, 5, 60 * 1000);
    await this.checkRateLimit(
      `kol_create_day_${collaboratorId}`,
      20,
      24 * 60 * 60 * 1000,
    );

    // 2. Normalize and check syntax & banned words
    const codeNormalized = this.normalizeAndValidateCode(dto.code);

    // 3. Verify Collaborator exists & is active
    const collaborator = await this.prisma.user.findUnique({
      where: { id: collaboratorId },
    });
    if (!collaborator || !collaborator.isActive || collaborator.isDeleted) {
      throw new ForbiddenException(
        'Tài khoản đối tác không tồn tại hoặc đã bị khóa',
      );
    }

    // 4. Verify Shop exists and is active
    const store = await this.prisma.store.findUnique({
      where: { id: dto.storeId },
    });
    if (!store || store.isDeleted) {
      throw new NotFoundException(
        'Gian hàng không tồn tại hoặc đã ngừng hoạt động',
      );
    }

    // 5. Verify KOL-Shop approved partnership (Section 5)
    const storeCollab = await this.prisma.storeCollaborator.findUnique({
      where: {
        storeId_collaboratorId: {
          storeId: dto.storeId,
          collaboratorId,
        },
      },
    });
    if (!storeCollab || storeCollab.status !== 'APPROVED') {
      throw new ForbiddenException(
        'Cần chấp nhận hợp tác với cửa hàng trước khi đề xuất mã ưu đãi.',
      );
    }
    if (dto.campaignId || (dto.scopeType && dto.scopeType !== CouponScope.STORE_WIDE) ||
      dto.productIds?.length) {
      throw new BadRequestException('Mã KOL mới áp dụng toàn cửa hàng, không chọn sản phẩm hoặc ngành hàng.');
    }
    const scopeType = CouponScope.STORE_WIDE;
    const productIds: string[] = [];

    // 6. Check quotas (Section 34)
    const unexpiredCoupon: Prisma.CouponWhereInput = {
      deletedAt: null,
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    };
    const [
      pendingStoreCount,
      pendingGlobalCount,
      activeStoreCount,
      activeGlobalCount,
    ] = await Promise.all([
      this.prisma.coupon.count({
        where: {
          ...unexpiredCoupon,
          collaboratorId,
          storeId: dto.storeId,
          status: { in: [CouponStatus.PENDING_APPROVAL, CouponStatus.PENDING_ADMIN_APPROVAL] },
        },
      }),
      this.prisma.coupon.count({
        where: {
          collaboratorId,
          status: { in: [CouponStatus.PENDING_APPROVAL, CouponStatus.PENDING_ADMIN_APPROVAL] },
        },
      }),
      this.prisma.coupon.count({
        where: {
          ...unexpiredCoupon,
          collaboratorId,
          storeId: dto.storeId,
          status: { in: [CouponStatus.ACTIVE, CouponStatus.PENDING_BLOCK_APPROVAL, CouponStatus.PAUSED] },
        },
      }),
      this.prisma.coupon.count({
        where: {
          ...unexpiredCoupon,
          collaboratorId,
          AND: [this.activeCouponSlotWhere()],
        },
      }),
    ]);

    if (pendingStoreCount >= 1) {
      throw new BadRequestException(
        'Bạn đã có đề xuất mã đang chờ duyệt tại Cửa hàng này. Mỗi KOL chỉ được phép có 1 mã tồn tại trên mỗi cửa hàng.',
      );
    }
    if (pendingGlobalCount >= 20) {
      throw new BadRequestException(
        'Bạn đang có tối đa 20 mã chờ duyệt trên toàn hệ thống.',
      );
    }
    if (activeStoreCount >= 1) {
      throw new BadRequestException(
        'Bạn đã có mã tại cửa hàng này. Mã cũ phải hết hạn hoặc được duyệt ngừng trước khi xin mã mới.',
      );
    }
    if (activeGlobalCount >= 3) {
      throw new BadRequestException(
        'Bạn đã đạt tối đa 3 mã hoạt động trên tất cả cửa hàng.',
      );
    }

    // 7. Check uniqueness (Section 9 & 33: includes soft-deleted codes)
    const existing = await this.prisma.coupon.findUnique({
      where: { codeNormalized },
    });
    if (existing) {
      throw new ConflictException(
        `Mã "${codeNormalized}" đã tồn tại trong hệ thống. Vui lòng chọn mã khác.`,
      );
    }

    // 8. Create Coupon with PENDING_APPROVAL status (Section 6 & 7)
    const coupon = await this.prisma.$transaction(async tx => {
      await this.checkCouponSlot(tx, collaboratorId, dto.storeId);
      return tx.coupon.create({
      data: {
        codeNormalized,
        displayCode: codeNormalized,
        collaboratorId,
        storeId: dto.storeId,
        campaignId: null,
        status: CouponStatus.PENDING_APPROVAL,
        discountType: dto.discountType || 'PERCENTAGE',
        discountValue:
          dto.discountValue !== undefined ? Number(dto.discountValue) : 0,
        minimumOrderAmount: dto.minimumOrderAmount
          ? Number(dto.minimumOrderAmount)
          : null,
        maximumDiscountAmount: dto.maximumDiscountAmount
          ? Number(dto.maximumDiscountAmount)
          : null,
        startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        scopeType,
        ...(productIds.length ? { couponProducts: { create: productIds.map(productId => ({ productId })) } } : {}),
        stackableWithShopVoucher: false,
        stackableWithPlatformVoucher: false,
      },
      include: {
        store: {
          select: {
            id: true,
            name: true,
            slug: true,
            logoUrl: true,
          },
        },
      },
    });

    });
    // 9. Write audit log (Section 36)
    await this.prisma.auditLog.create({
      data: {
        userId: collaboratorId,
        action: 'COUPON_PROPOSED',
        details: {
          couponId: coupon.id,
          code: coupon.codeNormalized,
          storeId: dto.storeId,
          storeName: store.name,
        },
        ipAddress: ipAddress || null,
      },
    });

    // 10. Tự động gửi thẻ COUPON_PROPOSAL vào hộp thoại Chat 1-1 giữa KOL & Shop
    let conversationId: string | undefined;
    let chatMessage: any = undefined;
    try {
      let conversation = await this.prisma.conversation.findFirst({
        where: {
          storeId: dto.storeId,
          collaboratorId,
        },
        select: { id: true },
      });

      if (!conversation) {
        conversation = await this.prisma.conversation.create({
          data: {
            storeId: dto.storeId,
            collaboratorId,
          },
          select: { id: true },
        });
      }

      conversationId = conversation.id;

      const cardPayload = {
        type: 'COUPON_PROPOSAL',
        couponId: coupon.id,
        code: coupon.displayCode,
        scopeType,
        productNames: [],
        storeId: dto.storeId,
        storeName: store.name,
        note: (dto as any).note || undefined,
        status: 'PENDING_APPROVAL',
      };

      chatMessage = await this.prisma.chatMessage.create({
        data: {
          conversationId: conversation.id,
          senderId: collaboratorId,
          messageText: JSON.stringify(cardPayload),
        },
        include: {
          sender: {
            select: { id: true, fullName: true, avatarUrl: true, role: true },
          },
        },
      });

      await this.prisma.conversation.update({
        where: { id: conversation.id },
        data: { lastMessageAt: new Date() },
      });
      await this.chatGateway?.broadcastNewMessage(conversation.id, chatMessage, [collaboratorId, store.ownerId]);
    } catch {
      // Không chặn luồng tạo mã nếu chat notification phụ trợ gặp sự cố tạm thời
    }

    // 11. Gửi thông báo cho Chủ shop (Store Owner)
    await this.createNotification(
      store.ownerId,
      'Đề xuất mã giảm giá mới từ KOL',
      `KOL ${collaborator.fullName} vừa đề xuất mã "${codeNormalized}" cho gian hàng ${store.name}. Vui lòng nhập điều kiện và gửi System Manager duyệt.`,
      'COUPON_PROPOSED',
      { couponId: coupon.id, code: coupon.codeNormalized, collaboratorId, conversationId },
    );

    await this.cacheService?.delPrefix?.('coupons:');
    return {
      message: 'Đã gửi Shop thiết lập điều kiện, sau đó chuyển System Manager duyệt.',
      coupon,
      conversationId,
      chatMessage,
    };
  }

  /**
   * KOL gets their coupons list with aggregated performance metrics.
   */
  async getMyCoupons(collaboratorId: string, query: QueryCouponsDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 20));
    const skip = (page - 1) * limit;
    const cacheKey = `coupons:kol:${collaboratorId}:${page}:${limit}:${query.status || 'ALL'}:${query.storeId || 'ALL'}:${query.search?.trim() || ''}:${query.view || 'all'}:${query.queue || 'all'}`;
    const cached = await this.cacheService?.get<any>(cacheKey);
    if (cached) return cached;

    const where: Prisma.CouponWhereInput = {
      collaboratorId,
      benefitType: 'GOODS',
      fundingSource: CouponFundingSource.SHOP_FUNDED,
      collaborator: { role: UserRole.COLLABORATOR },
      status: query.status ? query.status : { not: CouponStatus.DELETED },
    };

    if (query.storeId) {
      where.storeId = query.storeId;
    }

    if (query.view === 'latest') {
      const latest = await this.prisma.coupon.findMany({
        where: { ...where, status: { not: CouponStatus.DELETED } },
        distinct: ['storeId'],
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: { id: true, storeId: true },
      });
      where.id = { in: latest.map((coupon) => coupon.id) };
    }

    if (query.queue) {
      const pending = [CouponStatus.PENDING_APPROVAL, CouponStatus.PENDING_ADMIN_APPROVAL, CouponStatus.PENDING_BLOCK_APPROVAL];
      where.AND = [{ status: query.queue === 'pending' ? { in: pending } : { notIn: pending } }];
    }

    if (query.search?.trim()) {
      where.codeNormalized = {
        contains: query.search.trim().toUpperCase(),
      };
    }

    const [total, coupons] = await Promise.all([
      this.prisma.coupon.count({ where }),
      this.prisma.coupon.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          store: {
            select: {
              id: true,
              name: true,
              slug: true,
              logoUrl: true,
            },
          },
          couponProducts: {
            include: {
              product: {
                select: {
                  id: true,
                  title: true,
                  price: true,
                  imageUrl: true,
                },
              },
            },
          },
          couponCategories: true,
          orders: {
            where: {
              status: { not: OrderStatus.CANCELLED },
            },
            select: {
              id: true,
              finalAmount: true,
              commissions: {
                select: {
                  commissionAmount: true,
                },
              },
            },
          },
          _count: {
            select: {
              redemptions: true,
              orders: true,
            },
          },
        },
      }),
    ]);

    // Tổng hợp số liệu tài chính từng mã (Doanh số tạo ra & Hoa hồng kiếm được)
    const enrichedCoupons = coupons.map((c) => {
      let totalSales = 0;
      let totalCommission = 0;
      for (const ord of (c as any).orders || []) {
        totalSales += Number(ord.finalAmount || 0);
        for (const comm of ord.commissions || []) {
          totalCommission += Number(comm.commissionAmount || 0);
        }
      }
      return {
        ...c,
        totalSales,
        totalCommission,
      };
    });

    // Tính tổng quan tài chính toàn bộ mã của KOL
    const allCollabCoupons = await this.prisma.coupon.findMany({
      where: { collaboratorId, status: { not: CouponStatus.DELETED } },
      include: {
        orders: {
          where: { status: { not: OrderStatus.CANCELLED } },
          select: {
            finalAmount: true,
            commissions: { select: { commissionAmount: true } },
          },
        },
      },
    });

    let overallTotalSales = 0;
    let overallTotalCommission = 0;
    let overallTotalOrders = 0;
    let activeCouponsCount = 0;

    for (const c of allCollabCoupons) {
      if (c.status === CouponStatus.ACTIVE) activeCouponsCount++;
      for (const ord of c.orders) {
        overallTotalOrders++;
        overallTotalSales += Number(ord.finalAmount || 0);
        for (const comm of ord.commissions) {
          overallTotalCommission += Number(comm.commissionAmount || 0);
        }
      }
    }

    const payload = {
      data: enrichedCoupons,
      summary: {
        totalSales: overallTotalSales,
        totalCommission: overallTotalCommission,
        totalOrders: overallTotalOrders,
        activeCoupons: activeCouponsCount,
      },
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
    await this.cacheService?.set(cacheKey, payload, 45);
    return payload;
  }

  /**
   * KOL gets single coupon detail.
   */
  async getCouponChatStatus(id: string, userId: string, role: UserRole) {
    const coupon = await this.prisma.coupon.findUnique({
      where: { id },
      select: {
        id: true, collaboratorId: true, storeId: true, displayCode: true,
        status: true, discountType: true, discountValue: true,
        minimumOrderAmount: true, maximumDiscountAmount: true,
        expiresAt: true, scopeType: true,
        couponProducts: { select: { product: { select: { title: true } } } },
      },
    });
    if (!coupon) throw new NotFoundException('Không tìm thấy mã ưu đãi');
    if (role !== UserRole.COLLABORATOR || coupon.collaboratorId !== userId) {
      if (!coupon.storeId) throw new ForbiddenException('Không có quyền xem mã ưu đãi');
      await this.verifyStoreAccess(coupon.storeId, userId, role);
    }
    return {
      couponId: coupon.id, code: coupon.displayCode, status: coupon.status,
      discountType: coupon.discountType, discountValue: Number(coupon.discountValue),
      minimumOrderAmount: coupon.minimumOrderAmount == null ? undefined : Number(coupon.minimumOrderAmount),
      maximumDiscountAmount: coupon.maximumDiscountAmount == null ? undefined : Number(coupon.maximumDiscountAmount),
      expiresAt: coupon.expiresAt, scopeType: coupon.scopeType,
      productNames: coupon.couponProducts.map(row => row.product.title),
    };
  }

  async getCouponDetailForKol(collaboratorId: string, id: string) {
    const coupon = await this.prisma.coupon.findFirst({
      where: { id, collaboratorId },
      include: {
        store: {
          select: {
            id: true,
            name: true,
            slug: true,
            logoUrl: true,
          },
        },
        couponProducts: {
          include: {
            product: {
              select: {
                id: true,
                title: true,
                price: true,
                imageUrl: true,
              },
            },
          },
        },
        couponCategories: true,
      },
    });

    if (!coupon || coupon.status === CouponStatus.DELETED) {
      throw new NotFoundException('Không tìm thấy mã giảm giá');
    }

    const [usageHistory, usageHistoryTotal] = await Promise.all([
      this.prisma.couponRedemption.findMany({
        where: { couponId: coupon.id },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 10,
        select: { id: true, status: true, discountAmount: true, createdAt: true },
      }),
      this.prisma.couponRedemption.count({ where: { couponId: coupon.id } }),
    ]);
    return { ...coupon, usageHistory, usageHistoryTotal };
  }

  /**
   * The shop owner controls whether an approved KOL code can be used on new orders.
   */
  async setStoreCouponPaused(
    storeId: string,
    id: string,
    userId: string,
    role: UserRole,
    paused: boolean,
    ipAddress?: string,
  ) {
    if (role !== UserRole.SHOP_MANAGER) {
      throw new ForbiddenException('Chỉ chủ gian hàng được tạm ngưng hoặc kích hoạt lại mã.');
    }
    await this.verifyStoreAccess(storeId, userId, role);
    const coupon = await this.prisma.coupon.findFirst({
      where: { id, storeId },
      include: { collaborator: { select: { role: true } } },
    });

    if (!coupon || coupon.status === CouponStatus.DELETED) {
      throw new NotFoundException('Không tìm thấy mã giảm giá');
    }
    if (!isKolExclusiveCoupon(coupon)) return retiredVoucherFeature();
    this.assertShopFundedPolicy(coupon, role);

    if (
      coupon.status !== CouponStatus.ACTIVE &&
      coupon.status !== CouponStatus.PAUSED
    ) {
      throw new BadRequestException(
        `Không thể tạm ngưng/tiếp tục coupon ở trạng thái ${coupon.status}`,
      );
    }

    const nextStatus = paused ? CouponStatus.PAUSED : CouponStatus.ACTIVE;

    if (!coupon.approvedBy || !coupon.approvedAt) {
      throw new ForbiddenException(
        'Mã chưa được duyệt.',
      );
    }
    if (
      coupon.expiresAt &&
      coupon.expiresAt <= new Date()
    ) {
      throw new BadRequestException(
        'Mã đã hết hạn và không thể đổi trạng thái.',
      );
    }
    if (coupon.status === nextStatus) {
      return { coupon, inFlightOrdersCount: 0 };
    }
    if (!paused) {
      const existingActive = await this.prisma.coupon.findFirst({
        where: {
          id: { not: coupon.id },
          collaboratorId: coupon.collaboratorId,
          storeId,
          status: { in: [CouponStatus.ACTIVE, CouponStatus.PENDING_BLOCK_APPROVAL] },
          OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        },
        select: { id: true, displayCode: true },
      });
      if (existingActive && existingActive.id !== coupon.id) {
        throw new BadRequestException(
          `Đã có mã "${existingActive.displayCode}" đang tồn tại và hoạt động tại cửa hàng này. Mỗi KOL chỉ được dùng 1 mã trên mỗi cửa hàng.`,
        );
      }
    }

    let inFlightOrdersCount = 0;
    if (nextStatus === CouponStatus.PAUSED) {
      inFlightOrdersCount = await this.prisma.order.count({
        where: {
          couponId: id,
          status: { in: [OrderStatus.PENDING, OrderStatus.SHIPPING] },
        },
      });
    }

    const updated = await this.prisma.$transaction(async tx => {
      if (!paused) await this.checkCouponSlot(tx, coupon.collaboratorId, storeId, id);
      return this.updateCurrentCoupon(coupon, { status: nextStatus }, tx);
    });

    await this.prisma.auditLog.create({
      data: {
        userId,
        action:
          nextStatus === CouponStatus.PAUSED
            ? 'COUPON_PAUSED'
            : 'COUPON_RESUMED',
        details: {
          couponId: id,
          code: coupon.codeNormalized,
          previousStatus: coupon.status,
          newStatus: nextStatus,
          inFlightOrdersCount,
        },
        ipAddress: ipAddress || null,
      },
    });

    return {
      message:
        nextStatus === CouponStatus.PAUSED
          ? inFlightOrdersCount > 0
            ? `Đã tạm ngưng mã giảm giá. Lưu ý: Đang có ${inFlightOrdersCount} đơn hàng đang xử lý sử dụng mã này.`
            : 'Đã tạm ngưng mã giảm giá'
          : 'Đã kích hoạt lại mã giảm giá',
      coupon: updated,
      inFlightOrdersCount,
    };
  }

  async requestKolCouponCancellation(
    collaboratorId: string,
    couponId: string,
    dto: BlockCouponDto,
    ipAddress?: string,
  ) {
    const coupon = await this.prisma.coupon.findFirst({
      where: { id: couponId, collaboratorId, deletedAt: null },
      include: { store: { select: { name: true, ownerId: true } }, collaborator: { select: { role: true, fullName: true } } },
    });
    if (!coupon) throw new NotFoundException('Không tìm thấy mã ưu đãi của bạn.');
    if (!isKolExclusiveCoupon(coupon)) return retiredVoucherFeature();
    if (coupon.status === CouponStatus.PENDING_BLOCK_APPROVAL) {
      throw new BadRequestException('Mã đã có yêu cầu hủy đang chờ System Manager duyệt.');
    }
    if ((coupon.status !== CouponStatus.ACTIVE && coupon.status !== CouponStatus.PAUSED)
      || (coupon.expiresAt && coupon.expiresAt <= new Date())) {
      throw new BadRequestException('Chỉ có thể yêu cầu hủy mã đang hoạt động hoặc tạm ngưng và còn hạn.');
    }
    const reason = dto.reason.trim();
    if (reason.length < 5) throw new BadRequestException('Lý do hủy phải có ít nhất 5 ký tự.');
    const details = { couponId, code: coupon.codeNormalized, storeId: coupon.storeId, reason, requestedByRole: UserRole.COLLABORATOR };
    const updated = await this.prisma.$transaction(async tx => {
      const managers = await tx.user.findMany({
        where: { role: UserRole.SYSTEM_MANAGER, isActive: true, isDeleted: false },
        select: { id: true },
      });
      const changed = await this.updateCurrentCoupon(coupon, {
        status: CouponStatus.PENDING_BLOCK_APPROVAL,
        statusBeforeBlock: coupon.status,
        blockedReason: reason,
      }, tx);
      await tx.auditLog.create({
        data: { userId: collaboratorId, action: 'COUPON_BLOCK_REQUESTED', details, ipAddress: ipAddress || null },
      });
      const recipients = new Set(managers.map(manager => manager.id));
      if (coupon.store.ownerId) recipients.add(coupon.store.ownerId);
      await tx.notification.createMany({
        data: [...recipients].map(userId => ({
          userId, title: 'KOL yêu cầu hủy mã ưu đãi',
          message: `${coupon.collaborator.fullName} yêu cầu hủy mã "${coupon.displayCode}" tại ${coupon.store.name}. Lý do: ${reason}`,
          type: 'COUPON_BLOCK_REQUESTED', data: details,
        })),
      });
      return changed;
    });
    await this.cacheService?.delPrefix?.('coupons:');
    return { message: 'Đã gửi yêu cầu hủy mã cho chủ shop và System Manager.', coupon: updated };
  }

  /**
   * KOL soft deletes a coupon (Section 33).
   */
  async softDeleteCoupon(
    collaboratorId: string,
    id: string,
    dto: SoftDeleteCouponDto,
    ipAddress?: string,
  ) {
    const coupon = await this.prisma.coupon.findFirst({
      where: { id, collaboratorId },
    });

    if (!coupon || coupon.status === CouponStatus.DELETED) {
      throw new NotFoundException('Không tìm thấy mã giảm giá');
    }

    if (
      coupon.status !== CouponStatus.PENDING_APPROVAL &&
      coupon.status !== CouponStatus.REJECTED
    ) {
      throw new BadRequestException(
        'Chỉ xóa đề xuất đang chờ duyệt hoặc đã bị từ chối.',
      );
    }

    const updated = await this.updateCurrentCoupon(coupon, {
      status: CouponStatus.DELETED,
      deletedAt: new Date(),
      deletedBy: collaboratorId,
      deleteReason: dto.reason || 'KOL chủ động xóa mã giảm giá',
    });

    await this.prisma.auditLog.create({
      data: {
        userId: collaboratorId,
        action: 'COUPON_DELETED',
        details: {
          couponId: id,
          code: coupon.codeNormalized,
          reason: dto.reason,
        },
        ipAddress: ipAddress || null,
      },
    });

    return {
      message: 'Đã xóa mã giảm giá (xóa mềm)',
      coupon: updated,
    };
  }

  // =========================================================================
  // 3. SHOP / MERCHANT METHODS (Sections 4.2, 6, 7, 13, 14, 15, 16, 17, 36, 39)
  // =========================================================================

  /**
   * Helper to verify user is shop owner or manager
   */
  private async verifyStoreAccess(
    storeId: string,
    userId: string,
    role: UserRole,
  ) {
    if (role === UserRole.SYSTEM_ADMIN || role === UserRole.SYSTEM_MANAGER) {
      return;
    }
    const store = await this.prisma.store.findUnique({
      where: { id: storeId },
    });
    if (!store) {
      throw new NotFoundException('Gian hàng không tồn tại');
    }
    if (role !== UserRole.SHOP_MANAGER || store.ownerId !== userId) {
      throw new ForbiddenException('Bạn không có quyền quản lý gian hàng này');
    }
  }

  /**
   * Shop lists coupons for their store.
   */
  async getStoreCoupons(
    storeId: string,
    userId: string,
    role: UserRole,
    query: QueryCouponsDto,
  ) {
    await this.verifyStoreAccess(storeId, userId, role);

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 20));
    const skip = (page - 1) * limit;
    const cacheKey = `coupons:store:${storeId}:${page}:${limit}:${query.status || 'ALL'}:${query.collaboratorId || 'ALL'}:${query.search?.trim() || ''}`;
    const cached = await this.cacheService?.get<any>(cacheKey);
    if (cached) return cached;

    const where: Prisma.CouponWhereInput = {
      storeId,
      status: query.status ? query.status : { not: CouponStatus.DELETED },
    };

    if (query.collaboratorId) {
      where.collaboratorId = query.collaboratorId;
    }

    if (query.search?.trim()) {
      where.codeNormalized = {
        contains: query.search.trim().toUpperCase(),
      };
    }

    const [total, coupons] = await Promise.all([
      this.prisma.coupon.count({ where }),
      this.prisma.coupon.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          campaign: {
            select: {
              id: true,
              name: true,
              isActive: true,
              startDate: true,
              endDate: true,
            },
          },
          collaborator: {
            select: {
              id: true,
              fullName: true,
              email: true,
              phoneNumber: true,
              avatarUrl: true,
              collaboratorProfile: {
                select: {
                  avatarUrl: true,
                  tier: { select: { name: true } },
                },
              },
            },
          },
          couponProducts: {
            include: {
              product: {
                select: {
                  id: true,
                  title: true,
                  price: true,
                  imageUrl: true,
                },
              },
            },
          },
          couponCategories: true,
          _count: {
            select: {
              redemptions: true,
              orders: true,
            },
          },
        },
      }),
    ]);

    const payload = {
      data: coupons,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
    await this.cacheService?.set(cacheKey, payload, 45);
    return payload;
  }

  /**
   * Shop chủ động phát hành hoặc thay thế mã ưu đãi độc quyền cho KOL đang hợp tác.
   * Mọi luồng voucher công khai ngoài KOL vẫn bị vô hiệu hóa (`retiredVoucherFeature`).
   */
  async createStoreCoupon(
    storeId: string,
    userId: string,
    role: UserRole,
    dto: CreateStoreCouponDto,
    ipAddress?: string,
  ) {
    if (
      !dto.collaboratorId ||
      dto.campaignId ||
      dto.benefitType === CouponBenefitType.SHIPPING ||
      (dto.scopeType && dto.scopeType !== CouponScope.STORE_WIDE)
    ) {
      return retiredVoucherFeature();
    }
    if (role !== UserRole.SHOP_MANAGER) {
      throw new ForbiddenException(
        'Chỉ Quản lý Cửa hàng được phát hành mã ưu đãi KOL cho gian hàng.',
      );
    }
    await this.verifyStoreAccess(storeId, userId, role);

    const codeNormalized = this.normalizeAndValidateCode(dto.code);
    const collaboratorId = dto.collaboratorId;

    const [collaborator, storeCollab, existingCode] =
      await Promise.all([
        this.prisma.user.findUnique({
          where: { id: collaboratorId },
          select: { id: true, fullName: true, role: true, isActive: true, isDeleted: true },
        }),
        this.prisma.storeCollaborator.findUnique({
          where: { storeId_collaboratorId: { storeId, collaboratorId } },
        }),
        this.prisma.coupon.findUnique({ where: { codeNormalized } }),
      ]);

    if (
      !collaborator ||
      collaborator.role !== UserRole.COLLABORATOR ||
      !collaborator.isActive ||
      collaborator.isDeleted
    ) {
      throw new NotFoundException('Không tìm thấy tài khoản KOL hợp lệ.');
    }
    if (!storeCollab || storeCollab.status !== 'APPROVED') {
      throw new ForbiddenException(
        'KOL chưa xác nhận hợp tác với cửa hàng, chưa thể phát hành mã độc quyền.',
      );
    }
    if (existingCode) {
      throw new ConflictException(
        `Mã "${codeNormalized}" đã tồn tại trong hệ thống. Vui lòng chọn mã khác.`,
      );
    }
    if (
      (dto as any).fundingSource === CouponFundingSource.PLATFORM_FUNDED ||
      (dto as any).fundingSource === CouponFundingSource.CO_FUNDED ||
      ((dto as any).shopFundingRate !== undefined &&
        Number((dto as any).shopFundingRate) !== 100) ||
      Number((dto as any).platformFundingRate || 0) > 0
    ) {
      throw new ForbiddenException(
        'Voucher Shop phải do Shop tài trợ 100%.',
      );
    }

    await this.validateKolCouponBounds(
      dto.discountType,
      Number(dto.discountValue),
      Number(dto.minimumOrderAmount || 0),
      Number(dto.maximumDiscountAmount || 0), storeId,
    );

    const now = new Date();
    const startsAt: Date = dto.startsAt ? new Date(dto.startsAt) : now;
    const expiresAt: Date | null = dto.expiresAt ? new Date(dto.expiresAt) : null;
    if (expiresAt && expiresAt <= now) {
      throw new BadRequestException('Ngày hết hạn phải ở thời điểm tương lai.');
    }
    if (expiresAt && startsAt > expiresAt) {
      throw new BadRequestException(
        'Thời điểm bắt đầu không được lớn hơn thời điểm kết thúc.',
      );
    }

    const issuedCoupon = await this.prisma.$transaction(async (tx) => {
      await this.checkCouponSlot(tx, collaboratorId, storeId);
      await this.validateKolCouponBounds(dto.discountType,Number(dto.discountValue),Number(dto.minimumOrderAmount||0),Number(dto.maximumDiscountAmount||0),storeId,tx);
      const created = await tx.coupon.create({
        data: {
          codeNormalized,
          displayCode: codeNormalized,
          collaboratorId,
          storeId,
          status: CouponStatus.PENDING_ADMIN_APPROVAL,
          discountType: dto.discountType,
          discountValue: new Prisma.Decimal(dto.discountValue),
          minimumOrderAmount: dto.minimumOrderAmount
            ? new Prisma.Decimal(dto.minimumOrderAmount)
            : null,
          maximumDiscountAmount: dto.maximumDiscountAmount
            ? new Prisma.Decimal(dto.maximumDiscountAmount)
            : null,
          usageLimitTotal: dto.usageLimitTotal || null,
          usageLimitPerCustomer: dto.usageLimitPerCustomer ?? 1,
          budgetTotal: dto.budgetTotal ? new Prisma.Decimal(dto.budgetTotal) : null,
          startsAt,
          expiresAt,
          scopeType: CouponScope.STORE_WIDE,
          fundingSource: CouponFundingSource.SHOP_FUNDED,
          benefitType: CouponBenefitType.GOODS,
          shopFundingRate: new Prisma.Decimal(100),
          platformFundingRate: new Prisma.Decimal(0),
          stackableWithProductDiscount: !!dto.stackableWithProductDiscount,
          stackableWithShopVoucher: false,
          stackableWithPlatformVoucher: false,
          approvedBy: userId,
          approvedAt: now,
        },
        include: {
          collaborator: { select: { id: true, fullName: true, email: true } },
        },
      });

      return created;
    });

    await this.prisma.auditLog.create({
      data: {
        userId,
        action: 'COUPON_ISSUED_BY_SHOP',
        details: {
          couponId: issuedCoupon.id,
          code: codeNormalized,
          storeId,
          collaboratorId,
          status: CouponStatus.PENDING_ADMIN_APPROVAL,
          discountValue: dto.discountValue,
        },
        ipAddress: ipAddress || null,
      },
    });

    await this.createNotification(
      collaboratorId,
      'Mã ưu đãi đang chờ System Manager duyệt',
      `Shop đã gửi mã "${codeNormalized}" để System Manager duyệt.`,
      'COUPON_PENDING_ADMIN',
      { couponId: issuedCoupon.id, code: codeNormalized, storeId },
    );

    await this.cacheService?.delPrefix?.('coupons:');
    return {
      message: `Đã gửi mã "${codeNormalized}" để System Manager duyệt.`,
      coupon: issuedCoupon,
    };
  }

  /**
   * Shop approves coupon and configures discount policy (Section 6, 7, 13, 14, 15, 16, 17).
   */
  async approveCoupon(
    storeId: string,
    couponId: string,
    userId: string,
    role: UserRole,
    dto: ApproveCouponDto,
    ipAddress?: string,
  ) {
    if (role !== UserRole.SHOP_MANAGER)
      throw new ForbiddenException(
        'Chỉ chủ Shop được thiết lập điều kiện đề xuất trước khi gửi System Manager duyệt.',
      );
    await this.verifyStoreAccess(storeId, userId, role);

    const coupon = await this.prisma.coupon.findFirst({
      where: { id: couponId, storeId },
      include: { collaborator: { select: { role: true } } },
    });

    if (!coupon) {
      throw new NotFoundException('Không tìm thấy yêu cầu mã giảm giá');
    }

    if (!isKolExclusiveCoupon(coupon)) return retiredVoucherFeature();
    this.assertShopFundedPolicy(coupon, role);

    if (coupon.status !== CouponStatus.PENDING_APPROVAL) {
      throw new BadRequestException(
        `Chỉ có thể phê duyệt coupon ở trạng thái Chờ duyệt (hiện tại: ${coupon.status})`,
      );
    }

    const hasSelectedProducts = coupon.scopeType === CouponScope.PRODUCTS;
    if (coupon.scopeType === CouponScope.STORE_WIDE &&
      ((dto.scopeType && dto.scopeType !== CouponScope.STORE_WIDE) || dto.productIds?.length)) {
      throw new BadRequestException('Mã KOL toàn cửa hàng phải giữ nguyên phạm vi toàn cửa hàng khi duyệt.');
    }
    const scopeType = hasSelectedProducts
      ? CouponScope.PRODUCTS
      : (dto.scopeType ?? coupon.scopeType ?? CouponScope.STORE_WIDE);

    if (scopeType === CouponScope.CAMPAIGN)
      await this.assertVoucherCampaign(
        storeId,
        dto.campaignId ?? coupon.campaignId,
      );

    // Only the Shop owner approves a proposal and accepts its entire cost.
    if (
      dto.fundingSource === CouponFundingSource.PLATFORM_FUNDED ||
      dto.fundingSource === CouponFundingSource.CO_FUNDED ||
      (dto.shopFundingRate !== undefined &&
        Number(dto.shopFundingRate) !== 100) ||
      Number(dto.platformFundingRate || 0) > 0
    ) {
      throw new ForbiddenException(
        'Voucher Shop phải do Shop tài trợ 100%. Voucher Sàn được phát hành riêng bởi quản trị viên.',
      );
    }

    // Validate KOL Exclusive Voucher Min/Max bounds & 2-tier approval
    await this.validateKolCouponBounds(
      dto.discountType,
      Number(dto.discountValue),
      Number(dto.minimumOrderAmount || 0),
      Number(dto.maximumDiscountAmount || 0), coupon.storeId,
    );

    // Validate dates
    const startsAt: Date | null = dto.startsAt
      ? new Date(dto.startsAt)
      : new Date();
    const expiresAt: Date | null = dto.expiresAt
      ? new Date(dto.expiresAt)
      : null;
    if (startsAt && expiresAt && startsAt > expiresAt) {
      throw new BadRequestException(
        'Thời điểm bắt đầu không được lớn hơn thời điểm kết thúc',
      );
    }
    const shopFundingRate = 100;
    const platformFundingRate = 0;
    const fundingSource = CouponFundingSource.SHOP_FUNDED;
    // Execute approval inside transaction
    const approvedCoupon = await this.prisma.$transaction(async (tx) => {
      // 1. Update coupon details
      const updated = await this.updateCurrentCoupon(
        coupon,
        {
          status: CouponStatus.PENDING_ADMIN_APPROVAL,
          discountType: dto.discountType,
          discountValue: new Prisma.Decimal(dto.discountValue),
          minimumOrderAmount: dto.minimumOrderAmount
            ? new Prisma.Decimal(dto.minimumOrderAmount)
            : null,
          maximumDiscountAmount: dto.maximumDiscountAmount
            ? new Prisma.Decimal(dto.maximumDiscountAmount)
            : null,
          usageLimitTotal: dto.usageLimitTotal || null,
          usageLimitPerCustomer: dto.usageLimitPerCustomer ?? undefined,
          budgetTotal: dto.budgetTotal
            ? new Prisma.Decimal(dto.budgetTotal)
            : null,
          startsAt,
          expiresAt,
          scopeType,
          fundingSource,
          campaignId:
            scopeType === CouponScope.CAMPAIGN
              ? (dto.campaignId ?? coupon.campaignId)
              : null,
          shopFundingRate: new Prisma.Decimal(shopFundingRate),
          platformFundingRate: new Prisma.Decimal(platformFundingRate),
          stackableWithProductDiscount: !!dto.stackableWithProductDiscount,
          stackableWithShopVoucher: false,
          stackableWithPlatformVoucher: false,
          approvedBy: userId,
          approvedAt: new Date(),
        },
        tx,
      );

      // 2. Handle Scope products
      if (
        !hasSelectedProducts &&
        scopeType === CouponScope.PRODUCTS &&
        dto.productIds &&
        dto.productIds.length > 0
      ) {
        await tx.couponProduct.deleteMany({ where: { couponId } });
        await tx.couponProduct.createMany({
          data: dto.productIds.map((productId) => ({
            couponId,
            productId,
          })),
          skipDuplicates: true,
        });
      }

      // 3. Handle Scope categories
      if (
        scopeType === CouponScope.CATEGORIES &&
        dto.categoryNames &&
        dto.categoryNames.length > 0
      ) {
        await tx.couponCategory.deleteMany({ where: { couponId } });
        await tx.couponCategory.createMany({
          data: dto.categoryNames.map((categoryName) => ({
            couponId,
            categoryName,
          })),
          skipDuplicates: true,
        });
      }

      return updated;
    });

    await this.prisma.auditLog.create({
      data: {
        userId,
        action: 'COUPON_APPROVED',
        details: {
          couponId,
          code: coupon.codeNormalized,
          storeId,
          discountType: dto.discountType,
          discountValue: dto.discountValue,
        },
        ipAddress: ipAddress || null,
      },
    });

    // Gửi thông báo cho KOL (Notification)
    await this.createNotification(
      coupon.collaboratorId,
      'Mã giảm giá đang chờ System Manager',
      `Shop đã gửi điều kiện mã "${coupon.codeNormalized}" để System Manager duyệt.`,
      'COUPON_APPROVED',
      { couponId, code: coupon.codeNormalized, storeId },
    );

    const managers = await this.prisma.user.findMany({
      where: { role: UserRole.SYSTEM_MANAGER, isActive: true, isDeleted: false },
      select: { id: true },
    });
    await Promise.all(managers.map(manager => this.createNotification(
      manager.id,
      'Mã ưu đãi KOL cần duyệt',
      `Shop đã thiết lập điều kiện mã "${coupon.codeNormalized}". Vui lòng xét duyệt trước khi mã có hiệu lực.`,
      'COUPON_PENDING_APPROVAL',
      { couponId, code: coupon.codeNormalized, storeId },
    )));

    await this.cacheService?.delPrefix?.('coupons:');
    return {
      message: 'Đã gửi System Manager duyệt mã ưu đãi',
      coupon: approvedCoupon,
    };
  }

  /**
   * Shop rejects coupon with mandatory reason (Section 4.2 & 18).
   */
  async rejectCoupon(
    storeId: string,
    couponId: string,
    userId: string,
    role: UserRole,
    dto: RejectCouponDto,
    ipAddress?: string,
  ) {
    await this.verifyStoreAccess(storeId, userId, role);

    const coupon = await this.prisma.coupon.findFirst({
      where: { id: couponId, storeId },
    });

    if (!coupon) {
      throw new NotFoundException('Không tìm thấy yêu cầu mã giảm giá');
    }

    if (coupon.status !== CouponStatus.PENDING_APPROVAL) {
      throw new BadRequestException(
        `Chỉ có thể từ chối coupon ở trạng thái Chờ duyệt (hiện tại: ${coupon.status})`,
      );
    }

    const updated = await this.updateCurrentCoupon(coupon, {
      status: CouponStatus.REJECTED,
      rejectedReason: dto.reason,
    });

    await this.prisma.auditLog.create({
      data: {
        userId,
        action: 'COUPON_REJECTED',
        details: {
          couponId,
          code: coupon.codeNormalized,
          storeId,
          reason: dto.reason,
        },
        ipAddress: ipAddress || null,
      },
    });

    // Gửi thông báo từ chối cho KOL
    await this.createNotification(
      coupon.collaboratorId,
      'Yêu cầu mã giảm giá bị từ chối',
      `Yêu cầu tạo mã "${coupon.codeNormalized}" bị từ chối. Lý do: ${dto.reason}`,
      'COUPON_REJECTED',
      { couponId, code: coupon.codeNormalized, storeId, reason: dto.reason },
    );

    return {
      message: 'Đã từ chối yêu cầu mã giảm giá',
      coupon: updated,
    };
  }

  /**
   * Shop blocks coupon with mandatory reason (Section 4.2 & 18).
   */
  async blockCoupon(
    storeId: string,
    couponId: string,
    userId: string,
    role: UserRole,
    dto: BlockCouponDto,
    ipAddress?: string,
  ) {
    await this.verifyStoreAccess(storeId, userId, role);

    const coupon = await this.prisma.coupon.findFirst({
      where: { id: couponId, storeId },
      include: {
        store: { select: { id: true, name: true, ownerId: true } },
        collaborator: { select: { id: true, fullName: true } },
      },
    });

    if (!coupon || coupon.status === CouponStatus.DELETED) {
      throw new NotFoundException('Không tìm thấy mã giảm giá');
    }

    if (role === UserRole.SHOP_MANAGER) {
      if (coupon.status === CouponStatus.PENDING_BLOCK_APPROVAL) {
        throw new BadRequestException(
          'Mã này đang chờ Bộ phận Vận hành (System Manager) xét duyệt ngừng.',
        );
      }
      if (coupon.status === CouponStatus.BLOCKED) {
        throw new BadRequestException('Mã giảm giá đã bị khóa trước đó.');
      }
      if (
        coupon.status !== CouponStatus.ACTIVE &&
        coupon.status !== CouponStatus.PAUSED
      ) {
        throw new BadRequestException(
          'Chỉ có thể gửi yêu cầu ngừng cho mã đang hoạt động hoặc tạm dừng.',
        );
      }

      const updated = await this.updateCurrentCoupon(coupon, {
        status: CouponStatus.PENDING_BLOCK_APPROVAL,
        statusBeforeBlock: coupon.status,
        blockedReason: dto.reason,
      });

      await this.prisma.auditLog.create({
        data: {
          userId,
          action: 'COUPON_BLOCK_REQUESTED',
          details: {
            couponId,
            code: coupon.codeNormalized,
            storeId,
            reason: dto.reason,
          },
          ipAddress: ipAddress || null,
        },
      });

      const opsUsers = await this.prisma.user.findMany({
        where: {
          role: UserRole.SYSTEM_MANAGER,
          isActive: true,
        },
        select: { id: true },
        take: 10,
      });

      await Promise.all([
        ...opsUsers.map((ops) =>
          this.createNotification(
            ops.id,
            'Yêu cầu ngừng mã ưu đãi KOL',
            `Cửa hàng ${coupon.store?.name || ''} đề nghị ngừng mã "${coupon.displayCode}" của KOL ${coupon.collaborator?.fullName || ''}. Lý do: ${dto.reason}`,
            'COUPON_BLOCK_REQUESTED',
            { couponId, code: coupon.codeNormalized, storeId, reason: dto.reason },
          ),
        ),
        this.createNotification(
          coupon.collaboratorId,
          'Cửa hàng đề nghị ngừng mã ưu đãi của bạn',
          `Cửa hàng ${coupon.store?.name || ''} đã gửi yêu cầu ngừng mã "${coupon.displayCode}" tới Bộ phận Vận hành xét duyệt. Mã vẫn giữ hiệu lực cho đến khi có quyết định chính thức.`,
          'COUPON_BLOCK_REQUESTED',
          { couponId, code: coupon.codeNormalized, storeId, reason: dto.reason },
        ),
      ]);

      return {
        message:
          'Đã gửi yêu cầu ngừng mã tới Bộ phận Vận hành (System Manager) xét duyệt. Mã vẫn giữ hiệu lực cho đến khi có quyết định.',
        coupon: updated,
      };
    }

    const updated = await this.blockCurrentCoupon(coupon, dto.reason);

    await this.prisma.auditLog.create({
      data: {
        userId,
        action: 'COUPON_BLOCKED',
        details: {
          couponId,
          code: coupon.codeNormalized,
          storeId,
          reason: dto.reason,
        },
        ipAddress: ipAddress || null,
      },
    });

    return {
      message: 'Đã khóa mã giảm giá',
      coupon: updated,
    };
  }

  /**
   * Shop updates discount policy of an active/paused coupon.
   */
  async updateCouponPolicy(
    storeId: string,
    couponId: string,
    userId: string,
    role: UserRole,
    dto: UpdateCouponPolicyDto,
    ipAddress?: string,
    review?: { approve: boolean },
  ) {
    if (role !== (review ? UserRole.SYSTEM_MANAGER : UserRole.SHOP_MANAGER)) {
      throw new ForbiddenException('Chỉ chủ shop được gửi chỉnh sửa và System Manager được duyệt.');
    }
    await this.verifyStoreAccess(storeId, userId, role);

    const coupon = await this.prisma.coupon.findFirst({
      where: { id: couponId, storeId },
      include: { collaborator: { select: { role: true } } },
    });

    if (!coupon || coupon.status === CouponStatus.DELETED) {
      throw new NotFoundException('Không tìm thấy mã giảm giá');
    }

    if (!isKolExclusiveCoupon(coupon)) return retiredVoucherFeature();
    this.assertShopFundedPolicy(coupon, role);
    if (review) {
      if (!coupon.pendingPolicy) throw new BadRequestException('Mã chưa có yêu cầu chỉnh sửa.');
      if (!review.approve) {
        const updated = await this.updateCurrentCoupon(coupon, { pendingPolicy: Prisma.DbNull });
        await this.prisma.auditLog.create({ data: { userId, action: 'COUPON_POLICY_REJECTED', details: { couponId, storeId }, ipAddress } });
        return { message: 'Đã từ chối chỉnh sửa mã', coupon: updated };
      }
      dto = coupon.pendingPolicy as UpdateCouponPolicyDto;
    } else if (coupon.pendingPolicy) {
      throw new BadRequestException('Mã đang có chỉnh sửa chờ System Manager duyệt.');
    }
    if ((coupon.status !== CouponStatus.ACTIVE && coupon.status !== CouponStatus.PAUSED)
      || (coupon.expiresAt && coupon.expiresAt <= new Date())) {
      throw new BadRequestException(
        'Chỉ chỉnh sửa mã đang hoạt động hoặc tạm ngưng và còn hạn.',
      );
    }

    if ((dto.scopeType && dto.scopeType !== coupon.scopeType) ||
        (dto.fundingSource && dto.fundingSource !== CouponFundingSource.SHOP_FUNDED) ||
        (dto.shopFundingRate !== undefined && Number(dto.shopFundingRate) !== 100) ||
        Number(dto.platformFundingRate || 0) !== 0) {
      throw new ForbiddenException('Không thể đổi phạm vi hoặc nguồn tài trợ của mã KOL.');
    }

    const data: Prisma.CouponUpdateInput = {};

    if ((dto.scopeType ?? coupon.scopeType) === CouponScope.CAMPAIGN) {
      await this.assertVoucherCampaign(
        storeId,
        dto.campaignId ?? coupon.campaignId,
      );
      data.campaign = {
        connect: { id: (dto.campaignId ?? coupon.campaignId)! },
      };
    } else if (dto.scopeType !== undefined && coupon.campaignId) {
      data.campaign = { disconnect: true };
    }

    if (dto.discountType) data.discountType = dto.discountType;
    if (dto.discountValue !== undefined)
      data.discountValue = new Prisma.Decimal(dto.discountValue);
    if (dto.minimumOrderAmount !== undefined)
      data.minimumOrderAmount = dto.minimumOrderAmount
        ? new Prisma.Decimal(dto.minimumOrderAmount)
        : null;
    if (dto.maximumDiscountAmount !== undefined)
      data.maximumDiscountAmount = dto.maximumDiscountAmount
        ? new Prisma.Decimal(dto.maximumDiscountAmount)
        : null;
    if (dto.budgetTotal !== undefined)
      data.budgetTotal = dto.budgetTotal
        ? new Prisma.Decimal(dto.budgetTotal)
        : null;
    if (dto.usageLimitTotal !== undefined)
      data.usageLimitTotal = dto.usageLimitTotal || null;
    if (dto.usageLimitPerCustomer !== undefined)
      data.usageLimitPerCustomer = dto.usageLimitPerCustomer;

    const effectiveStartsAt = dto.startsAt
      ? new Date(dto.startsAt)
      : coupon.startsAt;
    const effectiveExpiresAt = dto.expiresAt
      ? new Date(dto.expiresAt)
      : coupon.expiresAt;
    if (
      effectiveStartsAt &&
      effectiveExpiresAt &&
      effectiveStartsAt > effectiveExpiresAt
    ) {
      throw new BadRequestException(
        'Thời điểm bắt đầu không được lớn hơn thời điểm kết thúc.',
      );
    }
    if (dto.startsAt !== undefined) data.startsAt = effectiveStartsAt;
    if (dto.expiresAt !== undefined) {
      if (effectiveExpiresAt && effectiveExpiresAt <= new Date()) {
        throw new BadRequestException('Ngày hết hạn mới phải ở tương lai.');
      }
      data.expiresAt = effectiveExpiresAt;
    }

    const effectiveType = dto.discountType ?? coupon.discountType;
    const effectiveValue =
      dto.discountValue !== undefined
        ? Number(dto.discountValue)
        : Number(coupon.discountValue);
    const effectiveMinOrder =
      dto.minimumOrderAmount !== undefined
        ? Number(dto.minimumOrderAmount || 0)
        : Number(coupon.minimumOrderAmount || 0);
    const effectiveMaxDiscount =
      dto.maximumDiscountAmount !== undefined
        ? Number(dto.maximumDiscountAmount || 0)
        : Number(coupon.maximumDiscountAmount || 0);
    await this.validateKolCouponBounds(
        effectiveType,
        effectiveValue,
        effectiveMinOrder,
        effectiveMaxDiscount, coupon.storeId,
      );
    if (dto.stackableWithProductDiscount !== undefined)
      data.stackableWithProductDiscount = dto.stackableWithProductDiscount;

    const updated = await this.updateCurrentCoupon(coupon, review
      ? { ...data, pendingPolicy: Prisma.DbNull }
      : { pendingPolicy: JSON.parse(JSON.stringify(dto)) });

    await this.prisma.auditLog.create({
      data: {
        userId,
        action: review ? 'COUPON_POLICY_UPDATED' : 'COUPON_POLICY_PROPOSED',
        details: {
          couponId,
          storeId,
          changes: JSON.parse(JSON.stringify(dto)),
        },
        ipAddress: ipAddress || null,
      },
    });

    if ((review) && coupon.collaboratorId) {
      await this.createNotification(
        coupon.collaboratorId,
        'Chính sách mã ưu đãi đã được cập nhật',
        `Mã ưu đãi "${coupon.codeNormalized}" vừa được cập nhật thông tin ngân sách/thời hạn.`,
        'COUPON_POLICY_UPDATED',
        { couponId, storeId },
      );
    }

    await this.cacheService?.delPrefix?.('coupons:');
    return {
      message: review ? 'Đã duyệt và cập nhật điều kiện mã' : 'Đã gửi chỉnh sửa để System Manager duyệt',
      coupon: updated,
    };
  }

  // =========================================================================
  // 4. ADMIN METHODS (Sections 4.3 & 36)
  // =========================================================================

  async getStorePlatformSubsidies(
    storeId: string,
    userId: string,
    role: UserRole,
  ) {
    await this.verifyStoreAccess(storeId, userId, role);
    return this.getPlatformSubsidies(storeId);
  }

  async getPlatformSubsidies(storeId?: string) {
    const orderStatus = { in: [OrderStatus.COMPLETED, OrderStatus.DELIVERED] };
    const orderFilter = {
      status: orderStatus,
      ...(storeId ? { storeId } : {}),
    };
    const [primary, stacked, paymentResult] = await Promise.all([
      this.prisma.couponRedemption.findMany({
        where: {
          platformFundedAmount: { gt: 0 },
          status: {
            in: [
              CouponRedemptionStatus.USED,
              CouponRedemptionStatus.PARTIALLY_REFUNDED,
            ],
          },
          order: orderFilter,
        },
        select: {
          orderId: true,
          platformFundedAmount: true,
          order: {
            select: {
              externalOrderSn: true,
              storeId: true,
              store: { select: { name: true } },
            },
          },
        },
      }),
      this.prisma.stackedVoucherRedemption.findMany({
        where: {
          platformFundedAmount: { gt: 0 },
          status: {
            in: [
              CouponRedemptionStatus.USED,
              CouponRedemptionStatus.PARTIALLY_REFUNDED,
            ],
          },
          order: orderFilter,
        },
        select: {
          orderId: true,
          platformFundedAmount: true,
          order: {
            select: {
              externalOrderSn: true,
              storeId: true,
              store: { select: { name: true } },
            },
          },
        },
      }),
      this.prisma.platformVoucherReimbursement
        .findMany({
          where: storeId ? { storeId } : {},
          select: {
            orderId: true,
            amount: true,
            bankReference: true,
            paidAt: true,
            order: {
              select: {
                externalOrderSn: true,
                storeId: true,
                store: { select: { name: true } },
              },
            },
          },
        })
        .then((rows) => ({ rows, ready: true }))
        .catch((error) => {
          if (error?.code === 'P2021') return { rows: [], ready: false };
          throw error;
        }),
    ]);
    const payments = paymentResult.rows;
    const paidByOrder = new Map<string, number>();
    const paymentDetailsByOrder = new Map<
      string,
      Array<{ amount: number; bankReference: string; paidAt: Date }>
    >();
    for (const payment of payments) {
      paidByOrder.set(
        payment.orderId,
        (paidByOrder.get(payment.orderId) || 0) + Number(payment.amount),
      );
      const details = paymentDetailsByOrder.get(payment.orderId) || [];
      details.push({
        amount: Number(payment.amount),
        bankReference: payment.bankReference,
        paidAt: payment.paidAt,
      });
      paymentDetailsByOrder.set(payment.orderId, details);
    }
    const byStore = new Map<
      string,
      {
        storeId: string;
        storeName: string;
        amount: number;
        orders: Map<
          string,
          {
            orderId: string;
            orderCode: string;
            amount: number;
            paidAmount: number;
            outstandingAmount: number;
          }
        >;
      }
    >();
    for (const redemption of [...primary, ...stacked]) {
      const storeId = redemption.order.storeId;
      const item = byStore.get(storeId) || {
        storeId,
        storeName: redemption.order.store.name,
        amount: 0,
        orders: new Map(),
      };
      item.amount += Number(redemption.platformFundedAmount);
      const order = item.orders.get(redemption.orderId) || {
        orderId: redemption.orderId,
        orderCode: redemption.order.externalOrderSn,
        amount: 0,
        paidAmount: 0,
        outstandingAmount: 0,
      };
      order.amount += Number(redemption.platformFundedAmount);
      item.orders.set(redemption.orderId, order);
      byStore.set(storeId, item);
    }
    for (const payment of payments) {
      const storeId = payment.order.storeId;
      const item = byStore.get(storeId) || {
        storeId,
        storeName: payment.order.store.name,
        amount: 0,
        orders: new Map(),
      };
      if (!item.orders.has(payment.orderId))
        item.orders.set(payment.orderId, {
          orderId: payment.orderId,
          orderCode: payment.order.externalOrderSn,
          amount: 0,
          paidAmount: 0,
          outstandingAmount: 0,
        });
      byStore.set(storeId, item);
    }
    return [...byStore.values()]
      .map(({ storeId, storeName, amount, orders }) => {
        const orderRows = [...orders.values()].map((order) => {
          const paidAmount = paidByOrder.get(order.orderId) || 0;
          return {
            ...order,
            amount: Math.round(order.amount),
            paidAmount: Math.round(paidAmount),
            outstandingAmount: Math.max(
              0,
              Math.round(order.amount - paidAmount),
            ),
            payments: paymentDetailsByOrder.get(order.orderId) || [],
          };
        });
        return {
          storeId,
          storeName,
          amount: Math.round(amount),
          paidAmount: orderRows.reduce(
            (sum, order) => sum + order.paidAmount,
            0,
          ),
          outstandingAmount: orderRows.reduce(
            (sum, order) => sum + order.outstandingAmount,
            0,
          ),
          orderCount: orders.size,
          orders: orderRows,
          reimbursementReady: paymentResult.ready,
        };
      })
      .sort((a, b) => b.amount - a.amount);
  }

  async recordPlatformReimbursement(
    adminId: string,
    orderId: string,
    dto: RecordPlatformReimbursementDto,
  ) {
    const reference = dto.bankReference.trim().toUpperCase();
    if (!reference || !Number.isFinite(dto.amount) || dto.amount <= 0)
      throw new BadRequestException('Số tiền và mã giao dịch không hợp lệ.');
    try {
      return await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM orders WHERE id = ${orderId}::uuid FOR UPDATE`;
        const order = await tx.order.findUnique({
          where: { id: orderId },
          select: { storeId: true, status: true },
        });
        if (
          !order ||
          (order.status !== OrderStatus.COMPLETED &&
            order.status !== OrderStatus.DELIVERED)
        )
          throw new BadRequestException('Đơn chưa đủ điều kiện đối soát.');
        const [primary, stacked, paid] = await Promise.all([
          tx.couponRedemption.findMany({
            where: {
              orderId,
              platformFundedAmount: { gt: 0 },
              status: {
                in: [
                  CouponRedemptionStatus.USED,
                  CouponRedemptionStatus.PARTIALLY_REFUNDED,
                ],
              },
            },
            select: { platformFundedAmount: true },
          }),
          tx.stackedVoucherRedemption.findMany({
            where: {
              orderId,
              platformFundedAmount: { gt: 0 },
              status: {
                in: [
                  CouponRedemptionStatus.USED,
                  CouponRedemptionStatus.PARTIALLY_REFUNDED,
                ],
              },
            },
            select: { platformFundedAmount: true },
          }),
          tx.platformVoucherReimbursement.aggregate({
            where: { orderId },
            _sum: { amount: true },
          }),
        ]);
        const entitlement = [...primary, ...stacked].reduce(
          (sum, row) => sum.plus(row.platformFundedAmount),
          new Prisma.Decimal(0),
        );
        const outstanding = entitlement.minus(paid._sum.amount || 0);
        if (new Prisma.Decimal(dto.amount).greaterThan(outstanding))
          throw new ConflictException(
            'Số tiền ghi nhận vượt khoản sàn còn phải hoàn cho Shop.',
          );
        if (
          await tx.platformVoucherReimbursement.findFirst({
            where: { orderId, bankReference: reference },
            select: { id: true },
          })
        )
          throw new ConflictException(
            'Mã giao dịch này đã được ghi nhận cho đơn hàng.',
          );
        const payment = await tx.platformVoucherReimbursement.create({
          data: {
            orderId,
            storeId: order.storeId,
            amount: dto.amount,
            bankReference: reference,
            markedBy: adminId,
          },
        });
        await tx.auditLog.create({
          data: {
            userId: adminId,
            action: 'PLATFORM_VOUCHER_REIMBURSED',
            details: {
              orderId,
              storeId: order.storeId,
              amount: dto.amount,
              bankReference: reference,
              reimbursementId: payment.id,
            },
          },
        });
        return payment;
      });
    } catch (error: any) {
      if (error?.code === 'P2021')
        throw new ServiceUnavailableException(
          'Chức năng đối soát đang chờ áp dụng migration database.',
        );
      throw error;
    }
  }

  async createPlatformCoupon(adminId: string, dto: CreatePlatformCouponDto) {
    return retiredVoucherFeature();
  }

  async getAdminCoupons(query: QueryCouponsDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 20));
    const skip = (page - 1) * limit;
    const cacheKey = `coupons:admin:v3:${page}:${limit}:${query.status || 'ALL'}:${query.storeId || 'ALL'}:${query.search?.trim() || ''}${query.pendingPolicy ? ':pending-policy' : ''}`;
    const cached = await this.cacheService?.get<any>(cacheKey);
    if (cached) return cached;

    const where: Prisma.CouponWhereInput = {
      benefitType: 'GOODS',
      fundingSource: CouponFundingSource.SHOP_FUNDED,
      collaborator: { role: UserRole.COLLABORATOR },
    };
    const base = { ...where };
    if (query.status) where.status = query.status;
    if (query.pendingPolicy) where.pendingPolicy = { not: Prisma.DbNull };
    if (query.storeId) where.storeId = query.storeId;
    if (query.search?.trim()) {
      const contains = query.search.trim();
      where.OR = [
        { codeNormalized: { contains: contains.toUpperCase() } },
        { collaborator: { fullName: { contains, mode: 'insensitive' } } },
        { store: { name: { contains, mode: 'insensitive' } } },
      ];
    }

    const now = new Date();
    const [total, coupons, summary] = await Promise.all([

      this.prisma.coupon.count({ where }),
      this.prisma.coupon.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          store: { select: { id: true, name: true, slug: true } },
          collaborator: { select: { id: true, fullName: true, email: true, collaboratorProfile: { select: { avatarUrl: true } } } },
          _count: { select: { redemptions: true, orders: true } },
        },
      }),
      Promise.all([
        this.prisma.coupon.aggregate({ where: base, _count: true, _sum: { usageCount: true } }),
        this.prisma.coupon.count({ where: { ...base, status: 'ACTIVE', AND: [
          { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
          { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
        ] } }),
        this.prisma.coupon.count({ where: { ...base, OR: [
          { status: { in: ['PENDING_ADMIN_APPROVAL', 'PENDING_BLOCK_APPROVAL'] } },
          { pendingPolicy: { not: Prisma.DbNull } },
        ] } }),
        this.prisma.coupon.findMany({ where: base, distinct: ['storeId'], select: { store: { select: { id: true, name: true } } } }),
      ]).then(([stats, active, pending, stores]) => ({
        total: stats._count, uses: stats._sum.usageCount ?? 0, active, pending,
        stores: stores.flatMap(row => row.store ? [row.store] : []),
      })),
    ]);

    const payload = {
      data: coupons, summary,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
    await this.cacheService?.set(cacheKey, payload, 45);
    return payload;
  }

  async couponOversight(id: string, userId: string, role: UserRole, storeId?: string, page = 1) {
    if (!Number.isInteger(page) || page < 1) throw new BadRequestException('Trang lịch sử không hợp lệ');
    if (![UserRole.SYSTEM_ADMIN, UserRole.SYSTEM_MANAGER, UserRole.SHOP_MANAGER].includes(role as any)) throw new ForbiddenException();
    if (role === UserRole.SHOP_MANAGER && !storeId) throw new ForbiddenException('Cần xác định cửa hàng phụ trách');
    if (storeId) await this.verifyStoreAccess(storeId, userId, role);
    const coupon = await this.prisma.coupon.findFirst({
      where: { id, ...(storeId ? { storeId } : {}), benefitType: 'GOODS', fundingSource: 'SHOP_FUNDED', collaborator: { role: UserRole.COLLABORATOR } },
      include: {
        collaborator: { select: { id: true, fullName: true, email: true } },
        store: { select: { id: true, name: true } },
        approver: { select: { id: true, fullName: true } },
        couponProducts: { include: { product: { select: { id: true, title: true, price: true, imageUrl: true } } } },
        couponCategories: true,
      },
    });
    if (!coupon) throw new NotFoundException('Không tìm thấy mã KOL trong phạm vi được phép');
    // A primary redemption may also have a stacked row: count the order once.
    const union = Prisma.sql`
      SELECT r.order_id, r.status::text AS status, r.discount_amount, r.created_at
      FROM coupon_redemptions r WHERE r.coupon_id = ${id}::uuid
      UNION ALL
      SELECT s.order_id, s.status::text AS status, s.discount_amount, s.created_at
      FROM stacked_voucher_redemptions s WHERE s.coupon_id = ${id}::uuid
        AND NOT EXISTS (SELECT 1 FROM coupon_redemptions r WHERE r.coupon_id = s.coupon_id AND r.order_id = s.order_id)`;
    const [count, history] = await this.prisma.$transaction([
      this.prisma.$queryRaw<{ total: number }[]>(Prisma.sql`WITH uses AS (${union}) SELECT count(*)::int AS total FROM uses`),
      this.prisma.$queryRaw<{ orderId: string; orderCode: string; orderStatus: string; status: string; discountAmount: string; createdAt: Date }[]>(Prisma.sql`
        WITH uses AS (${union})
        SELECT u.order_id AS "orderId", o.external_order_sn AS "orderCode", o.status::text AS "orderStatus",
          u.status, u.discount_amount::text AS "discountAmount", u.created_at AS "createdAt"
        FROM uses u JOIN orders o ON o.id = u.order_id
        ORDER BY u.created_at DESC, u.order_id DESC LIMIT 20 OFFSET ${(page - 1) * 20}`),
    ]);
    const total = count[0]?.total ?? 0;
    return { coupon, history, meta: { page, total, totalPages: Math.max(1, Math.ceil(total / 20)) } };
  }

  async adminReviewBlockRequest(
    couponId: string,
    reviewerId: string,
    approve: boolean,
    reason?: string,
    ipAddress?: string,
  ) {
    const coupon = await this.prisma.coupon.findUnique({
      where: { id: couponId },
      include: {
        store: { select: { id: true, name: true, ownerId: true } },
        collaborator: { select: { id: true, fullName: true } },
      },
    });

    if (!coupon || coupon.status === CouponStatus.DELETED) {
      throw new NotFoundException('Không tìm thấy mã giảm giá');
    }

    if (coupon.status !== CouponStatus.PENDING_BLOCK_APPROVAL) {
      throw new BadRequestException(
        'Chỉ có thể xét duyệt yêu cầu ngừng cho mã đang ở trạng thái chờ duyệt ngừng.',
      );
    }

    if (approve) {
      const requestReason = coupon.blockedReason || 'Đề nghị hủy mã';
      const note = reason?.trim();
      const finalReason = (
        note ? `${requestReason} | Vận hành duyệt: ${note}` : requestReason
      ).slice(0, 255);

      const updated = await this.updateCurrentCoupon(coupon, {
        status: CouponStatus.BLOCKED,
        statusBeforeBlock: coupon.statusBeforeBlock || CouponStatus.ACTIVE,
        blockedReason: finalReason,
        pendingPolicy: Prisma.DbNull,
      });

      await this.prisma.auditLog.create({
        data: {
          userId: reviewerId,
          action: 'COUPON_BLOCK_APPROVED',
          details: {
            couponId,
            code: coupon.codeNormalized,
            storeId: coupon.storeId,
            reason: finalReason,
          },
          ipAddress: ipAddress || null,
        },
      });

      await Promise.all([
        coupon.store?.ownerId
          ? this.createNotification(
              coupon.store.ownerId,
              'Yêu cầu ngừng mã KOL đã được chấp thuận',
              `Bộ phận Vận hành đã chấp thuận ngừng mã "${coupon.displayCode}" của KOL ${coupon.collaborator?.fullName || ''}.${note ? ` Ghi chú: ${note}` : ''}`,
              'COUPON_BLOCK_APPROVED',
              { couponId, code: coupon.codeNormalized, storeId: coupon.storeId },
            )
          : Promise.resolve(),
        this.createNotification(
          coupon.collaboratorId,
          'Mã ưu đãi của bạn đã ngừng áp dụng',
          `System Manager đã chấp thuận yêu cầu hủy mã "${coupon.displayCode}". Lý do: ${finalReason}`,
          'COUPON_BLOCK_APPROVED',
          { couponId, code: coupon.codeNormalized, storeId: coupon.storeId },
        ),
      ]);

      return {
        message: `Đã chấp thuận ngừng mã "${coupon.displayCode}".`,
        coupon: updated,
      };
    }

    const restoredStatus = coupon.statusBeforeBlock || CouponStatus.ACTIVE;
    const rejectNote =
      reason?.trim() ||
      'Bộ phận Vận hành từ chối yêu cầu ngừng để bảo vệ cam kết chiến dịch cho KOL.';

    const updated = await this.updateCurrentCoupon(coupon, {
      status: restoredStatus,
      statusBeforeBlock: null,
      blockedReason: null,
    });

    await this.prisma.auditLog.create({
      data: {
        userId: reviewerId,
        action: 'COUPON_BLOCK_REJECTED',
        details: {
          couponId,
          code: coupon.codeNormalized,
          storeId: coupon.storeId,
          restoredStatus,
          reason: rejectNote,
        },
        ipAddress: ipAddress || null,
      },
    });

    await Promise.all([
      coupon.store?.ownerId
        ? this.createNotification(
            coupon.store.ownerId,
            'Yêu cầu ngừng mã KOL bị từ chối',
            `System Manager đã từ chối yêu cầu hủy mã "${coupon.displayCode}". Mã giữ trạng thái trước khi yêu cầu. Lý do: ${rejectNote}`,
            'COUPON_BLOCK_REJECTED',
            { couponId, code: coupon.codeNormalized, storeId: coupon.storeId },
          )
        : Promise.resolve(),
      this.createNotification(
        coupon.collaboratorId,
        'Yêu cầu hủy mã bị từ chối',
        `System Manager đã từ chối yêu cầu hủy mã "${coupon.displayCode}". Mã giữ trạng thái trước khi yêu cầu. Lý do: ${rejectNote}`,
        'COUPON_BLOCK_REJECTED',
        { couponId, code: coupon.codeNormalized, storeId: coupon.storeId },
      ),
    ]);

    return {
      message: `Đã từ chối yêu cầu hủy mã "${coupon.displayCode}" và khôi phục trạng thái trước đó.`,
      coupon: updated,
    };
  }

  async adminBlockCoupon(
    couponId: string,
    adminId: string,
    dto: BlockCouponDto,
    ipAddress?: string,
  ) {
    const coupon = await this.prisma.coupon.findUnique({
      where: { id: couponId },
    });

    if (!coupon || coupon.status === CouponStatus.DELETED) {
      throw new NotFoundException('Không tìm thấy mã giảm giá');
    }

    const updated = await this.blockCurrentCoupon(coupon, dto.reason);

    await this.prisma.auditLog.create({
      data: {
        userId: adminId,
        action: 'ADMIN_COUPON_BLOCKED',
        details: { couponId, reason: dto.reason },
        ipAddress: ipAddress || null,
      },
    });

    return { message: 'Đã khóa mã giảm giá thành công', coupon: updated };
  }

  async adminUnblockCoupon(
    couponId: string,
    adminId: string,
    ipAddress?: string,
  ) {
    const coupon = await this.prisma.coupon.findUnique({
      where: { id: couponId },
      include: { collaborator: { select: { role: true } } },
    });

    if (!coupon || coupon.status === CouponStatus.DELETED) {
      throw new NotFoundException('Không tìm thấy mã giảm giá');
    }

    // Old retail records remain available for reconciliation, never reactivation.
    if (!isKolExclusiveCoupon(coupon)) retiredVoucherFeature();

    if (coupon.status !== CouponStatus.BLOCKED)
      throw new BadRequestException('Chỉ mở khóa voucher đang bị khóa.');
    const wasApproved = Boolean(coupon.approvedBy && coupon.approvedAt);
    const previous = coupon.statusBeforeBlock;
    let restoredStatus: CouponStatus = CouponStatus.PENDING_APPROVAL;
    if (previous === CouponStatus.REJECTED || previous === CouponStatus.EXPIRED)
      restoredStatus = previous;
    else if (wasApproved) {
      restoredStatus =
        previous === CouponStatus.ACTIVE
          ? CouponStatus.ACTIVE
          : CouponStatus.PAUSED;
      if (previous === CouponStatus.PENDING_APPROVAL)
        restoredStatus = CouponStatus.PENDING_APPROVAL;
    }
    if (
      restoredStatus === CouponStatus.ACTIVE &&
      coupon.expiresAt &&
      coupon.expiresAt <= new Date()
    )
      restoredStatus = CouponStatus.EXPIRED;

    if (
      (restoredStatus === CouponStatus.ACTIVE ||
        restoredStatus === CouponStatus.PAUSED) &&
      coupon.collaboratorId
    ) {
      const existingActive = await this.prisma.coupon.findFirst({
        where: {
          id: { not: coupon.id },
          collaboratorId: coupon.collaboratorId,
          storeId: coupon.storeId,
          status: {
            in: [
              CouponStatus.ACTIVE,
              CouponStatus.PAUSED,
              CouponStatus.PENDING_BLOCK_APPROVAL,
            ],
          },
        },
        select: { id: true, displayCode: true },
      });
      if (existingActive && existingActive.id !== coupon.id) {
        throw new BadRequestException(
          `Không thể mở khóa vì KOL này đã có mã "${existingActive.displayCode}" đang tồn tại tại cửa hàng. Mỗi KOL chỉ được phép có 1 mã hoạt động trên mỗi cửa hàng.`,
        );
      }
    }

    const updated = await this.prisma.$transaction(async tx => {
      if (restoredStatus === CouponStatus.ACTIVE) {
        await this.checkCouponSlot(tx, coupon.collaboratorId, coupon.storeId, coupon.id);
      }
      return this.updateCurrentCoupon(coupon, {
        status: restoredStatus,
        statusBeforeBlock: null,
        blockedReason: null,
      }, tx);
    });

    await this.prisma.auditLog.create({
      data: {
        userId: adminId,
        action: 'ADMIN_COUPON_UNBLOCKED',
        details: {
          couponId,
          restoredStatus,
          statusBeforeBlock: previous,
          wasApproved,
        },
        ipAddress: ipAddress || null,
      },
    });

    const labels: Partial<Record<CouponStatus, string>> = {
      PENDING_APPROVAL: 'Chờ chủ Shop duyệt',
      ACTIVE: 'Đang hoạt động',
      PAUSED: 'Tạm dừng',
      REJECTED: 'Đã từ chối',
      EXPIRED: 'Đã hết hạn',
    };
    return {
      message: `Đã mở khóa voucher. Trạng thái: ${labels[restoredStatus]}.`,
      coupon: updated,
    };
  }

  // =========================================================================
  // 5. PUBLIC / CHECKOUT VALIDATION METHOD (Sections 19, 20, 21, 25, 34, 41)
  // =========================================================================

  /**
   * Validates a coupon code against cart items.
   * Does NOT leak internal collaborator private details to the public.
   */
  async validateCoupon(
    dto: ValidateCouponDto,
    ipAddress?: string,
    sessionId?: string,
    userId?: string,
  ) {
    const rateLimitKey =
      sessionId && sessionId.trim()
        ? `sess_${sessionId.trim()}`
        : ipAddress || 'anon';
    await this.checkRateLimit(
      `coupon_val_${rateLimitKey}`,
      10,
      60 * 1000,
      true,
    );

    return this.evaluateCoupon(dto, rateLimitKey, userId);
  }

  private async evaluateCoupon(
    dto: ValidateCouponDto,
    rateLimitKey?: string,
    userId?: string,
    preview?: { coupon: any; products: any[]; variants: any[] },
  ) {
    const codeNormalized = dto.code.trim().toUpperCase();

    // 1. Fetch coupon with store & scope relations
    const coupon =
      preview?.coupon ??
      (await this.prisma.coupon.findUnique({
        where: { codeNormalized },
        include: {
          store: {
            select: {
              id: true,
              name: true,
              slug: true,
              isDeleted: true,
            },
          },
          couponProducts: true,
          couponCategories: true,
          collaborator: {
            select: { id: true, role: true, fullName: true },
          },
        },
      }));

    // Handle generic not found / blocked / deleted response (Section 41)
    if (
      !coupon ||
      coupon.status === CouponStatus.DELETED ||
      coupon.status === CouponStatus.BLOCKED ||
      coupon.collaborator?.role !== UserRole.COLLABORATOR
    ) {
      await this.recordValidationFailure(rateLimitKey);
      throw new BadRequestException({
        errorCode: 'COUPON_NOT_FOUND',
        message: 'Mã giảm giá không tồn tại hoặc không còn hiệu lực.',
      });
    }

    if (!isKolExclusiveCoupon(coupon))
      throw new BadRequestException(
        'Chỉ mã ưu đãi độc quyền của KOL được áp dụng.',
      );

    if (coupon.status === CouponStatus.PENDING_APPROVAL) {
      await this.recordValidationFailure(rateLimitKey);
      throw new BadRequestException({
        errorCode: 'COUPON_PENDING_APPROVAL',
        message: 'Mã giảm giá đang chờ xét duyệt, chưa thể sử dụng.',
      });
    }

    if (coupon.status === CouponStatus.PENDING_ADMIN_APPROVAL ||
        (coupon.status === CouponStatus.PENDING_BLOCK_APPROVAL && coupon.statusBeforeBlock === CouponStatus.PAUSED)) {
      throw new BadRequestException('Mã ưu đãi chưa được kích hoạt.');
    }

    if (coupon.status === CouponStatus.PAUSED) {
      await this.recordValidationFailure(rateLimitKey);
      throw new BadRequestException({
        errorCode: 'COUPON_PAUSED',
        message: 'Mã giảm giá đang tạm ngưng sử dụng.',
      });
    }

    if (coupon.status === CouponStatus.REJECTED || coupon.status === CouponStatus.EXPIRED) {
      await this.recordValidationFailure(rateLimitKey);
      throw new BadRequestException({
        errorCode: 'COUPON_NOT_APPLICABLE',
        message: 'Mã giảm giá không còn hiệu lực.',
      });
    }

    // 2. Check Dates (Section 17)
    const now = new Date();
    if (coupon.startsAt && now < coupon.startsAt) {
      await this.recordValidationFailure(rateLimitKey);
      throw new BadRequestException({
        errorCode: 'COUPON_NOT_STARTED',
        message: 'Mã giảm giá chưa đến thời gian áp dụng.',
      });
    }

    if (coupon.expiresAt && now >= coupon.expiresAt) {
      await this.recordValidationFailure(rateLimitKey);
      throw new BadRequestException({
        errorCode: 'COUPON_EXPIRED',
        message: 'Mã giảm giá đã hết hạn sử dụng.',
      });
    }

    // 3. Check Total Usage Limit (Section 15)
    if (
      coupon.usageLimitTotal !== null &&
      coupon.usageCount >= coupon.usageLimitTotal
    ) {
      await this.recordValidationFailure(rateLimitKey);
      throw new BadRequestException({
        errorCode: 'USAGE_LIMIT_REACHED',
        message: 'Mã giảm giá đã hết lượt sử dụng.',
      });
    }

    // 4. Check Total Budget (Section 15 & 16)
    if (coupon.budgetTotal !== null) {
      const budgetTotal = Number(coupon.budgetTotal);
      const budgetUsed = Number(coupon.budgetUsed);
      if (budgetUsed >= budgetTotal) {
        await this.recordValidationFailure(rateLimitKey);
        throw new BadRequestException({
          errorCode: 'BUDGET_EXHAUSTED',
          message: 'Ngân sách ưu đãi của mã giảm giá đã hết.',
        });
      }
    }

    // Creator coupons are durable attribution identifiers. A returning buyer may
    // reuse the same creator code; total usage and budget still protect the Shop.

    // 6. Fetch products from DB to get real price and storeId (Section 20 & 25)
    const productIds = dto.items.map((i) => i.productId);
    const dbProducts =
      preview?.products ??
      (await this.prisma.product.findMany({
        where: {
          id: { in: productIds },
          isDeleted: false,
          isActive: true,
          moderationStatus: 'APPROVED',
        },
      }));

    const dbProductMap = new Map<string, any>(
      dbProducts.map((p: any) => [p.id, p]),
    );
    const variantIds = dto.items
      .map((item) => item.variantId)
      .filter(Boolean) as string[];
    const dbVariants =
      preview?.variants ??
      (variantIds.length
        ? await this.prisma.productVariant.findMany({
            where: { id: { in: variantIds }, isActive: true },
            select: { id: true, productId: true, price: true, floorPrice: true },
          })
        : []);
    const dbVariantMap = new Map(
      dbVariants.map((variant) => [variant.id, variant]),
    );

    const storeItems = dto.items.filter((item) => {
      const prod = dbProductMap.get(item.productId);
      return prod && prod.storeId === coupon.storeId;
    });

    const activeClearancePromos =
      storeItems.length && this.prisma.productPricePromotion
        ? await this.prisma.productPricePromotion.findMany({
            where: {
              productId: { in: storeItems.map((item) => item.productId) },
              status: 'ACTIVE',
              startsAt: { lte: now },
              endsAt: { gt: now },
            },
            select: { productId: true, variantId: true, proposedPrice: true },
          })
        : [];
    const industry=await readStoreCommissionPolicy(this.prisma,coupon.storeId);
    const clearanceKeys = new Set<string>();
    for (const promo of activeClearancePromos) {
      const prod = dbProductMap.get(promo.productId);
      const vFloor = promo.variantId
        ? Number(dbVariantMap.get(promo.variantId)?.floorPrice ?? prod?.floorPrice ?? 0)
        : Number(prod?.floorPrice ?? 0);
      if (vFloor > 0 && Number(promo.proposedPrice) < calculateMinSafePrice(vFloor,industry.pricing.voucherPercent/100,(industry.pricing.commissionPercent+industry.pricing.monthlyBonusPercent)/100)) {
        clearanceKeys.add(`${promo.productId}:${promo.variantId || '*'}`);
      }
    }

    if (storeItems.length === 0) {
      await this.recordValidationFailure(rateLimitKey);
      throw new BadRequestException({
        errorCode: 'COUPON_NOT_APPLICABLE',
        message: `Mã giảm giá này chỉ áp dụng cho các sản phẩm thuộc gian hàng ${coupon.store.name}.`,
      });
    }

    // Filter items matching scope (STORE_WIDE, PRODUCTS, CATEGORIES)
    const eligibleProductIds: string[] = [];
    let eligibleSubtotal = 0;

    const allowedProductIds = new Set(
      coupon.couponProducts.map((cp) => cp.productId),
    );
    const allowedCategories = new Set(
      coupon.couponCategories.map((cc) => cc.categoryName.toLowerCase()),
    );

    let campaignProductIds = new Set<string>();
    if (coupon.scopeType === CouponScope.CAMPAIGN) {
      if (!coupon.campaignId)
        throw new BadRequestException(
          'Voucher chưa được gắn với chiến dịch hợp lệ.',
        );
      const campaign =
        coupon.campaign ??
        (await this.prisma.campaign.findUnique({
          where: { id: coupon.campaignId },
          select: {
            isActive: true,
            startDate: true,
            endDate: true,
            storeId: true,
          },
        }));
      if (
        !campaign ||
        !campaign.isActive ||
        campaign.storeId !== coupon.storeId ||
        campaign.startDate > new Date() ||
        campaign.endDate <= new Date()
      ) {
        throw new BadRequestException(
          'Chiến dịch của voucher không còn hiệu lực.',
        );
      }
      const campProds =
        coupon.campaign?.campaignProducts ??
        (await this.prisma.campaignProduct.findMany({
          where: { campaignId: coupon.campaignId },
          select: { productId: true },
        }));
      campaignProductIds = new Set(campProds.map((cp) => cp.productId));
    }

    for (const item of storeItems) {
      const prod = dbProductMap.get(item.productId)!;
      const variant = item.variantId
        ? dbVariantMap.get(item.variantId)
        : undefined;
      if (item.variantId && (!variant || variant.productId !== prod.id))
        continue;
      let isEligible = false;

      if (coupon.scopeType === CouponScope.STORE_WIDE) {
        isEligible = true;
      } else if (coupon.scopeType === CouponScope.PRODUCTS) {
        isEligible = allowedProductIds.has(prod.id);
      } else if (coupon.scopeType === CouponScope.CATEGORIES) {
        isEligible =
          !!prod.categoryName &&
          allowedCategories.has(prod.categoryName.toLowerCase());
      } else if (coupon.scopeType === CouponScope.CAMPAIGN) {
        isEligible =
          campaignProductIds.size > 0 ? campaignProductIds.has(prod.id) : true;
      }

      if (
        isEligible &&
        (clearanceKeys.has(`${prod.id}:*`) ||
          (item.variantId && clearanceKeys.has(`${prod.id}:${item.variantId}`)))
      ) {
        isEligible = false;
      }

      if (isEligible) {
        eligibleProductIds.push(prod.id);
        eligibleSubtotal +=
          Number(variant?.price ?? prod.price) * item.quantity;
      }
    }

    if (eligibleProductIds.length === 0 || eligibleSubtotal <= 0) {
      await this.recordValidationFailure(rateLimitKey);
      throw new BadRequestException({
        errorCode: 'COUPON_NOT_APPLICABLE',
        message:
          'Không có sản phẩm nào trong giỏ hàng thỏa mãn phạm vi áp dụng của mã.',
      });
    }

    // 6.5. Kiểm tra chính sách cộng dồn (chỉ còn price & floorPrice; không còn giá gạch ngang originalPrice)
    const hasDirectDiscount = false;
    const isKolCoupon = coupon.collaborator?.role === UserRole.COLLABORATOR;
    if (
      (dto.hasProductDiscount || hasDirectDiscount) &&
      !coupon.stackableWithProductDiscount &&
      !isKolCoupon
    ) {
      await this.recordValidationFailure(rateLimitKey);
      throw new BadRequestException({
        errorCode: 'COUPON_NOT_STACKABLE',
        message:
          'Mã giảm giá này không được áp dụng đồng thời với sản phẩm đang có giảm giá trực tiếp.',
      });
    }

    if (dto.hasShopVoucher) {
      await this.recordValidationFailure(rateLimitKey);
      throw new BadRequestException({
        errorCode: 'COUPON_NOT_STACKABLE',
        message: 'Mã giảm giá này không thể kết hợp với voucher khác của Shop.',
      });
    }

    // 7. Check Minimum Order Amount
    if (coupon.minimumOrderAmount !== null) {
      const minOrder = Number(coupon.minimumOrderAmount);
      if (eligibleSubtotal < minOrder) {
        await this.recordValidationFailure(rateLimitKey);
        throw new BadRequestException({
          errorCode: 'MINIMUM_ORDER_NOT_MET',
          message: `Đơn hàng các sản phẩm áp dụng cần tối thiểu ${minOrder.toLocaleString(
            'vi-VN',
          )} ₫ để sử dụng mã này.`,
        });
      }
    }

    // 8. Calculate Discount Amount (Section 14 & 15)
    let calculatedDiscount = 0;
    const discountVal = Number(coupon.discountValue);

    if (coupon.discountType === DiscountType.PERCENTAGE) {
      calculatedDiscount = Math.round(eligibleSubtotal * (discountVal / 100));
      if (coupon.maximumDiscountAmount !== null) {
        const maxDiscount = Number(coupon.maximumDiscountAmount);
        calculatedDiscount = Math.min(calculatedDiscount, maxDiscount);
      }
    } else {
      // FIXED_AMOUNT
      calculatedDiscount = Math.min(discountVal, eligibleSubtotal);
    }

    // Check remaining budget cap
    if (coupon.budgetTotal !== null) {
      const remainingBudget = Math.max(
        0,
        Number(coupon.budgetTotal) - Number(coupon.budgetUsed),
      );
      calculatedDiscount = Math.min(calculatedDiscount, remainingBudget);
    }

    // Cap at eligible subtotal
    calculatedDiscount = Math.min(calculatedDiscount, eligibleSubtotal);

    // The checkout transaction checks the retained floor using the final
    // proportional voucher allocation and the actual attributed KOL commission.
    // Do not approve a clearance exception here or estimate a second allocation.

    // Reset failure counter on success
    await this.resetValidationFailure(rateLimitKey);

    // Kiểm tra cảnh báo hạn mức >= 80% để gửi thông báo (Section 34)
    const isNearUsage =
      coupon.usageLimitTotal !== null &&
      coupon.usageCount + 1 >= Math.floor(coupon.usageLimitTotal * 0.8);
    const isNearBudget =
      coupon.budgetTotal !== null &&
      Number(coupon.budgetUsed) + calculatedDiscount >=
        Number(coupon.budgetTotal) * 0.8;

    if (rateLimitKey && (isNearUsage || isNearBudget)) {
      this.createNotification(
        coupon.collaboratorId,
        'Cảnh báo: Mã giảm giá sắp hết hạn mức',
        `Mã "${coupon.displayCode}" đã đạt hơn 80% giới hạn sử dụng/ngân sách. Vui lòng theo dõi.`,
        'COUPON_QUOTA_ALERT',
        { couponId: coupon.id, code: coupon.displayCode },
      ).catch(() => {});
    }

    return {
      valid: true,
      couponId: coupon.id,
      code: coupon.displayCode,
      storeId: coupon.storeId,
      storeName: coupon.store.name,
      discountType: coupon.discountType,
      discountValue: discountVal,
      discountAmount: calculatedDiscount,
      eligibleSubtotal,
      eligibleProductIds,
      collaboratorId: coupon.collaboratorId,
      message: 'Áp dụng mã giảm giá thành công',
    };
  }

  private async validateKolCouponBounds(
    discountType: DiscountType,
    discountValue: number,
    minimumOrderAmount: number,
    maximumDiscountAmount: number,
    storeId: string, client: Prisma.TransactionClient = this.prisma,
  ) {
    const policy = await readStoreCommissionPolicy(client, storeId, client !== this.prisma);
    const maxVoucher = policy.maxVoucherRate;
    if (discountType === DiscountType.PERCENTAGE) {
      if (!Number.isFinite(discountValue) || discountValue < 3 || discountValue > maxVoucher) {
        throw new BadRequestException(
          `Voucher KOL phải từ 3% đến ${maxVoucher}% theo chính sách ngành.`,
        );
      }
      if (!Number.isFinite(maximumDiscountAmount) || maximumDiscountAmount <= 0) {
        throw new BadRequestException(
          'Voucher KOL theo % bắt buộc phải thiết lập mức giảm tối đa (VNĐ) > 0 để tránh lỗ.',
        );
      }
      return;
    }

    if (!Number.isFinite(discountValue) || discountValue < 10000) {
      throw new BadRequestException(
        'Voucher KOL giảm tiền cố định tối thiểu là 10.000 ₫.',
      );
    }
    if (!Number.isFinite(minimumOrderAmount) || minimumOrderAmount <= 0) {
      throw new BadRequestException(
        'Voucher giảm tiền cố định bắt buộc có Giá trị đơn tối thiểu > 0 để bảo vệ biên lợi nhuận.',
      );
    }
    const effectivePct = discountValue / minimumOrderAmount;
    if (effectivePct > maxVoucher / 100) {
      throw new BadRequestException(
        `Mức giảm cố định (${discountValue.toLocaleString('vi-VN')} ₫) không được vượt quá ${maxVoucher}% đơn tối thiểu (${minimumOrderAmount.toLocaleString('vi-VN')} ₫).`,
      );
    }
  }

  async adminApproveExceptionCoupon(
    couponId: string,
    adminId: string,
    approve: boolean,
    reason?: string,
  ) {
    const coupon = await this.prisma.coupon.findUnique({
      where: { id: couponId },
      include: { store: { select: { name: true } } },
    });
    if (!coupon || coupon.status === CouponStatus.DELETED) {
      throw new NotFoundException('Không tìm thấy mã giảm giá');
    }
    if (coupon.status !== CouponStatus.PENDING_ADMIN_APPROVAL) {
      throw new BadRequestException(
        'Chỉ có thể phê duyệt ngoại lệ cho voucher đang ở trạng thái PENDING_ADMIN_APPROVAL.',
      );
    }
    if (!approve) {
      const rejected = await this.updateCurrentCoupon(coupon, {
          status: CouponStatus.REJECTED,
          rejectedReason: reason?.trim() || 'System Manager từ chối mã ưu đãi.',
          approvedBy: adminId,
          approvedAt: new Date(),
      });
      await this.cacheService?.delPrefix?.('coupons:');
      return rejected;
    }
    if (!coupon.approvedBy || !coupon.approvedAt) {
      throw new BadRequestException('Shop phải thiết lập điều kiện trước khi gửi System Manager duyệt.');
    }
    await this.validateKolCouponBounds(coupon.discountType, Number(coupon.discountValue),
      Number(coupon.minimumOrderAmount || 0), Number(coupon.maximumDiscountAmount || 0), coupon.storeId);
    if (coupon.expiresAt && coupon.expiresAt <= new Date()) {
      throw new BadRequestException('Mã đã hết hạn, không thể duyệt.');
    }
    const updatedResult = await this.prisma.$transaction(async tx => {
      await this.checkCouponSlot(tx, coupon.collaboratorId, coupon.storeId, coupon.id);
      const activated = await this.updateCurrentCoupon(coupon, {
        status: CouponStatus.ACTIVE,
        approvedBy: adminId,
        approvedAt: new Date(),
        rejectedReason: null,
      }, tx);
      await tx.auditLog.create({ data: {
        userId: adminId, action: 'COUPON_APPROVED_BY_MANAGER',
        details: { couponId, storeId: coupon.storeId },
      } });
      return activated;
    });
    await this.createNotification(coupon.collaboratorId, 'Mã ưu đãi đã được duyệt',
      `Mã "${coupon.codeNormalized}" đã được System Manager duyệt.`,
      'COUPON_APPROVED', { couponId, storeId: coupon.storeId });
    await this.cacheService?.delPrefix?.('coupons:');
    return updatedResult;
  }

  @Cron(CronExpression.EVERY_DAY_AT_8AM)
  async notifyExpiringCoupons() {
    const now = new Date();
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const expiring = await this.prisma.coupon.findMany({
      where: {
        status: CouponStatus.ACTIVE,
        collaborator: { role: UserRole.COLLABORATOR },
        expiresAt: { gt: now, lte: tomorrow },
      },
      select: { id: true, collaboratorId: true, codeNormalized: true, expiresAt: true },
    });
    for (const coupon of expiring) {
      if (!coupon.collaboratorId || !coupon.expiresAt) continue;
      await this.createNotification(
        coupon.collaboratorId,
        'Mã ưu đãi KOL sắp hết hạn trong 24 giờ',
        `Mã "${coupon.codeNormalized}" sẽ hết hạn vào ${coupon.expiresAt.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}. Vui lòng thông báo cho người theo dõi hoặc liên hệ Shop gia hạn nếu cần.`,
        'COUPON_EXPIRING_SOON',
        { couponId: coupon.id },
      );
    }
  }
}
