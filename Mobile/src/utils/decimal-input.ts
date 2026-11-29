/** Parse a decimal typed with either the Vietnamese or English decimal separator. */
export function parseDecimalInput(value: string): number | null {
  const input = value.trim();
  if (!/^\d+(?:[.,]\d+)?$/.test(input)) return null;
  const number = Number(input.replace(",", "."));
  return Number.isFinite(number) ? number : null;
}
