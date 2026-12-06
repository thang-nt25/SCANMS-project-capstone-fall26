// One verified historical correction; reruns are idempotent. Dry run by default.
require('dotenv').config({ quiet: true });
require('reflect-metadata');
require('ts-node').register({ transpileOnly: true });
const assert = require('node:assert/strict');
const { Prisma } = require('@prisma/client');
const { PrismaService } = require('../src/core/database/prisma.service');
const { FinancialLedgerService } = require('../src/modules/wallets/financial-ledger.service');
const { WalletsService } = require('../src/modules/wallets/wallets.service');
const orderCode = 'DH-2026-F480B160';
const eventId = '627b80f0-a68f-45b9-90a3-d289b542a065';
const db = new PrismaService();
const wallets = new WalletsService(new FinancialLedgerService(), db);
let preview;
(async () => {
 try {
  const result = await db.$transaction(async tx => {
   const seed = await tx.order.findFirstOrThrow({where:{externalOrderSn:orderCode}});
   await tx.$queryRaw`SELECT id FROM orders WHERE id=${seed.id}::uuid FOR UPDATE`;
   const order = await tx.order.findUniqueOrThrow({where:{id:seed.id},include:{orderItems:true,coupon:true,returnRequests:{include:{dispute:true}}}});
   const c = await tx.commission.findFirstOrThrow({where:{orderId:order.id}});
   await tx.$queryRaw`SELECT id FROM commissions WHERE id=${c.id}::uuid FOR UPDATE`;
   const prior = await tx.auditLog.findUnique({where:{eventId}});
   if(prior) return {alreadyApplied:true,auditId:prior.id};
   assert.equal(order.status,'COMPLETED'); assert(order.refundedAmount.eq(0));
   assert(order.returnRequests.every(r=>['COMPLETED','CLOSED','EXPIRED'].includes(r.status)&&r.dispute?.status!=='OPEN'));
   assert.equal(order.coupon?.fundingSource,'SHOP_FUNDED'); assert(order.coupon.shopFundingRate.eq(100));
   assert(order.couponDiscountAmount.eq(30000)); assert.equal(c.status,'PENDING'); assert(c.storeWalletTracked);
   assert.equal(c.dealBonusStatus,'NONE'); assert(c.dealBonusAmount.eq(0)); assert(c.dealBonusRate.eq(0));
   assert(c.baseCommissionRate.eq(10)); assert(c.baseCommissionAmount.eq(39000)); assert(c.commissionAmount.eq(39000));
   assert.equal(order.orderItems.length,1); const line=order.orderItems[0];
   assert.equal(line.quantity,1); assert(line.unitPrice.eq(420000)); assert(line.appliedCommissionRate.eq(10)); assert(line.calculatedCommissionAmount.eq(39000));
   const delta=new Prisma.Decimal(3000);
   const wallet=await tx.wallet.findUniqueOrThrow({where:{collaboratorId:c.collaboratorId}});
   await tx.$queryRaw`SELECT id FROM wallets WHERE id=${wallet.id}::uuid FOR UPDATE`;
   const before=await tx.wallet.findUniqueOrThrow({where:{id:wallet.id}});
   const storeBefore=await tx.storeWallet.findUniqueOrThrow({where:{walletId_storeId:{walletId:wallet.id,storeId:order.storeId}}});
   await wallets.creditPendingBalance(tx,c.collaboratorId,delta,{id:eventId,type:'VOUCHER_COMMISSION_FIX'},order.storeId);
   await tx.commission.update({where:{id:c.id},data:{baseCommissionAmount:42000,commissionAmount:42000}});
   await tx.orderItem.update({where:{id:line.id},data:{calculatedCommissionAmount:42000}});
   const after=await tx.wallet.findUniqueOrThrow({where:{id:wallet.id}});
   const storeAfter=await tx.storeWallet.findUniqueOrThrow({where:{id:storeBefore.id}});
   assert(after.pendingBalance.eq(before.pendingBalance.plus(delta))); assert(storeAfter.pendingBalance.eq(storeBefore.pendingBalance.plus(delta)));
   for(const key of ['availableBalance','shoppingBalance','conditionalDealEscrowBalance']) assert(after[key].eq(before[key]));
   const audit=await tx.auditLog.create({data:{eventId,action:'SHOP_VOUCHER_COMMISSION_FIX_V1',details:{orderCode,policy:'GOODS_BEFORE_SHOP_VOUCHER_V1',commissionBefore:c,orderItemBefore:line,baseDelta:'3000.00',dealDelta:'0.00',before,after,storeBefore,storeAfter}}});
   preview={orderCode,auditId:audit.id,standard:'42000.00',baseDelta:'3000.00',pendingBefore:before.pendingBalance.toFixed(2),pendingAfter:after.pendingBalance.toFixed(2),availableUnchanged:true,dealUnchanged:true};
   if(!process.argv.includes('--apply'))throw new Error('DRY_RUN_ROLLBACK');
   return preview;
  },{timeout:45000});
  console.log(JSON.stringify({committed:true,...result}));
 }catch(e){if(e.message!=='DRY_RUN_ROLLBACK')throw e;console.log(JSON.stringify({committed:false,verifiedAndRolledBack:true,...preview}));}
})().catch(e=>{console.error(e.message);process.exitCode=1}).finally(()=>db.onModuleDestroy());
