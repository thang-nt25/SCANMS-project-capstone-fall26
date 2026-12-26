import {
  bayesianConversion,
  CAMPAIGN_PRESETS,
  classifyFollowerTier,
  computeBm25Scores,
  MATCHING_CONFIG,
  POTENTIAL_PRESETS,
  potentialWeights,
  rankMatchingCohort,
  rrfBlend,
  shannonEntropyWeights,
  smoothedTrustScore,
} from './matching-ranking.policy';
import { mergeChannelRubric, parseChannelRubric, rubricTrustDelta } from '../kyc/channel-rubric.policy';
import { defaults, resolveEffectiveConfig } from './matching-config.service';

describe('KOL Matching Engine V3 (TOPSIS + Beta-Binomial + Rubric eKYC)', () => {
  it('prevents small-sample lucky conversion (1/2) from outranking established performance (50/1000)', () => {
    const lucky = bayesianConversion(1, 2, 0.03);
    const proven = bayesianConversion(50, 1000, 0.03);
    expect(proven.conservativeRate).toBeGreaterThan(lucky.conservativeRate);
    expect(proven.score).toBeGreaterThan(lucky.score);
  });

  it('gives cold-start creator a neutral trust score lower than a proven clean creator', () => {
    const coldTrust = smoothedTrustScore({
      delivered: 0,
      refunded: 0,
      sampleDue: 0,
      sampleOnTime: 0,
      fraudPenalty: 0,
      neutralTrust: 78,
    });
    const provenTrust = smoothedTrustScore({
      delivered: 100,
      refunded: 1,
      sampleDue: 5,
      sampleOnTime: 5,
      fraudPenalty: 0,
      neutralTrust: 78,
    });
    expect(coldTrust).toBe(78);
    expect(provenTrust).toBeGreaterThan(coldTrust);
  });

  it('penalizes governance violations (sample block / deal cooldown) via trust score', () => {
    const clean = smoothedTrustScore({
      delivered: 20,
      refunded: 0,
      sampleDue: 2,
      sampleOnTime: 2,
      fraudPenalty: 0,
      violationPenalty: 0,
    });
    const penalized = smoothedTrustScore({
      delivered: 20,
      refunded: 0,
      sampleDue: 2,
      sampleOnTime: 2,
      fraudPenalty: 0,
      violationPenalty: 35,
    });
    expect(penalized).toBeLessThan(clean - 25);
  });

  it('applies manual 4-criteria eKYC rubric correctly to trust adjustment', () => {
    const highJson = mergeChannelRubric(
      {},
      { ownerAndFollowerMatched: true, growthClean: true, engagementTier: 'HIGH', avgViews: 15000 },
      'mgr-1',
    );
    const lowJson = mergeChannelRubric(
      {},
      { ownerAndFollowerMatched: true, growthClean: true, engagementTier: 'LOW' },
      'mgr-1',
    );
    const flaggedJson = mergeChannelRubric(
      {},
      { ownerAndFollowerMatched: false, growthClean: false, engagementTier: 'HIGH' },
      'mgr-1',
    );
    const highRubric = parseChannelRubric(highJson);
    const lowRubric = parseChannelRubric(lowJson);
    const flaggedRubric = parseChannelRubric(flaggedJson);
    expect(highRubric.status).toBe('EKYC_VERIFIED');
    expect(rubricTrustDelta(highRubric)).toBeGreaterThan(rubricTrustDelta(lowRubric));
    expect(flaggedRubric.status).toBe('EKYC_FLAGGED');
    expect(rubricTrustDelta(flaggedRubric)).toBeLessThan(0);
  });

  it('excludes follower/social axis from default scoring weights (4 axes proven, 2 axes cold-start) and calibrates CR scale to 0.05', () => {
    expect(MATCHING_CONFIG.conversionScale).toBe(0.05);
    for (const preset of Object.values(CAMPAIGN_PRESETS)) {
      expect(preset[3]).toBe(0);
    }
    for (const preset of Object.values(POTENTIAL_PRESETS)) {
      expect(preset[1]).toBe(0);
    }
    const coldW = potentialWeights('BALANCED');
    expect(coldW.tierAndSocialScore).toBe(0);
    expect(coldW.conversionRateScore).toBe(0);
    expect(coldW.priceFitScore).toBe(0);
    expect(coldW.categoryScore + coldW.trustAndReliabilityScore).toBeCloseTo(1, 5);

    const realistic = bayesianConversion(108, 1252, 0.03);
    expect(realistic.score).toBeGreaterThan(74);
    expect(realistic.score).toBeLessThan(80);
  });

  it('classifies standard Nano-Mega follower tiers for auxiliary UI filters', () => {
    expect(classifyFollowerTier(5_000)).toBe('NANO');
    expect(classifyFollowerTier(50_000)).toBe('MICRO');
    expect(classifyFollowerTier(250_000)).toBe('MID');
    expect(classifyFollowerTier(750_000)).toBe('MACRO');
    expect(classifyFollowerTier(1_500_000)).toBe('MEGA');
  });

  it('blends BM25 and semantic rankings via Reciprocal Rank Fusion', () => {
    const bm25 = computeBm25Scores('serum duong am da nhay cam', [
      { id: 'a', text: 'review serum duong am cho da nhay cam' },
      { id: 'b', text: 'review noi chien khong dau' },
    ]);
    const semantic = new Map([['a', 92], ['b', 20]]);
    const fused = rrfBlend([bm25, semantic], ['a', 'b']);
    expect(fused.get('a')!).toBeGreaterThan(fused.get('b') ?? 0);
  });

  it('computes pure TOPSIS scores and Shannon Entropy weights per store config', () => {
    const rows = [
      { categoryScore: 90, conversionRateScore: 80, priceFitScore: 85, tierAndSocialScore: 70, trustAndReliabilityScore: 90 },
      { categoryScore: 40, conversionRateScore: 20, priceFitScore: 50, tierAndSocialScore: 65, trustAndReliabilityScore: 78 },
    ];
    const goalW = { categoryScore: 0.3, conversionRateScore: 0.2, priceFitScore: 0.2, tierAndSocialScore: 0.1, trustAndReliabilityScore: 0.2 };
    const entropyW = shannonEntropyWeights(rows, goalW);
    const sumW = Object.values(entropyW).reduce((a, b) => a + b, 0);
    expect(sumW).toBeCloseTo(1, 5);

    const ranked = rankMatchingCohort(rows, goalW, { usePureTopsis: true, useEntropyWeights: true });
    expect(ranked[0].score).toBe(Math.round(ranked[0].topsisScore));
    expect(ranked[0].score).toBeGreaterThan(ranked[1].score);

    const merged = resolveEffectiveConfig(
      { ...defaults, byStore: { 'store-appliance': { formula: { halfLifeDays: 120, industryWeightCap: 0.7 } } } },
      'store-appliance',
    );
    expect(merged.formula.halfLifeDays).toBe(120);
    expect(merged.formula.industryWeightCap).toBe(0.7);
    expect(resolveEffectiveConfig(defaults, 'store-cosmetics').formula.halfLifeDays).toBe(45);
  });

  it('uses fixed-scale TOPSIS (no L2 distortion) so a strong KOL with weak priceFit is not dragged to 55', () => {
    const ranked = rankMatchingCohort(
      [
        { categoryScore: 91.84, conversionRateScore: 84.12, priceFitScore: 41.97, tierAndSocialScore: 0, trustAndReliabilityScore: 98.31 },
        { categoryScore: 75, conversionRateScore: 25, priceFitScore: 20, tierAndSocialScore: 0, trustAndReliabilityScore: 90 },
      ],
      { categoryScore: 0.3, conversionRateScore: 0.25, priceFitScore: 0.2, tierAndSocialScore: 0, trustAndReliabilityScore: 0.25 },
      { usePureTopsis: true },
    );
    expect(ranked[0].score).toBe(78);
    expect(ranked[0].score).toBeGreaterThan(ranked[1].score);
  });
});

it('keeps tied RRF inputs stable across retrieval orders', () => {
  const scores = new Map([['b', 60], ['a', 60]]);
  expect(rrfBlend([scores], ['a','b'])).toEqual(rrfBlend([new Map([...scores].reverse())], ['a','b']));
});
