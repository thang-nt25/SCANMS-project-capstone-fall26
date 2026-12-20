import { BadRequestException } from '@nestjs/common';
import { reportPeriod, withdrawalPeriod } from './report-period';
import { escrowReportWhere } from './escrow-report-query';

describe('finance report periods', () => {
  const range = { from: '2026-12-31', to: '2026-12-31' };
  const gte = new Date('2026-12-30T17:00:00Z');
  const lt = new Date('2026-12-31T17:00:00Z');

  it('includes the last millisecond of the Vietnamese day, excluding the next day', () => {
    expect(reportPeriod(range)).toEqual({ gte, lt });
  });
  it('preserves all-time queries', () => {
    expect(withdrawalPeriod({})).toEqual({});
  });
  it.each([{ from: range.from }, { to: range.to }, { ...range, from: '2026-02-29' },
    { ...range, to: '2026-12-30' }])('rejects invalid ranges %j', input => {
    expect(() => reportPeriod(input)).toThrow(BadRequestException);
  });
  it('carries over pending and processing withdrawals only', () => {
    expect(withdrawalPeriod(range)).toEqual({ AND: [{ OR: [
      { createdAt: { lt }, status: { in: ['PENDING', 'PROCESSING'] } },
      { status: { in: ['APPROVED', 'REJECTED'] }, processedAt: { gte, lt } },
      { status: { in: ['APPROVED', 'REJECTED'] }, processedAt: null, createdAt: { gte, lt } },
    ] }] });
  });
  it('keeps older review cases within the original escrow and search constraints', () => {
    const base = { status: 'PENDING' as const };
    const review = { order: { returnRequests: { some: {} } } };
    const where = escrowReportWhere(base, { ...range, search: 'Sora' }, new Date(), review);
    expect(where.AND).toContainEqual(base);
    expect(where.AND).toContainEqual({ OR: [
      { order: { createdAt: { gte, lt } } },
      { AND: [review, { order: { createdAt: { lt: gte } } }] },
    ] });
    expect(JSON.stringify(where)).toContain('Sora');
  });
});
