import { readStoreCommissionPolicy, resolveStoreProductCommission } from '../commissions/store-commission-policy';
import { productPolicyAttributes } from '../products/applied-product-commission';
import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { precedenceCommissionRate, MAX_COMMISSION_RATE } from '../commissions/commission-policy';

// Shared with the coupon validator and exposed to the product editor.
export const MAX_KOL_VOUCHER_PERCENT = 20;
export const productPricingPolicy = () => ({
  voucherPercent: MAX_KOL_VOUCHER_PERCENT,
  commissionPercent: MAX_COMMISSION_RATE,
  basis: 'SELLING_PRICE_BEFORE_VOUCHER',
  mode: 'MAXIMUM_RESERVE',
});

/** Exact line amounts, excluding shipping. Never describes retained revenue as profit. */
export function assertRetainedFloor(input: {
  gross: number; discount: number; commission: number; floor: number;
  quantity?: number; context?: string;
}) {
  const quantity = input.quantity ?? 1;
  if (![input.gross, input.discount, input.commission, input.floor, quantity].every(Number.isFinite) ||
      input.gross < 0 || input.discount < 0 || input.commission < 0 || input.floor < 0 ||
      !Number.isInteger(quantity) || quantity < 1)
    throw new BadRequestException('Dữ liệu kiểm tra giá sàn không hợp lệ.');
  const retained = new Prisma.Decimal(input.gross).minus(input.discount).minus(input.commission).toDecimalPlaces(2);
  const floor = new Prisma.Decimal(input.floor).mul(quantity);
  if (retained.lt(floor)) {
    const money = (value: Prisma.Decimal) => value.toNumber().toLocaleString('vi-VN');
    throw new BadRequestException(`${input.context || 'Sản phẩm'}: số tiền còn lại ${money(retained)} ₫ thấp hơn giá sàn ${money(floor)} ₫, thiếu ${money(floor.minus(retained))} ₫. Điều chỉnh giá bán, voucher hoặc thù lao KOL.`);
  }
  return retained.toNumber();
}

const matchesDeal = (deal: any, product: any) => deal.storeId === product.storeId && (
  deal.scopeType === 'STORE_WIDE' || deal.productId === product.id ||
  deal.scopeProducts?.some((item: any) => item.productId === product.id));
const matchesCoupon = (coupon: any, product: any) => coupon.storeId === product.storeId && (
  coupon.scopeType === 'PRODUCTS' ? coupon.couponProducts.some((item: any) => item.productId === product.id) :
  coupon.scopeType === 'CATEGORIES' ? coupon.couponCategories.some((item: any) => item.categoryName === product.categoryName) : true);

/** Check real approved contracts, not the hypothetical 20%+25% reserve.
 * Call inside the same transaction as the price / contract / voucher mutation.
 * A store advisory lock serializes those mutations without changing historic orders.
 */
export async function assertConfiguredRetainedFloors(
  tx: Prisma.TransactionClient, storeId: string,
  options: { productIds?: string[]; candidateCouponId?: string } = {},
) {
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended(${`retained-floor:${storeId}`}, 0))`;
  const now = new Date();
  const commissionPolicy = await readStoreCommissionPolicy(tx, storeId);
  const products = await tx.product.findMany({
    where: { storeId, isDeleted: false, ...(options.productIds ? { id: { in: options.productIds } } : {}) },
    include: { variants: { where: { isActive: true } } },
  });
  if (!products.length) return;
  const creator = { include: { collaboratorProfile: { include: { tier: true } } } } as const;
  const deals = await tx.exclusiveDealProposal.findMany({
    where: { storeId, status: 'APPROVED', closedAt: null, OR: [{ commitmentEndsAt: null }, { commitmentEndsAt: { gt: now } }] },
    include: { scopeProducts: true, collaborator: creator },
  });
  const coupons = await tx.coupon.findMany({
    where: { storeId, deletedAt: null, fundingSource: 'SHOP_FUNDED', benefitType: 'GOODS',
      AND: [
        { OR: [{ status: 'ACTIVE' }, ...(options.candidateCouponId ? [{ id: options.candidateCouponId }] : [])] },
        { OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] },
      ] },
    include: { couponProducts: true, couponCategories: true, collaborator: creator },
  });
  for (const product of products) {
    const eligibleDeals = deals.filter(deal => matchesDeal(deal, product));
    const rows = product.variants.length ? product.variants : [null];
    for (const variant of rows) {
      const price = Number(variant?.price ?? product.price);
      const floor = Number(variant?.floorPrice ?? product.floorPrice ?? 0);
      const context = `SKU ${variant?.sku || product.sku}`;
      assertRetainedFloor({ gross: price, floor, discount: 0, commission: 0, context });
      if (floor <= 0) continue;
      for (const deal of eligibleDeals) {
        const policy=resolveStoreProductCommission(commissionPolicy,productPolicyAttributes(product,variant),deal.collaborator?.collaboratorProfile?.tier?.name||'');
        const rate = product.isAffiliateEnabled ? precedenceCommissionRate(
          policy.standardRate-policy.baseRate, Number(deal.approvedCommissionRate), 0, policy.baseRate, policy.maxRate,
        ) : 0;
        assertRetainedFloor({ gross: price, floor, discount: 0, commission: price * rate / 100, context });
      }
      for (const coupon of coupons.filter(coupon => matchesCoupon(coupon, product))) {
        const policy=resolveStoreProductCommission(commissionPolicy,productPolicyAttributes(product,variant),coupon.collaborator?.collaboratorProfile?.tier?.name||'');
        const bestDeal = Math.max(0, ...eligibleDeals.filter(deal => deal.collaboratorId === coupon.collaboratorId)
          .map(deal => Number(deal.approvedCommissionRate)));
        const rate = product.isAffiliateEnabled ? precedenceCommissionRate(
          policy.standardRate-policy.baseRate, bestDeal, 0, policy.baseRate, policy.maxRate,
        ) : 0;
        // Minimum eligible basket bounds a fixed discount's proportional allocation.
        const base = Math.max(price, Number(coupon.minimumOrderAmount || 0));
        let basketDiscount = coupon.discountType === 'PERCENTAGE'
          ? base * Number(coupon.discountValue) / 100 : Number(coupon.discountValue);
        if (coupon.maximumDiscountAmount != null) basketDiscount = Math.min(basketDiscount, Number(coupon.maximumDiscountAmount));
        const discount = Math.min(price, base > 0 ? price * basketDiscount / base : 0);
        assertRetainedFloor({ gross: price, floor, discount, commission: price * rate / 100,
          context: `${context} · mã ${coupon.displayCode}` });
      }
    }
  }
}
