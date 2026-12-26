jest.mock('../commissions/commission-settings', () => { const actual = jest.requireActual('../commissions/commission-settings'); return { ...actual, readCommissionSettings: jest.fn(async () => ({ ...actual.DEFAULT_COMMISSION_SETTINGS, version: 'default', effectiveAt: null })) }; });
import { assertConfiguredRetainedFloors, assertRetainedFloor, productPricingPolicy } from './retained-floor.policy';

describe('retained floor protection', () => {
  it('rejects a below-floor amount after voucher AND total commission', () => {
    expect(() => assertRetainedFloor({ gross: 150000, discount: 15000, commission: 37500, floor: 100000 }))
      .toThrow('2.500');
    expect(assertRetainedFloor({ gross: 150000, discount: 15000, commission: 15000, floor: 100000 })).toBe(120000);
  });
  it('compares cents and all purchased units, without counting shipping', () => {
    expect(assertRetainedFloor({ gross: 300.3, discount: 30.03, commission: 30.03, floor: 120.12, quantity: 2 })).toBe(240.24);
    expect(() => assertRetainedFloor({ gross: 300.3, discount: 30.03, commission: 30.04, floor: 120.12, quantity: 2 })).toThrow();
    expect(() => assertRetainedFloor({ gross: NaN, discount: 0, commission: 0, floor: 1 })).toThrow();
  });
  function fixture() {
    const product: any = { id: 'p', storeId: 's', sku: 'P', price: 150000, floorPrice: 100000,
      isAffiliateEnabled: true, variants: [], categoryName: 'Skin' };
    const profile = { collaboratorProfile: { tier: { name: 'Diamond' } } };
    const deal: any = { storeId: 's', productId: 'p', collaboratorId: 'kol', approvedCommissionRate: 25, collaborator: profile };
    const coupon: any = { storeId: 's', collaboratorId: 'kol', displayCode: 'KOL10', scopeType: 'STORE_WIDE',
      discountType: 'PERCENTAGE', discountValue: 10, collaborator: profile, couponProducts: [], couponCategories: [] };
    const tx: any = {
      auditLog:{findMany:jest.fn(async()=>[])}, store:{findUnique:jest.fn(async()=>({id:'s',categoryName:null}))}, $queryRaw: jest.fn().mockResolvedValue([]),
      product: { findMany: jest.fn().mockResolvedValue([product]) },
      exclusiveDealProposal: { findMany: jest.fn().mockResolvedValue([deal]) },
      coupon: { findMany: jest.fn().mockResolvedValue([coupon]) } };
    return { product, deal, coupon, tx, run: () => assertConfiguredRetainedFloors(tx, 's') };
  }
  it('checks combined approved Deal and creator voucher without adding the tier again', async () => {
    const f = fixture(); await expect(f.run()).rejects.toThrow('2.500');
    f.product.floorPrice = 97500; await expect(f.run()).resolves.toBeUndefined();
  });
  it('allows real valid contracts even when the hypothetical maximum reserve is below the floor', async () => {
    const f = fixture(); f.deal.approvedCommissionRate = 16;
    await expect(f.run()).resolves.toBeUndefined();
    expect(productPricingPolicy()).toMatchObject({ voucherPercent: 20, commissionPercent: 25 });
  });
  it('respects variant floors and skips coupons outside product/category scope', async () => {
    const f = fixture(); f.coupon.scopeType = 'PRODUCTS';
    f.product.variants = [{ sku: 'P-50', price: 120000, floorPrice: 90001 }];
    await expect(f.run()).rejects.toThrow('P-50');
    f.product.variants[0].floorPrice = 90000; await expect(f.run()).resolves.toBeUndefined();
    f.coupon.scopeType = 'CATEGORIES'; f.coupon.couponCategories = [{ categoryName: 'Clothes' }];
    await expect(f.run()).resolves.toBeUndefined();
  });
  it('bounds fixed voucher allocation by the minimum basket and discount cap', async () => {
    const f = fixture(); f.coupon.discountType = 'FIXED_AMOUNT'; f.coupon.discountValue = 50000;
    f.coupon.minimumOrderAmount = 500000; // 15k allocated to a 150k unit.
    await expect(f.run()).rejects.toThrow('2.500');
    f.coupon.maximumDiscountAmount = 30000; await expect(f.run()).resolves.toBeUndefined();
  });
});
