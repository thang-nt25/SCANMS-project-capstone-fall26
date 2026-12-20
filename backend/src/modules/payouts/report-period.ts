import { BadRequestException } from '@nestjs/common';

export function reportPeriod({ from, to }: { from?: string; to?: string }) {
  if (from === undefined && to === undefined) return;
  const midnight = (value?: string) => {
    const date = new Date(value + 'T00:00:00Z');
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
      throw new BadRequestException('Ngày báo cáo không hợp lệ');
    }
    return date.getTime() - 7 * 3600000;
  };
  const start = midnight(from);
  const end = midnight(to);
  if (start > end) throw new BadRequestException('Ngày bắt đầu phải trước hoặc bằng ngày kết thúc');
  return { gte: new Date(start), lt: new Date(end + 86400000) };
}

export function withdrawalPeriod(query: { from?: string; to?: string }) {
  const period = reportPeriod(query);
  if (!period) return {};
  // Open requests carry forward. Closed requests belong to the decision period.
  const closed = { in: ['APPROVED' as const, 'REJECTED' as const] };
  return { AND: [{ OR: [
    { status: { in: ['PENDING' as const, 'PROCESSING' as const] }, createdAt: { lt: period.lt } },
    { status: closed, processedAt: period },
    { status: closed, processedAt: null, createdAt: period },
  ] }] };
}
