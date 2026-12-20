import api from "./api";

export type ManagedOrderStatus =
  "PENDING" | "SHIPPING" | "DELIVERED" | "COMPLETED" | "CANCELLED" | "RETURN_REQUESTED" | "DISPUTED" | "RETURNED";

export interface StoreReturnRequest {
  id: string;
  reason: string;
  details: string | null;
  imageUrls: string[];
  unboxingVideoUrl: string;
  status: import('./return.service').ReturnStatus;
  deadlineAt: string;
  shipByAt?: string | null;
  returnAddress?: string | null;
  returnInstructions?: string | null;
  submittedAt: string;
  shopResponse: string | null;
  shopRespondedAt: string | null;
  resolution?: 'REFUND' | 'EXCHANGE' | null;
  preferredResolution?: 'REFUND' | 'EXCHANGE' | null;
  exchangeShipment?: import('./return.service').ReturnShipment | null;
  refund?: { amount: number | string; method: string; status: 'PENDING' | 'PROCESSING' | 'SUCCEEDED' | 'FAILED'; processedAt?: string | null } | null;
  dispute?: { status: 'OPEN' | 'RESOLVED'; ruling?: 'APPROVE_REFUND' | 'APPROVE_EXCHANGE' | 'UPHOLD_SHOP' | null; resolutionNotes?: string | null } | null;
}

export interface ManualOrderItemInput {
  productId?: string;
  sku?: string;
  quantity: number;
  unitPrice?: number;
}

export interface ManualOrderInput {
  storeId?: string;
  externalOrderSn?: string;
  referenceCode?: string;
  requestId?: string;
  customerName?: string;
  customerPhone?: string;
  shippingAddress?: string;
  customer?: {
    name: string;
    phone: string;
    email?: string;
    address: string;
    province: string;
    district: string;
    ward?: string;
    latitude?: number;
    longitude?: number;
  };
  paymentMethod?: "MANUAL" | "COD" | "BANK_TRANSFER" | "E_WALLET";
  shippingFee?: number;
  discountCode?: string;
  note?: string;
  totalAmount?: number;
  status?: ManagedOrderStatus;
  discountAmount?: number;
  items: ManualOrderItemInput[];
}

export interface CreatedManualOrder {
  id: string;
  externalOrderSn: string;
  finalAmount: number | string;
  status: ManagedOrderStatus;
}

export interface ExcelImportError {
  row: number;
  orderCode?: string;
  field?: string;
  message: string;
}

export interface ExcelImportResult {
  message: string;
  summary: {
    totalRows: number;
    totalOrders: number;
    importedOrders: number;
    skippedOrders: number;
    errorRows: number;
  };
  importedOrders: Array<{
    orderCode: string;
    orderId: string;
    itemCount: number;
  }>;
  errors: ExcelImportError[];
}

interface ApiEnvelope<T> {
  data: T;
}

export interface StoreOrderItem {
  id?: string;
  productId: string;
  title: string;
  sku: string;
  imageUrl?: string;
  variantName?: string | null;
  variantSku?: string | null;
  variantImageUrl?: string | null;
  quantity: number;
  unitPrice: number;
  appliedCommissionRate: number;
  calculatedCommissionAmount: number;
}

export interface StoreOrderRecord {
  shopConfirmedAt?: string | null;
  isManualOrder?: boolean;
  deliveryLocation?: { latitude: number; longitude: number } | null;
  note?: string | null;
  referenceCode?: string | null;
  id: string;
  externalOrderSn: string;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  deliveredAt: string | null;
  status: ManagedOrderStatus;
  returnRequest?: StoreReturnRequest | null;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  shippingAddress: string;
  subtotalAmount: number;
  discountAmount: number;
  shippingFee: number;
  finalAmount: number;
  paymentMethod: string;
  paymentStatus: string;
  trackingNumber: string | null;
  ghnEnvironment?: 'LIVE' | 'TEST' | null;
  carrierName: string | null;
  store?: { id: string; name: string; slug: string; logoUrl?: string };
  attributedCollaborator?: {
    id: string;
    fullName: string;
    email: string;
    collaboratorProfile?: {
      avatarUrl?: string | null;
      tier?: string;
    } | null;
  } | null;
  couponCode: string | null;
  attributionFlag?: string | null;
  incomeStatus?: 'SELF_REFERRAL_BLOCKED' | 'REVERSED' | 'PENDING' | 'AVAILABLE' | 'NOT_POSTED';
  totalCommission: number;
  items: StoreOrderItem[];
}

export interface StoreOrdersResponse {
  metrics: { total: number; pending: number; shipping: number; delivered: number };
  items: StoreOrderRecord[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export const orderService = {
  async confirmOrder(id: string) {
    const response = await api.post(`/orders/${id}/confirm`) as unknown as ApiEnvelope<{ success: boolean; shopConfirmedAt: string }>;
    if (!response.data?.success || !response.data.shopConfirmedAt) {
      throw new Error('Máy chủ chưa trả về xác nhận đơn hợp lệ. Vui lòng tải lại để kiểm tra.');
    }
    return response.data;
  },
  async getMyStoreOrders(params?: {
    from?: string;
    to?: string;
    customerId?: string;
    searchField?: 'ALL' | 'ORDER_SN' | 'CUSTOMER_NAME' | 'PHONE' | 'TRACKING' | 'PRODUCT';
    status?: string;
    paymentStatus?: string;
    search?: string;
    page?: number;
    limit?: number;
    storeId?: string;
  }, fresh = false): Promise<StoreOrdersResponse> {
    const response = (await api.get("/orders/my-store", {
      params,
      headers: fresh ? { 'x-skip-cache': 'true' } : undefined,
    })) as unknown as ApiEnvelope<StoreOrdersResponse>;
    return response.data;
  },

  async updateOrderFulfillment(
    orderId: string,
    data: {
      status: ManagedOrderStatus;
      trackingNumber?: string;
      carrierName?: string;
      note?: string;
    },
  ) {
    const response = (await api.patch(
      `/orders/${orderId}/fulfillment`,
      data,
    )) as unknown as ApiEnvelope<{
      message: string;
      order: any;
    }>;
    return response.data;
  },

  async respondReturnRequest(orderId: string, data: { decision: 'APPROVE' | 'REJECT'; response: string; rejectionReason?: 'EVIDENCE_MISMATCH' | 'PRODUCT_MISMATCH' | 'OUTSIDE_POLICY' | 'OTHER'; escalateToManager?: boolean; evidenceUrls?: string[] }) {
    const response = (await api.patch(`/orders/${orderId}/return-request/respond`, data)) as unknown as ApiEnvelope<{
      message: string;
      returnRequest: StoreReturnRequest;
    }>;
    return response.data;
  },

  async quoteDiscount(data: {
    storeId?: string;
    customerPhone: string;
    discountCode: string;
    items: ManualOrderItemInput[];
  }) {
    const response = (await api.post(
      "/orders/manual/discount",
      data,
    )) as unknown as ApiEnvelope<{
      code: string;
      discountAmount: number;
      message: string;
    }>;
    return response.data;
  },

  async downloadExcelTemplate() {

    const blob = (await api.get("/orders/import-excel/template", {
      responseType: "blob",
    })) as unknown as Blob;
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "scanms-order-import-template.xlsx";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
  async createManualOrder(data: ManualOrderInput) {
    const response = (await api.post(
      "/orders/manual",
      data,
    )) as unknown as ApiEnvelope<{
      message: string;
      order: CreatedManualOrder;
    }>;
    return response.data;
  },

  async importExcel(file: File, storeId?: string) {
    const formData = new FormData();
    formData.append("file", file);
    if (storeId) {
      formData.append("storeId", storeId);
    }

    const response = (await api.post("/orders/import-excel", formData, {
      headers: { "Content-Type": "multipart/form-data" },
      timeout: 60000,
    })) as unknown as ApiEnvelope<ExcelImportResult>;
    return response.data;
  },

  /**
   * Shop chủ động hủy đơn hàng (chỉ PENDING) — gọi POST /orders/:id/cancel
   * Backend tự động: hoàn kho, thu hồi coupon, clawback hoa hồng KOL.
   */
  async shopCancelOrder(
    orderId: string,
    reason: string,
  ): Promise<{ message: string; order: any }> {
    const response = (await api.post(
      `/orders/${orderId}/cancel`,
      { reason },
    )) as unknown as ApiEnvelope<{ message: string; order: any }>;
    return response.data;
  },
};
