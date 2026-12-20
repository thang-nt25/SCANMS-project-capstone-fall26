export const DEFAULT_MAX_VOUCHER_RATE = 0.2;
export const DEFAULT_MAX_COMMISSION_RATE = 0.25;

/**
 * Computes the minimum selling price required so that after applying up to
 * `maxVoucherRate`, `maxCommissionRate`, and optional `promoReserveRate`,
 * retained net revenue remains >= `floorPrice`. Voucher and commission both
 * use the selling price before the voucher; an optional markdown reduces that
 * selling price first.
 */
export function calculateMinSafePrice(
  floorPrice: number,
  maxVoucherRate = DEFAULT_MAX_VOUCHER_RATE,
  maxCommissionRate = DEFAULT_MAX_COMMISSION_RATE,
  promoReserveRate = 0,
): number {
  if (!Number.isFinite(floorPrice) || floorPrice <= 0) return 0;
  // Remove binary noise before rounding up to whole VND (e.g. 1 - .05 - .15).
  const channelFactor = Number(((1 - maxVoucherRate - maxCommissionRate) * (1 - promoReserveRate)).toFixed(12));
  if (channelFactor <= 0) return 0;
  const price = floorPrice / channelFactor;
  return Math.ceil(price - Number.EPSILON * price);
}

/**
 * Estimates worst-case retained net revenue per unit when max KOL voucher
 * and max KOL commission apply simultaneously.
 */
export function estimateWorstCaseNet(
  sellingPrice: number,
  maxVoucherRate = DEFAULT_MAX_VOUCHER_RATE,
  maxCommissionRate = DEFAULT_MAX_COMMISSION_RATE,
): number {
  if (!Number.isFinite(sellingPrice) || sellingPrice <= 0) return 0;
  return Math.round(sellingPrice * (1 - maxVoucherRate - maxCommissionRate));
}

export function estimateMaxLossPerUnit(
  sellingPrice: number,
  floorPrice: number,
  maxVoucherRate = DEFAULT_MAX_VOUCHER_RATE,
  maxCommissionRate = DEFAULT_MAX_COMMISSION_RATE,
): number {
  if (!Number.isFinite(floorPrice) || floorPrice <= 0) return 0;
  const worstNet = estimateWorstCaseNet(
    sellingPrice,
    maxVoucherRate,
    maxCommissionRate,
  );
  return Math.max(0, Math.round(floorPrice - worstNet));
}
