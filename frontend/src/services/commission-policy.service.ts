import api from './api';
import { useQuery } from '@tanstack/react-query';

export interface CommissionPolicy {
  baseRate: number;
  approvalThreshold: number;
  maxRate: number;
  tierBonuses: { bronze: number; silver: number; gold: number; diamond: number };
  version: string;
  effectiveAt: string | null;
}
export interface CommissionAdministration {
  current: CommissionPolicy;
  version: string;
  history: Array<{ id: string; publishedAt: string; effectiveAt: string; reason: string; actorId: string; before?: CommissionPolicy; after: CommissionPolicy }>;
}
export async function getCommissionPolicy(): Promise<CommissionPolicy> {
  const result: any = await api.get('/products/commission-policy', { headers: { 'x-skip-cache': '1' } });
  return result?.data ?? result;
}
export async function getCommissionAdministration(): Promise<CommissionAdministration> {
  const result: any = await api.get('/products/commission-policy/admin', { headers: { 'x-skip-cache': '1' } });
  return result?.data ?? result;
}
export async function publishCommissionPolicy(body: Omit<CommissionPolicy, 'version'> & { effectiveAt: string; expectedVersion: string; reason: string }) {
  return api.put('/products/commission-policy', body);
}
export function useCommissionPolicy() {
  return useQuery({ queryKey: ['commission-policy'], queryFn: getCommissionPolicy, staleTime: 0, refetchInterval: 5000, refetchOnWindowFocus: 'always' });
}
