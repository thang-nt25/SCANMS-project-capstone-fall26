import type { PrismaService } from '../../core/database/prisma.service';
import type { SemanticEmbeddingService } from '../../core/semantic/semantic-embedding.service';
import type { AiFraudService } from './ai-fraud.service';
import {
  AXES,
  MATCHING_CONFIG,
  clamp,
  timeDecay,
  gaussianPriceFit,
  classifyFollowerTier,
  logPercentileReach,
  computeBm25Scores,
  rrfBlend,
  smoothedTrustScore,
  bayesianConversion,
  resolveMatchingWeights,
  rankMatchingCohort,
  potentialWeights,
} from './matching-ranking.policy';
import { parseChannelRubric, rubricTrustDelta } from '../kyc/channel-rubric.policy';
import {
  normalizeKolSearch,
  textMatchesCategory,
} from './category-match.utils';
import {
  creatorProfileText,
  creatorSpecialtyCategories,
} from './creator-profile.policy';
import { UserRole } from '@prisma/client';
import { configBands, configWeights, defaults, resolveEffectiveConfig, type MatchingConfig } from './matching-config.service';
import {
  RecommendKolsQueryDto,
  KolMatchResultDto,
  AiRecommendationResponseDto,
} from './dto/ai-recommendation.dto';

/** Read-only matching pipeline. Business filters run after cohort scoring. */
export async function prepareMatchingData(
  prisma: PrismaService,
  targetProduct: any,
  targetCategory: string | undefined,
  semantic?: SemanticEmbeddingService,
  fraud?: AiFraudService,
) {
  const now = new Date(),
    since = new Date(now.getTime() - 365 * 86400000);
  const creators = await prisma.user.findMany({
    orderBy: { id: 'asc' },
    where: {
      role: UserRole.COLLABORATOR,
      isActive: true,
      isDeleted: false,
      collaboratorProfile: { is: { kycStatus: 'VERIFIED' } },
    },
    select: {
      id: true, fullName: true, email: true, avatarUrl: true,
      collaboratorProfile: { select: {
        tierId: true, tier: { select: { name: true } }, avatarUrl: true, bio: true, socialLinksJson: true,
        sampleRequestsBlockedAt: true, dealViolationCount: true, dealCooldownUntil: true,
      } },
      socialChannels: { orderBy: { id: 'asc' }, select: {
        platformName: true, channelUrl: true, channelName: true, followerCount: true, isPrimary: true,
      } },
    },
  });
  const ids = creators.map((c) => c.id);
  const [orders, clicks, samples, tiers, risks] = await Promise.all([
    prisma.order.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      where: {
        status: { in: ['DELIVERED', 'COMPLETED', 'RETURNED'] },
        createdAt: { gte: since },
        OR: [
          { attributedCollaboratorId: { in: ids } },
          {
            orderItems: {
              some: { referralLink: { collaboratorId: { in: ids } } },
            },
          },
        ],
      },
      select: {
        id: true,
        createdAt: true,
        status: true,
        attributedCollaboratorId: true,
        refunds: { where: { status: 'COMPLETED' }, select: { id: true } },
        returnRequests: {
          where: {
            resolution: 'REFUND',
            refund: { is: { status: 'SUCCEEDED' } },
          },
          select: { id: true },
        },
        orderItems: {
          orderBy: { id: 'asc' },
          select: {
            quantity: true,
            unitPrice: true,
            product: { select: { categoryName: true, title: true } },
            referralLink: { select: { collaboratorId: true } },
          },
        },
      },
    }),
    prisma.clickTrafficLog.groupBy({
      by: ['collaboratorId'],
      where: {
        collaboratorId: { in: ids },
        isValid: true,
        isUnique: true,
        createdAt: { gte: since },
      },
      _count: { _all: true },
    }),
    prisma.sampleProductRequest.findMany({
      where: { collaboratorId: { in: ids }, receivedAt: { gte: since } },
      orderBy: [{ receivedAt: 'desc' }, { id: 'asc' }],
      select: {
        collaboratorId: true,
        deadlineAt: true,
        videoSubmittedAt: true,
        videoTitle: true,
        _count: { select: { videoAssets: true } },
        videoAssets: {
          where: { status: 'APPROVED', isDeleted: false, assetType: 'VIDEO' },
          select: { title: true, caption: true },
          orderBy: [{ createdAt: 'desc' }, { id: 'asc' }], take: 3,
        },
        status: true,
      },
    }),
    prisma.collaboratorTier.findMany({
      orderBy: { minRevenueThreshold: 'asc' },
      select: { id: true, name: true },
    }),
    fraud
      ? fraud.matchingRiskSignals(ids, since)
      : Promise.resolve(new Map<string, number>()),
  ]);
  const stats = new Map(
    ids.map((id) => [
      id,
      {
        orders: 0,
        delivered: 0,
        refunded: 0,
        clicks: 0,
        revenue: 0,
        units: 0,
        recent: 0,
        categoryRevenue: new Map<string, number>(),
        categories: new Map<string, number>(),
        titles: new Set<string>(),
      },
    ]),
  );
  for (const row of clicks)
    if (row.collaboratorId && stats.has(row.collaboratorId))
      stats.get(row.collaboratorId)!.clicks = row._count._all;
  for (const order of orders) {
    const counted = new Set<string>();
    const refunded =
      order.status === 'RETURNED' ||
      (order.refunds?.length ?? 0) > 0 ||
      (order.returnRequests?.length ?? 0) > 0;
    for (const item of order.orderItems) {
      // A line-specific referral wins; never credit all basket lines to every KOL.
      const id =
        item.referralLink?.collaboratorId || order.attributedCollaboratorId;
      const row = id ? stats.get(id) : null;
      if (!row || !id) continue;
      if (!counted.has(id)) {
        row.delivered++;
        if (refunded) row.refunded++;
        else row.orders++;
        counted.add(id);
      }
      if (refunded) continue;
      const amount = Math.max(0, Number(item.unitPrice) * item.quantity);
      const category = item.product?.categoryName || 'Khác';
      const recent = amount * timeDecay(order.createdAt, now);
      row.revenue += amount;
      row.units += Math.max(0, item.quantity);
      row.recent += recent;
      row.categories.set(
        category,
        (row.categories.get(category) ?? 0) + item.quantity,
      );
      row.categoryRevenue.set(
        category,
        (row.categoryRevenue.get(category) ?? 0) + recent,
      );
      if (item.product?.title) row.titles.add(item.product.title);
    }
  }
  const sampleStats = new Map<string, { due: number; onTime: number }>();
  for (const sample of samples) {
    if (
      ['CANCELLED', 'REJECTED', 'DELIVERY_ISSUE'].includes(sample.status) ||
      !sample.deadlineAt ||
      (sample.deadlineAt > now && !sample.videoSubmittedAt)
    )
      continue;
    const row = sampleStats.get(sample.collaboratorId) ?? { due: 0, onTime: 0 };
    row.due++;
    if (sample.videoSubmittedAt && sample.videoSubmittedAt <= sample.deadlineAt)
      row.onTime++;
    sampleStats.set(sample.collaboratorId, row);
  }
  const values = [...stats.values()];
  const totalClicks = values.reduce((sum, row) => sum + row.clicks, 0);
  const prior =
    (values.reduce((sum, row) => sum + Math.min(row.orders, row.clicks), 0) +
      MATCHING_CONFIG.fallbackConversion * MATCHING_CONFIG.priorClicks) /
    (totalClicks + MATCHING_CONFIG.priorClicks);
  const units = values.reduce((sum, row) => sum + row.units, 0);
  const benchmark = units
    ? values.reduce((sum, row) => sum + row.revenue, 0) / units
    : Number(targetProduct?.price || 0);
  let semanticSource = 'PROFILE_LEXICAL_FALLBACK';
  // Keep approved content separate from profile claims. Never return raw captions.
  const content = new Map<string, Set<string>>();
  for (const sample of samples) {
    if (sample.status !== 'COMPLETED') continue;
    const texts = content.get(sample.collaboratorId) ?? new Set<string>();
    const videos = sample.videoAssets ?? [];
    for (const video of videos) {
      const text = [video.title, video.caption].filter(Boolean).join(' ').trim();
      if (text) texts.add(text.slice(0, 600));
    }
    if (!sample._count?.videoAssets && !videos.length && sample.videoTitle?.trim()) texts.add(sample.videoTitle.trim());
    if (texts.size) content.set(sample.collaboratorId, texts);
  }
  const profiles = creators
    .map((c) => ({
      id: c.id,
      title: [
        creatorProfileText(c),
        ...[...stats.get(c.id)!.titles].slice(0, 30),
      ]
        .join(' ')
        .slice(0, 6000),
    }))
    .filter((c) => c.title.trim());
  const targetText = [
    targetProduct?.title,
    targetCategory,
    targetProduct?.description,
  ]
    .filter(Boolean)
    .join(' ')
    .replace(/<[^>]*>/g, ' ')
    .slice(0, 6000);
  if (!targetText) semanticSource = 'NO_TARGET';
  const semanticScores = new Map<string, number>();
  if (targetText && (profiles.length || content.size) && semantic) {
    try {
      const result = await semantic.rank(targetText, [
        ...profiles,
        ...Array.from(content, ([id, texts]) => ({
          id: 'video:' + id, title: [...texts].slice(0, 10).join(' ').slice(0, 6000),
        })),
      ]);
      for (const row of result.items)
        semanticScores.set(row.id, clamp(row.similarity));
      semanticSource = 'MULTILINGUAL_SENTENCE_EMBEDDING';
    } catch {
      /* Degraded mode is returned explicitly in evidence and model metadata. */
    }
  }
  const bm25Scores = targetText
    ? computeBm25Scores(
        targetText,
        profiles.map((p) => ({ id: p.id, text: p.title })),
      )
    : new Map<string, number>();
  const hybridScores = targetText
    ? rrfBlend([bm25Scores, semanticScores], creators.map((c) => c.id))
    : new Map<string, number>();
  return { now, creators, stats, tiers, risks, sampleStats, prior, benchmark, semanticSource, semanticScores, bm25Scores, hybridScores, profiles, content };
}

export function buildMatchingRecommendation(
  data: Awaited<ReturnType<typeof prepareMatchingData>>,
  query: RecommendKolsQueryDto,
  targetProduct: any,
  targetCategory: string | undefined,
  onlyId?: string,
  config: MatchingConfig = defaults,
): AiRecommendationResponseDto {
  const { now, creators, stats, tiers, risks, sampleStats, prior, benchmark, semanticSource, semanticScores, bm25Scores, hybridScores } = data;
  const effectiveConfig = resolveEffectiveConfig(
    config,
    targetProduct?.storeId ?? targetProduct?.store?.id ?? null,
  );
  const formula = effectiveConfig.formula;
  const performanceWeights = resolveMatchingWeights(query.campaignGoal, query.weights ?? configWeights(effectiveConfig, query.campaignGoal));
  const coldWeights = potentialWeights(query.campaignGoal, (query.mode === 'COLD_START' ? query.weights : undefined) ?? configWeights(effectiveConfig, query.campaignGoal, true));
  const bands = configBands(effectiveConfig);

  // Build per-platform log10(followers + 1) cohorts for cliff-free percentile normalization.
  const cohortLogByPlatform = new Map<string, number[]>();
  for (const creator of creators) {
    for (const ch of creator.socialChannels) {
      const key = String(ch.platformName);
      const list = cohortLogByPlatform.get(key) ?? [];
      list.push(Math.log10(Math.max(0, ch.followerCount) + 1));
      cohortLogByPlatform.set(key, list);
    }
  }
  const allowed = new Set<string>();
  const results: KolMatchResultDto[] = creators.map((c) => {
    const row = stats.get(c.id)!;
    const profile = creatorProfileText(c);
    const channels = c.socialChannels.filter(
      (channel, index, all) =>
        all.findIndex(
          (other) =>
            `${other.platformName}:${other.channelUrl.trim().replace(/\/$/, '').toLowerCase()}` ===
            `${channel.platformName}:${channel.channelUrl.trim().replace(/\/$/, '').toLowerCase()}`,
        ) === index,
    );
    const tierIndex = tiers.findIndex(
      (tier) =>
        tier.id === c.collaboratorProfile?.tierId ||
        tier.name === c.collaboratorProfile?.tier?.name,
    );
    const tierName = c.collaboratorProfile?.tier?.name || 'Chưa xếp hạng';
    const followers = channels.reduce(
      (sum, ch) => sum + Math.max(0, ch.followerCount),
      0,
    );
    const primaryCategory =
      [...row.categories].sort((a, b) => b[1] - a[1])[0]?.[0] ||
      'Chưa có lịch sử bán hàng';
    const relevantSales = targetCategory
      ? [...row.categoryRevenue]
          .filter(([cat]) => textMatchesCategory(cat, targetCategory))
          .reduce((sum, [, amount]) => sum + amount, 0)
      : row.recent;
    const profileMatch = targetCategory
      ? textMatchesCategory(profile, targetCategory)
      : Boolean(profile.trim());
    const primaryChannel =
      channels.find((ch) => ch.isPrimary) ??
      [...channels].sort((a, b) => b.followerCount - a.followerCount)[0];
    const maxFollowers = channels.reduce((m, ch) => Math.max(m, Math.max(0, ch.followerCount)), 0);
    const followerTier = classifyFollowerTier(maxFollowers);
    const rubric = parseChannelRubric(c.collaboratorProfile?.socialLinksJson);
    const verifiedChannelCount = rubric.status === 'EKYC_VERIFIED' ? channels.length : 0;
    const primaryPlatformLog = primaryChannel
      ? cohortLogByPlatform.get(String(primaryChannel.platformName)) ?? []
      : [];
    const platformReach = logPercentileReach(
      primaryChannel?.followerCount ?? 0,
      primaryPlatformLog,
      verifiedChannelCount,
    );
    const cold = row.orders < formula.minOrdersForPerformance;
    const tierScore = cold ? null : tierIndex < 0 || tiers.length < 2
      ? 0 : (tierIndex / (tiers.length - 1)) * 100;
    const specialties = creatorSpecialtyCategories(c.collaboratorProfile?.socialLinksJson);
    const exact = targetCategory && specialties.some(cat =>
      normalizeKolSearch(cat) === normalizeKolSearch(targetCategory));
    const related = targetCategory && specialties.some(cat => textMatchesCategory(cat, targetCategory));
    const specialtyMatch = exact ? 'EXACT' : related ? 'RELATED' : profileMatch && targetCategory ? 'PROFILE' : 'NONE';
    const specialtyScore = { EXACT: 100, RELATED: 80, PROFILE: 60, NONE: 0 }[specialtyMatch];
    const similarity = hybridScores?.get(c.id) ?? semanticScores.get(c.id) ?? bm25Scores?.get(c.id);
    // A declared category is evidence of focus, not proof of product-specific content.
    const videos = [...(data.content.get(c.id) ?? [])].slice(0, 10);
    const contentSimilarity = semanticScores.get('video:' + c.id);
    const tokens = new Set(normalizeKolSearch(videos.join(' ')).split(/[^a-z0-9]+/));
    const contentMatches = [...new Set(String(targetProduct?.title ?? '').toLowerCase().split(/[^\p{L}\p{N}]+/u))]
      .filter(word => word.length >= 3 && tokens.has(normalizeKolSearch(word))).slice(0, 6);
    const contentWeight = contentSimilarity == null ? 0 : Math.min(0.5, 0.2 + videos.length * 0.1);
    const baseProfile = similarity == null ? specialtyScore * 0.8 :
      specialtyScore ? formula.specialtyShare * specialtyScore + (1 - formula.specialtyShare) * similarity : similarity;
    const profileScore = baseProfile * (1 - contentWeight) + (contentSimilarity ?? 0) * contentWeight;
    const industryShare = row.recent > 0 ? clamp(100 * relevantSales / row.recent) : undefined;
    const industryWeight = cold || !targetCategory ? 0 :
      formula.industryWeightCap * row.recent / (row.recent + Math.max(1, benchmark) * formula.smoothingOrders);
    const categoryScore = targetCategory
      ? (1 - industryWeight) * profileScore + industryWeight * (industryShare ?? 0)
      : 50;
    const conversion = bayesianConversion(row.orders, row.clicks, prior, formula);
    const average = row.units ? row.revenue / row.units : 0;
    const sample = sampleStats.get(c.id);
    const sla = sample?.due ? Math.max(0.5, sample.onTime / sample.due) : 1;
    const returnRate = row.delivered ? row.refunded / row.delivered : 0;
    const fraudPenalty = risks.get(c.id) ?? 0;
    const isSampleBlocked = Boolean(c.collaboratorProfile?.sampleRequestsBlockedAt);
    const isDealCooldown = Boolean(
      c.collaboratorProfile?.dealCooldownUntil &&
        new Date(c.collaboratorProfile.dealCooldownUntil).getTime() > now.getTime(),
    );
    const dealViolations = Math.max(0, c.collaboratorProfile?.dealViolationCount ?? 0);
    const violationPenalty =
      (isSampleBlocked ? 15 : 0) +
      (isDealCooldown ? 20 : 0) +
      Math.min(20, dealViolations * 5);
    const trustScore = smoothedTrustScore({
      delivered: row.delivered,
      refunded: row.refunded,
      sampleDue: sample?.due ?? 0,
      sampleOnTime: sample?.onTime ?? 0,
      fraudPenalty,
      rubricDelta: rubricTrustDelta(rubric),
      violationPenalty,
      neutralTrust: formula.coldStartNeutralTrust,
    });
    // Follower count & internal tier are auxiliary filters only, not part of the score.
    const socialAxisScore = 0;
    const confidence =
      row.orders >= 20 && row.clicks >= 100
        ? 'HIGH'
        : row.orders >= 5 && row.clicks >= 30
          ? 'MEDIUM'
          : 'LOW';
    const salesEvidence = targetCategory
      ? [...row.categories.keys()].some((cat) =>
          textMatchesCategory(cat, targetCategory),
        )
      : row.orders > 0;
    const source = !targetCategory
      ? 'NONE'
      : salesEvidence
        ? 'SALES'
        : profileMatch || (similarity ?? 0) >= 60
          ? 'PROFILE'
          : 'NONE';
    const search = normalizeKolSearch(query.search || '');
    let include =
      (!onlyId || onlyId === c.id) &&
      (!search ||
        [
          c.fullName,
          c.email,
          profile,
          tierName,
          ...channels.map((ch) => ch.channelUrl),
          ...row.categories.keys(),
        ].some((text) => normalizeKolSearch(text || '').includes(search)));
    if (
      query.category &&
      !textMatchesCategory(profile, query.category) &&
      ![...row.categories.keys()].some((cat) =>
        textMatchesCategory(cat, query.category!),
      )
    )
      include = false;
    if (
      query.minConversionRate &&
      query.mode !== 'COLD_START' &&
      (row.clicks ? (row.orders / row.clicks) * 100 : 0) <
        query.minConversionRate
    )
      include = false;
    const tierLabels: Record<string, string> = {
      BRONZE: 'Đồng',
      SILVER: 'Bạc',
      GOLD: 'Vàng',
      DIAMOND: 'Kim Cương',
    };
    if (query.minTier) {
      const index = tiers.findIndex(
        (tier) =>
          normalizeKolSearch(tier.name) ===
          normalizeKolSearch(tierLabels[query.minTier!] || query.minTier!),
      );
      if (index < 0 || tierIndex < index) include = false;
    }
    if (
      query.mode !== 'COLD_START' &&
      query.priceRange &&
      query.priceRange !== 'ALL'
    ) {
      if (
        !average ||
        (query.priceRange === 'UNDER_200K' && average >= 200000) ||
        (query.priceRange === 'FROM_200K_TO_500K' &&
          (average < 200000 || average > 500000)) ||
        (query.priceRange === 'FROM_500K_TO_1M' &&
          (average < 500000 || average > 1000000)) ||
        (query.priceRange === 'OVER_1M' && average <= 1000000)
      )
        include = false;
    }
    if (include) allowed.add(c.id);
    return {
      collaboratorId: c.id,
      fullName: c.fullName,
      email: c.email,
      avatarUrl: c.avatarUrl || c.collaboratorProfile?.avatarUrl || undefined,
      tierName,
      bio: c.collaboratorProfile?.bio || 'Chưa cập nhật giới thiệu',
      matchScore: 0,
      matchLevel: '',
      categoryMatchSource: source,
      matchedCategory: source !== 'NONE' ? targetCategory : undefined,
      specialtyCategories: specialties,
      isRisingStar: cold,
      scoringMode: cold ? 'COLD_START' : 'PERFORMANCE',
      scoringWeights: cold ? coldWeights : performanceWeights,
      dataConfidence: confidence,
      scoreBreakdown: {
        categoryScore,
        conversionRateScore: conversion.score,
        priceFitScore: average
          ? gaussianPriceFit(Number(targetProduct?.price || 0), average, formula.priceSigma)
          : 50,
        tierAndSocialScore: socialAxisScore,
        trustAndReliabilityScore: trustScore,
      },
      evidence: {
        reachBands: bands,
        followerTier,
        rubricStatus: rubric.status,
        engagementTier: rubric.engagementTier,
        contentCount: videos.length, contentMatches, contentSimilarity, contentWeight,
        followers, tierScore, specialtyScore, hasCategory: Boolean(targetCategory),
        targetPrice: Number(targetProduct?.price || 0), averagePrice: average,
        priorRate: prior, conservativeRate: conversion.conservativeRate,
        specialtyMatch, semanticSimilarity: similarity, profileScore,
        industryShare: targetCategory ? industryShare : undefined, industryWeight,
        sampleOnTime: sample?.onTime ?? 0, refundedOrders: row.refunded, deliveredOrders: row.delivered,
        returnRate,
        fraudPenalty,
        sampleSla: sla,
        sampleCount: sample?.due || 0,
        adjustedConversionRate: conversion.adjusted * 100,
        semanticSource,
        warnings: [
          !sample?.due ? 'Chưa đủ dữ liệu nghiệm thu hàng mẫu.' : '',
          cold ? `Chưa đủ ${formula.minOrdersForPerformance} đơn hợp lệ trong 365 ngày. Điểm Tin cậy đặt mức trung tính ${formula.coldStartNeutralTrust}/100.` : !average ? 'Chưa có giá bán riêng; trục giá dùng điểm trung tính 50/100.' : '',
          isSampleBlocked ? 'Đang tạm khóa nhận hàng mẫu do vi phạm SLA.' : '',
          isDealCooldown ? 'Đang trong thời gian cooldown do vi phạm cam kết Deal.' : '',
          rubric.status === 'EKYC_FLAGGED' ? 'Kênh MXH có cờ nghi vấn khi thẩm định eKYC.' : '',
          semanticSource === 'NO_TARGET' ? 'Chưa chọn sản phẩm/ngành hàng để đối sánh.' : semanticSource !== 'MULTILINGUAL_SENTENCE_EMBEDDING'
            ? 'Mô hình ngữ nghĩa chưa sẵn sàng; đang đối chiếu bằng BM25/từ khóa.'
            : '',
          rubric.status === 'EKYC_VERIFIED'
            ? `Kênh đã thẩm định eKYC thủ công (Tầng ${followerTier}, Tương tác: ${rubric.engagementTier}).`
            : `Follower khai báo trong hồ sơ (Tầng ${followerTier}), chờ thẩm định Rubric eKYC.`,
        ].filter(Boolean),
      },
      aiReasoning: '',
      keyStrengths: [],
      socialChannels: channels.map((ch) => ({
        platform: ch.platformName,
        channelName: ch.channelName || ch.channelUrl,
        channelUrl: ch.channelUrl,
        followerCount: ch.followerCount,
        isPrimary: ch.isPrimary,
      })),
      lifetimeStats: {
        totalClicks: row.clicks,
        dataConfidence: confidence,
        totalOrders: row.orders,
        grossRevenue: row.revenue,
        conversionRate: row.clicks
          ? Math.min(100, (row.orders / row.clicks) * 100)
          : 0,
        avgSellingPrice: Math.round(average),
        primaryCategory,
      },
    };
  });
  // Keep TOPSIS normalization independent of the size and scores of the other group.
  for (const mode of ['COLD_START', 'PERFORMANCE'] as const) {
    const cohort = results.filter(row => row.scoringMode === mode);
    const ranked = rankMatchingCohort(
      cohort.map(row => row.scoreBreakdown),
      mode === 'COLD_START' ? coldWeights : performanceWeights,
      {
        usePureTopsis: formula.usePureTopsis,
        useEntropyWeights: formula.useEntropyWeights,
      },
    );
    cohort.forEach((row, i) => {
    const result = ranked[i];
    row.matchScore = result.score;
    row.calculation = result.calculation;
    row.topsisScore = result.topsisScore;
    row.trustMultiplier = result.trustMultiplier;
    row.contributionBreakdown = result.contributions;
    row.matchLevel = row.isRisingStar
      ? (row.matchScore >= 78 ? 'Tiềm năng cao' : row.matchScore >= 65 ? 'Có tiềm năng' : 'Cần kiểm chứng')
      : row.matchScore >= 78
        ? 'Rất phù hợp'
        : row.matchScore >= 65
          ? 'Phù hợp'
          : 'Cần cân nhắc';
    const labels = [
      'Ngành & nội dung',
      'Chuyển đổi',
      'Khớp giá',
      'Sức ảnh hưởng',
      'Độ tin cậy',
    ];
    const axes = AXES.map((axis, j) => ({
      label: labels[j], score: row.scoreBreakdown[axis], weight: row.scoringWeights![axis]!,
      contribution: result.contributions[axis],
    })).filter(item => item.weight > 0).sort((a,b) => b.contribution - a.contribution);
    row.keyStrengths = axes.filter(item => item.score >= 65 && item.label !== 'Độ tin cậy')
      .map(item => item.label + ' đạt ' + Math.round(item.score) + '/100');
    const lead = axes[0];
    row.aiReasoning = [
      row.isRisingStar ? 'KOL mới, chưa đủ dữ liệu để kết luận hiệu suất bán hàng.' :
        'Đánh giá theo ' + row.lifetimeStats.totalOrders + ' đơn hợp lệ trong 365 ngày.',
      lead.label + ' đóng góp nhiều nhất vào phần điểm có trọng số (' + lead.contribution.toFixed(1) + ' điểm).',
      'Điểm tham khảo không dự báo xác suất bán hàng.',
    ].join(' ');
    });
  }
  const filtered = results
    .filter((row) => allowed.has(row.collaboratorId))
    .sort(
      (a, b) =>
        b.matchScore - a.matchScore ||
        a.collaboratorId.localeCompare(b.collaboratorId),
    );
  const shown = filtered.filter(
    (row) =>
      !query.mode || query.mode === 'ALL' || row.scoringMode === query.mode,
  );
  return {
    calculatedAt: now.toISOString(),
    totalKolsScanned: creators.length,
    recommendedKols: query.resultScope === 'all' ? shown : shown.slice(0, query.limit || 5),
    summaryCounts: {
      performanceCount: filtered.filter(
        (row) => row.scoringMode === 'PERFORMANCE',
      ).length,
      coldStartCount: filtered.filter((row) => row.scoringMode === 'COLD_START')
        .length,
    },
    matchingModel: {
      version: 'TOPSIS_BETA_V3',
      campaignGoal: query.campaignGoal || 'BALANCED',
      weights: query.mode === 'COLD_START' ? coldWeights : performanceWeights,
      semanticSource,
      halfLifeDays: formula.halfLifeDays,
      priorConversionRate: prior * 100,
      notes: [
        `Dữ liệu trong 365 ngày gần nhất; doanh thu suy giảm với chu kỳ bán rã ${formula.halfLifeDays} ngày.`,
        'Follower và Hạng nội bộ chỉ dùng làm bộ lọc phụ trợ, không tính vào điểm.',
        'Chuyển đổi dùng cận dưới Beta-Binomial 95% (không phạt kép) trên 4 trục (KOL cũ) / 2 trục (KOL mới).',
        formula.usePureTopsis
          ? 'Xếp hạng bằng TOPSIS thuần chuẩn Hwang & Yoon (1981); cột đóng góp tuyến tính tách riêng để tham khảo.'
          : 'TOPSIS kết hợp 50% điểm tuyến tính để tham khảo.',
        'Xác minh kênh dùng Rubric 4 tiêu chí eKYC thủ công (Maker-Checker), không gọi API MXH ngoài.',
      ],
    },
    targetProduct: targetProduct
      ? {
          productId: targetProduct.id,
          title: targetProduct.title,
          category: targetCategory || '',
          price: Number(targetProduct.price),
          imageUrl: targetProduct.imageUrl,
          commissionRate: Number(
            targetProduct.customCommissionRate ??
              targetProduct.store?.defaultCommissionRate ??
              0,
          ),
        }
      : undefined,
  };
}
