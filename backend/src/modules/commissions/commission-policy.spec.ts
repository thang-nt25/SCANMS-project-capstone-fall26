import 'reflect-metadata';
import { validateSync } from 'class-validator';
import { CreateExclusiveDealDto } from '../affiliate-deals/dto/create-exclusive-deal.dto';
import { campaignBonusRate } from './commission-policy';

describe('auxiliary campaign and Deal input', () => {
  const now = new Date('2026-10-16T12:00:00Z');
  const campaign = { storeId: 'shop', isActive: true,
    startDate: new Date(now.getTime() - 1000), endDate: new Date(now.getTime() + 1000),
    bonusCommissionRate: 2, bonusBudgetTotal: 100000, bonusBudgetUsed: 1000 };

  it('applies campaign bonus only in its store, window and budget', () => {
    expect(campaignBonusRate(campaign, 'shop', now)).toBe(2);
    expect(campaignBonusRate(campaign, 'other', now)).toBe(0);
    expect(campaignBonusRate({ ...campaign, isActive: false }, 'shop', now)).toBe(0);
    expect(campaignBonusRate({ ...campaign, endDate: now }, 'shop', now)).toBe(0);
    expect(campaignBonusRate({ ...campaign, bonusBudgetUsed: 100000 }, 'shop', now)).toBe(0);
  });

  it('accepts a Deal below 10% for a low-margin store when video review is committed', () => {
    const dto = Object.assign(new CreateExclusiveDealDto(), {
      productId: '11111111-1111-4111-8111-111111111111',
      proposedCommissionRate: 8, salesCommitment: 'Thực hiện video review',
      videoReviewCommitment: true, targetRevenue: 10000000, commitmentDays: 30,
    });
    expect(validateSync(dto)).toHaveLength(0);
    dto.videoReviewCommitment = false;
    expect(validateSync(dto).map(error => error.property)).toContain('videoReviewCommitment');
  });
});
