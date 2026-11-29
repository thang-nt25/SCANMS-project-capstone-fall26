import { parseDecimalInput } from "../../utils/decimal-input";

export function normalizeVietnameseSearch(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/đ/g, "d").trim().replace(/\s+/g, " ");
}

export function parseMinimumConversion(value: string): number | null {
  if (!value.trim()) return 0;
  const rate = parseDecimalInput(value);
  return rate !== null && rate <= 15 ? rate : null;
}
