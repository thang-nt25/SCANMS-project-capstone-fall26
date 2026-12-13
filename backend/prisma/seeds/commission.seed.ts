import { campaignBonusRate } from '../../src/modules/commissions/commission-policy';
import { standardRate } from '../../src/modules/commissions/dynamic-commission-policy';
import { exclusiveDealRate } from '../../src/modules/orders/exclusive-deal-bonus';
import { amount } from './seed.helpers';
import type { SeedDataset } from './seed.types';

/** Historical snapshots use the SAME policy functions as checkout, at purchase time. */
export function seedCommissionBreakdown(
  data: SeedDataset,
  input: {
    collaboratorId: string;
    productId: string;
    storeId: string;
    referralLinkId: string;
    liveSessionId?: string;
    at: Date;
  },
) {
  const profile = data.profiles.find(
    (row) => row.userId === input.collaboratorId,
  );
  const tier = data.tiers.find((row) => row.id === profile?.tierId);
  const deal = data.deals.find(
    (row) =>
      row.status === 'APPROVED' &&
      row.storeId === input.storeId &&
      row.collaboratorId === input.collaboratorId &&
      row.productId === input.productId &&
      row.reviewedAt &&
      new Date(row.reviewedAt) <= input.at,
  );
  const link = data.referralLinks.find(
    (row) =>
      row.id === input.referralLinkId &&
      row.storeId === input.storeId &&
      row.collaboratorId === input.collaboratorId,
  );
  const campaign = data.campaigns.find((row) => row.id === link?.campaignId);
  const participating = data.campaignParticipants.some(
    (row) =>
      row.campaignId === campaign?.id &&
      row.collaboratorId === input.collaboratorId &&
      row.status === 'ACCEPTED' &&
      row.joinedAt &&
      new Date(row.joinedAt) <= input.at,
  );
  const store = data.stores.find((row) => row.id === input.storeId);
  const product = data.products.find((row) => row.id === input.productId);
  const base = Number(product?.customCommissionRate ?? store?.defaultCommissionRate ?? 10);
  const standard = standardRate(base, tier?.commissionMultiplier ?? 1, store?.adminCeilingRate ?? 25);
  const dealRate = exclusiveDealRate(
    deal
      ? {
          ...deal,
          approvedCommissionRate: deal.approvedCommissionRate,
        }
      : undefined,
    input.productId,
    input.collaboratorId,
    input.storeId,
  );
  const campaignBonus =
    participating && campaign
      ? campaignBonusRate(
          {
            ...campaign,
            isActive: campaign.isActive ?? true,
            bonusCommissionRate: campaign.bonusCommissionRate,
            bonusBudgetTotal: campaign.bonusBudgetTotal,
            startDate: new Date(campaign.startDate),
            endDate: new Date(campaign.endDate),
          },
          input.storeId,
          input.at,
        )
      : 0;
  const campaignRate = campaignBonus ? base + campaignBonus : 0;
  const campaignWins = campaignRate > Math.max(dealRate, standard);
  return {
    base,
    tier: standard - base,
    tierCode: tier?.code ?? 'BRONZE',
    tierMultiplier: Number(tier?.commissionMultiplier ?? 1),
    standard,
    deal: dealRate,
    live: 0,
    campaign: campaignWins ? campaignBonus : 0,
    rate: Math.min(25, Math.max(standard, dealRate, campaignRate)),
    campaignId: campaignWins ? campaign!.id! : null,
  };
}
