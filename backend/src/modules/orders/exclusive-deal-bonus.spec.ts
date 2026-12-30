import { exclusiveDealBonus } from './exclusive-deal-bonus';

describe('VIP entitlement independent of attribution link type', () => {
  const deal = { productId: 'product', collaboratorId: 'kol', storeId: 'shop', approvedCommissionRate: 13 };
  it('retains the VIP bonus for a creator buying through campaign attribution', () => {
    expect(exclusiveDealBonus(deal, 'product', 'kol', 'shop')).toBe(3);
  });
  it.each([
    ['other-product', 'kol', 'shop'], ['product', 'other-kol', 'shop'],
    ['product', 'kol', 'other-shop'], ['product', null, 'shop'],
  ])('does not leak an entitlement across product, creator or store', (product, kol, shop) => {
    expect(exclusiveDealBonus(deal, product!, kol, shop!)).toBe(0);
  });
  it('does not grant VIP without an approved deal', () => {
    expect(exclusiveDealBonus(undefined, 'product', 'kol', 'shop')).toBe(0);
  });
  it.each([[11, 1], [12, 2], [13, 3], [30, 20], [55, 40], [10, 0], [NaN, 0]])('calculates rate %s up to default 50% ceiling as bonus %s', (rate, bonus) => {
    expect(exclusiveDealBonus({ ...deal, approvedCommissionRate: rate }, 'product', 'kol', 'shop')).toBe(bonus);
  });
  it('honors per-category maxRate ceiling above and below 25%', () => {
    expect(exclusiveDealBonus({ ...deal, approvedCommissionRate: 30 }, 'product', 'kol', 'shop', 10, 25)).toBe(15);
    expect(exclusiveDealBonus({ ...deal, approvedCommissionRate: 30 }, 'product', 'kol', 'shop', 12, 30)).toBe(18);
  });
});
