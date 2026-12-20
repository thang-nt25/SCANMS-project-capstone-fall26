import api from './api';
import { apiCache } from '../utils/api-cache.utils';
import { registerPrivateCacheReset } from '../utils/private-cache-session';
import type { Escrow } from '../components/wallet/FinanceReports';

export interface EscrowReportQuery { from?: string; to?: string; page?: number; reviewOnly?: boolean; state?: string; search?: string; storeId?: string; yearMonth?: string; includeSummary?: boolean }
const snapshots = new Map<string, { data: Escrow; at: number }>();
const pending = new Map<string, Promise<Escrow>>();
registerPrivateCacheReset(() => { snapshots.clear(); pending.clear(); });
function key(query: EscrowReportQuery) {
  const token = localStorage.getItem('token');
  apiCache.setSession(token);
  return JSON.stringify([token, localStorage.getItem('user'), localStorage.getItem('current_store_id'), apiCache.revision,
    query.page ?? 1, Boolean(query.reviewOnly), query.reviewOnly ? '' : query.state ?? 'all', query.search ?? '', query.storeId ?? '', query.yearMonth ?? '', query.from, query.to]);
}
export function cachedEscrowReport(query: EscrowReportQuery = {}) {
  const entry = snapshots.get(key(query));
  return entry && Date.now() - entry.at < 10_000 ? entry : null;
}
export function loadEscrowReport(query: EscrowReportQuery = {}, force = false): Promise<Escrow> {
  const scope = key(query);
  const cached = force ? null : cachedEscrowReport(query);
  if (cached) return Promise.resolve(cached.data);
  const reading = pending.get(scope);
  if (reading) return reading;
  const request = api.get('/admin/payouts/escrow', {
    params: { ...query, page: query.page ?? 1, state: query.reviewOnly ? undefined : query.state ?? 'all', includeSummary: true },
    headers: { 'x-skip-cache': 'true' },
  }).then(response => {
    const data: Escrow = response.data?.data ?? response.data ?? response;
    if (key(query) !== scope) throw new Error('Phiên hoặc dữ liệu tài chính đã thay đổi. Vui lòng tải lại.');
    if (snapshots.size >= 24) snapshots.delete(snapshots.keys().next().value!);
    snapshots.set(scope, { data, at: Date.now() });
    return data;
  }).finally(() => { if (pending.get(scope) === request) pending.delete(scope); });
  pending.set(scope, request);
  return request;
}
export function prefetchEscrowReport(query: EscrowReportQuery = {}) { void loadEscrowReport(query).catch(() => {}); }
