import { exclusiveDealRate } from './exclusive-deal-bonus';

describe('absolute exclusive Deal entitlement', () => {
  const deal = { productId: 'product', collaboratorId: 'kol', storeId: 'shop', approvedCommissionRate: 8 };
  it('keeps an 8 percent Deal as a total rate', () => {
    expect(exclusiveDealRate(deal, 'product', 'kol', 'shop')).toBe(8);
  });
  it.each([
    ['other-product', 'kol', 'shop'], ['product', 'other-kol', 'shop'],
    ['product', 'kol', 'other-shop'], ['product', null, 'shop'],
  ])('does not leak entitlement to another product, creator or store', (product, kol, shop) => {
    expect(exclusiveDealRate(deal, product!, kol, shop!)).toBe(0);
  });
  it('honors selected and store-wide scopes', () => {
    expect(exclusiveDealRate({ ...deal, scopeType: 'SELECTED_PRODUCTS', scopeProducts: [{ productId: 'p2' }] }, 'p2', 'kol', 'shop')).toBe(8);
    expect(exclusiveDealRate({ ...deal, scopeType: 'STORE_WIDE' }, 'p3', 'kol', 'shop')).toBe(8);
  });
  it.each([0, 26, NaN])('rejects invalid absolute rates', rate => {
    expect(exclusiveDealRate({ ...deal, approvedCommissionRate: rate }, 'product', 'kol', 'shop')).toBe(0);
  });
});
