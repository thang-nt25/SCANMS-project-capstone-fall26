jest.mock('../commissions/commission-settings', () => {const actual=jest.requireActual('../commissions/commission-settings');return {...actual,readCommissionSettings:jest.fn(async()=>({...actual.DEFAULT_COMMISSION_SETTINGS,version:'default',effectiveAt:null}))};});
﻿import { UserRole } from '@prisma/client';
import { AffiliateDealsService } from './affiliate-deals.service';

describe('Exception summary scope', () => {
  it.each(['approved', 'pending', 'rejected'])('summarizes the entire %s tab, independently of its page', async tab => {
    const findMany = jest.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([
      { targetOrders: 30, targetRevenue: '1000000', approvedCommissionRate: 18, proposedCommissionRate: 21 },
      { targetOrders: 10, targetRevenue: '0', approvedCommissionRate: null, proposedCommissionRate: 20 },
    ]);
    const prisma = { exclusiveDealProposal: { findMany, count: jest.fn(async () => 2) } };
    const service = Object.assign(Object.create(AffiliateDealsService.prototype), { prisma });
    const result = await service.listExceptions(UserRole.SYSTEM_ADMIN, tab, 2);
    expect(findMany.mock.calls[1][0].where).toEqual(findMany.mock.calls[0][0].where);
    expect(findMany.mock.calls[1][0].take).toBeUndefined();
    expect(result.stats).toMatchObject({ totalTargetOrders: 40, totalTargetRevenue: 1000000, avgRate: 19 });
  });
  it('does not invent an average when no proposals match', async () => {
    const prisma = { exclusiveDealProposal: { findMany: jest.fn(async () => []), count: jest.fn(async () => 0) } };
    const service = Object.assign(Object.create(AffiliateDealsService.prototype), { prisma });
    const result = await service.listExceptions(UserRole.SYSTEM_ADMIN, 'approved');
    expect(result.stats).toMatchObject({ totalTargetOrders: 0, totalTargetRevenue: 0, avgRate: 0 });
  });
});
