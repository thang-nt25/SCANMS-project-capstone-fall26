import type { StoreCooperation } from '../../hooks/useStoreCooperations';
import api from '../../services/api';
import { analyticsService, type ReferralOrderItem as Order } from '../../services/analytics.service';
import { kolOrderCommissionStatus as status } from '../../utils/kol-order-status';

export async function loadOrders({ signal }: { signal: AbortSignal }) {
  const orders = new Map<string, Order>();
  for (let page = 1; ; page++) {
    signal.throwIfAborted();
    const result = await analyticsService.getCollaboratorReferralOrders({ page, limit: 100 }, true);
    for (const order of result.items) orders.set(order.id, order);
    if (page >= result.totalPages || !result.items.length) break;
  }
  return [...orders.values()];
}

export const money = (n: number) => n.toLocaleString('vi-VN') + ' ₫';
export const time = (date: string) =>
  new Date(date)
    .toLocaleString('vi-VN', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })
    .replace(',', '');
export const amount = (o: Order) =>
  ['CANCELLED', 'RETURNED', 'REFUNDED'].includes(o.status) || o.commissionStatus === 'REVERSED'
    ? 0
    : o.settlementAmount ?? o.commissionAmount;
export type Summary = {
  id: string;
  name: string;
  image?: string;
  store: string;
  storeId?: string;
  count: number;
  orders: number;
  fee: number;
};

export function isValidReportOrder(order: Order) {
  return ['PENDING', 'SHIPPING', 'DELIVERED', 'COMPLETED'].includes(order.status);
}

export function summarize(all: Order[], days: number) {
  const now = Date.now() + 7 * 3600000;
  const start = Math.floor(now / 86400000) * 86400000 - 7 * 3600000 - (days - 1) * 86400000;
  const orders = days ? all.filter((o) => Date.parse(o.createdAt) >= start) : all;
  const products = new Map<string, Summary>();
  const stores = new Map<string, Summary>();
  let value = 0,
    available = 0,
    pending = 0,
    fee = 0,
    sold = 0,
    valid = 0;
  for (const o of orders) {
    value += o.finalAmount;
    if (status(o) === 'Chờ đối soát' && o.commissionStatus !== 'ESTIMATED') pending += amount(o);
    if (status(o) === 'Đã đối soát') available += amount(o);
    if (!isValidReportOrder(o)) continue;
    valid++;
    const earned = o.commissionStatus === 'REVERSED' ? 0 : o.commissionAmount;
    fee += earned;
    const id = o.storeId || o.storeName;
    const shop = stores.get(id) ?? {
      id,
      name: o.storeName,
      image: o.storeLogo,
      store: o.storeName,
      count: 0,
      orders: 0,
      fee: 0,
    };
    stores.set(id, shop);
    shop.orders++;
    shop.fee += earned;
    const seen = new Set<string>();
    for (const p of o.products) {
      const key = JSON.stringify([id, p.id || p.title]);
      if (!products.has(key)) {
        shop.count++;
        products.set(key, {
          id: key,
          name: p.title,
          image: p.imageUrl,
          store: o.storeName,
          storeId: id,
          count: 0,
          orders: 0,
          fee: 0,
        });
      }
      const item = products.get(key)!;
      if (!seen.has(key)) item.orders++;
      seen.add(key);
      item.count += p.quantity;
      sold += p.quantity;
      if (o.commissionStatus !== 'REVERSED') item.fee += p.commissionAmount;
    }
  }
  return {
    orders,
    products: [...products.values()],
    stores: [...stores.values()],
    value,
    available,
    pending,
    fee,
    sold,
    valid,
  };
}

export async function exportReport(title: string, headers: string[], rows: (string | number)[][]) {
  const { Workbook } = await import('exceljs');
  const book = new Workbook();
  const sheet = book.addWorksheet(title);
  sheet.addRow(headers);
  sheet.addRows(rows);
  sheet.getRow(1).font = { bold: true };
  sheet.columns.forEach((column, i) => {
    column.width = i < 3 ? 36 : 22;
  });
  const url = URL.createObjectURL(
    new Blob([await book.xlsx.writeBuffer()], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = title + '.xlsx';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export async function loadReportStores({signal}: {signal: AbortSignal}) {
  const response = await api.get('/store-collaborators/my-invitations', {
    signal, params: {view: 'approved-stores'}, headers: {'x-skip-cache': '1'},
  });
  const rows = response?.data?.data ?? response?.data ?? response;
  if (!Array.isArray(rows)) throw new Error('Không tải được cửa hàng hợp tác.');
  return rows as Pick<StoreCooperation, 'status' | 'storeId' | 'store'>[];
}

export function mergeReportStores(history: Summary[], partners: Awaited<ReturnType<typeof loadReportStores>>) {
  const result = new Map(history.map(row => [row.id, row]));
  for (const {status, storeId, store} of partners) {
    if (status !== 'APPROVED' || !store || result.has(storeId)) continue;
    result.set(storeId, {id: storeId, name: store.name, store: store.name,
      image: store.logoUrl ?? undefined, count: 0, orders: 0, fee: 0});
  }
  return [...result.values()];
}
