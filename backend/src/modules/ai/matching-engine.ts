import type { PrismaService } from '../../core/database/prisma.service';
import type { SemanticEmbeddingService } from '../../core/semantic/semantic-embedding.service';
import type { AiFraudService } from './ai-fraud.service';
import { median, quantileRank } from 'simple-statistics';
import {
  AXES,
  MATCHING_CONFIG,
  MATCHING_MODEL_VERSION,
  clamp,
  timeDecay,
  gaussianPriceFit,
  resolveLogPriceSigma,
  dynamicConversionScale,
  resolveEmpiricalConversionPrior,
  resolveCategorySmoothingOrders,
  classifyFollowerTier,
  logPercentileReach,
  computeBm25Scores,
  rrfBlendWithDetails,
  bayesianConversion,
  resolveMatchingWeights,
  normalizeWeightsForNoTarget,
  rankMatchingCohort,
} from './matching-ranking.policy';
import { parseChannelRubric } from '../kyc/channel-rubric.policy';
import {
  normalizeKolSearch,
  textMatchesCategory,
} from './category-match.utils';
import {
  creatorProfileText,
  creatorSpecialtyCategories,
} from './creator-profile.policy';
import { UserRole } from '@prisma/client';
import { configWeights, defaults, resolveEffectiveConfig, type MatchingConfig } from './matching-config.service';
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
        sampleRequestsBlockedAt: true, dealViolationCount: true, dealCooldownUntil: true, updatedAt: true,
      } },
      socialChannels: { orderBy: { id: 'asc' }, select: {
        platformName: true, channelUrl: true, channelName: true, followerCount: true, isPrimary: true,
      } },
    },
  });
  const ids = creators.map((c) => c.id);
  const [orders, clicks, savedCoupons, samples, deals, tiers, risks] = await Promise.all([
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
        storeId: true,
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
            productId: true,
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
    prisma.customerSavedCoupon?.findMany
      ? prisma.customerSavedCoupon.findMany({
          where: {
            savedAt: { gte: since },
            coupon: { collaboratorId: { in: ids } },
          },
          select: {
            userId: true,
            coupon: { select: { collaboratorId: true } },
          },
        })
      : Promise.resolve([] as Array<{ userId: string; coupon: { collaboratorId: string } }>),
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
    prisma.exclusiveDealProposal?.findMany
      ? prisma.exclusiveDealProposal.findMany({
          where: {
            collaboratorId: { in: ids },
            status: 'APPROVED',
            commitmentStartedAt: { not: null },
            commitmentEndsAt: { lte: now, gte: since },
          },
          select: {
            id: true,
            collaboratorId: true,
            storeId: true,
            productId: true,
            scopeType: true,
            targetOrders: true,
            targetRevenue: true,
            commitmentStartedAt: true,
            commitmentEndsAt: true,
            closedAt: true,
            scopeProducts: { select: { productId: true } },
          },
        })
      : Promise.resolve([] as Array<any>),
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
        effectiveOrders: 0,
        linkOrders: 0,
        couponDirectOrders: 0,
        delivered: 0,
        refunded: 0,
        clicks: 0,
        voucherSaves: 0,
        revenue: 0,
        units: 0,
        logPriceSum: 0,
        geoUnits: 0,
        recent: 0,
        goodOrderWeight: 0,
        badOrderWeight: 0,
        categoryRevenue: new Map<string, number>(),
        categories: new Map<string, number>(),
        titles: new Set<string>(),
      },
    ]),
  );
  for (const row of clicks)
    if (row.collaboratorId && stats.has(row.collaboratorId))
      stats.get(row.collaboratorId)!.clicks = row._count._all;
  // Deduplicate saved coupons by (collaboratorId, userId) so saving multiple coupons of the same KOL counts once.
  const voucherUsersByKol = new Map<string, Set<string>>();
  for (const row of savedCoupons) {
    const kolId = row.coupon?.collaboratorId;
    if (!kolId || !stats.has(kolId)) continue;
    const set = voucherUsersByKol.get(kolId) ?? new Set<string>();
    set.add(row.userId);
    voucherUsersByKol.set(kolId, set);
  }
  for (const [kolId, users] of voucherUsersByKol) {
    stats.get(kolId)!.voucherSaves = users.size;
  }
  // Pass 1: collect order counts, link vs coupon-direct attribution, and revenue/price stats.
  const orderValueTotals = new Map<string, { amount: number; refunded: boolean; createdAt: Date }>();
  for (const order of orders) {
    const counted = new Set<string>();
    const refunded =
      order.status === 'RETURNED' ||
      (order.refunds?.length ?? 0) > 0 ||
      (order.returnRequests?.length ?? 0) > 0;
    for (const item of order.orderItems) {
      // A line-specific referral wins; never credit all basket lines to every KOL.
      const hasReferralLink = Boolean(item.referralLink?.collaboratorId);
      const id =
        item.referralLink?.collaboratorId || order.attributedCollaboratorId;
      const row = id ? stats.get(id) : null;
      if (!row || !id) continue;
      if (!counted.has(id)) {
        row.delivered++;
        if (refunded) row.refunded++;
        else {
          row.orders++;
          row.effectiveOrders += timeDecay(order.createdAt, now);
          if (hasReferralLink) row.linkOrders++;
          else row.couponDirectOrders++;
        }
        counted.add(id);
      }
      const unitPrice = Number(item.unitPrice);
      const qty = Math.max(0, item.quantity);
      const amount = Math.max(0, unitPrice * qty);
      const key = `${id}:${order.id}`;
      const prev = orderValueTotals.get(key) ?? { amount: 0, refunded, createdAt: order.createdAt };
      prev.amount += amount;
      orderValueTotals.set(key, prev);
      if (refunded) continue;
      const category = item.product?.categoryName || 'Khác';
      const recent = amount * timeDecay(order.createdAt, now);
      row.revenue += amount;
      row.units += qty;
      if (unitPrice > 0 && qty > 0) {
        row.logPriceSum += Math.log(unitPrice) * qty;
        row.geoUnits += qty;
      }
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
  const sampleStats = new Map<string, { due: number; onTime: number; goodWeight: number; badWeight: number }>();
  for (const sample of samples) {
    if (
      ['CANCELLED', 'REJECTED', 'DELIVERY_ISSUE'].includes(sample.status) ||
      !sample.deadlineAt ||
      (sample.deadlineAt > now && !sample.videoSubmittedAt)
    )
      continue;
    const row = sampleStats.get(sample.collaboratorId) ?? { due: 0, onTime: 0, goodWeight: 0, badWeight: 0 };
    const decay = timeDecay(sample.videoSubmittedAt ?? sample.deadlineAt, now);
    row.due++;
    if (sample.videoSubmittedAt && sample.videoSubmittedAt <= sample.deadlineAt) {
      row.onTime++;
      row.goodWeight += decay;
    } else {
      row.badWeight += decay;
    }
    sampleStats.set(sample.collaboratorId, row);
  }
  const values = [...stats.values()];
  const totalClicks = values.reduce((sum, row) => sum + row.clicks + row.voucherSaves, 0);
  // Empirical Bayes CR prior when cohort has >= 30 valid interactions; Laplace Beta(1, 1) otherwise.
  const priorMeta =
    totalClicks >= 30
      ? resolveEmpiricalConversionPrior(
          values.map((row) => ({ orders: row.orders, interactions: row.clicks + row.voucherSaves })),
        )
      : { priorRate: 0.5, priorClicks: 2, source: 'LAPLACE_FALLBACK' as const };
  const prior = priorMeta.priorRate;
  const cleanOrderAmounts = [...orderValueTotals.values()]
    .filter((entry) => !entry.refunded && entry.amount > 0)
    .map((entry) => entry.amount);
  const benchmark = cleanOrderAmounts.length
    ? median(cleanOrderAmounts)
    : Number(targetProduct?.price || 0);
  // Pass 2: log-scaled order evidence (natural dim-returns via log2(1 + amount / median)) with time-decay.
  const orderBenchmark = Math.max(1, benchmark);
  for (const [key, entry] of orderValueTotals) {
    const id = key.slice(0, key.indexOf(':'));
    const row = stats.get(id);
    if (!row) continue;
    const sizeWeight = Math.log1p(Math.max(0, entry.amount) / orderBenchmark) / Math.LN2;
    const weightedEvidence = Math.max(0.1, sizeWeight) * timeDecay(entry.createdAt, now);
    if (entry.refunded) row.badOrderWeight += weightedEvidence;
    else row.goodOrderWeight += weightedEvidence;
  }
  // Evaluate closed/ended Exclusive Deals KPI performance from observed clean orders.
  const dealStats = new Map<string, { achieved: number; failed: number; goodWeight: number; badWeight: number }>();
  for (const deal of deals) {
    if (!deal.commitmentStartedAt || !deal.commitmentEndsAt) continue;
    const startMs = new Date(deal.commitmentStartedAt).getTime();
    const endMs = new Date(deal.commitmentEndsAt).getTime();
    const scopeIds =
      deal.scopeType === 'SELECTED_PRODUCTS'
        ? new Set((deal.scopeProducts ?? []).map((p: any) => p.productId))
        : null;
    let dealOrders = 0;
    let dealRevenue = 0;
    for (const order of orders) {
      const refunded =
        order.status === 'RETURNED' ||
        (order.refunds?.length ?? 0) > 0 ||
        (order.returnRequests?.length ?? 0) > 0;
      if (refunded || order.storeId !== deal.storeId) continue;
      const ms = new Date(order.createdAt).getTime();
      if (ms < startMs || ms >= endMs) continue;
      let matchedAny = false;
      for (const item of order.orderItems) {
        const attrId = item.referralLink?.collaboratorId || order.attributedCollaboratorId;
        if (attrId !== deal.collaboratorId) continue;
        const inScope =
          deal.scopeType === 'STORE_WIDE'
            ? true
            : scopeIds
              ? scopeIds.has(item.productId)
              : item.productId === deal.productId;
        if (inScope) {
          matchedAny = true;
          dealRevenue += Math.max(0, Number(item.unitPrice) * item.quantity);
        }
      }
      if (matchedAny) dealOrders++;
    }
    const targetRev = deal.targetRevenue != null ? Number(deal.targetRevenue) : null;
    const targetOrd = deal.targetOrders != null ? Number(deal.targetOrders) : null;
    const achieved =
      targetRev != null && targetRev > 0
        ? dealRevenue >= targetRev
        : targetOrd != null && targetOrd > 0
          ? dealOrders >= targetOrd
          : false;
    const row = dealStats.get(deal.collaboratorId) ?? { achieved: 0, failed: 0, goodWeight: 0, badWeight: 0 };
    const decay = timeDecay(deal.closedAt ?? deal.commitmentEndsAt, now);
    if (achieved) {
      row.achieved++;
      row.goodWeight += decay;
    } else {
      row.failed++;
      row.badWeight += decay;
    }
    dealStats.set(deal.collaboratorId, row);
  }
  const categoryOrderPrices: number[] = [];
  const allOrderPrices: number[] = [];
  for (const order of orders) {
    const refunded =
      order.status === 'RETURNED' ||
      (order.refunds?.length ?? 0) > 0 ||
      (order.returnRequests?.length ?? 0) > 0;
    if (refunded) continue;
    for (const item of order.orderItems) {
      const cat = item.product?.categoryName || '';
      const unitPrice = Number(item.unitPrice);
      if (unitPrice > 0) {
        allOrderPrices.push(unitPrice);
        if (!targetCategory || textMatchesCategory(cat, targetCategory)) {
          categoryOrderPrices.push(unitPrice);
        }
      }
    }
  }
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
  const creatorIds = creators.map((c) => c.id);
  const rrfDetails = targetText
    ? rrfBlendWithDetails([bm25Scores, semanticScores], creatorIds)
    : new Map();
  const hybridScores = new Map<string, number>();
  for (const [id, detail] of rrfDetails.entries()) hybridScores.set(id, detail.score);
  return { now, creators, stats, tiers, risks, sampleStats, dealStats, prior, priorMeta, benchmark, categoryOrderPrices, allOrderPrices, semanticSource, semanticScores, bm25Scores, hybridScores, rrfDetails, profiles, content };
}

export function buildMatchingRecommendation(
  data: Awaited<ReturnType<typeof prepareMatchingData>>,
  query: RecommendKolsQueryDto,
  targetProduct: any,
  targetCategory: string | undefined,
  onlyId?: string,
  config: MatchingConfig = defaults,
): AiRecommendationResponseDto {
  const {
    now,
    creators,
    stats,
    tiers,
    risks,
    sampleStats,
    dealStats,
    prior,
    priorMeta,
    benchmark,
    categoryOrderPrices = [],
    allOrderPrices = [],
    semanticSource,
    semanticScores,
    bm25Scores,
    hybridScores,
    rrfDetails,
  } = data;
  const effectiveConfig = resolveEffectiveConfig(
    config,
    targetProduct?.storeId ?? targetProduct?.store?.id ?? null,
  );
  const formula = effectiveConfig.formula;
  const rawPerformanceWeights = resolveMatchingWeights(query.campaignGoal, query.weights ?? configWeights(effectiveConfig, query.campaignGoal));
  const hasTarget = Boolean(targetProduct || targetCategory);
  const performanceWeights = hasTarget
    ? rawPerformanceWeights
    : normalizeWeightsForNoTarget(rawPerformanceWeights);
  const priceCorpus = categoryOrderPrices.length >= 5 ? categoryOrderPrices : allOrderPrices;
  const priceSigmaMeta = resolveLogPriceSigma(priceCorpus, formula.priceSigma);
  const effectivePriceSigma = priceSigmaMeta.value;
  // Use empirical Rule of 1/p0 when cohort has enough interactions; fall back to Laplace Beta(1, 1) otherwise.
  const effectivePriorClicks =
    priorMeta.source === 'DATA_DRIVEN' ? priorMeta.priorClicks : formula.priorClicks;
  const baseConversionFormula = { ...formula, priorClicks: effectivePriorClicks };
  // Derive empirical conversion scale S = median(r_low) / ln(2) so median achieves 50.0/100.
  const preliminaryRLows = creators
    .map((c) => {
      const r = stats.get(c.id)!;
      const interactions = r.clicks + (r.voucherSaves ?? 0);
      if (interactions < 10) return 0;
      return bayesianConversion(r.orders, interactions, prior, baseConversionFormula).conservativeRate;
    })
    .filter((v) => v > 0);
  const fallbackScale = Math.max(0.01, prior / Math.LN2);
  const conversionScaleMeta = dynamicConversionScale(preliminaryRLows, fallbackScale, true);
  const conversionFormula = { ...baseConversionFormula, conversionScale: conversionScaleMeta.value };
  // IMDb / Dirichlet smoothing prior order count m0 = median effective orders of active creators.
  const activeEffectiveOrders = creators
    .map((c) => stats.get(c.id)!.effectiveOrders)
    .filter((v) => v > 0);
  const smoothingMeta = resolveCategorySmoothingOrders(activeEffectiveOrders, 1);
  // Precompute cohort Net GMV & category revenue medians (>= 3 active creators) with stable fallback.
  const positiveNetGmvs = creators
    .map((c) => stats.get(c.id)!.recent)
    .filter((v) => v > 0);
  const gmvScale =
    positiveNetGmvs.length >= 3
      ? Math.max(1, median(positiveNetGmvs))
      : Math.max(1, benchmark * formula.smoothingOrders);
  const positiveRelevants = targetCategory
    ? creators
        .map((c) =>
          [...stats.get(c.id)!.categoryRevenue]
            .filter(([cat]) => textMatchesCategory(cat, targetCategory))
            .reduce((sum, [, amount]) => sum + amount, 0),
        )
        .filter((v) => v > 0)
    : positiveNetGmvs;
  const relevantScale =
    positiveRelevants.length >= 3
      ? Math.max(1, median(positiveRelevants))
      : gmvScale;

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
  const riskMetaMap = new Map<string, {
    fraudPenalty: number;
    dealViolations: number;
    isSampleBlocked: boolean;
    isDealCooldown: boolean;
  }>();
  for (const c of creators) {
    const fraudPenalty = risks.get(c.id) ?? 0;
    const isSampleBlocked = Boolean(c.collaboratorProfile?.sampleRequestsBlockedAt);
    const isDealCooldown = Boolean(
      c.collaboratorProfile?.dealCooldownUntil &&
        new Date(c.collaboratorProfile.dealCooldownUntil).getTime() > now.getTime(),
    );
    const dealViolations = Math.max(0, c.collaboratorProfile?.dealViolationCount ?? 0);
    riskMetaMap.set(c.id, {
      fraudPenalty,
      dealViolations,
      isSampleBlocked,
      isDealCooldown,
    });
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
    const hasOrders = row.orders > 0;
    const cold = !hasOrders;
    const tierScore = tierIndex < 0 || tiers.length < 2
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
    // Laplace evidence weighting v/(v+1) for approved sample videos (0 -> 0%, 1 -> 50%, 2 -> 66.7%).
    const contentWeight = contentSimilarity == null || videos.length === 0 ? 0 : videos.length / (videos.length + 1);
    const baseProfile = similarity == null
      ? specialtyScore
      : specialtyScore
        ? formula.specialtyShare * specialtyScore + (1 - formula.specialtyShare) * similarity
        : similarity;
    const profileScore = baseProfile * (1 - contentWeight) + (contentSimilarity ?? 0) * contentWeight;
    const industryShare = row.recent > 0 ? clamp(100 * relevantSales / row.recent) : undefined;
    const relevantScaleScore =
      relevantSales > 0 ? (100 * relevantSales) / (relevantSales + relevantScale) : 0;
    const salesCategoryScore =
      industryShare == null
        ? undefined
        : relevantSales > 0
          ? 0.5 * industryShare + 0.5 * relevantScaleScore
          : industryShare;
    // IMDb / Dirichlet Bayesian smoothing: w = n_eff / (n_eff + m0) without arbitrary 0.65 cap.
    const industryWeight =
      !targetCategory || row.effectiveOrders <= 0
        ? 0
        : row.effectiveOrders / (row.effectiveOrders + smoothingMeta.value);
    const categoryScore = targetCategory
      ? (1 - industryWeight) * profileScore + industryWeight * (salesCategoryScore ?? 0)
      : 0;
    const interactions = row.clicks + (row.voucherSaves ?? 0);
    const hasSalesData = row.orders > 0;
    const conversion = bayesianConversion(row.orders, interactions, prior, conversionFormula);
    // Smooth scale score against cohort median Net GMV: R / (R + MedianGMV), dampened for tiny samples.
    const gmvScore =
      hasSalesData && row.recent > 0 && row.effectiveOrders > 0
        ? ((100 * row.recent) / (row.recent + gmvScale)) * (row.effectiveOrders / (row.effectiveOrders + 1))
        : 0;
    // Zero orders always scores 0 (no unearned conversion points from un-converted clicks).
    const commercialPerformanceScore = hasSalesData
      ? interactions > 0
        ? 0.5 * conversion.score + 0.5 * gmvScore
        : gmvScore
      : 0;
    // Geometric mean aligns mathematically with ln(P_target / P_avg) price perception.
    const average =
      row.geoUnits > 0 ? Math.exp(row.logPriceSum / row.geoUnits) : row.units ? row.revenue / row.units : 0;
    const targetPrice = Number(targetProduct?.price || 0);
    const hasPriceEvidence = hasSalesData && average > 0 && targetPrice > 0;
    const sample = sampleStats.get(c.id);
    const deal = dealStats.get(c.id);
    const sla = sample?.due ? Math.max(0.5, sample.onTime / sample.due) : 1;
    const returnRate = row.delivered ? row.refunded / row.delivered : 0;
    const riskMeta = riskMetaMap.get(c.id)!;
    const {
      fraudPenalty,
      isSampleBlocked,
      isDealCooldown,
      dealViolations,
    } = riskMeta;
    // Operational & compliance signals are surfaced explicitly as warnings instead of a synthetic trust score.
    const trustScore = 0;
    // Follower count & internal tier are auxiliary filters only, not part of the score.
    const socialAxisScore = 0;
    const marginPct = conversion.marginOfError == null ? 100 : conversion.marginOfError * 100;
    const confidence =
      row.orders >= 10 && interactions >= 50 && marginPct <= 4
        ? 'HIGH'
        : row.orders >= 3 || (interactions >= 20 && marginPct <= 10)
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
    const interactionConversionRate = interactions
      ? Math.min(100, (row.orders / interactions) * 100)
      : 0;
    if (
      query.minConversionRate &&
      query.mode !== 'COLD_START' &&
      interactionConversionRate < query.minConversionRate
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
      scoringMode: 'PERFORMANCE',
      scoringWeights: performanceWeights,
      dataConfidence: confidence,
      scoreBreakdown: {
        categoryScore,
        conversionRateScore: commercialPerformanceScore,
        priceFitScore: hasPriceEvidence
          ? gaussianPriceFit(targetPrice, average, effectivePriceSigma)
          : 0,
        tierAndSocialScore: socialAxisScore,
        trustAndReliabilityScore: trustScore,
      },
      evidence: {
        axisAvailability: {
          categoryScore: Boolean(hasTarget),
          conversionRateScore: hasSalesData,
          priceFitScore: hasPriceEvidence,
        },
        followerTier,
        rubricStatus: rubric.status,
        engagementTier: rubric.engagementTier,
        contentCount: videos.length, contentMatches, contentSimilarity, contentWeight,
        followers, tierScore, specialtyScore, hasCategory: Boolean(targetCategory),
        specialtyShare: formula.specialtyShare,
        baseProfileScore: baseProfile,
        bm25Score: bm25Scores?.get(c.id),
        bm25Rank: rrfDetails?.get(c.id)?.ranks?.[0],
        bm25PoolSize: rrfDetails?.get(c.id)?.poolSizes?.[0],
        sbertScore: semanticScores.get(c.id),
        sbertRank: rrfDetails?.get(c.id)?.ranks?.[1],
        sbertPoolSize: rrfDetails?.get(c.id)?.poolSizes?.[1],
        rrfActiveSources: rrfDetails?.get(c.id)?.activeSources,
        recentRevenue: row.recent,
        effectiveOrders: row.effectiveOrders,
        smoothingOrdersSource: smoothingMeta.source,
        benchmarkPrice: Math.max(1, benchmark),
        smoothingOrders: smoothingMeta.value,
        industryWeightCap: 1,
        netGmvDecay: row.recent,
        gmvScale,
        crScore: conversion.score,
        gmvScore,
        priorSource: priorMeta.source,
        targetPrice: Number(targetProduct?.price || 0), averagePrice: average,
        priceSigma: effectivePriceSigma,
        priceSigmaSource: priceSigmaMeta.source,
        linkClicks: row.clicks,
        voucherSaves: row.voucherSaves ?? 0,
        priorClicks: conversionFormula.priorClicks,
        conversionScale: conversionFormula.conversionScale,
        conversionScaleSource: conversionScaleMeta.source,
        priorRate: prior, conservativeRate: conversion.conservativeRate,
        conversionMarginOfError:
          conversion.marginOfError == null
            ? undefined
            : Math.round(conversion.marginOfError * 1000) / 10,
        specialtyMatch, semanticSimilarity: similarity, profileScore,
        industryShare: targetCategory ? salesCategoryScore : undefined, industryWeight,
        sampleOnTime: sample?.onTime ?? 0, refundedOrders: row.refunded, deliveredOrders: row.delivered,
        dealViolations,
        dealAchievedCount: deal?.achieved ?? 0,
        dealFailedCount: deal?.failed ?? 0,
        halfLifeDays: formula.halfLifeDays,
        returnRate,
        fraudPenalty,
        sampleSla: sla,
        sampleCount: sample?.due || 0,
        adjustedConversionRate: conversion.adjusted * 100,
        semanticSource,
        warnings: [
          row.refunded > 0 ? `Cảnh báo: ${row.refunded}/${row.delivered} đơn bị hoàn trả.` : '',
          (sample?.due ?? 0) > (sample?.onTime ?? 0)
            ? `Cảnh báo: trễ hạn ${(sample?.due ?? 0) - (sample?.onTime ?? 0)}/${sample?.due} video mẫu (hạn 14 ngày).`
            : '',
          (deal?.failed ?? 0) > 0 ? `Cảnh báo: chưa đạt chỉ tiêu ${deal?.failed} thỏa thuận độc quyền.` : '',
          dealViolations > 0 ? `Cảnh báo: ghi nhận ${dealViolations} lần vi phạm cam kết thỏa thuận.` : '',
          fraudPenalty >= 0.2 ? `Cảnh báo: phát hiện ${Math.round(fraudPenalty * 100)}% lưu lượng truy cập bất thường.` : '',
          isSampleBlocked ? 'Cảnh báo: đang tạm khóa nhận hàng mẫu do trễ hạn nộp video.' : '',
          isDealCooldown ? 'Cảnh báo: đang tạm ngưng tạo thỏa thuận do vi phạm cam kết.' : '',
          rubric.status === 'EKYC_FLAGGED' ? 'Cảnh báo: kênh mạng xã hội có dấu hiệu nghi vấn khi xác minh.' : '',
          cold
            ? 'Chưa phát sinh đơn hàng trong 365 ngày; ẩn Hiệu suất bán & Khớp giá khi chưa có dữ liệu.'
            : !hasPriceEvidence
              ? (!targetPrice
                  ? 'Chưa chọn sản phẩm đối sánh nên không chấm điểm Khớp giá.'
                  : 'Chưa có dữ liệu tầm giá bán để so khớp.')
              : '',
          semanticSource === 'NO_TARGET'
            ? 'Chưa chọn sản phẩm/ngành hàng: hệ thống tự dồn 100% trọng số sang Hiệu suất bán.'
            : semanticSource !== 'MULTILINGUAL_SENTENCE_EMBEDDING'
              ? 'Mô hình ngữ nghĩa chưa sẵn sàng; đang đối chiếu bằng khớp từ khóa.'
              : '',
          rubric.status === 'EKYC_VERIFIED'
            ? `Kênh đã xác minh thủ công (Nhóm ${({ NANO: 'Khởi điểm', MICRO: 'Quy mô nhỏ', MID: 'Tầm trung', MACRO: 'Quy mô lớn', MEGA: 'Siêu lớn' } as Record<string, string>)[followerTier] ?? followerTier}, Tương tác: ${({ HIGH: 'Cao', HEALTHY: 'Ổn định', LOW: 'Thấp', UNKNOWN: 'Chưa rõ' } as Record<string, string>)[rubric.engagementTier] ?? rubric.engagementTier}).`
            : `Số người theo dõi khai báo trong hồ sơ (Nhóm ${({ NANO: 'Khởi điểm', MICRO: 'Quy mô nhỏ', MID: 'Tầm trung', MACRO: 'Quy mô lớn', MEGA: 'Siêu lớn' } as Record<string, string>)[followerTier] ?? followerTier}), chờ xác minh chi tiết.`,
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
        totalClicks: row.clicks + (row.voucherSaves ?? 0),
        dataConfidence: confidence,
        totalOrders: row.orders,
        grossRevenue: row.revenue,
        conversionRate: interactions
          ? Math.min(100, (row.orders / interactions) * 100)
          : 0,
        avgSellingPrice: Math.round(average),
        primaryCategory,
      },
    };
  });
  // Unified 3-axis continuous WSM scoring across all creators (operational risks show as warnings only).
  const ranked = rankMatchingCohort(
    results.map(row => row.scoreBreakdown),
    performanceWeights,
  );
  results.forEach((row, i) => {
    const result = ranked[i];
    row.scoringWeights = result.effectiveWeights;
    row.matchScore = Math.round(result.calculation.rawScore);
    row.calculation = result.calculation;
    row.trustMultiplier = 1;
    row.contributionBreakdown = result.contributions;
  });
  const cohortScores = results.map((r) => r.matchScore);
  const distinctScores = new Set(cohortScores).size;
  results.forEach((row) => {
    const fraud = row.evidence?.fraudPenalty ?? 0;
    const pct = cohortScores.length >= 4 && distinctScores >= 2
      ? quantileRank(cohortScores, row.matchScore)
      : null;
    row.matchLevel =
      pct != null
        ? !row.isRisingStar && row.matchScore >= 70 && pct >= 0.75 && fraud < 0.3
          ? 'Rất phù hợp'
          : row.matchScore >= 50 && pct >= 0.45 && fraud < 0.5
            ? 'Phù hợp'
            : 'Cần cân nhắc'
        : !row.isRisingStar && row.matchScore >= 70 && fraud < 0.3
          ? 'Rất phù hợp'
          : row.matchScore >= 50 && fraud < 0.5
            ? 'Phù hợp'
            : 'Cần cân nhắc';
    const labels = [
      'Ngành & nội dung',
      'Hiệu suất bán hàng',
      'Khớp giá',
      'Sức ảnh hưởng',
      'Độ tin cậy',
    ];
    const fmtVi = (n: number) => n.toFixed(1).replace('.', ',');
    const axes = AXES.map((axis, j) => ({
      label: labels[j], score: row.scoreBreakdown[axis], weight: row.scoringWeights![axis]!,
      contribution: row.contributionBreakdown![axis],
    })).filter(item => item.weight > 0).sort((a,b) => b.contribution - a.contribution);
    row.keyStrengths = axes.filter(item => item.score >= 65 && item.label !== 'Độ tin cậy')
      .map(item => item.label + ' đạt ' + fmtVi(item.score) + '/100');
    const lead = axes[0];
    row.aiReasoning = [
      row.isRisingStar
        ? 'CTV chưa có đơn trong 365 ngày; chấm theo bằng chứng nội dung thực tế (không cộng điểm nền).'
        : 'Đánh giá theo ' + row.lifetimeStats.totalOrders + ' đơn hợp lệ trong 365 ngày.',
      lead
        ? lead.label + ' đóng góp nhiều nhất vào tổng điểm (' + fmtVi(lead.contribution) + ' điểm).'
        : '',
      'Điểm tham khảo không dự báo xác suất bán hàng.',
    ]
      .filter(Boolean)
      .join(' ');
  });
  const filtered = results
    .filter((row) => allowed.has(row.collaboratorId))
    .sort(
      (a, b) =>
        b.matchScore - a.matchScore ||
        a.collaboratorId.localeCompare(b.collaboratorId),
    );
  // Keep mode query purely as an optional filter (Chưa có đơn vs Đã có đơn), never a separate formula.
  const shown = filtered.filter((row) => {
    if (!query.mode || query.mode === 'ALL') return true;
    return query.mode === 'COLD_START' ? row.isRisingStar : !row.isRisingStar;
  });
  return {
    calculatedAt: now.toISOString(),
    totalKolsScanned: creators.length,
    recommendedKols: query.resultScope === 'all' ? shown : shown.slice(0, query.limit || 5),
    summaryCounts: {
      performanceCount: filtered.filter((row) => !row.isRisingStar).length,
      coldStartCount: filtered.filter((row) => row.isRisingStar).length,
    },
    matchingModel: {
      version: MATCHING_MODEL_VERSION,
      campaignGoal: query.campaignGoal || 'BALANCED',
      weights: performanceWeights,
      semanticSource,
      halfLifeDays: formula.halfLifeDays,
      priorConversionRate: prior * 100,
      notes: [
        `Dữ liệu trong 365 ngày gần nhất; doanh thu và đơn hàng suy giảm với chu kỳ bán rã ${formula.halfLifeDays} ngày.`,
        'Chấm chung 1 công thức 3 trục WSM: Ngành & nội dung (RRF + IMDb smoothing theo số đơn trung vị m0), Hiệu suất bán hàng (CR Beta-Binomial 95% + Net GMV), Khớp giá (Geometric Mean + IQR).',
        `Chuẩn hóa điểm: Prior CR (${priorMeta.source}) = ${(prior * 100).toFixed(2)}%; mốc S = ${(conversionScaleMeta.value * 100).toFixed(2)}% (${conversionScaleMeta.source}); m0 = ${smoothingMeta.value.toFixed(1)} đơn (${smoothingMeta.source}); sigma giá = ${priceSigmaMeta.value.toFixed(2)} (${priceSigmaMeta.source}).`,
        'Không chấm điểm giả khi chưa có dữ liệu (0 đơn → ẩn Hiệu suất bán & Khớp giá). Các vi phạm vận hành (hoàn đơn, trễ hạn mẫu 14 ngày, chưa đạt chỉ tiêu thỏa thuận độc quyền, lưu lượng bất thường) được hiển thị thành dòng cảnh báo riêng trên thẻ CTV.',
        'Lượt theo dõi và Hạng nội bộ chỉ dùng làm bộ lọc phụ trợ; nhãn xếp loại dùng phân vị cùng nhóm.',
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
