import type { ModerationProduct } from './ProductModerationPage';
import { productService } from '../../services/product.service';
import { newestProductsFirst } from '../../utils/product-moderation-order';

export function monthOf(p: ModerationProduct) {
  const t = Date.parse(p.createdAt || '');
  return Number.isFinite(t) ? new Date(t + 7 * 3600000).toISOString().slice(0, 7) : '';
}

function extractItems(response: any): ModerationProduct[] {
  const body = response?.data ?? response;
  const items = Array.isArray(body) ? body : body?.items;
  return Array.isArray(items) ? items : [];
}

export async function fetchModerationProducts() {
  return newestProductsFirst(extractItems(await productService.getModerationProducts('ALL')));
}
