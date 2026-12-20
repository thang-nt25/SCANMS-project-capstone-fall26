import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { reportPeriod } from './report-period';

export interface EscrowReportFilters {
  from?: string;
  to?: string;
  search?: string;
  storeId?: string;
  yearMonth?: string;
  state?: string;
  includeSummary?: boolean;
}

export function escrowReportWhere(base: Prisma.CommissionWhereInput, filters: EscrowReportFilters, now = new Date(), review?: Prisma.CommissionWhereInput): Prisma.CommissionWhereInput {
  const search = (filters.search || '').trim();
  if (search.length > 200) throw new BadRequestException('Từ khóa tối đa 200 ký tự');
  if (filters.storeId && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(filters.storeId))
    throw new BadRequestException('Cửa hàng không hợp lệ');
  if (filters.state && !['all', 'waiting', 'kpi'].includes(filters.state))
    throw new BadRequestException('Trạng thái đối soát không hợp lệ');
  const clauses: Prisma.CommissionWhereInput[] = [];
  const period = reportPeriod(filters);
  if (period) clauses.push({ OR: [
    { order: { createdAt: period } },
    ...(review ? [{ AND: [review, { order: { createdAt: { lt: period.gte } } }] }] : []),
  ] });
  if (search) clauses.push({ order: { OR: [
    { externalOrderSn: { contains: search, mode: 'insensitive' } },
    { attributedCollaborator: { fullName: { contains: search, mode: 'insensitive' } } },
    { orderItems: { some: { product: { title: { contains: search, mode: 'insensitive' } } } } },
  ] } });
  if (filters.storeId) clauses.push({ order: { storeId: filters.storeId } });
  if (filters.yearMonth) {
    if (!/^(19|20|21)\d{2}-(0[1-9]|1[0-2])$/.test(filters.yearMonth)) throw new BadRequestException('Tháng không hợp lệ');
    const [year, month] = filters.yearMonth.split('-').map(Number);
    const start = new Date(Date.UTC(year, month - 1, 1) - 7 * 3600000);
    const end = new Date(Date.UTC(year, month, 1) - 7 * 3600000);
    clauses.push({ order: { createdAt: { gte: start, lt: end } } });
  }
  if (filters.state === 'waiting') clauses.push({ status: 'PENDING', availableAt: { gt: now } });
  if (filters.state === 'kpi') clauses.push({ availableAt: { lte: now }, dealBonusStatus: 'PENDING_KPI', dealBonusAmount: { gt: 0 } });
  return clauses.length ? { AND: [base, ...clauses] } : base;
}
