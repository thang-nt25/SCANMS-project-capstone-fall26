import { type Product, money } from "../../types/contracts";

export function manualOrderSkuOptions(products: Product[]) {
  return products.flatMap(item => {
    const variants = (item.variants || []).filter(variant => variant.isActive !== false && variant.sku);
    return item.variants?.length
      ? variants.map(variant => ({ value: variant.sku!, label: `${item.title} · ${variant.name} · ${money(variant.price ?? item.price)}` }))
      : item.sku ? [{ value: item.sku, label: `${item.title} · ${money(item.price)}` }] : [];
  });
}
