import { parseDecimalInput } from "../../utils/decimal-input";

export function parseMinimumConversion(value: string): number | null {
  if (!value.trim()) return 0;
  const rate = parseDecimalInput(value);
  return rate !== null && rate <= 15 ? rate : null;
}
