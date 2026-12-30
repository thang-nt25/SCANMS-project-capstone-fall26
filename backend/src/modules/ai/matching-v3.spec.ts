import {
  bayesianConversion,
  CAMPAIGN_PRESETS,
  classifyFollowerTier,
  computeBm25Scores,
  MATCHING_CONFIG,
  POTENTIAL_PRESETS,
  potentialWeights,
  normalizeWeightsForNoTarget,
  rankMatchingCohort,
  rrfBlend,
  dynamicConversionScale,
  gaussianPriceFit,
  resolveLogPriceSigma,
  smoothedTrustScore,
} from './matching-ranking.policy';
import { mergeChannelRubric, parseChannelRubric, rubricTrustDelta } from '../kyc/channel-rubric.policy';
import { defaults, resolveEffectiveConfig } from './matching-config.service';

describe('KOL Matching Engine V3 (TOPSIS + Beta-Binomial + Rubric eKYC)', () => {
  it('gives 0 price fit when no sales history or target price exists', () => {
    expect(gaussianPriceFit(250000, 0)).toBe(0);
    expect(gaussianPriceFit(0, 250000)).toBe(0);
    expect(gaussianPriceFit(250000, 250000)).toBe(100);
  });

  it('drops trust score to 0 when fraudPenalty is 100%', () => {
    const score = smoothedTrustScore({
      delivered: 20,
      refunded: 0,
      sampleDue: 2,
      sampleOnTime: 2,
      fraudPenalty: 1,
    });
    expect(score).toBe(0);
  });

  it('supports weighted evidence in Beta Reputation', () => {
    const smallGood = smoothedTrustScore({
      delivered: 1,
      refunded: 0,
      sampleDue: 0,
      sampleOnTime: 0,
      fraudPenalty: 0,
      goodWeight: 0.25,
      badWeight: 0,
    });
    const bigGood = smoothedTrustScore({
      delivered: 1,
      refunded: 0,
      sampleDue: 0,
      sampleOnTime: 0,
      fraudPenalty: 0,
      goodWeight: 4,
      badWeight: 0,
    });
    expect(bigGood).toBeGreaterThan(smallGood);
  });

  it('computes dynamic conversion scale S with safe fallback', () => {
    expect(dynamicConversionScale([0.02, 0.03], 0.05)).toMatchObject({
      value: 0.05,
      source: 'CONFIG_FALLBACK',
    });
    expect(dynamicConversionScale([0.01, 0.02, 0.03, 0.04, 0.08], 0.05)).toMatchObject({
      value: 0.03,
      source: 'DATA_DRIVEN',
      sampleSize: 5,
    });
  });

  it('filters extreme price outliers via IQR when computing dynamic log-price sigma', () => {
    const normalPrices = Array.from({ length: 24 }, (_, i) => 200000 + (i % 5) * 25000);
    const withOutlier = [...normalPrices, 50_000_000];
    const clean = resolveLogPriceSigma(normalPrices);
    const filtered = resolveLogPriceSigma(withOutlier);
    expect(filtered.source).toBe('DATA_DRIVEN');
    expect(filtered.value).toBeCloseTo(clean.value, 2);
  });

  it('prevents small-sample lucky conversion (1/2) from outranking established performance (50/1000)', () => {
    const lucky = bayesianConversion(1, 2, 0.03);
    const proven = bayesianConversion(50, 1000, 0.03);
    expect(proven.conservativeRate).toBeGreaterThan(lucky.conservativeRate);
    expect(proven.score).toBeGreaterThan(lucky.score);
  });

  it('gives cold-start creator a neutral Laplace Beta(1,1) trust score (50) lower than a proven clean creator', () => {
    const coldTrust = smoothedTrustScore({
      delivered: 0,
      refunded: 0,
      sampleDue: 0,
      sampleOnTime: 0,
      fraudPenalty: 0,
    });
    const provenTrust = smoothedTrustScore({
      delivered: 100,
      refunded: 1,
      sampleDue: 5,
      sampleOnTime: 5,
      fraudPenalty: 0,
    });
    expect(coldTrust).toBe(50);
    expect(provenTrust).toBeGreaterThan(coldTrust);
  });

  it('penalizes deal violations and late samples as negative events in Beta Reputation', () => {
    const clean = smoothedTrustScore({
      delivered: 20,
      refunded: 0,
      sampleDue: 2,
      sampleOnTime: 2,
      fraudPenalty: 0,
      dealViolations: 0,
    });
    const penalized = smoothedTrustScore({
      delivered: 20,
      refunded: 0,
      sampleDue: 2,
      sampleOnTime: 2,
      fraudPenalty: 0,
      dealViolations: 3,
    });
    expect(penalized).toBeLessThan(clean);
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

  it('excludes follower/social and synthetic trust axes from default scoring weights and calibrates CR scale to 0.05', () => {
    expect(MATCHING_CONFIG.conversionScale).toBe(0.05);
    for (const preset of Object.values(CAMPAIGN_PRESETS)) {
      expect(preset[3]).toBe(0);
      expect(preset[4]).toBe(0);
    }
    for (const preset of Object.values(POTENTIAL_PRESETS)) {
      expect(preset[1]).toBe(0);
      expect(preset[2]).toBe(0);
    }
    const coldW = potentialWeights('BALANCED');
    expect(coldW.tierAndSocialScore).toBe(0);
    expect(coldW.conversionRateScore).toBe(0);
    expect(coldW.priceFitScore).toBe(0);
    expect(coldW.trustAndReliabilityScore).toBe(0);
    expect(coldW.categoryScore).toBeCloseTo(1, 5);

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

  it('normalizes NO_TARGET weights cleanly onto performance when no product/category exists', () => {
    const w = normalizeWeightsForNoTarget({
      categoryScore: 0.4,
      conversionRateScore: 0.45,
      priceFitScore: 0.15,
      tierAndSocialScore: 0,
      trustAndReliabilityScore: 0,
    });
    expect(w.categoryScore).toBe(0);
    expect(w.priceFitScore).toBe(0);
    expect(w.trustAndReliabilityScore).toBe(0);
    expect(w.conversionRateScore).toBeCloseTo(1, 5);

    const rows = [
      { categoryScore: 0, conversionRateScore: 80, priceFitScore: 0, tierAndSocialScore: 0, trustAndReliabilityScore: 0 },
      { categoryScore: 0, conversionRateScore: 20, priceFitScore: 0, tierAndSocialScore: 0, trustAndReliabilityScore: 0 },
    ];
    const ranked = rankMatchingCohort(rows, w);
    expect(ranked[0].score).toBeGreaterThan(ranked[1].score);
    expect(ranked[0].score).toBe(80);
  });

  it('computes unified 3-axis WSM score without L2/TOPSIS distortion', () => {
    const ranked = rankMatchingCohort(
      [
        { categoryScore: 91.84, conversionRateScore: 84.12, priceFitScore: 41.97, tierAndSocialScore: 0, trustAndReliabilityScore: 0 },
        { categoryScore: 75, conversionRateScore: 25, priceFitScore: 20, tierAndSocialScore: 0, trustAndReliabilityScore: 0 },
      ],
      { categoryScore: 0.4, conversionRateScore: 0.45, priceFitScore: 0.15, tierAndSocialScore: 0, trustAndReliabilityScore: 0 },
    );
    expect(ranked[0].score).toBe(Math.round(91.84 * 0.4 + 84.12 * 0.45 + 41.97 * 0.15));
    expect(ranked[0].score).toBeGreaterThan(ranked[1].score);
  });
});

it('keeps tied RRF inputs stable across retrieval orders', () => {
  const scores = new Map([['b', 60], ['a', 60]]);
  expect(rrfBlend([scores], ['a','b'])).toEqual(rrfBlend([new Map([...scores].reverse())], ['a','b']));
});
