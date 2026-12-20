import api from './api';

export interface InternalStaffMember {
  avatarUrl?: string | null;
  id: string;
  email: string;
  fullName: string;
  phoneNumber?: string | null;
  role: 'SHOP_MANAGER' | 'SYSTEM_MANAGER' | 'SYSTEM_ADMIN';
  isActive: boolean;
  createdAt: string;
  stores?: Array<{
    id: string;
    name: string;
    slug: string;
    isVerified: boolean;
    isActive: boolean;
  }>;
}

export interface CreateStaffPayload {
  email: string;
  fullName: string;
  phoneNumber?: string;
  password: string;
  role: 'SHOP_MANAGER' | 'SYSTEM_MANAGER';
  storeId?: string;
}

export interface AdminStoreWarehouse {
  warehouseName?: string;
  contactName?: string;
  contactPhone?: string;
  address?: string;
  provinceCode?: string;
  provinceName?: string;
  districtCode?: string;
  districtName?: string;
  wardCode?: string;
  wardName?: string;
  detailAddress?: string;
  ghnDistrictId?: number;
  ghnWardCode?: string;
}

export interface AdminStoreOption {
  id: string;
  name: string;
  slug: string;
  categoryName?: string | null;
  description?: string | null;
  logoUrl?: string | null;
  ownerId: string;
  isVerified: boolean;
  isActive: boolean;
  isDeleted?: boolean;
  deletedAt?: string | null;
  defaultCommissionRate: number;
  returnWarehouse?: AdminStoreWarehouse | null;
  owner?: {
    id: string;
    fullName: string;
    email: string;
    role?: string;
  };
  _count?: {
    products: number;
  };
}

export interface CreateStorePayload {
  name: string;
  slug?: string;
  categoryName: string;
  description?: string;
  logoUrl?: string;
  defaultCommissionRate?: number;
  warehouseName?: string;
  contactName?: string;
  contactPhone?: string;
  warehouseAddress?: string;
  provinceCode?: string;
  provinceName?: string;
  districtCode?: string;
  districtName?: string;
  wardCode?: string;
  wardName?: string;
  detailAddress?: string;
  ghnDistrictId?: number;
  ghnWardCode?: string;
  ownerId?: string;
}

export const personnelService = {
  async manageStaff(id: string, payload: { expectedRole: string; role?: string; storeId?: string; successorId?: string; isActive?: boolean; reason: string }) {
    const res = await api.patch(`/users/staff/${id}/management`, payload);
    return res.data;
  },
  async staffHistory(id: string): Promise<Array<{ id: string; createdAt: string; user?: { fullName: string }; details: { reason?: string; before?: { role: string; isActive: boolean; storeId?: string }; after?: { role: string; isActive: boolean; storeId?: string } } }>> {
    const res = await api.get(`/users/staff/${id}/history`, { headers: { 'x-skip-cache': 'true' } });
    return res.data;
  },
  async getStaffList(): Promise<InternalStaffMember[]> {
    const res = await api.get('/users/staff', { headers: { 'x-skip-cache': 'true' } });
    return res.data;
  },

  async createStaff(payload: CreateStaffPayload): Promise<InternalStaffMember & {appointmentEmail?: {status: 'SENT' | 'FAILED'}}> {
    const res = await api.post('/users/internal-staff', payload);
    return res.data;
  },
  async resendStaffInvitation(id: string): Promise<{status:'SENT'|'FAILED'}> {
    const res = await api.post(`/users/staff/${id}/invitation`);
    return res.data;
  },

  async toggleStaffStatus(
    id: string,
    isActive?: boolean,
  ): Promise<{ id: string; isActive: boolean }> {
    const res = await api.patch(`/users/${id}/toggle-status`, { isActive });
    return res.data;
  },

  async getAdminStores(includeDeleted = true): Promise<AdminStoreOption[]> {
    const res = await api.get('/stores/all-admin', {
      params: { includeDeleted },
    });
    return res.data;
  },

  async createStore(payload: CreateStorePayload): Promise<AdminStoreOption> {
    const res = await api.post('/stores', payload);
    return res.data;
  },

  async toggleStoreStatus(
    id: string,
    isActive?: boolean,
  ): Promise<{ id: string; name: string; isActive: boolean }> {
    const res = await api.patch(`/stores/admin/${id}/toggle-status`, { isActive });
    return res.data;
  },

  async updateStore(
    id: string,
    payload: Partial<CreateStorePayload>,
  ): Promise<AdminStoreOption> {
    const res = await api.put(`/stores/admin/${id}`, payload);
    return res.data;
  },

  async deleteStore(id: string): Promise<{ success: boolean; message: string }> {
    const res = await api.delete(`/stores/admin/${id}`);
    return res.data;
  },

  async restoreStore(id: string): Promise<{ id: string; name: string; isActive: boolean; isDeleted: boolean }> {
    const res = await api.patch(`/stores/admin/${id}/restore`);
    return res.data;
  },
};
