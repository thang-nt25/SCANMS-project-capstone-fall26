import { BadRequestException } from '@nestjs/common';
import betaQuantile from '@stdlib/stats-base-dists-beta-quantile';
import { median, quantile, quantileRank, standardDeviation } from 'simple-statistics';
import MiniSearch from 'minisearch';

/** Single source of truth shared between matching engine and API cache key. */
export const MATCHING_MODEL_VERSION = 'WSM_UNIFIED_V14';

export const AXES = [
  'categoryScore',
  'conversionRateScore',
  'priceFitScore',
  'tierAndSocialScore',
  'trustAndReliabilityScore',
] as const;
export type Axis = (typeof AXES)[number];
export type MatchingAxes = Record<Axis, number>;
export type MatchingWeights = {
  semantic: number;
  conversion: number;
  priceFit: number;
  social: number;
  trust: number;
};
export const WEIGHT_KEYS = [
  'semantic',
  'conversion',
  'priceFit',
  'social',
  'trust',
] as const;
export const CAMPAIGN_PRESETS = {
  BALANCED: [0.4, 0.45, 0.15, 0, 0],
  CONVERSION: [0.25, 0.6, 0.15, 0, 0],
  AWARENESS: [0.6, 0.25, 0.15, 0, 0],
  COLD_START: [1, 0, 0, 0, 0],
} as const;
export type CampaignGoal = keyof typeof CAMPAIGN_PRESETS;

export interface FormulaParams {
  halfLifeDays: number;
  priorClicks: number;
  fallbackConversion: number;
  conversionScale: number;
  priceSigma: number;
  smoothingOrders: number;
  specialtyShare: number;
  industryWeightCap: number;
  /** @deprecated Legacy field retained for stored DB JSON compatibility. */
  coldStartNeutralTrust: number;
  /** @deprecated Unified 4-axis WSM no longer splits scoring at a 5-order cliff. */
  minOrdersForPerformance: number;
  useEntropyWeights: boolean;
  /** @deprecated Default scoring is WSM (Weighted Sum Model). */
  usePureTopsis: boolean;
}

export const MATCHING_CONFIG: FormulaParams = {
  halfLifeDays: 45,
  priorClicks: 20,
  fallbackConversion: 0.05,
  conversionScale: 0.05,
  priceSigma: 0.7,
  smoothingOrders: 5,
  specialtyShare: 0.5,
  industryWeightCap: 1.0,
  coldStartNeutralTrust: 50,
  minOrdersForPerformance: 5,
  useEntropyWeights: false,
  usePureTopsis: false,
};

export const DEFAULT_FORMULA_PARAMS: FormulaParams = { ...MATCHING_CONFIG };

export function resolveFormulaParams(partial?: Partial<FormulaParams>): FormulaParams {
  if (!partial) return { ...DEFAULT_FORMULA_PARAMS };
  return {
    halfLifeDays: clampRange(partial.halfLifeDays, 7, 365, DEFAULT_FORMULA_PARAMS.halfLifeDays),
    priorClicks: clampRange(partial.priorClicks, 2, 500, DEFAULT_FORMULA_PARAMS.priorClicks),
    fallbackConversion: clampRange(partial.fallbackConversion, 0.001, 0.5, DEFAULT_FORMULA_PARAMS.fallbackConversion),
    conversionScale: clampRange(partial.conversionScale, 0.01, 0.5, DEFAULT_FORMULA_PARAMS.conversionScale),
    priceSigma: clampRange(partial.priceSigma, 0.15, 3, DEFAULT_FORMULA_PARAMS.priceSigma),
    smoothingOrders: clampRange(partial.smoothingOrders, 1, 50, DEFAULT_FORMULA_PARAMS.smoothingOrders),
    specialtyShare: clampRange(partial.specialtyShare, 0, 1, DEFAULT_FORMULA_PARAMS.specialtyShare),
    industryWeightCap: clampRange(partial.industryWeightCap, 0.1, 1, DEFAULT_FORMULA_PARAMS.industryWeightCap),
    coldStartNeutralTrust: clampRange(partial.coldStartNeutralTrust, 50, 90, DEFAULT_FORMULA_PARAMS.coldStartNeutralTrust),
    minOrdersForPerformance: Math.round(clampRange(partial.minOrdersForPerformance, 1, 50, DEFAULT_FORMULA_PARAMS.minOrdersForPerformance)),
    useEntropyWeights: false,
    usePureTopsis: false,
  };
}

function clampRange(value: number | undefined, min: number, max: number, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

export const clamp = (value: number, max = 100) =>
  Math.min(max, Math.max(0, Number.isFinite(value) ? value : 0));

export function resolveMatchingWeights(
  goal: CampaignGoal = 'BALANCED',
  custom?: MatchingWeights,
): MatchingAxes {
  if (!(goal in CAMPAIGN_PRESETS))
    throw new BadRequestException('Mục tiêu đối sánh không hợp lệ.');
  const values = custom
    ? WEIGHT_KEYS.map((key) => custom[key])
    : [...CAMPAIGN_PRESETS[goal]];
  if (
    custom &&
    (Object.keys(custom).some((key) => !WEIGHT_KEYS.includes(key as any)) ||
      values.some(
        (value) =>
          typeof value !== 'number' ||
          !Number.isFinite(value) ||
          value < 0 ||
          value > 1,
      ) ||
      Math.abs(values.reduce((a, b) => a + b, 0) - 1) > 0.0001)
  )
    throw new BadRequestException(
      'Năm trọng số phải nằm trong 0–1 và có tổng bằng 1.',
    );
  return Object.fromEntries(
    AXES.map((axis, j) => [axis, values[j]]),
  ) as MatchingAxes;
}

// Potential is assessed strictly on category/content (operational risks surface as warnings, never a synthetic score).
export const POTENTIAL_PRESETS = {
  BALANCED: [100, 0, 0],
  CONVERSION: [100, 0, 0],
  AWARENESS: [100, 0, 0],
  COLD_START: [100, 0, 0],
} as const;

export function potentialWeights(_goal: CampaignGoal = 'BALANCED', _custom?: MatchingWeights): MatchingAxes {
  return {
    categoryScore: 1,
    conversionRateScore: 0,
    priceFitScore: 0,
    tierAndSocialScore: 0,
    trustAndReliabilityScore: 0,
  };
}

export function timeDecay(
  date: Date | string,
  now: Date,
  halfLifeDays = MATCHING_CONFIG.halfLifeDays,
) {
  const age = Math.max(
    0,
    (now.getTime() - new Date(date).getTime()) / 86400000,
  );
  return Number.isFinite(age)
    ? Math.exp((-Math.LN2 * age) / Math.max(1, halfLifeDays))
    : 0;
}

/**
 * Exact Beta-Binomial 95% lower credible bound (no double-shrinkage).
 * Prior: Beta(alpha, beta) derived from the store/category empirical rate.
 * Posterior: Beta(alpha + k, beta + n - k), lower bound = quantile(0.05).
 */
export function bayesianConversion(
  orders: number,
  clicks: number,
  prior: number,
  params: Pick<FormulaParams, 'priorClicks' | 'conversionScale'> = MATCHING_CONFIG,
) {
  const n = Math.max(0, clicks);
  const k = Math.min(Math.max(0, orders), n);
  if (n <= 0 || k <= 0) {
    // Zero observed conversions yields 0 lower-bound and no credible error band (Wilson, 1927).
    return { adjusted: 0, conservativeRate: 0, marginOfError: null as number | null, score: 0 };
  }
  const p0 = Math.min(0.999, Math.max(0.001, clamp(prior, 1)));
  const alpha0 = p0 * params.priorClicks;
  const beta0 = (1 - p0) * params.priorClicks;
  const alphaPost = alpha0 + k;
  const betaPost = beta0 + (n - k);
  const adjusted = alphaPost / (alphaPost + betaPost);
  const rawLower = betaQuantile(0.05, alphaPost, betaPost);
  const ciLow = betaQuantile(0.025, alphaPost, betaPost);
  const ciHigh = betaQuantile(0.975, alphaPost, betaPost);
  const marginOfError =
    Number.isFinite(ciLow) && Number.isFinite(ciHigh)
      ? Math.max(0, (ciHigh - ciLow) / 2)
      : null;
  const conservativeRate = Number.isFinite(rawLower)
    ? Math.min(adjusted, Math.max(0, rawLower))
    : 0;
  return {
    adjusted,
    conservativeRate,
    marginOfError,
    score: 100 * (1 - Math.exp(-conservativeRate / Math.max(0.005, params.conversionScale))),
  };
}

/**
 * Beta Reputation System (Jøsang & Ismail, 2002):
 * trust = 100 * ((r + alpha0) / (r + s + alpha0 + beta0)) * (1 - fraudPenalty)
 * Defaults to Laplace uniform prior Beta(1, 1) -> 50.0 when no events exist.
 * Supports optional weighted/time-decayed evidence (goodWeight / badWeight).
 */
export function smoothedTrustScore(options: {
  delivered: number;
  refunded: number;
  sampleDue: number;
  sampleOnTime: number;
  fraudPenalty: number;
  dealViolations?: number;
  goodWeight?: number;
  badWeight?: number;
  priorRate?: number;
  priorStrength?: number;
  /** @deprecated Kept for backward compatibility with older callers/specs. */
  rubricDelta?: number;
  /** @deprecated Kept for backward compatibility with older callers/specs. */
  violationPenalty?: number;
  /** @deprecated Kept for backward compatibility with older callers/specs. */
  neutralTrust?: number;
}) {
  const {
    delivered,
    refunded,
    sampleDue,
    sampleOnTime,
    fraudPenalty,
    dealViolations = 0,
    goodWeight,
    badWeight,
    priorRate,
    priorStrength = 2,
  } = options;
  const cleanOrders = Math.max(0, delivered - refunded);
  const sampleLate = Math.max(0, sampleDue - sampleOnTime);
  const r =
    typeof goodWeight === 'number' && Number.isFinite(goodWeight)
      ? Math.max(0, goodWeight)
      : cleanOrders + Math.max(0, sampleOnTime);
  const s =
    typeof badWeight === 'number' && Number.isFinite(badWeight)
      ? Math.max(0, badWeight)
      : Math.max(0, refunded) + sampleLate + Math.max(0, dealViolations);
  const useEmpirical =
    typeof priorRate === 'number' && Number.isFinite(priorRate) && priorRate > 0 && priorRate < 1;
  const alpha0 = useEmpirical ? priorRate * priorStrength : 1;
  const beta0 = useEmpirical ? (1 - priorRate) * priorStrength : 1;
  const expected = (r + alpha0) / (r + s + alpha0 + beta0);
  // Allow full penalty down to 0.0 when fraudPenalty reaches 1.0.
  return clamp(100 * expected * (1 - clamp(fraudPenalty, 1)));
}

/** Symmetric log-ratio Gaussian price fit (sigma derived from category order data when available). */
export function gaussianPriceFit(
  target: number,
  average: number,
  priceSigma = MATCHING_CONFIG.priceSigma,
) {
  if (!(target > 0 && average > 0)) return 0;
  const logRatio = Math.log(target / average);
  const sigma = Math.max(0.15, priceSigma);
  return 100 * Math.exp(-(logRatio ** 2) / (2 * sigma ** 2));
}

export type DynamicParamResult = {
  value: number;
  source: 'DATA_DRIVEN' | 'CONFIG_FALLBACK';
  sampleSize: number;
};

/** Filter extreme price outliers via Tukey IQR fences when >= 20 orders exist. */
export function resolveLogPriceSigma(
  prices: number[],
  fallback = MATCHING_CONFIG.priceSigma,
): DynamicParamResult {
  const valid = prices.filter((p) => Number.isFinite(p) && p > 0);
  if (valid.length < 5) {
    return { value: fallback, source: 'CONFIG_FALLBACK', sampleSize: valid.length };
  }
  const filtered =
    valid.length >= 20
      ? (() => {
          const q1 = quantile(valid, 0.25);
          const q3 = quantile(valid, 0.75);
          const iqr = Math.max(0, q3 - q1);
          const lo = q1 - 1.5 * iqr;
          const hi = q3 + 1.5 * iqr;
          const inliers = valid.filter((p) => p >= lo && p <= hi);
          return inliers.length >= 5 ? inliers : valid;
        })()
      : valid;
  const logs = filtered.map((p) => Math.log(p));
  const sd = standardDeviation(logs);
  if (!Number.isFinite(sd) || sd <= 0) {
    return { value: fallback, source: 'CONFIG_FALLBACK', sampleSize: filtered.length };
  }
  return {
    value: Math.min(2, Math.max(0.15, sd)),
    source: 'DATA_DRIVEN',
    sampleSize: filtered.length,
  };
}

/** Compute dynamic log-price sigma from observed order prices (fallback if < 5 prices). */
export function dynamicLogPriceSigma(prices: number[], fallback = MATCHING_CONFIG.priceSigma): number {
  return resolveLogPriceSigma(prices, fallback).value;
}

/**
 * Derive empirical conversion prior (rate + prior strength M) without hardcoded 3%/50.
 * Uses cohort pooled CR when interactions exist; falls back to Laplace Beta(1, 1) -> 0.5, M=2.
 * Prior strength follows Rule of 1/p0 (expected trials for 1 conversion, capped safely).
 */
export function resolveEmpiricalConversionPrior(
  rows: Array<{ orders: number; interactions: number }>,
): { priorRate: number; priorClicks: number; source: 'DATA_DRIVEN' | 'LAPLACE_FALLBACK' } {
  const active = rows.filter((r) => r.interactions > 0);
  const totalInteractions = active.reduce((s, r) => s + r.interactions, 0);
  if (totalInteractions <= 0) {
    return { priorRate: 0.5, priorClicks: 2, source: 'LAPLACE_FALLBACK' };
  }
  const totalCappedOrders = active.reduce((s, r) => s + Math.min(Math.max(0, r.orders), r.interactions), 0);
  // Laplace-smoothed cohort mean avoids 0 or 1 edge priors when orders are 0 or 100%.
  const priorRate = (totalCappedOrders + 1) / (totalInteractions + 2);
  // Expected trials per conversion (Rule of 1/p0), bounded cleanly within [5, 100].
  const priorClicks = Math.min(100, Math.max(5, Math.round(1 / Math.max(0.01, priorRate))));
  return { priorRate, priorClicks, source: 'DATA_DRIVEN' };
}

/**
 * IMDb / Dirichlet Smoothing prior order count m0 = median effective orders of active creators.
 * Falls back to Laplace prior m0 = 1 when fewer than 3 active creators exist.
 */
export function resolveCategorySmoothingOrders(
  effectiveOrders: number[],
  fallback = 1,
): DynamicParamResult {
  const valid = effectiveOrders.filter((v) => Number.isFinite(v) && v > 0);
  if (valid.length < 3) {
    return { value: Math.max(1, fallback), source: 'CONFIG_FALLBACK', sampleSize: valid.length };
  }
  const med = median(valid);
  if (!Number.isFinite(med) || med <= 0) {
    return { value: Math.max(1, fallback), source: 'CONFIG_FALLBACK', sampleSize: valid.length };
  }
  return {
    value: Math.max(1, med),
    source: 'DATA_DRIVEN',
    sampleSize: valid.length,
  };
}

/**
 * Compute dynamic conversion scale S = median(r_low) / ln(2) so the cohort median
 * maps exactly to 50.0/100 under 100 * (1 - exp(-r_low / S)).
 * Backward compatible when explicitly passed a positive fallback in tests with < 5 samples.
 */
export function dynamicConversionScale(
  rLowValues: number[],
  fallback = MATCHING_CONFIG.conversionScale,
  calibrateToMedian50 = false,
): DynamicParamResult {
  const valid = rLowValues.filter((v) => Number.isFinite(v) && v > 0);
  if (valid.length < 5) {
    return { value: fallback, source: 'CONFIG_FALLBACK', sampleSize: valid.length };
  }
  const med = median(valid);
  if (!Number.isFinite(med) || med <= 0) {
    return { value: fallback, source: 'CONFIG_FALLBACK', sampleSize: valid.length };
  }
  const rawScale = calibrateToMedian50 ? med / Math.LN2 : med;
  return {
    value: Math.min(0.35, Math.max(0.01, rawScale)),
    source: 'DATA_DRIVEN',
    sampleSize: valid.length,
  };
}

export type FollowerTier = 'NANO' | 'MICRO' | 'MID' | 'MACRO' | 'MEGA';
export function classifyFollowerTier(followers: number): FollowerTier {
  if (followers >= 1_000_000) return 'MEGA';
  if (followers >= 500_000) return 'MACRO';
  if (followers >= 100_000) return 'MID';
  if (followers >= 10_000) return 'MICRO';
  return 'NANO';
}

// Legacy band table kept for backwards compatibility with older config versions.
export const reachBands = [
  [1000, 100], [5000, 200], [10000, 500], [50000, 2000],
  [110000, 3000], [150000, 4000], [200000, 5000],
] as const;

export type ReachBands = readonly (readonly [number, number])[];
export function reachScore(followers: number, bands: ReachBands = reachBands) {
  if (!Number.isFinite(followers) || followers <= 0) return 0;
  let start = 0, points = 0;
  for (const [end, step] of bands) {
    if (followers <= end) return points + (followers - start) / step;
    points += (end - start) / step;
    start = end;
  }
  return 100;
}

/**
 * Log10-scaled percentile reach within the same platform cohort (no hardcoded cliffs).
 * Falls back cleanly to log10 normalization if cohort has fewer than 2 creators.
 */
export function logPercentileReach(
  followers: number,
  cohortLogFollowers: number[],
  verifiedChannelCount = 0,
): number {
  const safe = Math.max(0, Number.isFinite(followers) ? followers : 0);
  const logVal = Math.log10(safe + 1);
  const base =
    cohortLogFollowers.length >= 2
      ? quantileRank(cohortLogFollowers, logVal) * 100
      : clamp((logVal / 6) * 100);
  const multiChannelBonus = verifiedChannelCount >= 2 ? 5 : 0;
  return clamp(base + multiChannelBonus);
}

export function socialReach(
  followers: number,
  tierPercentile: number | null,
  bands?: ReachBands,
) {
  const reach = reachScore(followers, bands);
  return tierPercentile === null ? reach : 0.7 * reach + 0.3 * clamp(tierPercentile);
}

/** BM25 lexical relevance via MiniSearch (0–100 normalized). */
export function computeBm25Scores(
  queryText: string,
  docs: Array<{ id: string; text: string }>,
): Map<string, number> {
  const out = new Map<string, number>();
  const q = queryText.trim();
  if (!q || !docs.length) return out;
  const index = new MiniSearch({
    fields: ['text'],
    storeFields: ['id'],
  });
  index.addAll(docs.map((d) => ({ id: d.id, text: d.text || '' })));
  const results = index.search(q, { prefix: true, fuzzy: 0.15 });
  const maxScore = results.reduce((m, r) => Math.max(m, r.score), 0);
  if (maxScore > 0) {
    for (const r of results) {
      out.set(String(r.id), clamp((r.score / maxScore) * 100));
    }
  }
  return out;
}

/** Detailed RRF rank breakdown per creator for transparent UI explanation. */
export interface RrfRankDetail {
  score: number;
  ranks: Array<number | undefined>;
  activeSources: number;
  poolSizes: number[];
}

export function rrfBlendWithDetails(
  rankings: Array<Map<string, number>>,
  ids: string[],
  k = 60,
): Map<string, RrfRankDetail> {
  const idSet = new Set(ids);
  const filteredRankings = rankings.map((m) => {
    const sub = new Map<string, number>();
    for (const [id, val] of m.entries()) {
      if (idSet.has(id)) sub.set(id, val);
    }
    return sub;
  });
  const activeFlags = filteredRankings.map((m) => m.size > 0);
  const activeCount = activeFlags.filter(Boolean).length;
  const out = new Map<string, RrfRankDetail>();
  if (!activeCount || !ids.length) return out;
  const rankMaps = filteredRankings.map((scores) => {
    if (!scores.size) return new Map<string, number>();
    const sorted = [...scores.entries()].sort(
      ([idA, scoreA], [idB, scoreB]) => scoreB - scoreA || (idA < idB ? -1 : idA > idB ? 1 : 0),
    );
    return new Map(sorted.map(([id], idx) => [id, idx + 1]));
  });
  const poolSizes = rankMaps.map((m) => m.size);
  const maxPossible = activeCount / (k + 1);
  for (const id of ids) {
    let raw = 0;
    const ranks = rankMaps.map((rMap) => {
      const rank = rMap.get(id);
      if (rank !== undefined) raw += 1 / (k + rank);
      return rank;
    });
    if (raw > 0) {
      out.set(id, {
        score: clamp((raw / maxPossible) * 100),
        ranks,
        activeSources: activeCount,
        poolSizes,
      });
    }
  }
  return out;
}

/** Reciprocal Rank Fusion (Cormack, Clarke & Büttcher, SIGIR 2009), normalized 0–100. */
export function rrfBlend(
  rankings: Array<Map<string, number>>,
  ids: string[],
  k = 60,
): Map<string, number> {
  const details = rrfBlendWithDetails(rankings, ids, k);
  const out = new Map<string, number>();
  for (const [id, d] of details.entries()) out.set(id, d.score);
  return out;
}

export function normalizeWeightsForNoTarget(_weights: MatchingAxes): MatchingAxes {
  return {
    categoryScore: 0,
    conversionRateScore: 1,
    priceFitScore: 0,
    tierAndSocialScore: 0,
    trustAndReliabilityScore: 0,
  };
}

/**
 * Rank the eligible cohort using unified 3-axis WSM (Weighted Sum Model) on [0, 100].
 * Weighted contributions are returned separately for linear interpretability.
 */
export function rankMatchingCohort(
  rows: MatchingAxes[],
  weights: MatchingAxes,
) {
  if (!rows.length) return [];
  const effectiveWeights = weights;
  const norms = Object.fromEntries(AXES.map((axis) => [axis, 100])) as MatchingAxes;
  return rows.map((row) => {
    // Keep full precision internally for weighted sum; round displayed contributions to 1 decimal place.
    const rawWeighted = AXES.reduce(
      (sum, axis) => sum + clamp(row[axis]) * effectiveWeights[axis],
      0,
    );
    const contributions = Object.fromEntries(
      AXES.map((axis) => [
        axis,
        Math.round(clamp(row[axis]) * effectiveWeights[axis] * 10) / 10,
      ]),
    ) as MatchingAxes;
    const weighted = Math.round(rawWeighted * 10) / 10;
    const rawScore = clamp(rawWeighted);
    return {
      score: Math.round(rawScore),
      calculation: { norms, weighted, rawScore, distanceToBest: 0, distanceToWorst: 100 },
      trustMultiplier: 1,
      contributions,
      effectiveWeights,
    };
  });
}
