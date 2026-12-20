import { FinanceReportService } from './finance-report.service';

describe('escrow movement trace', () => {
  function setup(found = true, refunds = [{ id: 'refund-a' }]) {
    const prisma = {
      commission: { findUnique: jest.fn().mockResolvedValue(found ? { id: 'commission-a', collaboratorId: 'kol-a', order: { externalOrderSn: 'DH-A', refunds } } : null) },
      financialLedger: { findMany: jest.fn().mockResolvedValue([{ id: 'entry-a', amount: '-27500', balanceBucket: 'PENDING' }]), count: jest.fn().mockResolvedValue(11) },
      auditLog: { findMany: jest.fn().mockResolvedValue([]) },
      $queryRaw: jest.fn().mockResolvedValue([]),
      $transaction: jest.fn((queries: Promise<unknown>[]) => Promise.all(queries)),
    };
    return { prisma, service: new FinanceReportService(prisma as never) };
  }
  it('paginates commission entries and refund clawbacks for the same order and owner wallet', async () => {
    const { prisma, service } = setup();
    const report = await service.escrowMovements('commission-a', 2);
    const where = {
      wallet: { collaboratorId: 'kol-a' },
      OR: [
        { referenceType: 'COMMISSION', referenceId: 'commission-a' },
        { referenceType: 'VOUCHER_COMMISSION_FIX', referenceId: { in: [] } },
        { referenceType: 'ORDER_REFUND', referenceId: { in: ['refund-a'] }, transactionType: 'REVERSAL' },
      ],
    };
    expect(prisma.financialLedger.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where,
      skip: 10, take: 10, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    }));
    expect(prisma.financialLedger.count).toHaveBeenCalledWith({ where });
    expect(report).toMatchObject({ total: 11, page: 2, limit: 10, orderCode: 'DH-A', items: [{ id: 'entry-a', amount: '-27500' }] });
  });
  it('scopes the refund branch to an empty set for orders without a refund', async () => {
    const { prisma, service } = setup(true, []);
    await service.escrowMovements('commission-a');
    expect(prisma.financialLedger.findMany.mock.calls[0][0].where.OR[2].referenceId).toEqual({ in: [] });
  });
  it('includes only voucher corrections audited against this commission, without crediting money again', async () => {
    const { prisma, service } = setup();
    prisma.auditLog.findMany.mockResolvedValue([{ eventId: 'fix-for-this-commission' }]);
    await service.escrowMovements('commission-a');
    expect(prisma.auditLog.findMany).toHaveBeenCalledWith({ where: { action: 'SHOP_VOUCHER_COMMISSION_FIX_V1', details: { path: ['commissionBefore', 'id'], equals: 'commission-a' } }, select: { eventId: true } });
    expect(prisma.financialLedger.findMany.mock.calls[0][0].where.OR[1]).toEqual({ referenceType: 'VOUCHER_COMMISSION_FIX', referenceId: { in: ['fix-for-this-commission'] } });
  });
  it('rejects a missing commission before querying any ledger', async () => {
    const { prisma, service } = setup(false);
    await expect(service.escrowMovements('missing')).rejects.toThrow('Không tìm thấy');
    expect(prisma.financialLedger.findMany).not.toHaveBeenCalled();
  });

  it('returns real Deal snapshots scoped to the commission and distinguishes released income', async () => {
    const { prisma, service } = setup();
    prisma.commission.findUnique.mockResolvedValue({ id: 'commission-a', collaboratorId: 'kol-a', status: 'APPROVED', dealBonusStatus: 'QUALIFIED', dealBonusAmount: '15000', order: { externalOrderSn: 'DH-A', refunds: [] } } as never);
    prisma.auditLog.findMany.mockImplementation((query: any) => Promise.resolve(query.where.action === 'CONDITIONAL_DEAL_MOVEMENT' ? [{ id: 'deal-event', createdAt: new Date(), details: { kind: 'RELEASED', amount: '-15000.00', balanceBefore: '25000.00', balanceAfter: '10000.00' } }] : []));
    const result = await service.escrowMovements('commission-a');
    expect(result.dealHold).toMatchObject({ amount: '15000', isHeld: false });
    expect(result.dealMovements).toEqual([expect.objectContaining({ id: 'deal-event', kind: 'RELEASED', balanceBefore: '25000.00', balanceAfter: '10000.00' })]);
    expect(prisma.auditLog.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'kol-a', action: 'CONDITIONAL_DEAL_MOVEMENT', details: { path: ['commissionId'], equals: 'commission-a' } } }));
  });
  it.each([0, -1, 1.5, NaN])('rejects invalid page %s', async page => {
    const { prisma, service } = setup();
    await expect(service.escrowMovements('commission-a', page)).rejects.toThrow('Trang không hợp lệ');
    expect(prisma.commission.findUnique).not.toHaveBeenCalled();
  });
});
