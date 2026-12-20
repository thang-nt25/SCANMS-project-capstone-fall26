import { useLayoutEffect, type RefObject } from 'react';
import { financeOperationScope } from '../../services/finance-operations.service';

export type ReportRange = { from?: string; to?: string };
type Row = (string | number | undefined | null)[];
export type FinanceExport = () => Promise<{ name: string; columns: string[]; rows: Row[] }>;
export type ExportSlot = RefObject<FinanceExport | null>;

export function useFinanceExport(slot: ExportSlot | undefined, active: boolean, read: FinanceExport | null) {
  useLayoutEffect(() => {
    if (!slot || !active) return;
    slot.current = read;
    return () => { slot.current = null; };
  }, [slot, active, read]);
}

export function localDate(value?: string | null) {
  return value ? new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '';
}

export async function allPages<T extends { id: string }>(read: (page: number) => Promise<{items: T[]; total: number}>) {
  const rows = new Map<string, T>();
  const scope = financeOperationScope();
  let expected: number | undefined;
  for (let page = 1; ; page++) {
    const { items, total } = await read(page);
    expected ??= total;
    if (scope !== financeOperationScope() || !Number.isSafeInteger(total) || expected !== total ||
        (!items.length && rows.size < total) || items.some(item => rows.has(item.id))) {
      throw new Error('Report changed');
    }
    items.forEach(item => rows.set(item.id, item));
    if (rows.size === total) return Array.from(rows.values());
    if (rows.size > total) throw new Error('Invalid page');
  }
}

export async function saveReport(read: FinanceExport, period: string) {
  const scope = financeOperationScope();
  const { name, columns, rows } = await read();
  if (!rows.length) return false;
  const { Workbook } = await import('exceljs');
  const book = new Workbook();
  const sheet = book.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  sheet.addRow(columns);
  sheet.addRows(rows);
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns.length } };
  sheet.columns.forEach((column, i) => {
    column.width = rows.reduce((width, row) => Math.max(width, Math.min(48, String(row[i] ?? '').length + 5)), columns[i].length + 7);
    column.numFmt = '#,##0';
  });
  const header = sheet.getRow(1);
  header.height = 24;
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF493620' } };
  const buffer = await book.xlsx.writeBuffer();
  if (scope !== financeOperationScope()) throw new Error('Session changed');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  link.download = name + ' ' + period + '.xlsx';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  return true;
}
