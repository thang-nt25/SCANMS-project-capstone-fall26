import { Prisma } from '@prisma/client';
import { changeKolFee, kolFee } from './kol-fee';
import { PayoutTaxService } from './payout-tax.service';

describe('KOL withdrawal fee', () => {
  const tx = {
    auditLog: { findFirst: jest.fn(), create: jest.fn() },
    $queryRaw: jest.fn(), $executeRaw: jest.fn(),
  };
  const db = tx as unknown as Prisma.TransactionClient;
  beforeEach(() => jest.resetAllMocks());

  it('does not broadcast unchanged fees or overwrite another update', async () => {
    await changeKolFee(db, 'admin', { expectedBasisPoints: 1000, basisPoints: 1000 });
    await expect(changeKolFee(db, 'admin', { expectedBasisPoints: 800, basisPoints: 900 }))
      .rejects.toMatchObject({ status: 409 });
    expect(tx.auditLog.create).not.toHaveBeenCalled();
    expect(tx.$executeRaw).not.toHaveBeenCalled();
  });

  it('records the change and prepares one notification per active KOL', async () => {
    await changeKolFee(db, 'admin', { expectedBasisPoints: 1000, basisPoints: 825 });
    const data = tx.auditLog.create.mock.calls[0][0].data;
    expect(data.details).toEqual({ previousBasisPoints: 1000, basisPoints: 825 });
    expect(tx.$executeRaw).toHaveBeenCalledTimes(1);
    const [sql, message, payload] = tx.$executeRaw.mock.calls[0];
    expect(sql.join('')).toContain("role = 'COLLABORATOR' AND is_active AND NOT is_deleted");
    expect(message).toContain('10% sang 8,25%');
    expect(JSON.parse(payload).actionUrl).toBe('/collaborator/wallet');
    tx.auditLog.findFirst.mockResolvedValue({ details: data.details });
    const snapshot = await kolFee(db);
    tx.auditLog.findFirst.mockResolvedValue({ details: { basisPoints: 0 } });
    expect((await kolFee(db)).rate).toBe('0.0000');
    expect(new PayoutTaxService().calculateSnapshot(new Prisma.Decimal(200000), snapshot)
      .netAmount.toFixed(2)).toBe('183500.00');
  });
});
