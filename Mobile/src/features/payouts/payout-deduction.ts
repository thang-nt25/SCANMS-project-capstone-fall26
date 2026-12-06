export function estimateOperatingFee(value: string): number {
  if (!/^\d{1,13}(\.\d{1,2})?$/.test(value)) return 0;
  const [whole, decimal = ""] = value.split(".");
  const wholeDong = Number(whole);
  const cents = Number(decimal.padEnd(2, "0"));
  // Match the API's half-up rounding at the original amount's precision.
  if (cents === 0) return Math.floor((wholeDong + 5) / 10);
  return Math.floor((wholeDong * 100 + cents + 5) / 10) / 100;
}

export function payoutDeduction(
  payout: { operatingFeeAmount?: number | string | null; taxAmount: number | string },
  sandbox = false,
) {
  if (Number(payout.operatingFeeAmount) > 0) {
    return { label: sandbox ? "Phí vận hành mô phỏng" : "Phí vận hành", amount: payout.operatingFeeAmount! };
  }
  return { label: sandbox ? "Thuế mô phỏng" : "Thuế đã khấu trừ", amount: payout.taxAmount };
}
