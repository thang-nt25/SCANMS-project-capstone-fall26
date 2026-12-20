import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

const product = { select: { title: true, imageUrl: true, sku: true } };
const variant = { select: { name: true, imageUrl: true } };

export async function costSource(tx: Prisma.TransactionClient, storeId: string, type: string, id: string) {
  if (type === 'ORDER') {
    const order = await tx.order.findFirst({
      where: { storeId, id, status: 'COMPLETED' },
      select: { completedAt: true, orderItems: {
        orderBy: { id: 'asc' }, select: { id: true, quantity: true, product, variant },
      } },
    });
    if (order) return { date: order.completedAt, items: order.orderItems };
  }
  if (type === 'SAMPLE') {
    const sample = await tx.sampleProductRequest.findFirst({
      where: { id, product: { storeId }, trackingNumber: { not: null } },
      select: { createdAt: true, grantedAt: true, product, productVariant: variant },
    });
    if (sample) return { date: sample.grantedAt ?? sample.createdAt,
      items: [{ id, quantity: 1, product: sample.product, variant: sample.productVariant }] };
  }
  throw new NotFoundException('Không tìm thấy đơn hàng hoặc mẫu thử đủ điều kiện.');
}

export function costBreakdown(source: {id: string; quantity: number}[], raw: string) {
  let input;
  try { input = JSON.parse(raw); }
  catch { throw new BadRequestException('Chi tiết giá vốn không hợp lệ.'); }
  if (!source.length || !Array.isArray(input) || input.length !== source.length)
    throw new BadRequestException('Vui lòng nhập đủ giá vốn từng sản phẩm.');
  const prices = new Map(input.map(row => [row?.id, row]));
  let total = new Prisma.Decimal(0);
  const lines = source.map(({id, quantity}) => {
    const row = prices.get(id);
    if (quantity < 1 || row?.quantity !== quantity || typeof row.unitCost !== 'string' || !/^\d{1,13}(\.\d{1,2})?$/.test(row.unitCost))
      throw new BadRequestException('Kiểm tra lại số lượng và giá vốn từng sản phẩm.');
    const unit = new Prisma.Decimal(row.unitCost);
    total = total.plus(unit.times(quantity));
    return { id, quantity, unitCost: unit.toFixed(2) };
  });
  if (total.gt('9999999999999.99')) throw new BadRequestException('Tổng giá vốn vượt giới hạn.');
  return { lines, total };
}

export function costFile(file: Express.Multer.File) {
  const bytes = file.buffer;
  const fileType = bytes.subarray(0, 5).toString('hex') === '255044462d' ? 'application/pdf'
    : bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' ? 'image/png'
    : bytes.subarray(0, 3).toString('hex') === 'ffd8ff' ? 'image/jpeg' : null;
  if (!fileType || fileType !== file.mimetype || bytes.length > 5242880)
    throw new BadRequestException('Chọn tệp PDF, JPG hoặc PNG tối đa 5 MB.');
  const decoded = Buffer.from(file.originalname, 'latin1').toString('utf8');
  const fileName = (decoded.includes('�') ? file.originalname : decoded).slice(0, 255);
  return { fileName, fileType, fileData: new Uint8Array(bytes) };
}
