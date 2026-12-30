import { readCommissionSettings } from '../commissions/commission-settings';
import { CommissionCalculatorService } from '../commissions/commission-calculator.service';
import { Prisma } from '@prisma/client';
jest.mock('../commissions/commission-settings', () => { const actual = jest.requireActual('../commissions/commission-settings'); return { ...actual, readCommissionSettings: jest.fn(async () => ({ ...actual.DEFAULT_COMMISSION_SETTINGS, version: 'default', effectiveAt: null })) }; });
// Pricing transactions have separate PostgreSQL integration coverage.
jest.mock('../pricing/pricing-policy', () => ({ lockPricingProducts: jest.fn(), reservePromotionBudget: jest.fn(), releasePromotionBudget: jest.fn() }));
import { OrdersService } from './orders.service';
import { allocateDiscount, priceVoucherLines } from '../coupons/voucher-pricing';

describe('Word section 6 checkout margin protection', () => {
  function fixture() {
    const coupons: Record<string, any> = {
      shop: { id: 'shop', codeNormalized: 'KOL50', storeId: 'store', status: 'ACTIVE', benefitType: 'GOODS',
        fundingSource: 'SHOP_FUNDED', scopeType: 'PRODUCTS', couponProducts: [{ productId: 'a' }], couponCategories: [],
        collaborator: { role: 'COLLABORATOR' },
        discountType: 'FIXED_AMOUNT', discountValue: 50000, minimumOrderAmount: null, maximumDiscountAmount: null,
        usageLimitTotal: 20, usageCount: 0, usageLimitPerCustomer: 1, budgetTotal: 1000000, budgetUsed: 0, shopFundingRate: 100 },
      platform: { id: 'platform', codeNormalized: 'SAN20', displayCode: 'SAN20', storeId: 'store', status: 'ACTIVE', benefitType: 'GOODS',
        fundingSource: 'PLATFORM_FUNDED', scopeType: 'STORE_WIDE', discountType: 'FIXED_AMOUNT', discountValue: 20000,
        maximumDiscountAmount: null, usageLimitTotal: 20, usageCount: 0, usageLimitPerCustomer: 1, budgetTotal: 1000000, budgetUsed: 0, shopFundingRate: 0 },
      ship: { id: 'ship', codeNormalized: 'SHIP50', displayCode: 'SHIP50', storeId: 'store', status: 'ACTIVE', benefitType: 'SHIPPING',
        fundingSource: 'SHOP_FUNDED', scopeType: 'STORE_WIDE', discountType: 'FIXED_AMOUNT', discountValue: 50000,
        maximumDiscountAmount: null, usageLimitTotal: 20, usageCount: 0, usageLimitPerCustomer: 1, budgetTotal: 1000000, budgetUsed: 0, shopFundingRate: 100 },
    };
    const store = { id: 'store', name: 'Audit Shop', isActive: true, attributionWindowDays: 30 };
    const tx: any = {
      auditLog:{findMany:jest.fn(async()=>[])},
      $queryRaw: jest.fn().mockResolvedValue([]), $executeRaw: jest.fn().mockResolvedValue(1),
      store: { findUnique: jest.fn().mockResolvedValue(store) },
      user: { findUnique: jest.fn().mockResolvedValue({ phoneNumber: '0911111111' }) },
      coupon: { findUnique: jest.fn(async ({ where }: any) => Object.values(coupons).find(c => where.id ? c.id === where.id : c.codeNormalized === where.codeNormalized)), update: jest.fn() },
      couponRedemption: { count: jest.fn().mockResolvedValue(0), create: jest.fn() },
      stackedVoucherRedemption: { count: jest.fn().mockResolvedValue(0), create: jest.fn() },
      collaboratorProfile: { findUnique: jest.fn().mockResolvedValue(null) },
      exclusiveDealProposal: { findMany: jest.fn().mockResolvedValue([{ id: 'deal-a', collaboratorId: 'kol', storeId: 'store', productId: 'a', approvedCommissionRate: 13 }]) },
      order: { create: jest.fn(async ({ data }: any) => ({ id: 'order', ...data })) },
    };
    const service: any = Object.create(OrdersService.prototype);
    const params: any = {
      dto: { storeId: 'store', items: [{ productId: 'a', quantity: 1 }, { productId: 'b', quantity: 1 }],
        couponCode: 'KOL50', paymentMethod: 'COD', policyAccepted: true, customerPhone: '0900000000' },
      store, dbProducts: [{ id: 'a', price: 250000 }, { id: 'b', price: 250000 }], variantMap: new Map(),
      rawSubtotalAmount: 500000, anyProductHasDirectDiscount: false,
      couponValidationResult: { couponId: 'shop', collaboratorId: 'kol', storeId: 'store', code: 'KOL50', discountType: 'FIXED_AMOUNT', discountValue: 50000, eligibleSubtotal: 250000 },
      customerName: 'Test', customerPhone: '0900000000', shippingAddress: 'Audit address', shippingQuote: { totalFee: 25000 },
      cleanIdempotencyKey: 'audit', currentPayloadHash: 'audit', jwtSecret: 'audit-secret',
    };
    return { coupons, tx, params, run: () => service.executeStoreOrderInTransaction(tx, params) };
  }

  it('funds the voucher from shop proceeds while preserving KOL pay on the agreed goods price', async () => {
    const { tx, run } = fixture();
    await run();
    const data = tx.order.create.mock.calls[0][0].data;
    expect(data.orderItems.create).toEqual(expect.arrayContaining([
      expect.objectContaining({ productId: 'a', appliedCommissionRate: 13, calculatedCommissionAmount: 32500 }),
      expect.objectContaining({ productId: 'b', appliedCommissionRate: 10, calculatedCommissionAmount: 25000 }),
    ]));
    expect(Number(data.finalAmount)).toBe(475000);
  });

  it('freezes the configured base and tier at checkout and preserves pay after subsequent policy changes', async () => {
    const settings = { baseRate: 12, approvalThreshold: 20, maxRate: 30, tierBonuses: { bronze: 0, silver: 2, gold: 4, diamond: 6 }, version: 'new-policy', effectiveAt: new Date().toISOString() };
    (readCommissionSettings as jest.Mock).mockResolvedValueOnce(settings);
    const { tx, run } = fixture();
    tx.collaboratorProfile.findUnique.mockResolvedValue({ tier: { name: 'Silver' } });
    tx.exclusiveDealProposal.findMany.mockResolvedValue([]);
    await run();
    const data = tx.order.create.mock.calls[0][0].data;
    expect(data.rawPayload.commissionPolicy).toMatchObject({ ...settings, approvalThreshold:20, maxRate:30, tierBonusRate: 2, standardRate: 14 });
    expect(data.orderItems.create[0]).toMatchObject({ appliedCommissionRate: 14, calculatedCommissionAmount: 35000 });
    expect(data.rawPayload.goodsPricing[0].productCommissionPolicy).toMatchObject({
      tierName:'Silver', standardRate:14, tierBonusRate:2, storeVersion:'default'
    });
    const item = data.orderItems.create[0];
    const result = new CommissionCalculatorService().calculateOrderCommission([{ ...item, id: 'item', unitPrice: new Prisma.Decimal(item.unitPrice), appliedCommissionRate: new Prisma.Decimal(item.appliedCommissionRate), calculatedCommissionAmount: new Prisma.Decimal(item.calculatedCommissionAmount) }], new Prisma.Decimal(18), new Prisma.Decimal(8), undefined, undefined, { baseRate: 18, maxRate: 40 });
    expect(result.totalCommissionAmount.toNumber()).toBe(35000);
  });

  it('rejects a checkout whose actual voucher and KOL pay leave less than the floor', async () => {
    const { params, tx, run } = fixture(); params.dbProducts[0].floorPrice = 200000;
    await expect(run()).rejects.toThrow('32.500');
    expect(tx.order.create).not.toHaveBeenCalled();
  });

  it('accepts the exact retained floor, rather than blocking on a hypothetical reserve', async () => {
    const { params, run } = fixture(); params.dbProducts[0].floorPrice = 167500;
    await expect(run()).resolves.toBeDefined();
  });

  it('keeps a creator code valid at checkout when the product also has a direct discount', async () => {
    const { coupons, params, tx, run } = fixture();
    coupons.shop.stackableWithProductDiscount = false;
    params.anyProductHasDirectDiscount = true;
    await expect(run()).resolves.toBeDefined();
    expect(tx.order.create.mock.calls[0][0].data.couponCodeSnapshot).toBe('KOL50');
  });

  it.each([undefined, null, -1, '25000', NaN])('rejects missing or invalid shipping before writing an order: %p', async (totalFee) => {
    const { params, tx, run } = fixture(); params.shippingQuote = { totalFee };
    await expect(run()).rejects.toThrow('cước GHN hợp lệ');
    expect(tx.order.create).not.toHaveBeenCalled(); expect(tx.$queryRaw).not.toHaveBeenCalled();
  });

  it('keeps a genuine zero quote and never adds the freight twice', async () => {
    const { params, tx, run } = fixture(); params.shippingQuote = { totalFee: 0 };
    await run();
    expect(Number(tx.order.create.mock.calls[0][0].data.finalAmount)).toBe(450000);
  });

  it('rejects retired platform and shipping discounts inside the transaction', async () => {const { params, tx, run } = fixture();params.dto.platformCouponCode='SAN20';params.dto.shippingCouponCode='SHIP50';await expect(run()).rejects.toThrow('Chỉ sử dụng mã ưu đãi độc quyền');expect(tx.order.create).not.toHaveBeenCalled();expect(tx.stackedVoucherRedemption.create).not.toHaveBeenCalled();});

  it('rejects placing a second Shop goods voucher in the platform slot even when legacy flags allow stacking', async () => {const { coupons, params, tx, run }=fixture();coupons.platform.fundingSource='SHOP_FUNDED';coupons.platform.stackableWithShopVoucher=true;params.dto.platformCouponCode='SAN20';await expect(run()).rejects.toThrow('Chỉ sử dụng mã ưu đãi độc quyền');expect(tx.order.create).not.toHaveBeenCalled();});

  it('rejects a shipping voucher in the primary goods slot inside the transaction', async () => {
    const { coupons, tx, run } = fixture(); coupons.shop.benefitType = 'SHIPPING';
    await expect(run()).rejects.toThrow('ô tiền hàng');
    expect(tx.order.create).not.toHaveBeenCalled();
  });

  it('does not create an order when the locked voucher budget or quota is exhausted', async () => {const first=fixture();first.coupons.shop.budgetUsed=999999;await expect(first.run()).rejects.toThrow('ngân sách');expect(first.tx.order.create).not.toHaveBeenCalled();const second=fixture();second.coupons.shop.usageCount=20;await expect(second.run()).rejects.toThrow('lượt');expect(second.tx.order.create).not.toHaveBeenCalled();});

  it('allocates rounding remainders exactly without negative or over-discounted lines', () => {
    for (let count = 1; count <= 20; count++) {
      const bases = Array.from({ length: count }, (_, index) => (index + 1) * 11.11);
      const allocated = allocateDiscount(bases, 25.37);
      expect(Math.round(allocated.reduce((sum, value) => sum + value, 0) * 100)).toBe(Math.min(2537, Math.round(bases.reduce((sum, value) => sum + value, 0) * 100)));
      allocated.forEach((value, index) => { expect(value).toBeGreaterThanOrEqual(0); expect(value).toBeLessThanOrEqual(bases[index]); });
    }
    expect(priceVoucherLines([250000, 250000], [true, false], 50000, 0).map(row => row.netGoods)).toEqual([200000, 250000]);
  });
});
