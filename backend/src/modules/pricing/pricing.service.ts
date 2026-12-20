import { readStoreCommissionPolicy } from '../commissions/store-commission-policy';
import { assertConfiguredRetainedFloors } from './retained-floor.policy';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Prisma, UserRole } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { managedStoreWhere } from '../../common/policies/store-access.policy';
import { ProductsService } from '../products/products.service';
import {
  BatchCreatePricePromotionDto,
  CreatePricePromotionDto,
  ReviewPricePromotionDto,
  SetFloorPriceDto,
} from './dto/pricing.dto';
import {
  assertFloor,
  lockPricingProducts,
  reconcileProductPrice,
} from './pricing-policy';
import {
  calculateMinSafePrice,
  estimateMaxLossPerUnit,
} from './pricing-math';

@Injectable()
export class PricingService {
  private readonly logger = new Logger(PricingService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly products: ProductsService,
  ) {}

  private reviewer(role: UserRole) {
    return role === UserRole.SYSTEM_ADMIN || role === UserRole.SYSTEM_MANAGER;
  }
  private promotionBudget(value?: number): number {
    // The Shop form omits a budget; use the same bounded cap for single and batch requests.
    const budget = value ?? 1000000000000;
    if (!Number.isFinite(budget) || budget <= 0 || budget > 1000000000000)
      throw new BadRequestException('Ngân sách giảm giá phải lớn hơn 0 và không vượt 1.000.000.000.000đ.');
    return budget;
  }
  private async access(
    db: Prisma.TransactionClient | PrismaService,
    actorId: string,
    role: UserRole,
    productId: string,
  ) {
    if (!this.reviewer(role) && role !== UserRole.SHOP_MANAGER)
      throw new ForbiddenException('Không có quyền quản trị giá.');
    const product = await db.product.findFirst({
      where: {
        id: productId,
        isDeleted: false,
        deletedAt: null,
        ...(!this.reviewer(role) ? { store: managedStoreWhere(actorId) } : {}),
      },
      include: {
        variants: { where: { isActive: true } },
        store: { select: { ownerId: true } },
      },
    });
    if (!product)
      throw new NotFoundException(
        'Không tìm thấy sản phẩm trong phạm vi quản lý.',
      );
    return product;
  }

  catalog(actorId: string, role: UserRole) {
    if (!this.reviewer(role) && role !== UserRole.SHOP_MANAGER)
      throw new ForbiddenException();
    return this.prisma.product.findMany({
      where: {
        isDeleted: false,
        deletedAt: null,
        ...(!this.reviewer(role) ? { store: managedStoreWhere(actorId) } : {}),
      },
      include: {
        variants: { where: { isActive: true } },
        store: { select: { id: true, name: true, categoryName: true } },
      },
      orderBy: { title: 'asc' },
    });
  }

  async reviewCounts(role: UserRole) {
    if (!this.reviewer(role)) throw new ForbiddenException();
    const [moderation, catalog, promotions, reports] = await this.prisma.$transaction([
      this.prisma.product.count({ where: { isDeleted: false, deletedAt: null, moderationStatus: 'DRAFT' } }),
      this.prisma.product.findMany({
        where: { isDeleted: false, deletedAt: null, moderationStatus: 'APPROVED' },
        select: { floorPrice: true, variants: { where: { isActive: true }, select: { floorPrice: true } } },
      }),
      this.prisma.productPricePromotion.count({ where: { status: 'PENDING' } }),
      this.prisma.productReport.count({ where: { status: { in: ['PENDING', 'ESCALATED'] } } }),
    ]);
    // A variant inherits the product floor unless it has its own value.
    // Count products once, even when several active variants still need a floor.
    const pricing = catalog.filter(product => product.variants.length
      ? product.variants.some(variant => Number(variant.floorPrice ?? product.floorPrice ?? 0) <= 0)
      : Number(product.floorPrice ?? 0) <= 0).length;
    return { moderation, pricing, promotions, reports };
  }

  async list(actorId: string, role: UserRole) {
    if (!this.reviewer(role) && role !== UserRole.SHOP_MANAGER)
      throw new ForbiddenException();
    const rows = await this.prisma.productPricePromotion.findMany({
      where: this.reviewer(role) ? {} : { store: managedStoreWhere(actorId) },
      include: {
        product: { select: { id: true, title: true, categoryName: true, sku: true, imageUrl: true, floorPrice: true, listPrice: true, price: true } },
        variant: { select: { id: true, name: true, sku: true, imageUrl: true, floorPrice: true, listPrice: true, price: true } },
        store: { select: { id: true, name: true, categoryName: true, slug: true, logoUrl: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return Promise.all(rows.map(async (row) => {
      const industry=await readStoreCommissionPolicy(this.prisma,row.storeId);
      const voucher=industry.pricing.voucherPercent/100, commission=(industry.pricing.commissionPercent+industry.pricing.monthlyBonusPercent)/100;
      const floor = Number(row.variant?.floorPrice ?? row.product?.floorPrice ?? 0);
      const minSafePrice = calculateMinSafePrice(floor,voucher,commission);
      const proposed = Number(row.proposedPrice || 0);
      const isClearanceBelowSafeFloor = minSafePrice > 0 && proposed < minSafePrice;
      const maxLossPerUnit = isClearanceBelowSafeFloor
        ? estimateMaxLossPerUnit(proposed, floor,voucher,commission)
        : 0;
      return {
        ...row,
        minSafePrice,
        isClearanceBelowSafeFloor,
        maxLossPerUnit,
      };
    }));
  }

  async reviewHistory(scope: string, page: number) {
    const actions = scope === 'pricing' ? ['PRODUCT_MAP_CONFIGURED']
      : scope === 'promotions' ? ['PRICE_PROMOTION_APPROVED','PRICE_PROMOTION_REJECTED']
      : scope === 'reports' ? ['PRODUCT_REPORT_REVIEWED'] : [];
    if (!actions.length || !Number.isInteger(page) || page < 1 || page > 100000)
      throw new BadRequestException('Bộ lọc lịch sử không hợp lệ.');
    const logs = await this.prisma.auditLog.findMany({
      where: {action: {in: actions}}, orderBy: [{createdAt:'desc'},{id:'desc'}],
      skip: (page-1)*10, take:11,
      select:{id:true,createdAt:true,action:true,details:true,user:{select:{fullName:true}}}
    });
    const events=logs.slice(0,10).map(log=>({...log,details:(log.details??{}) as Prisma.JsonObject}));
    const promotionIds=events.map(e=>String(e.details.promotionId||'')).filter(id=>/^[a-f0-9-]{36}$/i.test(id));
    const promotions=promotionIds.length?await this.prisma.productPricePromotion.findMany({
      where:{id:{in:promotionIds}},select:{id:true,productId:true}
    }):[];
    const productId=(details:Prisma.JsonObject)=>String(details.productId??promotions.find(p=>p.id===details.promotionId)?.productId??'');
    const ids=events.map(e=>productId(e.details)).filter(id=>/^[a-f0-9-]{36}$/i.test(id));
    const products=ids.length?await this.prisma.product.findMany({
      where:{id:{in:ids}},select:{id:true,title:true,sku:true}
    }):[];
    return {hasMore:logs.length>10,items:events.map(({id,createdAt,action,details,user})=>({
      id,createdAt,actor:user?.fullName,action:details.decision??action,
      product:products.find(p=>p.id===productId(details)),reference:details.reportId??details.promotionId??details.productId,
      note:details.note??details.reason,previousFloor:details.previousFloor,floorPrice:details.floorPrice,variants:details.variants
    }))};
  }

  async setFloor(
    actorId: string,
    role: UserRole,
    productId: string,
    dto: SetFloorPriceDto,
  ) {
    if (!this.reviewer(role))
      throw new ForbiddenException(
        'Chỉ chuyên viên vận hành hoặc Admin được cấu hình MAP.',
      );
    const result = await this.prisma.$transaction(async (tx) => {
      await lockPricingProducts(tx, [productId]);
      const product = await this.access(tx, actorId, role, productId);
      const base = product.listPrice ?? product.price;
      assertFloor(base, dto.floorPrice, 'Giá niêm yết');
      const variants = new Map(
        (dto.variants || []).map((item) => [item.variantId, item.floorPrice]),
      );
      if (!product.variants.length)
        assertFloor(product.price, dto.floorPrice, 'Giá bán hiện tại');
      for (const variant of product.variants)
        assertFloor(
          variant.price ?? product.price,
          variants.get(variant.id) ?? variant.floorPrice ?? dto.floorPrice,
          `Giá bán SKU ${variant.sku}`,
        );
      if (
        variants.size !== (dto.variants || []).length ||
        [...variants.keys()].some(
          (id) => !product.variants.some((variant) => variant.id === id),
        )
      )
        throw new BadRequestException(
          'Danh sách giá sàn phân loại không hợp lệ.',
        );
      for (const variant of product.variants)
        assertFloor(
          variant.listPrice ?? variant.price ?? base,
          variants.get(variant.id) ?? variant.floorPrice ?? dto.floorPrice,
          `SKU ${variant.sku}`,
        );
      const planned = await tx.productPricePromotion.findMany({
        where: { productId, status: { in: ['APPROVED', 'ACTIVE'] } },
      });
      for (const promotion of planned) {
        const targets = promotion.variantId
          ? product.variants.filter(
              (variant) => variant.id === promotion.variantId,
            )
          : product.variants;
        if (!targets.length)
          assertFloor(promotion.proposedPrice, dto.floorPrice);
        for (const variant of targets)
          assertFloor(
            promotion.proposedPrice,
            variants.get(variant.id) ?? variant.floorPrice ?? dto.floorPrice,
            `Khuyến mãi SKU ${variant.sku}`,
          );
      }
      const updated = await tx.product.update({
        where: { id: productId },
        data: { floorPrice: dto.floorPrice, listPrice: base },
      });
      for (const [id, floorPrice] of variants) {
        const variant = product.variants.find((item) => item.id === id)!;
        await tx.productVariant.update({
          where: { id },
          data: {
            floorPrice,
            listPrice: variant.listPrice ?? variant.price ?? base,
          },
        });
      }
      await tx.auditLog.create({
        data: {
          userId: actorId,
          action: 'PRODUCT_MAP_CONFIGURED',
          details: {
            productId,
            previousFloor: product.floorPrice?.toString() ?? null,
            floorPrice: dto.floorPrice,
            variants: (dto.variants || []).map((item) => ({
              variantId: item.variantId,
              floorPrice: item.floorPrice,
            })),
            reason: dto.reason,
          },
        },
      });
      await assertConfiguredRetainedFloors(tx, product.storeId, { productIds: [productId] });
      return updated;
    });
    await this.products.invalidateLandingCache(productId);
    return result;
  }

  private async validatePrice(
    product: Awaited<ReturnType<PricingService['access']>>,
    dto: { variantId?: string | null; proposedPrice: Prisma.Decimal | number },
    tx:Prisma.TransactionClient,
  ) {
    const industry=await readStoreCommissionPolicy(tx,product.storeId);
    const voucher=industry.pricing.voucherPercent/100, commission=(industry.pricing.commissionPercent+industry.pricing.monthlyBonusPercent)/100;
    const targets = dto.variantId
      ? product.variants.filter((variant) => variant.id === dto.variantId)
      : product.variants;
    if (dto.variantId && !targets.length)
      throw new BadRequestException(
        'Phân loại không thuộc sản phẩm hoặc đã ngừng bán.',
      );
    const proposedNum = Number(dto.proposedPrice);
    let isClearanceBelowSafeFloor = false;
    let maxMinSafePrice = 0;
    let maxLossPerUnit = 0;

    if (!targets.length) {
      if (product.floorPrice == null)
        throw new BadRequestException(
          'Sản phẩm chưa có giá sàn được phê duyệt.',
        );
      if (
        new Prisma.Decimal(dto.proposedPrice).gte(
          product.listPrice ?? product.price,
        )
      )
        throw new BadRequestException(
          'Giá khuyến mãi phải thấp hơn giá niêm yết.',
        );
      const floorNum = Number(product.floorPrice);
      maxMinSafePrice = calculateMinSafePrice(floorNum,voucher,commission);
      if (proposedNum < maxMinSafePrice) {
        isClearanceBelowSafeFloor = true;
        maxLossPerUnit = estimateMaxLossPerUnit(proposedNum, floorNum,voucher,commission);
      }
    }
    for (const variant of targets) {
      const floor = variant.floorPrice ?? product.floorPrice;
      if (floor == null)
        throw new BadRequestException(`SKU ${variant.sku} chưa có giá sàn.`);
      if (
        new Prisma.Decimal(dto.proposedPrice).gte(
          variant.listPrice ??
            variant.price ??
            product.listPrice ??
            product.price,
        )
      )
        throw new BadRequestException(
          `Giá khuyến mãi SKU ${variant.sku} phải thấp hơn giá niêm yết.`,
        );
      const floorNum = Number(floor);
      const safePrice = calculateMinSafePrice(floorNum,voucher,commission);
      if (safePrice > maxMinSafePrice) maxMinSafePrice = safePrice;
      if (proposedNum < safePrice) {
        isClearanceBelowSafeFloor = true;
        maxLossPerUnit = Math.max(
          maxLossPerUnit,
          estimateMaxLossPerUnit(proposedNum, floorNum,voucher,commission),
        );
      }
    }
    return {
      isClearanceBelowSafeFloor,
      minSafePrice: maxMinSafePrice,
      maxLossPerUnit,
    };
  }

  async batchCreate(actorId: string, role: UserRole, dto: BatchCreatePricePromotionDto) {
    if (role !== UserRole.SHOP_MANAGER)
      throw new ForbiddenException('Shop Manager gửi yêu cầu, bộ phận vận hành phê duyệt.');
    if (!dto.items || dto.items.length === 0)
      throw new BadRequestException('Danh sách sản phẩm giảm giá không được rỗng.');
    const now = new Date();
    if (
      dto.endsAt <= dto.startsAt ||
      dto.endsAt <= now ||
      dto.startsAt.getTime() < now.getTime() - 60000 ||
      dto.endsAt.getTime() - dto.startsAt.getTime() > 366 * 86400000
    )
      throw new BadRequestException('Thời gian khuyến mãi không hợp lệ hoặc quá 366 ngày.');

    const uniqueProductIds: string[] = Array.from(new Set(dto.items.map((i) => i.productId)));
    const effectiveBudget = this.promotionBudget(dto.budgetTotal);
    const budgetPerItem = Math.max(1, Math.round(effectiveBudget / dto.items.length));

    return this.prisma.$transaction(async (tx) => {
      await lockPricingProducts(tx, uniqueProductIds);
      const createdPromotions: any[] = [];

      for (const item of dto.items) {
        const product = await this.access(tx, actorId, role, item.productId);
        if (product.moderationStatus !== 'APPROVED' || !product.isActive)
          throw new BadRequestException(`Sản phẩm "${product.title}" chưa được duyệt hoặc đang ngừng bán.`);

        await this.validatePrice(product, {
          variantId: item.variantId,
          proposedPrice: item.proposedPrice,
        },tx);

        const promotion = await tx.productPricePromotion.create({
          data: {
            storeId: product.storeId,
            productId: item.productId,
            variantId: item.variantId || null,
            requestedById: actorId,
            proposedPrice: item.proposedPrice,
            startsAt: dto.startsAt,
            endsAt: dto.endsAt,
            budgetTotal: budgetPerItem,
            reason: dto.reason,
            status: 'PENDING',
          },
        });
        createdPromotions.push(promotion);
      }

      await tx.auditLog.create({
        data: {
          userId: actorId,
          action: 'BATCH_PRICE_PROMOTIONS_REQUESTED',
          details: {
            itemCount: dto.items.length,
            productIds: uniqueProductIds.join(','),
            budgetTotal: effectiveBudget,
            startsAt: dto.startsAt,
            endsAt: dto.endsAt,
            reason: dto.reason,
          },
        },
      });

      return {
        count: createdPromotions.length,
        promotions: createdPromotions,
      };
    });
  }

  async create(actorId: string, role: UserRole, dto: CreatePricePromotionDto) {
    if (role !== UserRole.SHOP_MANAGER)
      throw new ForbiddenException(
        'Shop Manager gửi yêu cầu, bộ phận vận hành phê duyệt.',
      );
    const now = new Date();
    if (
      dto.endsAt <= dto.startsAt ||
      dto.endsAt <= now ||
      dto.startsAt.getTime() < now.getTime() - 60000 ||
      dto.endsAt.getTime() - dto.startsAt.getTime() > 366 * 86400000
    )
      throw new BadRequestException(
        'Thời gian khuyến mãi không hợp lệ hoặc quá 366 ngày.',
      );
    const budgetTotal = this.promotionBudget(dto.budgetTotal);
    return this.prisma.$transaction(async (tx) => {
      await lockPricingProducts(tx, [dto.productId]);
      const product = await this.access(tx, actorId, role, dto.productId);
      if (product.moderationStatus !== 'APPROVED' || !product.isActive)
        throw new BadRequestException(
          'Chỉ gửi khuyến mãi cho sản phẩm đang bán đã kiểm duyệt.',
        );
      await this.validatePrice(product, dto,tx);
      const promotion = await tx.productPricePromotion.create({
        data: {
          storeId: product.storeId,
          productId: product.id,
          variantId: dto.variantId,
          requestedById: actorId,
          proposedPrice: dto.proposedPrice,
          startsAt: dto.startsAt,
          endsAt: dto.endsAt,
          budgetTotal,
          reason: dto.reason.trim(),
        },
      });
      await tx.auditLog.create({
        data: {
          userId: actorId,
          action: 'PRICE_PROMOTION_REQUESTED',
          details: { promotionId: promotion.id, productId: product.id },
        },
      });
      const reviewers = await tx.user.findMany({
        where: {
          role: { in: ['SYSTEM_ADMIN', 'SYSTEM_MANAGER'] },
          isActive: true,
          isDeleted: false,
        },
        select: { id: true },
      });
      if (reviewers.length)
        await tx.notification.createMany({
          data: reviewers.map((user) => ({
            userId: user.id,
            type: 'PRICE_PROMOTION_PENDING',
            title: 'Yêu cầu khuyến mãi cần duyệt',
            message: `Shop đề nghị giảm giá ${product.title}.`,
            data: { promotionId: promotion.id, link: '/admin/pricing' },
          })),
        });
      return promotion;
    });
  }

  async review(
    actorId: string,
    role: UserRole,
    id: string,
    dto: ReviewPricePromotionDto,
  ) {
    if (!this.reviewer(role))
      throw new ForbiddenException(
        'Chỉ bộ phận vận hành được phê duyệt khuyến mãi.',
      );
    const initial = await this.prisma.productPricePromotion.findUnique({
      where: { id },
    });
    if (!initial) throw new NotFoundException();
    const result = await this.prisma.$transaction(async (tx) => {
      await lockPricingProducts(tx, [initial.productId]);
      const promotion = await tx.productPricePromotion.findUniqueOrThrow({
        where: { id },
      });
      if (promotion.requestedById === actorId)
        throw new ForbiddenException('Người gửi không được tự duyệt yêu cầu.');
      if (promotion.status !== 'PENDING')
        throw new ConflictException('Yêu cầu đã được xử lý.');
      const product = await this.access(tx, actorId, role, promotion.productId);
      if (dto.approve) {
        if (promotion.endsAt <= new Date())
          throw new BadRequestException(
            'Khoảng thời gian đề xuất đã kết thúc.',
          );
        const priceCheck = await this.validatePrice(product, promotion,tx);
        if (
          priceCheck.isClearanceBelowSafeFloor &&
          role !== UserRole.SYSTEM_ADMIN
        ) {
          throw new ForbiddenException(
            'Khuyến mãi xả hàng dưới giá sàn an toàn bắt buộc phải do SYSTEM_ADMIN phê duyệt.',
          );
        }
        const overlap = await tx.productPricePromotion.count({
          where: {
            productId: promotion.productId,
            status: { in: ['APPROVED', 'ACTIVE'] },
            startsAt: { lt: promotion.endsAt },
            endsAt: { gt: promotion.startsAt },
            ...(promotion.variantId
              ? {
                  OR: [{ variantId: null }, { variantId: promotion.variantId }],
                }
              : {}),
          },
        });
        if (overlap)
          throw new ConflictException(
            'Có khuyến mãi đã duyệt trùng thời gian và sản phẩm/phân loại.',
          );
      }
      await tx.productPricePromotion.update({
        where: { id },
        data: {
          status: dto.approve ? 'APPROVED' : 'REJECTED',
          reviewedById: actorId,
          reviewedAt: new Date(),
          reviewNote: dto.note.trim(),
        },
      });
      if (dto.approve) await reconcileProductPrice(tx, promotion.productId);
      await tx.auditLog.create({
        data: {
          userId: actorId,
          action: dto.approve
            ? 'PRICE_PROMOTION_APPROVED'
            : 'PRICE_PROMOTION_REJECTED',
          details: { promotionId: id, note: dto.note },
        },
      });
      await tx.notification.create({
        data: {
          userId: promotion.requestedById,
          type: 'PRICE_PROMOTION_REVIEWED',
          title: dto.approve
            ? 'Khuyến mãi đã được duyệt'
            : 'Khuyến mãi bị từ chối',
          message: dto.note,
          data: { promotionId: id, link: '/merchant/pricing' },
        },
      });
      return tx.productPricePromotion.findUniqueOrThrow({ where: { id } });
    });
    await this.products.invalidateLandingCache(initial.productId);
    return result;
  }

  async cancel(actorId: string, role: UserRole, id: string) {
    const initial = await this.prisma.productPricePromotion.findUnique({
      where: { id },
    });
    if (!initial) throw new NotFoundException();
    const result = await this.prisma.$transaction(async (tx) => {
      await lockPricingProducts(tx, [initial.productId]);
      await this.access(tx, actorId, role, initial.productId);
      const promotion = await tx.productPricePromotion.findUniqueOrThrow({
        where: { id },
      });
      if (!['PENDING', 'APPROVED', 'ACTIVE'].includes(promotion.status))
        throw new ConflictException('Khuyến mãi đã kết thúc.');
      const updated = await tx.productPricePromotion.update({
        where: { id },
        data: { status: 'CANCELLED', finishedAt: new Date() },
      });
      await reconcileProductPrice(tx, initial.productId);
      await tx.auditLog.create({
        data: {
          userId: actorId,
          action: 'PRICE_PROMOTION_CANCELLED',
          details: { promotionId: id },
        },
      });
      return updated;
    });
    await this.products.invalidateLandingCache(initial.productId);
    return result;
  }

  @Cron('*/30 * * * * *')
  async reconcileDue() {
    const ids = await this.prisma.productPricePromotion.findMany({
      where: { status: { in: ['APPROVED', 'ACTIVE'] } },
      distinct: ['productId'],
      select: { productId: true },
    });
    for (const { productId } of ids) {
      try {
        await this.prisma.$transaction(
          (tx) => reconcileProductPrice(tx, productId),
          { timeout: 15000 },
        );
        await this.products.invalidateLandingCache(productId);
      } catch {
        this.logger.warn(
          `Could not reconcile price for product ${productId}; transaction rolled back.`,
        );
      }
    }
  }
}
