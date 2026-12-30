import { ConflictException, InternalServerErrorException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { IsInt, Max, Min } from 'class-validator';
import { CUSTOM_FEE_POLICY, PAYOUT_TAX_POLICY, PAYOUT_TAX_RATE } from './payout-tax.service';

const action = 'KOL_WITHDRAWAL_FEE_CHANGED';

export class UpdateKolFeeDto {
  @IsInt() @Min(0) @Max(9999)
  basisPoints: number;

  @IsInt() @Min(0) @Max(9999)
  expectedBasisPoints: number;
}

// Each change is an immutable policy version in the indexed audit stream.
export async function kolFee(db: Pick<Prisma.TransactionClient, 'auditLog'>) {
  const last = await db.auditLog.findFirst({
    where: { action }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], select: { details: true },
  });
  const basisPoints = last ? (last.details as { basisPoints: number } | null)?.basisPoints : Number(PAYOUT_TAX_RATE) * 10000;
  if (typeof basisPoints !== 'number' || !Number.isInteger(basisPoints) || basisPoints < 0 || basisPoints >= 10000)
    throw new InternalServerErrorException('Cấu hình phí rút tiền không hợp lệ');
  const standard = basisPoints === Number(PAYOUT_TAX_RATE) * 10000;
  return { basisPoints, rate: standard ? PAYOUT_TAX_RATE : (basisPoints / 10000).toFixed(4),
    policy: standard ? PAYOUT_TAX_POLICY : CUSTOM_FEE_POLICY };
}

export async function changeKolFee(tx: Prisma.TransactionClient, userId: string, dto: UpdateKolFeeDto) {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('kol-withdrawal-fee'))::text`;
  const previous = await kolFee(tx);
  if (previous.basisPoints !== dto.expectedBasisPoints)
    throw new ConflictException('Phí đã thay đổi. Mở lại để kiểm tra.');
  const { basisPoints } = dto;
  if (previous.basisPoints === basisPoints) return { basisPoints };
  const details = { basisPoints, previousBasisPoints: previous.basisPoints };
  await tx.auditLog.create({ data: { userId, action, details, createdAt: new Date() } });
  const percent = (value: number) => (value / 100).toLocaleString('vi-VN') + '%';
  const message = 'Phí vận hành khi rút tiền CTV thay đổi từ ' + percent(previous.basisPoints) + ' sang ' + percent(basisPoints)
    + '. Áp dụng ngay cho yêu cầu mới. Yêu cầu đã gửi giữ nguyên mức phí.';
  await tx.$executeRaw`INSERT INTO notifications (user_id, title, message, type, data)
    SELECT id, 'Thay đổi phí vận hành rút tiền', ${message}, 'PAYOUT_FEE_CHANGED',
      ${JSON.stringify({ ...details, actionUrl: '/collaborator/wallet' })}::jsonb
    FROM users WHERE role = 'COLLABORATOR' AND is_active AND NOT is_deleted`;
  return { basisPoints };
}
