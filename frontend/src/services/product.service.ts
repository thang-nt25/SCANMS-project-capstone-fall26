import api from './api';

export interface Product {
  id: string;
  storeId?: string;
  createdById?: string | null;
  submittedById?: string | null;
  sku: string;
  title: string;
  categoryName?: string;
  productGroup?: string | null;
  description?: string;
  ingredients?: string | null;
  origin?: string | null;
  labelInfo?: string | null;
  barcode?: string | null;
  packageWeight?: number | null;
  packageLength?: number | null;
  packageWidth?: number | null;
  packageHeight?: number | null;
  originProofLinks?: string[];
  originProofImages?: string[];
  labelProofLinks?: string[];
  labelProofImages?: string[];
  imageUrl?: string;
  subImages?: string[];
  mediaAssets?: { id: string; urlOrContent: string }[];
  price: number;
  floorPrice?: number | null;
  originalPrice?: number | null;
  customCommissionRate?: number;
  stockQuantity: number;
  isActive: boolean;
  moderationStatus?: 'DRAFT' | 'APPROVED' | 'REJECTED';
  moderationReason?: string | null;
  moderatedAt?: string | null;
  isAffiliateEnabled?: boolean;
  sampleEnabled?: boolean;
  sampleQuota?: number;
  sampleGrantedCount?: number;
  variants?: Array<{
    id: string;
    sku: string;
    name: string;
    attributes?: Record<string, string>;
    imageUrl?: string | null;
    price?: number | null;
    floorPrice?: number | null;
    stockQuantity?: number;
    isActive: boolean;
    sampleEnabled: boolean | null;
    sampleQuota: number | null;
    sampleGrantedCount: number;
  }>;
  store?: {
    id: string;
    name: string;
    defaultCommissionRate: number;
  };
}

type ProductVariantDraft = {
  id?: string;
  sku: string;
  name: string;
  attributes?: Record<string, string>;
  price: number;
  floorPrice?: number;
  stockQuantity: number;
  imageUrl: string;
};

export function shopCatalogQuery(userId?: string, storeId?: string) {
  return {
    queryKey: ['shop-catalog', userId, storeId] as const,
    queryFn: () => productService.getProducts({ storeId }, true),
    staleTime: 5_000,
    gcTime: 60_000,
    retry: false,
  };
}

export const productService = {
  async getProducts(params?: {
    scope?: 'chat-share';
    storeId?: string;
    search?: string;
    category?: string;
    page?: number;
    limit?: number;
  }, fresh = false) {
    const res: any = await api.get('/products', { params, headers: fresh ? { 'x-skip-cache': 'true' } : undefined });
    return res.data;
  },

  async getProduct(id: string): Promise<Product> {
    const res: any = await api.get(`/products/${id}`);
    return res.data;
  },

  async getModerationProducts(status: 'DRAFT' | 'APPROVED' | 'REJECTED' | 'ALL' = 'DRAFT') {
    const res: any = await api.get('/products/moderation', { params: { status }, headers: { 'x-skip-cache': 'true' } });
    return res.data;
  },

  async moderateProduct(
    id: string,
    status: 'APPROVED' | 'REJECTED',
    reason?: string,
    verification?:Array<{field:string;result:string;note:string}>,
  ) {
    const res: any = await api.patch('/products/' + id + '/moderation', { status, reason, verification });
    return res.data;
  },

  async createProduct(data: Omit<Partial<Product>, 'variants'> & { storeId?: string; variants?: ProductVariantDraft[] }) {
    const res: any = await api.post('/products', data);
    return res.data;
  },

  async updateProduct(id: string, data: Partial<Product>) {
    const res: any = await api.put(`/products/${id}`, data);
    return res.data;
  },

  async updateProductEditor(id: string, data: Omit<Partial<Product>, 'variants'> & { variants: ProductVariantDraft[] }) {
    const res: any = await api.put(`/products/${id}/editor`, data, { timeout: 30000 });
    return res.data;
  },

  async updateVariantSamplePolicy(
    productId: string,
    variantId: string,
    data: { inheritProductPolicy: boolean; sampleEnabled: boolean; sampleQuota: number },
  ) {
    const res: any = await api.patch(`/products/${productId}/variants/${variantId}/sample-policy`, data);
    return res.data;
  },

  async syncProductVariants(
    productId: string,
    variants: ProductVariantDraft[],
  ) {
    const res: any = await api.put(`/products/${productId}/variants`, { variants });
    return res.data;
  },

  async softDeleteProduct(id: string) {
    const res: any = await api.delete(`/products/${id}`);
    return res.data;
  },

  async bulkUpdateCommission(productIds: string[], commissionRate: number) {
    const res: any = await api.patch('/products/bulk-commission', { productIds, commissionRate });
    return res.data;
  },
};
