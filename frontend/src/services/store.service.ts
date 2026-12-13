import api from './api';

export interface StoreSettings {
  id: string;
  name: string;
  slug: string;
  categoryName?: string | null;
  description?: string;
  logoUrl?: string;
  websiteUrl?: string;
  policyReturn?: string | null;
  policyWarranty?: string | null;
  policyShipping?: string | null;
  defaultCommissionRate: number;
  adminCeilingRate?: number;
  shopApprovalMaxRate?: number;
  attributionWindowDays: number;
  representativeName?: string;
  companyName?: string;
  businessType?: string;
  taxCode?: string;
  contactPhone?: string;
  contactEmail?: string;
  businessAddress?: string;
  warehouseAddress?: string;
  returnWarehouseAddress?: string;
  returnWarehouse?: { address?: string | null } | null;
  payoutBankName?: string | null;
  payoutBankAccountNumber?: string | null;
  payoutBankAccountName?: string | null;
  onboardingStatus?: 'DRAFT' | 'PENDING_APPROVAL' | 'NEEDS_INFO' | 'VERIFIED' | 'REJECTED';
  isVerified?: boolean;
  onboardingData?: {
    companyName?: string | null;
    businessName?: string | null;
    registeredBusinessName?: string | null;
    representativeName?: string | null;
    businessType?: string | null;
    taxCode?: string | null;
    contactPhone?: string | null;
    contactEmail?: string | null;
    businessAddress?: string | null;
    bankName?: string | null;
    bankAccountNumber?: string | null;
    bankAccountName?: string | null;
    warehouseAddress?: string | null;
    returnWarehouseAddress?: string | null;
    payoutBankName?: string | null;
    payoutBankAccountNumber?: string | null;
    payoutBankAccountName?: string | null;
  } | null;
  owner?: {
    fullName: string;
    email: string;
    phoneNumber?: string | null;
  };
  _count?: {
    products: number;
    orders: number;
    campaigns: number;
  };
}

export const storeService = {
  async getMyStore(fresh = false): Promise<StoreSettings> {
    const res: any = await api.get('/stores/my-store', { headers: fresh ? { 'x-skip-cache': 'true' } : undefined });
    return res?.data || res;
  },

  async updateMyStore(data: Partial<StoreSettings>) {
    const res: any = await api.put('/stores/my-store', data);
    return res?.data || res;
  },

  async getPublicStore(slug: string) {
    const res: any = await api.get(`/stores/public/${slug}`);
    return res?.data || res;
  },
};
