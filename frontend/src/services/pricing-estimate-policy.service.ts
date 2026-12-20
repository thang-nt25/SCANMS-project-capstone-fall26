import api from './api';

export interface PricingEstimatePolicy {
  voucherPercent: number;
  commissionPercent: number;
  version: string;
  updatedAt: string | null;
  reason: string | null;
  limits: { voucherMin: number; voucherMax: number; commissionMin: number; commissionMax: number };
}
export async function getPricingEstimatePolicy(): Promise<PricingEstimatePolicy> {
  const response: any = await api.get('/products/pricing-policy', { headers: { 'x-skip-cache': '1' } });
  return response?.data ?? response;
}
export async function savePricingEstimatePolicy(body: { voucherPercent: number; commissionPercent: number; expectedVersion: string; reason: string }): Promise<PricingEstimatePolicy> {
  const response: any = await api.put('/products/pricing-policy', body);
  return response?.data ?? response;
}
