export function groupByStore<T>(items: readonly T[], store: (item: T) => { id?: string; name: string } | null | undefined) {
  const groups = new Map<string, { id: string; name: string; items: T[] }>();
  for (const item of items) {
    const shop = store(item), id = shop?.id || shop?.name || "unknown";
    if (!groups.has(id)) groups.set(id, { id, name: shop?.name || "Cửa hàng đối tác", items: [] });
    groups.get(id)!.items.push(item);
  }
  return [...groups.values()];
}
