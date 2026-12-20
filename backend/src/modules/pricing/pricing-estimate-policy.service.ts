import { readCommissionSettings } from '../commissions/commission-settings';
import { BadRequestException, ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma, UserRole } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { MAX_COMMISSION_RATE } from '../commissions/commission-policy';
import { MAX_KOL_VOUCHER_PERCENT } from './retained-floor.policy';
import { UpdatePricingEstimatePolicyDto } from './dto/pricing-estimate-policy.dto';

const ACTION = 'UPDATE_PRICING_ESTIMATE_POLICY';
const LIMITS = { voucherMin: 0, voucherMax: MAX_KOL_VOUCHER_PERCENT, commissionMin: 0, commissionMax: 99.99 };

/** The immutable, ordered audit stream is the source of truth for this small
 * system setting. Updating it appends an event; no historic money is recalculated.
 * Use a transaction lock and optimistic version to prevent lost administrator edits.
 */
@Injectable()
export class PricingEstimatePolicyService {
  constructor(private readonly prisma: PrismaService) {}

  private valid(value: { voucherPercent: unknown; commissionPercent: unknown }) {
    const { voucherPercent: voucher, commissionPercent: commission } = value;
    return typeof voucher === 'number' && Number.isFinite(voucher) && voucher >= LIMITS.voucherMin && voucher <= LIMITS.voucherMax &&
      typeof commission === 'number' && Number.isFinite(commission) && commission >= LIMITS.commissionMin && commission <= LIMITS.commissionMax &&
      Math.abs(voucher * 100 - Math.round(voucher * 100)) < 1e-7 && Math.abs(commission * 100 - Math.round(commission * 100)) < 1e-7;
  }

  async read(client: Pick<Prisma.TransactionClient, 'auditLog'> = this.prisma) {
    const latest = await client.auditLog.findFirst({ where: { action: ACTION }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] });
    const saved = latest?.details as Record<string, any> | undefined;
    const policy = await readCommissionSettings(client);
    const limits = { ...LIMITS, commissionMin: policy.baseRate + Math.max(...Object.values(policy.tierBonuses)), commissionMax: policy.maxRate };
    const values = latest ? saved?.after : { voucherPercent: MAX_KOL_VOUCHER_PERCENT, commissionPercent: policy.maxRate };
    if (!values || typeof values !== 'object' || !this.valid(values)) throw new BadRequestException('Cấu hình dự toán giá không hợp lệ. Vui lòng liên hệ Admin.');
    const commissionPercent = Math.min(limits.commissionMax, Math.max(limits.commissionMin, values.commissionPercent));
    const voucherPercent = Math.min(values.voucherPercent, Math.max(0, Math.floor((99.99 - commissionPercent) * 100) / 100));
    return {
      voucherPercent, commissionPercent,
      adjustmentNote: commissionPercent !== values.commissionPercent || voucherPercent !== values.voucherPercent ? 'Dự toán được giới hạn theo chính sách thù lao hiện hành; chưa thay đổi voucher hay Deal thực tế.' : null,
      version: latest?.id ?? 'default', updatedAt: latest?.createdAt?.toISOString() ?? null,
      reason: typeof saved?.reason === 'string' ? saved.reason : null,
      mode: 'ADMIN_ESTIMATE', basis: 'SELLING_PRICE_BEFORE_VOUCHER', limits,
    };
  }

  async update(actorId: string, role: UserRole, dto: UpdatePricingEstimatePolicyDto) {
    if (role !== UserRole.SYSTEM_ADMIN) throw new ForbiddenException('Chỉ Admin được cấu hình tỷ lệ dự toán.');
    if (!this.valid(dto) || typeof dto.expectedVersion !== 'string' || typeof dto.reason !== 'string' || dto.reason.trim().length < 10 || dto.reason.trim().length > 1000)
      throw new BadRequestException('Nhập tỷ lệ dự toán hợp lệ, tối đa 2 số thập phân và lý do ít nhất 10 ký tự.');
    return this.prisma.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended('pricing-estimate-policy', 0))`;
      const before = await this.read(tx);
      if (dto.commissionPercent < before.limits.commissionMin || dto.commissionPercent > before.limits.commissionMax || dto.commissionPercent + dto.voucherPercent >= 100) throw new BadRequestException(`Tổng thù lao dự toán cần từ ${before.limits.commissionMin}% đến ${before.limits.commissionMax}%; tổng voucher và thù lao phải dưới 100%.`);
      if (before.version !== dto.expectedVersion) throw new ConflictException('Cấu hình vừa được Admin khác thay đổi. Hãy tải lại để kiểm tra trước khi lưu.');
      // A transaction can start before the lock is acquired; order by an explicit
      // timestamp after the previous event instead of PostgreSQL transaction time.
      const createdAt = new Date(Math.max(Date.now(), before.updatedAt ? Date.parse(before.updatedAt) + 1 : 0));
      const event = await tx.auditLog.create({ data: {
        userId: actorId, action: ACTION, createdAt,
        details: { before: { voucherPercent: before.voucherPercent, commissionPercent: before.commissionPercent },
          after: { voucherPercent: dto.voucherPercent, commissionPercent: dto.commissionPercent },
          previousVersion: before.version, reason: dto.reason.trim(), scope: 'ESTIMATE_ONLY' },
      } });
      return { ...before, voucherPercent: dto.voucherPercent, commissionPercent: dto.commissionPercent,
        version: event.id, updatedAt: createdAt.toISOString(), reason: dto.reason.trim() };
    });
  }
}
