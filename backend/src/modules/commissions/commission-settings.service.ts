import { BadRequestException, ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { IsDateString, IsNumber, IsObject, IsString, MaxLength, MinLength, ValidateNested, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../../core/database/prisma.service';
import { COMMISSION_SETTINGS_ACTION, CommissionSettings, commissionPolicyEvents, policyAt, validCommissionSettings } from './commission-settings';

class TierBonusesDto {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(99.99) bronze!: number;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(99.99) silver!: number;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(99.99) gold!: number;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(99.99) diamond!: number;
}
export class PublishCommissionSettingsDto implements CommissionSettings {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(99.99) baseRate!: number;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(99.99) approvalThreshold!: number;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(99.99) maxRate!: number;
  @IsObject() @ValidateNested() @Type(() => TierBonusesDto) tierBonuses!: TierBonusesDto;
  @IsDateString() effectiveAt!: string;
  @IsString() @MaxLength(50) expectedVersion!: string;
  @IsString() @MinLength(10) @MaxLength(1000) reason!: string;
}
@Injectable()
export class CommissionSettingsService {
  constructor(private readonly db: PrismaService) {}
  async current() { return policyAt(await commissionPolicyEvents(this.db)); }
  async administration() {
    const events = await commissionPolicyEvents(this.db);
    return { current: policyAt(events), version: events[0]?.id ?? 'default',
      history: events.map(event => ({ id: event.id, publishedAt: event.createdAt, ...event.details as any })) };
  }
  async publish(actor: string, role: UserRole, dto: PublishCommissionSettingsDto) {
    if (role !== UserRole.SYSTEM_ADMIN) throw new ForbiddenException('Chỉ Admin được thay đổi chính sách thù lao.');
    if (!validCommissionSettings(dto)) throw new BadRequestException('Các tỷ lệ phải từ 0 đến dưới 100%, tối đa 2 số thập phân. Phần cộng tăng theo bậc; cơ sở cộng phần bậc không vượt trần. Ngưỡng duyệt phải nằm giữa cơ sở và trần.');
    if (typeof dto.reason !== 'string' || dto.reason.trim().length < 10 || dto.reason.trim().length > 1000 || !Number.isFinite(Date.parse(dto.effectiveAt))) throw new BadRequestException('Cần ngày hiệu lực hợp lệ và lý do ít nhất 10 ký tự.');
    // A small tolerance accommodates the time spent filling a local datetime control.
    // Persisted effectiveAt is always >= publication, so historical orders never change.
    if (Date.parse(dto.effectiveAt) < Date.now() - 120000) throw new BadRequestException('Ngày hiệu lực không được lùi về quá khứ.');
    return this.db.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtextextended('commission-policy', 0))`;
      const events = await commissionPolicyEvents(tx);
      if ((events[0]?.id ?? 'default') !== dto.expectedVersion) throw new ConflictException('Chính sách vừa được thay đổi. Tải lại trước khi lưu.');
      const publishedAt = new Date(Math.max(Date.now(), events[0] ? events[0].createdAt.getTime() + 1 : 0));
      const effectiveAt = new Date(Math.max(publishedAt.getTime(), Date.parse(dto.effectiveAt)));
      const lastEffective = Math.max(0, ...events.map(event => Date.parse((event.details as any).effectiveAt)));
      if (effectiveAt.getTime() <= lastEffective) throw new BadRequestException('Đã có chính sách chờ hiệu lực. Chính sách tiếp theo phải có ngày hiệu lực sau phiên bản đó.');
      const after: CommissionSettings = { baseRate: dto.baseRate, approvalThreshold: dto.approvalThreshold, maxRate: dto.maxRate, tierBonuses: { ...dto.tierBonuses } };
      const before = policyAt(events, effectiveAt);
      await tx.auditLog.create({ data: { action: COMMISSION_SETTINGS_ACTION, userId: actor, createdAt: publishedAt,
        details: { before, after: after as any, effectiveAt: effectiveAt.toISOString(), reason: dto.reason.trim(), actorId: actor, previousVersion: dto.expectedVersion } } });
      return { message: 'Đã lưu chính sách thù lao. Áp dụng cho đơn mới từ ngày hiệu lực.' };
    });
  }
}
