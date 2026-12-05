import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ServiceUnavailableException,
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
  ScoreBreakdownDto,
  MatchAnalysisRequestDto,
} from './dto/ai-recommendation.dto';
import { OrderStatus, UserRole } from '@prisma/client';
import { normalizeKolSearch, textMatchesCategory } from './category-match.utils';
import { managedStoreWhere } from '../../common/policies/store-access.policy';
import { matchingScore } from './matching-score.policy';
import { SemanticEmbeddingService } from '../../core/semantic/semantic-embedding.service';
import { creatorProfileText, creatorSpecialtyCategories } from './creator-profile.policy';

@Injectable()
export class AiRecommendationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cacheService: CacheService = NOOP_CACHE_SERVICE,
    @Optional() private readonly semanticMatcher?: SemanticEmbeddingService,
  ) {}

  // ─── 1. GỢI Ý TOP KOLS PHÙ HỢP CHO SẢN PHẨM HOẶC BỘ LỌC ───────────────
  async getRecommendedKols(
    query: RecommendKolsQueryDto,
    currentUserId: string,
    currentUserRole: string,
    onlyCollaboratorId?: string,
    fresh = false,
  ): Promise<AiRecommendationResponseDto> {
    let targetProduct: any = null;
    let targetCategory = query.category;
    let targetPrice = 0;

    // 1. Nếu có productId -> Lấy thông tin sản phẩm cụ thể
    if (query.productId) {
      targetProduct = await this.prisma.product.findFirst({
        where: {
          id: query.productId,
          moderationStatus: 'APPROVED',
          isActive: true,
          isDeleted: false,
          store: { isDeleted: false },
        },
        include: { store: true },
      });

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
    const cacheKey = `ai:recommend:kols:v6:${JSON.stringify([
      currentUserId,
      currentUserRole,
      query.productId ?? null,
      query.category ?? null,
      search,
      query.minTier ?? null,
      query.priceRange ?? PriceRangeFilter.ALL,
      query.minConversionRate ?? null,
      query.limit ?? 5,
      mode,
      onlyCollaboratorId ?? null,
    ])}`;
    const cached = fresh ? undefined :
      await this.cacheService.get<AiRecommendationResponseDto>(cacheKey);
    if (cached) {
      return this.attachCooperationStatuses(
        cached,
        currentUserId,
        currentUserRole,
        targetProduct?.store?.id,
      );
    }

    // 2. Lấy danh sách tất cả Collaborators đủ điều kiện (KYC, Active)
    const collaborators = await this.prisma.user.findMany({
      where: {
        role: UserRole.COLLABORATOR,
        ...(onlyCollaboratorId ? { id: onlyCollaboratorId } : {}),
        isActive: true,
        isDeleted: false,
        collaboratorProfile: { is: { kycStatus: 'VERIFIED' } },
      },
      include: {
        collaboratorProfile: {
          include: { tier: true },
        },
        socialChannels: true,
      },
    });

    const profileCandidates = collaborators.map(creator => ({ id: creator.id, title: creatorProfileText(creator) }))
      .filter(candidate => candidate.title.trim());
    const scoreProfiles = async (category?: string) => {
      if (!category || !profileCandidates.length) return new Map<string, number>();
      if (this.semanticMatcher) {
        try {
          const result = await this.semanticMatcher.rank(category, profileCandidates);
          return new Map(result.items.map(item => [item.id, Math.round(item.similarity)]));
        } catch {
          // Fallback to lexical category matching when transformer model is offline or un-cached
        }
      }
      return new Map(
        profileCandidates.map(candidate => [
          candidate.id,
          textMatchesCategory(candidate.title, category) ? 88 : 45
        ])
      );
    };
    const profileScores = await scoreProfiles(targetCategory);
    const categoryFilterScores = query.category?.trim() && query.category.trim() !== targetCategory
      ? await scoreProfiles(query.category.trim()) : profileScores;

    // 3. Lấy dữ liệu lịch sử đơn hàng, click traffic và hoa hồng của các KOLs
    const [allOrders, allClicks] = await Promise.all([
      this.prisma.order.findMany({
        where: {
          status: { in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
          OR: [
            {
              attributedCollaboratorId: { in: collaborators.map((c) => c.id) },
            },
            {
              orderItems: {
                some: {
                  referralLink: {
                    collaboratorId: { in: collaborators.map((c) => c.id) },
                  },
                },
              },
            },
          ],
        },
        take: 1000,
        orderBy: { createdAt: 'desc' },
        select: {
          attributedCollaboratorId: true,
          orderItems: {
            select: {
              quantity: true,
              unitPrice: true,
              product: { select: { categoryName: true } },
              referralLink: { select: { collaboratorId: true } },
            },
          },
        },
      }),
      this.prisma.clickTrafficLog.groupBy({
        by: ['collaboratorId'],
        where: {
          isValid: true,
          isUnique: true,
          collaboratorId: { in: collaborators.map((c) => c.id) },
        },
        _count: { _all: true },
      }),
    ]);

    // Gom nhóm thống kê theo từng KOL
    const kolStatsMap = new Map<
      string,
      {
        totalOrders: number;
        grossRevenue: number;
        totalClicks: number;
        categoryOrderCounts: Map<string, number>;
        priceSum: number;
        totalUnits: number;
      }
    >();

    for (const c of collaborators) {
      kolStatsMap.set(c.id, {
        totalOrders: 0,
        grossRevenue: 0,
        totalClicks: 0,
        categoryOrderCounts: new Map<string, number>(),
        priceSum: 0,
        totalUnits: 0,
      });
    }

    for (const click of allClicks) {
      if (click.collaboratorId && kolStatsMap.has(click.collaboratorId)) {
        kolStatsMap.get(click.collaboratorId)!.totalClicks += click._count._all;
      }
    }

    for (const order of allOrders) {
      const countedCollaborators = new Set<string>();
      for (const item of order.orderItems) {
        const collaboratorId =
          item.referralLink?.collaboratorId || order.attributedCollaboratorId;
        if (collaboratorId && kolStatsMap.has(collaboratorId)) {
          const stats = kolStatsMap.get(collaboratorId)!;
          if (!countedCollaborators.has(collaboratorId)) {
            stats.totalOrders += 1;
            countedCollaborators.add(collaboratorId);
          }
          const lineRevenue = Number(item.unitPrice) * item.quantity;
          stats.grossRevenue += lineRevenue;
          stats.priceSum += lineRevenue;
          stats.totalUnits += item.quantity;
          const cat = item.product?.categoryName || 'Khác';
          const currentCount = stats.categoryOrderCounts.get(cat) || 0;
          stats.categoryOrderCounts.set(cat, currentCount + item.quantity);
        }
      }
    }

    // 4. Áp dụng Thuật toán AI Matching chấm điểm Affinity Score (0 - 100%)
    const matchResults: KolMatchResultDto[] = [];

    for (const c of collaborators) {
      const stats = kolStatsMap.get(c.id)!;
      const socialChannels = c.socialChannels.filter(
        (channel, index, channels) => {
          const identity = (entry: typeof channel) =>
            `${entry.platformName.toUpperCase()}:${(entry.channelUrl || entry.channelName || entry.id).trim().replace(/\/$/, '').toLowerCase()}`;
          return (
            channels.findIndex(
              (entry) => identity(entry) === identity(channel),
            ) === index
          );
        },
      );
      const tierName = c.collaboratorProfile?.tier?.name || 'Chưa xếp hạng';
      const profileText = creatorProfileText(c);
      if (search && ![
        c.fullName,
        c.email,
        tierName,
        profileText,
        ...socialChannels.map((channel) => channel.channelUrl),
        ...stats.categoryOrderCounts.keys(),
      ].some((value) => normalizeKolSearch(value ?? '').includes(search))) {
        continue;
      }

      // Tiêu chí 1: Điểm trùng khớp ngành hàng (Category Score - 35%)
      let categoryScore = 0;
      let primaryCategory = 'Chưa có lịch sử bán hàng';
      let maxCatCount = 0;
      let categoryMatchSource: 'SALES' | 'PROFILE' | 'NONE' = 'NONE';
      const hasCategoryEvidence = (category: string) =>
        [...stats.categoryOrderCounts.keys()].some((cat) =>
          textMatchesCategory(cat, category),
        ) || textMatchesCategory(profileText, category);
      // A product selects the scoring target, not an implicit exclusion filter.
      // An explicit category filter still narrows the result by evidence.
      if (query.category?.trim() && !hasCategoryEvidence(query.category.trim()) && (categoryFilterScores.get(c.id) ?? 0) < 60)
        continue;

      for (const [cat, count] of stats.categoryOrderCounts.entries()) {
        if (count > maxCatCount) {
          maxCatCount = count;
          primaryCategory = cat;
        }
      }

      if (targetCategory) {
        let directMatchOrders = 0;
        for (const [cat, count] of stats.categoryOrderCounts.entries()) {
          if (textMatchesCategory(cat, targetCategory)) {
            directMatchOrders += count;
          }
        }

        if (directMatchOrders >= 50) categoryScore = 98;
        else if (directMatchOrders >= 20) categoryScore = 92;
        else if (directMatchOrders >= 5) categoryScore = 85;
        else if (directMatchOrders > 0) categoryScore = 75;
        else categoryScore = Math.max(
          profileScores.get(c.id) ?? 0,
          textMatchesCategory(profileText, targetCategory) ? 88 : 0,
        );
        categoryMatchSource = directMatchOrders > 0 ? 'SALES'
          : hasCategoryEvidence(targetCategory) || categoryScore >= 60 ? 'PROFILE' : 'NONE';
      } else if (stats.totalOrders > 0) {
        categoryScore = Math.min(
          100,
          Math.round((stats.totalOrders / 50) * 100),
        );
      }

      // Tiêu chí 2: Điểm tỷ lệ chuyển đổi (Conversion Rate CR% - 25%)
      const conversionRate =
        stats.totalClicks > 0
          ? parseFloat(
              ((stats.totalOrders / stats.totalClicks) * 100).toFixed(2),
            )
          : 0;

      const isColdStart = stats.totalOrders < 5;
      let conversionRateScore = 0;
      if (conversionRate >= 8.0) conversionRateScore = 98;
      else if (conversionRate >= 6.0) conversionRateScore = 92;
      else if (conversionRate >= 4.0) conversionRateScore = 84;
      else if (conversionRate >= 2.0) conversionRateScore = 74;
      else if (conversionRate > 0) conversionRateScore = 65;
      // Reduce the influence of a high CR from only a handful of clicks.
      conversionRateScore = Math.round(
        conversionRateScore * Math.min(1, stats.totalClicks / 30),
      );

      // Lọc điều kiện minConversionRate nếu có (bỏ qua khi đang quét riêng chế độ Cold Start)
      if (
        mode !== KolRecommendationMode.COLD_START &&
        query.minConversionRate !== undefined &&
        conversionRate < query.minConversionRate
      ) {
        continue;
      }

      // Tiêu chí 3: Điểm cấp bậc & mạng xã hội (Tier & Social Score - 20%)
      let tierAndSocialScore = 0;
      const tierNormalized = tierName.toUpperCase();
      if (
        tierNormalized.includes('KIM CƯƠNG') ||
        tierNormalized.includes('DIAMOND')
      )
        tierAndSocialScore = 98;
      else if (
        tierNormalized.includes('BẠCH KIM') ||
        tierNormalized.includes('PLATINUM')
      )
        tierAndSocialScore = 90;
      else if (
        tierNormalized.includes('VÀNG') ||
        tierNormalized.includes('GOLD')
      )
        tierAndSocialScore = 80;
      else if (
        tierNormalized.includes('BẠC') ||
        tierNormalized.includes('SILVER')
      )
        tierAndSocialScore = 70;
      else if (
        tierNormalized.includes('ĐỒNG') ||
        tierNormalized.includes('BRONZE')
      )
        tierAndSocialScore = 60;

      // Lọc điều kiện minTier nếu có
      if (query.minTier) {
        const minTierNorm = query.minTier.toUpperCase();
        if (minTierNorm === 'BRONZE' && tierAndSocialScore < 60) continue;
        if (minTierNorm === 'DIAMOND' && tierAndSocialScore < 95) continue;
        if (minTierNorm === 'PLATINUM' && tierAndSocialScore < 88) continue;
        if (minTierNorm === 'GOLD' && tierAndSocialScore < 78) continue;
        if (minTierNorm === 'SILVER' && tierAndSocialScore < 68) continue;
      }

      // Thưởng điểm Follower MXH
      const totalFollowers = socialChannels.reduce(
        (sum, ch) => sum + (ch.followerCount || 0),
        0,
      );
      if (totalFollowers >= 500000)
        tierAndSocialScore = Math.min(100, tierAndSocialScore + 5);
      else if (totalFollowers >= 100000)
        tierAndSocialScore = Math.min(100, tierAndSocialScore + 3);
      else if (isColdStart && totalFollowers >= 50000)
        tierAndSocialScore = Math.max(tierAndSocialScore, 75);

      // Tiêu chí 4: Điểm phù hợp phân khúc giá (Price Fit Score - 20%)
      let priceFitScore = 0;
      const avgOrderValue =
        stats.totalUnits > 0 ? stats.priceSum / stats.totalUnits : 0;

      if (targetPrice > 0 && avgOrderValue > 0) {
        const ratio =
          Math.min(targetPrice, avgOrderValue) /
          Math.max(targetPrice, avgOrderValue);
        priceFitScore = Math.round(60 + ratio * 38);
      }

      // Lọc điều kiện PriceRangeFilter (bỏ qua khi đang quét riêng chế độ Cold Start)
      if (
        mode !== KolRecommendationMode.COLD_START &&
        query.priceRange &&
        query.priceRange !== PriceRangeFilter.ALL
      ) {
        const evalPrice = avgOrderValue;
        if (evalPrice <= 0) continue;
        if (
          query.priceRange === PriceRangeFilter.UNDER_200K &&
          evalPrice >= 200000
        )
          continue;
        if (
          query.priceRange === PriceRangeFilter.FROM_200K_TO_500K &&
          (evalPrice < 200000 || evalPrice > 500000)
        )
          continue;
        if (
          query.priceRange === PriceRangeFilter.FROM_500K_TO_1M &&
          (evalPrice < 500000 || evalPrice > 1000000)
        )
          continue;
        if (
          query.priceRange === PriceRangeFilter.OVER_1M &&
          evalPrice <= 1000000
        )
          continue;
      }

      // 5. TỔNG HỢP MATCH SCORE (Công thức ma trận trọng số)
      // Profile evidence drives cold start; after five orders performance dominates.
      const weighting = matchingScore(stats.totalOrders, totalFollowers, categoryScore, conversionRateScore, priceFitScore, tierAndSocialScore);
      const finalMatchScore = weighting.score;

      // Đánh giá mức độ
      let matchLevel = 'Phù Hợp';
      if (finalMatchScore >= 90) matchLevel = 'Siêu Phù Hợp (Top Pick)';
      else if (finalMatchScore >= 78) matchLevel = 'Rất Phù Hợp';
      else if (finalMatchScore >= 65) matchLevel = 'Phù Hợp';
      else matchLevel = 'Tiềm Năng';
      const isRisingStar = isColdStart;
      if (isRisingStar) matchLevel = '✨ Tiềm Năng Mới (Rising Star)';

      // 6. Sinh lời giải thích AI tự nhiên (Explainable AI Reasoning)
      const aiReasoning = this.generateAiReasoning(
        c.fullName,
        targetProduct?.title || 'Sản phẩm của Shop',
        targetCategory || 'Ngành hàng thế mạnh',
        conversionRate,
        tierName,
        finalMatchScore,
        stats.totalOrders,
        categoryMatchSource,
      );

      // 7. Tạo 3 điểm mạnh cốt lõi (Key Strengths)
      const keyStrengths = this.generateKeyStrengths(
        tierName,
        primaryCategory,
        stats.totalOrders,
        totalFollowers,
      );

      const scoreBreakdown: ScoreBreakdownDto = {
        categoryScore,
        conversionRateScore,
        tierAndSocialScore: isColdStart ? weighting.socialScore : tierAndSocialScore,
        priceFitScore,
      };

      matchResults.push({
        collaboratorId: c.id,
        fullName: c.fullName,
        email: c.email,
        avatarUrl: c.collaboratorProfile?.avatarUrl || c.avatarUrl || undefined,
        tierName,
        bio: c.collaboratorProfile?.bio || 'Chưa cập nhật giới thiệu',
        matchScore: finalMatchScore,
        matchLevel,
        categoryMatchSource,
        isRisingStar,
        scoringMode: weighting.mode,
        scoringWeights: weighting.weights,
        matchedCategory: categoryMatchSource !== 'NONE' ? targetCategory : undefined,
        specialtyCategories: creatorSpecialtyCategories(c.collaboratorProfile?.socialLinksJson),
        scoreBreakdown,
        aiReasoning,
        keyStrengths,
        socialChannels: socialChannels.map((s) => ({
          platform: s.platformName,
          channelName: s.channelName || s.channelUrl || 'Kênh MXH',
          channelUrl: s.channelUrl,
          followerCount: s.followerCount || 0,
          isPrimary: s.isPrimary,
        })),
        lifetimeStats: {
          totalClicks: stats.totalClicks,
          dataConfidence:
            stats.totalOrders >= 20 && stats.totalClicks >= 100
              ? 'HIGH'
              : stats.totalOrders >= 5 && stats.totalClicks >= 30
                ? 'MEDIUM'
                : 'LOW',
          totalOrders: stats.totalOrders,
          grossRevenue: stats.grossRevenue,
          conversionRate,
          avgSellingPrice: Math.round(avgOrderValue),
          primaryCategory,
        },
      });
    }

    // Sắp xếp giảm dần theo Điểm tương thích AI (Match Score)
    matchResults.sort(
      (a, b) =>
        b.matchScore - a.matchScore ||
        b.lifetimeStats.conversionRate - a.lifetimeStats.conversionRate,
    );

    const performanceCount = matchResults.filter(
      (k) => k.scoringMode === 'PERFORMANCE',
    ).length;
    const coldStartCount = matchResults.filter(
      (k) => k.scoringMode === 'COLD_START',
    ).length;

    const modeFilteredResults =
      mode === KolRecommendationMode.PERFORMANCE
        ? matchResults.filter((k) => k.scoringMode === 'PERFORMANCE')
        : mode === KolRecommendationMode.COLD_START
          ? matchResults.filter((k) => k.scoringMode === 'COLD_START')
          : matchResults;

    const limit = query.limit || 5;
    const topRecommended = modeFilteredResults.slice(0, limit);

    const recommendationResult: AiRecommendationResponseDto = {
      calculatedAt: new Date().toISOString(),
      targetProduct: targetProduct
        ? {
            productId: targetProduct.id,
            title: targetProduct.title,
            category: targetCategory || 'Chưa phân loại',
            price: targetPrice,
            imageUrl: targetProduct.imageUrl,
            commissionRate: Number(
              targetProduct.customCommissionRate ??
                targetProduct.store.defaultCommissionRate ??
                0,
            ),
          }
        : undefined,
      totalKolsScanned: collaborators.length,
      recommendedKols: topRecommended,
      summaryCounts: {
        performanceCount,
        coldStartCount,
      },
    };
    await this.cacheService.set(cacheKey, recommendationResult, 120);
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
  private generateAiReasoning(
    kolName: string,
    productTitle: string,
    category: string,
    cr: number,
    tier: string,
    score: number,
    orders: number,
    categorySource: 'SALES' | 'PROFILE' | 'NONE',
  ): string {
    const categoryEvidence =
      categorySource === 'PROFILE'
        ? ` Hồ sơ/kênh có nội dung liên quan đến ${category}; chưa có đơn hoàn tất trong ngành này.`
        : categorySource === 'SALES'
          ? ` Có lịch sử đơn hoàn tất trong nhóm ngành ${category}.`
          : '';
    if (!orders)
      return `${kolName} chưa có đơn affiliate hoàn tất trên SCANMS. Điểm ${score}/100 chủ yếu dựa trên hồ sơ; chưa đủ dữ liệu để đánh giá hiệu quả bán "${productTitle}".${categoryEvidence}`;
    return `${kolName}: ${score}/100 điểm gợi ý cho "${productTitle}" với ngành mục tiêu ${category}.${categoryEvidence} Căn cứ chung: ${orders} đơn affiliate đã giao/hoàn tất trên SCANMS, tỷ lệ đơn trên lượt nhấp hợp lệ duy nhất ${cr}% và hạng ${tier}. Điểm dùng để xếp hạng tham khảo, không phải xác suất chốt đơn.`;
  }

  private generateKeyStrengths(
    tier: string,
    category: string,
    orders: number,
    followers: number,
  ): string[] {
    const strengths: string[] = [];
    strengths.push(
      orders
        ? `${orders} đơn affiliate đã giao/hoàn tất`
        : 'Chưa có đơn affiliate hoàn tất',
    );
    if (orders) strengths.push(`Ngành bán nhiều nhất: ${category}`);
    strengths.push(`Hạng: ${tier}`);
    if (followers > 0)
      strengths.push(
        `${followers.toLocaleString('vi-VN')} người theo dõi do hồ sơ kênh cung cấp`,
      );

    return strengths.slice(0, 3);
  }
}
