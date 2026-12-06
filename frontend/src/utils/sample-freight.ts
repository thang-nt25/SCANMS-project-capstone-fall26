type FreightCharge = { amount?: string | number | null; environment?: string; payer?: string };

/** Recorded fees are not payment confirmations. Keep TEST separate from LIVE. */
export function sampleFreightSummary(charges: FreightCharge[], environment: 'LIVE' | 'TEST') {
  let cents = 0;
  let known = 0;
  let missing = 0;
  for (const charge of charges) {
    if (charge.payer && charge.payer !== 'SHOP') continue;
    if ((charge.environment === 'TEST' ? 'TEST' : 'LIVE') !== environment) continue;
    const amount = charge.amount == null || String(charge.amount).trim() === '' ? NaN : Number(charge.amount);
    if (!Number.isFinite(amount) || amount < 0) { missing++; continue; }
    cents += Math.round(amount * 100);
    known++;
  }
  return { total:known ? cents / 100 : null, known, missing };
}

export function sampleFreightLabel(summary: ReturnType<typeof sampleFreightSummary>) {
  return summary.total == null ? 'Chưa ghi nhận' : `${summary.total.toLocaleString('vi-VN')} ₫${summary.missing ? ' · Chưa đủ cước' : ''}`;
}
