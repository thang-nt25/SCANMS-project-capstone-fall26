import api from './api';
import { readDealPages, type DealPage } from '../utils/paged-deals';

export interface EligibleProduct {
  id: string;
  title: string;
  sku: string;
  categoryName: string | null;
  imageUrl: string | null;
  originalPrice: string | number | null;
  price: string | number;
  customCommissionRate: string | number | null;
  stockQuantity: number;
  store: {
    id: string;
    name: string;
    slug: string;
    defaultCommissionRate: string | number;
  };
  estimatedCommissionRate: number;
  estimatedCommissionAmount: number;
}

export function linkShareWarning(link: ReferralLinkItem): string | null {
  if (link.destinationWarning || link.destinationLabel) return link.destinationWarning || link.destinationLabel || null;
  if (link.status === 'PAUSED') return 'Liên kết đang tạm ngừng.';
  if (link.status === 'EXPIRED' || (link.expiresAt && Date.parse(link.expiresAt) <= Date.now())) return 'Liên kết đã hết hạn.';
  if (link.status === 'BLOCKED') return 'Liên kết bị khóa.';
  if (link.status !== 'ACTIVE') return 'Chưa xác định trạng thái liên kết.';
  return link.shortUrl ? null : 'Thiếu địa chỉ liên kết.';
}

export interface ReferralLinkItem {
  updatedAt?: string;
  destinationWarning?: string | null;
  destinationLabel?: string | null;
  id: string;
  collaboratorId: string;
  storeId: string;
  productId: string;
  campaignId: string | null;
  exclusiveDealId?: string | null;
  shortCode: string;
  shortUrl: string;
  label: string | null;
  channel: string | null;
  destinationPath: string;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  utmContent: string | null;
  status: 'ACTIVE' | 'PAUSED' | 'EXPIRED' | 'BLOCKED';
  isActive: boolean;
  expiresAt: string | null;
  disabledReason: string | null;
  disabledBy: string | null;
  disabledAt: string | null;
  lastAccessedAt: string | null;
  customCouponCode: string | null;
  qrCodeUrl: string | null;
  qrDownloadCount?: number;
  totalClicks: number;
  validClicks?: number;
  uniqueClicks: number;
  totalOrders: number;
  createdAt: string;
  commissionRate?: number | null;
  commissionType?: 'OPEN_OFFER' | 'CAMPAIGN' | 'EXCLUSIVE_DEAL';
  product: {
    isDeleted?: boolean;
    deletedAt?: string | null;
    isActive?: boolean;
    id: string;
    title: string;
    imageUrl: string | null;
    price: string | number;
    customCommissionRate?: string | number | null;
    store?: {
      id: string;
      name: string;
      defaultCommissionRate: string | number;
    };
  };
  store: {
    isDeleted?: boolean;
    deletedAt?: string | null;
    isActive?: boolean;
    id: string;
    name: string;
    slug: string;
  };
  collaborator?: {
    avatarUrl?: string | null;
    id: string;
    fullName: string;
    email: string;
    phoneNumber: string | null;
  };
}

export interface CreateReferralLinkPayload {
  productId: string;
  exclusiveDealId?: string;
  campaignId?: string;
  label?: string;
  channel?: string;
  customCouponCode?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  expiresAt?: string;
}

export interface ExclusiveDealProposal {
  initiatedById?: string | null;
  initiatorRole?: 'SHOP_MANAGER' | 'COLLABORATOR';
  categoryEffectiveAt?: string | null;
  standardRate?: number;
  approvalThreshold?:number;maxRate?:number;maxVoucherRate?:number;policyVersion?:string;
  scopeType?: 'SINGLE_PRODUCT' | 'SELECTED_PRODUCTS' | 'STORE_WIDE';
  targetRevenue?: number | string | null;
  targetOrders?: number | null;
  commitmentDays?: number | null;
  commitmentEndsAt?: string | null;
  closedAt?: string | null;
  id: string;
  productId: string;
  storeId: string;
  conversationId: string;
  collaboratorId?: string;
  proposedCommissionRate: number;
  approvedCommissionRate?: number | null;
  currentCommissionRate?: number | null;
  publicCommissionRate?: number | null;
  isCurrentDeal?: boolean;
  salesCommitment: string;
  status: 'PENDING' | 'PENDING_ADMIN_APPROVAL' | 'APPROVED' | 'REJECTED';
  shopResponse?: string | null;
  shortUrl?: string | null;
  vipVoucherCode?: string | null;
  referralLink?: {
    id?: string;
    shortCode: string;
    status?: string;
    customCouponCode?: string | null;
    totalClicks?: number;
    totalOrders?: number;
  } | null;
  productTitle?: string;
  collaboratorName?: string;
  product?: { id: string; title: string; imageUrl?: string | null; price?: string | number; customCommissionRate?: number | null };
  store?: { id: string; name: string; logoUrl?: string | null; defaultCommissionRate?: number };
  collaborator?: { id: string; fullName: string; email: string; collaboratorProfile?: { avatarUrl?: string | null; kycStatus?: string } };
  createdAt: string;
  updatedAt?: string;
  couponTerms?: Record<string, number | string | null> | null;
}

export type LinkReportRow = Pick<ReferralLinkItem,
  'id' | 'shortCode' | 'shortUrl' | 'createdAt' | 'channel' | 'totalClicks' | 'totalOrders' | 'status'
> & {
  product?: { title: string } | null;
  store?: { name: string } | null;
  collaborator?: { fullName: string } | null;
};

export interface QueryReferralLinksParams {
  days?: number;
  from?: string;
  to?: string;
  remuneration?: string;
  page?: number;
  limit?: number;
  status?: string;
  channel?: string;
  storeId?: string;
  campaignId?: string;
  search?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}

export const referralLinksService = {
  async getDealProgress(id: string): Promise<DealKpiProgress> {
    const res = await api.get(`/affiliate-deals/${id}/progress`, { headers: { 'x-skip-cache': '1' } });
    return res.data;
  },

  async settleDeal(id: string): Promise<any> {
    const res = await api.post(`/affiliate-deals/${id}/settle`);
    return res.data;
  },

  async getMyExclusiveDeals(): Promise<ExclusiveDealProposal[]> {
    return readDealPages(async (page, after) => {
      const res: any = await api.get('/affiliate-deals/mine', { params: { page, after } });
      return (res?.data ?? res) as DealPage<ExclusiveDealProposal>;
    });
  },

  async createExclusiveDeal(payload: {
    videoReviewCommitment: boolean;
    productId: string;
    proposedCommissionRate: number;
    salesCommitment: string;
    targetOrders?: number;
    targetRevenue: number;
    scopeType?: 'SINGLE_PRODUCT' | 'SELECTED_PRODUCTS' | 'STORE_WIDE';
    productIds?: string[];
    commitmentDays: number;
  }): Promise<ExclusiveDealProposal> {
    const res: any = await api.post('/affiliate-deals/proposals', payload);
    return res?.data?.data || res?.data || res;
  },

  async getCollaboratorDealProducts(collaboratorId: string, storeId?: string): Promise<any[]> {
    const res: any = await api.get('/affiliate-deals/collaborator-products', {
      params: { collaboratorId, ...(storeId ? { storeId } : {}) },
      headers: { 'x-skip-cache': '1' },
    });
    const payload = res?.data ?? res;
    return Array.isArray(payload) ? payload : payload?.data || [];
  },

  async createShopDealOffer(payload: {
    collaboratorId: string;
    productId?: string;
    productIds?: string[];
    proposedCommissionRate: number;
    salesCommitment: string;
    targetOrders: number;
    commitmentDays: number;
  }): Promise<ExclusiveDealProposal> {
    const res: any = await api.post('/affiliate-deals/shop-offers', payload);
    return res?.data?.data || res?.data || res;
  },

  async getShopExclusiveDeals(): Promise<ExclusiveDealProposal[]> {
    return readDealPages(async (page, after) => {
      const res: any = await api.get('/affiliate-deals/shop', { params: { page, after }, headers: { 'x-skip-cache': '1' } });
      return (res?.data ?? res) as DealPage<ExclusiveDealProposal>;
    });
  },

  async getExclusiveDealDetails(id: string): Promise<ExclusiveDealProposal> {
    const res: any = await api.get(`/affiliate-deals/${encodeURIComponent(id)}`, { headers: { 'x-skip-cache': '1' } });
    return res?.data?.data || res?.data || res;
  },

  async approveExclusiveDeal(id: string, voucher: { discountPercent: number; minimumOrderAmount: number; maximumDiscountAmount: number; usageLimitTotal: number; budgetTotal: number; validDays: number }) {
    const res: any = await api.patch(`/affiliate-deals/${id}/approve`, voucher);
    return res?.data?.data || res?.data || res;
  },

  async rejectExclusiveDeal(id: string, reason?: string) {
    const res: any = await api.patch(`/affiliate-deals/${id}/reject`, { reason });
    return res?.data?.data || res?.data || res;
  },

  async terminateExclusiveDeal(id: string, payload: { reason: string; escalateDispute?: boolean }) {
    const res: any = await api.post(`/affiliate-deals/${id}/terminate`, payload);
    return res?.data?.data || res?.data || res;
  },

  async deleteExclusiveDeal(id: string): Promise<{ success: boolean; message: string; deletedId: string }> {
    const res: any = await api.delete(`/affiliate-deals/${id}`);
    return res?.data || res;
  },

  async getMyDealStatus(): Promise<{
    isBlocked: boolean;
    violationsCount: number;
    cooldownUntil: string | null;
    remainingDays: number;
    reason: string | null;
    sampleRequestsBlocked: boolean;
    sampleRequestsBlockReason: string | null;
  }> {
    const res: any = await api.get('/affiliate-deals/my-status');
    return res?.data?.data || res?.data || res;
  },

  async getEligibleProducts(params?: { search?: string; storeId?: string; page?: number; limit?: number }): Promise<EligibleProduct[]> {
    const res: any = await api.get('/collaborator/referral-links/products', { params });
    return res?.data || res || [];
  },

  async syncCooperationLinks(storeId?: string): Promise<number> {
    try {
      const result = await api.post('/collaborator/referral-links/sync-cooperation', {}, { params: { storeId } });
      const payload = result.data?.data ?? result.data ?? result;
      return Number(payload.created ?? 0);
    } catch (error) {
      // Existing links remain usable while a server runs the previous API release.
      const status = (error as { status?: number; response?: { status?: number } }).status
        ?? (error as { response?: { status?: number } }).response?.status;
      if (status !== 404 && status !== 405) throw error;
      return 0;
    }
  },

  async getMyLinks(params?: QueryReferralLinksParams): Promise<{ data: ReferralLinkItem[]; meta: any; summary?: { totalClicks: number; uniqueClicks: number; totalOrders: number; validClicks?: number } }> {
    const res: any = await api.get('/collaborator/referral-links', { params, headers: { 'x-skip-cache': '1' } });
    const payload = res?.data || res;
    return {
      data: payload?.data || [],
      summary: payload?.summary,
      meta: payload?.meta || { total: 0, page: 1, limit: 20, totalPages: 1 },
    };
  },

  async getLinkDetail(id: string): Promise<ReferralLinkItem> {
    const res: any = await api.get(`/collaborator/referral-links/${id}`);
    return res?.data?.data || res?.data || res;
  },

  async createLink(payload: CreateReferralLinkPayload): Promise<ReferralLinkItem> {
    const res: any = await api.post('/collaborator/referral-links', payload);
    return res?.data?.data || res?.data || res;
  },

  async updateLink(id: string, payload: Partial<CreateReferralLinkPayload>): Promise<ReferralLinkItem> {
    const res: any = await api.patch(`/collaborator/referral-links/${id}`, payload);
    return res?.data?.data || res?.data || res;
  },

  async toggleStatus(id: string): Promise<ReferralLinkItem> {
    const res: any = await api.patch(`/collaborator/referral-links/${id}/status`);
    return res?.data?.data || res?.data || res;
  },

  async deleteLink(id: string): Promise<{ success: boolean; message: string }> {
    const res: any = await api.delete(`/collaborator/referral-links/${id}`);
    return res?.data || res;
  },

  async getStoreLinks(storeId: string, params?: QueryReferralLinksParams): Promise<{ data: ReferralLinkItem[]; meta: any }> {
    const res: any = await api.get(`/stores/${storeId}/referral-links`, { params });
    const payload = res?.data || res;
    return {
      data: payload?.data || [],
      meta: payload?.meta || { total: 0, page: 1, limit: 20, totalPages: 1 },
    };
  },

  async blockLink(storeId: string, linkId: string, reason: string): Promise<any> {
    const res: any = await api.patch(`/stores/${storeId}/referral-links/${linkId}/block`, { reason });
    return res?.data || res;
  },

  async unblockLink(storeId: string, linkId: string): Promise<any> {
    const res: any = await api.patch(`/stores/${storeId}/referral-links/${linkId}/unblock`);
    return res?.data || res;
  },

  async getAdminReferralLinks(params?: QueryReferralLinksParams): Promise<{ data: ReferralLinkItem[]; meta: any }> {
    const res: any = await api.get('/admin/referral-links', { params });
    const payload = res?.data || res;
    return {
      data: payload?.data || [],
      meta: payload?.meta || { total: 0, page: 1, limit: 20, totalPages: 1 },
    };
  },

  async getAdminLinkReport(params: QueryReferralLinksParams): Promise<LinkReportRow[]> {
    const response: any = await api.get('/admin/referral-links/report', {
      params, headers: { 'x-skip-cache': '1' },
    });
    const rows = response.data?.data ?? response.data;
    if (!Array.isArray(rows)) throw new Error('Dữ liệu liên kết không hợp lệ');
    return rows;
  },

  async blockLinkByAdmin(linkId: string, reason: string): Promise<any> {
    const res: any = await api.patch(`/admin/referral-links/${linkId}/block`, { reason });
    return res?.data || res;
  },

  async unblockLinkByAdmin(linkId: string): Promise<any> {
    const res: any = await api.patch(`/admin/referral-links/${linkId}/unblock`);
    return res?.data || res;
  },

  getQrDownloadUrl(id: string, format: 'png' | 'svg' = 'png', size: number = 1024): string {
    const baseURL = (api.defaults.baseURL || '/api').replace(/\/$/, '');
    return `${baseURL}/referral-links/${id}/qr?format=${format}&size=${size}&download=true`;
  },

  async downloadQrCode(
    id: string,
    shortCode: string,
    format: 'png' | 'svg' = 'png',
    size: number = 1024,
  ): Promise<void> {
    const res = await api.get(`/referral-links/${id}/qr`, {
      params: { format, size, download: true },
      responseType: 'blob',
    });
    const mimeType = format === 'png' ? 'image/png' : 'image/svg+xml;charset=utf-8';
    const responseData = res instanceof Blob ? res : (res as any)?.data ?? res;
    const blob =
      responseData instanceof Blob
        ? responseData
        : new Blob([responseData], { type: mimeType });
    const blobUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = `SCANMS-QR-${shortCode}.${format}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => window.URL.revokeObjectURL(blobUrl), 1000);
  },
};

export interface DealKpiProgress {
  targetRevenue?: number;
  validRevenue?: number;
  pendingRevenue?: number;
  missingRevenue?: number;
  kpiType?: 'REVENUE';
  state: 'PENDING' | 'PENDING_ADMIN_APPROVAL' | 'ACTIVE' | 'SETTLING' | 'ACHIEVED' | 'REVIEW_REQUIRED' | 'CLOSED' | 'LEGACY' | 'REJECTED';
  targetOrders: number | null;
  completedOrders: number;
  pendingOrders: number;
  missingOrders: number;
  percent: number;
  startsAt: string | null;
  endsAt: string | null;
  settlementEndsAt: string | null;
  serverTime: string;
  canTerminate: boolean;
  validSales?: number;
  baseRate?: number;
  approvedRate?: number;
  rebateBonusRate?: number;
  baseCommissionEarned?: number;
  vipRebateEscrow?: number;
  rebateStatus?: 'ESCROW_LOCKED' | 'UNLOCKED' | 'FORFEITED' | 'PENDING';
}

export default referralLinksService;
