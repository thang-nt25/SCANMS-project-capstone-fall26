import api from './api';
import { apiCache } from '../utils/api-cache.utils';
import { registerPrivateCacheReset } from '../utils/private-cache-session';
import type { Reconciliation } from '../components/wallet/LedgerReconciliation';

export type OperatingFeeRow = {
  id: string;
  amount: string;
  taxAmount: string;
  netAmount: string;
  bankRefCode: string;
  collaborator: {
    fullName: string;
    avatarUrl?: string | null;
    collaboratorProfile: { avatarUrl?: string | null; taxCode: string | null } | null;
  };
};
export type OperatingFeeReport = {
  yearMonth: string;
  gross: string;
  tax: string;
  net: string;
  items: OperatingFeeRow[];
  missingTaxCodes: string[];
};
export type CostRow = {
  subjectId: string; subjectType: 'ORDER' | 'SAMPLE'; code: string;
  storeId: string; storeName: string; amount: string | null; evidence: string;
};
export type OperationReports = { costs: { yearMonth: string; items: CostRow[]; stores: { id: string; name: string }[] }; tax: OperatingFeeReport; ledger: Reconciliation };
export type OperationSection = keyof OperationReports;
type Snapshot = { data: OperationReports[OperationSection]; at: number };
const snapshots = new Map<string, Snapshot>();
const pending = new Map<string, Promise<OperationReports[OperationSection]>>();
const endpoints = { costs: 'finance-costs', tax: 'operating-fee-report', ledger: 'ledger-reconciliation' };
registerPrivateCacheReset(() => { snapshots.clear(); pending.clear(); });

export function financeOperationScope() {
  const token = localStorage.getItem('token');
  apiCache.setSession(token);
  return JSON.stringify([token, localStorage.getItem('user'), localStorage.getItem('current_store_id'), apiCache.revision]);
}
function key(section: OperationSection, month: string) {
  return JSON.stringify([financeOperationScope(), section, month]);
}
export function cachedFinanceOperation<K extends OperationSection>(section: K, month: string) {
  const entry = snapshots.get(key(section, month));
  return entry && Date.now() - entry.at < 10_000
    ? { data: entry.data as OperationReports[K], at: entry.at } : null;
}
/** A short, private snapshot keeps tab switches instant without caching across financial changes. */
export function loadFinanceOperation<K extends OperationSection>(section: K, month: string, force = false): Promise<OperationReports[K]> {
  const scope = key(section, month);
  const cached = force ? null : cachedFinanceOperation(section, month);
  if (cached) return Promise.resolve(cached.data);
  const reading = pending.get(scope);
  if (reading) return reading as Promise<OperationReports[K]>;
  const request = api.get(`/admin/payouts/${endpoints[section]}`, {
    params: { yearMonth: month }, headers: { 'x-skip-cache': 'true' },
  }).then(response => {
    const report = (response.data?.data ?? response.data ?? response) as OperationReports[K];
    if (scope !== key(section, month)) throw new Error('Phiên hoặc dữ liệu tài chính đã thay đổi. Vui lòng tải lại.');
    if (report.yearMonth !== month || !Array.isArray(report.items)) throw new Error('Báo cáo trả về chưa khớp kỳ đã chọn.');
    if (snapshots.size >= 16) snapshots.delete(snapshots.keys().next().value!);
    snapshots.set(scope, { data: report, at: Date.now() });
    return report;
  }).finally(() => { if (pending.get(scope) === request) pending.delete(scope); });
  pending.set(scope, request);
  return request;
}
