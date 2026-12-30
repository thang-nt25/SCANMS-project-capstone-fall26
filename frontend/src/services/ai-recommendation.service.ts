import api from './api';

export interface ScoreBreakdown {
  trustAndReliabilityScore?: number;
  categoryScore: number;
  conversionRateScore: number;
  tierAndSocialScore: number;
  priceFitScore: number;
}

export interface KolSocialChannelSummary {
  platform: string;
  channelName: string;
  channelUrl: string;
  followerCount: number;
  isPrimary: boolean;
}

export interface KolLifetimeStatsSummary {
  totalClicks?: number;
  dataConfidence?: string;
  totalOrders: number;
  grossRevenue: number;
  conversionRate: number;
  avgSellingPrice?: number;
  primaryCategory: string;
}

export interface KolMatchResult {
  dataConfidence?: 'HIGH' | 'MEDIUM' | 'LOW';
  contributionBreakdown?: ScoreBreakdown;
  trustMultiplier?: number;
  calculation?: {
    norms: ScoreBreakdown;
    weighted: number;
    rawScore: number;
    distanceToBest: number;
    distanceToWorst: number;
  };
  evidence?: {
    axisAvailability?: {
      categoryScore: boolean;
      conversionRateScore: boolean;
      priceFitScore: boolean;
    };
    trustPriorRate?: number;
    followers?: number;
    followerTier?: 'NANO' | 'MICRO' | 'MID' | 'MACRO' | 'MEGA';
    rubricStatus?: 'EKYC_VERIFIED' | 'EKYC_PENDING' | 'EKYC_FLAGGED';
    engagementTier?: 'HIGH' | 'HEALTHY' | 'LOW' | 'UNKNOWN';
    tierScore?: number | null;
    specialtyScore?: number;
    specialtyShare?: number;
    baseProfileScore?: number;
    bm25Score?: number;
    bm25Rank?: number;
    bm25PoolSize?: number;
    sbertScore?: number;
    sbertRank?: number;
    sbertPoolSize?: number;
    rrfActiveSources?: number;
    recentRevenue?: number;
    effectiveOrders?: number;
    smoothingOrdersSource?: 'DATA_DRIVEN' | 'CONFIG_FALLBACK';
    benchmarkPrice?: number;
    smoothingOrders?: number;
    industryWeightCap?: number;
    netGmvDecay?: number;
    gmvScale?: number;
    crScore?: number;
    gmvScore?: number;
    priorSource?: 'DATA_DRIVEN' | 'LAPLACE_FALLBACK';
    contentCount?: number;
    contentMatches?: string[];
    contentSimilarity?: number;
    contentWeight?: number;
    hasCategory?: boolean;
    targetPrice?: number;
    averagePrice?: number;
    priceSigma?: number;
    priceSigmaSource?: 'DATA_DRIVEN' | 'CONFIG_FALLBACK';
    linkClicks?: number;
    voucherSaves?: number;
    priorClicks?: number;
    conversionScale?: number;
    conversionScaleSource?: 'DATA_DRIVEN' | 'CONFIG_FALLBACK';
    priorRate?: number;
    conservativeRate?: number;
    conversionMarginOfError?: number;
    specialtyMatch?: 'EXACT' | 'RELATED' | 'PROFILE' | 'NONE';
    semanticSimilarity?: number;
    industryShare?: number;
    industryWeight?: number;
    profileScore?: number;
    sampleOnTime?: number;
    refundedOrders?: number;
    deliveredOrders?: number;
    goodTrustWeight?: number;
    badTrustWeight?: number;
    dealViolations?: number;
    dealAchievedCount?: number;
    dealFailedCount?: number;
    halfLifeDays?: number;
    returnRate: number; fraudPenalty: number; sampleSla: number; sampleCount: number; adjustedConversionRate: number; semanticSource: string; warnings: string[] };
  scoringMode?: 'COLD_START' | 'PERFORMANCE';
  scoringWeights?: { [K in keyof ScoreBreakdown]: number };
  isRisingStar?: boolean;
  collaboratorId: string;
  fullName: string;
  email: string;
  avatarUrl?: string;
  tierName: string;
  bio: string;
  matchScore: number;
  matchLevel: string;
  categoryMatchSource?: 'SALES' | 'PROFILE' | 'NONE';
  matchedCategory?: string;
  specialtyCategories?: string[];
  scoreBreakdown: ScoreBreakdown;
  aiReasoning: string;
  keyStrengths: string[];
  socialChannels: KolSocialChannelSummary[];
  lifetimeStats: KolLifetimeStatsSummary;
  cooperationId?: string;
  cooperationStatus?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'TERMINATED' | 'BLOCKED';
  requestedByKol?: boolean;
}

export interface TargetProductSummary {
  productId: string;
  title: string;
  category: string;
  price: number;
  imageUrl?: string;
  commissionRate: number;
}

export interface AiRecommendationResponse {
  matchingModel?: { version: string; campaignGoal: CampaignGoal; weights: ScoreBreakdown; semanticSource: string; halfLifeDays: number; priorConversionRate: number; notes: string[] };
  calculatedAt: string;
  targetProduct?: TargetProductSummary;
  totalKolsScanned: number;
  recommendedKols: KolMatchResult[];
  summaryCounts?: {
    performanceCount: number;
    coldStartCount: number;
  };
}

export interface RecommendKolsParams {
  campaignGoal?: CampaignGoal;
  weights?: MatchingWeights;
  productId?: string;
  category?: string;
  priceRange?: 'ALL' | 'UNDER_200K' | 'FROM_200K_TO_500K' | 'FROM_500K_TO_1M' | 'OVER_1M';
  minTier?: string;
  minConversionRate?: number;
  limit?: number;
  resultScope?: 'all';
  mode?: 'ALL' | 'PERFORMANCE' | 'COLD_START';
}

export type CampaignGoal = 'BALANCED' | 'CONVERSION' | 'AWARENESS' | 'COLD_START';
export type MatchingWeights = { semantic: number; conversion: number; priceFit: number; social: number; trust: number };

// The first CPU inference on the production VPS can take longer while loading the model.
const MATCHING_REQUEST_TIMEOUT = 45_000;

export interface KolDiscoverabilityStatus {
  kycApproved: boolean;
  channelCount: number;
  hasBio: boolean;
  hasSpecialty: boolean;
  completedSamples: number;
  cleanOrders: number;
  approvedDealsCount: number;
  achievedDealsCount: number;
}

export const aiRecommendationService = {
  getMyDiscoverability: async (): Promise<KolDiscoverabilityStatus> => {
    const res = await api.get('/ai/my-discoverability', { headers: { 'x-skip-cache': 'true' } });
    return res.data?.data || res.data || res;
  },

  // Gợi ý Top KOLs cho 1 sản phẩm cụ thể
  getRecommendationsForProduct: async (
    productId: string,
    params?: RecommendKolsParams,
    fresh = false,
  ): Promise<AiRecommendationResponse> => {
    const res = await api.get(`/ai/recommend-kols/${productId}`, { timeout: MATCHING_REQUEST_TIMEOUT, params: { ...params, weights: params?.weights ? JSON.stringify(params.weights) : undefined }, headers: fresh ? { 'x-skip-cache': 'true', 'x-refresh-recommendations': '1' } : undefined });
    return res.data?.data || res.data || res;
  },

  // Gợi ý KOLs theo bộ lọc tùy chỉnh
  getGeneralRecommendations: async (
    params?: RecommendKolsParams,
    fresh = false,
  ): Promise<AiRecommendationResponse> => {
    const res = await api.get('/ai/recommend-kols', { timeout: MATCHING_REQUEST_TIMEOUT, params: { ...params, weights: params?.weights ? JSON.stringify(params.weights) : undefined }, headers: fresh ? { 'x-skip-cache': 'true', 'x-refresh-recommendations': '1' } : undefined });
    return res.data?.data || res.data || res;
  },

  // Phân tích đối sánh 1-1 chuyên sâu
  analyzeMatch: async (productId: string, collaboratorId: string) => {
    const res = await api.post('/ai/match-analysis', { productId, collaboratorId }, { timeout: MATCHING_REQUEST_TIMEOUT });
    return res.data?.data || res.data || res;
  },
};
