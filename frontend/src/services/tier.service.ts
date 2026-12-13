import api from './api';

export interface TierPolicy {
  id: string;
  name: string;
  code?: string;
  commissionMultiplier: number;
  maintenanceRatio: number;
  version?: number;
  minRevenueThreshold: number;
  maintenanceThreshold?: number;
}

export interface RecommendedProduct {
  id: string;
  title: string;
  price: number;
  imageUrl?: string;
  customCommissionRate?: number;
  store?: { id: string; name: string; logoUrl?: string };
}

export interface TierStatus {
  currentTier: TierPolicy;
  currentRevenue: number;
  totalOrders: number;
  revenueBasis: 'CUMULATIVE_CLOSED_MONTHS_VIETNAM' | 'PREVIOUS_MONTH_VIETNAM';
  assessmentIncomplete?: boolean;
  unassignedCompletedOrdersCount?: number;
  assessmentPeriod?: { startsAt: string; endsAt: string };
  nextEvaluationAt?: string;
  qualifiedTier: TierPolicy;
  nextTier: TierPolicy | null;
  progressPercentage: number;
  revenueNeeded: number;
  // Ngưỡng duy trì của từng bậc và Soft Landing.
  maintenanceThreshold?: number;
  maintenanceProgressPercentage?: number;
  revenueNeededToMaintain?: number;
  isMaintained?: boolean;
  cycleStatus?: 'PROMOTED_OR_EXCEEDED' | 'MAINTAINED' | 'GRACE_PERIOD';
  daysRemaining?: number;
  stepDownTier?: { id: string; name: string; commissionMultiplier: number } | null;
  recommendedProducts?: RecommendedProduct[];
}

export const tierService = {
  async getAllTiers(fresh = false): Promise<TierPolicy[]> {
    const res: any = await api.get('/tiers', { headers: fresh ? { 'x-skip-cache': 'true' } : undefined });
    return res.data;
  },

  async getMyTierStatus(fresh = false): Promise<TierStatus> {
    const res: any = await api.get('/tiers/my-status', { headers: fresh ? { 'x-skip-cache': 'true' } : undefined });
    return res.data;
  },

  async triggerEvaluation() {
    const res: any = await api.post('/tiers/evaluate');
    return res.data;
  },
  async updatePolicy(id: string, data: Pick<TierPolicy, 'minRevenueThreshold' | 'commissionMultiplier' | 'maintenanceRatio'> & { version: number }): Promise<TierPolicy> {
    const res: any = await api.patch(`/tiers/${id}`, data);
    return res.data;
  },
};
