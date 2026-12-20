import type {
  CampaignGoal,
  MatchingWeights,
  ScoreBreakdown,
} from "../../services/ai-recommendation.service";
export const matchingAxes = [
  { key: "semantic", axis: "categoryScore", label: "Ngành & nội dung" },
  { key: "conversion", axis: "conversionRateScore", label: "Chuyển đổi" },
  { key: "priceFit", axis: "priceFitScore", label: "Khớp giá" },
  { key: "social", axis: "tierAndSocialScore", label: "Sức ảnh hưởng" },
  { key: "trust", axis: "trustAndReliabilityScore", label: "Độ tin cậy" },
] as const;
export const activePerformanceAxes = matchingAxes.filter(({ key }) => key !== 'social');
export const matchingPresets: {
  id: CampaignGoal;
  label: string;
  weights: MatchingWeights;
}[] = [
  {
    id: "BALANCED",
    label: "Cân bằng",
    weights: {
      semantic: 30,
      conversion: 25,
      priceFit: 20,
      social: 0,
      trust: 25,
    },
  },
  {
    id: "CONVERSION",
    label: "Tối ưu doanh số",
    weights: {
      semantic: 20,
      conversion: 40,
      priceFit: 20,
      social: 0,
      trust: 20,
    },
  },
  {
    id: "AWARENESS",
    label: "Ưu tiên nội dung",
    weights: {
      semantic: 40,
      conversion: 20,
      priceFit: 15,
      social: 0,
      trust: 25,
    },
  },
  {
    id: "COLD_START",
    label: "KOC tiềm năng",
    weights: {
      semantic: 70,
      conversion: 0,
      priceFit: 0,
      social: 0,
      trust: 30,
    },
  },
];
export const potentialAxes = matchingAxes.filter(({key}) => key === 'semantic' || key === 'trust');
const potentialDefaults: Record<CampaignGoal, [number, number, number]> = {
  BALANCED: [75,0,25], CONVERSION: [70,0,30], AWARENESS: [80,0,20], COLD_START: [85,0,15],
};
export const potentialPresets = matchingPresets.map(preset => {
  const [semantic,social,trust] = potentialDefaults[preset.id];
  return {...preset, weights: {semantic,social,trust,conversion:0,priceFit:0}};
});
export const defaultAxisWeights: Required<ScoreBreakdown> = {
  categoryScore: 0.3,
  conversionRateScore: 0.25,
  priceFitScore: 0.2,
  tierAndSocialScore: 0,
  trustAndReliabilityScore: 0.25,
};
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
