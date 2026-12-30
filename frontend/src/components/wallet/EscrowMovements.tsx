import { useEffect, useState } from 'react';
import { Copy, Clock3, LockKeyhole, Info } from 'lucide-react';
import { cachedEscrowMovements, loadEscrowMovements, type EscrowMovementReport as Report, type Movement } from '../../services/escrow-movements.service';

const money = (value: string) => `${Number(value).toLocaleString('vi-VN')} ₫`;
const dateTime = (value: string) => new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const bucketName = (bucket: string) => ({ AVAILABLE: 'Khả dụng', PENDING: 'Chờ đối soát', SHOPPING: 'Ví mua sắm' })[bucket] || bucket;
function WalletBalanceChange({ balance }: { balance?: { before: string; after: string } }) {
  return <div aria-label="Tổng tiền ví CTV trước và sau bút toán" className="mt-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1 border-t border-[#EAE4D7] pt-2.5 text-[11px] text-[#7D715E]" title="Tổng tiền khả dụng, chờ đối soát và chờ chỉ tiêu tại thời điểm này; không gồm ví mua sắm. Tổng này không phải số tiền được rút.">
    <span>Ví CTV</span>
    {balance ? <span className="tabular-nums">{money(balance.before)} <span className="px-1" aria-label="chuyển thành">→</span> <strong className="text-[#1A1612]">{money(balance.after)}</strong></span> : <span>Chưa đủ dữ liệu số dư.</span>}
  </div>;
}
function label(row: Movement) {
  if (row.referenceType === 'VOUCHER_COMMISSION_FIX') return 'Bổ sung thù lao · Mã ưu đãi do cửa hàng tài trợ';
  if (row.transactionType === 'REVERSAL') return 'Thu hồi thù lao';
  if (row.transactionType === 'COMMISSION_APPROVED') return Number(row.amount) < 0 ? 'Chuyển khỏi ngăn chờ' : 'Giải tỏa vào khả dụng';
  if (row.transactionType === 'COMMISSION_PENDING') return 'Ghi nhận thù lao';
  return 'Điều chỉnh thù lao';
}

export function EscrowMovements({ commissionId, expectedDealAmount = 0 }: { commissionId: string; expectedDealAmount?: number }) {
  const [page, setPage] = useState(1);
  const [report, setReport] = useState<Report | null>(() => cachedEscrowMovements(commissionId));
  const [loading, setLoading] = useState(() => !cachedEscrowMovements(commissionId));
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [copied, setCopied] = useState('');
  const [view, setView] = useState(0);
  useEffect(() => {
    let live = true;
    const cached = reload ? null : cachedEscrowMovements(commissionId, page);
    setLoading(!cached); setError(''); setReport(cached); setView(0);
    loadEscrowMovements(commissionId, page, reload > 0)
      .then(next => { if (live) setReport(next); })
      .catch((error: { code?: string }) => { if (live) setError(error.code === 'ECONNABORTED' ? 'Máy chủ phản hồi chậm. Vui lòng thử lại.' : 'Không tải được bút toán. Vui lòng thử lại.'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [commissionId, page, reload]);
  const hasDeal = Boolean(expectedDealAmount > 0 || (report && (Number(report.dealHold?.amount) > 0 || report.dealMovements?.length)));
  const views = Math.max(1, Math.max(report?.items.length ?? 0, report?.dealMovements?.length ?? 0));
  const pagerButton = 'min-h-9 rounded-md border border-[#EAE4D7] bg-white px-3 text-xs text-[#795A2D] hover:bg-[#FBF5EB] disabled:opacity-40';
  return <section aria-label="Biến động tiền" className="escrow-movements min-w-0 bg-white">
    <div className={`escrow-money-panels grid items-stretch gap-3 ${hasDeal ? 'sm:grid-cols-2' : ''}`}>
    <section aria-label="Bút toán ví" className="min-w-0 rounded-md border border-[#EAE4D7] bg-white">
    <header className="flex min-h-11 items-center justify-between gap-2 border-b border-[#EAE4D7] bg-[#FAF8F5] px-3 py-2"><h4 className="m-0 flex items-center gap-2 text-[13px] font-semibold"><Clock3 size={15} className="shrink-0 text-[#B88E4F]" />Thù lao tiêu chuẩn</h4><span className="shrink-0 text-[11px] text-[#7D715E]">{report ? `${report.total} bút toán` : ''}</span></header>
    {loading && <p role="status" className="p-4 text-sm text-[#7D715E]">Đang tải bút toán…</p>}
    {error && <div role="alert" className="p-4 text-sm text-[#DC2626]">{error} <button type="button" onClick={() => setReload(value => value + 1)} className="underline">Thử lại</button></div>}
    {report?.items.length === 0 && <p className="p-4 text-sm text-[#7D715E]">Chưa có bút toán liên kết với khoản thù lao này.</p>}
    <div className="divide-y divide-[#EAE4D7] px-3">
      {report?.items.slice(view, view + 1).map(row => <article key={row.id} className="py-3 text-xs">
        <div className="flex items-start justify-between gap-2"><div className="min-w-0"><span className="text-xs text-[#7D715E]" title={label(row)}>{row.transactionType === 'COMMISSION_PENDING' ? bucketName(row.balanceBucket) : label(row)}</span><p className="mb-0 mt-1 text-[11px] text-[#7D715E]">{dateTime(row.createdAt)}</p></div><div className="flex shrink-0 items-center gap-1.5"><strong className={`text-base tabular-nums ${Number(row.amount) < 0 ? 'text-[#DC2626]' : 'text-[#1A1612]'}`}>{Number(row.amount) > 0 ? '+' : ''}{money(row.amount)}</strong><button type="button" title={copied === row.id ? 'Đã sao chép' : `Sao chép mã bút toán: ${row.id}`} aria-label="Sao chép mã bút toán" onClick={() => void navigator.clipboard.writeText(row.id).then(() => setCopied(row.id)).catch(() => setCopied(''))} className="inline-flex size-7 items-center justify-center rounded border border-[#EAE4D7] text-[#7D715E] hover:bg-[#FBF5EB]">{copied === row.id ? '✓' : <Copy size={12} />}</button></div></div>
        <WalletBalanceChange balance={report?.walletBalances?.[row.id]} />
      </article>)}
    </div>
    </section>
    {hasDeal && <section aria-label="Biến động thỏa thuận đang giữ" className="min-w-0 rounded-md border border-[#EAE4D7] bg-white">
      <header className="flex min-h-11 items-center justify-between gap-2 border-b border-[#EAE4D7] bg-[#FAF8F5] px-3 py-2"><h4 className="m-0 flex items-center gap-2 text-[13px] font-semibold text-[#1A1612]"><LockKeyhole size={15} className="shrink-0 text-[#B88E4F]" />Chênh lệch thỏa thuận</h4><span className="shrink-0 text-[11px] text-[#7D715E]" title="Trạng thái hiện tại của khoản thỏa thuận thuộc đơn này">{!report?'Đang tải':report.dealHold?.isHeld ? report.dealHold.status === 'QUALIFIED' ? 'Chờ đối soát' : 'Chờ chỉ tiêu' : 'Đã xử lý'}</span></header>
      {loading&&<p role="status" className="p-4 text-sm text-[#7D715E]">Đang tải biến động thỏa thuận…</p>}
      <div className="px-3 pb-1">
      {report?.dealMovements?.length ? report.dealMovements.slice(view, view + 1).map(row => <article key={row.id} className="py-3 text-xs">
        <div className="flex items-start justify-between gap-2"><div><span className="text-xs text-[#7D715E]">{row.kind === 'HELD' ? 'Ghi nhận' : row.kind === 'RELEASED' ? 'Giải tỏa sang khả dụng' : 'Thu hồi'}</span><p className="mb-0 mt-1 text-[11px] text-[#7D715E]">{dateTime(row.createdAt)}</p></div><strong className={`shrink-0 text-base tabular-nums ${Number(row.amount) < 0 && row.kind !== 'RELEASED' ? 'text-[#DC2626]' : 'text-[#795A2D]'}`}>{Number(row.amount) > 0 ? '+' : ''}{money(row.amount)}</strong></div>
        <WalletBalanceChange balance={report.walletBalances?.[row.id]} />
      </article>) : report&&page === 1 ? <p className="m-0 flex items-start gap-1.5 pt-3 pb-3 text-xs text-[#7D715E]"><Info size={13} className="mt-0.5 shrink-0" />Khoản cũ chưa lưu số dư trước–sau của ngăn thỏa thuận.</p> : null}
      {Boolean(report?.dealMovements?.length) && view >= report!.dealMovements!.length && <p className="text-xs text-[#7D715E]">Không có biến động thỏa thuận ở trang này.</p>}
      </div>
    </section>}
    </div>
    {report && <p className="mb-0 mt-2 text-[11px] leading-5 text-[#7D715E]">Ví CTV gồm tiền khả dụng, chờ đối soát và chờ chỉ tiêu.</p>}
    {report && (views > 1 || report.total > report.limit || report.hasMoreDealMovements || page > 1) && <nav aria-label="Phân trang biến động tiền" className="mt-3 flex items-center justify-between gap-2 text-xs text-[#7D715E]"><button type="button" disabled={(page === 1 && view === 0) || loading} onClick={() => view > 0 ? setView(value => value - 1) : setPage(value => value - 1)} className={pagerButton}>Trước</button><span>Trang {page}{views > 1 ? ` · Mục ${view + 1}/${views}` : ''}</span><button type="button" disabled={loading || (view + 1 >= views && page * report.limit >= report.total && !report.hasMoreDealMovements)} onClick={() => view + 1 < views ? setView(value => value + 1) : setPage(value => value + 1)} className={pagerButton}>Sau</button></nav>}
  </section>;
}
