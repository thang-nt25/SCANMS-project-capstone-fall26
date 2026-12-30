import { useFinanceExport, type ExportSlot } from '../wallet/finance-export';
import VndAmountInput from '../wallet/TopUpAmountInput';
import { authService } from '../../services/auth.service';
import type { MonthlyBaseline } from '../../services/monthly-rewards.service';
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Plus, XCircle, CheckCircle2, Clock3, X, Trophy, Files, Layers, Users, Wallet, Activity } from "lucide-react";
import { PayoutToolbar } from '../wallet/PayoutToolbar';
import { CustomSelect } from '../ui/CustomSelect';
import {
  monthlyRewards,
  currentRewardMonth,
  type RewardOverview,
  type RewardMember,
} from "../../services/monthly-rewards.service";
import { Modal } from "../ui/Modal";
import { VietnamMonthPicker } from "../ui/VietnamMonthPicker";
import { toast } from "../../utils/toast";
import { KolMonthlyRewards } from './KolMonthlyRewards';
import { ShopRewardPolicyHistory } from './ShopRewardPolicyHistory';
import { RewardReviewHistoryButton } from './RewardReviewHistoryButton';
import { sortRewardMembers } from '../../utils/reward-member-order';
import { RewardReviewNoteButton } from './RewardReviewNoteButton';

const money = (value: string | number) =>
  `${Number(value).toLocaleString("vi-VN")} đ`;
const button =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] px-4 py-2 text-sm font-medium text-[#715126] disabled:opacity-40";
const input =
  "h-11 w-full rounded-xl border border-[#EAE4D7] bg-white px-3 text-sm outline-none focus:border-[#C59B58]";
const statuses: Record<string, string> = {
  PENDING: "Chờ kiểm duyệt",
  APPROVED: "Đã duyệt",
  REJECTED: "Đã từ chối",
  PAID: "Đã cộng ví",
  NOT_SETTLED: "Chưa chốt",
};
type Action = {
  kind: "policy" | "grant";
  id: string;
  decision: "APPROVED" | "REJECTED";
  title: string;
};
export function MonthlyRewardsPanel({
  pending, periodPicker,
  initialStore, onStoreChange,
  storeId,
  mode = "shop",
  initialMonth,
  onChanged,
  exportSlot,
  showMonthPicker = true,
}: {
  pending?: { policies: number; grants: number };
  periodPicker?: React.ReactNode;
  initialStore?: string;
  onStoreChange?: (id: string) => void;
  storeId?: string;
  mode?: "shop" | "operator" | "kol";
  initialMonth?: string;
  onChanged?: () => void;
  exportSlot?: ExportSlot;
  showMonthPicker?: boolean;
}) {
  const [searchParams] = useSearchParams();
  // Operator period is controlled by the payout page, including notification links.
  const requestedMonth = mode === 'operator' ? null : searchParams.get('yearMonth');
  const [month, setMonth] = useState(initialMonth || (requestedMonth && /^\d{4}-(0[1-9]|1[0-2])$/.test(requestedMonth) ? requestedMonth : currentRewardMonth()));
  useEffect(() => { if (requestedMonth && /^\d{4}-(0[1-9]|1[0-2])$/.test(requestedMonth)) setMonth(requestedMonth); }, [requestedMonth]);
  const [data, setData] = useState<RewardOverview | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [creating, setCreating] = useState(false);
  const [resubmitting, setResubmitting] = useState(false);
  const [createMonth, setCreateMonth] = useState(currentRewardMonth(1));
  const [name, setName] = useState("Thưởng doanh số tháng");
  const [target, setTarget] = useState("");
  const [reward, setReward] = useState("");
  const rewardTooHigh = Number(reward) > Number(target);
  const [baseline,setBaseline]=useState<MonthlyBaseline|null>(null);
  const [baselineError,setBaselineError]=useState('');
  useEffect(()=>{if(!creating||!storeId||mode!=='shop')return;let live=true;setBaseline(null);setBaselineError('');monthlyRewards.recommendedBaseline(storeId).then(value=>{if(live)setBaseline(value);}).catch(()=>{if(live)setBaselineError('Chưa tải được gợi ý. Bạn có thể nhập mục tiêu; máy chủ sẽ kiểm tra ngân sách khi gửi.');});return()=>{live=false;};},[creating,storeId,mode]);
  const overIndustryBudget=baseline?.maxMonthlyBonusRate!=null&&Number(reward)>Number(target)*baseline.maxMonthlyBonusRate/100;
  const isAdmin=authService.getCurrentUser()?.role==='SYSTEM_ADMIN';

  const [action, setAction] = useState<Action | null>(null);
  const [note, setNote] = useState("");
  const [submissionNotice, setSubmissionNotice] = useState<{ title: string; month: string; target: string; reward: string } | null>(null);
  const [selectedStore, setSelectedStore] = useState(initialStore ?? '');
  const [memberSearch, setMemberSearch] = useState('');
  const [memberFilter, setMemberFilter] = useState('ALL');
  const [memberPage, setMemberPage] = useState(1);
  const storeChoices = Array.from(new Map([
    ...(data?.policies ?? []).map(policy => [policy.storeId, { id: policy.storeId, name: policy.storeName, status: policy.status, pending: policy.members.filter(member => member.grant?.status === 'PENDING').length }] as const),
    ...(data?.legacyHistory ?? []).filter(history => !data?.policies.some(policy => policy.storeId === history.storeId)).map(history => [history.storeId, { id: history.storeId, name: history.storeName, status: 'HISTORY', pending: 0 }] as const),
  ]).values()).sort((a, b) => Number(b.status === 'PENDING' || b.pending > 0) - Number(a.status === 'PENDING' || a.pending > 0) || a.name.localeCompare(b.name, 'vi'));
  const activeStore = storeChoices.some(store => store.id === selectedStore) ? selectedStore : storeChoices[0]?.id;
  const selectedPolicy = data?.policies.find(policy => policy.storeId === activeStore);
  const roster = loading || error ? undefined : selectedPolicy?.members;
  const history = loading || error || selectedPolicy ? undefined
    : data?.legacyHistory?.find(entry => entry.storeId === activeStore);
  const targets = history?.rules.map(rule => Number(rule.targetRevenue)).filter(value => value > 0) ?? [];
  const eligibleCount = roster
    ? roster.filter(m => m.eligible && !m.error && m.validRevenue !== null).length
    : history && targets.length ? history.members.filter(m => !m.error && m.validRevenue !== null &&
      targets.some(target => Number(m.validRevenue) >= target)).length : undefined;
  const payments = roster
    ? roster.flatMap(m => m.grant?.status === 'PAID' ? [Number(m.grant.amount)] : [])
    : history?.settlements.filter(row => row.status === 'PAID').map(row => Number(row.amount));
  const periodLabel = 'Kỳ ' + month.split('-').reverse().join('/');
  const storeLabel = storeChoices.find(s => s.id === activeStore)?.name;
  const filteredMembers = (members: RewardMember[]) => sortRewardMembers(members).filter(member => member.name.toLocaleLowerCase('vi').includes(memberSearch.trim().toLocaleLowerCase('vi')) && (memberFilter === 'ALL' || memberFilter === 'PENDING' && member.grant?.status === 'PENDING' || memberFilter === 'ELIGIBLE' && member.eligible && !member.error || memberFilter === 'PAID' && member.grant?.status === 'PAID'));
  const results = filteredMembers(roster ?? []);
  const membersPerPage = 10;
  const pageCount = Math.max(1, Math.ceil(results.length / membersPerPage));
  const page = Math.min(memberPage, pageCount);
  const firstPage = Math.max(1, Math.min(page - 1, pageCount - 2));
  useFinanceExport(exportSlot, mode === 'operator', !data || loading || error ? null : async () => {
    const rows = data.policies.filter(policy => policy.storeId === activeStore).flatMap(policy =>
      filteredMembers(policy.members).map(member => [policy.storeName, policy.name, policy.status, member.name,
        member.validRevenue == null ? null : Number(member.validRevenue), member.validOrdersCount,
        Number(member.grant?.amount ?? member.estimatedReward), member.error || member.grant?.status || (member.eligible ? 'Đủ điều kiện' : 'Chưa đủ điều kiện')]));
    const history = (data.legacyHistory ?? []).filter(store => store.storeId === activeStore).flatMap(store =>
      store.members.map(member => [store.storeName, member.appliedRuleName, 'Lịch sử', member.name, member.validRevenue == null ? null : Number(member.validRevenue),
        member.validOrdersCount, member.amount == null ? null : Number(member.amount), member.error || member.status]));
    return { name: 'Thưởng tháng', columns: ['Cửa hàng', 'Chính sách', 'Trạng thái chính sách', 'KOL', 'Doanh thu hợp lệ', 'Số đơn', 'Tiền thưởng', 'Trạng thái'], rows: [...rows, ...history] };
  });
  useEffect(() => { setMemberPage(1); setMemberSearch(''); setMemberFilter('ALL'); }, [activeStore, month]);
  useEffect(() => { setMemberPage(1); }, [memberSearch, memberFilter]);
  useEffect(() => {
    if (!submissionNotice) return;
    const timer = window.setTimeout(() => setSubmissionNotice(null), 6000);
    return () => window.clearTimeout(timer);
  }, [submissionNotice]);
  const submitting = useRef(false);
  const detailRef = useRef<HTMLDivElement>(null);
  const scrollToDetail = useRef(false);
  useEffect(() => {
    if (!loading && data && scrollToDetail.current) {
      scrollToDetail.current = false;
      detailRef.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
    }
  }, [loading, data]);
  const lastView = useRef<{ key: string; data: RewardOverview } | null>(null);
  const reading = useRef(false);
  useEffect(() => {
    let live = true;
    const key = JSON.stringify([localStorage.getItem('token'), mode, storeId, month]);
    const snapshot = monthlyRewards.cached(month, storeId);
    const retained = snapshot ?? (lastView.current?.key === key ? lastView.current.data : null);
    setLoading(!retained);
    setError("");
    setData(retained);
    if (snapshot) {
      lastView.current = { key, data: snapshot };
      reading.current = false;
      return () => { live = false; };
    }
    reading.current = true;
    monthlyRewards
      .list(month, storeId)
      .then((next) => {
        if (live) { lastView.current = { key, data: next }; setData(next); }
      })
      .catch((err) => {
        if (live)
          setError(
            err instanceof Error ? err.message : "Không tải được thưởng tháng",
          );
      })
      .finally(() => {
        if (live) { setLoading(false); reading.current = false; }
      });
    return () => {
      live = false;
    };
  }, [month, storeId, mode, revision]);
  useEffect(() => {
    // Focus can fire repeatedly while using browser tools/windows. A fresh
    // snapshot needs no read; an expired one refreshes without blanking rows.
    const refresh = () => {
      if (document.visibilityState !== 'visible' || busy || reading.current || monthlyRewards.cached(month, storeId)) return;
      setRevision(value => value + 1);
    };
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [month, storeId, busy]);
  const run = async (work: () => Promise<unknown>, successMessage = 'Đã cập nhật thưởng tháng') => {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try {
      await work();
      onChanged?.();
      setCreating(false);
      setAction(null);
      setRevision((value) => value + 1);
      toast.success(successMessage);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thực hiện được");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };
  const selectGrant = (member: RewardMember, decision: 'APPROVED' | 'REJECTED') => {
    if (!member.grant) return;
    setNote('');
    setAction({ kind: 'grant', id: member.grant.id, decision, title: decision === 'APPROVED' ? `Duyệt & cộng ${money(member.grant.amount)} cho ${member.name}` : 'Từ chối đề nghị thưởng' });
  };
  if (mode === 'kol') return <section className="monthly-rewards grid gap-4" aria-label="Thưởng doanh số tháng">
    <div className="monthly-rewards-toolbar"><VietnamMonthPicker value={month} max="9999-12" onChange={setMonth} /></div>
    {loading && <p role="status" className="p-4 text-sm text-[#7D715E]">Đang tải thưởng tháng…</p>}
    {error && <p role="alert" className="rounded-xl border border-[#EAE4D7] bg-white p-4 text-sm text-[#DC2626]">{error} <button className="underline" onClick={() => setRevision(v => v + 1)}>Thử lại</button></p>}
    {!loading && !error && data && <KolMonthlyRewards data={data} />}
  </section>;
  return (
    <section aria-label="Thưởng doanh số tháng" className={`monthly-rewards grid gap-4 text-[#1A1612] ${mode === 'shop' ? 'monthly-rewards-shop [&_.monthly-rewards-toolbar]:min-h-[60px] [&_.monthly-rewards-toolbar]:rounded-xl [&_.monthly-rewards-toolbar]:border [&_.monthly-rewards-toolbar]:border-[#EAE4D7] [&_.monthly-rewards-toolbar]:bg-white [&_.monthly-rewards-toolbar]:p-3 [&_.monthly-reward-summary]:grid-cols-1! sm:[&_.monthly-reward-summary]:grid-cols-[1.4fr_1fr_1fr]! [&_.monthly-reward-summary]:gap-4! [&_.monthly-reward-summary]:bg-white! [&_.monthly-reward-summary]:py-4! [&_.monthly-reward-team-table_td]:h-[72px] [&_.monthly-reward-team-table_td]:py-3! [&_.monthly-reward-progress]:mt-0! [&_.monthly-reward-progress]:flex-col [&_.monthly-reward-progress]:items-start! [&_.monthly-reward-progress]:gap-1! [&_.monthly-reward-progress-track]:h-[3px]! [&_.monthly-reward-progress-track]:w-full! [&_.monthly-reward-progress-track]:max-w-none! [&_.monthly-reward-initials]:size-7! [&_.monthly-reward-initials]:flex-[0_0_28px]!' : 'reward-admin'}`}>
      {(showMonthPicker || mode === 'shop') && <div className="monthly-rewards-toolbar">
          {showMonthPicker && <VietnamMonthPicker
            value={month}
            max="9999-12"
            onChange={setMonth}
            disabled={busy}
          />}
          {mode === "shop" && (
            <div className="flex flex-wrap items-center gap-2">
            <button
              className={button}
              onClick={() => {
                setCreateMonth(currentRewardMonth(1));
                setResubmitting(false);
                setCreating(true);
              }}
            >
              <Plus size={16} />
              Tạo thưởng tháng sau
            </button>
            </div>
          )}
      </div>}
      {mode === 'shop' && storeId && <ShopRewardPolicyHistory key={storeId} storeId={storeId} revision={revision} month={month} onReviewed={() => { monthlyRewards.invalidate(); setRevision(value => value + 1); }} onSelect={next => { setMonth(next); }} />}
      {mode === 'shop' && submissionNotice && <div role="status" className="flex flex-wrap items-center gap-x-5 gap-y-3 !rounded border border-[#EEDFC6] border-l-[3px] border-l-[#C59B58] bg-white px-3 py-3 text-sm">
        <div className="flex min-w-0 flex-1 items-center gap-2.5"><span className="flex size-8 shrink-0 items-center justify-center rounded border border-[#EEDFC6] bg-[#FBF5EB] text-[#B88E4F]"><CheckCircle2 size={17} /></span><div><strong className="block text-[13px] font-semibold text-[#1A1612]">{submissionNotice.title}</strong><span className="text-xs text-[#7D715E]">Tháng {submissionNotice.month}</span></div></div>
        <dl className="m-0 flex items-center gap-4 text-xs sm:gap-6"><div><dt className="text-[#7D715E]">Mốc doanh số</dt><dd className="m-0 mt-1 font-semibold tabular-nums text-[#1A1612]">{money(submissionNotice.target)}</dd></div><div className="border-l border-[#EAE4D7] pl-4 sm:pl-6"><dt className="text-[#7D715E]">Tiền thưởng</dt><dd className="m-0 mt-1 font-semibold tabular-nums text-[#8F682E]">{money(submissionNotice.reward)}</dd></div></dl>
        <span className="inline-flex items-center gap-1.5 rounded border border-[#EEDFC6] bg-[#FBF5EB] px-2 py-1 text-xs text-[#8F682E]"><Clock3 size={13} />Chờ kiểm duyệt</span>
        <button type="button" aria-label="Đóng thông báo tạo mốc thưởng" onClick={() => setSubmissionNotice(null)} className="inline-flex size-8 shrink-0 items-center justify-center rounded text-[#7D715E] hover:bg-[#FAF8F5] focus-visible:outline-2 focus-visible:outline-[#C59B58]"><X size={15} /></button>
      </div>}
      <div ref={detailRef} className="grid min-w-0 scroll-mt-4 gap-4">
      <div className="min-w-0">
      {mode === 'operator' && <>
        <div className="kol-metrics customer-metrics" aria-label="Tổng quan thưởng tháng">
          <article><Files/><h3>Chính sách chờ duyệt</h3><strong>{pending?.policies ?? '—'}</strong><span>Tất cả kỳ</span></article>
          <article><Layers/><h3>Đề nghị thưởng</h3><strong>{pending?.grants ?? '—'}</strong><span>Chờ duyệt · Tất cả kỳ</span></article>
          <article><Users/><h3>CTV đạt chỉ tiêu</h3><strong>{eligibleCount ?? '—'}</strong><span className="truncate" title={storeLabel}>{storeLabel || periodLabel}</span></article>
          <article><Wallet/><h3>Đã cộng ví</h3><strong>{payments?.length ?? '—'}</strong><span>{periodLabel} · {payments ? money(payments.reduce((sum, amount) => sum + amount, 0)) : '—'}</span></article>
        </div>
        <section className="reward-admin-policy">
          <header>
            <h2><Trophy size={19}/>{selectedPolicy?.name || 'Chính sách thưởng tháng'}</h2>
            {selectedPolicy && <span className="reward-admin-state">{selectedPolicy.status === 'PENDING' && <Clock3 size={14}/>}{selectedPolicy.status === 'PENDING' ? 'Chờ duyệt' : statuses[selectedPolicy.status] ?? selectedPolicy.status}</span>}
            <div className="reward-admin-filters">
              {!!storeChoices.length && <CustomSelect searchable allowClear={false} value={activeStore ?? ''} onChange={id => { setSelectedStore(id); onStoreChange?.(id); }}
                placeholder="Chọn cửa hàng" options={storeChoices.map(s => ({value:s.id,label:s.name + (s.pending ? ' · ' + s.pending + ' đề nghị' : s.status === 'PENDING' ? ' · Chờ duyệt' : '')}))}/>}
              {periodPicker}
            </div>
          </header>
          {selectedPolicy && <div className="reward-admin-details">
            <div><span>Mốc doanh số</span><strong>{money(selectedPolicy.targetRevenue)}</strong></div>
            <div><span>Tiền thưởng</span><strong>{money(selectedPolicy.rewardAmount)}</strong></div>
            <div><span>Tỷ lệ thưởng</span><strong>{Number(selectedPolicy.targetRevenue)>0 ? (Number(selectedPolicy.rewardAmount)/Number(selectedPolicy.targetRevenue)).toLocaleString('vi-VN',{style:'percent',maximumFractionDigits:2}) : '—'}</strong></div>
            <div className="reward-admin-actions">
              <RewardReviewHistoryButton policy={selectedPolicy}/>
              <RewardReviewNoteButton policy={selectedPolicy}/>
              {selectedPolicy.status === 'PENDING' && <>
                <button type="button" className="monthly-reward-action monthly-reward-action-reject" disabled={busy} onClick={() => { setNote(''); setAction({kind:'policy',id:selectedPolicy.id,decision:'REJECTED',title:'Từ chối chính sách'}); }}><XCircle size={16}/>Từ chối</button>
                <button type="button" className="monthly-reward-action monthly-reward-action-approve" disabled={busy||!!selectedPolicy.requiresAdminOverride&&!isAdmin} title={selectedPolicy.requiresAdminOverride?'Vượt ngân sách ngành, chỉ Quản trị được duyệt':undefined} onClick={() => { setNote(''); setAction({kind:'policy',id:selectedPolicy.id,decision:'APPROVED',title:'Duyệt chính sách thưởng'}); }}><CheckCircle2 size={16}/>{selectedPolicy.requiresAdminOverride&&!isAdmin?'Chờ Quản trị duyệt':'Duyệt chính sách'}</button>
              </>}
            </div>
          </div>}
        </section>
      </>}
      <div className="grid min-w-0 gap-4">
      {loading && (
        <p role="status" className="p-4 text-sm text-[#7D715E]">
          Đang đối soát dữ liệu thưởng…
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-100 bg-white p-4 text-sm text-red-600"
        >
          {error}{" "}
          <button
            className="underline"
            onClick={() => setRevision((value) => value + 1)}
          >
            Thử lại
          </button>
        </p>
      )}
      {!loading && !error && !data?.policies.length && !data?.legacyHistory?.length && (
        <p className="rounded-2xl border border-[#EAE4D7] bg-white p-6 text-sm text-[#7D715E]">
          Chưa có chính sách thưởng cho kỳ này.
        </p>
      )}
      {data?.legacyHistory?.filter(history => mode !== 'operator' || history.storeId === activeStore).map(history => <article key={`history-${history.storeId}`} className="overflow-hidden rounded-2xl border border-[#EAE4D7] bg-white">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE4D7] px-5 py-4">
          <div><h3 className="m-0 text-base font-semibold">Thưởng tháng {history.yearMonth.split('-').reverse().join('/')}</h3><p className="mb-0 mt-1 text-xs text-[#7D715E]">{history.storeName}</p></div>
          <span className="monthly-reward-status">Lịch sử</span>
        </header>
        {history.rules.map(rule => <div key={`${rule.id}-${rule.targetRevenue}`} className={`monthly-reward-summary ${mode === 'operator' ? '!grid-cols-2 !gap-3 !px-4 !py-3 [&_.monthly-reward-metric]:!pl-3 [&_.monthly-reward-metric_span]:!text-xs [&_.monthly-reward-metric_strong]:!text-base' : ''}`}>
          {mode !== 'operator' && <div className="monthly-reward-identity"><h3>{rule.name}</h3></div>}
          <div className="monthly-reward-metric"><span>Mốc doanh số</span><strong>{money(rule.targetRevenue)}</strong></div>
          <div className="monthly-reward-metric monthly-reward-amount"><span>Tiền thưởng</span><strong>{Number(rule.rewardAmount) > 0 ? money(rule.rewardAmount) : `${Number(rule.bonusPercentage).toLocaleString('vi-VN')}%`}</strong></div>
        </div>)}
        {history.warning && <p role="status" className="m-0 px-5 py-3 text-sm text-[#D97706]">{history.warning}</p>}
        {history.members.length ? <div className="overflow-x-auto"><table className="monthly-reward-table w-full min-w-[680px] text-left text-sm">
          <colgroup><col style={{width:'25%'}}/><col style={{width:'27%'}}/><col style={{width:'23%'}}/><col style={{width:'25%'}}/></colgroup>
          <thead className="text-xs text-[#7D715E]"><tr><th className="font-medium">CTV hợp tác</th><th className="font-medium">Doanh số đối soát</th><th className="font-medium">Tiền thưởng</th><th className="text-center font-medium">Trạng thái</th></tr></thead>
          <tbody>{sortRewardMembers(history.members).slice(mode === 'operator' ? (memberPage - 1) * 5 : 0, mode === 'operator' ? memberPage * 5 : undefined).map(row => <tr key={row.id} className="border-t border-[#EAE4D7]">
            <td><strong className="font-semibold">{row.name}</strong>{row.appliedRuleName && !history.rules.length && <p className="mb-0 mt-1 text-xs text-[#7D715E]">{row.appliedRuleName}</p>}</td>
            <td><strong className="font-semibold tabular-nums">{row.validRevenue === null ? '—' : money(row.validRevenue)}</strong><p className="mb-0 mt-1 text-xs text-[#7D715E]">{row.error ?? (row.isSettled ? 'Đã chốt' : `${row.validOrdersCount ?? 0} đơn`)}</p></td>
            <td className="font-semibold tabular-nums text-[#926729]">{row.amount === null ? '—' : money(row.amount)}</td>
            <td className="text-center"><span className="monthly-reward-status">{row.error ? 'Cần đối soát' : statuses[row.status] ?? row.status}</span>{(row.paidAt ?? row.settledAt) && <p className="mb-0 mt-1 text-xs text-[#7D715E]">{new Date((row.paidAt ?? row.settledAt)!).toLocaleDateString('vi-VN', {timeZone:'Asia/Ho_Chi_Minh'})}</p>}</td>
          </tr>)}</tbody>
        </table></div> : !history.warning && <p className="m-0 px-5 py-4 text-sm text-[#7D715E]">Chưa có CTV trong kỳ này.</p>}
        {mode === 'operator' && history.members.length > 5 && <nav aria-label="Phân trang lịch sử thưởng" className="flex items-center justify-between border-t border-[#EAE4D7] p-3 text-xs text-[#7D715E]"><span>{history.members.length} CTV · Trang {memberPage}/{Math.ceil(history.members.length / 5)}</span><div className="flex gap-2"><button type="button" disabled={memberPage <= 1} onClick={() => setMemberPage(value => value - 1)} className="min-h-8 rounded border border-[#EAE4D7] px-3 disabled:opacity-40">Trước</button><button type="button" disabled={memberPage * 5 >= history.members.length} onClick={() => setMemberPage(value => value + 1)} className="min-h-8 rounded border border-[#EAE4D7] px-3 disabled:opacity-40">Sau</button></div></nav>}
      </article>)}
      {data?.policies.filter(policy => mode !== 'operator' || policy.storeId === activeStore).map((policy) => (
        <div key={policy.id} className="grid min-w-0 gap-4">
        <article
          className="overflow-hidden rounded-2xl border border-[#EAE4D7] bg-white"
        >
          {mode === 'shop' && <header className="monthly-reward-summary">
            <div className="monthly-reward-identity">
              <h3 className="flex flex-wrap items-center gap-2">{policy.name}{mode === 'shop' && <><span className="monthly-reward-status">{statuses[policy.status] || policy.status}</span><RewardReviewNoteButton policy={policy}/></>}<RewardReviewHistoryButton policy={policy}/></h3>
              <p>{mode === 'shop' ? 'Tháng ' : `${policy.storeName} · `}{policy.yearMonth.split("-").reverse().join("/")}
              </p>
            </div>
            <div className="monthly-reward-metric"><span>Mốc doanh số</span><strong>{money(policy.targetRevenue)}</strong></div>
            <div className="monthly-reward-metric monthly-reward-amount"><span>Tiền thưởng</span><strong>{money(policy.rewardAmount)}</strong></div>
          </header>}
          {mode === 'shop' && policy.status === 'REJECTED' && <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE4D7] bg-[#FBF5EB] px-4 py-3"><div className="min-w-0 flex-1 border-l-2 border-[#C59B58] pl-3"><span className="block text-[11px] font-medium text-[#7D715E]">Lý do từ chối</span><p className="mb-0 mt-1 whitespace-pre-wrap break-words text-sm text-[#1A1612]">{policy.reviewNote?.trim() || 'Xem nhận xét xét duyệt để cập nhật chính sách.'}</p></div>{policy.yearMonth >= currentRewardMonth() && <button type="button" className="inline-flex min-h-9 shrink-0 items-center justify-center rounded border border-[#EEDFC6] bg-white px-4 text-xs font-semibold text-[#795A2D] transition-colors hover:border-[#C59B58] disabled:opacity-40" disabled={busy} onClick={() => { setCreateMonth(policy.yearMonth); setName(policy.name); setTarget(String(Number(policy.targetRevenue))); setReward(String(Number(policy.rewardAmount))); setResubmitting(true); setCreating(true); }}>Chỉnh sửa & gửi lại</button>}</div>}
          {mode !== 'operator' && policy.status === 'APPROVED' && <div className="reward-roster-summary">
            <span>Kết quả thưởng</span>
            <div><span><strong>{policy.members.filter(member => member.grant?.status === 'PAID').length}</strong> Đã cộng ví</span><span><strong>{policy.members.filter(member => member.eligible && !member.error && member.validRevenue !== null && member.grant?.status !== 'PAID').length}</strong> Đạt chỉ tiêu · Chưa cộng ví</span></div>
          </div>}
          {mode === 'operator' && <PayoutToolbar title="Theo dõi CTV" search={memberSearch} onSearch={setMemberSearch} placeholder="Tìm tên CTV"
            status={{ label:'Lọc kết quả thưởng CTV', value:memberFilter, onChange:setMemberFilter, options:[
              {value:'ALL',label:'Tất cả trạng thái'}, {value:'PENDING',label:'Chờ duyệt thưởng'},
              {value:'ELIGIBLE',label:'Đạt chỉ tiêu'}, {value:'PAID',label:'Đã cộng ví'}
            ]}}/>}
          <div className="overflow-x-auto">
            <table className="monthly-reward-table monthly-reward-team-table w-full text-left text-sm">
              <colgroup><col style={{width:'25%'}}/><col style={{width:'22%'}}/><col style={{width:'16%'}}/><col style={{width:'17%'}}/><col style={{width:'20%'}}/></colgroup>
              <thead className="bg-[#FDFCF9] text-xs text-[#7D715E]">
                <tr>
                  <th className="p-4 font-medium">CTV hợp tác</th>
                  <th className="p-4 font-medium" title="Doanh số hợp lệ được hệ thống đối soát theo chính sách thưởng tháng; không phải tổng giá trị đơn tạo mới.">Doanh số đối soát</th>
                  <th className="p-4 font-medium">Tiến độ</th>
                  <th className="p-4 text-right font-medium">Tiền thưởng</th>
                  <th className="p-4 text-center font-medium">
                    {mode === 'operator' ? 'Trạng thái' : 'Trạng thái / Thao tác'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {(mode === 'operator' ? results.slice((page - 1) * membersPerPage, page * membersPerPage) : sortRewardMembers(policy.members)).map((member) => (
                  <tr
                    key={member.collaboratorId}
                    className="border-t border-[#EAE4D7]"
                    data-reward-state={member.grant?.status ?? (member.eligible ? 'ELIGIBLE' : 'TRACKING')}
                  >
                    <td className="p-4">
                      <div className="monthly-reward-person"><span aria-hidden="true" className="monthly-reward-initials">{mode === "operator" && member.avatarUrl && <img alt="" src={member.avatarUrl} onError={e => { e.currentTarget.hidden = true; }}/>}{member.name.trim().split(/\s+/).slice(-2).map(part => part[0]).join('')}</span><div><strong>{member.name}</strong><span className="monthly-reward-order-count">{member.validOrdersCount} đơn{member.grant?.status === 'PAID' ? ' · Đã nhận thưởng' : member.eligible && !member.error && member.validRevenue !== null ? ' · Đạt chỉ tiêu' : ''}</span></div></div>
                    </td>
                    <td className="p-4">
                      <strong className="monthly-reward-revenue tabular-nums">
                        {member.validRevenue === null
                          ? "Chưa đối soát"
                          : money(member.validRevenue)}
                      </strong>
                      {member.error && <p role="status" title={member.error} className="mb-0 mt-1 text-xs text-[#D97706]">Cần kiểm tra đối soát</p>}
                    </td>
                    <td className="p-4">
                      {member.validRevenue === null || member.error || Number(policy.targetRevenue) <= 0 ? <span className="text-[#7D715E]">—</span> : <div className="monthly-reward-progress">
                        <div role="progressbar" aria-label={`Tiến độ chỉ tiêu của ${member.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.max(0, Math.round(Number(member.validRevenue) / Number(policy.targetRevenue) * 100)))} className="monthly-reward-progress-track"><span style={{ width: `${Math.min(100, Math.max(0, Number(member.validRevenue) / Number(policy.targetRevenue) * 100))}%` }}/></div>
                        <span>{Math.max(0, Number(member.validRevenue) / Number(policy.targetRevenue) * 100).toLocaleString('vi-VN', {maximumFractionDigits: 1})}%</span>
                      </div>}
                    </td>
                    <td className={`monthly-reward-bonus p-4 text-right font-semibold tabular-nums ${Number(member.grant?.amount ?? member.estimatedReward) > 0 ? 'is-positive' : ''}`}>
                      {(member.validRevenue === null || member.error) && !member.grant ? '—' : money(member.grant?.amount ?? member.estimatedReward)}
                      {!member.grant && member.validRevenue !== null && !member.error && <span className="mt-1 block text-[11px] font-normal text-[#7D715E]">Dự tính</span>}
                    </td>
                    <td className="p-4 text-center">
                      <span className={`monthly-reward-row-status ${member.grant || member.eligible ? 'is-active' : ''}`} data-status={member.grant?.status}>
                        {mode === 'operator' && !member.grant && !member.eligible && !member.error && member.validRevenue !== null && <Activity size={15} aria-hidden="true"/>}
                        {member.grant
                          ? statuses[member.grant.status]
                          : member.validRevenue === null || member.error
                            ? "Chưa đối soát"
                          : member.eligible
                            ? "Đạt chỉ tiêu · Chưa gửi duyệt"
                            : "Đang theo dõi"}
                      </span>
                      {mode === 'operator' && member.grant?.status === 'PENDING' && <div className="mt-2 flex flex-wrap justify-center gap-1.5"><button type="button" disabled={busy || policy.status !== 'APPROVED' || !!member.error || !member.eligible} onClick={() => selectGrant(member, 'APPROVED')} className="min-h-8 rounded border border-[#EEDFC6] bg-[#FBF5EB] px-2 text-xs font-medium text-[#795A2D] disabled:opacity-40">Duyệt & cộng ví</button><button type="button" disabled={busy} onClick={() => selectGrant(member, 'REJECTED')} className="min-h-8 rounded border border-[#EAE4D7] px-2 text-xs text-[#DC2626] disabled:opacity-40">Từ chối</button></div>}
                      {member.grant?.paidAt && <time dateTime={member.grant.paidAt} className="mt-1 block text-[11px] text-[#7D715E]">{new Date(member.grant.paidAt).toLocaleDateString('vi-VN', {timeZone: 'Asia/Ho_Chi_Minh'})}</time>}
                      {member.grant?.reviewNote && !(member.grant.status === 'PAID' && member.grant.reviewNote.trim().toLocaleLowerCase('vi-VN') === 'đủ điều kiện') && (
                        <p className="mb-0 mt-1 text-xs text-[#7D715E]">
                          {member.grant.reviewNote}
                        </p>
                      )}
                      {mode === "shop" &&
                        policy.status === "APPROVED" &&
                        member.eligible &&
                        !member.grant && (
                          <button
                            className={`${button} mx-auto mt-2`}
                            disabled={busy}
                            onClick={() =>
                              void run(() =>
                                monthlyRewards.request(
                                  policy.id,
                                  member.collaboratorId,
                                ),
                              )
                            }
                          >
                            Gửi duyệt
                          </button>
                        )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!(mode === 'operator' ? results.length : policy.members.length) && (
              <p className="p-4 text-sm text-[#7D715E]">
                Không có CTV phù hợp trong danh sách.
              </p>
            )}
          </div>
          {mode === 'operator' && pageCount > 1 && <nav aria-label="Phân trang CTV thưởng tháng" className="reward-admin-pages">
            <button type="button" aria-label="Trang trước" disabled={page === 1} onClick={() => setMemberPage(page - 1)}><ChevronLeft size={15}/></button>
            {Array.from({length: Math.min(3, pageCount)}, (_, index) => firstPage + index).map(n =>
              <button key={n} type="button" aria-current={n === page ? 'page' : undefined} onClick={() => setMemberPage(n)}>{n}</button>)}
            <button type="button" aria-label="Trang sau" disabled={page === pageCount} onClick={() => setMemberPage(page + 1)}><ChevronRight size={15}/></button>
          </nav>}
        </article>
        </div>
      ))}
      </div>
      </div>
      </div>
      {creating && (
        <Modal
          isOpen
          title={resubmitting ? 'Chỉnh sửa & gửi lại chính sách' : 'Tạo thưởng doanh số tháng'}
          onClose={() => {
            if (!busy) setCreating(false);
          }}
          maxWidth="xl"
        >
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!storeId) return;
              if (rewardTooHigh) return;
              void run(async () => {
                await monthlyRewards.create(storeId, {
                  yearMonth: createMonth,
                  name,
                  targetRevenue: target,
                  rewardAmount: reward,
                });
                setSubmissionNotice({ title: resubmitting ? 'Đã gửi lại mốc thưởng' : 'Đã tạo mốc thưởng', month: createMonth.split('-').reverse().join('/'), target, reward });
                setMonth(createMonth);
              });
            }}
          >
            {baseline&&<div className="rounded border border-[#EEDFC6] bg-[#FBF5EB] p-3 text-xs text-[#7D715E]"><p className="m-0">{baseline.note}</p><div className="mt-2 flex flex-wrap gap-2">{baseline.suggestions.map(item=><button key={item.name} type="button" className={button} onClick={()=>{setTarget(String(item.targetRevenue));if(item.maxReward!=null)setReward(String(Math.floor(item.maxReward)));}}>{item.name}: {money(item.targetRevenue)}</button>)}</div>{baseline.maxMonthlyBonusRate!=null&&<p className="mb-0 mt-2">Ngân sách ngành: tối đa {baseline.maxMonthlyBonusRate}% mục tiêu = {money(Number(target)*baseline.maxMonthlyBonusRate/100)}. Vượt mức này cần Quản trị duyệt.</p>}</div>}
            {baselineError&&<p role="status" className="m-0 text-xs text-[#7D715E]">{baselineError}</p>}
            <div className="grid gap-2 text-sm">
              <span>Kỳ áp dụng</span>
              <VietnamMonthPicker
                variant="field"
                min={currentRewardMonth()}
                max="9999-12"
                value={createMonth}
                onChange={setCreateMonth}
                disabled={busy || resubmitting}
              />
            </div>
            <label className="grid gap-2 text-sm">
              Tên chính sách
              <input
                required
                minLength={3}
                maxLength={150}
                value={name}
                onChange={(event) => setName(event.target.value)}
                className={input}
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid gap-2 text-sm">
                Chỉ tiêu doanh số sạch (đ)
                <VndAmountInput
                  required
                  pattern="[1-9][0-9]{0,11}"
                  value={target}
                  onAmountChange={setTarget}
                  className={input}
                />
              </label>
              <label className="grid gap-2 text-sm">
                Tiền thưởng (đ)
                <VndAmountInput
                  required
                  pattern="[1-9][0-9]{0,11}"
                  value={reward}
                  aria-invalid={rewardTooHigh}
                  aria-describedby={rewardTooHigh ? 'monthly-reward-error' : undefined}
                  onAmountChange={setReward}
                  className={input}
                />
              </label>
            </div>
            {overIndustryBudget&&!rewardTooHigh&&<p role="status" className="m-0 text-sm text-[#93672D]">Tiền thưởng vượt ngân sách ngành; đề nghị sẽ chuyển Quản trị duyệt ngoại lệ.</p>}
            {rewardTooHigh && <p id="monthly-reward-error" role="alert" className="m-0 text-sm text-[#DC2626]">Tiền thưởng không được vượt chỉ tiêu doanh số sạch ({money(target)}).</p>}
            <p className="m-0 text-xs text-[#7D715E]">
              Gửi Quản lý vận hành / Quản trị kiểm duyệt. Thưởng tháng không tự động
              thay đổi cấp bậc CTV.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                className={button}
                onClick={() => setCreating(false)}
              >
                Hủy
              </button>
              <button type="submit" disabled={busy || rewardTooHigh} className={button}>
                {busy ? 'Đang gửi…' : resubmitting ? 'Gửi lại kiểm duyệt' : 'Gửi kiểm duyệt'}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {action && (
        <Modal
          isOpen
          title={action.title}
          onClose={() => {
            if (!busy) setAction(null);
          }}
          maxWidth="xl"
        >
          <div className="grid gap-4">
            {action.kind === "grant" && action.decision === "APPROVED" && (
              <p className="m-0 text-sm">
                Hệ thống kiểm tra lại doanh số trước khi cộng thưởng. Mỗi CTV
                chỉ được nhận một lần cho chính sách này.
              </p>
            )}
            <label className="grid gap-2 text-sm">
              {action.decision === "REJECTED"
                ? "Lý do từ chối *"
                : "Ghi chú duyệt"}
              <textarea
                rows={2}
                maxLength={500}
                value={note}
                onChange={(event) => setNote(event.target.value)}
                className={`${input} !h-auto py-2`}
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                disabled={busy}
                className={button}
                onClick={() => setAction(null)}
              >
                Hủy
              </button>
              <button
                disabled={
                  busy || (action.decision === "REJECTED" && !note.trim())
                }
                className={button}
                onClick={() =>
                  void run(() =>
                    action.kind === "policy"
                      ? monthlyRewards.reviewPolicy(
                          action.id,
                          action.decision,
                          note,
                        )
                      : monthlyRewards.reviewGrant(
                          action.id,
                          action.decision,
                          note,
                        ),
                    action.kind === 'policy'
                      ? `${action.decision === 'APPROVED' ? 'Đã duyệt' : 'Đã từ chối'} chính sách tháng ${(data?.policies.find(policy => policy.id === action.id)?.yearMonth || month).split('-').reverse().join('/')}`
                      : action.decision === 'APPROVED' ? 'Đã duyệt và cộng thưởng vào ví CTV' : 'Đã từ chối đề nghị thưởng CTV',
                  )
                }
              >
                Xác nhận
              </button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}
