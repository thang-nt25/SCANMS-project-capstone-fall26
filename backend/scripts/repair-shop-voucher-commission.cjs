// Explicit one-order correction of shop voucher deductions. Dry run by default.
// No Nest bootstrap, scheduler, bank transfer or premature escrow release.
require('dotenv').config({ quiet: true });
require('reflect-metadata');
require('ts-node').register({ transpileOnly: true });
const assert = require('node:assert/strict');
const { Prisma } = require('@prisma/client');
const { PrismaService } = require('../src/core/database/prisma.service');
const { FinancialLedgerService } = require('../src/modules/wallets/financial-ledger.service');
const { WalletsService } = require('../src/modules/wallets/wallets.service');
const orderCode = 'DH-2026-E30AB55A';
const commissionId = '86bfd0d0-0694-4394-a683-0a3bbe1353f7';
const eventId = '19711fc4-b7c9-439d-8edb-a1b427463f05';
async function main() {
  const db = new PrismaService();
  const wallets = new WalletsService(new FinancialLedgerService(), db);
  let preview;
  try {
    const result = await db.$transaction(async tx => {
      const seed = await tx.commission.findUniqueOrThrow({ where: { id: commissionId } });
      await tx.$queryRaw`SELECT id FROM orders WHERE id=${seed.orderId}::uuid FOR UPDATE`;
      await tx.$queryRaw`SELECT id FROM commissions WHERE id=${commissionId}::uuid FOR UPDATE`;
      const c = await tx.commission.findUniqueOrThrow({ where: { id: commissionId } });
      const order = await tx.order.findUniqueOrThrow({ where: { id: c.orderId }, include: { orderItems: true, coupon: true, returnRequests: { include: { dispute: true } } } });
      const wallet = await tx.wallet.findUniqueOrThrow({ where: { collaboratorId: c.collaboratorId } });
      await tx.$queryRaw`SELECT id FROM wallets WHERE id=${wallet.id}::uuid FOR UPDATE`;
      const prior = await tx.auditLog.findUnique({ where: { eventId } });
      if (prior) return { alreadyApplied: true, auditId: prior.id };
      const before = await tx.wallet.findUniqueOrThrow({ where: { id: wallet.id } });
      const storeBefore = await tx.storeWallet.findUniqueOrThrow({ where: { walletId_storeId: { walletId: wallet.id, storeId: order.storeId } } });
      assert.equal(order.externalOrderSn, orderCode);
      assert.equal(c.status, 'PENDING');
      assert.equal(c.dealBonusStatus, 'PENDING_KPI');
      assert.equal(c.storeWalletTracked, true);
      assert.equal(order.status, 'COMPLETED');
      assert(order.refundedAmount.eq(0));
      assert(order.returnRequests.every(r => ['CLOSED', 'EXPIRED', 'COMPLETED', 'SHOP_REJECTED', 'INSPECTION_REJECTED'].includes(r.status) && r.dispute?.status !== 'OPEN'));
      assert.equal(order.coupon.fundingSource, 'SHOP_FUNDED');
      assert(order.coupon.shopFundingRate.eq(100));
      assert(order.couponDiscountAmount.eq(30000));
      assert(c.baseCommissionAmount.eq(36000));
      assert(c.dealBonusAmount.eq(3600));
      assert(c.commissionAmount.eq(39600));
      assert(c.baseCommissionRate.eq(10));
      assert(c.dealBonusRate.eq(1));
      assert.equal(order.orderItems.length, 1);
      const line = order.orderItems[0];
      assert.equal(line.quantity, 1);
      assert(line.unitPrice.eq(390000));
      assert(line.appliedCommissionRate.eq(11));
      assert(line.calculatedCommissionAmount.eq(39600));
      const baseDelta = new Prisma.Decimal(3000);
      const dealDelta = new Prisma.Decimal(300);
      await wallets.creditPendingBalance(tx, c.collaboratorId, baseDelta,
        { id: eventId, type: 'VOUCHER_COMMISSION_FIX' }, order.storeId);
      await wallets.creditConditionalDealEscrow(tx, c.collaboratorId, dealDelta);
      await tx.orderItem.update({ where: { id: line.id }, data: { calculatedCommissionAmount: 42900 } });
      await tx.commission.update({ where: { id: c.id }, data: {
        baseCommissionAmount: 39000, dealBonusAmount: 3900, commissionAmount: 42900,
      } });
      const notice = await tx.notification.create({ data: {
        userId: c.collaboratorId, type: 'COMMISSION_ADJUSTED', title: 'Đã điều chỉnh thù lao theo voucher shop',
        message: `Đơn ${orderCode}: voucher 30.000đ do shop tài trợ. Thù lao tính trên 390.000đ trước voucher: 39.000đ tiêu chuẩn chờ đối soát và 3.900đ chênh lệch Deal chờ KPI. Đã bổ sung 3.000đ vào giỏ chờ và 300đ vào phần Deal đang giữ; chưa cộng vào số dư khả dụng.`,
        data: { orderId: order.id, externalOrderSn: orderCode, commissionId: c.id,
          standardDelta: '3000.00', dealDelta: '300.00', url: '/collaborator/wallet' },
      } });
      const after = await tx.wallet.findUniqueOrThrow({ where: { id: wallet.id } });
      const storeAfter = await tx.storeWallet.findUniqueOrThrow({ where: { id: storeBefore.id } });
      assert(after.pendingBalance.eq(before.pendingBalance.plus(baseDelta)));
      assert(storeAfter.pendingBalance.eq(storeBefore.pendingBalance.plus(baseDelta)));
      assert(after.conditionalDealEscrowBalance.eq(before.conditionalDealEscrowBalance.plus(dealDelta)));
      assert(after.availableBalance.eq(before.availableBalance));
      assert(after.shoppingBalance.eq(before.shoppingBalance));
      const audit = await tx.auditLog.create({ data: { eventId, action: 'SHOP_VOUCHER_COMMISSION_FIX_V1', details: {
        requestedBy: 'Workspace owner: shop funds voucher; preserve KOL pay on goods before voucher', orderCode,
        commissionBefore: c, orderItemBefore: line, couponFundingSource: order.coupon.fundingSource,
        policy: 'GOODS_BEFORE_SHOP_VOUCHER_V1', baseDelta: '3000.00', dealDelta: '300.00',
        before, after, storeBefore, storeAfter, notificationId: notice.id,
      } } });
      preview = { auditId: audit.id, orderCode, standard: '39000.00', deal: '3900.00',
        availableBalance: after.availableBalance.toFixed(2), pendingBalance: after.pendingBalance.toFixed(2),
        conditionalDealEscrowBalance: after.conditionalDealEscrowBalance.toFixed(2), notification: notice.message };
      if (!process.argv.includes('--apply')) throw new Error('DRY_RUN_ROLLBACK');
      return preview;
    }, { timeout: 45000 });
    console.log(JSON.stringify({ committed: true, ...result }, null, 2));
  } catch (e) {
    if (e.message !== 'DRY_RUN_ROLLBACK') throw e;
    console.log(JSON.stringify({ committed: false, verifiedAndRolledBack: true, ...preview }, null, 2));
  } finally { await db.onModuleDestroy(); }
}
main().catch(e => { console.error(e.message); process.exitCode = 1; });
