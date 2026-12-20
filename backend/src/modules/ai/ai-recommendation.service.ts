import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Optional,
} from '@nestjs/common';
import { PrismaService } from '../../core/database/prisma.service';
import {
  CacheService,
  NOOP_CACHE_SERVICE,
} from '../../core/cache/cache.service';
import {
  RecommendKolsQueryDto,
  KolMatchResultDto,
  AiRecommendationResponseDto,
  PriceRangeFilter,
  KolRecommendationMode,
  MatchAnalysisRequestDto,
} from './dto/ai-recommendation.dto';
import { UserRole } from '@prisma/client';
import { normalizeKolSearch } from './category-match.utils';
import { managedStoreWhere } from '../../common/policies/store-access.policy';
import { resolveMatchingWeights } from './matching-ranking.policy';
import { buildMatchingRecommendation, prepareMatchingData } from './matching-engine';
import { MatchingConfigService } from './matching-config.service';
import { AiFraudService } from './ai-fraud.service';
import { SemanticEmbeddingService } from '../../core/semantic/semantic-embedding.service';

@Injectable()
export class AiRecommendationService {
  // Share only the expensive inputs across controls. Recheck access before every use.
  private readonly scans = new Map<string, {
    expires: number;
    pending: ReturnType<typeof prepareMatchingData>;
  }>();
  constructor(
    private readonly prisma: PrismaService,
    private readonly cacheService: CacheService = NOOP_CACHE_SERVICE,
    @Optional() private readonly semanticMatcher?: SemanticEmbeddingService,
    @Optional() private readonly fraudService?: AiFraudService,
    @Optional() private readonly configService?: MatchingConfigService,
  ) {}

  onApplicationBootstrap() {
    if (process.env.NODE_ENV === 'test' || !this.semanticMatcher) return;
    // Warm only reusable text embeddings. Never cache a user's results or permissions here.
    void this.warmProfiles().catch(() => undefined);
  }

  private async warmProfiles() {
    const matcher = this.semanticMatcher;
    if (!matcher || !(await matcher.warmLocalModel())) return;
    const { profiles } = await prepareMatchingData(this.prisma, null, undefined);
    if (profiles.length && profiles.length <= 64) {
      await matcher.rank(profiles[0].title, profiles.slice(1));
    }
  }

  // ─── 1. GỢI Ý TOP KOLS PHÙ HỢP CHO SẢN PHẨM HOẶC BỘ LỌC ───────────────
  async getRecommendedKols(
    query: RecommendKolsQueryDto,
    currentUserId: string,
    currentUserRole: string,
    onlyCollaboratorId?: string,
    fresh = false,
  ): Promise<AiRecommendationResponseDto> {
    if (query.resultScope === 'all' && currentUserRole !== UserRole.SYSTEM_ADMIN &&
        currentUserRole !== UserRole.SYSTEM_MANAGER) {
      throw new ForbiddenException('Chỉ quản trị và vận hành được xem toàn bộ gợi ý.');
    }
    const weights = resolveMatchingWeights(query.campaignGoal, query.weights);
    let targetProduct: any = null;
    let targetCategory = query.category;
    let targetPrice = 0;

    // 1. Nếu có productId -> Lấy thông tin sản phẩm cụ thể
    const [product, policy] = await Promise.all([
      query.productId ? this.prisma.product.findFirst({
        where: {
          id: query.productId,
          moderationStatus: 'APPROVED',
          isActive: true,
          isDeleted: false,
          store: { isDeleted: false },
        },
        select: {
          id: true, categoryName: true, price: true, title: true, description: true,
          imageUrl: true, customCommissionRate: true, updatedAt: true, storeId: true,
          store: { select: { id: true, ownerId: true, defaultCommissionRate: true } },
        },
      }) : null,
      this.configService?.current(),
    ]);
    if (query.productId) {
      targetProduct = product;

      if (!targetProduct) {
        throw new NotFoundException(
          `Không tìm thấy sản phẩm với ID: ${query.productId}`,
        );
      }

      if (
        currentUserRole === UserRole.SHOP_MANAGER &&
        targetProduct.store.ownerId !== currentUserId
      ) {
        const managedStore = await this.prisma.store.findFirst({
          where: {
            ...managedStoreWhere(currentUserId),
            id: targetProduct.store.id,
          },
          select: { id: true },
        });
        if (!managedStore) {
          throw new ForbiddenException(
            'Chỉ được quét KOL cho sản phẩm của gian hàng mình.',
          );
        }
      }
      targetCategory =
        targetProduct.categoryName?.trim() ||
        query.category?.trim() ||
        undefined;
      if (!targetCategory)
        throw new BadRequestException(
          'Sản phẩm chưa có ngành hàng. Hãy chọn ngành hàng trong bộ lọc trước khi đối sánh KOL.',
        );
      targetPrice = Number(targetProduct.price || 0);
    }

    const mode = query.mode ?? KolRecommendationMode.ALL;
    const search = normalizeKolSearch(query.search ?? '');
    // Authorization and product eligibility must run even when the result is cached.
    // Include every filter and the caller to prevent cross-shop/filter cache reuse.
    const scope = JSON.stringify([currentUserId, currentUserRole, query.productId, targetCategory,
      targetProduct?.updatedAt, targetPrice, targetProduct?.storeId]);
    const cacheKey = `ai:recommend:kols:v18:${JSON.stringify([
      policy?.revision, Boolean(query.weights),
      scope,
      currentUserId,
      currentUserRole,
      query.productId ?? null,
      query.category ?? null,
      search,
      query.minTier ?? null,
      query.priceRange ?? PriceRangeFilter.ALL,
      query.minConversionRate ?? null,
      query.resultScope ?? query.limit ?? 5,
      mode, query.campaignGoal, weights,
      onlyCollaboratorId ?? null,
    ])}`;
    const cached = fresh ? undefined :
      await this.cacheService.get<AiRecommendationResponseDto>(cacheKey);
    const now = Date.now();
    for (const [key, value] of this.scans) if (value.expires <= now) this.scans.delete(key);
    let scan = this.scans.get(scope);
    if (cached && (!scan || cached.calculatedAt === (await scan.pending).now.toISOString())) {
      return this.attachCooperationStatuses(
        cached,
        currentUserId,
        currentUserRole,
        targetProduct?.store?.id,
      );
    }

    if (!scan || fresh) {
      if (this.scans.size >= 16) this.scans.delete(this.scans.keys().next().value!);
      const pending = prepareMatchingData(this.prisma, targetProduct, targetCategory, this.semanticMatcher, this.fraudService);
      scan = { pending, expires: now + 30_000 };
      this.scans.set(scope, scan);
      pending.catch(() => {
        if (this.scans.get(scope)?.pending === pending) this.scans.delete(scope);
      });
    }
    const data = await scan.pending;
    const recommendationResult = buildMatchingRecommendation(data, query, targetProduct, targetCategory, onlyCollaboratorId, policy?.config);
    if (this.scans.get(scope) === scan)
      await this.cacheService.set(cacheKey, recommendationResult, Math.max(1, Math.ceil((scan.expires - Date.now()) / 1000)));
    return this.attachCooperationStatuses(
      recommendationResult,
      currentUserId,
      currentUserRole,
      targetProduct?.store?.id,
    );
  }

  private async attachCooperationStatuses(
    result: AiRecommendationResponseDto,
    currentUserId: string,
    currentUserRole: string,
    explicitStoreId?: string,
  ): Promise<AiRecommendationResponseDto> {
    if (
      !result.recommendedKols?.length ||
      typeof this.prisma.storeCollaborator?.findMany !== 'function'
    ) {
      return result;
    }
    let storeId = explicitStoreId;
    if (
      !storeId &&
      currentUserRole === UserRole.SHOP_MANAGER &&
      typeof this.prisma.store?.findFirst === 'function'
    ) {
      const owned = await this.prisma.store.findFirst({
        where: managedStoreWhere(currentUserId),
        orderBy: { createdAt: 'asc' },
        select: { id: true },
      });
      storeId = owned?.id;
    }
    if (!storeId) return result;
    const ids = result.recommendedKols.map((k) => k.collaboratorId);
    const relations = await this.prisma.storeCollaborator.findMany({
      where: { storeId, collaboratorId: { in: ids } },
      select: {
        id: true,
        collaboratorId: true,
        status: true,
        requestedByKol: true,
      },
    });
    const byKol = new Map(relations.map((r) => [r.collaboratorId, r]));
    return {
      ...result,
      recommendedKols: result.recommendedKols.map((kol) => {
        const rel = byKol.get(kol.collaboratorId);
        return rel
          ? {
              ...kol,
              cooperationId: rel.id,
              cooperationStatus: rel.status,
              requestedByKol: rel.requestedByKol,
            }
          : kol;
      }),
    };
  }

  // ─── 2. PHÂN TÍCH CHUYÊN SÂU 1-1 GIỮA 1 SẢN PHẨM VÀ 1 KOL CỤ THỂ ─────
  async analyzeMatch(
    dto: MatchAnalysisRequestDto,
    currentUserId: string,
    currentUserRole: string,
  ) {
    const res = await this.getRecommendedKols(
      { productId: dto.productId, limit: 100 },
      currentUserId,
      currentUserRole,
      dto.collaboratorId,
    );

    const found = res.recommendedKols.find(
      (k) => k.collaboratorId === dto.collaboratorId,
    );
    if (!found) {
      throw new NotFoundException(
        'Không tìm thấy dữ liệu đối sánh cho KOL được chọn.',
      );
    }

    return {
      productId: dto.productId,
      targetProduct: res.targetProduct,
      collaborator: found,
      kolAnalysis: found,
      recommendationAction:
        found.matchScore >= 80
          ? 'Khuyến nghị gửi ngay Thẻ Mời Thỏa thuận Độc quyền với mức thù lao ưu đãi.'
          : 'Có thể gửi sản phẩm mẫu để KOL trải nghiệm trước khi ký hợp tác độc quyền.',
    };
  }

  // ─── 3. HELPER SINH LỜI GIẢI THÍCH AI REASONING ────────────────────────
}
