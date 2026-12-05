import { Prisma } from '@prisma/client';
import { FinanceReportService } from './finance-report.service';

const d = (value: number) => new Prisma.Decimal(value);
describe('monthly finance reports', () => {
  it('excludes sandbox payouts from real tax totals', async () => {
    const findMany = jest.fn().mockResolvedValue([
      { amount: d(2000000), taxAmount: d(200000), netAmount: d(1800000), transferProvider: 'GATEWAY', collaborator: { collaboratorProfile: { taxCode: '123' } } },
      { amount: d(500000), taxAmount: d(0), netAmount: d(500000), transferProvider: 'BIDV_SANDBOX', collaborator: {} },
      { amount: d(200000), taxAmount: d(0), netAmount: d(200000), bankRefCode: 'SBX-legacy', collaborator: {} },
    ]);
    const report = await new FinanceReportService({ payoutRequest: { findMany } } as any).monthlyTax('2026-11');
    expect(report).toMatchObject({ gross: '2000000.00', tax: '200000.00', operatingFeeRevenue: '200000.00', net: '1800000.00', sandbox: { count: 2, gross: '700000.00' }, missingTaxCodes: [] });
    expect(report.items).toHaveLength(1);
  });

  it('lists only certificate metadata for actual taxed payouts when requested', async () => {
    const row = { amount: d(200000), taxAmount: d(20000), netAmount: d(180000), collaborator: {} };
    const issuedAt = new Date('2026-11-29T00:00:00+07:00');
    const findMany = jest.fn().mockResolvedValue([
      { ...row, id: 'taxed' },
      { ...row, id: 'no-tax', taxAmount: d(0) },
      { ...row, id: 'legacy', bankRefCode: 'SBX-demo' },
    ]);
    const certificates = jest.fn().mockResolvedValue([
      { payoutId: 'taxed', issuer: 'Kế toán', certificateNumber: 'CT-01', issuedAt },
    ]);
    const service = new FinanceReportService({ payoutRequest: { findMany }, payoutTaxCertificate: { findMany: certificates } } as any);
    const report = await service.monthlyTax('2026-11', true);
    expect(certificates).toHaveBeenCalledWith({
      where: { payoutId: { in: ['taxed'] } },
      select: { payoutId: true, issuer: true, certificateNumber: true, issuedAt: true },
    });
    expect(report.items).toMatchObject([
      { id: 'taxed', certificate: { issuer: 'Kế toán', certificateNumber: 'CT-01', issuedAt } },
      { id: 'no-tax', certificate: null },
    ]);
  });

  it('compares only monthly movements, including reservations spanning months', async () => {
    const tx = {
      customerWithdrawal: { aggregate: jest.fn().mockResolvedValue({ _sum: { amount: d(0) } }) },
      financialLedger: { groupBy: jest.fn().mockResolvedValue([{ balanceBucket: 'AVAILABLE', _sum: { amount: d(200000) } }]) },
      financePosting: { findMany: jest.fn().mockResolvedValue([
        { debitAccount: 'PAYOUT_RESERVED', creditAccount: 'PARTNER_EARNINGS_PAYABLE', amount: d(200000) },
        { debitAccount: 'PAYOUT_RESERVED', creditAccount: 'BIDV_SANDBOX_BANK', amount: d(500000) },
      ]) },
      payoutRequest: {
        aggregate: jest.fn().mockResolvedValueOnce({ _sum: { amount: d(0) } }).mockResolvedValueOnce({ _sum: { amount: d(700000) } }),
        findMany: jest.fn().mockResolvedValue([{ transferProvider: 'BIDV_SANDBOX', netAmount: d(500000), taxAmount: d(0) }]),
      },
    };
    const report = await new FinanceReportService({ $transaction: (fn: any) => fn(tx) } as any).reconcileLedger('2026-11');
    expect(report).toMatchObject({ yearMonth: '2026-11', basis: 'MONTHLY_MOVEMENT', balanced: true });
    expect(report.items.find(row => row.account === 'PAYOUT_RESERVED')).toMatchObject({ walletAmount: '-700000.00', difference: '0.00' });
    const period = tx.financialLedger.groupBy.mock.calls[0][0].where.createdAt;
    expect(period.gte.toISOString()).toBe('2026-10-31T17:00:00.000Z');
    expect(period.lt.toISOString()).toBe('2026-11-30T17:00:00.000Z');
  });

  it('rejects an invalid month', async () => {
    await expect(new FinanceReportService({} as any).reconcileLedger('2026-13')).rejects.toThrow();
  });

  it('includes customer withdrawals in bank outflows and excludes top-up receipts', async () => {
    const tx = {
      financialLedger: { groupBy: jest.fn().mockResolvedValue([]) },
      financePosting: { findMany: jest.fn().mockResolvedValue([
        { referenceType: 'CUSTOMER_WITHDRAWAL', debitAccount: 'CUSTOMER_WITHDRAWAL_RESERVED', creditAccount: 'CORPORATE_BANK', amount: d(200000) },
        { referenceType: 'TOPUP_PAYOS', debitAccount: 'CORPORATE_BANK', creditAccount: 'CUSTOMER_FUNDS', amount: d(700000) },
      ]) },
      payoutRequest: { aggregate: jest.fn().mockResolvedValue({ _sum: { amount: d(0) } }), findMany: jest.fn().mockResolvedValue([]) },
      customerWithdrawal: { aggregate: jest.fn().mockResolvedValue({ _sum: { amount: d(200000) } }) },
    };
    const report = await new FinanceReportService({ $transaction: (fn: any) => fn(tx) } as any).reconcileLedger('2026-11');
    expect(report.items.find(row => row.account === 'CORPORATE_BANK')).toMatchObject({ walletAmount: '200000.00', bookAmount: '200000.00', difference: '0.00' });
  });

  it('combines legacy fee postings and new revenue postings without rewriting history', async () => {
    const tx = {
      financialLedger: { groupBy: jest.fn().mockResolvedValue([]) },
      financePosting: { findMany: jest.fn().mockResolvedValue([
        { referenceType: 'PAYOUT_REQUEST', debitAccount: 'PAYOUT_RESERVED', creditAccount: 'PIT_TAX_PAYABLE', amount: d(20000) },
        { referenceType: 'PAYOUT_REQUEST', debitAccount: 'PAYOUT_RESERVED', creditAccount: 'OPERATING_FEE_REVENUE', amount: d(30000) },
        { referenceType: 'PAYOUT_SANDBOX', debitAccount: 'PAYOUT_RESERVED', creditAccount: 'SANDBOX_OPERATING_FEE', amount: d(10000) },
      ]) },
      payoutRequest: { aggregate: jest.fn().mockResolvedValue({ _sum: { amount: d(0) } }), findMany: jest.fn().mockResolvedValue([
        { transferProvider: 'GATEWAY', netAmount: d(450000), taxAmount: d(50000) },
        { transferProvider: 'BIDV_SANDBOX', netAmount: d(90000), taxAmount: d(10000) },
      ]) },
      customerWithdrawal: { aggregate: jest.fn().mockResolvedValue({ _sum: { amount: d(0) } }) },
    };
    const report = await new FinanceReportService({ $transaction: (fn: any) => fn(tx) } as any).reconcileLedger('2026-12');
    expect(report.items.find(row => row.account === 'OPERATING_FEE_REVENUE')).toMatchObject({ walletAmount: '50000.00', bookAmount: '50000.00', difference: '0.00' });
    expect(report.items.find(row => row.account === 'SANDBOX_OPERATING_FEE')).toMatchObject({ walletAmount: '10000.00', bookAmount: '10000.00', difference: '0.00' });
  });

  it('validates detail account and pagination before accessing data', async () => {
    const service = new FinanceReportService({} as any);
    await expect(service.reconciliationDetails('2026-11', 'UNKNOWN')).rejects.toThrow();
    await expect(service.reconciliationDetails('2026-11', 'CORPORATE_BANK', 0)).rejects.toThrow();
  });
});
