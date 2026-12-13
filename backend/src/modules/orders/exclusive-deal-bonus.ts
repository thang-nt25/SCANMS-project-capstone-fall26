/** Absolute Deal rate, including contracts below 10% in low-margin stores. */
export function exclusiveDealRate(
  deal: { productId: string; collaboratorId: string; storeId: string;
    approvedCommissionRate: unknown; scopeType?: string;
    scopeProducts?: { productId: string }[] } | undefined,
  productId: string,
  collaboratorId: string | null | undefined,
  storeId: string,
): number {
  if (!deal || !collaboratorId || deal.collaboratorId !== collaboratorId ||
      deal.storeId !== storeId || deal.approvedCommissionRate == null) return 0;
  const inScope = deal.scopeType === 'STORE_WIDE' ||
    (deal.scopeType === 'SELECTED_PRODUCTS'
      ? deal.scopeProducts?.some((item) => item.productId === productId)
      : deal.productId === productId);
  const rate = Number(deal.approvedCommissionRate);
  return inScope && Number.isFinite(rate) && rate > 0 && rate <= 25 ? rate : 0;
}
