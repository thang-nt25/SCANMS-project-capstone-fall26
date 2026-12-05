export function newestProductsFirst<T extends { id: string; createdAt?: string | null }>(products: T[]): T[] {
  const timestamp = (value?: string | null) => {
    const time = value ? Date.parse(value) : NaN;
    return Number.isFinite(time) ? time : -Infinity;
  };
  return [...products].sort((a, b) => {
    const first = timestamp(a.createdAt);
    const second = timestamp(b.createdAt);
    if (first !== second) return first > second ? -1 : 1;
    return b.id.localeCompare(a.id);
  });
}
