import { Matrix } from 'ml-matrix';
import { BadRequestException } from '@nestjs/common';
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
  BALANCED: [0.3, 0.2, 0.2, 0.1, 0.2],
  CONVERSION: [0.2, 0.4, 0.2, 0.1, 0.1],
  AWARENESS: [0.4, 0.1, 0.1, 0.3, 0.1],
  COLD_START: [0.5, 0.1, 0.1, 0.2, 0.1],
} as const;
export type CampaignGoal = keyof typeof CAMPAIGN_PRESETS;
export const MATCHING_CONFIG = {
  halfLifeDays: 45,
  priorClicks: 50,
  fallbackConversion: 0.03,
  conversionScale: 0.08,
  priceSigma: 0.7,
  smoothingOrders: 5,
  specialtyShare: 0.6,
} as const;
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
// Potential is assessed without sales, conversion or a sales-derived tier.
export const POTENTIAL_PRESETS = {
  BALANCED: [75, 10, 15],
  CONVERSION: [70, 15, 15],
  AWARENESS: [60, 30, 10],
  COLD_START: [85, 5, 10],
} as const;

export function potentialWeights(goal: CampaignGoal = 'BALANCED', custom?: MatchingWeights): MatchingAxes {
  const [content, reach, reliability] = POTENTIAL_PRESETS[goal];
  const total = custom ? custom.semantic + custom.social + custom.trust : 0;
  return {
    categoryScore: custom && total ? custom.semantic / total : content / 100,
    conversionRateScore: 0,
    priceFitScore: 0,
    tierAndSocialScore: custom && total ? custom.social / total : reach / 100,
    trustAndReliabilityScore: custom && total ? custom.trust / total : reliability / 100,
  };
}

export function timeDecay(date: Date | string, now: Date) {
  const age = Math.max(
    0,
    (now.getTime() - new Date(date).getTime()) / 86400000,
  );
  return Number.isFinite(age)
    ? Math.exp((-Math.LN2 * age) / MATCHING_CONFIG.halfLifeDays)
    : 0;
}
export function bayesianConversion(
  orders: number,
  clicks: number,
  prior: number,
) {
  const successes = Math.min(Math.max(0, orders), Math.max(0, clicks));
  const adjusted =
    (successes + clamp(prior, 1) * MATCHING_CONFIG.priorClicks) /
    (Math.max(0, clicks) + MATCHING_CONFIG.priorClicks);
  // Wilson lower bound on observed valid trials prevents a tiny lucky sample
  // outranking established performance; EB supplies the smoothed central estimate.
  const n = Math.max(0, clicks),
    z2 = 1.96 ** 2;
  const observed = adjusted;
  const lowerBound = n
    ? (observed +
        z2 / (2 * n) -
        1.96 * Math.sqrt((observed * (1 - observed) + z2 / (4 * n)) / n)) /
      (1 + z2 / n)
    : 0;
  return {
    adjusted,
    conservativeRate: Math.min(adjusted, Math.max(0, lowerBound)),
    score:
      100 *
      (1 -
        Math.exp(
          -Math.min(adjusted, Math.max(0, lowerBound)) /
            MATCHING_CONFIG.conversionScale,
        )),
  };
}
export function gaussianPriceFit(target: number, average: number) {
  return target > 0 && average > 0
    ? 100 *
        Math.exp(
          -(Math.log(target / average) ** 2) /
            (2 * MATCHING_CONFIG.priceSigma ** 2),
        )
    : 50;
}
// [upper follower count, followers per point]. Keep fractional points until display.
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

export function socialReach(followers: number, tierPercentile: number | null, bands?: ReachBands) {
  const reach = reachScore(followers, bands);
  return tierPercentile === null ? reach : 0.6 * reach + 0.4 * clamp(tierPercentile);
}
/** Rank the eligible cohort before display filters. Absolute anchors handle equal
 * vectors/singletons. Contributions explain weighted axes, not TOPSIS distances. */
export function rankMatchingCohort(
  rows: MatchingAxes[],
  weights: MatchingAxes,
) {
  if (!rows.length) return [];
  const matrix = new Matrix([
    ...rows.map((row) => AXES.map((axis) => clamp(row[axis]))),
    AXES.map(() => 0),
    AXES.map(() => 100),
  ]);
  const norms = {} as MatchingAxes;
  for (let j = 0; j < AXES.length; j++) {
    const norm = Math.hypot(...matrix.getColumn(j));
    norms[AXES[j]] = norm;
    matrix.mulColumn(j, weights[AXES[j]] / (norm || 1));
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
        Math.round(clamp(row[axis]) * weights[axis] * 100) / 100,
      ]),
    ) as MatchingAxes;
    const weighted = AXES.reduce((sum, axis) => sum + contributions[axis], 0);
    const trustMultiplier = 1; // Compatibility for older clients. Trust is already a weighted axis.
    const rawScore = clamp((closeness * 100 + weighted) / 2);
    return {
      score: Math.round(rawScore),
      calculation: { norms, weighted, rawScore, distanceToBest: plus, distanceToWorst: minus },
      topsisScore: Math.round(closeness * 10000) / 100,
      trustMultiplier,
      contributions,
    };
  });
}
