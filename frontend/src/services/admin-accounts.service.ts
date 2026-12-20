import api from './api';

export type AccountRole = 'CUSTOMER' | 'COLLABORATOR';
export interface ManagedAccount {
  avatarUrl?: string | null;
  id: string;
  email: string;
  fullName: string;
  phoneNumber: string | null;
  role: AccountRole;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
  collaboratorProfile: null | {
    kycStatus: string;
    totalFollowers: number;
    totalOrdersReferred: number;
    totalEarnedCommission: string;
    tier: null | { name: string };
  };
  wallet: null | {
    availableBalance: string;
    pendingBalance: string;
    shoppingBalance: string;
    conditionalDealEscrowBalance: string;
  };
  _count: { customerOrders: number; commissions: number };
}

export interface AccountPage {
  items: ManagedAccount[];
  total: number;
  page: number;
  pageSize: number;
}

export const adminAccountsService = {
  async list(params: { role: AccountRole; search?: string; status?: string; page: number; pageSize: number }): Promise<AccountPage> {
    const response = await api.get('/users/accounts', { params, headers: { 'x-skip-cache': '1' } });
    return response.data;
  },
  async detail(id: string): Promise<ManagedAccount> {
    const response = await api.get(`/users/accounts/${id}`, { headers: { 'x-skip-cache': '1' } });
    return response.data;
  },
  async setStatus(id: string, isActive: boolean, reason: string): Promise<ManagedAccount> {
    const response = await api.patch(`/users/accounts/${id}/status`, { isActive, reason });
    return response.data;
  },
};
