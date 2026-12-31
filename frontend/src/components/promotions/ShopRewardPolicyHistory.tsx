import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, CalendarDays, ListFilter, Trophy } from 'lucide-react';
import { monthlyRewards, type RewardPolicyHistory } from '../../services/monthly-rewards.service';
import { Modal } from '../ui/Modal';
import { toast } from '../../utils/toast';

const labels: Record<string, string> = { PENDING: 'Chờ kiểm duyệt', APPROVED: 'Đã duyệt', REJECTED: 'Đã từ chối' };
const money = (amount: string) => `${Number(amount).toLocaleString('vi-VN')} ₫`;

export function ShopRewardPolicyHistory({storeId, revision, month, onSelect, onReviewed}: {storeId: string; revision: number; month: string; onSelect: (policy: RewardPolicyHistory['items'][number]) => void; onReviewed?: () => void}) {
  const intentTimer = useRef<number | undefined>(undefined);
  const cancelIntent = () => window.clearTimeout(intentTimer.current);
  useEffect(() => () => window.clearTimeout(intentTimer.current), [storeId, month, revision]);
  const warm = (period: string) => {
    cancelIntent();
    if (period === month || monthlyRewards.cached(period, storeId)) return;
    intentTimer.current = window.setTimeout(() => {
      // The selected period's loader handles errors and shares any pending request.
      void monthlyRewards.list(period, storeId).catch(() => undefined);
    }, 90);
  };
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<RewardPolicyHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const allPolicies = data?.items ?? [];
  const previousStatuses = useRef(new Map<string, string>());
  const reviewedCallback = useRef(onReviewed);
  reviewedCallback.current = onReviewed;
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') setRetry(value => value + 1); };
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => { clearInterval(timer); window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  useEffect(() => { setPage(1); }, [storeId, revision]);
  useEffect(() => {
    let live = true;
    setLoading(true); setError('');
    monthlyRewards.policyHistory(storeId, 1).then(async first => {
      const records = [...first.items];
      for (let next = 2; next <= Math.ceil(first.total / first.pageSize); next++) {
        if (!live) return;
        records.push(...(await monthlyRewards.policyHistory(storeId, next)).items);
      }
      if (!live) return;
      const changed = records.find(policy => previousStatuses.current.get(policy.id) === 'PENDING' && ['APPROVED', 'REJECTED'].includes(policy.status));
      previousStatuses.current = new Map(records.map(policy => [policy.id, policy.status]));
      setData({ ...first, items: records });
      if (changed) {
        toast.info(`Mốc thưởng tháng ${changed.yearMonth.split('-').reverse().join('/')} ${changed.status === 'REJECTED' ? 'đã bị từ chối' : 'đã được duyệt'}.`);
        reviewedCallback.current?.();
      }
    })
      .catch(() => { if (live) setError('Không tải được các mốc thưởng.'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [storeId, revision, retry]);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const currentPage = Math.min(page, pages);
  const pageSize = data?.pageSize ?? 5;
  const visible = allPolicies.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const rejected = allPolicies.filter(p => p.status === 'REJECTED').length;
  return <>
    <section aria-label="Các kỳ thưởng của cửa hàng" className="reward-periods">
      <header>
        <h3>Kỳ thưởng <span>{data?.total ?? '…'}</span></h3>
        <button type="button" aria-label="Mốc thưởng đã tạo" title="Xem tất cả kỳ thưởng" aria-haspopup="dialog" aria-expanded={open} onClick={() => { setPage(1); setOpen(true); }}>
          <ListFilter size={18}/>{rejected > 0 && <i className="reward-alert-dot" aria-label={`${rejected} kỳ bị từ chối`}/>}
        </button>
      </header>
      {error ? <p role="alert">{error} <button onClick={() => setRetry(v => v + 1)}>Thử lại</button></p>
        : !allPolicies.length && <p>{loading ? 'Đang tải…' : 'Chưa có kỳ thưởng.'}</p>}
      <div className="reward-months">
        {allPolicies.map(policy => {
          const period = policy.yearMonth.split('-').reverse().join('/');
          return <button type="button" key={policy.id} aria-label={`Tháng ${period} · ${labels[policy.status] ?? policy.status}`}
            onPointerEnter={() => warm(policy.yearMonth)} onPointerLeave={cancelIntent}
            onFocus={() => warm(policy.yearMonth)} onBlur={cancelIntent}
            aria-pressed={policy.yearMonth === month} onClick={() => onSelect(policy)} data-state={policy.status}>
            <CalendarDays size={16}/><strong>{period}</strong>
            <span className="reward-state" data-state={policy.status}>{policy.status === 'REJECTED' ? 'Từ chối' : policy.status === 'PENDING' ? 'Chờ duyệt' : labels[policy.status] ?? policy.status}</span>
          </button>;
        })}
      </div>
    </section>
    {open && createPortal(<Modal isOpen title="Mốc thưởng đã tạo" icon={<Trophy size={20}/>} subtitle={data ? `${data.total} mốc` : undefined} maxWidth="3xl" stickyHeader className="reward-window reward-period-dialog" bodyClassName="p-0!" onClose={() => setOpen(false)}>
      <section aria-label="Các mốc thưởng đã tạo">
        {loading && !data ? <p role="status" className="m-0 p-6 text-center text-sm text-[#7D715E]">Đang tải mốc thưởng…</p> : error ? <p role="alert" className="m-0 p-5 text-sm text-[#DC2626]">{error} <button type="button" className="ml-2 underline" onClick={() => setRetry(v => v + 1)}>Thử lại</button></p> : !data?.items.length ? <p className="m-0 p-6 text-center text-sm text-[#7D715E]">Shop chưa tạo mốc thưởng nào.</p> : <>
          <div aria-hidden="true" className="hidden grid-cols-[1.1fr_1fr_1fr_150px] gap-4 border-b border-[#EAE4D7] bg-[#FAF8F5] px-5 py-3 text-xs text-[#7D715E] sm:grid"><span>Kỳ thưởng</span><span className="text-right">Mốc doanh số</span><span className="text-right">Tiền thưởng</span><span className="pl-2 text-center">Trạng thái</span></div>
          <div className="reward-page-rows divide-y divide-[#EAE4D7]">{visible.map(policy => <button key={policy.id} type="button" aria-label={`Xem mốc thưởng tháng ${policy.yearMonth}`} aria-current={policy.yearMonth === month ? 'true' : undefined} onClick={() => { setOpen(false); onSelect(policy); }} className={`grid min-h-[64px] w-full grid-cols-2 items-center gap-x-4 gap-y-2 border-0 px-5 py-3 text-left text-[13px] transition-colors sm:grid-cols-[1.1fr_1fr_1fr_150px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#C59B58] ${policy.yearMonth === month ? 'bg-[#FBF5EB]' : 'bg-white hover:bg-[#FAF8F5]'}`}>
            <span className="min-w-0"><strong className="font-semibold text-[#1A1612]">{policy.yearMonth.split('-').reverse().join('/')}</strong>{policy.name.trim().toLocaleLowerCase('vi-VN') !== 'thưởng doanh số tháng' && <span className="mt-0.5 block text-xs text-[#7D715E]">{policy.name}</span>}<time dateTime={policy.createdAt} className="mt-0.5 block text-[11px] text-[#7D715E]">Tạo {new Date(policy.createdAt).toLocaleDateString('vi-VN', {timeZone: 'Asia/Ho_Chi_Minh'})}</time></span>
            <span className="text-right font-medium tabular-nums text-[#1A1612]"><span className="mb-0.5 block text-[11px] font-normal text-[#7D715E] sm:hidden">Mốc doanh số</span>{money(policy.targetRevenue)}</span>
            <span className="text-right font-semibold tabular-nums text-[#715126]"><span className="mb-0.5 block text-[11px] font-normal text-[#7D715E] sm:hidden">Tiền thưởng</span>{money(policy.rewardAmount)}</span>
            <span className="flex items-center justify-between gap-1 sm:pl-2"><span className="reward-state" data-state={policy.status}>{labels[policy.status] || policy.status}</span><ChevronRight size={14} className="shrink-0 text-[#7D715E]"/></span>
          </button>)}</div>
          {pages > 1 && <footer className="flex items-center justify-end gap-3 border-t border-[#EAE4D7] px-5 py-3 text-xs text-[#7D715E]"><button type="button" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)} className="h-8 rounded-lg border border-[#EAE4D7] px-3 disabled:opacity-40">Trước</button><span>{currentPage} / {pages}</span><button type="button" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)} className="h-8 rounded-lg border border-[#EAE4D7] px-3 disabled:opacity-40">Sau</button></footer>}
        </>}
      </section>
    </Modal>, document.body)}
  </>;
}
