import api from './api';

export type CouponStatus =
  | 'PENDING_APPROVAL'
  | 'PENDING_ADMIN_APPROVAL'
  | 'PENDING_BLOCK_APPROVAL'
  | 'ACTIVE'
  | 'PAUSED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'BLOCKED'
  | 'DELETED';

export type DiscountType = 'PERCENTAGE' | 'FIXED_AMOUNT';
export type CouponScope = 'STORE_WIDE' | 'PRODUCTS' | 'CATEGORIES' | 'CAMPAIGN';
export type CouponFundingSource = 'SHOP_FUNDED' | 'CO_FUNDED' | 'PLATFORM_FUNDED';

export interface PlatformSubsidySummary {
  storeId: string;
  storeName: string;
  amount: number;
  paidAmount: number;
  outstandingAmount: number;
  orderCount: number;
  reimbursementReady: boolean;
  orders: Array<{ orderId: string; orderCode: string; amount: number; paidAmount: number; outstandingAmount: number; payments: Array<{ amount: number; bankReference: string; paidAt: string }> }>;
}

export interface PublicStoreCoupon {
  store?: { id: string; name: string; slug?: string };
  storeId?: string;
  fundingSource?: CouponFundingSource;
  benefitType?: 'GOODS' | 'SHIPPING';
  id: string;
  code: string;
  discountType: DiscountType;
  discountValue: number;
  minimumOrderAmount: number | null;
  maximumDiscountAmount: number | null;
  remainingUses: number | null;
  expiresAt: string | null;
  scopeType: CouponScope;
  products: Array<{ id: string; title: string }>;
  categories: string[];
  storeName: string;
}

export interface EligibleProductCoupon {
  id: string;
  code: string;
  displayCode: string;
  discountType?: DiscountType;
  discountValue?: number;
  discountAmount: number;
  minimumOrderAmount: number;
  expiresAt: string | null;
}

export interface CouponItem {
  usageHistory?: Array<{ id: string; status: string; discountAmount: number | string; createdAt: string }>;
  usageHistoryTotal?: number;
  benefitType?: 'GOODS' | 'SHIPPING';
  id: string;
  codeNormalized: string;
  displayCode: string;
  collaboratorId: string;
  storeId: string;
  campaignId?: string | null;
  campaign?: { id: string; name: string; isActive: boolean; startDate: string; endDate: string } | null;
  status: CouponStatus;
  statusBeforeBlock?: CouponStatus | null;
  pendingPolicy?: Partial<ApproveCouponPayload> | null;
  discountType: DiscountType;
  discountValue: number | string;
  minimumOrderAmount?: number | string | null;
  maximumDiscountAmount?: number | string | null;
  usageLimitTotal?: number | null;
  usageLimitPerCustomer: number;
  usageCount: number;
  budgetTotal?: number | string | null;
  budgetUsed: number | string;
  startsAt?: string | null;
  expiresAt?: string | null;
  scopeType: CouponScope;
  fundingSource: CouponFundingSource;
  shopFundingRate?: number | string;
  platformFundingRate?: number | string;
  stackableWithProductDiscount?: boolean;
  stackableWithShopVoucher?: boolean;
  stackableWithPlatformVoucher?: boolean;
  approvedBy?: string | null;
  approvedAt?: string | null;
  rejectedReason?: string | null;
  blockedReason?: string | null;
  deletedAt?: string | null;
  deletedBy?: string | null;
  deleteReason?: string | null;
  createdAt: string;
  updatedAt: string;
  store?: {
    id: string;
    name: string;
    slug: string;
    logoUrl?: string | null;
  };
  collaborator?: {
    id: string;
    fullName: string;
    email: string;
    phoneNumber?: string | null;
    collaboratorProfile?: {
      avatarUrl?: string | null;
      tier?: { name: string } | null;
    } | null;
  };
  couponProducts?: Array<{
    id: string;
    product: {
      id: string;
      title: string;
      price: number | string;
      imageUrl?: string | null;
    };
  }>;
  couponCategories?: Array<{
    id: string;
    categoryName: string;
  }>;
  _count?: {
    redemptions: number;
    orders: number;
  };
}

export interface ValidateCouponPayload {
  code: string;
  storeId?: string;
  customerPhone?: string;
  items: Array<{ productId: string; quantity: number }>;
}

export interface ValidateCouponResponse {
  valid: boolean;
  couponId: string;
  code: string;
  storeId: string;
  storeName: string;
  discountType: DiscountType;
  discountValue: number;
  discountAmount: number;
  eligibleSubtotal: number;
  eligibleProductIds: string[];
  message: string;
}

export interface CreateCouponPayload {
  storeId: string;
  code: string;
  campaignId?: string;
  discountType?: DiscountType;
  discountValue?: number;
  minimumOrderAmount?: number;
  maximumDiscountAmount?: number;
  startsAt?: string;
  expiresAt?: string;
  scopeType?: CouponScope;
  productIds?: string[];
  note?: string;
}

export interface CreateStoreCouponPayload {
  benefitType?: 'GOODS' | 'SHIPPING';
  code: string;
  discountType: DiscountType;
  discountValue: number;
  minimumOrderAmount?: number;
  maximumDiscountAmount?: number;
  usageLimitTotal?: number;
  usageLimitPerCustomer?: number;
  budgetTotal?: number;
  startsAt?: string;
  expiresAt?: string;
  scopeType?: CouponScope;
  campaignId?: string;
  productIds?: string[];
  categoryNames?: string[];
  stackableWithProductDiscount?: boolean;
  stackableWithShopVoucher?: boolean;
  stackableWithPlatformVoucher?: boolean;
}

export interface ApproveCouponPayload {
  discountType: DiscountType;
  discountValue: number;
  minimumOrderAmount?: number;
  maximumDiscountAmount?: number;
  usageLimitTotal?: number;
  usageLimitPerCustomer?: number;
  budgetTotal?: number;
  startsAt?: string;
  expiresAt?: string;
  scopeType?: CouponScope;
  productIds?: string[];
  categoryNames?: string[];
  fundingSource?: CouponFundingSource;
  shopFundingRate?: number;
  platformFundingRate?: number;
  stackableWithProductDiscount?: boolean;
  stackableWithShopVoucher?: boolean;
  stackableWithPlatformVoucher?: boolean;
}

export interface CouponFilterParams {
  pendingPolicy?: 'true';
  view?: 'latest';
  search?: string;
  status?: CouponStatus;
  storeId?: string;
  collaboratorId?: string;
  page?: number;
  limit?: number;
}

export const couponService = {
  getEligibleProductCoupons: async (
    storeId: string,
    params: { productId: string; variantId?: string; quantity: number },
    signal?: AbortSignal,
    fresh = false,
  ): Promise<EligibleProductCoupon[]> => {
    const res: any = await api.get(`/coupons/stores/${storeId}/product-eligible`, {
      params, signal, headers: fresh ? { 'x-skip-cache': 'true' } : undefined,
    });
    const payload = res?.data?.data ?? res?.data ?? res;
    return Array.isArray(payload) ? payload : [];
  },

  getShareableStoreCoupons: async (storeId: string): Promise<PublicStoreCoupon[]> => {
    const res: any = await api.get(`/stores/${storeId}/coupons/shareable`);
    const payload = res?.data?.data ?? res?.data ?? res;
    if (Array.isArray(payload)) return payload;
    return Array.isArray(payload?.items) ? payload.items : [];
  },



  validateCoupon: async (
    payload: ValidateCouponPayload,
  ): Promise<ValidateCouponResponse> => {
    const res = await api.post('/coupons/validate', payload);
    return res.data;
  },




  getKolCoupons: async (params?: CouponFilterParams) => {
    const res = await api.get('/collaborator/coupons', { params, headers: { 'x-skip-cache': 'true' } });
    return res.data;
  },

  getKolCouponDetail: async (id: string): Promise<CouponItem> => {
    const res = await api.get(`/collaborator/coupons/${id}`);
    return res.data;
  },

  proposeCoupon: async (payload: CreateCouponPayload) => {
    const res = await api.post('/collaborator/coupons', payload);
    return res.data;
  },

  getScopeProducts: async (storeId: string, page: number, search: string, signal: AbortSignal) => {
    type Result = {
      items: { id: string; title: string; imageUrl?: string | null; store: { id: string } }[];
      pagination: { totalPages: number };
    };
    const response = await api.get('/public/products', {
      params: { storeId, page, limit: 12, search },
      signal,
    });
    const result: Result = response.data?.items ? response.data : response;
    return {
      items: result.items.filter(product => product.store.id === storeId),
      totalPages: result.pagination.totalPages,
    };
  },

  setStoreCouponPaused: async (storeId: string, id: string, paused: boolean) => {
    type Result = { coupon: Pick<CouponItem, 'id' | 'status' | 'updatedAt'>; message?: string };
    const response = await api.patch(`/stores/${storeId}/coupons/${id}/pause`, { paused });
    return (response.data ?? response) as Result;
  },

  deleteCoupon: async (id: string, reason?: string) => {
    const res = await api.delete(`/collaborator/coupons/${id}`, {
      data: { reason },
    });
    return res.data;
  },

  requestCancellation: async (id: string, reason: string) => {
    const response = await api.patch(`/collaborator/coupons/${id}/request-cancellation`, { reason });
    return (response.data ?? response) as { coupon: Pick<CouponItem, 'id' | 'status' | 'statusBeforeBlock' | 'blockedReason' | 'updatedAt'> };
  },




  createStoreCoupon: async (
    storeId: string,
    payload: CreateStoreCouponPayload,
  ) => {
    const res = await api.post(`/stores/${storeId}/coupons`, payload);
    return res.data;
  },

  getStoreCoupons: async (storeId: string, params?: CouponFilterParams) => {
    const res = await api.get(`/stores/${storeId}/coupons`, { params, headers: { 'x-skip-cache': 'true' } });
    return res.data;
  },

  approveCoupon: async (
    storeId: string,
    couponId: string,
    payload: ApproveCouponPayload,
  ) => {
    const res = await api.patch(
      `/stores/${storeId}/coupons/${couponId}/approve`,
      payload,
    );
    return res.data;
  },

  rejectCoupon: async (storeId: string, couponId: string, reason: string) => {
    const res = await api.patch(
      `/stores/${storeId}/coupons/${couponId}/reject`,
      { reason },
    );
    return res.data;
  },

  updatePolicy: async (
    storeId: string,
    couponId: string,
    payload: Partial<ApproveCouponPayload>,
  ) => {
    const res = await api.patch(
      `/stores/${storeId}/coupons/${couponId}/policy`,
      payload,
    );
    return res.data;
  },

  blockCoupon: async (storeId: string, couponId: string, reason: string) => {
    const res = await api.patch(`/stores/${storeId}/coupons/${couponId}/block`, {
      reason,
    });
    return res.data;
  },




  getAdminCoupons: async (params?: CouponFilterParams) => {
    const res = await api.get('/admin/coupons', { params, headers: { 'x-skip-cache': 'true' } });
    return res.data;
  },

  createPlatformCoupon: async (payload: { storeId: string; code: string; benefitType: 'GOODS' | 'SHIPPING'; discountType: DiscountType; discountValue: number; budgetTotal: number; usageLimitTotal: number; maximumDiscountAmount?: number; minimumOrderAmount?: number; expiresAt?: string; startsAt?: string; usageLimitPerCustomer?: number }) => {
    const res = await api.post('/admin/coupons', payload);
    return res.data;
  },
  getPlatformSubsidies: async (): Promise<PlatformSubsidySummary[]> => {
    const res = await api.get('/admin/coupons/subsidies');
    return res?.data?.data || res?.data || res;
  },

  recordPlatformReimbursement: async (orderId: string, amount: number, bankReference: string) => {
    const res = await api.post(`/admin/coupons/subsidies/${orderId}/reimbursements`, { amount, bankReference });
    return res?.data?.data || res?.data || res;
  },

  getStorePlatformSubsidies: async (storeId: string, signal?: AbortSignal): Promise<PlatformSubsidySummary[]> => {
    const res = await api.get(`/stores/${storeId}/coupons/subsidies`, {
      signal,
      headers: { 'x-skip-cache': '1' },
    });
    return res?.data?.data || res?.data || res;
  },

  adminBlockCoupon: async (id: string, reason: string) => {
    const res = await api.patch(`/admin/coupons/${id}/block`, { reason });
    return res.data;
  },

  adminUnblockCoupon: async (id: string) => {
    const res = await api.patch(`/admin/coupons/${id}/unblock`);
    return res.data;
  },

  reviewBlockRequest: async (id: string, approve: boolean, reason?: string) => {
    const res = await api.patch(`/admin/coupons/${id}/review-block`, { approve, reason });
    return res.data;
  },

  reviewCouponPolicy: async (storeId: string, id: string, approve: boolean) => {
    await api.patch(`/admin/coupons/${storeId}/${id}/review-policy`, { approve });
  },

  adminApproveException: async (id: string, approve: boolean, reason?: string) => {
    const res = await api.patch(`/admin/coupons/${id}/approve-exception`, { approve, reason });
    return res.data;
  },
};
