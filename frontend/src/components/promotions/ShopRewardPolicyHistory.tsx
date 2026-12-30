import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronRight, Trophy, Check, MessageSquareText } from 'lucide-react';
import { monthlyRewards, type RewardPolicyHistory } from '../../services/monthly-rewards.service';
import { Modal } from '../ui/Modal';
import { toast } from '../../utils/toast';

const labels: Record<string, string> = { PENDING: 'Chờ kiểm duyệt', APPROVED: 'Đã duyệt', REJECTED: 'Đã từ chối' };
const money = (amount: string) => `${Number(amount).toLocaleString('vi-VN')} ₫`;

export function ShopRewardPolicyHistory({storeId, revision, month, onSelect, onReviewed}: {storeId: string; revision: number; month: string; onSelect: (month: string) => void; onReviewed?: () => void}) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<RewardPolicyHistory | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [allPolicies, setAllPolicies] = useState<RewardPolicyHistory['items']>([]);
  const [reviewNotice, setReviewNotice] = useState<RewardPolicyHistory['items'][number] | null>(null);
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
      setAllPolicies(records);
      setData({ ...first, page, items: records.slice((page - 1) * first.pageSize, page * first.pageSize) });
      if (changed) {
        setReviewNotice(changed);
        toast.info(`Mốc thưởng tháng ${changed.yearMonth.split('-').reverse().join('/')} ${changed.status === 'REJECTED' ? 'đã bị từ chối' : 'đã được duyệt'}.`);
        reviewedCallback.current?.();
      }
    })
      .catch(() => { if (live) setError('Không tải được các mốc thưởng.'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [storeId, page, revision, retry]);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const notice = reviewNotice ?? allPolicies.find(policy => policy.status === 'REJECTED');
  return <>
    <section aria-label="Các kỳ thưởng của cửa hàng" className="!rounded border border-[#EAE4D7] bg-white [&_button]:!rounded">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE4D7] px-4 py-3"><div className="flex items-center gap-2.5"><Trophy size={18} className="text-[#B88E4F]" /><h3 className="m-0 text-sm font-semibold">Kỳ thưởng <span className="ml-1 text-xs font-normal text-[#7D715E]">{data ? `${data.total} kỳ đã tạo` : '…'}</span></h3></div><div className="flex flex-wrap items-center gap-3">{Object.entries(labels).map(([status, label]) => <span key={status} className="inline-flex items-center gap-1.5 text-[11px] text-[#7D715E]"><span aria-hidden="true" className={`size-1.5 ${status === 'REJECTED' ? 'bg-[#DC2626]' : status === 'PENDING' ? 'bg-[#C59B58]' : 'bg-[#7D715E]'}`} />{label}<strong className="font-semibold tabular-nums text-[#1A1612]">{allPolicies.filter(policy => policy.status === status).length}</strong></span>)}<button type="button" aria-label="Mốc thưởng đã tạo" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} className="inline-flex min-h-8 items-center gap-1 border border-[#EAE4D7] bg-white px-2.5 text-xs text-[#795A2D] hover:bg-[#FBF5EB]">Xem tất cả<ChevronRight size={13} /></button></div></header>
      <div className="flex flex-wrap items-center gap-2 px-4 py-2.5">{(data?.items ?? []).map(policy => <button type="button" key={policy.id} title={labels[policy.status] ?? policy.status} aria-label={`Tháng ${policy.yearMonth.split('-').reverse().join('/')} · ${labels[policy.status] ?? policy.status}`} aria-pressed={policy.yearMonth === month} onClick={() => onSelect(policy.yearMonth)} className="inline-flex h-9 min-w-[116px] items-center justify-center gap-2 border border-[#EAE4D7] bg-white px-3 text-xs transition-colors hover:border-[#C59B58] aria-pressed:border-[#C59B58] aria-pressed:bg-[#FBF5EB]"><span aria-hidden="true" className={`size-1.5 shrink-0 ${policy.status === 'REJECTED' ? 'bg-[#DC2626]' : policy.status === 'PENDING' ? 'bg-[#C59B58]' : 'bg-[#7D715E]'}`} /><strong className="font-medium tabular-nums">{policy.yearMonth.split('-').reverse().join('/')}</strong><span className="inline-flex size-3.5 shrink-0 items-center justify-center text-[#B88E4F]">{policy.yearMonth === month && <Check size={13} />}</span></button>)}</div>
      {error && <p role="alert" className="text-xs text-[#DC2626]">{error}</p>}
      {loading && !data && <p role="status" className="text-xs text-[#7D715E]">Đang tải các kỳ thưởng…</p>}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EAE4D7] px-4 py-2"><span className="inline-flex items-center gap-2 text-[11px] text-[#7D715E]">Kỳ đang xem <strong className="border-l border-[#EAE4D7] pl-2 font-medium tabular-nums text-[#1A1612]">{month.split('-').reverse().join('/')}</strong><span>· {allPolicies.filter(policy => policy.yearMonth === month).length} mốc</span></span>
      {pages > 1 && <div className="flex items-center gap-2 text-xs text-[#7D715E]"><button type="button" disabled={page <= 1 || loading} onClick={() => setPage(value => value - 1)} className="min-h-8 rounded border border-[#EAE4D7] px-3 disabled:opacity-40">Trước</button>{page}/{pages}<button type="button" disabled={page >= pages || loading} onClick={() => setPage(value => value + 1)} className="min-h-8 rounded border border-[#EAE4D7] px-3 disabled:opacity-40">Sau</button></div>}
      </div>
      {notice && <div role="status" className="mx-4 mb-3 flex flex-wrap items-center justify-between gap-2 border border-[#EEDFC6] bg-[#FBF5EB] px-3 py-2 text-xs"><div className="flex min-w-0 flex-1 items-start gap-2"><MessageSquareText size={15} className="mt-0.5 shrink-0 text-[#B88E4F]" /><div className="min-w-0"><span className="font-medium text-[#795A2D]">Kết quả xét duyệt · {notice.yearMonth.split('-').reverse().join('/')}</span><span className={`ml-2 inline-flex border-l border-[#EEDFC6] pl-2 text-[11px] ${notice.status === 'REJECTED' ? 'text-[#DC2626]' : 'text-[#7D715E]'}`}>{labels[notice.status]}</span>{notice.reviewNote && <p className="mb-0 mt-1 break-words leading-5 text-[#7D715E]">{notice.reviewNote}</p>}</div></div><button type="button" onClick={() => onSelect(notice.yearMonth)} className="inline-flex min-h-8 shrink-0 items-center gap-1 border border-[#EEDFC6] bg-white px-2.5 text-[#795A2D]">Xem chi tiết<ChevronRight size={13} /></button></div>}
    </section>
    {open && createPortal(<Modal isOpen title="Mốc thưởng đã tạo" subtitle={data ? `${data.total} mốc` : undefined} maxWidth="3xl" stickyHeader className="w-full sm:max-w-[760px]" bodyClassName="p-0!" onClose={() => setOpen(false)}>
      <section aria-label="Các mốc thưởng đã tạo">
        {loading ? <p role="status" className="m-0 p-6 text-center text-sm text-[#7D715E]">Đang tải mốc thưởng…</p> : error ? <p role="alert" className="m-0 p-5 text-sm text-[#DC2626]">{error} <button type="button" className="ml-2 underline" onClick={() => setRetry(v => v + 1)}>Thử lại</button></p> : !data?.items.length ? <p className="m-0 p-6 text-center text-sm text-[#7D715E]">Cửa hàng chưa tạo mốc thưởng nào.</p> : <>
          <div aria-hidden="true" className="hidden grid-cols-[1.1fr_1fr_1fr_150px] gap-4 border-b border-[#EAE4D7] bg-[#FAF8F5] px-5 py-3 text-xs text-[#7D715E] sm:grid"><span>Kỳ thưởng</span><span className="text-right">Mốc doanh số</span><span className="text-right">Tiền thưởng</span><span className="pl-2">Trạng thái</span></div>
          <div className="divide-y divide-[#EAE4D7]">{data.items.map(policy => <button key={policy.id} type="button" aria-label={`Xem mốc thưởng tháng ${policy.yearMonth}`} aria-current={policy.yearMonth === month ? 'true' : undefined} onClick={() => { setOpen(false); onSelect(policy.yearMonth); }} className={`grid min-h-[64px] w-full grid-cols-2 items-center gap-x-4 gap-y-2 border-0 px-5 py-3 text-left text-[13px] transition-colors sm:grid-cols-[1.1fr_1fr_1fr_150px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#C59B58] ${policy.yearMonth === month ? 'bg-[#FBF5EB]' : 'bg-white hover:bg-[#FAF8F5]'}`}>
            <span className="min-w-0"><strong className="font-semibold text-[#1A1612]">{policy.yearMonth.split('-').reverse().join('/')}</strong>{policy.name.trim().toLocaleLowerCase('vi-VN') !== 'thưởng doanh số tháng' && <span className="mt-0.5 block text-xs text-[#7D715E]">{policy.name}</span>}<time dateTime={policy.createdAt} className="mt-0.5 block text-[11px] text-[#7D715E]">Tạo {new Date(policy.createdAt).toLocaleDateString('vi-VN', {timeZone: 'Asia/Ho_Chi_Minh'})}</time></span>
            <span className="text-right font-medium tabular-nums text-[#1A1612]"><span className="mb-0.5 block text-[11px] font-normal text-[#7D715E] sm:hidden">Mốc doanh số</span>{money(policy.targetRevenue)}</span>
            <span className="text-right font-semibold tabular-nums text-[#715126]"><span className="mb-0.5 block text-[11px] font-normal text-[#7D715E] sm:hidden">Tiền thưởng</span>{money(policy.rewardAmount)}</span>
            <span className="flex items-center justify-between gap-1 sm:pl-2"><span className={`inline-flex whitespace-nowrap rounded-md border px-2 py-1 text-[11px] ${policy.status === 'REJECTED' ? 'border-[#DC2626]/20 text-[#DC2626]' : 'border-[#EEDFC6] text-[#715126]'}`}>{labels[policy.status] || policy.status}</span><ChevronRight size={14} className="shrink-0 text-[#7D715E]"/></span>
          </button>)}</div>
          {pages > 1 && <footer className="flex items-center justify-end gap-3 border-t border-[#EAE4D7] px-5 py-3 text-xs text-[#7D715E]"><button type="button" disabled={page <= 1} onClick={() => setPage(v => v - 1)} className="h-8 rounded-lg border border-[#EAE4D7] px-3 disabled:opacity-40">Trước</button><span>{page}/{pages}</span><button type="button" disabled={page >= pages} onClick={() => setPage(v => v + 1)} className="h-8 rounded-lg border border-[#EAE4D7] px-3 disabled:opacity-40">Sau</button></footer>}
        </>}
      </section>
    </Modal>, document.body)}
  </>;
}
