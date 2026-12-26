import { Matrix } from 'ml-matrix';
import { BadRequestException } from '@nestjs/common';
import betaQuantile from '@stdlib/stats-base-dists-beta-quantile';
import { quantileRank } from 'simple-statistics';
import MiniSearch from 'minisearch';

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
  BALANCED: [0.3, 0.25, 0.2, 0, 0.25],
  CONVERSION: [0.2, 0.4, 0.2, 0, 0.2],
  AWARENESS: [0.4, 0.2, 0.15, 0, 0.25],
  COLD_START: [0.7, 0, 0, 0, 0.3],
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
  coldStartNeutralTrust: number;
  minOrdersForPerformance: number;
  useEntropyWeights: boolean;
  usePureTopsis: boolean;
}

export const MATCHING_CONFIG: FormulaParams = {
  halfLifeDays: 45,
  priorClicks: 50,
  fallbackConversion: 0.03,
  conversionScale: 0.05,
  priceSigma: 0.7,
  smoothingOrders: 5,
  specialtyShare: 0.6,
  industryWeightCap: 0.65,
  coldStartNeutralTrust: 78,
  minOrdersForPerformance: 5,
  useEntropyWeights: false,
  usePureTopsis: true,
};

export const DEFAULT_FORMULA_PARAMS: FormulaParams = { ...MATCHING_CONFIG };

export function resolveFormulaParams(partial?: Partial<FormulaParams>): FormulaParams {
  if (!partial) return { ...DEFAULT_FORMULA_PARAMS };
  return {
    halfLifeDays: clampRange(partial.halfLifeDays, 7, 365, DEFAULT_FORMULA_PARAMS.halfLifeDays),
    priorClicks: clampRange(partial.priorClicks, 5, 500, DEFAULT_FORMULA_PARAMS.priorClicks),
    fallbackConversion: clampRange(partial.fallbackConversion, 0.001, 0.5, DEFAULT_FORMULA_PARAMS.fallbackConversion),
    conversionScale: clampRange(partial.conversionScale, 0.01, 0.5, DEFAULT_FORMULA_PARAMS.conversionScale),
    priceSigma: clampRange(partial.priceSigma, 0.15, 3, DEFAULT_FORMULA_PARAMS.priceSigma),
    smoothingOrders: clampRange(partial.smoothingOrders, 1, 50, DEFAULT_FORMULA_PARAMS.smoothingOrders),
    specialtyShare: clampRange(partial.specialtyShare, 0, 1, DEFAULT_FORMULA_PARAMS.specialtyShare),
    industryWeightCap: clampRange(partial.industryWeightCap, 0.1, 0.9, DEFAULT_FORMULA_PARAMS.industryWeightCap),
    coldStartNeutralTrust: clampRange(partial.coldStartNeutralTrust, 50, 90, DEFAULT_FORMULA_PARAMS.coldStartNeutralTrust),
    minOrdersForPerformance: Math.round(clampRange(partial.minOrdersForPerformance, 1, 50, DEFAULT_FORMULA_PARAMS.minOrdersForPerformance)),
    useEntropyWeights: Boolean(partial.useEntropyWeights ?? DEFAULT_FORMULA_PARAMS.useEntropyWeights),
    usePureTopsis: partial.usePureTopsis ?? DEFAULT_FORMULA_PARAMS.usePureTopsis,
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

// Potential is assessed without sales, conversion, tier or follower count.
export const POTENTIAL_PRESETS = {
  BALANCED: [75, 0, 25],
  CONVERSION: [70, 0, 30],
  AWARENESS: [80, 0, 20],
  COLD_START: [85, 0, 15],
} as const;

export function potentialWeights(goal: CampaignGoal = 'BALANCED', custom?: MatchingWeights): MatchingAxes {
  const [content, , reliability] = POTENTIAL_PRESETS[goal];
  const total = custom ? custom.semantic + custom.trust : 0;
  return {
    categoryScore: custom && total ? custom.semantic / total : content / 100,
    conversionRateScore: 0,
    priceFitScore: 0,
    tierAndSocialScore: 0,
    trustAndReliabilityScore: custom && total ? custom.trust / total : reliability / 100,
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
  const p0 = Math.min(0.999, Math.max(0.001, clamp(prior, 1)));
  const alpha0 = p0 * params.priorClicks;
  const beta0 = (1 - p0) * params.priorClicks;
  const alphaPost = alpha0 + k;
  const betaPost = beta0 + (n - k);
  const adjusted = alphaPost / (alphaPost + betaPost);
  const rawLower = betaQuantile(0.05, alphaPost, betaPost);
  const conservativeRate = Number.isFinite(rawLower)
    ? Math.min(adjusted, Math.max(0, rawLower))
    : 0;
  return {
    adjusted,
    conservativeRate,
    score: 100 * (1 - Math.exp(-conservativeRate / Math.max(0.005, params.conversionScale))),
  };
}

/** Beta-smoothed trust score: neutral when there are zero observations. */
export function smoothedTrustScore(options: {
  delivered: number;
  refunded: number;
  sampleDue: number;
  sampleOnTime: number;
  fraudPenalty: number;
  rubricDelta?: number;
  violationPenalty?: number;
  neutralTrust?: number;
}) {
  const {
    delivered,
    refunded,
    sampleDue,
    sampleOnTime,
    fraudPenalty,
    rubricDelta = 0,
    violationPenalty = 0,
    neutralTrust = MATCHING_CONFIG.coldStartNeutralTrust,
  } = options;
  const hasOrders = delivered > 0;
  const hasSamples = sampleDue > 0;
  if (!hasOrders && !hasSamples) {
    return clamp(neutralTrust * (1 - clamp(fraudPenalty, 0.9)) + rubricDelta - violationPenalty);
  }
  const cleanRate = hasOrders
    ? (Math.max(0, delivered - refunded) + 8) / (delivered + 10)
    : neutralTrust / 100;
  const slaRate = hasSamples
    ? Math.max(0.5, (sampleOnTime + 1.6) / (sampleDue + 2))
    : 1;
  return clamp(100 * cleanRate * slaRate * (1 - clamp(fraudPenalty, 0.9)) + rubricDelta - violationPenalty);
}

/** Slightly asymmetric log-ratio Gaussian price fit (less penalty when down-selling). */
export function gaussianPriceFit(
  target: number,
  average: number,
  priceSigma = MATCHING_CONFIG.priceSigma,
) {
  if (!(target > 0 && average > 0)) return 50;
  const logRatio = Math.log(target / average);
  const sigma = logRatio < 0 ? priceSigma * 1.15 : priceSigma;
  return 100 * Math.exp(-(logRatio ** 2) / (2 * sigma ** 2));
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

/** Reciprocal Rank Fusion (Cormack, Clarke & Büttcher, SIGIR 2009), normalized 0–100. */
export function rrfBlend(
  rankings: Array<Map<string, number>>,
  ids: string[],
  k = 60,
): Map<string, number> {
  const active = rankings.filter((m) => m.size > 0);
  const out = new Map<string, number>();
  if (!active.length || !ids.length) return out;
  const rankMaps = active.map((scores) => {
    const sorted = [...scores.entries()].sort(
      ([idA, scoreA], [idB, scoreB]) => scoreB - scoreA || (idA < idB ? -1 : idA > idB ? 1 : 0),
    );
    return new Map(sorted.map(([id], idx) => [id, idx + 1]));
  });
  const maxPossible = active.length / (k + 1);
  for (const id of ids) {
    let score = 0;
    for (const rMap of rankMaps) {
      const rank = rMap.get(id);
      if (rank !== undefined) score += 1 / (k + rank);
    }
    if (score > 0) out.set(id, clamp((score / maxPossible) * 100));
  }
  return out;
}

/**
 * Objective Shannon Entropy weights combined with goal weights (Chen 2020,
 * MDPI Entropy, DOI 10.3390/e22020259).
 */
export function shannonEntropyWeights(
  rows: MatchingAxes[],
  goalWeights: MatchingAxes,
): MatchingAxes {
  if (rows.length < 2) return goalWeights;
  const m = rows.length;
  const mat = new Matrix(rows.map((r) => AXES.map((a) => clamp(r[a]))));
  const k = 1 / Math.log(m);
  const entropyW = AXES.map((_, j) => {
    const col = mat.getColumn(j);
    const sum = col.reduce((a, b) => a + b, 0);
    if (sum <= 0) return 0;
    let e = 0;
    for (const v of col) {
      const p = v / sum;
      if (p > 0) e -= p * Math.log(p);
    }
    return Math.max(0, 1 - k * e);
  });
  const combined = AXES.map((axis, j) => goalWeights[axis] * (entropyW[j] + 0.01));
  const total = combined.reduce((a, b) => a + b, 0);
  if (total <= 0) return goalWeights;
  return Object.fromEntries(AXES.map((axis, j) => [axis, combined[j] / total])) as MatchingAxes;
}

/**
 * Rank the eligible cohort using pure TOPSIS (Hwang & Yoon, 1981) by default.
 * Absolute 0/100 reference rows handle singletons and equal vectors.
 * Weighted contributions are returned separately for linear interpretability.
 */
export function rankMatchingCohort(
  rows: MatchingAxes[],
  weights: MatchingAxes,
  options?: { usePureTopsis?: boolean; useEntropyWeights?: boolean },
) {
  if (!rows.length) return [];
  const effectiveWeights = options?.useEntropyWeights
    ? shannonEntropyWeights(rows, weights)
    : weights;
  const usePureTopsis = options?.usePureTopsis ?? MATCHING_CONFIG.usePureTopsis;
  const matrix = new Matrix([
    ...rows.map((row) => AXES.map((axis) => clamp(row[axis]))),
    AXES.map(() => 0),
    AXES.map(() => 100),
  ]);
  const norms = {} as MatchingAxes;
  // All axes are already on the common [0, 100] scale. Use fixed-scale normalization
  // (divide by 100) instead of L2 column norm so low-mean axes (like priceFit) are
  // never artificially over-penalized when cohort size is small.
  for (let j = 0; j < AXES.length; j++) {
    norms[AXES[j]] = 100;
    matrix.mulColumn(j, effectiveWeights[AXES[j]] / 100);
  }
  const ideal = AXES.map((_, j) => Math.max(...matrix.getColumn(j)));
  const worst = AXES.map((_, j) => Math.min(...matrix.getColumn(j)));
  return rows.map((row, i) => {
    const plus = Math.hypot(...ideal.map((v, j) => matrix.get(i, j) - v));
    const minus = Math.hypot(...worst.map((v, j) => matrix.get(i, j) - v));
    const closeness = plus + minus ? minus / (plus + minus) : 0;
    const contributions = Object.fromEntries(
      AXES.map((axis) => [
        axis,
        Math.round(clamp(row[axis]) * effectiveWeights[axis] * 100) / 100,
      ]),
    ) as MatchingAxes;
    const weighted = AXES.reduce((sum, axis) => sum + contributions[axis], 0);
    const trustMultiplier = 1;
    const rawScore = usePureTopsis
      ? clamp(closeness * 100)
      : clamp((closeness * 100 + weighted) / 2);
    return {
      score: Math.round(rawScore),
      calculation: { norms, weighted, rawScore, distanceToBest: plus, distanceToWorst: minus },
      topsisScore: Math.round(closeness * 10000) / 100,
      trustMultiplier,
      contributions,
      effectiveWeights,
    };
  });
}
