// Narrow, evidence-checked repair. Defaults to rollback; --apply is explicit.
// Never boots Nest or schedulers, rewrites old ledger rows, or credits Deal income.
require('dotenv').config({ quiet: true });
require('reflect-metadata');
require('ts-node').register({ transpileOnly: true });
const assert = require('node:assert/strict');
const { Prisma } = require('@prisma/client');
const { PrismaService } = require('../src/core/database/prisma.service');
const { FinancialLedgerService } = require('../src/modules/wallets/financial-ledger.service');
const { WalletsService } = require('../src/modules/wallets/wallets.service');
const { CommissionsService } = require('../src/modules/commissions/commissions.service');
const { postFinance } = require('../src/modules/payouts/finance-posting');
const userId = 'ccaa1895-81bf-4219-b9bc-965f69140d42';
const walletId = '30e30ec9-1669-4561-b8bf-ef1224cdc44e';
const storeId = 'c697107c-3b51-479d-811f-ee0ec0f1aaf4';
const targetId = 'e482e95b-736c-4d43-8779-85b8442f16a5';
const eventId = '807c136a-e17b-4f92-969a-48428fb97dd9';
const sources = [
  { id: '023ae06f-51dc-4ecc-9b6f-f684e3ca87f8', ledgerId: 'f0e220f1-dd00-42d8-a1d0-a830b37544bc', base: '19800', total: '32400', delta: '12600' },
  { id: '786aa4da-960b-4fcc-b9bf-fe3a4d5629a5', ledgerId: 'e98987d9-9802-43a9-a156-c5599918ddb8', base: '102300', total: '148800', delta: '46500' },
];
async function main() {
  const db = new PrismaService();
  const ledger = new FinancialLedgerService();
  const wallets = new WalletsService(ledger, db);
  const commissions = new CommissionsService(db, null, wallets);
  let preview;
  try {
    const result = await db.$transaction(async tx => {
      // Match the regular release lock order, and serialize repeat repairs.
      const target = await tx.commission.findUniqueOrThrow({ where: { id: targetId } });
      await tx.$queryRaw`SELECT id FROM orders WHERE id=${target.orderId}::uuid FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM commissions WHERE id=${targetId}::uuid FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM wallets WHERE id=${walletId}::uuid FOR UPDATE`;
      const prior = await tx.auditLog.findUnique({ where: { eventId } });
      if (prior) return { alreadyApplied: true, auditId: prior.id };
      const before = await tx.wallet.findUniqueOrThrow({ where: { id: walletId } });
      const storeBefore = await tx.storeWallet.findUniqueOrThrow({ where: { walletId_storeId: { walletId, storeId } } });
      assert.equal(before.collaboratorId, userId);
      assert.equal(before.pendingBalance.toFixed(2), '14600.00');
      assert.equal(before.availableBalance.toFixed(2), '330501.00');
      assert.equal(storeBefore.pendingBalance.toFixed(2), '14600.00');
      assert.equal(storeBefore.availableBalance.toFixed(2), '330501.00');
      const expected = await tx.commission.aggregate({ where: { collaboratorId: userId, status: 'PENDING' }, _sum: { baseCommissionAmount: true } });
      assert.equal(expected._sum.baseCommissionAmount.toFixed(2), '73700.00');
      const entries = [];
      let pending = before.pendingBalance;
      for (const source of sources) {
        const c = await tx.commission.findUniqueOrThrow({ where: { id: source.id } });
        const old = await tx.financialLedger.findUniqueOrThrow({ where: { id: source.ledgerId } });
        assert.equal(c.collaboratorId, userId);
        assert.equal(c.status, 'REVERSED');
        assert(c.baseCommissionAmount.eq(source.base));
        assert(c.dealBonusAmount.eq(source.delta));
        assert.equal(old.referenceId, c.id);
        assert.equal(old.referenceType, 'COMMISSION');
        assert.equal(old.walletId, walletId);
        assert.equal(old.storeId, storeId);
        assert.equal(old.balanceBucket, 'PENDING');
        assert.equal(old.transactionType, 'REVERSAL');
        assert(old.amount.eq(new Prisma.Decimal(source.total).negated()));
        const credits = await tx.financialLedger.aggregate({ where: { referenceId: c.id, walletId, balanceBucket: 'PENDING', transactionType: 'COMMISSION_PENDING' }, _sum: { amount: true } });
        assert(credits._sum.amount.eq(source.base));
        const amount = new Prisma.Decimal(source.delta);
        const after = pending.plus(amount);
        const entry = await ledger.appendEntry(tx, walletId, { id: old.id, type: 'ESCROW_REVERSAL_FIX' },
          { bucket: 'PENDING', transactionType: 'REVERSAL', amount, balanceBefore: pending, balanceAfter: after },
          { storeId, storeBalanceBefore: pending, storeBalanceAfter: after });
        await postFinance(tx, entry.id, 'REVERSAL_CORRECTION', 'AFFILIATE_MARKETING_EXPENSE', 'AFFILIATE_ESCROW', amount, 'ESCROW_REVERSAL_FIX');
        entries.push({ originalLedgerId: old.id, correctionLedgerId: entry.id, amount: amount.toFixed(2) });
        pending = after;
      }
      await tx.wallet.update({ where: { id: walletId }, data: { pendingBalance: pending, version: { increment: 1 } } });
      await tx.storeWallet.update({ where: { id: storeBefore.id }, data: { pendingBalance: pending, version: { increment: 1 } } });
      assert.equal(await commissions.approveMatureCommissionInTransaction(tx, targetId), true);
      // Repeating the normal release must neither credit nor notify again.
      assert.equal(await commissions.approveMatureCommissionInTransaction(tx, targetId), false);
      const after = await tx.wallet.findUniqueOrThrow({ where: { id: walletId } });
      const storeAfter = await tx.storeWallet.findUniqueOrThrow({ where: { id: storeBefore.id } });
      assert.equal(after.availableBalance.toFixed(2), '373401.00');
      assert.equal(after.pendingBalance.toFixed(2), '30800.00');
      assert(after.conditionalDealEscrowBalance.eq(before.conditionalDealEscrowBalance));
      assert(after.shoppingBalance.eq(before.shoppingBalance));
      assert(storeAfter.availableBalance.eq(after.availableBalance));
      assert(storeAfter.pendingBalance.eq(after.pendingBalance));
      const notices = await tx.notification.findMany({ where: { userId, type: 'COMMISSION_APPROVED', data: { path: ['commissionId'], equals: targetId } } });
      assert.equal(notices.length, 1);
      const audit = await tx.auditLog.create({ data: { eventId, action: 'REPAIR_PENDING_REVERSAL_V1', details: {
        requestedBy: 'Workspace owner requested evidenced correction and release', collaboratorId: userId, walletId, storeId,
        targetCommissionId: targetId, correctionAmount: '59100.00', releaseAmount: '42900.00',
        entries, before, after, storeBefore, storeAfter, notificationId: notices[0].id,
      } } });
      preview = { auditId: audit.id, availableBalance: after.availableBalance.toFixed(2), pendingBalance: after.pendingBalance.toFixed(2), notification: notices[0].message, entries };
      if (!process.argv.includes('--apply')) throw new Error('DRY_RUN_ROLLBACK');
      return preview;
    }, { timeout: 45000 });
    console.log(JSON.stringify({ committed: true, ...result }, null, 2));
  } catch (error) {
    if (error.message !== 'DRY_RUN_ROLLBACK') throw error;
    console.log(JSON.stringify({ committed: false, verifiedAndRolledBack: true, ...preview }, null, 2));
  } finally { await db.onModuleDestroy(); }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
