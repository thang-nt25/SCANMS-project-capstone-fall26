export function normalizeVietnameseSearch(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/đ/g, "d").trim().replace(/\s+/g, " ");
}

export function matchesVietnameseSearch(query: string, ...fields: Array<string | null | undefined>) {
  return !query || fields.some(field => field && normalizeVietnameseSearch(field).includes(query));
}
