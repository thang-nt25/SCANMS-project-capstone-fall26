import { standardRate, validateDealRate } from './dynamic-commission-policy';

describe('store deal and collaborator tier policy', () => {
  it('uses a multiplier on each store/product base with one decimal rate precision', () => {
    expect(standardRate(12, 1.08, 25)).toBe(13);
    expect(standardRate(4, 1.25, 10)).toBe(5);
  });

  it('rejects a missing commission policy instead of silently using a default rate', () => {
    expect(() => standardRate(null, 1.08, 25)).toThrow();
    expect(() => validateDealRate(14, 10, { defaultCommissionRate: 10, shopApprovalMaxRate: null, adminCeilingRate: 25 })).toThrow();
  });

  it('routes approval by the store policy, never by a universal 16 percent', () => {
    const electronics = { defaultCommissionRate: 4, shopApprovalMaxRate: 7, adminCeilingRate: 10 };
    expect(validateDealRate(7, 5, electronics).requiresAdminApproval).toBe(false);
    expect(validateDealRate(8, 5, electronics).requiresAdminApproval).toBe(true);
    expect(() => validateDealRate(11, 5, electronics)).toThrow();
    expect(() => validateDealRate(5, 5, electronics)).toThrow();
  });
});
