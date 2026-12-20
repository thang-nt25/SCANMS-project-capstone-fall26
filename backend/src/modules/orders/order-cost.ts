import { Prisma } from '@prisma/client';

/** Snapshot only fully priced orders. Manual entries always take precedence. */
export async function snapshotOrderCost(tx: Prisma.TransactionClient, orderId: string, storeId: string) {
  const items = await tx.orderItem.findMany({ where: { orderId }, select: { id: true, productId: true, quantity: true } });
  if (!items.length) return;
  const prices = await tx.productUnitCost.findMany({
    where: { storeId, productId: { in: items.map(item => item.productId) } },
    orderBy: { recordedAt: 'desc' },
  });
  const byId = new Map(prices.map(price => [price.productId, price]));
  let amount = new Prisma.Decimal(0);
  const lines: Prisma.InputJsonObject[] = [];
  for (const item of items) {
    const price = byId.get(item.productId);
    if (!price || item.quantity <= 0) return;
    amount = amount.plus(price.amount.times(item.quantity));
    lines.push({ ...item, unitCost: price.amount.toFixed(2), recordedById: price.recordedById });
  }
  if (amount.greaterThan('9999999999999.99')) return;
  const recordedById = prices[0].recordedById;
  const result = await tx.financeCostEntry.createMany({
    data: [{ storeId, subjectType: 'ORDER', subjectId: orderId, amount, recordedById,
      evidence: 'Tự động theo giá vốn sản phẩm khi hoàn tất đơn ' + orderId }],
    skipDuplicates: true,
  });
  if (!result.count) return;
  const entry = await tx.financeCostEntry.findUniqueOrThrow({
    where: { subjectType_subjectId: { subjectType: 'ORDER', subjectId: orderId } }, select: { id: true },
  });
  await tx.financeCostDetail.create({ data: { entryId: entry.id, lines } });
  await tx.auditLog.create({ data: {
    action: 'AUTO_RECORD_ORDER_COST', details: { orderId, storeId, lines, amount: amount.toFixed(2) },
  } });
}
