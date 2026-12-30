import type {
  CampaignGoal,
  MatchingWeights,
  ScoreBreakdown,
} from "../../services/ai-recommendation.service";
export const matchingAxes = [
  { key: "semantic", axis: "categoryScore", label: "Ngành & nội dung" },
  { key: "conversion", axis: "conversionRateScore", label: "Hiệu suất bán" },
  { key: "priceFit", axis: "priceFitScore", label: "Khớp giá" },
  { key: "social", axis: "tierAndSocialScore", label: "Sức ảnh hưởng" },
  { key: "trust", axis: "trustAndReliabilityScore", label: "Độ tin cậy" },
] as const;
export const activePerformanceAxes = matchingAxes.filter(
  ({ key }) => key !== "social" && key !== "trust",
);
export const matchingPresets: {
  id: CampaignGoal;
  label: string;
  weights: MatchingWeights;
}[] = [
  {
    id: "BALANCED",
    label: "Cân bằng",
    weights: {
      semantic: 40,
      conversion: 45,
      priceFit: 15,
      social: 0,
      trust: 0,
    },
  },
  {
    id: "CONVERSION",
    label: "Tối ưu doanh số",
    weights: {
      semantic: 25,
      conversion: 60,
      priceFit: 15,
      social: 0,
      trust: 0,
    },
  },
  {
    id: "AWARENESS",
    label: "Ưu tiên nội dung",
    weights: {
      semantic: 60,
      conversion: 25,
      priceFit: 15,
      social: 0,
      trust: 0,
    },
  },
  {
    id: "COLD_START",
    label: "CTV tiềm năng",
    weights: {
      semantic: 100,
      conversion: 0,
      priceFit: 0,
      social: 0,
      trust: 0,
    },
  },
];
export type AxisKey = keyof ScoreBreakdown;
export function isAxisAvailable(
  kol: {
    evidence?: {
      axisAvailability?: Partial<Record<'categoryScore' | 'conversionRateScore' | 'priceFitScore', boolean>>;
      hasCategory?: boolean;
      targetPrice?: number;
      averagePrice?: number;
    };
    lifetimeStats?: { totalOrders?: number };
    scoreBreakdown?: Partial<ScoreBreakdown>;
  },
  axis: AxisKey,
): boolean {
  if (axis === 'tierAndSocialScore' || axis === 'trustAndReliabilityScore') return false;
  const explicit = kol.evidence?.axisAvailability?.[axis];
  if (typeof explicit === 'boolean') return explicit;
  if (axis === 'categoryScore') return kol.evidence?.hasCategory ?? true;
  if (axis === 'conversionRateScore') return (kol.lifetimeStats?.totalOrders ?? 0) > 0;
  return (
    (kol.lifetimeStats?.totalOrders ?? 0) > 0 &&
    (kol.evidence?.targetPrice ?? 0) > 0 &&
    (kol.evidence?.averagePrice ?? 0) > 0
  );
}
export function extractConditionWarnings(kol: { evidence?: { warnings?: string[] } }): string[] {
  return (kol.evidence?.warnings ?? []).filter((text) =>
    /cảnh báo|trễ hạn|hoàn trả|chưa đạt chỉ tiêu|không đạt kpi|vi phạm|tạm khóa|tạm ngưng|cooldown|nghi vấn|bất thường/i.test(text),
  );
}
export const potentialAxes = matchingAxes.filter(({key}) => key === 'semantic');
const potentialDefaults: Record<CampaignGoal, [number, number, number]> = {
  BALANCED: [100,0,0], CONVERSION: [100,0,0], AWARENESS: [100,0,0], COLD_START: [100,0,0],
};
export const potentialPresets = matchingPresets.map(preset => {
  const [semantic,social,trust] = potentialDefaults[preset.id];
  return {...preset, weights: {semantic,social,trust,conversion:0,priceFit:0}};
});
export const defaultAxisWeights: Required<ScoreBreakdown> = {
  categoryScore: 0.4,
  conversionRateScore: 0.45,
  priceFitScore: 0.15,
  tierAndSocialScore: 0,
  trustAndReliabilityScore: 0,
};
export function resolveMatchBadgeLabel(
  kol: {
    matchScore: number;
    matchLevel?: string;
    isRisingStar?: boolean;
    scoringWeights?: Partial<Record<keyof ScoreBreakdown, number>>;
  },
  campaignGoal?: CampaignGoal,
): string {
  const isColdGoal =
    campaignGoal === "COLD_START" ||
    (campaignGoal == null &&
      (kol.scoringWeights?.conversionRateScore ?? 1) === 0 &&
      (kol.scoringWeights?.priceFitScore ?? 1) === 0);
  if (isColdGoal && kol.isRisingStar) {
    return kol.matchScore >= 75
      ? "Tiềm năng cao"
      : kol.matchScore >= 55
        ? "Có tiềm năng"
        : "Cần kiểm chứng";
  }
  return (
    kol.matchLevel ||
    (kol.matchScore >= 70
      ? "Rất phù hợp"
      : kol.matchScore >= 50
        ? "Phù hợp"
        : "Cần cân nhắc")
  );
}
/** Integer redistribution preserves 100% even when all other axes were zero. */
export function rebalanceWeights(
  current: MatchingWeights,
  key: keyof MatchingWeights,
  value: number,
  axes: ReadonlyArray<(typeof matchingAxes)[number]> = matchingAxes,
): MatchingWeights {
  value = Math.round(Math.min(100, Math.max(0, value)));
  const rest = axes
    .map((item) => item.key)
    .filter((item) => item !== key);
  const total = rest.reduce((sum, item) => sum + current[item], 0);
  const next = { ...current, [key]: value };
  let assigned = 0;
  rest.forEach((item, index) => {
    const amount =
      index === rest.length - 1
        ? 100 - value - assigned
        : Math.floor(
            (100 - value) * (total ? current[item] / total : 1 / rest.length),
          );
    next[item] = amount;
    assigned += amount;
  });
  return next;
}

const FOLLOWER_TIER_LABELS: Record<string, string> = {
  NANO: "Khởi điểm",
  MICRO: "Quy mô nhỏ",
  MID: "Tầm trung",
  MACRO: "Quy mô lớn",
  MEGA: "Siêu lớn",
};

export function followerTierLabel(tier?: string | null): string {
  if (!tier) return "";
  return FOLLOWER_TIER_LABELS[tier] ?? tier;
}
