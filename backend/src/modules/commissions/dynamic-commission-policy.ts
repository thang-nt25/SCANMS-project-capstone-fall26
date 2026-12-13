import { BadRequestException } from '@nestjs/common';

export interface StoreDealPolicy {
  defaultCommissionRate: unknown;
  shopApprovalMaxRate: unknown;
  adminCeilingRate: unknown;
}

export function standardRate(baseRate: unknown, multiplier: unknown, ceiling: unknown): number {
  const base = Number(baseRate);
  const factor = Number(multiplier);
  const cap = Number(ceiling);
  if (baseRate == null || multiplier == null || ceiling == null ||
      ![base, factor, cap].every(Number.isFinite) || base < 0 || factor < 1 || cap > 25 || cap < 0)
    throw new BadRequestException('Chính sách hoa hồng không hợp lệ.');
  return Math.min(cap, Math.round(base * factor * 10) / 10);
}

export function validateDealRate(rate: number, standard: number, policy: StoreDealPolicy) {
  const shopMax = Number(policy.shopApprovalMaxRate);
  const ceiling = Number(policy.adminCeilingRate);
  if (policy.shopApprovalMaxRate == null || policy.adminCeilingRate == null ||
      !Number.isFinite(rate) || !Number.isFinite(shopMax) || !Number.isFinite(ceiling) ||
      rate <= standard || rate > ceiling || ceiling > 25 || shopMax > ceiling)
    throw new BadRequestException(`Deal phải cao hơn mức tiêu chuẩn ${standard}% và không vượt trần cửa hàng ${ceiling}%.`);
  return { requiresAdminApproval: rate > shopMax, shopMax, ceiling };
}

export function tierCode(tier: { code?: string | null } | null | undefined): string {
  return tier?.code || 'BRONZE';
}
