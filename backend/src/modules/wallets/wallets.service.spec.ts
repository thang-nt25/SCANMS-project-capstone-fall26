import { Prisma } from '@prisma/client';
import { WalletBalanceInvariantError, WalletsService } from './wallets.service';
import { BadRequestException } from '@nestjs/common';
import { FinancialLedgerService } from './financial-ledger.service';
import type { LedgerReference } from './financial-ledger.service';

describe('WalletsService', () => {
  const collaboratorId = '28b2b124-12d2-47f8-881f-c3107ee71084';
  const reference: LedgerReference = {
    id: 'b5d7ff87-8a59-49c8-a2c9-3d540d51d449',
    type: 'COMMISSION',
  };

  function createTransaction(pending: string, available: string) {
    let walletUpdateInput: unknown;
    const wallet = {
      id: 'wallet-id',
      collaboratorId,
      pendingBalance: new Prisma.Decimal(pending),
      availableBalance: new Prisma.Decimal(available),
      shoppingBalance: new Prisma.Decimal(0),
      conditionalDealEscrowBalance: new Prisma.Decimal(10000),
      version: 1,
    };
    return {
      wallet,
      tx: {
        auditLog: { create: jest.fn().mockResolvedValue({}) },
        financePosting: { create: jest.fn().mockResolvedValue({}) },
        storeWallet: { findMany: jest.fn().mockResolvedValue([]) },
        financialLedger: {
          create: jest.fn().mockResolvedValue({ id: 'ledger-id' }),
        },
        wallet: {
          upsert: jest.fn().mockResolvedValue(wallet),
          findUniqueOrThrow: jest.fn().mockResolvedValue(wallet),
          update: jest.fn((input: unknown) => {
            walletUpdateInput = input;
            return Promise.resolve(wallet);
          }),
        },
        $queryRaw: jest.fn((query: Prisma.Sql) => {
          void query;
          return Promise.resolve([{ id: wallet.id }]);
        }),
      },
      getWalletUpdateInput: () => walletUpdateInput,
    };
  }

  it('records actual held Deal balances separately without crediting available or pending money', async () => {
    const { tx, getWalletUpdateInput } = createTransaction('25000', '30000');
    await new WalletsService(new FinancialLedgerService()).creditConditionalDealEscrow(tx as unknown as Prisma.TransactionClient, collaboratorId, new Prisma.Decimal(15000), reference);
    expect(getWalletUpdateInput()).toMatchObject({ data: { conditionalDealEscrowBalance: { increment: new Prisma.Decimal(15000) } } });
    expect(tx.auditLog.create).toHaveBeenCalledWith({ data: { userId: collaboratorId, action: 'CONDITIONAL_DEAL_MOVEMENT', details: {
      commissionId: reference.id, kind: 'HELD', amount: '15000.00', balanceBefore: '10000.00', balanceAfter: '25000.00', balanceBucket: 'CONDITIONAL_DEAL',
    } } });
    expect(tx.financialLedger.create).not.toHaveBeenCalled();
    expect(tx.$queryRaw).toHaveBeenCalled();
  });

  it.each(['release', 'forfeit'])('records %s from the held bucket without inventing a larger debit', async kind => {
    const { tx } = createTransaction('25000', '30000');
    const service = new WalletsService(new FinancialLedgerService());
    if (kind === 'release') await service.releaseConditionalDealBonus(tx as unknown as Prisma.TransactionClient, collaboratorId, new Prisma.Decimal(15000), reference);
    else await service.forfeitConditionalDealBonus(tx as unknown as Prisma.TransactionClient, collaboratorId, new Prisma.Decimal(15000), reference);
    expect(tx.auditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: 'CONDITIONAL_DEAL_MOVEMENT', details: expect.objectContaining({
      kind: kind === 'release' ? 'RELEASED' : 'FORFEITED', amount: '-10000.00', balanceBefore: '10000.00', balanceAfter: '0.00',
    }) }) });
  });

  it('reserves only shopping funds for a Customer withdrawal under a row lock', async () => {
    const { tx, wallet, getWalletUpdateInput } = createTransaction('800000', '900000');
    wallet.shoppingBalance = new Prisma.Decimal(300000);
    await new WalletsService(new FinancialLedgerService()).reserveCustomerWithdrawal(tx as unknown as Prisma.TransactionClient, collaboratorId, new Prisma.Decimal(200000), reference.id);
    const update = getWalletUpdateInput() as { data: { shoppingBalance: Prisma.Decimal; availableBalance?: Prisma.Decimal; pendingBalance?: Prisma.Decimal } };
    expect(update.data.shoppingBalance.toString()).toBe('100000');
    expect(update.data.availableBalance).toBeUndefined();
    expect(update.data.pendingBalance).toBeUndefined();
    expect(tx.$queryRaw).toHaveBeenCalled();
    expect(tx.financePosting.create).toHaveBeenCalledWith({ data: expect.objectContaining({ debitAccount: 'CUSTOMER_FUNDS', creditAccount: 'CUSTOMER_WITHDRAWAL_RESERVED' }) });
  });

  it('cannot withdraw KOL earnings when the shopping balance is insufficient', async () => {
    const { tx } = createTransaction('800000', '900000');
    await expect(new WalletsService(new FinancialLedgerService()).reserveCustomerWithdrawal(tx as unknown as Prisma.TransactionClient, collaboratorId, new Prisma.Decimal(200000), reference.id)).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.wallet.update).not.toHaveBeenCalled();
  });

  it.each([undefined, 'sora'])('blocks inconsistent balances before debiting with store scope %s', async storeId => {
    const { tx } = createTransaction('0', '1580000');
    tx.storeWallet.findMany.mockResolvedValueOnce([{
      storeId: 'sora', availableBalance: new Prisma.Decimal(504000), pendingBalance: new Prisma.Decimal(744000),
    }] as never);
    await expect(new WalletsService(new FinancialLedgerService()).debitAvailableBalanceForWithdrawal(
      tx as unknown as Prisma.TransactionClient, collaboratorId, new Prisma.Decimal(200000), reference, storeId,
    )).rejects.toThrow('Số dư tổng và phân bổ gian hàng chưa khớp');
    expect(tx.wallet.update).not.toHaveBeenCalled();
    expect(tx.financialLedger.create).not.toHaveBeenCalled();
  });

  it('moves a mature commission from pending to available under a row lock', async () => {
    const service = new WalletsService(new FinancialLedgerService());
    const { tx, getWalletUpdateInput } = createTransaction('500000', '100000');

    await service.releasePendingBalance(
      tx as unknown as Prisma.TransactionClient,
      collaboratorId,
      new Prisma.Decimal('150000'),
      reference,
    );

    expect(tx.$queryRaw).toHaveBeenCalledTimes(1);
    const update = getWalletUpdateInput() as {
      data: {
        pendingBalance: Prisma.Decimal;
        availableBalance: Prisma.Decimal;
        version: { increment: number };
      };
    };
    expect(update.data.pendingBalance.toString()).toBe('350000');
    expect(update.data.availableBalance.toString()).toBe('250000');
    expect(update.data.version).toEqual({ increment: 1 });
  });

  it('rejects a pending balance mismatch without updating the wallet', async () => {
    const service = new WalletsService(new FinancialLedgerService());
    const { tx } = createTransaction('10000', '100000');

    await expect(
      service.reversePendingBalance(
        tx as unknown as Prisma.TransactionClient,
        collaboratorId,
        new Prisma.Decimal('15000'),
        reference,
      ),
    ).rejects.toBeInstanceOf(WalletBalanceInvariantError);
    expect(tx.wallet.update).not.toHaveBeenCalled();
  });

  it('records approved clawback debt when available funds were already used', async () => {
    const service = new WalletsService(new FinancialLedgerService());
    const { tx, getWalletUpdateInput } = createTransaction('0', '50000');

    await service.reverseAvailableBalance(
      tx as unknown as Prisma.TransactionClient,
      collaboratorId,
      new Prisma.Decimal('75000'),
      reference,
    );

    const update = getWalletUpdateInput() as {
      data: { availableBalance: Prisma.Decimal };
    };
    expect(update.data.availableBalance.toString()).toBe('-25000');
  });

  it('locks before reading the balance and debits exact decimal money', async () => {
    const { tx, getWalletUpdateInput } = createTransaction(
      '500000',
      '300000.31',
    );
    await new WalletsService(
      new FinancialLedgerService(),
    ).debitAvailableBalanceForWithdrawal(
      tx as unknown as Prisma.TransactionClient,
      collaboratorId,
      new Prisma.Decimal('200000.10'),
      reference,
    );
    const sql = tx.$queryRaw.mock.calls[0][0];
    expect(sql.sql).toContain('FOR UPDATE');
    expect(sql.values).toEqual([collaboratorId]);
    expect(tx.$queryRaw.mock.invocationCallOrder[0]).toBeLessThan(
      tx.wallet.findUniqueOrThrow.mock.invocationCallOrder[0],
    );
    const update = getWalletUpdateInput() as {
      data: {
        availableBalance: Prisma.Decimal;
        pendingBalance?: Prisma.Decimal;
      };
    };
    expect(update.data.availableBalance.toFixed(2)).toBe('100000.21');
    expect(update.data.pendingBalance).toBeUndefined();
  });

  it('allows withdrawing the exact available balance without going negative', async () => {
    const { tx, getWalletUpdateInput } = createTransaction('0', '200000');
    await new WalletsService(
      new FinancialLedgerService(),
    ).debitAvailableBalanceForWithdrawal(
      tx as unknown as Prisma.TransactionClient,
      collaboratorId,
      new Prisma.Decimal('200000'),
      reference,
    );
    const update = getWalletUpdateInput() as {
      data: { availableBalance: Prisma.Decimal };
    };
    expect(update.data.availableBalance.toFixed(2)).toBe('0.00');
  });

  it.each(['100000', '0', '-25000'])(
    'blocks insufficient or clawback-debt balance %s without an update',
    async (available) => {
      const { tx } = createTransaction('1000000', available);
      await expect(
        new WalletsService(
          new FinancialLedgerService(),
        ).debitAvailableBalanceForWithdrawal(
          tx as unknown as Prisma.TransactionClient,
          collaboratorId,
          new Prisma.Decimal('200000'),
          reference,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(tx.wallet.update).not.toHaveBeenCalled();
    },
  );

  it.each(['0', '-1', 'NaN', 'Infinity', '0.001', '10000000000000'])(
    'rejects invalid monetary amount %s before touching the wallet',
    async (amount) => {
      const { tx } = createTransaction('0', '500000');
      await expect(
        new WalletsService(
          new FinancialLedgerService(),
        ).debitAvailableBalanceForWithdrawal(
          tx as unknown as Prisma.TransactionClient,
          collaboratorId,
          new Prisma.Decimal(amount),
          reference,
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(tx.$queryRaw).not.toHaveBeenCalled();
      expect(tx.wallet.update).not.toHaveBeenCalled();
    },
  );
});
