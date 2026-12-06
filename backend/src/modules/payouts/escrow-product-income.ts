interface Claim {
  id: string;
  status: string;
  resolution?: string | null;
  dispute?: { status: string } | null;
  refund?: { status: string } | null;
  items?: { orderItemId: string; quantity: number }[];
}
export function escrowProductIncome(line: { id: string; quantity: number }, claims: Claim[]) {
  let refunded = 0;
  let held = false;
  let exchanged = false;
  let returnId: string | null = null;
  for (const claim of claims) {
    const quantity = claim.items?.filter(item => item.orderItemId === line.id).reduce((sum, item) => sum + item.quantity, 0) ?? 0;
    if (!quantity) continue;
    returnId ??= claim.id;
    if (claim.refund?.status === 'SUCCEEDED') refunded += quantity;
    else if (claim.dispute?.status === 'OPEN' || !['CLOSED', 'EXPIRED', 'COMPLETED', 'REFUNDED'].includes(claim.status)
      || (claim.resolution === 'REFUND' && ['COMPLETED', 'REFUNDED'].includes(claim.status) && claim.refund?.status !== 'SUCCEEDED')) held = true;
    else if (claim.resolution === 'EXCHANGE' && claim.status === 'COMPLETED') exchanged = true;
  }
  refunded = Math.min(line.quantity, Math.max(0, refunded));
  return {
    refundedQuantity: refunded,
    remainingQuantity: line.quantity - refunded,
    incomeState: refunded === line.quantity ? 'REFUNDED' : held ? 'HELD' : refunded > 0 ? 'PARTIALLY_REFUNDED' : exchanged ? 'EXCHANGED' : 'ELIGIBLE',
    returnId,
  };
}
