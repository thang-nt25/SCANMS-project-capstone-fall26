import type { KolMatchResult } from '../../services/ai-recommendation.service';
import { matchingAxes } from './matching-settings';

// [upper follower count, followers per point]. Keep fractional points until display.
export const reachBands = [
  [1000, 100], [5000, 200], [10000, 500], [50000, 2000],
  [110000, 3000], [150000, 4000], [200000, 5000],
] as const;

export type Bands = readonly (readonly [number, number])[];
export const getReachSteps = (reachBands:Bands = defaultBands) => reachBands.map(([end, step], index) => {
  const start = index ? reachBands[index - 1][0] : 0;
  const points = reachBands.slice(0, index).reduce((total, [limit, perPoint], i) =>
    total + (limit - (i ? reachBands[i - 1][0] : 0)) / perPoint, 0);
  return { start, end, step, points, max: points + (end - start) / step };
});

const defaultBands = reachBands;
export function reachScore(followers: number,bands?:Bands) {
  if (!Number.isFinite(followers) || followers <= 0) return 0;
  const band = getReachSteps(bands).find(b => followers <= b.end);
  return band ? band.points + (followers - band.start) / band.step : 100;
}

// Only the social column changes. Replace this creator's squared term in
// the original cohort norm, keeping the original candidates and anchors.
export function simulateReach(kol: KolMatchResult, followers: number) {
  const { calculation, scoringWeights, trustMultiplier, evidence } = kol;
  if (!calculation || !scoringWeights || trustMultiplier == null || evidence?.tierScore === undefined) return;
  const reach = reachScore(followers,evidence.reachBands);
  const social = evidence.tierScore === null ? reach : .6 * reach + .4 * evidence.tierScore;
  let weighted = 0;
  const best: number[] = [], worst: number[] = [];
  for (const {axis} of matchingAxes) {
    const original = kol.scoreBreakdown[axis] ?? 0;
    const score = axis === 'tierAndSocialScore' ? social : original;
    const norm = calculation.norms[axis];
    if (!norm) return;
    const weight = scoringWeights[axis] ?? 0;
    const scale = weight / Math.sqrt(norm ** 2 - original ** 2 + score ** 2);
    best.push(100 * scale - score * scale);
    worst.push(score * scale);
    weighted += Math.round(score * weight * 100) / 100;
  }
  const distance = Math.hypot(...worst);
  const topsis = 100 * distance / (distance + Math.hypot(...best));
  const raw = followers === evidence.followers ? calculation.rawScore : (weighted + topsis) / 2 * trustMultiplier;
  return { reach, social, total: Math.round(Math.min(100, raw)) };
}
