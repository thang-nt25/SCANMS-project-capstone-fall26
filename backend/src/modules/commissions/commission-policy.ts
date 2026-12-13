export function campaignBonusRate(campaign: {
  storeId: string; isActive: boolean; startDate: Date; endDate: Date;
  bonusCommissionRate: unknown; bonusBudgetTotal: unknown; bonusBudgetUsed?: unknown;
} | null | undefined, storeId: string, now = new Date()): number {
  if (!campaign || campaign.storeId !== storeId || !campaign.isActive ||
      campaign.startDate > now || campaign.endDate <= now) return 0;
  const rate = Number(campaign.bonusCommissionRate);
  const budget = Number(campaign.bonusBudgetTotal);
  const used = Number(campaign.bonusBudgetUsed || 0);
  return Number.isFinite(rate) && rate >= 1 && rate <= 4 &&
    Number.isFinite(budget) && budget > 0 && Number.isFinite(used) && used >= 0 && used < budget ? rate : 0;
}
