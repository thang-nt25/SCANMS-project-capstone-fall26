/** VND whole units, optionally grouped using Vietnamese thousands separators. */
export function ghnClaimAmount(value: string, maximum = 1_000_000_000): number | undefined {
  const text = value.trim();
  if (!/^(?:\d+|[1-9]\d{0,2}(?:\.\d{3})+)$/.test(text)) return undefined;
  const amount = Number(text.replace(/\./g, ''));
  return Number.isSafeInteger(amount) && amount > 0 && amount <= maximum ? amount : undefined;
}
