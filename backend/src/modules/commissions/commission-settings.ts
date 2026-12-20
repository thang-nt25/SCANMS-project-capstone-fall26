import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

export interface CommissionSettings {
  baseRate: number;
  approvalThreshold: number;
  maxRate: number;
  tierBonuses: { bronze: number; silver: number; gold: number; diamond: number };
}
export const COMMISSION_SETTINGS_ACTION = 'COMMISSION_POLICY_PUBLISHED';
export const DEFAULT_COMMISSION_SETTINGS: CommissionSettings = {
  baseRate: 10, approvalThreshold: 16, maxRate: 25,
  tierBonuses: { bronze: 0, silver: 1, gold: 2, diamond: 3 },
};
export function validCommissionSettings(value: any): value is CommissionSettings {
  if (!value?.tierBonuses) return false;
  const bonuses = ['bronze', 'silver', 'gold', 'diamond'].map(key => value.tierBonuses[key]);
  const numbers = [value.baseRate, value.approvalThreshold, value.maxRate, ...bonuses];
  return numbers.every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n < 100 && Math.abs(n * 100 - Math.round(n * 100)) < 1e-7) &&
    value.maxRate > 0 && value.approvalThreshold >= value.baseRate && value.approvalThreshold <= value.maxRate &&
    bonuses.every((bonus, index) => Math.round(value.baseRate * 100) + Math.round(bonus * 100) <= Math.round(value.maxRate * 100) && (!index || bonus >= bonuses[index - 1]));
}

export type CommissionPolicyReader = Pick<Prisma.TransactionClient, 'auditLog'>;
export async function commissionPolicyEvents(db: CommissionPolicyReader) {
  return db.auditLog.findMany({ where: { action: COMMISSION_SETTINGS_ACTION }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
}
export function policyAt(events: Array<{ id: string; details: unknown }>, at = new Date()) {
  for (const event of events) {
    const details = event.details as any;
    if (!details || !Number.isFinite(Date.parse(details.effectiveAt)) || !validCommissionSettings(details.after))
      throw new BadRequestException('Chính sách thù lao lưu trữ không hợp lệ. Cần Admin kiểm tra.');
  }
  const effective = events.filter(event => Date.parse((event.details as any).effectiveAt) <= at.getTime())
    .sort((a, b) => Date.parse((b.details as any).effectiveAt) - Date.parse((a.details as any).effectiveAt));
  const event = effective[0];
  return { ...(event ? (event.details as any).after : DEFAULT_COMMISSION_SETTINGS) as CommissionSettings,
    version: event?.id ?? 'default', effectiveAt: event ? (event.details as any).effectiveAt as string : null };
}
export async function readCommissionSettings(db: CommissionPolicyReader, at = new Date()) {
  return policyAt(await commissionPolicyEvents(db), at);
}
