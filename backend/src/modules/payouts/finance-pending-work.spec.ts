import { FinanceReportService } from './finance-report.service';
import { FinanceReportController } from './finance-report.controller';
import { ROLES_KEY } from '../../common/decorators/roles.decorator';

describe('Finance pending-work badges', () => {
  let db: any;
  let service: FinanceReportService;
  beforeEach(() => {
    db = {
      monthlyBonusResult: { groupBy: jest.fn().mockResolvedValue([]) },
      payoutRequest: { count: jest.fn().mockResolvedValue(3) },
      customerWithdrawal: { count: jest.fn().mockResolvedValue(1) },
      commission: { count: jest.fn().mockResolvedValue(2), findMany: jest.fn().mockResolvedValue([]) },
      storeMonthlyRewardPolicy: { findMany: jest.fn().mockImplementation(query => Promise.resolve(query.where ? [{ yearMonth: '2026-12' }, { yearMonth: '2027-01' }] : [])) },
      storeMonthlyRewardGrant: { findMany: jest.fn().mockResolvedValue([{ policy: { yearMonth: '2026-11' } }, { policy: { yearMonth: '2026-11' } }]) },
    };
    service = new FinanceReportService(db);
  });
  it('lists historical paid months without creating pending work', async () => {
    db.monthlyBonusResult.groupBy.mockResolvedValue([{ yearMonth: '2026-10' }]);
    const { monthly } = await service.pendingWork('reviewer');
    expect(monthly.periods.map(p => p.month)).toContain('2026-10');
    expect(monthly.months).not.toContain('2026-10');
    expect(monthly.total).toBe(4);
  });
  it('counts only unresolved work and includes pending monthly work from all months', async () => {
    expect(await service.pendingWork('reviewer')).toMatchObject({ kol: 3, customer: 1, escrow: 2, monthly: { policies: 2, grants: 2, total: 4, months: ['2026-11', '2026-12', '2027-01'] } });
    expect(db.customerWithdrawal.count).toHaveBeenCalledWith({ where: { status: 'PENDING' } });
  });
  it('does not count a clean fourteen-day countdown as an approval task', async () => {
    await service.pendingWork('reviewer');
    const where = db.commission.count.mock.calls[0][0].where;
    expect(where.status).toBe('PENDING');
    expect(where.order.OR).toEqual([
      { rawPayload: { path: ['selfReferralReviewRequired'], equals: true } },
      { returnRequests: { some: { OR: [
        { status: { notIn: ['CLOSED', 'EXPIRED', 'COMPLETED', 'REFUNDED'] } },
        { dispute: { is: { status: 'OPEN' } } },
      ] } } },
    ]);
  });
  it('excludes self-approval work from the operator queue', async () => {
    await service.pendingWork('reviewer');
    expect(db.storeMonthlyRewardPolicy.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { status: 'PENDING', createdBy: { not: 'reviewer' } } }));
    expect(db.storeMonthlyRewardGrant.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { status: 'PENDING', requestedBy: { not: 'reviewer' }, policy: { status: 'APPROVED' } } }));
  });
  it('returns actual zeros without manufacturing alerts', async () => {
    for (const model of [db.payoutRequest, db.customerWithdrawal, db.commission]) model.count.mockResolvedValue(0);
    db.storeMonthlyRewardPolicy.findMany.mockResolvedValue([]); db.storeMonthlyRewardGrant.findMany.mockResolvedValue([]);
    expect(await service.pendingWork('reviewer')).toMatchObject({ kol: 0, customer: 0, escrow: 0, monthly: { total: 0, months: [] } });
  });
  it('limits the endpoint to system manager and admin', () => {
    expect(Reflect.getMetadata(ROLES_KEY, FinanceReportController.prototype.pendingWork)).toEqual(['SYSTEM_MANAGER', 'SYSTEM_ADMIN']);
  });
  it('lists approved months too and does not label a partially reviewed month as approved', async () => {
    db.storeMonthlyRewardPolicy.findMany.mockImplementation(query => Promise.resolve(query.where ? [] : [
      { yearMonth: '2026-12', status: 'APPROVED', grants: [{ status: 'PENDING' }] },
      { yearMonth: '2026-11', status: 'APPROVED', grants: [{ status: 'PAID' }] },
      { yearMonth: '2027-01', status: 'REJECTED', grants: [] },
    ]));
    expect((await service.pendingWork('reviewer')).monthly.periods).toEqual([
      { month: '2026-11', pending: 0, approved: 2, rejected: 0, other: 0 },
      { month: '2026-12', pending: 1, approved: 1, rejected: 0, other: 0 },
      { month: '2027-01', pending: 0, approved: 0, rejected: 1, other: 0 },
    ]);
  });
  it('separates exchanges waiting for delivery from disputes or unresolved reviews', async () => {
    const row = (review: boolean, status: string, dispute: any = null) => ({ order: { rawPayload: { selfReferralReviewRequired: review }, returnRequests: [{ status, dispute }] } });
    db.commission.findMany.mockResolvedValue([
      row(false, 'EXCHANGE_SHIPPED'), row(false, 'AWAITING_CUSTOMER_CONFIRMATION'),
      row(true, 'EXCHANGE_SHIPPED'), row(false, 'EXCHANGE_SHIPPED', { status: 'OPEN' }),
      { order: { rawPayload: {}, returnRequests: [{ status: 'EXCHANGE_SHIPPED' }, { status: 'DISPUTED' }] } },
    ]);
    expect(await service.pendingWork('reviewer')).toMatchObject({ escrowWaitingExchange: 2 });
  });
});
