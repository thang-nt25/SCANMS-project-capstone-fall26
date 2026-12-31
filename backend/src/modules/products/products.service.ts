import { isUUID } from 'class-validator';
import { assertLabelSubmission, reviewProductLabel } from './product-label-verification';
import { assertCategory, checkCategory, previewCategory, type CategoryCheckDto } from './product-category-check';
import { readStoreCommissionPolicy } from '../commissions/store-commission-policy';
import { appliedProductPolicy, productPolicyAttributes } from './applied-product-commission';
import { ProductEntryPolicyService } from './product-entry-policy.service';
import { cleanProductEntryAttributes, isProductEntryMetadata, publicVariantAttributes } from './product-entry-attributes';
import { readCommissionSettings } from '../commissions/commission-settings';
import { assertConfiguredRetainedFloors } from '../pricing/retained-floor.policy';
import { assertCataloguePriceEdit, assertFloor, lockPricingProducts } from '../pricing/pricing-policy';
import { calculateMinSafePrice } from '../pricing/pricing-math';
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
  InternalServerErrorException,
  HttpException,
  HttpStatus,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import { ConfigService } from '@nestjs/config';
import { CacheService, NOOP_CACHE_SERVICE } from '../../core/cache/cache.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { UpdateProductEditorDto } from './dto/update-product-editor.dto';
import { QueryProductsDto } from './dto/query-products.dto';
import { ModerateProductReviewDto } from './dto/moderate-product-review.dto';
import { UpdateVariantSamplePolicyDto } from './dto/update-variant-sample-policy.dto';
import { SyncProductVariantsDto } from './dto/sync-product-variants.dto';
import { TrackAnalyticsEventDto } from './dto/track-event.dto';
import { ProductLandingResponseDto } from './dto/landing-page-response.dto';
import {
  UserRole,
  ReviewStatus,
  ProductModerationStatus,
  Prisma,
} from '@prisma/client';
import { verifyOpaqueVisitorToken } from '../referral-links/utils/short-code.generator';
import { publicReturnPolicy } from '../stores/store-policy.util';
import { assertProductPackageComplete, PACKAGE_FIELDS, validateProductPackage } from './product-package';
import { productVariantFields } from './product-variant-fields';
import * as crypto from 'crypto';
import { catalogRankingQuery, type CatalogRankingRow } from './utils/catalog-ranking.query';
import { catalogCountQuery, catalogSuggestionsQuery, type CatalogSuggestionRow } from './utils/catalog-query';
import { ReviewReplyDto, ReviewReportDto, ResolveReviewReportDto } from './dto/review-actions.dto';
import { reviewContentIssue } from './review-content-policy';
import { maskReviewProfanity } from '../../common/utils/review-profanity';
import { assertProductIdentity } from './product-identity.policy';
import { ProductSemanticMatcher } from './product-semantic-matcher.service';
import { QueryProductIdentityDto } from './dto/query-product-identity.dto';
import { managedStoreWhere } from '../../common/policies/store-access.policy';
import { assertProductGalleryLimit } from './product-media.policy';

@Injectable()
export class ProductsService {
  private static readonly PRODUCT_EVIDENCE_MARKER = 'SCANMS_PRODUCT_EVIDENCE:';
  /**
   * Danh sách tên miền lưu trữ media được sàn SCANMS cho phép (Chống SSRF / URL độc hại)
   */
  private static readonly ALLOWED_HOST_DOMAINS = [
    'scanms.vn',
    'cdn.scanms.vn',
    'cloudinary.com',
    'res.cloudinary.com',
    'youtube.com',
    'www.youtube.com',
    'youtu.be',
    'tiktok.com',
    'www.tiktok.com',
    'v.douyin.com',
    'vimeo.com',
    'player.vimeo.com',
    'supabase.co',
    'storage.googleapis.com',
    'amazonaws.com',
    'unsplash.com',
    'images.unsplash.com',
    'plus.unsplash.com',
  ];

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly cacheService: CacheService = NOOP_CACHE_SERVICE,
    @Optional() private readonly semanticMatcher?: ProductSemanticMatcher,
    @Optional() private readonly entryPolicy?: ProductEntryPolicyService,
  ) {}

  public async invalidateMarketplaceCache(): Promise<void> {
    try {
      await Promise.all([
        this.cacheService?.delPrefix?.('marketplace:products:'),
        this.cacheService?.delPrefix?.('products:shop:top:'),
        this.cacheService?.del?.('marketplace:categories'),
        this.cacheService?.del?.('marketplace:stores:list'),
      ]);
    } catch {
      // safe fallback in unit test environments
    }
  }

  public async invalidateLandingCache(productId?: string): Promise<void> {
    try {
      await Promise.all([
        this.cacheService?.delPrefix?.(
          productId ? `landing:v2:${productId}:` : 'landing:v2:',
        ),
        this.invalidateMarketplaceCache(),
      ]);
    } catch {
      // safe fallback in unit test environments
    }
  }

  private async getUserStoreId(userId?: string): Promise<string | null> {
    if (!userId || !this.prisma?.user?.findUnique) return null;
    try {
      const user = await this.prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, storeId: true },
      });
      return user?.storeId ?? null;
    } catch {
      return null;
    }
  }

  private async canUserManageStore(
    userId: string,
    storeId: string,
    storeOwnerId?: string,
  ): Promise<boolean> {
    if (storeOwnerId && storeOwnerId === userId) return true;
    const userStoreId = await this.getUserStoreId(userId);
    return userStoreId === storeId;
  }

  private async assertPrivateEvidenceStore(input: {originProofImages?:string[];labelProofImages?:string[]}, storeId:string, db?:Prisma.TransactionClient) {
    const ids = [...(input.originProofImages || []), ...(input.labelProofImages || [])]
      .map(url => /^\/api\/products\/evidence\/images\/([0-9a-f-]{36})$/i.exec(url)?.[1]).filter((id):id is string => Boolean(id));
    const uniqueIds = [...new Set(ids)];
    if (!uniqueIds.length) return;
    const files = await (db || this.prisma).mediaAsset.findMany({where:{id:{in:uniqueIds},storeId,isDeleted:false,
      caption:{startsWith:'SCANMS_PRODUCT_EVIDENCE:UPLOAD:'}},select:{id:true}});
    if (files.length !== uniqueIds.length) throw new ForbiddenException('Ảnh minh chứng không thuộc cửa hàng này.');
  }

  private buildProductEvidenceRows(
    input: {
      originProofLinks?: string[];
      originProofImages?: string[];
      labelProofLinks?: string[];
      labelProofImages?: string[];
    },
    storeId: string,
    productId: string,
    replaceKinds?: string[],
  ) {
    const groups = [
      {
        kind: 'ORIGIN_LINK',
        title: 'Minh chứng nguồn gốc · Link',
        values: input.originProofLinks,
      },
      {
        kind: 'ORIGIN_IMAGE',
        title: 'Minh chứng nguồn gốc · Ảnh',
        values: input.originProofImages,
      },
      {
        kind: 'LABEL_LINK',
        title: 'Minh chứng nhãn mác · Link',
        values: input.labelProofLinks,
      },
      {
        kind: 'LABEL_IMAGE',
        title: 'Minh chứng nhãn mác · Ảnh',
        values: input.labelProofImages,
      },
    ];
    return groups
      .filter(
        (group) =>
          group.values !== undefined &&
          (!replaceKinds || replaceKinds.includes(group.kind)),
      )
      .flatMap((group) =>
        (group.values || [])
          .map((url) => ({
            storeId,
            productId,
            title: group.title,
            assetType: 'COPYWRITE_TEXT' as const,
            caption: `${ProductsService.PRODUCT_EVIDENCE_MARKER}${group.kind}`,
            urlOrContent: url.trim(),
            status: 'PENDING' as const,
          }))
          .filter((item) => item.urlOrContent),
      );
  }

  private isCategoryVerticalCompatible(cat1: string, cat2: string): boolean {
    const c1 = cat1.trim().toLowerCase();
    const c2 = cat2.trim().toLowerCase();
    if (c1 === c2) return true;
    if (c1.includes(c2) || c2.includes(c1)) return true;

    const verticalKeywords = [
      ['mỹ phẩm', 'skincare', 'chăm sóc da', 'làm đẹp', 'son', 'serum', 'cosmetic'],
      ['thời trang', 'may mặc', 'quần', 'áo', 'apparel', 'activewear', 'thể thao'],
      ['thực phẩm', 'dinh dưỡng', 'sức khỏe', 'thảo mộc', 'nutrition', 'health'],
      ['gia dụng', 'đồ bếp', 'thiết bị', 'living', 'smart'],
      ['điện tử', 'công nghệ', 'phụ kiện', 'tech'],
    ];

    for (const group of verticalKeywords) {
      const m1 = group.some((k) => c1.includes(k));
      const m2 = group.some((k) => c2.includes(k));
      if (m1 && m2) return true;
    }

    return false;
  }

  private assertProductSubmissionComplete(dto: CreateProductDto): void {
    assertLabelSubmission(dto,dto.variants||[]);
    assertProductGalleryLimit(dto.subImages);
    validateProductPackage(dto);
    const issues: string[] = [];
    const requiredText: Array<[string | undefined, string]> = [
      [dto.sku, 'Mã SKU sản phẩm'],
      [dto.title, 'Tên sản phẩm'],
      [dto.categoryName, 'Danh mục sản phẩm'],
      [dto.imageUrl, 'Ảnh chính sản phẩm'],
      [dto.description, 'Mô tả chi tiết sản phẩm'],
      [dto.origin, 'Xuất xứ sản phẩm'],
      [dto.labelInfo, 'Thông tin nhãn mác, cảnh báo và hướng dẫn sử dụng'],
    ];
    for (const [value, label] of requiredText) {
      if (typeof value !== 'string' || !value.trim()) issues.push(label);
    }
    if (/mỹ phẩm|chăm sóc|trang điểm|sức khỏe/i.test(dto.categoryName || '') && !dto.ingredients?.trim()) {
      issues.push('Thành phần sản phẩm');
    }

    if (!Number.isFinite(dto.price) || dto.price <= 0) {
      issues.push('Giá bán sản phẩm phải lớn hơn 0');
    }
    if (!Number.isInteger(dto.stockQuantity) || dto.stockQuantity < 0) {
      issues.push('Số lượng tồn kho phải là số nguyên từ 0 trở lên');
    }
    if (
      dto.sampleEnabled &&
      (!Number.isInteger(dto.sampleQuota) || Number(dto.sampleQuota) <= 0)
    ) {
      issues.push(
        'Nếu bật cấp sản phẩm mẫu, tổng suất mẫu phải là số nguyên lớn hơn 0',
      );
    }

    const hasAnyEvidence = [
      ...(dto.originProofLinks || []),
      ...(dto.originProofImages || []),
      ...(dto.labelProofLinks || []),
      ...(dto.labelProofImages || []),
    ].some((item) => typeof item === 'string' && item.trim());
    if (!hasAnyEvidence)
      issues.push('Minh chứng sản phẩm: thêm ít nhất một link hoặc ảnh (hóa đơn VAT, giấy công bố hoặc nhãn mác)');

    const variants = dto.variants || [];
    for (const variant of variants) {
      const source = variant.attributes?.labelReadImage;
      if (source && !(dto.labelProofImages || []).includes(source))
        issues.push('Ảnh nguồn đọc nhãn phải có trong minh chứng nhãn sản phẩm.');
    }

    const expectedFields = productVariantFields(dto.categoryName);
    for (const [index, variant] of variants.entries()) {
      if (!expectedFields.some(([key]) => variant.attributes?.[key]?.trim())) {
        issues.push(`Phân loại ${index + 1}: nhập ít nhất một thuộc tính phù hợp danh mục`);
      }
      if (!variant.name?.trim())
        issues.push(`Phân loại ${index + 1}: thiếu tên hiển thị`);
      if (!variant.sku?.trim())
        issues.push(`Phân loại ${index + 1}: thiếu mã SKU`);
      if (!variant.imageUrl?.trim())
        issues.push(`Phân loại ${index + 1}: thiếu ảnh riêng`);
      if (!Number.isFinite(variant.price) || Number(variant.price) <= 0) {
        issues.push(`Phân loại ${index + 1}: giá bán phải lớn hơn 0`);
      }
      if (
        !Number.isInteger(variant.stockQuantity) ||
        variant.stockQuantity < 0
      ) {
        issues.push(
          `Phân loại ${index + 1}: tồn kho phải là số nguyên từ 0 trở lên`,
        );
      }
    }

    if (issues.length) {
      throw new BadRequestException(
        `Hoàn thiện thông tin bắt buộc trước khi gửi duyệt:\n${issues.map((issue) => `• ${issue}`).join('\n')}`,
      );
    }
  }

  private attachProductEvidence<T extends { id: string }>(
    product: T,
    evidence: Array<{ caption: string | null; urlOrContent: string }> = [],
  ) {
    const evidenceUrls = (kind: string) =>
      evidence
        .filter(
          (item) =>
            item.caption ===
            `${ProductsService.PRODUCT_EVIDENCE_MARKER}${kind}`,
        )
        .map((item) => item.urlOrContent);
    return {
      ...product,
      originProofLinks: evidenceUrls('ORIGIN_LINK'),
      originProofImages: evidenceUrls('ORIGIN_IMAGE'),
      labelProofLinks: evidenceUrls('LABEL_LINK'),
      labelProofImages: evidenceUrls('LABEL_IMAGE'),
    };
  }

  private async loadProductEvidence(productIds: string[], db?: Prisma.TransactionClient) {
    const byProduct = new Map<
      string,
      Array<{ caption: string | null; urlOrContent: string }>
    >();
    if (!productIds.length) return byProduct;
    const rows = await (db || this.prisma).mediaAsset.findMany({
      where: {
        productId: { in: productIds },
        assetType: 'COPYWRITE_TEXT',
        caption: { startsWith: ProductsService.PRODUCT_EVIDENCE_MARKER },
        isDeleted: false,
      },
      select: { productId: true, caption: true, urlOrContent: true },
      orderBy: { createdAt: 'asc' },
    });
    for (const row of rows) {
      if (!row.productId) continue;
      const entries = byProduct.get(row.productId) || [];
      entries.push({ caption: row.caption, urlOrContent: row.urlOrContent });
      byProduct.set(row.productId, entries);
    }
    return byProduct;
  }

  /**
   * Danh sách sản phẩm (Hỗ trợ phân trang, tìm kiếm, lọc danh mục)
   * Luôn tuân thủ nguyên tắc: chỉ lấy sản phẩm CHƯA XÓA (isDeleted: false)
   */
  async findAll(
    query: QueryProductsDto,
    viewer?: { id: string; role: UserRole },
  ) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const skip = (page - 1) * limit;

    const managingShop = viewer?.role === UserRole.SHOP_MANAGER && query.scope !== 'chat-share';
    const isTopProductsQuery = !managingShop && !query.scope && !query.search?.trim() && !query.category && page === 1 && limit <= 10;
    const prodCacheKey = `products:shop:top:${viewer?.id || ''}:${query.storeId || ''}:${limit}`;
    if (isTopProductsQuery && this.cacheService?.get) {
      const cached = await this.cacheService.get(prodCacheKey);
      if (cached) return cached;
    }

    const UUID_REGEX =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    if (query.storeId && !UUID_REGEX.test(query.storeId)) {
      return {
        data: [],
        total: 0,
        page,
        limit,
        totalPages: 0,
      };
    }

    const where: any = {
      isDeleted: false,
    };

    let shopManagerStoreClause: any = null;
    if (viewer?.role === UserRole.SHOP_MANAGER) {
      const viewerStoreId = await this.getUserStoreId(viewer.id);
      shopManagerStoreClause = viewerStoreId
        ? { OR: [{ ownerId: viewer.id }, { id: viewerStoreId }] }
        : { ownerId: viewer.id };
    }

    if (query.storeId) {
      where.storeId = query.storeId;
      if (viewer?.role !== UserRole.SHOP_MANAGER) {
        where.isActive = true;
      }
      // Shop owners manage drafts even before the storefront opens for sales.
      where.store = {
        isDeleted: false,
        ...(!managingShop && { isActive: true }),
        ...(shopManagerStoreClause || {}),
        ...(viewer?.role === UserRole.COLLABORATOR
          ? { isVerified: true, onboardingStatus: 'VERIFIED' }
          : {}),
      };
      if (viewer?.role === UserRole.COLLABORATOR) {
        where.moderationStatus = ProductModerationStatus.APPROVED;
      }
    } else if (viewer?.role === UserRole.SHOP_MANAGER) {
      where.store = {
        ...(shopManagerStoreClause || { ownerId: viewer.id }),
        isDeleted: false,
        ...(!managingShop && { isActive: true }),
      };
    } else if (viewer?.role === UserRole.COLLABORATOR) {
      where.isActive = true;
      where.moderationStatus = ProductModerationStatus.APPROVED;
      where.store = {
        isDeleted: false,
        isActive: true,
        isVerified: true,
        onboardingStatus: 'VERIFIED',
      };
    }

    if (query.scope === 'chat-share') {
      where.isActive = true;
      where.moderationStatus = ProductModerationStatus.APPROVED;
    }

    if (query.category) {
      where.categoryName = {
        contains: query.category,
        mode: 'insensitive',
      };
    }

    if (query.search) {
      where.OR = [
        { title: { contains: query.search, mode: 'insensitive' } },
        { sku: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [total, items] = await Promise.all([
      this.prisma.product.count({ where }),
      this.prisma.product.findMany({
        where,
        skip,
        take: limit,
        include: {
          store: {
            select: {
              id: true,
              name: true,
              slug: true,
              defaultCommissionRate: true, categoryName:true,
            },
          },
          mediaAssets: {
            where: { isDeleted: false, assetType: 'IMAGE' },
            select: { id: true, urlOrContent: true },
          },
          variants: {
            where: { isActive: true },
            select: {
              id: true,
              sku: true,
              name: true,
              attributes: true,
              imageUrl: true,
              price: true,
              stockQuantity: true,
              isActive: true,
              sampleEnabled: true,
              sampleQuota: true,
              sampleGrantedCount: true,
            },
            orderBy: { createdAt: 'asc' },
          },
          _count: {
            select: { mediaAssets: { where: { isDeleted: false } } },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const canViewEvidence =
      viewer?.role === UserRole.SHOP_MANAGER ||
      viewer?.role === UserRole.SYSTEM_MANAGER ||
      viewer?.role === UserRole.SYSTEM_ADMIN;
    const evidenceByProduct = canViewEvidence
      ? await this.loadProductEvidence(items.map((product) => product.id))
      : new Map<
          string,
          Array<{ caption: string | null; urlOrContent: string }>
        >();

    const industryPolicies=new Map<string,ReturnType<typeof readStoreCommissionPolicy>>();
    await Promise.all(items.map(async product=>{
      if(!industryPolicies.has(product.storeId))industryPolicies.set(product.storeId,readStoreCommissionPolicy(this.prisma,product.store));
      const policy=await industryPolicies.get(product.storeId)!;
      product.customCommissionRate=new Prisma.Decimal(policy.categoryPolicy?policy.baseRate:appliedProductPolicy(productPolicyAttributes(product))?.baseRate??policy.baseRate);
    }));
    const finalProductsResult = {
      items: canViewEvidence
        ? items.map((product) =>
            this.attachProductEvidence(
              product,
              evidenceByProduct.get(product.id),
            ),
          )
        : items.map(product => ({...product,variants:product.variants.map(variant => ({...variant,attributes:publicVariantAttributes(variant.attributes as Record<string,unknown>)}))})),
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
    if (isTopProductsQuery && this.cacheService?.set) {
      await this.cacheService.set(prodCacheKey, finalProductsResult, 30);
    }
    return finalProductsResult;
  }

  /**
   * Xem chi tiết một sản phẩm kèm kho Media của sản phẩm đó
   */
  async findOne(id: string, viewer?: { id: string; role: UserRole }) {
    const canViewEvidence =
      viewer?.role === UserRole.SHOP_MANAGER ||
      viewer?.role === UserRole.SYSTEM_MANAGER ||
      viewer?.role === UserRole.SYSTEM_ADMIN;
    const product = await this.prisma.product.findFirst({
      where: {
        id,
        isDeleted: false,
        ...(viewer?.role === UserRole.SHOP_MANAGER
          ? { store: managedStoreWhere(viewer.id) }
          : {}),
        ...(viewer?.role === UserRole.COLLABORATOR
          ? {
              isActive: true,
              moderationStatus: ProductModerationStatus.APPROVED,
              store: {
                isDeleted: false,
                isActive: true,
                isVerified: true,
                onboardingStatus: 'VERIFIED',
                storeCollaborators: {
                  some: { collaboratorId: viewer.id, status: 'APPROVED' },
                },
              },
            }
          : {}),
      },
      include: {
        store: {
          select: {
            id: true,
            name: true,
            slug: true,
            defaultCommissionRate: true, categoryName:true,
            attributionWindowDays: true,
          },
        },
        mediaAssets: {
          where: { isDeleted: false, OR: [{caption:null},{caption:{not:{startsWith:ProductsService.PRODUCT_EVIDENCE_MARKER}}}] },
        },
        productReviews: {
          where: { isApproved: true },
          take: 10,
          orderBy: { createdAt: 'desc' },
        },
        variants: canViewEvidence
          ? {
              where: { isActive: true },
              select: {
                id: true,
                name: true,
                sku: true,
                attributes: true,
                price: true,
                floorPrice: true,
                imageUrl: true,
                stockQuantity: true,
              },
              orderBy: { createdAt: 'asc' },
            }
          : false,
      },
    });

    if (!product || product.isDeleted) {
      throw new NotFoundException('Sản phẩm không tồn tại');
    }

    const policy=await readStoreCommissionPolicy(this.prisma,product.store);
    product.customCommissionRate = new Prisma.Decimal(policy.categoryPolicy?policy.baseRate:appliedProductPolicy(productPolicyAttributes(product as any))?.baseRate??policy.baseRate);
    product.productReviews = (product.productReviews || []).map(review => ({ ...review, comment: maskReviewProfanity(review.comment || '') }));
    if (!canViewEvidence) return product;
    const evidenceByProduct = await this.loadProductEvidence([product.id]);
    return this.attachProductEvidence(
      product,
      evidenceByProduct.get(product.id),
    );
  }

  /**
   * Marketplace công khai cho khách xem danh sách sản phẩm an toàn với bộ lọc thực tế
   */
  async getCartPhotos(input: string) {
    const ids = typeof input === 'string' ? input.split(',') : [];
    if (!ids.length || ids.length > 40 || ids.some(id => !isUUID(id))) {
      throw new BadRequestException('Danh sách sản phẩm không hợp lệ.');
    }
    const items = await this.prisma.product.findMany({
      where: {
        id: { in: ids }, isDeleted: false, isActive: true,
        moderationStatus: ProductModerationStatus.APPROVED,
        store: {
          isDeleted: false, isActive: true, isVerified: true, onboardingStatus: 'VERIFIED',
          owner: { isActive: true, isDeleted: false },
        },
      },
      select: {
        id: true, imageUrl: true,
        variants: { where: { isActive: true }, select: { id: true, imageUrl: true } },
      },
    });
    return { items };
  }

  async findPublicMarketplace(
    queryOrSearch?:
      | string
      | {
          search?: string;
          category?: string;
          storeId?: string;
          minPrice?: number;
          maxPrice?: number;
          sortBy?: string;
          page?: number;
          limit?: number;
        },
    pageArg = 1,
    limitArg = 24,
    includeCommission = false,
  ) {
    let search = '';
    let category: string | undefined;
    let storeId: string | undefined;
    let minPrice: number | undefined;
    let maxPrice: number | undefined;
    let sortBy = '';
    let page = pageArg;
    let limit = limitArg;

    if (typeof queryOrSearch === 'object' && queryOrSearch !== null) {
      search = queryOrSearch.search || '';
      category = queryOrSearch.category;
      storeId = queryOrSearch.storeId;
      minPrice = queryOrSearch.minPrice;
      maxPrice = queryOrSearch.maxPrice;
      sortBy = queryOrSearch.sortBy || '';
      page = queryOrSearch.page || 1;
      limit = queryOrSearch.limit || 24;
    } else if (typeof queryOrSearch === 'string') {
      search = queryOrSearch;
    }

    if (typeof search !== 'string') throw new BadRequestException('Từ khóa tìm kiếm không hợp lệ');
    search = search.trim().replace(/\s+/g, ' ').slice(0, 80);
    sortBy ||= search ? 'relevance' : 'newest';
    const safePage = Number.isFinite(Number(page)) ? Math.max(1, Math.floor(Number(page) || 1)) : 1;
    const safeLimit = Math.min(48, Math.max(1, Math.floor(Number(limit) || 24)));

    const where: any = {
      isDeleted: false,
      isActive: true,
      moderationStatus: ProductModerationStatus.APPROVED,
      store: {
        isDeleted: false,
        isActive: true,
        isVerified: true,
        onboardingStatus: 'VERIFIED',
        owner: { isActive: true, isDeleted: false },
      },
    };

    if (category && category !== 'all') {
      where.categoryName = { equals: category.trim(), mode: 'insensitive' };
    }

    if (storeId && storeId !== 'all') {
      where.storeId = storeId.trim();
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      where.price = {};
      if (minPrice !== undefined && !isNaN(minPrice))
        where.price.gte = minPrice;
      if (maxPrice !== undefined && !isNaN(maxPrice))
        where.price.lte = maxPrice;
    }

    const options = { search, category, storeId, minPrice, maxPrice, sortBy, page: safePage, limit: safeLimit };
    const cacheKey = `marketplace:products:catalog:v3:${JSON.stringify(options)}:${includeCommission ? '1' : '0'}`;
    const cached = this.cacheService?.get ? await this.cacheService.get<any>(cacheKey) : null;
    if (cached) return cached;

    const [total, ranked] = await Promise.all([
      search ? this.prisma.$queryRaw<{ total: bigint }[]>(catalogCountQuery(options)).then(rows => Number(rows[0]?.total || 0))
        : this.prisma.product.count({ where }),
      this.prisma.$queryRaw<CatalogRankingRow[]>(catalogRankingQuery({
        search, category, storeId, minPrice, maxPrice, sortBy, page: safePage, limit: safeLimit,
      })),
    ]);
    const items = ranked.length ? await this.prisma.product.findMany({
        where: { ...where, id: { in: ranked.map((row) => row.id) } },
        select: {
          id: true,
          sku: true,
          title: true,
          description: true,
          categoryName: true,
          imageUrl: true,
          price: true,
          originalPrice: true,
          ...(includeCommission ? { customCommissionRate: true } : {}),
          stockQuantity: true,
          listPrice: true,
          createdAt: true,
          variants: {
            where: { isActive: true },
            select: {
              id: true,
              sku: true,
              name: true,
              imageUrl: true,
              price: true,
              listPrice: true,
              stockQuantity: true,
              isActive: true,
            },
            orderBy: { createdAt: 'asc' },
          },
          store: {
            select: {
              id: true,
              name: true,
              slug: true,
              logoUrl: true,
              isVerified: true,
              ...(includeCommission ? { defaultCommissionRate: true } : {}),
            },
          },
          mediaAssets: {
            where: { assetType: 'IMAGE' },
            take: 4,
            select: {
              id: true,
              urlOrContent: true,
            },
          },
        },
      }) : [];
    const itemsById = new Map(items.map((item) => [item.id, item]));

    const response = {
      items: ranked.flatMap((row) => {
        const item = itemsById.get(row.id);
        return item ? [{ ...item, soldCount: Number(row.soldCount), viewCount: Number(row.viewCount), rating: row.rating == null ? null : Math.round(Number(row.rating) * 10) / 10, reviewCount: Number(row.reviewCount ?? 0), matchKind: row.matchKind || 'direct' }] : [];
      }),
      pagination: {
        total,
        page: safePage,
        limit: safeLimit,
        totalPages: Math.ceil(total / safeLimit),
      },
    };
    await this.cacheService?.set?.(cacheKey, response, 45); // TTL 45s
    return response;
  }

  /**
   * Lấy danh sách danh mục sản phẩm thực tế trên Marketplace
   */
  async getSearchSuggestions(search: string) {
    if (typeof search !== 'string') throw new BadRequestException('Từ khóa tìm kiếm không hợp lệ');
    const query = search.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (query.length < 2) return [];

    const cacheKey = `marketplace:suggest:${query.toLowerCase()}`;
    const cached = this.cacheService?.get ? await this.cacheService.get<any[]>(cacheKey) : null;
    if (cached) return cached;

    const products = await this.prisma.$queryRaw<CatalogSuggestionRow[]>(catalogSuggestionsQuery(query));
    const result = products.map(product => ({ ...product, price: Number(product.price) }));
    await this.cacheService?.set?.(cacheKey, result, 300); // 5 minutes
    return result;
  }

  async getPublicCategories() {
    const cached = this.cacheService?.get ? await this.cacheService.get<{ name: string; count: number }[]>('marketplace:categories') : null;
    if (cached) return cached;

    const groups = await this.prisma.product.groupBy({
      by: ['categoryName'],
      where: {
        isDeleted: false,
        isActive: true,
        moderationStatus: ProductModerationStatus.APPROVED,
        categoryName: { not: null },
        store: {
          isDeleted: false,
          isActive: true,
          isVerified: true,
          onboardingStatus: 'VERIFIED',
          owner: { isActive: true },
        },
      },
      _count: { id: true },
    });

    const result = groups
      .filter((g) => g.categoryName && g.categoryName.trim())
      .map((g) => ({
        name: g.categoryName!.trim(),
        count: g._count.id,
      }))
      .sort((a, b) => b.count - a.count);

    await this.cacheService?.set?.('marketplace:categories', result, 300); // 5 minutes
    return result;
  }

  /**
   * Lấy danh sách các gian hàng đối tác đang có sản phẩm kinh doanh
   */
  async getPublicStores() {
    const cached = this.cacheService?.get ? await this.cacheService.get<any[]>('marketplace:stores:list') : null;
    if (cached) return cached;

    const stores = await this.prisma.store.findMany({
      where: {
        isDeleted: false,
        isActive: true,
        isVerified: true,
        onboardingStatus: 'VERIFIED',
        owner: { isActive: true },
        products: {
          some: {
            isDeleted: false,
            isActive: true,
            moderationStatus: ProductModerationStatus.APPROVED,
          },
        },
      },
      select: {
        id: true,
        name: true,
        slug: true,
        logoUrl: true,
        isVerified: true,
        _count: {
          select: {
            products: {
              where: {
                isDeleted: false,
                isActive: true,
                moderationStatus: ProductModerationStatus.APPROVED,
              },
            },
          },
        },
      },
      orderBy: { name: 'asc' },
    });
    return stores;
  }

  /**
   * Danh sách đánh giá chờ kiểm duyệt (Dành cho Shop Manager hoặc Admin)
   */
  async listReviewsForModeration(userId: string, role: UserRole, page = 0) {
    if (!Number.isSafeInteger(page) || page < 0 || page > 100000) throw new BadRequestException("Số trang không hợp lệ");
    if (![UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN].includes(role as any)) throw new ForbiddenException('Không có quyền xem quản lý đánh giá');
    const where: any = {};
    if (role === UserRole.SHOP_MANAGER) {
      where.product = { store: { ownerId: userId, isDeleted: false } };
    }
    const include = { product: { select: { id: true, title: true, sku: true, storeId: true, imageUrl: true } }, order: { select: { id: true, status: true, customer: { select: { avatarUrl: true } } } } } as const;
    const [recent, openReports] = await Promise.all([
    this.prisma.productReview.findMany({
      where,
      include,
      orderBy: [{ isApproved: 'asc' }, { createdAt: 'desc' }, { id: 'desc' }],
      skip: page ? (page - 1) * 100 : 0,
      take: 100,
    }),
    // Keep old reported reviews reachable even when newer reviews fill the list.
    page ? [] : this.prisma.$queryRaw<{ reviewId: string }[]>(Prisma.sql`
      SELECT latest.review_id AS "reviewId" FROM (
        SELECT DISTINCT ON (a.details->>'reviewId') a.details->>'reviewId' AS review_id, a.action
        FROM audit_logs a JOIN product_reviews r ON r.id::text = a.details->>'reviewId'
        JOIN products p ON p.id = r.product_id JOIN stores s ON s.id = p.store_id
        WHERE a.action IN ('PRODUCT_REVIEW_REPORTED', 'PRODUCT_REVIEW_REPORT_RESOLVED')
          ${role === UserRole.SHOP_MANAGER ? Prisma.sql`AND s.owner_id::text = ${userId} AND s.is_deleted = false` : Prisma.empty}
        ORDER BY a.details->>'reviewId', a.created_at DESC, a.id DESC
      ) latest WHERE latest.action = 'PRODUCT_REVIEW_REPORTED'`),
    ]);
    const reported = openReports.length ? await this.prisma.productReview.findMany({ where: { ...where, id: { in: openReports.map(row => row.reviewId) } }, include }) : [];
    const reviews = [...new Map([...reported, ...recent].map(review => [review.id, review])).values()];
    const events = reviews.length ? await this.prisma.auditLog.findMany({
      where: { action: { in: ['PRODUCT_REVIEW_REPORTED', 'PRODUCT_REVIEW_REPORT_RESOLVED', 'PRODUCT_REVIEW_REPLY'] },
        OR: reviews.map(review => ({ details: { path: ['reviewId'], equals: review.id } })) },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    }) : [];
    return reviews.map(review => {
      const related = events.filter(event => (event.details as any)?.reviewId === review.id);
      const reports = related.filter(event => event.action === 'PRODUCT_REVIEW_REPORTED');
      const resolution = related.find(event => event.action === 'PRODUCT_REVIEW_REPORT_RESOLVED');
      const reply = related.find(event => event.action === 'PRODUCT_REVIEW_REPLY');
      return { ...review, comment: maskReviewProfanity(review.comment || ''), reply: reply ? { comment: maskReviewProfanity(String((reply.details as any).comment || '')), createdAt: reply.createdAt } : null,
        reports: reports.map(event => ({ id: event.id, createdAt: event.createdAt, ...(event.details as any),
          resolved: Boolean(resolution && resolution.createdAt >= event.createdAt) })),
        resolution: resolution ? resolution.details : null };
    });
  }

  private async ownedReview(userId: string, reviewId: string) {
    const review = await this.prisma.productReview.findUnique({ where: { id: reviewId }, include: { product: { include: { store: true } } } });
    if (!review) throw new NotFoundException('Không tìm thấy đánh giá');
    const canManage = await this.canUserManageStore(userId, review.product.store.id, review.product.store.ownerId);
    if (!canManage) throw new ForbiddenException('Bạn không quản lý gian hàng này');
    return review;
  }

  async replyToReview(userId: string, reviewId: string, dto: ReviewReplyDto) {
    const review = await this.ownedReview(userId, reviewId);
    if (!review.isApproved) throw new BadRequestException('Chỉ trả lời đánh giá đang công khai');
    if (reviewContentIssue(dto.comment)) throw new BadRequestException('Phản hồi chứa nội dung cần kiểm tra. Vui lòng dùng lời lẽ lịch sự, không đưa thông tin cá nhân.');
    await this.prisma.auditLog.create({ data: { userId, action: 'PRODUCT_REVIEW_REPLY', details: { reviewId, productId: review.productId, comment: dto.comment.trim() } } });
    await this.invalidateLandingCache(review.productId);
    return { message: 'Đã đăng phản hồi của Shop' };
  }

  async reportReview(userId: string, reviewId: string, dto: ReviewReportDto) {
    const review = await this.ownedReview(userId, reviewId);
    const history = await this.prisma.auditLog.findMany({ where: { action: { in: ['PRODUCT_REVIEW_REPORTED', 'PRODUCT_REVIEW_REPORT_RESOLVED'] },
      details: { path: ['reviewId'], equals: reviewId } }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1 });
    if (history[0]?.action === 'PRODUCT_REVIEW_REPORTED') throw new BadRequestException('Báo cáo trước đang chờ sàn xử lý');
    // A report never changes status/isApproved or the product rating.
    await this.prisma.$transaction(async tx => {
      const report = await tx.auditLog.create({ data: { userId, action: 'PRODUCT_REVIEW_REPORTED',
        details: { reviewId, productId: review.productId, reason: dto.reason, details: dto.details, evidence: dto.evidence || [], images: dto.images || [], videos: dto.videos || [] } } });
      const staff = await tx.user.findMany({ where: { role: { in: [UserRole.SYSTEM_ADMIN, UserRole.SYSTEM_MANAGER] }, isActive: true, isDeleted: false }, select: { id: true } });
      if (staff.length) await tx.notification.createMany({ data: staff.map(person => ({
        userId: person.id, type: 'PRODUCT_REVIEW_REPORTED', title: 'Báo cáo đánh giá cần xử lý',
        message: `Shop đã báo cáo một đánh giá về sản phẩm “${review.product.title}”. Mở để xem nội dung và bằng chứng.`,
        data: { reviewId, productId: review.productId, reportId: report.id },
      })) });
    });
    return { message: 'Đã gửi báo cáo tới sàn. Đánh giá vẫn hiển thị trong khi chờ xử lý.' };
  }

  async resolveReviewReport(userId: string, role: UserRole, reviewId: string, dto: ResolveReviewReportDto) {
    if (![UserRole.SYSTEM_ADMIN, UserRole.SYSTEM_MANAGER].includes(role as any)) throw new ForbiddenException('Chỉ sàn được xử lý báo cáo');
    if (!dto.reason?.trim() || dto.reason.trim().length < 10) throw new BadRequestException('Cần lý do và căn cứ xử lý ít nhất 10 ký tự');
    if (!['KEEP', 'HIDE'].includes(dto.decision)) throw new BadRequestException('Quyết định không hợp lệ');
    const review = await this.prisma.productReview.findUnique({ where: { id: reviewId } });
    if (!review) throw new NotFoundException('Không tìm thấy đánh giá');
    await this.prisma.$transaction(async tx => {
      await tx.productReview.update({ where: { id: reviewId }, data: { status: dto.decision === 'KEEP' ? ReviewStatus.APPROVED : ReviewStatus.HIDDEN,
        isApproved: dto.decision === 'KEEP', reviewedBy: userId, reviewedAt: new Date(), rejectionReason: dto.decision === 'HIDE' ? dto.reason : null } });
      await tx.auditLog.create({ data: { userId, action: 'PRODUCT_REVIEW_REPORT_RESOLVED', details: { reviewId, productId: review.productId,
        decision: dto.decision, reason: dto.reason, previousStatus: review.status } } });
    });
    await this.invalidateLandingCache(review.productId);
    return { message: dto.decision === 'KEEP' ? 'Đã giữ đánh giá và kết thúc xử lý' : 'Đã ẩn nội dung vi phạm và lưu quyết định' };
  }

  async listReviewModerationHistory(page: number) {
    if (!Number.isSafeInteger(page) || page < 1 || page > 100_000) {
      throw new BadRequestException('Số trang không hợp lệ');
    }
    const pageSize = 20;
    const logs = await this.prisma.auditLog.findMany({
      where: { action: { in: [
        'PRODUCT_REVIEW_APPROVED',
        'PRODUCT_REVIEW_HIDDEN',
        'PRODUCT_REVIEW_REJECTED',
        'PRODUCT_REVIEW_REPORT_RESOLVED',
      ] } },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * pageSize,
      take: pageSize + 1,
      select: { id: true, action: true, createdAt: true, details: true, user: { select: { fullName: true, avatarUrl: true } } },
    });
    const events = logs.slice(0, pageSize).map(log => {
      const details = (log.details ?? {}) as Record<string, unknown>;
      const productId = typeof details.productId === 'string' &&
        /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(details.productId)
        ? details.productId : null;
      return {
        id: log.id,
        action: log.action,
        createdAt: log.createdAt,
        actorAvatar: log.user?.avatarUrl,
        actorName: log.user?.fullName ?? null,
        productId,
        reviewId: typeof details.reviewId === 'string' ? details.reviewId : null,
        decision: typeof details.decision === 'string' ? details.decision : null,
        previousStatus: typeof details.previousStatus === 'string' ? details.previousStatus : null,
        reason: typeof details.reason === 'string' ? details.reason : null,
      };
    });
    const productIds = [...new Set(events.flatMap(event => event.productId ? [event.productId] : []))];
    const products = productIds.length ? await this.prisma.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, title: true, imageUrl: true, sku: true, store: { select: { name: true } } },
    }) : [];
    const productDetails = new Map(products.map(product => [product.id, product]));
    const reviewIds = [...new Set(events.flatMap(event => event.reviewId && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(event.reviewId) ? [event.reviewId] : []))];
    const reviews = reviewIds.length ? await this.prisma.productReview.findMany({
      where: { id: { in: reviewIds } },
      select: { id: true, customerName: true, rating: true, comment: true, createdAt: true, order: { select: { customer: { select: { avatarUrl: true } } } } },
    }) : [];
    const reviewDetails = new Map(reviews.map(review => [review.id, review]));
    return {
      items: events.map(event => ({
        ...event,
        productTitle: event.productId ? productDetails.get(event.productId)?.title ?? null : null,
        productImageUrl: event.productId ? productDetails.get(event.productId)?.imageUrl ?? null : null,
        productSku: event.productId ? productDetails.get(event.productId)?.sku ?? null : null,
        storeName: event.productId ? productDetails.get(event.productId)?.store?.name ?? null : null,
        review: event.reviewId ? reviewDetails.get(event.reviewId) ?? null : null,
      })),
      hasMore: logs.length > pageSize,
    };
  }

  /**
   * Sàn kiểm duyệt đánh giá; Shop không có quyền quyết định hiển thị.
   */
  async moderateReview(
    userId: string,
    role: UserRole,
    reviewId: string,
    dto: ModerateProductReviewDto,
  ) {
    if (![UserRole.SYSTEM_ADMIN, UserRole.SYSTEM_MANAGER].includes(role as any)) {
      throw new ForbiddenException('Shop chỉ được trả lời hoặc báo cáo; quyền kiểm duyệt thuộc sàn');
    }
    const review = await this.prisma.productReview.findUnique({
      where: { id: reviewId },
      include: { product: { include: { store: true } } },
    });

    if (!review) throw new NotFoundException('Không tìm thấy đánh giá');
    let targetStatus: ReviewStatus = ReviewStatus.APPROVED;
    if (dto.status) {
      targetStatus = dto.status;
    } else if (dto.approved !== undefined) {
      targetStatus = dto.approved
        ? ReviewStatus.APPROVED
        : ReviewStatus.REJECTED;
    }
    const isApproved = targetStatus === ReviewStatus.APPROVED;
    const rejectionReason =
      targetStatus === ReviewStatus.REJECTED ||
      targetStatus === ReviewStatus.HIDDEN
        ? dto.reason || null
        : null;
    if (!isApproved && (!dto.reason || dto.reason.trim().length < 10)) throw new BadRequestException('Sàn cần ghi lý do kiểm duyệt ít nhất 10 ký tự');

    const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.productReview.update({
        where: { id: reviewId },
        data: {
          status: targetStatus,
          isApproved,
          reviewedBy: userId,
          reviewedAt: new Date(),
          rejectionReason,
        },
      });
      await tx.auditLog.create({
        data: {
          userId,
          action: isApproved
            ? 'PRODUCT_REVIEW_APPROVED'
            : targetStatus === ReviewStatus.HIDDEN
              ? 'PRODUCT_REVIEW_HIDDEN'
              : 'PRODUCT_REVIEW_REJECTED',
          details: {
            reviewId,
            productId: review.productId,
            previousStatus: review.status,
            previousApproved: review.isApproved,
            status: targetStatus,
            isApproved,
            reason: rejectionReason,
          },
        },
      });
      return result;
    });

    await this.invalidateLandingCache(review.productId);
    return {
      message: isApproved
        ? 'Đã duyệt và công khai đánh giá'
        : targetStatus === ReviewStatus.HIDDEN
          ? 'Đã tạm ẩn đánh giá'
          : 'Đã từ chối đánh giá',
      review: updated,
    };
  }

  /**
   * Tạo sản phẩm mới (Dành cho Chủ Shop hoặc Quản trị viên/Vận hành sàn)
   */
  private productAlerts(product: {
    moderationStatus:string; price:unknown; floorPrice:unknown;
    variants:Array<{price:unknown;floorPrice:unknown;sku:string|null}>;
  }, category:string, proof:boolean, approvedBefore:boolean) {
    const reasons:string[]=[];
    if(product.moderationStatus==='REJECTED')return reasons;
    if(product.moderationStatus==='DRAFT' && approvedBefore)reasons.push('Chỉnh sửa sau duyệt · Cần duyệt lại');
    if(Number(product.price)<Number(product.floorPrice))reasons.push('Giá bán dưới giá sàn');
    for(const item of product.variants) {
      if(Number(item.price??product.price)<Number(item.floorPrice??product.floorPrice))
        reasons.push('Giá dưới sàn · '+(item.sku||'Phân loại'));
    }
    if(category==='BLOCK'||category==='REVIEW')reasons.push(category==='BLOCK'?'Sai ngành hàng':'Cần xác minh ngành hàng');
    if(!proof)reasons.push('Thiếu minh chứng nguồn gốc hoặc nhãn sản phẩm');
    return reasons;
  }

  async reviewAlert(userId:string,productId:string,action:string,rawNote:string,version:string){
    const note=typeof rawNote==='string'?rawNote.trim():'';
    if(!['CORRECT','HIDE','DONE'].includes(action)||note.length<3||note.length>500)
      throw new BadRequestException('Chọn thao tác và nhập lý do từ 3 đến 500 ký tự.');
    await this.prisma.$transaction(async tx=>{
      await lockPricingProducts(tx,[productId]);
      const p=await tx.product.findFirst({where:{id:productId,isDeleted:false},include:{
        store:{select:{ownerId:true,categoryName:true}},variants:{where:{isActive:true}}
      }});
      if(!p)throw new NotFoundException('Không tìm thấy sản phẩm.');
      const previous=await tx.auditLog.findFirst({
        where:{action:'PRODUCT_ALERT_REVIEW',details:{path:['productId'],equals:productId}},
        select:{id:true},orderBy:{createdAt:'desc'}
      });
      if(p.updatedAt.toISOString()+'|'+(previous?.id??'')!==version)throw new ConflictException('Sản phẩm đã thay đổi. Hãy tải lại.');
      const prior=await tx.auditLog.findFirst({where:{action:'PRODUCT_MODERATION_APPROVED',details:{path:['productId'],equals:productId}}});
      const evidence=await this.loadProductEvidence([productId],tx);
      const reasons=this.productAlerts(p,checkCategory(p.store.categoryName??'',p).status,!!evidence.get(productId)?.some(e=>!!e.urlOrContent?.trim()),!!prior);
      if(!reasons.length)throw new ConflictException('Không còn cảnh báo tự động.');
      if(action==='HIDE'){
        if(!p.isActive||p.moderationStatus!=='APPROVED')throw new ConflictException('Sản phẩm không đang hiển thị.');
        await tx.product.update({where:{id:productId},data:{isActive:false}});
      }
      if(action!=='DONE')await tx.notification.create({data:{userId:p.store.ownerId,type:'PRODUCT_REPORT_SHOP_ACTION',
        title:action==='HIDE'?'Sản phẩm tạm ngừng hiển thị':'Yêu cầu chỉnh sửa sản phẩm',
        message:p.title+' · '+note,data:{productId,actionUrl:'/merchant/products'}}});
      await tx.auditLog.create({data:{userId,action:'PRODUCT_ALERT_REVIEW',details:{productId,action,note,version:p.updatedAt.toISOString(),reasons}}});
    });
    if(action==='HIDE')await this.invalidateMarketplaceCache();
    return {success:true};
  }

  async listProductsForModeration(status = 'DRAFT') {
    const validStatuses = ['DRAFT', 'APPROVED', 'REJECTED', 'ALL'];
    const normalizedStatus = validStatuses.includes(status.toUpperCase())
      ? status.toUpperCase()
      : 'DRAFT';
    const items = await this.prisma.product.findMany({
      where: {
        isDeleted: false,
        ...(normalizedStatus === 'ALL'
          ? {}
          : { moderationStatus: normalizedStatus as ProductModerationStatus }),
      },
      include: {
        reports:{where:{status:{in:["PENDING","ESCALATED"]}},select:{id:true,reason:true}},
        store: {
          select: {
            id: true,
            name: true,
            slug: true,
            logoUrl: true,
            ownerId: true,
            categoryName: true,
            owner: { select: { id: true, fullName: true, email: true } },
          },
        },
        mediaAssets: {
          where: { isDeleted: false, assetType: 'IMAGE' },
          select: { id: true, urlOrContent: true, title: true },
          orderBy: { createdAt: 'asc' },
        },
        variants: {
          where: { isActive: true },
          select: {
            id: true,
            name: true,
            sku: true,
            attributes: true,
            price: true,
            listPrice: true,
            floorPrice: true,
            imageUrl: true,
            stockQuantity: true,
          },
          orderBy: { createdAt: 'asc' },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    });
    const evidenceByProduct = await this.loadProductEvidence(
      items.map((product) => product.id),
    );
    const approved = new Set((await this.prisma.$queryRaw<{id:string}[]>
      `SELECT DISTINCT details->>'productId' AS id FROM audit_logs WHERE action='PRODUCT_MODERATION_APPROVED'`).map(row=>row.id));
    const history=new Map<string,Array<{id:string;action:string;note:string;version:string;at:Date;by:string|null}>>();
    const logs=await this.prisma.auditLog.findMany({where:{action:'PRODUCT_ALERT_REVIEW'},orderBy:{createdAt:'desc'},select:{id:true,details:true,createdAt:true,user:{select:{fullName:true}}}});
    for(const log of logs){
      const d=log.details as {productId:string;action:string;note:string;version:string};
      if(!d?.productId)continue;
      const list=history.get(d.productId)??[];
      list.push({id:log.id,action:d.action,note:d.note,version:d.version,at:log.createdAt,by:log.user?.fullName??null});
      history.set(d.productId,list);
    }
    const policies=new Map<string,ReturnType<typeof readStoreCommissionPolicy>>();
    return {
      items: await Promise.all(items.map(async product=>{
        const key=product.store.categoryName??'';
        if(!policies.has(key)) policies.set(key,readStoreCommissionPolicy(this.prisma,product.store));
        const {pricing}=await policies.get(key)!;
        const categoryCheck=checkCategory(key,product);
        const proof=evidenceByProduct.get(product.id);
        const alertHistory=history.get(product.id)??[];
        const reasons=this.productAlerts(product,categoryCheck.status,!!proof?.some(e=>!!e.urlOrContent?.trim()),approved.has(product.id));
        const last=alertHistory[0];
        const alerts=last?.action==='DONE'&&last.version===product.updatedAt.toISOString()?[]:reasons;
        return {...this.attachProductEvidence(product,proof),pricing,categoryCheck,alerts,alertHistory,alertVersion:product.updatedAt.toISOString()+'|'+(last?.id??'')};
      })),
      total: items.length,
    };
  }

  checkProductCategory(dto:CategoryCheckDto,role:UserRole) {
    return previewCategory(dto,role===UserRole.SHOP_MANAGER?undefined:this.semanticMatcher);
  }

  async productVerificationHistory(productId:string) {
    return this.prisma.auditLog.findMany({where:{action:{in:['PRODUCT_MODERATION_APPROVED','PRODUCT_MODERATION_REJECTED']},details:{path:['productId'],equals:productId}},orderBy:[{createdAt:'desc'},{id:'desc'}],take:30,select:{createdAt:true,details:true,user:{select:{fullName:true}}}});
  }

  async moderateProduct(
    userId: string,
    productId: string,
    dto: { status: 'APPROVED' | 'REJECTED'; reason?: string; verification?:Array<{field:string;result:string;note:string}> },
  ) {
    const updated = await this.prisma.$transaction(async (tx) => {
      await lockPricingProducts(tx, [productId]);
      const product = await tx.product.findFirst({
        where: { id: productId, isDeleted: false },
        include: {
          variants:{where:{isActive:true}},
          store: { select: { id: true, name: true, ownerId: true, categoryName:true } },
        },
      });
      if (!product) throw new NotFoundException('Không tìm thấy sản phẩm');
      if (product.createdById === userId || product.submittedById === userId) {
        throw new ForbiddenException(
          'Người tạo hoặc gửi hồ sơ không được tự duyệt sản phẩm. Vui lòng chuyển cho người kiểm duyệt độc lập.',
        );
      }
      if (product.moderationStatus !== ProductModerationStatus.DRAFT) {
        throw new ConflictException(
          'Chỉ sản phẩm đang chờ kiểm duyệt mới được xử lý.',
        );
      }
      const reason = dto.reason?.trim() || null;
      if (dto.status === 'REJECTED' && (!reason || reason.length < 3)) {
        throw new BadRequestException(
          'Vui lòng ghi rõ lý do từ chối (ít nhất 3 ký tự).',
        );
      }

      if (dto.status === 'APPROVED') {
        assertCategory(product.store?.categoryName,product);
        assertProductPackageComplete(product);
      }
      const verification=dto.status==='APPROVED'?reviewProductLabel(product,dto.verification||[]):dto.verification?.length?reviewProductLabel(product,dto.verification):null;
      const reviewedAt = new Date();
      const result = await tx.product.update({
        where: { id: productId },
        data: {
          moderationStatus: dto.status,
          moderationReason: dto.status === 'REJECTED' ? reason : null,
          moderatedAt: reviewedAt,
          moderatedById: userId,
          isActive: dto.status === 'APPROVED',
        },
      });
      await tx.notification.create({
        data: {
          userId: product.store.ownerId,
          title:
            dto.status === 'APPROVED'
              ? 'Sản phẩm đã được duyệt'
              : 'Sản phẩm cần chỉnh sửa',
          message:
            dto.status === 'APPROVED'
              ? 'Sản phẩm "' +
                product.title +
                '" đã được SCANMS phê duyệt và có thể hiển thị trên hệ thống.'
              : 'Sản phẩm "' +
                product.title +
                '" chưa được duyệt. Lý do: ' +
                reason,
          type:
            dto.status === 'APPROVED' ? 'PRODUCT_APPROVED' : 'PRODUCT_REJECTED',
          data: { productId, storeId: product.store.id, status: dto.status },
        },
      });
      await tx.auditLog.create({
        data: {
          userId,
          action:
            dto.status === 'APPROVED'
              ? 'PRODUCT_MODERATION_APPROVED'
              : 'PRODUCT_MODERATION_REJECTED',
          details: {
            productId,
            storeId: product.store.id,
            verification:verification as any,
            reviewedAt:reviewedAt.toISOString(),
            reviewerId:userId,
            previousStatus: product.moderationStatus,
            status: dto.status,
            reason,
          },
        },
      });
      return result;
    });

    await this.invalidateLandingCache(productId);
    return {
      message:
        dto.status === 'APPROVED'
          ? 'Đã phê duyệt và công khai sản phẩm.'
          : 'Đã từ chối sản phẩm và gửi lý do cho Shop.',
      product: updated,
    };
  }

  async internalCatalogue(userId: string, role: UserRole, query: {storeId?: string; search?: string; page?: number}) {
    if (![UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN].includes(role as any))
      throw new ForbiddenException('Không có quyền truy cập danh mục nội bộ.');
    const targetId = query.storeId || (role === UserRole.SHOP_MANAGER ? await this.getUserStoreId(userId) : undefined);
    if (!targetId) throw new BadRequestException('Cần chọn cửa hàng nhận sản phẩm.');
    const store = await this.prisma.store.findFirst({
      where: {id: targetId, ...(role === UserRole.SHOP_MANAGER ? managedStoreWhere(userId) : {isDeleted:false, deletedAt:null})},
      select: {id:true, categoryName:true},
    });
    if (!store) throw new ForbiddenException('Bạn không quản lý cửa hàng này.');
    if (!store.categoryName) throw new BadRequestException('Cửa hàng chưa được cấu hình ngành hàng.');
    const search = query.search?.trim();
    const page = Math.max(1, query.page || 1), limit = 12;
    const where: Prisma.ProductWhereInput = {isDeleted:false, deletedAt:null, isActive:true,
      moderationStatus:ProductModerationStatus.APPROVED, categoryName:store.categoryName,
      store:{isDeleted:false, deletedAt:null, isActive:true, isVerified:true, onboardingStatus:'VERIFIED'},
      ...(search ? {OR:[{title:{contains:search, mode:'insensitive'}},{sku:{contains:search, mode:'insensitive'}}]} : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.product.findMany({where, skip:(page-1)*limit, take:limit, orderBy:[{title:'asc'},{id:'asc'}],
        select:{id:true, storeId:true, sku:true, title:true, categoryName:true, productGroup:true,
          description:true, origin:true, ingredients:true, labelInfo:true, imageUrl:true,
          store:{select:{id:true,name:true}},
        }}),
      this.prisma.product.count({where}),
    ]);
    // Reusable public specifications only: never expose another store's inventory, floors or private evidence.
    return {items, total, page, totalPages:Math.max(1,Math.ceil(total/limit)), targetStoreId:store.id};
  }

  async findSimilarProducts(userId: string, role: UserRole, query: QueryProductIdentityDto) {
    if (role !== UserRole.SHOP_MANAGER && role !== UserRole.SYSTEM_MANAGER && role !== UserRole.SYSTEM_ADMIN) {
      throw new ForbiddenException('Không có quyền kiểm tra danh mục.');
    }
    if (role !== UserRole.SHOP_MANAGER && !query.storeId) {
      throw new BadRequestException('Cần chỉ định gian hàng để kiểm tra danh mục.');
    }
    const store = await this.prisma.store.findFirst({
      where: role === UserRole.SHOP_MANAGER
        ? { ...managedStoreWhere(userId), ...(query.storeId ? { id: query.storeId } : {}) }
        : { id: query.storeId, isDeleted: false, deletedAt: null },
      select: { id: true },
    });
    if (!store) throw new ForbiddenException('Không có quyền truy cập gian hàng.');
    if (query.productId && !await this.prisma.product.findFirst({
      where: { id: query.productId, storeId: store.id, isDeleted: false },
      select: { id: true },
    })) {
      throw new ForbiddenException('Không có quyền kiểm tra sản phẩm này.');
    }
    const candidates = await this.prisma.product.findMany({
      where: {
        isDeleted: false,
        deletedAt: null,
        ...(query.productId ? { id: { not: query.productId } } : {}),
        OR: [{ storeId: store.id }, { isActive: true, moderationStatus: ProductModerationStatus.APPROVED }],
      },
      select: { id: true, title: true, sku: true },
    });
    if (!this.semanticMatcher) throw new ServiceUnavailableException('Bộ đối chiếu ngữ nghĩa chưa sẵn sàng.');
    return this.semanticMatcher.compare(query.title, candidates);
  }

  async create(userId: string, userRole: UserRole, dto: CreateProductDto) {
    let store;
    if (
      userRole === UserRole.SYSTEM_ADMIN ||
      userRole === UserRole.SYSTEM_MANAGER
    ) {
      if (!dto.storeId) {
        throw new BadRequestException(
          'Quản trị viên/Vận hành bắt buộc phải chỉ định storeId gian hàng khi tạo sản phẩm.',
        );
      }
      store = await this.prisma.store.findFirst({
        where: { id: dto.storeId, isDeleted: false },
      });
      if (!store) {
        throw new NotFoundException('Gian hàng chỉ định không tồn tại.');
      }
    } else {
      const userStoreId = await this.getUserStoreId(userId);
      const targetStoreId = dto.storeId || userStoreId || undefined;
      store = await this.prisma.store.findFirst({
        where: {
          ...(targetStoreId ? { id: targetStoreId } : {}),
          OR: [
            { ownerId: userId },
            ...(userStoreId ? [{ id: userStoreId }] : []),
          ],
          isDeleted: false,
        },
      });
    }

    if (!store) {
      throw new ForbiddenException(
        'Bạn chưa thiết lập cửa hàng. Vui lòng cập nhật thông tin cửa hàng trước.',
      );
    }

    // Strict Single-Vertical & Brand Whitelisting Rule:
    // If store has an assigned categoryName, merchant managers must adhere to it.
    if (userRole === UserRole.SHOP_MANAGER) {
      if (!store.categoryName?.trim()) {
        throw new BadRequestException(
          'Gian hàng chưa được cấu hình ngành hàng. Liên hệ quản trị trước khi tạo sản phẩm.',
        );
      }
      if (
        dto.categoryName &&
        !this.isCategoryVerticalCompatible(dto.categoryName, store.categoryName)
      ) {
        throw new BadRequestException(
          `Gian hàng "${store.name}" thuộc ngành hàng chuyên biệt "${store.categoryName}". Không được đăng sản phẩm sai ngành hàng đã cấp phép.`,
        );
      }
      dto.categoryName = store.categoryName;
    }

    assertCategory(store.categoryName,dto);
    this.assertProductSubmissionComplete(dto);

    if (
      userRole === UserRole.SHOP_MANAGER &&
      (!store.isVerified || store.onboardingStatus !== 'VERIFIED')
    ) {
      throw new ForbiddenException(
        'Gian hàng chỉ được đăng sản phẩm và nhập kho sau khi Ban Quản Trị xác minh hồ sơ.',
      );
    }

    // Kiểm tra trùng SKU trong cùng cửa hàng
    const existingSku = await this.prisma.product.findFirst({
      where: {
        storeId: store.id,
        sku: dto.sku.trim(),
        isDeleted: false,
      },
    });

    if (existingSku) {
      throw new ConflictException(
        `Mã SKU "${dto.sku}" đã tồn tại trong cửa hàng của bạn`,
      );
    }

    const variants = dto.variants || [];
    const variantSkus = variants.map((variant) =>
      variant.sku.trim().toUpperCase(),
    );
    if (
      variants.some(
        (variant) =>
          variant.id || !variant.name.trim() || !variant.imageUrl?.trim(),
      ) ||
      variantSkus.some((sku) => !sku) ||
      new Set(variantSkus).size !== variantSkus.length
    ) {
      throw new BadRequestException(
        'Mỗi phân loại mới cần tên, SKU duy nhất và ảnh riêng.',
      );
    }
    if (variantSkus.length) {
      const conflicts = await this.prisma.productVariant.findMany({
        where: { sku: { in: variantSkus } },
        select: { sku: true },
      });
      if (conflicts.length)
        throw new ConflictException(
          `SKU phân loại đã tồn tại: ${conflicts.map((item) => item.sku).join(', ')}`,
        );
    }
    const entryPolicySnapshot = this.entryPolicy ? JSON.stringify(await this.entryPolicy.forStore(userId,userRole,store.id)) : undefined;
    const preparedVariants = variants.map((variant, index) => {
      const raw = variant.attributes || {};
      const attributes = cleanProductEntryAttributes(raw);
      return {
        sku: variantSkus[index],
        barcode: variant.barcode?.trim() || null,
        name: variant.name.trim(),
        attributes: {...attributes,...(entryPolicySnapshot ? {entryPolicySnapshot} : {})},
        imageUrl: variant.imageUrl!.trim(),
        price: variant.price ?? dto.price,
        listPrice: variant.price ?? dto.price,
        floorPrice: variant.floorPrice ?? dto.floorPrice ?? null,
        stockQuantity: variant.stockQuantity,
      };
    });
    this.assertDistinctVariantAttributes(
      preparedVariants.map((variant) => variant.attributes),
    );
    const effectiveProductFloor = Number(
      dto.floorPrice ?? preparedVariants[0]?.floorPrice ?? 0,
    );
    if (effectiveProductFloor > 0 && Number(dto.price) < effectiveProductFloor) {
      throw new BadRequestException(
        `Giá bán (${Number(dto.price).toLocaleString('vi-VN')} ₫) không được thấp hơn giá sàn (${effectiveProductFloor.toLocaleString('vi-VN')} ₫).`,
      );
    }
    for (const v of preparedVariants) {
      const vFloor = Number(v.floorPrice ?? 0);
      if (vFloor > 0 && Number(v.price) < vFloor) {
        throw new BadRequestException(
          `SKU ${v.sku}: Giá bán (${Number(v.price).toLocaleString('vi-VN')} ₫) không được thấp hơn giá sàn (${vFloor.toLocaleString('vi-VN')} ₫).`,
        );
      }
    }

    const product = await this.prisma.$transaction(async (tx) => {
      const submissionPolicy=this.entryPolicy?await this.entryPolicy.assertSubmission(userId,userRole,store.id,
        preparedVariants.length?preparedVariants.map(v=>({floor:Number(v.floorPrice),price:Number(v.price),sku:v.sku})):[{floor:Number(dto.floorPrice),price:Number(dto.price),sku:dto.sku}],tx):null;
      if(submissionPolicy)for(const variant of preparedVariants)variant.attributes.entryPolicySnapshot=JSON.stringify(submissionPolicy);
      await assertProductIdentity(tx, { storeId: store.id, sku: dto.sku, barcode: dto.barcode });
      const created = await tx.product.create({
        data: {
          storeId: store.id,
          createdById: userId,
          submittedById: userId,
          sku: dto.sku.trim().toUpperCase(),
          title: dto.title.trim(),
          categoryName: dto.categoryName?.trim() || null,
          productGroup: dto.productGroup?.trim() || null,
          description: dto.description?.trim() || null,
          imageUrl: dto.imageUrl?.trim() || null,
          price: dto.price,
          listPrice: dto.price,
          floorPrice: dto.floorPrice ?? (preparedVariants[0]?.floorPrice ?? null),
          originalPrice: null,
          customCommissionRate: submissionPolicy?.actual.baseRate ?? (await readCommissionSettings(tx)).baseRate,
          stockQuantity: preparedVariants.length
            ? preparedVariants.reduce(
                (sum, variant) => sum + variant.stockQuantity,
                0,
              )
            : dto.stockQuantity || 0,
          isActive: false,
          moderationStatus: ProductModerationStatus.DRAFT,
          ingredients: dto.ingredients?.trim() || null,
          origin: dto.origin?.trim() || null,
          labelInfo: dto.labelInfo?.trim() || null,
          barcode: dto.barcode ?? null,
          packageWeight: dto.packageWeight ?? null,
          packageLength: dto.packageLength ?? null,
          packageWidth: dto.packageWidth ?? null,
          packageHeight: dto.packageHeight ?? null,
          isAffiliateEnabled: dto.isAffiliateEnabled ?? true,
          sampleEnabled: dto.sampleEnabled ?? false,
          sampleQuota: dto.sampleQuota ?? 0,
          ...(preparedVariants.length
            ? { variants: { create: preparedVariants } }
            : {}),
        },
      });

      await this.assertPrivateEvidenceStore(dto, store.id, tx);
      const evidenceRows = this.buildProductEvidenceRows(
        dto,
        store.id,
        created.id,
      );
      if (evidenceRows.length) {
        await tx.mediaAsset.createMany({ data: evidenceRows });
      }

      if (
        dto.subImages &&
        Array.isArray(dto.subImages) &&
        dto.subImages.length > 0
      ) {
        for (const imgUrl of dto.subImages.slice(0, 4)) {
          if (!imgUrl || typeof imgUrl !== 'string' || !imgUrl.trim()) continue;
          await tx.mediaAsset.create({
            data: {
              storeId: store.id,
              productId: created.id,
              assetType: 'IMAGE',
              urlOrContent: imgUrl.trim(),
              title: `${created.title} - Ảnh chi tiết`,
              status: 'APPROVED',
            },
          });
        }
      }
      await assertConfiguredRetainedFloors(tx, store.id, { productIds: [created.id] });
      return created;
    });

    return {
      message: 'Đã lưu sản phẩm ở trạng thái chờ Ban Quản Trị kiểm duyệt.',
      product,
    };
  }

  /**
   * Cập nhật thông tin & % hoa hồng sản phẩm
   */
  async updateEditor(userId: string, userRole: UserRole, id: string, dto: UpdateProductEditorDto) {
    const result = await this.prisma.$transaction(async (tx) => {
      const updated = await this.update(userId, userRole, id, dto, tx);
      const variants = await this.syncProductVariants(userId, userRole, id, { variants: dto.variants }, tx);
      const verificationProduct=await tx.product.findUnique({where:{id},include:{variants:{where:{isActive:true}}}});
      if(!verificationProduct)throw new NotFoundException('Không tìm thấy sản phẩm');
      assertLabelSubmission(verificationProduct,verificationProduct.variants||[]);
      const requiresModeration = updated.requiresModeration || variants.requiresModeration;
      return { ...updated, requiresModeration,
        message: requiresModeration ? 'Đã lưu toàn bộ thay đổi và chuyển về hàng đợi kiểm duyệt.' : updated.message,
        product: await tx.product.findUnique({ where: { id } }), variants: variants.variants };
    }, { maxWait: 5000, timeout: 20000 });
    await this.invalidateLandingCache(id);
    return result;
  }

  async update(
    userId: string,
    userRole: UserRole,
    id: string,
    dto: UpdateProductDto,
    db?: Prisma.TransactionClient,
  ) {
    assertProductGalleryLimit(dto.subImages);
    const prisma = db || this.prisma;
    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        store: true,
        mediaAssets: {
          where: { isDeleted: false, assetType: 'IMAGE' },
          select: { urlOrContent: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!product || product.isDeleted) {
      throw new NotFoundException('Sản phẩm không tồn tại');
    }

    const isSystemAdminOrManager =
      userRole === UserRole.SYSTEM_ADMIN ||
      userRole === UserRole.SYSTEM_MANAGER;

    if (!isSystemAdminOrManager) {
      const canManage = await this.canUserManageStore(
        userId,
        product.storeId,
        product.store.ownerId,
      );
      if (!canManage) {
        throw new ForbiddenException(
          'Bạn không có quyền chỉnh sửa sản phẩm của cửa hàng khác',
        );
      }
    }

    // Strict Single-Vertical & Brand Whitelisting Rule:
    // If store has an assigned categoryName, merchant managers must adhere to it.
    if (userRole === UserRole.SHOP_MANAGER && dto.categoryName !== undefined) {
      if (!product.store.categoryName?.trim()) {
        throw new BadRequestException(
          'Gian hàng chưa được cấu hình ngành hàng. Liên hệ quản trị trước khi đổi danh mục sản phẩm.',
        );
      }
      if (
        dto.categoryName &&
        !this.isCategoryVerticalCompatible(
          dto.categoryName,
          product.store.categoryName,
        )
      ) {
        throw new BadRequestException(
          `Gian hàng "${product.store.name}" thuộc ngành hàng chuyên biệt "${product.store.categoryName}". Không thể thay đổi sang ngành hàng khác.`,
        );
      }
      dto.categoryName = product.store.categoryName;
    }
    if(dto.title!==undefined || dto.categoryName!==undefined || dto.productGroup!==undefined || dto.description!==undefined){
      assertCategory(product.store.categoryName,{
        title:dto.title || product.title,
        productGroup:dto.productGroup===undefined?product.productGroup:dto.productGroup,
        description:dto.description===undefined?product.description:dto.description,
      });
    }

    if (
      userRole === UserRole.SHOP_MANAGER &&
      (!product.store.isVerified ||
        product.store.onboardingStatus !== 'VERIFIED')
    ) {
      throw new ForbiddenException(
        'Gian hàng chưa được xác minh nên chưa thể cập nhật sản phẩm hoặc tồn kho.',
      );
    }

    const isResubmission =
      product.moderationStatus === ProductModerationStatus.REJECTED;
    validateProductPackage(dto);
    if(!db)assertLabelSubmission({...product,...dto},(product as any).variants||[]);
    const evidenceByProduct = await this.loadProductEvidence([id], db);
    const existingEvidenceRows = evidenceByProduct.get(id) || [];

    const textChanged = (
      next: string | null | undefined,
      current: string | null | undefined,
    ) =>
      next !== undefined &&
      (next?.trim() || null) !== (current?.trim() || null);
    const stringListChanged = (
      next: string[] | undefined,
      current: string[] | null | undefined,
    ) =>
      next !== undefined &&
      JSON.stringify(next.map((value) => value.trim())) !==
        JSON.stringify((current ?? []).map((value) => value.trim()));
    const existingEvidence = this.attachProductEvidence(
      product,
      existingEvidenceRows,
    );
    const numberChanged = (next: number | null | undefined, current: unknown) =>
      next !== undefined &&
      (next === null ? null : Number(next)) !==
        (current === null || current === undefined ? null : Number(current));
    const existingImages = (product.mediaAssets || [])
      .map((asset) => asset.urlOrContent.trim())
      .filter(Boolean)
      .slice(0, 4);
    const requestedImages = dto.subImages
      ?.slice(0, 4)
      .map((url) => url.trim())
      .filter(Boolean);
    const subImagesChanged =
      requestedImages !== undefined &&
      JSON.stringify(requestedImages) !== JSON.stringify(existingImages);
    const materialContentChanged =
      (textChanged(dto.sku, product.sku) ||
        textChanged(dto.barcode, product.barcode) ||
        textChanged(dto.title, product.title) ||
        textChanged(dto.categoryName, product.categoryName) ||
        textChanged(dto.productGroup, product.productGroup) ||
        textChanged(dto.description, product.description) ||
        textChanged(dto.ingredients, product.ingredients) ||
        textChanged(dto.origin, product.origin) ||
        textChanged(dto.labelInfo, product.labelInfo) ||
        stringListChanged(
          dto.originProofLinks,
          existingEvidence.originProofLinks,
        ) ||
        stringListChanged(
          dto.originProofImages,
          existingEvidence.originProofImages,
        ) ||
        stringListChanged(
          dto.labelProofLinks,
          existingEvidence.labelProofLinks,
        ) ||
        stringListChanged(
          dto.labelProofImages,
          existingEvidence.labelProofImages,
        ) ||
        textChanged(dto.imageUrl, product.imageUrl) ||
        numberChanged(dto.price, product.price) ||
        numberChanged(dto.originalPrice, product.originalPrice) ||
        subImagesChanged);
    const approvedShopContentChanged = product.moderationStatus === ProductModerationStatus.APPROVED && materialContentChanged;
    // Pending edits explicitly write DRAFT, so a concurrent approval cannot publish later edits.
    const requiresModeration = isResubmission || materialContentChanged;
    // Do not let a live product lose measurements, or activate an incomplete legacy product.
    if (product.moderationStatus === ProductModerationStatus.APPROVED &&
        !requiresModeration && dto.isActive !== false &&
        (dto.isActive === true || (product.isActive && PACKAGE_FIELDS.some((field) => dto[field] !== undefined)))) {
      assertProductPackageComplete({ ...product, ...dto });
    }
    const evidenceKindsToReplace = [
      dto.originProofLinks !== undefined ? 'ORIGIN_LINK' : null,
      dto.originProofImages !== undefined ? 'ORIGIN_IMAGE' : null,
      dto.labelProofLinks !== undefined ? 'LABEL_LINK' : null,
      dto.labelProofImages !== undefined ? 'LABEL_IMAGE' : null,
    ].filter((kind): kind is string => kind !== null);
    await this.assertPrivateEvidenceStore(dto, product.storeId, db);
    const updatedEvidenceRows = this.buildProductEvidenceRows(
      dto,
      product.storeId,
      id,
      evidenceKindsToReplace,
    );

    // Validate inventory before any other update (including the sample quota guard).
    const activeVariants = !db && dto.stockQuantity !== undefined && this.prisma?.productVariant
      ? await this.prisma.productVariant.findMany({
          where: { productId: id, isActive: true },
          select: { stockQuantity: true },
        })
      : [];
    if (activeVariants.length && dto.stockQuantity !== undefined && dto.stockQuantity > 0) {
      const variantTotal = activeVariants.reduce((sum, variant) => sum + variant.stockQuantity, 0);
      if (dto.stockQuantity !== variantTotal) {
        throw new BadRequestException(
          'Sản phẩm có phân loại: hãy cập nhật tồn kho của từng SKU thay vì sửa tổng tồn kho.',
        );
      }
    }

    if (
      dto.sampleQuota !== undefined &&
      dto.sampleQuota < product.sampleGrantedCount
    ) {
      throw new BadRequestException(
        `Hạn mức mẫu không thể thấp hơn số mẫu Shop đã duyệt (${product.sampleGrantedCount}).`,
      );
    }
    if (dto.price !== undefined || dto.floorPrice !== undefined) {
      const nextFloor = Number(dto.floorPrice ?? product.floorPrice ?? 0);
      const nextPrice = Number(dto.price ?? product.price ?? 0);
      if (nextFloor > 0 && nextPrice < nextFloor) {
        throw new BadRequestException(
          `Giá bán (${nextPrice.toLocaleString('vi-VN')} ₫) không được thấp hơn giá sàn (${nextFloor.toLocaleString('vi-VN')} ₫).`,
        );
      }
    }


    // A parent-only zero-stock edit also clears every active SKU atomically.
    const updateProduct = async (client: any) => client.product.update({
      where: { id },
      data: {
        ...((requiresModeration || product.moderationStatus === ProductModerationStatus.DRAFT) && { submittedById: userId }),
        ...(dto.sku && { sku: dto.sku.trim().toUpperCase() }),
        ...(dto.title && { title: dto.title.trim() }),
        ...(dto.categoryName !== undefined && {
          categoryName: dto.categoryName?.trim() || null,
        }),
        ...(dto.productGroup !== undefined && {
          productGroup: dto.productGroup?.trim() || null,
        }),
        ...(dto.description !== undefined && {
          description: dto.description?.trim() || null,
        }),
        ...(dto.ingredients !== undefined && {
          ingredients: dto.ingredients?.trim() || null,
        }),
        ...(dto.origin !== undefined && {
          origin: dto.origin?.trim() || null,
        }),
        ...(dto.labelInfo !== undefined && {
          labelInfo: dto.labelInfo?.trim() || null,
        }),
        ...(dto.barcode !== undefined && { barcode: dto.barcode }),
        ...(dto.packageWeight !== undefined && { packageWeight: dto.packageWeight }),
        ...(dto.packageLength !== undefined && { packageLength: dto.packageLength }),
        ...(dto.packageWidth !== undefined && { packageWidth: dto.packageWidth }),
        ...(dto.packageHeight !== undefined && { packageHeight: dto.packageHeight }),
        ...(dto.imageUrl !== undefined && {
          imageUrl: dto.imageUrl?.trim() || null,
        }),
        ...(dto.price !== undefined && { price: dto.price, ...(Number(dto.price) !== Number(product.price) ? { listPrice: dto.price } : {}) }),
        ...(dto.floorPrice !== undefined && { floorPrice: dto.floorPrice }),
        originalPrice: null,
        customCommissionRate: product.customCommissionRate ?? (await readCommissionSettings(client)).baseRate,
        ...(dto.stockQuantity !== undefined && {
          stockQuantity: dto.stockQuantity,
        }),
        ...(dto.isActive !== undefined &&
          product.moderationStatus === ProductModerationStatus.APPROVED &&
          !approvedShopContentChanged && { isActive: dto.isActive }),
        ...(dto.isAffiliateEnabled !== undefined && {
          isAffiliateEnabled: dto.isAffiliateEnabled,
        }),
        ...(dto.sampleEnabled !== undefined && {
          sampleEnabled: dto.sampleEnabled,
        }),
        ...(requiresModeration && {
          moderationStatus: ProductModerationStatus.DRAFT,
          moderationReason: null,
          moderatedAt: null,
          moderatedById: null,
          isActive: false,
        }),
      },
    });
    const identityChanged = (dto.barcode !== undefined && dto.barcode !== product.barcode) || (dto.sku !== undefined && dto.sku !== product.sku);
    const runInTransaction = async (tx: Prisma.TransactionClient) => {
      // Keep the submitted content, evidence and gallery atomic with the review lock.
      await lockPricingProducts(tx, [id]);
      if (dto.sampleQuota !== undefined) {
        const quotaGuard = await tx.product.updateMany({
          where: { id, sampleGrantedCount: { lte: dto.sampleQuota } },
          data: { sampleQuota: dto.sampleQuota },
        });
        if (!quotaGuard.count) {
          throw new BadRequestException(
            'Hạn mức vừa thay đổi do Shop duyệt mẫu đồng thời. Tải lại sản phẩm rồi thử lại.',
          );
        }
      }

      if (dto.price !== undefined) await assertCataloguePriceEdit(tx, id, dto.price);
      if (identityChanged) await assertProductIdentity(tx, { id, storeId: product.storeId, sku: dto.sku ?? product.sku, barcode: dto.barcode !== undefined ? dto.barcode : product.barcode });
      const result = await updateProduct(tx as typeof this.prisma);
      if (activeVariants.length && dto.stockQuantity === 0) await tx.productVariant.updateMany({
        where: { productId: id, isActive: true },
        data: { stockQuantity: 0 },
      });

      if (evidenceKindsToReplace.length > 0) {
        await tx.mediaAsset.updateMany({
          where: {
            productId: id,
            assetType: 'COPYWRITE_TEXT',
            caption: {
              in: evidenceKindsToReplace.map(
                (kind) => `${ProductsService.PRODUCT_EVIDENCE_MARKER}${kind}`,
              ),
            },
            isDeleted: false,
          },
          data: { isDeleted: true, deletedAt: new Date() },
        });
        if (updatedEvidenceRows.length > 0) {
          await tx.mediaAsset.createMany({ data: updatedEvidenceRows });
        }
      }

      if (dto.subImages !== undefined && Array.isArray(dto.subImages)) {
        await tx.mediaAsset.deleteMany({
          where: {
            productId: id,
            assetType: 'IMAGE',
          },
        });

        for (const imgUrl of dto.subImages) {
          if (imgUrl && typeof imgUrl === 'string' && imgUrl.trim()) {
            await tx.mediaAsset.create({
              data: {
                storeId: product.storeId,
                productId: id,
                assetType: 'IMAGE',
                urlOrContent: imgUrl.trim(),
                title: `${dto.title || product.title} - Ảnh chi tiết`,
                status: 'APPROVED',
              },
            });
          }
        }
      }

      if (!db && (dto.price !== undefined || dto.floorPrice !== undefined))
        await assertConfiguredRetainedFloors(tx, product.storeId, { productIds: [id] });
      return result;
    };

    const updated = db ? await runInTransaction(db) : await this.prisma.$transaction(runInTransaction);

    if (!db) await this.invalidateLandingCache(id);

    return {
      message: requiresModeration
        ? 'Đã cập nhật nội dung. Sản phẩm tạm ẩn và chuyển về hàng đợi kiểm duyệt.'
        : 'Cập nhật sản phẩm thành công!',
      requiresModeration,
      product: updated,
    };
  }

  async updateVariantSamplePolicy(
    userId: string,
    userRole: UserRole,
    productId: string,
    variantId: string,
    dto: UpdateVariantSamplePolicyDto,
  ) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, isDeleted: false },
      select: { id: true, storeId: true, store: { select: { id: true, ownerId: true } } },
    });
    if (!product) throw new NotFoundException('Sản phẩm không tồn tại');
    const isSystemAdminOrManager =
      userRole === UserRole.SYSTEM_ADMIN ||
      userRole === UserRole.SYSTEM_MANAGER;
    if (!isSystemAdminOrManager) {
      const canManage = await this.canUserManageStore(
        userId,
        product.storeId,
        product.store.ownerId,
      );
      if (!canManage) {
        throw new ForbiddenException(
          'Bạn không có quyền chỉnh SKU của cửa hàng khác',
        );
      }
    }

    const variant = await this.prisma.productVariant.findFirst({
      where: { id: variantId, productId, isActive: true },
      select: { id: true, sampleGrantedCount: true },
    });
    if (!variant) throw new NotFoundException('SKU không tồn tại hoặc đã tắt');

    const inheritProductPolicy = dto.inheritProductPolicy === true;
    if (
      dto.sampleQuota !== undefined &&
      dto.sampleQuota < variant.sampleGrantedCount
    ) {
      throw new BadRequestException(
        `Hạn mức SKU không thể thấp hơn số mẫu Shop đã duyệt (${variant.sampleGrantedCount}).`,
      );
    }

    const update = await this.prisma.productVariant.updateMany({
      where: {
        id: variantId,
        productId,
        ...(dto.sampleQuota !== undefined && !inheritProductPolicy
          ? { sampleGrantedCount: { lte: dto.sampleQuota } }
          : {}),
      },
      data: inheritProductPolicy
        ? { sampleEnabled: null, sampleQuota: null }
        : {
            ...(dto.sampleEnabled !== undefined && {
              sampleEnabled: dto.sampleEnabled,
            }),
            ...(dto.sampleQuota !== undefined && {
              sampleQuota: dto.sampleQuota,
            }),
          },
    });
    if (!update.count) {
      throw new BadRequestException(
        'Hạn mức SKU vừa thay đổi do Shop duyệt mẫu đồng thời. Tải lại sản phẩm rồi thử lại.',
      );
    }
    await this.invalidateLandingCache(productId);
    return {
      message: inheritProductPolicy
        ? 'SKU đã kế thừa chính sách mẫu của sản phẩm.'
        : 'Đã cập nhật chính sách cấp mẫu cho SKU.',
      variant: await this.prisma.productVariant.findUnique({
        where: { id: variantId },
      }),
    };
  }

  async syncProductVariants(
    userId: string,
    userRole: UserRole,
    productId: string,
    dto: SyncProductVariantsDto,
    db?: Prisma.TransactionClient,
  ) {
    const prisma = db || this.prisma;
    const product = await prisma.product.findFirst({
      where: { id: productId, isDeleted: false },
      include: {
        store: true,
        variants: {
          select: {
            id: true,
            sku: true,
            name: true,
            attributes: true,
            price: true,
            listPrice: true,
            floorPrice: true,
            imageUrl: true,
            isActive: true,
            stockQuantity: true,
          },
        },
      },
    });
    if (!product) throw new NotFoundException('Sản phẩm không tồn tại');

    const isSystemAdminOrManager =
      userRole === UserRole.SYSTEM_ADMIN ||
      userRole === UserRole.SYSTEM_MANAGER;
    if (!isSystemAdminOrManager) {
      const canManage = await this.canUserManageStore(
        userId,
        product.storeId,
        product.store.ownerId,
      );
      if (!canManage) {
        throw new ForbiddenException(
          'Bạn không có quyền sửa phân loại của sản phẩm này',
        );
      }
    }
    if (
      userRole === UserRole.SHOP_MANAGER &&
      (!product.store.isVerified ||
        product.store.onboardingStatus !== 'VERIFIED')
    ) {
      throw new ForbiddenException(
        'Gian hàng chưa được xác minh nên chưa thể cập nhật SKU',
      );
    }

    const variants = dto.variants || [];
    const entryPolicySnapshot = this.entryPolicy ? JSON.stringify(await this.entryPolicy.forStore(userId,userRole,product.storeId)) : undefined;
    const normalizedAttributes = variants.map((variant) => {
      const raw =
        variant.attributes ??
        (variant.id
          ? product.variants.find((item) => item.id === variant.id)?.attributes
          : {}) ??
        {};
      const attributes = cleanProductEntryAttributes(raw);
      delete attributes.entryPolicySnapshot;
      return {...attributes,...(entryPolicySnapshot ? {entryPolicySnapshot} : {})};
    });
    this.assertDistinctVariantAttributes(normalizedAttributes);
    const normalizedSkus = variants.map((variant) =>
      variant.sku.trim().toUpperCase(),
    );
    if (
      normalizedSkus.some((sku) => !sku) ||
      new Set(normalizedSkus).size !== normalizedSkus.length
    ) {
      throw new BadRequestException(
        'Mỗi phân loại phải có SKU riêng và không được để trống',
      );
    }
    const submittedIds = variants.flatMap((variant) =>
      variant.id ? [variant.id] : [],
    );
    if (new Set(submittedIds).size !== submittedIds.length) {
      throw new BadRequestException(
        'Một SKU không thể xuất hiện nhiều lần trong danh sách',
      );
    }

    const currentIds = new Set(product.variants.map((variant) => variant.id));
    if (submittedIds.some((id) => !currentIds.has(id))) {
      throw new BadRequestException('Có phân loại không thuộc sản phẩm này');
    }

    const currentVariantsById = new Map(
      product.variants.map((variant) => [variant.id, variant]),
    );
    const variantsChanged =
      variants.length !==
        product.variants.filter((variant) => variant.isActive).length ||
      variants.some((variant, index) => {
        const current = variant.id ? currentVariantsById.get(variant.id) : null;
        return (
          !current ||
          current.sku.toUpperCase() !== normalizedSkus[index] ||
          current.name !== variant.name.trim() ||
          JSON.stringify(
            Object.entries(
              (current.attributes || {}) as Record<string, string>,
            ).sort(),
          ) !==
            JSON.stringify(
              Object.entries(normalizedAttributes[index]).sort(),
            ) ||
          Number(current.price ?? product.price) !==
            Number(variant.price ?? product.price) ||
          (current.imageUrl || null) !== (variant.imageUrl?.trim() || null)
        );
      });
    const requiresModeration = variantsChanged;

    const conflictingVariants = await prisma.productVariant.findMany({
      where: {
        sku: { in: normalizedSkus },
        ...(submittedIds.length ? { id: { notIn: submittedIds } } : {}),
      },
      select: { sku: true },
    });
    if (conflictingVariants.length) {
      throw new ConflictException(
        `SKU đã được sử dụng: ${conflictingVariants.map((variant) => variant.sku).join(', ')}`,
      );
    }

    const persistVariants = async (tx: Prisma.TransactionClient) => {
      await lockPricingProducts(tx, [productId]);
      const currentPricing = await tx.product.findUniqueOrThrow({ where: { id: productId } });
      assertLabelSubmission(currentPricing,variants.map((variant,index)=>({...variant,attributes:normalizedAttributes[index]})));
      const submissionPolicy=this.entryPolicy?await this.entryPolicy.assertSubmission(userId,userRole,product.storeId,
        variants.map(v=>({floor:Number(v.floorPrice??product.floorPrice),price:Number(v.price??product.price),sku:v.sku})),tx):null;
      if(submissionPolicy)for(const attributes of normalizedAttributes)attributes.entryPolicySnapshot=JSON.stringify(submissionPolicy);

      if (variantsChanged && await tx.productPricePromotion.count({ where: { productId, status: { in: ['APPROVED', 'ACTIVE'] } } })) throw new ConflictException('Hủy khuyến mãi đã duyệt trước khi thay đổi cấu trúc SKU.');
      const saved: any[] = [];
      if (requiresModeration) {
        await tx.product.update({
          where: { id: productId },
          data: {
            moderationStatus: ProductModerationStatus.DRAFT,
            submittedById: userId,
            moderationReason: null,
            moderatedAt: null,
            moderatedById: null,
            isActive: false,
          },
        });
      }
      for (const [index, variant] of variants.entries()) {
        const previous = variant.id ? currentVariantsById.get(variant.id) : null;
        const price = variant.price ?? product.price;
        const resolvedFloor =
          variant.floorPrice !== undefined
            ? variant.floorPrice
            : (previous?.floorPrice ?? product.floorPrice ?? null);
        if (resolvedFloor !== null && Number(resolvedFloor) > 0 && Number(price) < Number(resolvedFloor)) {
          throw new BadRequestException(
            `SKU ${normalizedSkus[index]}: Giá bán (${Number(price).toLocaleString('vi-VN')} ₫) không được thấp hơn giá sàn (${Number(resolvedFloor).toLocaleString('vi-VN')} ₫).`,
          );
        }
        const data = {
          sku: normalizedSkus[index],
          barcode: variant.barcode?.trim() || null,
          name: variant.name.trim(),
          attributes: normalizedAttributes[index],
          price,
          listPrice: previous && Number(previous.price) === Number(price) ? previous.listPrice ?? price : price,
          floorPrice: resolvedFloor,
          stockQuantity: variant.stockQuantity,
          imageUrl: variant.imageUrl?.trim() || null,
          isActive: true,
        };
        saved.push(
          variant.id
            ? await tx.productVariant.update({
                where: { id: variant.id },
                data,
              })
            : await tx.productVariant.create({ data: { ...data, productId } }),
        );
      }
      await tx.productVariant.updateMany({
        where: {
          productId,
          isActive: true,
          id: { notIn: saved.map((variant) => variant.id) },
        },
        data: { isActive: false },
      });
      if (saved.length) {
        await tx.product.update({
          where: { id: productId },
          data: {
            ...(variantsChanged && { submittedById: userId }),
            ...(submissionPolicy?{customCommissionRate:submissionPolicy.actual.baseRate}:{}),
            stockQuantity: saved.reduce(
              (sum, variant) => sum + variant.stockQuantity,
              0,
            ),
          },
        });
      }
      await assertConfiguredRetainedFloors(tx, product.storeId, { productIds: [productId] });
      return saved;
    };
    const savedVariants = db ? await persistVariants(db) : await this.prisma.$transaction(persistVariants);

    if (!db) await this.invalidateLandingCache(productId);
    return {
      message: requiresModeration
        ? 'Đã cập nhật phân loại. Sản phẩm tạm ẩn và chuyển về hàng đợi kiểm duyệt.'
        : 'Đã lưu phân loại và ảnh theo SKU',
      requiresModeration,
      variants: savedVariants,
    };
  }

  private assertDistinctVariantAttributes(
    attributes: Record<string, string>[],
  ) {
    const signatures = attributes
      .map((item) =>
        Object.entries(item)
          .filter(([key, value]) => !isProductEntryMetadata(key) && value.trim())
          .sort(([first], [second]) => first.localeCompare(second))
          .map(
            ([key, value]) =>
              `${key}:${value.trim().toLocaleLowerCase('vi-VN')}`,
          )
          .join('|'),
      )
      .filter(Boolean);
    if (new Set(signatures).size !== signatures.length) {
      throw new BadRequestException('Có phân loại trùng tổ hợp thuộc tính.');
    }
  }

  /**
   * XÓA MỀM SẢN PHẨM (Soft Delete Invariant)
   * Tuyệt đối không gọi .delete() để bảo toàn toàn vẹn lịch sử đơn hàng và hoa hồng
   */
  async softDelete(userId: string, userRole: UserRole, id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: { store: true },
    });

    if (!product || product.isDeleted) {
      throw new NotFoundException('Sản phẩm không tồn tại');
    }

    const isSystemAdminOrManager =
      userRole === UserRole.SYSTEM_ADMIN ||
      userRole === UserRole.SYSTEM_MANAGER;

    if (!isSystemAdminOrManager) {
      const canManage = await this.canUserManageStore(
        userId,
        product.storeId,
        product.store.ownerId,
      );
      if (!canManage) {
        throw new ForbiddenException(
          'Bạn không có quyền xóa sản phẩm của cửa hàng khác',
        );
      }
    }

    await this.prisma.product.update({
      where: { id },
      data: {
        isDeleted: true,
        deletedAt: new Date(),
        isActive: false,
      },
    });

    await this.invalidateLandingCache(id);

    return {
      message:
        'Sản phẩm đã được ẩn (xóa mềm) an toàn. Lịch sử đơn hàng vẫn được bảo toàn nguyên vẹn!',
    };
  }

  /**
   * Cài đặt tỷ lệ hoa hồng hàng loạt cho nhiều sản phẩm
   */
  async bulkUpdateCommission(
    userId: string,
    userRole: UserRole,
    productIds: string[],
    commissionRate: number,
  ) {
    const policy = await readCommissionSettings(this.prisma);
    if (commissionRate !== policy.baseRate) throw new BadRequestException('Thay đổi mức cơ sở tại Chính sách thù lao, không chỉnh riêng từng sản phẩm.');
    const isSystemAdminOrManager =
      userRole === UserRole.SYSTEM_ADMIN ||
      userRole === UserRole.SYSTEM_MANAGER;

    const where: any = {
      id: { in: productIds },
      isDeleted: false,
    };

    if (!isSystemAdminOrManager) {
      const userStoreId = await this.getUserStoreId(userId);
      const store = await this.prisma.store.findFirst({
        where: {
          OR: [
            { ownerId: userId },
            ...(userStoreId ? [{ id: userStoreId }] : []),
          ],
          isDeleted: false,
        },
      });
      if (!store) {
        throw new ForbiddenException('Không tìm thấy cửa hàng của bạn');
      }
      where.storeId = store.id;
    }

    const result = await this.prisma.product.updateMany({
      where,
      data: {
        customCommissionRate: commissionRate,
      },
    });

    return {
      message: `Đã cập nhật mức hoa hồng ${commissionRate}% cho ${result.count} sản phẩm`,
      updatedCount: result.count,
    };
  }

  /**
   * FR-15: Lấy dữ liệu Landing Page sản phẩm & Video Review cho khách vãng lai
   * - Phân giải Attribution an toàn qua HMAC Token & Database AttributionSession (FR-13).
   * - Chỉ lấy Video Review có trạng thái APPROVED.
   * - Ưu tiên video của đúng KOL referral qua quan hệ collaboratorId thật.
   * - Kiểm tra đơn hàng DELIVERED/COMPLETED trước khi gắn huy hiệu "Đã mua hàng".
   * - Trả averageRating: null khi chưa có đánh giá nào.
   * - Tuyệt đối không dùng ảnh Unsplash ngẫu nhiên, che PII khách hàng.
   */
  async getLandingPageData(
    idOrSlug: string,
    attributionCookie?: string,
    targetReviewId?: string,
  ): Promise<ProductLandingResponseDto> {
    if (!idOrSlug || !idOrSlug.trim()) {
      throw new NotFoundException('Vui lòng cung cấp mã hoặc slug sản phẩm');
    }

    const jwtSecret =
      this.configService.get<string>('JWT_SECRET') || process.env.JWT_SECRET;
    if (!jwtSecret || !jwtSecret.trim()) {
      throw new InternalServerErrorException(
        'Cấu hình JWT_SECRET bị thiếu trong hệ thống!',
      );
    }

    let visitorIdHash: string | null = null;
    let attributedCollaboratorId: string | null = null;

    if (attributionCookie?.trim()) {
      try {
        const visitorId = verifyOpaqueVisitorToken(
          attributionCookie.trim(),
          jwtSecret,
        );
        if (visitorId) {
          visitorIdHash = crypto
            .createHmac('sha256', jwtSecret)
            .update(visitorId)
            .digest('hex');
        }
      } catch {
        // Token không hợp lệ thì bỏ qua attribution
      }
    }

    const trimmed = idOrSlug.trim();
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        trimmed,
      );

    // 1. Tìm sản phẩm theo ID hoặc SKU
    const exactLookup = {
      where: {
        isDeleted: false,
        moderationStatus: ProductModerationStatus.APPROVED,
        OR: isUuid
          ? [{ id: trimmed }, { sku: { equals: trimmed, mode: 'insensitive' as const } }]
          : [{ sku: { equals: trimmed, mode: 'insensitive' as const } }],
      },
      orderBy: { id: 'asc' },
      include: {
        variants: {
          where: { isActive: true },
          select: {
            id: true,
            sku: true,
            name: true,
            attributes: true,
            imageUrl: true,
            price: true,
            stockQuantity: true,
            isActive: true,
            sampleEnabled: true,
            sampleQuota: true,
            sampleGrantedCount: true,
          },
          orderBy: { createdAt: 'asc' },
        },
        store: {
          select: {
            id: true,
            name: true,
            slug: true,
            logoUrl: true,
            isActive: true,
            isVerified: true,
            onboardingStatus: true,
            policyReturn: true,
            policyWarranty: true,
            policyShipping: true,
            isDeleted: true,
            owner: {
              select: {
                id: true,
                fullName: true,
                isActive: true,
                collaboratorProfile: {
                  select: {
                    kycStatus: true,
                  },
                },
              },
            },
          },
        },
      },
    } satisfies Prisma.ProductFindFirstArgs;
    // SKU can be reused by different stores. Prefer a public match while
    // retaining the existing error for a SKU that only belongs to closed stores.
    let product = isUuid ? null : await this.prisma.product.findFirst({
      ...exactLookup,
      where: {
        ...exactLookup.where,
        store: {
          isActive: true,
          isDeleted: false,
          isVerified: true,
          onboardingStatus: 'VERIFIED',
          owner: { isActive: true },
        },
      },
    });
    product ??= await this.prisma.product.findFirst(exactLookup);

    // 1.1 Hỗ trợ phân giải slug URL thân thiện (VD: /products/serum-vitamin-c -> sản phẩm Serum Vitamin C)
    if (!product) {
      const normalizedSlug = trimmed.toLowerCase();
      // Nhận diện các alias phổ biến cho sản phẩm Flagship
      const isSerumAlias =
        normalizedSlug.includes('serum') &&
        (normalizedSlug.includes('vitamin') || normalizedSlug.includes('c'));

      const aliasSkus = isSerumAlias ? ['SR-VTC-15', 'SERUM-VITC-E2E'] : [];

      const normalizedWords = trimmed
        .toLowerCase()
        .replace(/[^a-z0-9]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length > 0);

      product = await this.prisma.product.findFirst({
        where: {
          isDeleted: false,
          moderationStatus: ProductModerationStatus.APPROVED,
          OR: [
            ...(aliasSkus.length > 0
              ? [{ sku: { in: aliasSkus, mode: 'insensitive' as const } }]
              : []),
            ...(normalizedWords.length > 0
              ? [
                  {
                    AND: normalizedWords.map((word) => ({
                      OR: [
                        {
                          title: {
                            contains: word,
                            mode: 'insensitive' as const,
                          },
                        },
                        {
                          sku: { contains: word, mode: 'insensitive' as const },
                        },
                      ],
                    })),
                  },
                ]
              : []),
          ],
        },
        include: {
          variants: {
            where: { isActive: true },
            select: {
              id: true,
              sku: true,
              name: true,
              attributes: true,
              imageUrl: true,
              price: true,
              stockQuantity: true,
              isActive: true,
              sampleEnabled: true,
              sampleQuota: true,
              sampleGrantedCount: true,
            },
            orderBy: { createdAt: 'asc' },
          },
          store: {
            select: {
              id: true,
              name: true,
              slug: true,
              logoUrl: true,
              isActive: true,
              isVerified: true,
              onboardingStatus: true,
              policyReturn: true,
              policyWarranty: true,
              policyShipping: true,
              isDeleted: true,
              owner: {
                select: {
                  id: true,
                  fullName: true,
                  isActive: true,
                  collaboratorProfile: {
                    select: {
                      kycStatus: true,
                    },
                  },
                },
              },
            },
          },
        },
      });
    }

    if (!product || product.isDeleted) {
      throw new NotFoundException(
        'PRODUCT_NOT_FOUND: Sản phẩm không tồn tại hoặc đã bị xóa',
      );
    }

    if (!product.store || product.store.isDeleted || !product.store.isActive) {
      throw new NotFoundException(
        'STORE_INACTIVE: Gian hàng cung cấp sản phẩm đã tạm đóng hoặc ngừng hoạt động',
      );
    }

    if (
      !product.store.isVerified ||
      product.store.onboardingStatus !== 'VERIFIED'
    ) {
      throw new NotFoundException(
        'STORE_NOT_VERIFIED: Gian hàng chưa được Ban Quản Trị xác minh.',
      );
    }

    if (!product.store.owner?.isActive) {
      throw new ForbiddenException(
        'STORE_SUSPENDED: Tài khoản chủ gian hàng đang bị tạm khóa, không thể giao dịch',
      );
    }

    // 2. Phân giải Attribution Cookie một cách an toàn qua HMAC Token và DB Session (FR-13)
    const cacheKey = `landing:v2:${product.id}:${visitorIdHash || 'anon'}:catalog-v2-masked-reviews`;
    const cached =
      await this.cacheService.get<ProductLandingResponseDto>(cacheKey);
    if (cached) return cached;

    if (visitorIdHash) {
      try {
        const session = await this.prisma.attributionSession.findUnique({
          where: {
            storeId_visitorIdHash: {
              storeId: product.storeId,
              visitorIdHash,
            },
          },
          include: {
            referralLink: {
              select: {
                id: true,
                collaboratorId: true,
                status: true,
                deletedAt: true,
              },
            },
          },
        });

        if (
          session &&
          session.status === 'ACTIVE' &&
          new Date(session.expiresAt) > new Date() &&
          session.referralLink &&
          session.referralLink.status === 'ACTIVE' &&
          !session.referralLink.deletedAt
        ) {
          attributedCollaboratorId =
            session.collaboratorId || session.referralLink.collaboratorId;
        }
      } catch {
        // Token không hợp lệ thì bỏ qua attribution, không làm hỏng trang landing
      }
    }

    // 3. Tách media assets: Ảnh gallery và video review
    // Chỉ lấy media assets có status === 'APPROVED' và isDeleted === false (FR-15 Mục 8)
    const mediaList = await this.prisma.mediaAsset.findMany({
      where: {
        productId: product.id,
        isDeleted: false,
        status: 'APPROVED',
      },
      include: {
        collaborator: {
          select: {
            id: true,
            fullName: true,
            collaboratorProfile: {
              select: {
                kycStatus: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    const galleryImages: string[] = [];
    const productImageUrl = this.resolveLandingImageUrl(product.imageUrl);
    if (productImageUrl) galleryImages.push(productImageUrl);

    const videoAssets: any[] = [];
    for (const asset of mediaList) {
      if (asset.assetType === 'IMAGE') {
        const imageUrl = this.resolveLandingImageUrl(asset.urlOrContent);
        if (imageUrl && !galleryImages.includes(imageUrl)) galleryImages.push(imageUrl);
      } else if (asset.assetType === 'VIDEO') {
        if (this.isSafeUrl(asset.urlOrContent)) {
          const isReferredKol = Boolean(
            attributedCollaboratorId &&
            asset.collaboratorId === attributedCollaboratorId,
          );

          const isKycVerified =
            asset.collaborator?.collaboratorProfile?.kycStatus === 'VERIFIED';

          videoAssets.push({
            id: asset.id,
            title: asset.title,
            videoUrl: asset.urlOrContent.trim(),
            posterUrl: this.resolveLandingImageUrl(asset.posterUrl) || productImageUrl,
            caption: asset.caption || null,
            kol: {
              id: asset.collaboratorId || null,
              name:
                asset.collaborator?.fullName ||
                (asset.collaboratorId
                  ? 'KOL Đối Tác SCANMS'
                  : product.store.name),
              avatarUrl: null,
              isVerified: isKycVerified,
              badgeLabel: asset.collaboratorId
                ? 'Video review từ KOL'
                : 'Gian hàng cung cấp',
              disclosure: 'Nội dung có liên kết tiếp thị',
            },
            isFeatured: Boolean(asset.isFeatured),
            isReferredKol,
            createdAt: asset.createdAt,
          });
        }
      }
    }

    // Sắp xếp ưu tiên: Video của đúng KOL referral lên đầu -> Video featured -> Các video khác
    videoAssets.sort((a, b) => {
      if (a.isReferredKol && !b.isReferredKol) return -1;
      if (!a.isReferredKol && b.isReferredKol) return 1;
      if (a.isFeatured && !b.isFeatured) return -1;
      if (!a.isFeatured && b.isFeatured) return 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    // 4. Xử lý đánh giá khách hàng (Reviews) & Che PII bảo vệ quyền riêng tư
    const reviews = await this.prisma.productReview.findMany({
      where: {
        productId: product.id,
        isApproved: true,
      },
      include: {
        order: {
          select: {
            id: true,
            status: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    // A direct link can reference an older public review outside the latest 50.
    if (targetReviewId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetReviewId) && !reviews.some(review => review.id === targetReviewId)) {
      const target = await this.prisma.productReview.findFirst({
        where: { id: targetReviewId, productId: product.id, isApproved: true },
        include: { order: { select: { id: true, status: true } } },
      });
      if (target) reviews.push(target);
    }

    const visibleWhere = { productId: product.id, isApproved: true };
    const [reviewStats, replyEvents, photoReviewCount] = await Promise.all([
      this.prisma.productReview.groupBy({ by: ['rating'], where: visibleWhere, _count: { _all: true } }),
      reviews.length ? this.prisma.auditLog.findMany({ where: { action: 'PRODUCT_REVIEW_REPLY', details: { path: ['productId'], equals: product.id } },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] }) : Promise.resolve<import('@prisma/client').AuditLog[]>([]),
      this.prisma.productReview.count({ where: { ...visibleWhere, OR: [
        { images: { isEmpty: false } },
        { AND: [{ reviewImageUrl: { not: null } }, { reviewImageUrl: { not: '' } }] },
      ] } }),
    ]);
    const totalReviews = reviewStats.reduce((sum, row) => sum + row._count._all, 0);
    const starDistribution: Record<number, number> = {
      1: 0,
      2: 0,
      3: 0,
      4: 0,
      5: 0,
    };
    let sumRating = 0;
    reviewStats.forEach(row => { starDistribution[row.rating] = row._count._all; sumRating += row.rating * row._count._all; });

    const formattedReviews = reviews.map((r) => {
      const star = Math.min(5, Math.max(1, r.rating || 5));

      const isVerifiedBuyer = Boolean(
        (r.orderId || (r as any).order?.id) && r.order?.status === 'COMPLETED',
      );

      const reply = replyEvents.find(event => (event.details as any)?.reviewId === r.id);
      const reviewImages = [...new Set([...(r.images || []), r.reviewImageUrl].filter((url): url is string => Boolean(url) && this.isSafeUrl(url)))].slice(0, 10);
      return {
        id: r.id,
        customerName: this.maskCustomerName(r.customerName),
        rating: star,
        comment: maskReviewProfanity(r.comment || ''),
        reviewImageUrl: this.isSafeUrl(r.reviewImageUrl)
          ? r.reviewImageUrl
          : null,
        images: reviewImages,
        video: this.isSafeUrl(r.video) ? r.video : null,
        reply: reply ? { comment: maskReviewProfanity(String((reply.details as any).comment || '')), createdAt: reply.createdAt.toISOString() } : null,
        isVerifiedBuyer,
        createdAt: r.createdAt,
      };
    });

    const averageRating =
      totalReviews > 0 ? Number((sumRating / totalReviews).toFixed(1)) : null;

    // 5. Chính sách cam kết của gian hàng
    const isStoreVerified =
      product.store.isVerified ||
      (product.store.owner as any)?.collaboratorProfile?.kycStatus ===
        'VERIFIED';

    const policies = {
      returnPolicy:
        publicReturnPolicy(product.store.policyReturn) ||
        'Yêu cầu đổi trả trong 14 ngày kể từ khi nhận hàng, kèm ảnh và video mở hộp.',
      warranty:
        product.store.policyWarranty ||
        'Bảo hành chính hãng theo chính sách gian hàng đối tác',
      shipping:
        product.store.policyShipping ||
        'Giao hàng toàn quốc - Được kiểm tra hàng trước khi thanh toán',
      genuineCommitment: 'Cam kết 100% sản phẩm chính hãng từ đối tác SCANMS',
    };

    // 6. Trả về payload an toàn chuẩn hóa cho Landing Page (FR-15)
    const isProductActive = Boolean(product.isActive && !product.isDeleted);
    const availableStock = product.variants?.length
      ? product.variants.reduce(
          (sum, variant) => sum + variant.stockQuantity,
          0,
        )
      : product.stockQuantity;
    const canPurchase = Boolean(isProductActive && availableStock > 0);
    const productStatus = !isProductActive
      ? 'INACTIVE'
      : availableStock <= 0
        ? 'OUT_OF_STOCK'
        : 'ACTIVE';

    const sales = await this.prisma.orderItem.aggregate({
      where: { productId: product.id, order: { status: { in: ['DELIVERED', 'COMPLETED'] } } },
      _sum: { quantity: true },
    });
    const resultPayload: ProductLandingResponseDto = {
      status: productStatus,
      product: {
        id: product.id,
        sku: product.sku,
        soldCount: sales._sum.quantity ?? 0,
        title: product.title,
        status: productStatus,
        categoryName: product.categoryName || 'Sản phẩm tiêu dùng',
        description:
          product.description ||
          'Sản phẩm chính hãng chất lượng cao phân phối bởi các nhãn hàng trực thuộc hệ thống tiếp thị liên kết SCANMS.',
        price: Number(product.price),
        originalPrice: product.originalPrice
          ? Number(product.originalPrice)
          : null,
        imageUrl: productImageUrl || galleryImages[0] || null,
        isActive: isProductActive,
        canPurchase,
        sampleEnabled: product.sampleEnabled,
        sampleAvailable: Boolean(
          product.sampleEnabled &&
          product.sampleGrantedCount < product.sampleQuota,
        ),
        sampleQuotaRemaining: Math.max(
          0,
          product.sampleQuota - product.sampleGrantedCount,
        ),
        variants:
          (product as any).variants?.map((v: any) => ({
            id: v.id,
            sku: v.sku,
            name: v.name,
            attributes: publicVariantAttributes(v.attributes),
            imageUrl: this.resolveLandingImageUrl(v.imageUrl),
            price: Number(v.price ?? product.price),
            stockQuantity: v.stockQuantity,
            isActive: v.isActive,
            sampleEnabled: v.sampleEnabled ?? product.sampleEnabled,
            sampleAvailable: Boolean(
              (v.sampleEnabled ?? product.sampleEnabled) &&
              (v.sampleQuota ?? product.sampleQuota) >
                (v.sampleEnabled !== null || v.sampleQuota !== null
                  ? v.sampleGrantedCount
                  : product.sampleGrantedCount),
            ),
            sampleQuotaRemaining: Math.max(
              0,
              (v.sampleQuota ?? product.sampleQuota) -
                (v.sampleEnabled !== null || v.sampleQuota !== null
                  ? v.sampleGrantedCount
                  : product.sampleGrantedCount),
            ),
          })) || [],
      },
      store: {
        id: product.store.id,
        name: product.store.name,
        slug: product.store.slug,
        logoUrl:
          product.store.logoUrl &&
          !product.store.logoUrl.includes('unsplash.com')
            ? product.store.logoUrl
            : null,
        isVerified: isStoreVerified,
      },
      images: galleryImages,
      videos: videoAssets,
      reviews: {
        averageRating,
        totalReviews,
        photoReviewCount,
        starDistribution,
        items: formattedReviews,
      },
      availability: {
        inStock: availableStock > 0,
        stockQuantity: availableStock,
      },
      policies,
    };

    await this.cacheService.set(cacheKey, resultPayload, 30);

    return resultPayload;
  }

  private resolveLandingImageUrl(url?: string | null): string | null {
    const value = url?.trim();
    if (!value || value.startsWith('//')) return null;
    // Static images hosted by this frontend are served as same-origin paths.
    // Keep the existing host restrictions for every other media URL.
    try {
      const parsed = new URL(value);
      const frontendUrls = [
        this.configService.get<string>('FRONTEND_URL'),
        this.configService.get<string>('PUBLIC_APP_URL'),
      ].filter((origin): origin is string => Boolean(origin));
      if (
        ['http:', 'https:'].includes(parsed.protocol) &&
        !parsed.username && !parsed.password &&
        parsed.pathname.startsWith('/assets/') &&
        frontendUrls.some((origin) => {
          try { return new URL(origin).origin === parsed.origin; } catch { return false; }
        })
      ) return `${parsed.pathname}${parsed.search}`;
    } catch { /* Relative paths are validated below. */ }
    return this.isSafeUrl(value) ? value : null;
  }

  /**
   * Helper kiểm tra URL an toàn chống XSS, URL độc hại và tấn công SSRF (FR-15 Mục 37)
   */
  private isSafeUrl(url?: string | null): boolean {
    if (!url || !url.trim()) return false;
    const trimmed = url.trim();
    const lower = trimmed.toLowerCase();

    if (
      lower.startsWith('javascript:') ||
      lower.startsWith('data:') ||
      lower.startsWith('vbscript:') ||
      lower.includes('<script') ||
      lower.includes('%3cscript')
    ) {
      return false;
    }

    if (lower.startsWith('/')) return true;
    if (!lower.startsWith('http://') && !lower.startsWith('https://'))
      return false;

    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();

      // Chặn IP nội bộ & localhost (Chống SSRF)
      const isPrivateOrLoopback =
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '0.0.0.0' ||
        host === '::1' ||
        host.startsWith('10.') ||
        host.startsWith('192.168.') ||
        /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(host) ||
        host.startsWith('169.254.') ||
        host.endsWith('.local') ||
        host.endsWith('.internal');

      if (isPrivateOrLoopback) return false;

      const extraDomains = (process.env.ALLOWED_MEDIA_DOMAINS || '')
        .split(',')
        .map((d) => d.trim().toLowerCase())
        .filter(Boolean);

      const fullAllowlist = [
        ...ProductsService.ALLOWED_HOST_DOMAINS,
        ...extraDomains,
      ];

      return fullAllowlist.some(
        (allowed) => host === allowed || host.endsWith('.' + allowed),
      );
    } catch {
      return false;
    }
  }

  /**
   * FR-15 Analytics: Ghi nhận sự kiện tương tác từ Landing Page vào hệ thống
   */
  async recordAnalyticsEvent(
    dto: TrackAnalyticsEventDto,
    context?: { ip?: string; userAgent?: string },
  ) {
    const jwtSecret =
      this.configService.get<string>('JWT_SECRET') || process.env.JWT_SECRET;
    if (!jwtSecret?.trim()) {
      throw new InternalServerErrorException('Thiếu khóa bảo mật analytics');
    }

    const ipHash = crypto
      .createHmac('sha256', jwtSecret)
      .update(context?.ip || 'unknown')
      .digest('hex');
    const userAgentHash = crypto
      .createHmac('sha256', jwtSecret)
      .update(context?.userAgent || 'unknown')
      .digest('hex');

    const rateLimit = await this.cacheService.checkRateLimit(
      `landing_analytics:${ipHash}`,
      60,
      60,
    );
    if (!rateLimit.allowed) {
      throw new HttpException(
        'Quá nhiều sự kiện analytics. Vui lòng thử lại sau.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    try {
      await this.prisma.auditLog.create({
        data: {
          eventId: dto.eventId,
          action: `ANALYTICS_${dto.event.toUpperCase()}`,
          details: {
            event: dto.event,
            productId: dto.productId || null,
            storeId: dto.storeId || null,
            metadata: dto.metadata || null,
            ipHash,
            userAgentHash,
            recordedAt: new Date().toISOString(),
          },
          ipAddress: null,
        },
      });
    } catch (error: any) {
      if (error?.code === 'P2002') {
        return { recorded: false, duplicate: true };
      }
      return { recorded: false };
    }
    return { success: true, event: dto.event };
  }

  /**
   * Lấy số tồn kho tức thời của sản phẩm (không cache) — dùng cho polling realtime (FR-16 / Inventory)
   * Trả về: stockQuantity, inStock, lowStock (cảnh báo khi <= 5)
   */
  async getRealtimeStock(idOrSlug: string): Promise<{
    productId: string;
    sku: string;
    stockQuantity: number;
    inStock: boolean;
    lowStock: boolean;
    lowStockThreshold: number;
    status: 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';
    variants: Array<{ id: string; stockQuantity: number; isActive: boolean }>;
  }> {
    const trimmed = idOrSlug.trim();
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        trimmed,
      );

    const product = await this.prisma.product.findFirst({
      where: {
        isDeleted: false,
        moderationStatus: ProductModerationStatus.APPROVED,
        OR: isUuid
          ? [{ id: trimmed }, { sku: { equals: trimmed, mode: 'insensitive' } }]
          : [{ sku: { equals: trimmed, mode: 'insensitive' } }],
        store: {
          isActive: true,
          isDeleted: false,
          isVerified: true,
          onboardingStatus: 'VERIFIED',
          owner: { isActive: true },
        },
      },
      orderBy: { id: 'asc' },
      select: {
        id: true,
        sku: true,
        stockQuantity: true,
        isActive: true,
        isDeleted: true,
        moderationStatus: true,
        store: { select: { isActive: true, isDeleted: true, isVerified: true, onboardingStatus: true, owner: { select: { isActive: true } } } },
        variants: { select: { id: true, stockQuantity: true, isActive: true } },
      },
    });

    if (!product || product.moderationStatus !== 'APPROVED' || !product.store?.isActive || product.store.isDeleted ||
      !product.store.isVerified || product.store.onboardingStatus !== 'VERIFIED' || !product.store.owner.isActive) {
      throw new NotFoundException('Sản phẩm không tồn tại hoặc đã bị xóa.');
    }

    const LOW_STOCK_THRESHOLD = 5;
    const variants = product.variants.map(variant => ({ ...variant,
      stockQuantity: product.isActive && variant.isActive ? Math.max(0, variant.stockQuantity) : 0,
    }));
    const qty = !product.isActive ? 0 : variants.length
      ? variants.reduce((sum, variant) => sum + variant.stockQuantity, 0)
      : Math.max(0, product.stockQuantity ?? 0);
    const inStock = qty > 0 && product.isActive && !product.isDeleted;
    const lowStock = inStock && qty <= LOW_STOCK_THRESHOLD;

    let status: 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';
    if (!inStock) status = 'OUT_OF_STOCK';
    else if (lowStock) status = 'LOW_STOCK';
    else status = 'IN_STOCK';

    return {
      productId: product.id,
      sku: product.sku,
      stockQuantity: qty,
      inStock,
      lowStock,
      lowStockThreshold: LOW_STOCK_THRESHOLD,
      status,
      variants,
    };
  }

  /**
   * Helper che tên khách hàng để bảo vệ quyền riêng tư (FR-15 Mục 19 & 46)
   * Ví dụ: "Nguyễn Đình Tuấn" -> "Nguyễn Đ*** T***"
   */
  private maskCustomerName(name?: string | null): string {
    if (!name || !name.trim()) return 'Khách hàng ẩn danh';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) {
      const single = parts[0];
      return single.length <= 2
        ? single + '***'
        : single[0] + '***' + single[single.length - 1];
    }
    return parts.map((p, idx) => (idx === 0 ? p : p[0] + '***')).join(' ');
  }
}
