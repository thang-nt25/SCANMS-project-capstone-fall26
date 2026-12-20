import api from './api';
import { apiCache } from '../utils/api-cache.utils';
import { registerPrivateCacheReset } from '../utils/private-cache-session';

export interface Movement {
  id: string; createdAt: string; transactionType: string; balanceBucket: string;
  amount: string; balanceBefore: string; balanceAfter: string; referenceType?: string;
}
export interface DealMovement { id: string; createdAt: string; kind: string; amount: string; balanceBefore: string; balanceAfter: string }
export interface EscrowMovementReport {
  items: Movement[]; total: number; page: number; limit: number;
  dealHold?: { amount: string; status: string; isHeld: boolean };
  dealMovements?: DealMovement[]; hasMoreDealMovements?: boolean;
  walletBalances?: Record<string, { before: string; after: string }>;
}

const snapshots = new Map<string, { report: EscrowMovementReport; at: number }>();
const pending = new Map<string, Promise<EscrowMovementReport>>();
const FRESH_MS = 10_000;
registerPrivateCacheReset(() => { snapshots.clear(); pending.clear(); });

function key(commissionId: string, page: number) {
  const token = localStorage.getItem('token');
  apiCache.setSession(token);
  return JSON.stringify([token, localStorage.getItem('user'), localStorage.getItem('current_store_id'), apiCache.revision, commissionId, page]);
}

export function cachedEscrowMovements(commissionId: string, page = 1) {
  const entry = snapshots.get(key(commissionId, page));
  return entry && Date.now() - entry.at < FRESH_MS ? entry.report : null;
}

export function loadEscrowMovements(commissionId: string, page = 1, force = false): Promise<EscrowMovementReport> {
  const scope = key(commissionId, page);
  const cached = force ? null : cachedEscrowMovements(commissionId, page);
  if (cached) return Promise.resolve(cached);
  const inFlight = pending.get(scope);
  if (inFlight) return inFlight;
  // Hover, click and React StrictMode share one read. Closing the dialog leaves
  // this bounded request running so reopening it can reuse the result.
  const request = api.get(`/admin/payouts/escrow/${commissionId}/movements`, {
    params: { page }, headers: { 'x-skip-cache': 'true' },
  }).then(response => {
    const report: EscrowMovementReport = response.data?.data ?? response.data ?? response;
    if (key(commissionId, page) !== scope) throw new Error('Phiên hoặc dữ liệu tài chính đã thay đổi. Vui lòng mở lại chi tiết.');
    if (snapshots.size >= 40) snapshots.delete(snapshots.keys().next().value!);
    snapshots.set(scope, { report, at: Date.now() });
    return report;
  }).finally(() => { if (pending.get(scope) === request) pending.delete(scope); });
  pending.set(scope, request);
  return request;
}

export function prefetchEscrowMovements(commissionId: string) {
  void loadEscrowMovements(commissionId).catch(() => { /* A click can retry a failed prefetch. */ });
}
