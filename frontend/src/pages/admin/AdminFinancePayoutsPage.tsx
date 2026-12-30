import { BankLogo, PayoutStatement } from '../../components/wallet/PayoutStatement';
import { PayoutStatus, kolPayoutLabels, payoutIcons } from '../../components/wallet/PayoutStatus';
import { PayoutToolbar } from '../../components/wallet/PayoutToolbar';
import { FinancePeriod, periodRange, vnToday, type Period } from '../../components/wallet/FinancePeriod';
import { findBankByQuery } from '../../config/banks.config';
import { handleAvatarImageError } from '../../utils/image-fallback.utils';
import { allPages, localDate, saveReport, useFinanceExport, type FinanceExport } from '../../components/wallet/finance-export';
import { MonthlyRewardsPanel } from '../../components/promotions/MonthlyRewardsPanel';
import { VietnamMonthPicker } from '../../components/ui/VietnamMonthPicker';
import { currentRewardMonth, monthlyRewards } from '../../services/monthly-rewards.service';
import AdminCustomerWithdrawals from '../../components/wallet/AdminCustomerWithdrawals';
import { WithdrawalAction } from '../../components/wallet/WithdrawalAction';
import { PayoutEvidenceDialog } from '../../components/wallet/PayoutEvidenceDialog';
import { KolFeeEditor } from '../../components/wallet/KolFeeEditor';
import { payoutTaxLabel, payoutTableTaxLabel, type MonthlyTaxContext } from '../../utils/payout-tax';
import { Modal } from '../../components/ui/Modal';
import { Calculator, ClipboardCheck, CircleX } from 'lucide-react';
import { registerPrivateCacheReset } from '@/utils/private-cache-session';
import { EscrowFinanceReport } from '../../components/wallet/FinanceReports';
import { FinanceOperations } from '../../components/wallet/FinanceOperations';
import { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { useSearchParams } from 'react-router-dom';
import { PayoutApprovalDialog, type ManualPayoutProof } from '../../components/wallet/PayoutApprovalDialog';
import {
  Download, Wallet, SlidersHorizontal, Users, Layers, Gift, Coins, ReceiptText, ArrowRight,
  Eye,
  Loader2,
  CheckCircle2,
  Check,
  ChevronDown, ChevronLeft, ChevronRight, Clock3,
  Copy,
  Trophy,
  X,
} from 'lucide-react';
import api from '../../services/api';
import { authService } from '../../services/auth.service';
import { prefetchEscrowReport } from '../../services/escrow-report.service';
import './finance-admin-layout.css';
import './kol-payouts.css';
import { toast } from '../../utils/toast';
import { payoutDisplayCode } from '../../utils/payout-display-code';
import { hasRejectionReason, toggleRejectionReason } from '../../utils/payout-rejection-reasons';

const KOL_PAYOUT_PAGE_SIZE = 10;

interface PayoutItem {
  id: string;
  collaboratorId: string;
  collaboratorName: string;
  collaboratorEmail?: string;
  collaboratorPhone?: string;
  collaboratorAvatar?: string;
  collaboratorProfileAvatar?: string | null;
  collaboratorTaxCode?: string;
  kycStatus: string;
  storeId?: string;
  storeName?: string;
  amount: string;
  taxAmount: string;
  taxContext?: MonthlyTaxContext | null;
  monthlyWithdrawalSummary?: { month: string; totalGross: string; pendingGross: string; processingGross: string; approvedGross: string; count: number };
  netAmount: string;
  status: 'PENDING' | 'PROCESSING' | 'APPROVED' | 'REJECTED';
  bankName: string;
  bankAccountNumber: string;
  bankAccountName: string;
  bankRefCode?: string | null;
  transferProvider?: string | null;
  approvedById?: string | null;
  hasBill: boolean;
  rejectedReason?: string | null;
  refundedAmount?: string | null;
  createdAt: string;
  processedAt?: string | null;
  approvedByName?: string | null;
  risk?: {
    status: 'BLOCKED' | 'REVIEW' | 'CLEAR';
    passedChecks: number;
    totalChecks: number;
    checks: { code: string; label: string; passed: boolean; blocking: boolean }[];
    disclaimer: string;
  };
}

interface PayoutStats {
  pending: { count: number; grossAmount: string; netAmount: string; taxAmount: string };
  approved: { count: number; grossAmount: string; netAmount: string; taxAmount: string };
  processingCount: number;
  totalRequests: number;
}

export interface RewardPeriod { month: string; pending: number; approved: number; rejected: number; other: number }
interface PendingFinanceWork {
  kol: number;
  customer: number;
  escrow: number;
  escrowWaitingExchange?: number;
  monthly: { policies: number; grants: number; total: number; months: string[]; periods?: RewardPeriod[] };
  checkedAt: string;
}
function FinanceWorkBadge({ count, label }: { count?: number; label: string }) {
  if (count === 0) return null;
  return <span className="finance-tab-count finance-work-count" data-attention={count !== undefined || undefined} title={count === undefined ? 'Chưa tải được số việc cần xử lý' : `${count} ${label}`} aria-label={count === undefined ? 'Chưa xác định số lượng' : `${count} ${label}`}>{count === undefined ? '—' : count > 99 ? '99+' : count}</span>;
}

const formatMoney = (val: string | number) =>
  `${Number(val || 0).toLocaleString('vi-VN')} ₫`;



let lastAdminPayoutsSnapshot: { payouts: PayoutItem[]; stats: PayoutStats | null; total: number } | null = null;
registerPrivateCacheReset(() => { lastAdminPayoutsSnapshot = null; });

export function PendingRewardMonthPicker({ periods, selectedMonth, onSelect }: {
  periods: RewardPeriod[];
  selectedMonth?: string;
  onSelect: (month: string) => void;
}) {
  const [open, setOpen] = useState(false);

  const selectedYear = Number((selectedMonth || currentRewardMonth()).slice(0,4));
  const [year, setYear] = useState(selectedYear);
  const years = periods.map(item => Number(item.month.slice(0,4)));
  const previous = Math.max(...years.filter(y => y < year));
  const next = Math.min(...years.filter(y => y > year));

  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => { setYear(selectedYear); setOpen(true); }}
        className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-full border border-[#EAE4D7] bg-white px-3.5 text-[13px] font-medium whitespace-nowrap text-[#715126] transition-colors hover:border-[#C59B58] hover:bg-[#FBF5EB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B88E4F]"
      >
        <Trophy size={16} aria-hidden="true" />
        <span>Tháng {(selectedMonth || currentRewardMonth()).split('-').reverse().join('/')}</span>
        <ChevronDown size={14} aria-hidden="true" />
      </button>
      {open && createPortal(
        <Modal isOpen title="Chọn kỳ thưởng" icon={<Trophy size={18}/>} onClose={() => setOpen(false)}
          className="reward-calendar" stickyHeader bodyClassName="!p-4 sm:!p-5">
          <div className="reward-year">
            <button type="button" aria-label="Năm trước" disabled={!Number.isFinite(previous)} onClick={() => setYear(previous)}><ChevronLeft size={18}/></button>
            <strong aria-live="polite">Năm {year}</strong>
            <button type="button" aria-label="Năm sau" disabled={!Number.isFinite(next)} onClick={() => setYear(next)}><ChevronRight size={18}/></button>
          </div>
          <div className="reward-months">
            {Array.from({length:12}, (_,i) => {
              const number = String(i+1).padStart(2,'0');
              const month = year + '-' + number;
              const period = periods.find(p => p.month === month);
              const { pending=0, approved=0, rejected=0, other=0 } = period ?? {};
              const total = pending + approved + rejected + other;
              return <button type="button" key={month} disabled={!period} aria-pressed={month===selectedMonth}
                onClick={() => { onSelect(month); setOpen(false); }}>
                <strong>Tháng {number}{month===selectedMonth && <Check size={16}/>}</strong>
                <span>{!period ? '—' : pending ? <><Clock3 size={14}/>Chờ duyệt {pending}/{total}</>
                  : other || !total ? 'Cần kiểm tra' : rejected ? rejected + ' từ chối' :
                  <><CheckCircle2 size={14} color="#059669"/>Đã duyệt</>}</span>
              </button>;
            })}
          </div>
          <p className="mt-3 mb-0 text-xs text-[#7D715E]">—　Không có kỳ thưởng</p>
        </Modal>,
        document.body,
      )}
    </>
  );
}

export default function AdminFinancePayoutsPage() {
  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<'kol' | 'escrow' | 'operations' | 'customer' | 'monthly'>('kol');
  const [periods, setPeriods] = useState<Record<'kol' | 'escrow' | 'customer', Period>>({ kol: 'all', escrow: 'all', customer: 'all' });
  const [operationMonth, setOperationMonth] = useState(vnToday().slice(0, 7));
  const [operationBusy, setOperationBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const exportSlot = useRef<FinanceExport | null>(null);
  const { from, to } = periodRange(periods.kol);
  const escrowPeriod = periodRange(periods.escrow);
  const periodHint = activeTab === 'escrow' ? 'Lọc theo ngày đặt hàng, gồm cả đơn cần xử lý từ kỳ trước.'
    : 'Yêu cầu hoàn tất hoặc bị từ chối tính theo ngày xử lý. Bao gồm cả yêu cầu còn chờ từ kỳ trước.';
  const [visitedTabs, setVisitedTabs] = useState<Set<string>>(() => new Set(['kol']));
  useEffect(() => {
    const timer = window.setTimeout(() => { if (!document.hidden) prefetchEscrowReport(escrowPeriod); }, 200);
    return () => window.clearTimeout(timer);
  }, [escrowPeriod.from, escrowPeriod.to]);
  useEffect(() => { setVisitedTabs(previous => previous.has(activeTab) ? previous : new Set([...previous, activeTab])); }, [activeTab]);
  useEffect(() => { if (searchParams.get('tab') === 'monthly') setActiveTab('monthly'); }, [searchParams]);
  const [loading, setLoading] = useState(() => !lastAdminPayoutsSnapshot);
  const [payouts, setPayouts] = useState<PayoutItem[]>(() => lastAdminPayoutsSnapshot?.payouts || []);
  const [stats, setStats] = useState<PayoutStats | null>(() => lastAdminPayoutsSnapshot?.stats || null);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const filterCard = (status: PayoutItem['status']) => (
    <button type="button" className="kol-card-filter" aria-label={kolPayoutLabels[status]}
      aria-pressed={statusFilter === status}
      title={statusFilter === status ? 'Bỏ lọc trạng thái' : 'Lọc yêu cầu theo trạng thái'}
      onClick={() => {
        setSearch('');
        setPage(1);
        setStatusFilter(current => current === status ? 'ALL' : status);
      }}/>
  );
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(() => lastAdminPayoutsSnapshot?.total || 0);
  const [loadError, setLoadError] = useState('');
  const [pendingWork, setPendingWork] = useState<PendingFinanceWork | null>(null);
  const [workError, setWorkError] = useState(false);
  const [rewardMonth, setRewardMonth] = useState<string>(() => {
    const requested = searchParams.get('yearMonth');
    return requested && /^\d{4}-(0[1-9]|1[0-2])$/.test(requested) ? requested : '';
  });
  const [rewardRevision, setRewardRevision] = useState(0);
  const [rewardStore, setRewardStore] = useState('');
  useEffect(() => {
    const requested = searchParams.get('yearMonth');
    if (searchParams.get('tab') === 'monthly' && requested && /^\d{4}-(0[1-9]|1[0-2])$/.test(requested)) setRewardMonth(requested);
  }, [searchParams]);
  const workInFlight = useRef(false);
  const workQueued = useRef(false);
  const workMounted = useRef(false);
  const previousWork = useRef<PendingFinanceWork | null>(null);
  const fetchPendingWork = useCallback(async () => {
    if (workInFlight.current) { workQueued.current = true; return; }
    workInFlight.current = true;
    try {
      const response = await api.get('/admin/payouts/pending-work', { headers: { 'x-skip-cache': 'true' }, timeout: 15000 });
      const next: PendingFinanceWork = response.data?.data || response.data;
      if (!workMounted.current) return;
      const old = previousWork.current;
      if (old && (next.monthly.total !== old.monthly.total || next.monthly.months.join() !== old.monthly.months.join())) {
        monthlyRewards.invalidate();
        setRewardRevision(value => value + 1);
      }
      if (old && document.visibilityState === 'visible' && (next.customer > old.customer || next.escrow > old.escrow || next.monthly.total > old.monthly.total || next.kol > old.kol)) {
        toast.info('Có yêu cầu tài chính mới cần xử lý. Xem số lượng trên các tab.');
      }
      previousWork.current = next; setPendingWork(next); setWorkError(false);
    } catch { if (workMounted.current) setWorkError(true); }
    finally {
      workInFlight.current = false;
      if (workQueued.current && workMounted.current) { workQueued.current = false; void fetchPendingWork(); }
    }
  }, []);
  useEffect(() => {
    workMounted.current = true; void fetchPendingWork();
    const refresh = () => { if (document.visibilityState === 'visible') void fetchPendingWork(); };
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener('focus', refresh); document.addEventListener('visibilitychange', refresh);
    return () => { workMounted.current = false; clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, [fetchPendingWork]);

  // Approval modal state
  const [approvingItem, setApprovingItem] = useState<PayoutItem | null>(null);
  const [approvalProgress, setApprovalProgress] = useState(0);
  const [riskItem, setRiskItem] = useState<PayoutItem | null>(null);
  const [riskFocusCode, setRiskFocusCode] = useState<string>();
  const [monthlyItem, setMonthlyItem] = useState<PayoutItem | null>(null);
  const [detailItem, setDetailItem] = useState<PayoutItem | null>(null);
  const approvalInFlight = useRef(false);
  const [submittingApproval, setSubmittingApproval] = useState(false);

  // Rejection modal state
  const [rejectingItem, setRejectingItem] = useState<PayoutItem | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [submittingReject, setSubmittingReject] = useState(false);

  // Bill preview modal
  const [viewingBillUrl, setViewingBillUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!viewingBillUrl) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        setViewingBillUrl(null);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [viewingBillUrl]);

  const statsVersion = useRef(0);
  const fetchStats = useCallback(async () => {
    const version = ++statsVersion.current;
    try {
      const res = await api.get('/admin/payouts/stats', { params: { from, to }, headers: { 'x-skip-cache': 'true' } });
      if (version === statsVersion.current) setStats(res.data?.data || res.data);
    } catch {
      if (version === statsVersion.current) setStats(null);
    }
  }, [from, to]);

  useFinanceExport(exportSlot, activeTab === 'kol', loading || loadError ? null : async () => {
    const items = await allPages<PayoutItem>(async page => {
      const res = await api.get('/admin/payouts', { params: {
        page, limit: 100, from, to, status: statusFilter === 'ALL' ? undefined : statusFilter, search: search.trim() || undefined,
      }, headers: { 'x-skip-cache': 'true' } });
      const result = res.data?.data || res.data;
      return { items: result.requests, total: result.total };
    });
    return { name: 'Rút tiền CTV', columns: ['Mã lệnh', 'Ngày gửi', 'CTV', 'Ngân hàng', 'Cuối STK', 'Yêu cầu', 'Phí vận hành', 'Thực nhận / Dự kiến', 'Trạng thái', 'Mã giao dịch'],
      rows: items.map(row => [payoutDisplayCode(row.id, row.createdAt), localDate(row.createdAt), row.collaboratorName,
        row.bankName, row.bankAccountNumber.slice(-4), Number(row.amount), row.status === 'REJECTED' ? null : Number(row.taxAmount),
        row.status === 'REJECTED' ? null : Number(row.netAmount), kolPayoutLabels[row.status], row.bankRefCode]) };
  });
  async function exportReport() {
    if (exporting) return;
    if (!exportSlot.current) { toast.error('Chưa có dữ liệu để xuất. Vui lòng thử lại.'); return; }
    const range = activeTab === 'monthly' || activeTab === 'operations' ? null : periodRange(periods[activeTab]);
    const period = range ? (range.from ? range.from + '_' + range.to : 'Tất cả') :
      activeTab === 'monthly' ? rewardMonth || currentRewardMonth() : operationMonth;
    setExporting(true);
    try {
      if (!await saveReport(exportSlot.current, period)) toast.info('Không có dữ liệu theo bộ lọc hiện tại.');
    } catch {
      toast.error('Không thể xuất đầy đủ báo cáo. Vui lòng tải lại và thử lại.');
    } finally { setExporting(false); }
  }

  const payoutReadVersion = useRef(0);
  const payoutReadBusy = useRef(false);
  const fetchPayouts = useCallback(async (silent = false) => {
    if (silent && payoutReadBusy.current) return;
    const version = ++payoutReadVersion.current;
    payoutReadBusy.current = true;
    if (!silent) setLoading(true);
    try {
      const params: Record<string, any> = { page, limit: KOL_PAYOUT_PAGE_SIZE, from, to };
      if (statusFilter !== 'ALL') params.status = statusFilter;
      if (search.trim()) params.search = search.trim();

      const res = await api.get('/admin/payouts', { params, headers: { 'x-skip-cache': 'true' } });
      if (version !== payoutReadVersion.current) return;
      const data = res.data?.data || res.data;
      setPayouts(data.requests || []);
      setTotal(data.total || 0);
      setLoadError('');
    } catch {
      if (version !== payoutReadVersion.current || silent) return;
      setPayouts([]);
      setLoadError('Không tải được danh sách chi trả. Vui lòng thử lại.');
    } finally {
      if (version === payoutReadVersion.current) { setLoading(false); payoutReadBusy.current = false; }
    }
  }, [page, statusFilter, search, from, to]);

  useEffect(() => {
    fetchStats();
    fetchPayouts();
  }, [fetchStats, fetchPayouts]);

  useEffect(() => {
    if (activeTab !== 'kol') return;
    let inFlight = false;
    const refresh = async () => {
      if (document.visibilityState !== 'visible' || inFlight) return;
      inFlight = true;
      try { await Promise.all([fetchPayouts(true), fetchStats(), fetchPendingWork()]); }
      finally { inFlight = false; }
    };
    const timer = window.setInterval(() => void refresh(), 5000);
    const onRefresh = () => void refresh();
    window.addEventListener('focus', onRefresh);
    document.addEventListener('visibilitychange', onRefresh);
    window.addEventListener('scanms_notification_received', onRefresh);
    void refresh();
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', onRefresh);
      document.removeEventListener('visibilitychange', onRefresh);
      window.removeEventListener('scanms_notification_received', onRefresh);
      payoutReadVersion.current++;
      payoutReadBusy.current = false;
    };
  }, [activeTab, fetchPayouts, fetchStats, fetchPendingWork]);

  const claimedElsewhere = detailItem?.status === 'PROCESSING' && detailItem.transferProvider === 'MANUAL'
    && detailItem.approvedById !== authService.getCurrentUser()?.id;
  const claimPayout = async (item: PayoutItem) => {
    if (approvalInFlight.current) return;
    approvalInFlight.current = true;
    setSubmittingApproval(true);
    try {
      await api.post(`/admin/payouts/${item.id}/claim`, { expectedNetAmount: item.netAmount });
      setDetailItem(current => current?.id === item.id ? {
        ...current, status: 'PROCESSING', transferProvider: 'MANUAL', approvedById: authService.getCurrentUser()?.id,
      } : current);
      toast.success('Đã tiếp nhận lệnh. Chưa ghi nhận chuyển khoản.');
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Chưa xác nhận được kết quả tiếp nhận. Hãy kiểm tra lại trước khi chuyển khoản.');
      setDetailItem(current => current?.id === item.id ? null : current);
    } finally {
      approvalInFlight.current = false;
      setSubmittingApproval(false);
      void fetchStats();
      void fetchPayouts();
      void fetchPendingWork();
    }
  };
  const handleApproveSubmit = async ({ bill, bankRefCode, note }: ManualPayoutProof) => {
    if (!approvingItem || approvalInFlight.current || (approvingItem.status === 'PENDING' && approvingItem.risk?.status === 'BLOCKED')) return;
    approvalInFlight.current = true;
    setSubmittingApproval(true);
    setApprovalProgress(0);
    try {
      const formData = new FormData();
      formData.append('bill', bill);
      formData.append('bankRefCode', bankRefCode);
      formData.append('expectedNetAmount', approvingItem.netAmount);
      if (note.trim()) formData.append('note', note.trim());

      await api.patch(`/admin/payouts/${approvingItem.id}/approve`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 60000,
        onUploadProgress: progress => setApprovalProgress(progress.total ? Math.min(100, Math.round(progress.loaded / progress.total * 100)) : 0),
      });
      toast.success(`Đã xác nhận giải ngân cho ${approvingItem.collaboratorName}`);
      void fetchPendingWork();
      setApprovingItem(null);
      fetchStats();
      fetchPayouts();
    } catch (err: any) {
      toast.error(err.code === 'ECONNABORTED' || !err.response ? 'Chưa nhận được kết quả. Kiểm tra trạng thái lệnh trước khi xác nhận lại.' : err.response?.data?.message || 'Không thể duyệt yêu cầu');
    } finally {
      approvalInFlight.current = false;
      setSubmittingApproval(false);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectingItem || !rejectReason.trim()) {
      toast.error('Vui lòng nhập lý do từ chối');
      return;
    }
    setSubmittingReject(true);
    try {
      await api.patch(`/admin/payouts/${rejectingItem.id}/reject`, {
        reason: rejectReason.trim(),
      });
      toast.success('Đã từ chối và hoàn tiền về ví cho đối tác');
      void fetchPendingWork();
      setRejectingItem(null);
      setRejectReason('');
      fetchStats();
      fetchPayouts();
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Không thể từ chối yêu cầu');
    } finally {
      setSubmittingReject(false);
    }
  };

  const handleViewBill = async (item: PayoutItem) => {
    try {
      const res = await api.get(`/admin/payouts/${item.id}/bill`);
      const url = res.data?.data?.url || res.data?.url;
      if (url) {
        setViewingBillUrl(url);
      } else {
        toast.error('Chưa có chứng từ đính kèm');
      }
    } catch (err: any) {
      toast.error(err.response?.data?.message || 'Không lấy được chứng từ');
    }
  };

  return (
    <div className="flex w-full min-w-0 flex-col gap-3 pb-12" id="admin-finance-payouts-page">
      <header className="payout-report-header">
        <div className="payout-report-heading">
          <h1>{activeTab === 'monthly' ? <><Gift size={22}/>Thưởng tháng</> :
            activeTab === 'operations' ? <><Layers size={22}/>Phí &amp; Đối soát</> :
            activeTab === 'escrow' ? <><SlidersHorizontal size={22}/>Đối soát thù lao</> :
            activeTab === 'customer' ? <><Users size={22}/>Rút tiền khách hàng</> :
            <><Wallet size={22}/>Rút tiền CTV</>}</h1>
          <div className="payout-report-actions">
            {activeTab === 'monthly' || activeTab === 'operations'
              ? <VietnamMonthPicker compact label={activeTab === 'monthly' ? 'Kỳ thưởng' : 'Kỳ chi trả'}
                  value={activeTab === 'monthly' ? rewardMonth || currentRewardMonth() : operationMonth}
                  disabled={activeTab === 'operations' && operationBusy}
                  max={activeTab === 'monthly' ? '9999-12' : vnToday().slice(0, 7)}
                  onChange={activeTab === 'monthly' ? setRewardMonth : setOperationMonth} />
              : <FinancePeriod hint={periodHint} key={activeTab} value={periods[activeTab]} onChange={period => {
                  if (activeTab === 'kol') { setPage(1); setStats(null); }
                  setPeriods(previous => ({ ...previous, [activeTab]: period }));
                }} />}
            <button className="payout-export" type="button" disabled={exporting} onClick={exportReport}>
              {exporting ? <Loader2 className="animate-spin" size={16}/> : <Download size={16}/>}
              {exporting ? 'Đang xuất…' : 'Xuất báo cáo'}
            </button>
          </div>
        </div>
      <div className="finance-main-tabs admin-workspace-tabs">
        <button
          type="button"
          aria-pressed={activeTab === 'kol'}
          onClick={() => setActiveTab('kol')}
          className={`pb-3 px-4 text-xs font-bold transition flex items-center gap-2 border-b-2 cursor-pointer ${
            activeTab === 'kol'
              ? 'border-[#B88E4F] text-[#B88E4F]'
              : 'border-transparent text-[#7D715E] hover:text-[#1A1612]'
          }`}
        >
          <Wallet size={18} aria-hidden="true" /><span>Rút tiền CTV</span><FinanceWorkBadge count={pendingWork?.kol} label="yêu cầu rút tiền CTV chờ duyệt" />
        </button>

        <button
          type="button"
          aria-pressed={activeTab === 'escrow'}
          onPointerEnter={() => prefetchEscrowReport(escrowPeriod)}
          onFocus={() => prefetchEscrowReport(escrowPeriod)}
          onClick={() => setActiveTab('escrow')}
          className={`pb-3 px-4 text-xs font-bold transition flex items-center gap-2 border-b-2 cursor-pointer ${
            activeTab === 'escrow'
              ? 'border-[#B88E4F] text-[#B88E4F]'
              : 'border-transparent text-[#7D715E] hover:text-[#1A1612]'
          }`}
        >
          <SlidersHorizontal size={18} aria-hidden="true" /><span>Đối soát thù lao</span>
          <FinanceWorkBadge count={pendingWork?.escrow} label="khoản cần đối soát" />
        </button>
        <button type="button" aria-pressed={activeTab === 'customer'} onClick={() => setActiveTab('customer')} className="flex items-center gap-2 cursor-pointer"><Users size={18} aria-hidden="true" /><span>Rút tiền khách hàng</span><FinanceWorkBadge count={pendingWork?.customer} label="yêu cầu khách hàng chờ duyệt" /></button>
        <button type="button" aria-pressed={activeTab === 'operations'} onClick={() => setActiveTab('operations')} className="flex items-center gap-2 cursor-pointer">
          <Layers size={18} aria-hidden="true" /><span>Phí &amp; Đối soát</span>
        </button><button type="button" aria-pressed={activeTab === 'monthly'} onClick={() => { setRewardMonth(month => month || pendingWork?.monthly.months[0] || currentRewardMonth()); setActiveTab('monthly'); }} className="flex items-center gap-2"><Gift size={18} aria-hidden="true" /><span>Thưởng tháng</span><FinanceWorkBadge count={pendingWork?.monthly.total} label="chính sách hoặc đề nghị thưởng chờ duyệt" /></button>
      </div>
      </header>
      {workError && <div className="finance-work-notice" role="status"><span>Chưa cập nhật được số việc cần xử lý{pendingWork ? '; số đang hiện là lần kiểm tra gần nhất.' : '.'}</span><button type="button" onClick={() => void fetchPendingWork()}>Thử lại</button></div>}
      {visitedTabs.has('customer') && <div hidden={activeTab !== 'customer'}><AdminCustomerWithdrawals exportSlot={exportSlot} range={periodRange(periods.customer)} active={activeTab === 'customer'} onChanged={fetchPendingWork}/></div>}
      {activeTab === 'monthly' && <MonthlyRewardsPanel pending={workError ? undefined : pendingWork?.monthly}
        initialStore={rewardStore} onStoreChange={setRewardStore}
        periodPicker={pendingWork && (pendingWork.monthly.periods?.length || pendingWork.monthly.months.length) ? (
          <PendingRewardMonthPicker periods={pendingWork.monthly.periods ?? pendingWork.monthly.months.map(month => ({ month, pending: 1, approved: 0, rejected: 0, other: 0 }))} selectedMonth={rewardMonth} onSelect={setRewardMonth} />
        ) : null}
        exportSlot={exportSlot} key={`${rewardMonth || 'current'}-${rewardRevision}`} initialMonth={rewardMonth || undefined} showMonthPicker={false} mode="operator" onChanged={fetchPendingWork}/>}

      {/* Tab 1: Chi trả hoa hồng KOL */}
      {activeTab === 'kol' && (
        <div className="finance-kol-workspace">
          <section className="kol-metrics" aria-label="Tổng quan chi trả" data-filtered={statusFilter !== 'ALL'}>
            <article>
              <payoutIcons.PENDING aria-hidden="true" />
              <h3>{kolPayoutLabels.PENDING}</h3>
              <strong>{stats ? formatMoney(stats.pending.netAmount) : '—'}</strong>
              {filterCard('PENDING')}
              <span className="kol-filter-note">{stats ? stats.pending.count + ' yêu cầu cần duyệt' : '—'} <ArrowRight size={14}/></span>
            </article>
            <article>
              <payoutIcons.PROCESSING aria-hidden="true" />
              <h3>{kolPayoutLabels.PROCESSING}</h3>
              <strong>{stats?.processingCount ?? '—'}</strong>
              {filterCard('PROCESSING')}
              <span className="kol-filter-note">Xem danh sách <ArrowRight size={14}/></span>
            </article>
            <article>
              <payoutIcons.APPROVED aria-hidden="true" />
              <h3>{kolPayoutLabels.APPROVED}</h3>
              <strong>{stats ? formatMoney(stats.approved.netAmount) : '—'}</strong>
              {filterCard('APPROVED')}
              <span className="kol-filter-note">{stats ? stats.approved.count + ' khoản chi trả' : '—'} <ArrowRight size={14}/></span>
            </article>
            <article>
              <Coins aria-hidden="true" />
              <h3>Doanh thu phí vận hành</h3>
              <strong>{stats ? formatMoney(stats.approved.taxAmount) : '—'}</strong>
              <KolFeeEditor />
            </article>
          </section>

          <div className="finance-kol-panel">
            <PayoutToolbar title="Yêu cầu rút tiền" search={search} placeholder="Tìm CTV, số tài khoản, mã lệnh"
              onSearch={value=>{setSearch(value); setPage(1);}}
              status={{
                label: 'Trạng thái yêu cầu', value: statusFilter,
                options: [{value:'ALL', label:'Tất cả trạng thái'}, ...Object.entries(kolPayoutLabels).map(([value,label])=>({value,label}))],
                onChange: value=>{setStatusFilter(value); setPage(1);},
              }}/>

          {/* Table */}
          <div className="kol-ledger">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF8F5] text-[#7D715E] border-b border-[#EAE4D7] font-bold">
                  <tr>
                    <th className="p-3.5">Mã lệnh / Thời gian</th>
                    <th className="p-3.5">CTV</th>
                    <th className="p-3.5">Tài khoản thụ hưởng</th>
                    <th className="p-3.5 text-right">Số tiền</th>
                    <th className="p-3.5 text-center">Trạng thái</th>
                    <th className="p-3.5 text-center">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAE4D7]">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="p-10 text-center text-[#7D715E]">
                        <Loader2 className="w-5 h-5 animate-spin mx-auto text-[#B88E4F] mb-2" />
                        <span>Đang tải danh sách chi trả...</span>
                      </td>
                    </tr>
                  ) : payouts.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-10 text-center text-[#7D715E]">
                        {statusFilter === 'PROCESSING' && !search.trim() ? 'Không có lệnh rút tiền CTV chờ đối soát trong kỳ đã chọn.' : 'Không có yêu cầu chi trả nào phù hợp.'}
                      </td>
                    </tr>
                  ) : (
                    payouts.map((item) => {
                      const bank = findBankByQuery(item.bankName);
                      const avatar = item.collaboratorAvatar || item.collaboratorProfileAvatar;
                      return (
                        <tr key={item.id} className="hover:bg-[#FAF8F5]/60 transition">
                          <td className="p-3.5">
                            <div title={item.id} className="payout-request-code font-semibold text-[#1A1612]">
                              {payoutDisplayCode(item.id, item.createdAt)}
                              <button type="button" className="payout-copy" aria-label="Sao chép mã yêu cầu" onClick={() => { void navigator.clipboard.writeText(payoutDisplayCode(item.id, item.createdAt)).then(() => toast.success('Đã sao chép mã yêu cầu')).catch(() => toast.error('Không thể sao chép')); }}><Copy size={12}/></button>
                            </div>
                            <time dateTime={item.createdAt} title="Thời điểm CTV gửi yêu cầu · Giờ Việt Nam" className="mt-1 block text-[11px] tabular-nums text-[#7D715E]">
                              {new Date(item.createdAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}
                              {' · '}
                              {new Date(item.createdAt).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' })}
                            </time>
                          </td>

                          <td>
                            <div className="withdraw-person">
                              <img className="kol-photo" alt="" src={avatar || '/assets/avatar-placeholder.svg'}
                                onError={event => {
                                  const image = event.currentTarget;
                                  const alternate = item.collaboratorProfileAvatar;
                                  if (alternate && alternate !== avatar && image.getAttribute('src') === avatar) {
                                    image.src = alternate;
                                  } else handleAvatarImageError(event);
                                }} />
                              <button type="button" className="kol-profile" onClick={() => setRiskItem(item)} title="Xem hồ sơ CTV">
                                <strong title={item.collaboratorName}>{item.collaboratorName}</strong>
                                <small title={item.collaboratorEmail}>{item.collaboratorEmail || 'Chưa có email'}</small>
                                {item.risk && item.risk.status !== 'CLEAR' && <small className="kol-risk">Cần kiểm tra · {item.risk.passedChecks}/{item.risk.totalChecks}</small>}
                              </button>
                            </div>
                          </td>
                          <td>
                            <div className="withdraw-person">
                              <BankLogo bank={bank} />
                              <div>
                                <strong>{bank?.shortName || item.bankName.split(' (')[0]} •••• {item.bankAccountNumber.slice(-4)}</strong>
                                <small title={item.bankAccountName}>{item.bankAccountName || 'Chưa có tên chủ tài khoản'}</small>
                              </div>
                            </div>
                          </td>
                          <td className="text-right">
                            <button type="button" className="kol-money" onClick={() => setDetailItem(item)}
                              title={item.status === 'REJECTED' ? 'Số tiền yêu cầu' : item.status === 'APPROVED' ? 'Thực nhận' : 'Thực nhận dự kiến'}>
                              {formatMoney(item.status === 'REJECTED' ? item.amount : item.netAmount)}
                              <small className="block text-xs font-normal text-[#7D715E] mt-1">
                                {item.status === 'REJECTED' ? 'Không thu phí' : payoutTableTaxLabel(item.amount, item.taxAmount, item.taxContext)}
                              </small>
                            </button>
                          </td>
                          <td className="text-center">
                            <PayoutStatus status={item.status}/>
                          </td>
                          <td className="text-center">
                            <WithdrawalAction status={item.status} onClick={() => setDetailItem(item)}/>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
      <div className="finance-pagination flex flex-wrap justify-end gap-3 items-center text-sm text-[#7D715E]">
        {loadError && <p role="alert" className="text-[#DC2626]">{loadError}</p>}
        <nav aria-label="Phân trang rút tiền CTV" className="flex gap-3 items-center">
          <button type="button" disabled={page === 1 || loading} onClick={() => setPage(page - 1)}>Trước</button>
          <span aria-live="polite">Trang {page}</span>
          <button type="button" disabled={page * KOL_PAYOUT_PAGE_SIZE >= total || loading} onClick={() => setPage(page + 1)}>Sau</button>
        </nav>
      </div>
          </div>
        </div>
      )}

      {/* Tab 2: Bảo chứng Tạm giữ Escrow */}

      {visitedTabs.has('escrow') && <div hidden={activeTab !== 'escrow'} className={activeTab === 'escrow' ? 'finance-escrow-workspace' : undefined}><EscrowFinanceReport exportSlot={exportSlot} range={escrowPeriod}
        active={activeTab === 'escrow'}
        onChanged={fetchPendingWork}
        reviewCount={workError ? 0 : Math.max(0, (pendingWork?.escrow ?? 0) - (pendingWork?.escrowWaitingExchange ?? 0))}
        exchangeCount={workError ? 0 : (pendingWork?.escrowWaitingExchange ?? 0)}
      /></div>}
      {visitedTabs.has('operations') && <div hidden={activeTab !== 'operations'}><FinanceOperations exportSlot={exportSlot} reportMonth={operationMonth} onBusy={setOperationBusy} active={activeTab === 'operations'} /></div>}
      {/* Modal: Duyệt chi trả & Tải UNC */}
      {approvingItem && <PayoutApprovalDialog
        key={approvingItem.id}
        item={approvingItem}
        busy={submittingApproval}
        uploadProgress={approvalProgress}
        onClose={() => setApprovingItem(null)}
        onViewIssue={code => { setRiskFocusCode(code); setRiskItem(approvingItem); }}
        onManualApprove={handleApproveSubmit}
      />}
      {riskItem && <PayoutEvidenceDialog id={riskItem.id} focusCode={approvingItem?.id === riskItem.id ? riskFocusCode : undefined} onClose={() => { setRiskItem(null); setRiskFocusCode(undefined); }} onReject={reason => { setRejectingItem(riskItem); setRejectReason(reason); setRiskItem(null); setApprovingItem(null); setRiskFocusCode(undefined); }}/>}

      {/* Modal: Từ chối yêu cầu */}
      {rejectingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4">
          <div role="dialog" aria-modal="true" aria-label="Từ chối yêu cầu chi trả" className="payout-rejection-dialog relative bg-white border border-[#EAE4D7] rounded-2xl w-full shadow-xl animate-in zoom-in-95">
            <button type="button" aria-label="Đóng cửa sổ từ chối" title="Đóng" disabled={submittingReject} onClick={() => { setRejectingItem(null); setRejectReason(''); }} className="absolute right-5 top-5 inline-flex !size-9 !min-h-9 items-center justify-center !rounded-lg !p-2 text-[#7D715E] hover:bg-[#FBF5EB] disabled:opacity-50"><X size={20}/></button>
            <h3 className="mb-2 pr-10 text-sm font-bold text-[#1A1612]">Từ chối Yêu cầu Chi trả</h3>
            <p className="text-xs text-[#7D715E] mb-3">
              Số tiền <strong className="text-[#1A1612]">{formatMoney(rejectingItem.amount)}</strong> sẽ được hoàn lại vào ví khả dụng của đối tác.
            </p>

            <form onSubmit={handleRejectSubmit} className="space-y-3">
              <div className="flex flex-wrap gap-2">{['Hồ sơ xác minh chưa được duyệt', 'Thông tin ngân hàng không khớp hồ sơ xác minh', 'Ví cần đối soát bởi bộ phận vận hành', 'Thiếu bút toán giữ tiền; kế toán kiểm tra', 'Số tiền hoặc phí cần đối soát'].map(reason => <button type="button" key={reason} disabled={submittingReject} aria-pressed={hasRejectionReason(rejectReason, reason)} className={`rounded-lg border px-2 py-1.5 text-xs transition-colors ${hasRejectionReason(rejectReason, reason) ? 'border-[#D7BD94] bg-[#FBF5EB] text-[#715126]' : 'border-[#EAE4D7] bg-white text-[#7D715E] hover:bg-[#FAF8F5]'}`} onClick={() => setRejectReason(current => toggleRejectionReason(current, reason))}>{reason}</button>)}</div>
              <div>
                <label className="block text-[11px] font-bold text-[#7D715E] mb-1">
                  Lý do từ chối *
                </label>
                <textarea
                  required
                  maxLength={500}
                  rows={3}
                  placeholder="VD: Sai thông tin số tài khoản hoặc vi phạm quy chế tiếp thị..."
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  className="w-full p-2.5 bg-[#FAF8F5] border border-[#EAE4D7] rounded-xl text-xs outline-none focus:border-rose-400"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EAE4D7]">
                <button
                  type="button"
                  onClick={() => setRejectingItem(null)}
                  className="px-3.5 py-1.5 rounded-xl border border-[#EAE4D7] text-xs font-bold text-[#7D715E] hover:bg-[#FAF8F5] cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submittingReject}
                  className="px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  {submittingReject ? 'Đang xử lý...' : 'Xác nhận từ chối'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {monthlyItem?.monthlyWithdrawalSummary && <Modal isOpen title="Tổng yêu cầu rút trong tháng" onClose={() => setMonthlyItem(null)} maxWidth="xl" stickyHeader>
        <div className="payout-month-overview">
          <div className="payout-month-heading"><div><strong>{monthlyItem.collaboratorName}</strong><span>Tháng {monthlyItem.monthlyWithdrawalSummary.month.split('-').reverse().join('/')}</span></div><strong>{formatMoney(monthlyItem.monthlyWithdrawalSummary.totalGross)}</strong></div>
          <dl>{[
            [kolPayoutLabels.PENDING, monthlyItem.monthlyWithdrawalSummary.pendingGross],
            [kolPayoutLabels.PROCESSING, monthlyItem.monthlyWithdrawalSummary.processingGross],
            [kolPayoutLabels.APPROVED, monthlyItem.monthlyWithdrawalSummary.approvedGross],
          ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{formatMoney(value)}</dd></div>)}</dl>
          <p>{monthlyItem.monthlyWithdrawalSummary.count} yêu cầu · Tiền gốc trước phí · Toàn bộ cửa hàng</p>
          {monthlyItem.taxContext?.policy === 'MONTHLY_PROGRESSIVE_V1' && <div className="payout-month-tax"><span>Tổng trước lệnh này tại lúc tính phí</span><strong>{formatMoney(monthlyItem.taxContext.monthlyGrossBefore)}</strong><span>{payoutTaxLabel(monthlyItem.amount, monthlyItem.taxContext, monthlyItem.taxAmount)}</span><strong>{formatMoney(monthlyItem.taxAmount)}</strong></div>}
        </div>
      </Modal>}
      {detailItem && <Modal isOpen stickyHeader maxWidth="2xl" className="kol-statement"
        icon={<ReceiptText size={19} />}
        title={detailItem.status === 'REJECTED' ? 'Yêu cầu bị từ chối' : detailItem.status === 'APPROVED' ? 'Bảng kê chi trả' : 'Yêu cầu rút tiền CTV'}
        subtitle={payoutDisplayCode(detailItem.id, detailItem.createdAt)}
        onClose={() => setDetailItem(null)}
        footer={<>
          <div className="kol-statement-actions">
            {detailItem.monthlyWithdrawalSummary && <button type="button" onClick={() => { setMonthlyItem(detailItem); setDetailItem(null); }}>
              <Calculator size={16}/>Tổng quan và phí
            </button>}
            <button type="button" onClick={() => { setRiskItem(detailItem); setDetailItem(null); }}>
              <ClipboardCheck size={16}/>Kiểm tra hồ sơ
            </button>
            {detailItem.hasBill && <button type="button" className="kol-statement-bill" onClick={() => { void handleViewBill(detailItem); setDetailItem(null); }}>
              <Eye size={16}/>Xem chứng từ
            </button>}
          </div>
          {!claimedElsewhere && (detailItem.status === 'PENDING' || detailItem.status === 'PROCESSING') && (
            <div className="kol-statement-decisions">
              {detailItem.status === 'PENDING' && <button type="button" disabled={submittingApproval} className="kol-decline"
                onClick={() => { setRejectingItem(detailItem); setRejectReason(''); setDetailItem(null); }}>
                <CircleX size={17} aria-hidden="true"/>Từ chối
              </button>}
              {detailItem.status === 'PENDING' ? <button type="button" disabled={submittingApproval || detailItem.risk?.status === 'BLOCKED'} className="kol-approve"
                onClick={() => void claimPayout(detailItem)}>
                <payoutIcons.PROCESSING size={17}/>{submittingApproval ? 'Đang tiếp nhận…' : 'Tiếp nhận'}
              </button> : <button type="button" disabled={submittingApproval} className="kol-approve"
                onClick={() => { setApprovingItem(detailItem); setDetailItem(null); }}>
                <CheckCircle2 size={17} aria-hidden="true"/>
                Đối soát
              </button>}
            </div>
          )}
        </>}>
        <PayoutStatement item={detailItem} name={detailItem.collaboratorName} email={detailItem.collaboratorEmail}
          avatar={detailItem.collaboratorAvatar || detailItem.collaboratorProfileAvatar}/>
        {detailItem.risk?.status && detailItem.risk.status !== 'CLEAR' && (
          <div role="note" className="mt-3 rounded-xl border border-[#F59E0B]/40 bg-[#FEF3C7]/50 px-3 py-2 text-xs text-[#92400E]">
            <strong>Cảnh báo kiểm tra ({detailItem.risk.passedChecks}/{detailItem.risk.totalChecks}):</strong>{' '}
            {detailItem.risk.checks.filter((c) => !c.passed).map((c) => c.label).join(', ') || 'Có điều kiện KYC/ngân hàng cần đối chiếu kỹ. Bấm “Kiểm tra hồ sơ” trước khi tiếp nhận.'}
          </div>
        )}
        {detailItem.status === 'PENDING' && <p className="mt-3 text-sm">{detailItem.risk?.status === 'BLOCKED' ? 'Kiểm tra hồ sơ và xử lý các điều kiện chưa đạt trước khi tiếp nhận.' : 'Kiểm tra hồ sơ trước khi tiếp nhận. Giao dịch được bảo vệ bằng khóa dòng DB chống rút trùng; sau khi tiếp nhận sẽ không thể từ chối trực tiếp.'}</p>}
        {detailItem.status === 'PROCESSING' && detailItem.transferProvider === 'MANUAL' && <p role="status" className="mt-3 text-sm">{claimedElsewhere ? 'Nhân viên khác đã tiếp nhận. Không chuyển khoản lại.' : 'Bạn đã tiếp nhận. Chỉ xác nhận giải ngân sau khi kiểm tra giao dịch ngân hàng thành công.'}</p>}
      </Modal>}
      {/* Modal: Xem ảnh UNC */}
      {viewingBillUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
          onClick={(e) => { if (e.target === e.currentTarget) setViewingBillUrl(null); }}
          onKeyDown={(e) => { if (e.key === 'Escape') setViewingBillUrl(null); }}
          tabIndex={-1}
        >
          <div role="dialog" aria-modal="true" aria-labelledby="payout-bill-title" className="payout-bill-viewer bg-white rounded-2xl w-full p-4 shadow-2xl animate-in zoom-in-95">
            <div className="flex min-h-10 shrink-0 items-center justify-between gap-3 pb-3 border-b border-[#EAE4D7]">
              <span id="payout-bill-title" className="text-sm font-semibold text-[#1A1612]">Chứng từ ủy nhiệm chi</span>
              <button
                type="button"
                aria-label="Đóng chứng từ"
                onClick={() => setViewingBillUrl(null)}
                className="grid size-9 shrink-0 place-items-center rounded-lg border border-[#EAE4D7] text-[#7D715E] hover:bg-[#FAF8F5] hover:text-[#1A1612] text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="payout-bill-image flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#FAF8F5] rounded-xl p-3">
              <img src={viewingBillUrl} alt="Ủy nhiệm chi" className="block h-full w-full object-contain" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
