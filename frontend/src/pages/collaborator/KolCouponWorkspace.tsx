import './coupon-design.css';
import { ToolkitMenu } from './ToolkitMenu';
import { Trash2, ExternalLink, CircleCheck, Lock, Clock, Hourglass, CircleX, PauseCircle } from 'lucide-react';
import { ToolkitMetrics } from './ToolkitLayout';
import { Ticket, CalendarClock, TicketCheck, BarChart3 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Copy, Layers, History, Search, Store, Tag } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { couponService, type CouponItem, type CouponStatus } from '../../services/coupon.service';

type Coupon = CouponItem & { totalSales?: number; totalCommission?: number };
type Summary = { totalSales: number; totalCommission: number; totalOrders: number };
const money = (value: unknown) => value == null ? 'Chưa có dữ liệu' : `${Number(value).toLocaleString('vi-VN')} đ`;
const date = (value?: string | null, fallback = 'Không giới hạn') => value ? new Date(value).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day:'2-digit', month:'2-digit', year:'numeric' }) : fallback;
const labels: Record<CouponStatus, string> = { ACTIVE: 'Đang áp dụng', PENDING_APPROVAL: 'Chờ cửa hàng thiết lập', PENDING_ADMIN_APPROVAL: 'Chờ quản lý duyệt', PENDING_BLOCK_APPROVAL: 'Chờ duyệt hủy mã', PAUSED: 'Tạm ngưng', REJECTED: 'Đã từ chối', BLOCKED: 'Đã khóa', EXPIRED: 'Hết hạn / Đã thay thế', DELETED: 'Đã xóa' };
const HISTORY_STATUSES = new Set<CouponStatus>(['EXPIRED', 'REJECTED', 'BLOCKED', 'DELETED']);
const filters = [
  ['ALL', 'Tất cả'],
  ['ACTIVE', 'Đang chạy'],
  ['PENDING_APPROVAL', 'Chờ duyệt'],
  ['PAUSED', 'Tạm ngưng'],
  ['HISTORY', 'Lịch sử'],
] as const;
type FilterKey = (typeof filters)[number][0];
const usageLabels: Record<string, string> = { USED: 'Đã dùng', RESERVED: 'Đang giữ lượt', CANCELLED: 'Đã hủy', PARTIALLY_REFUNDED: 'Hoàn một phần', REFUNDED: 'Đã hoàn tiền' };
function effectiveStatus(c: Coupon): CouponStatus {
  return ['ACTIVE', 'PAUSED', 'PENDING_BLOCK_APPROVAL'].includes(c.status) && c.expiresAt && new Date(c.expiresAt).getTime() <= Date.now() ? 'EXPIRED' : c.status;
}
function isHistoryStatus(status: CouponStatus): boolean {
  return HISTORY_STATUSES.has(status);
}
function matchesStatusFilter(filter: FilterKey, status: CouponStatus): boolean {
  if (filter === 'ALL') return true;
  if (filter === 'HISTORY') return isHistoryStatus(status);
  if (filter === 'PENDING_APPROVAL') return status === 'PENDING_APPROVAL' || status === 'PENDING_ADMIN_APPROVAL';
  return filter === status;
}
export function KolCouponWorkspace({ coupons, summary, loading, error, copiedCode, onCopy, onRetry, onDelete }: {
  coupons: Coupon[]; summary: Summary; loading: boolean; error: string; copiedCode: string | null;
  onCopy: (code: string) => void; onRetry: () => void; onDelete: (coupon: Coupon) => void;
}) {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<FilterKey>('ALL');
  const [params] = useSearchParams();
  const scopedStore = params.get('storeId') || 'ALL';
  const [selectedStoreId, setSelectedStoreId] = useState(scopedStore);
  useEffect(() => setSelectedStoreId(scopedStore), [scopedStore]);
  const [page, setPage] = useState(1);
  const [details, setDetails] = useState<Coupon | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const detailId = details?.id;
  useEffect(() => {
    if (!detailId) return;
    let cancelled = false;
    setDetailLoading(true);
    setDetailError('');
    couponService.getKolCouponDetail(detailId).then(raw => {
      const fresh = (raw as unknown as { data?: CouponItem }).data ?? raw;
      if (!cancelled) setDetails(current => current?.id === detailId ? { ...current, ...fresh } : current);
    }).catch(() => { if (!cancelled) setDetailError('Không tải được chi tiết mới nhất. Vui lòng mở lại mã.'); })
      .finally(() => { if (!cancelled) setDetailLoading(false); });
    return () => { cancelled = true; };
  }, [detailId]);

  const storeOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string; logoUrl?: string | null }>();
    for (const c of coupons) {
      const sid = c.store?.id || c.storeId || 'unknown';
      if (!map.has(sid)) {
        map.set(sid, { id: sid, name: c.store?.name || 'Cửa hàng đối tác', logoUrl: c.store?.logoUrl });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }, [coupons]);

  const historyCount = useMemo(
    () => coupons.filter(c => isHistoryStatus(effectiveStatus(c))).length,
    [coupons]
  );

  const matchingCoupons = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('vi-VN');
    return coupons.filter(c => {
      const sid = c.store?.id || c.storeId || 'unknown';
      const matchesStore = selectedStoreId === 'ALL' || sid === selectedStoreId;
      const matchesQuery = !q || `${c.displayCode} ${c.codeNormalized} ${c.store?.name ?? ''}`.toLocaleLowerCase('vi-VN').includes(q);
      return matchesStore && matchesQuery;
    });
  }, [coupons, search, selectedStoreId]);
  const matchingStatuses = useMemo(() => matchingCoupons.map(effectiveStatus), [matchingCoupons]);
  const filtered = useMemo(
    () => matchingCoupons.filter((_, index) => matchesStatusFilter(status, matchingStatuses[index])),
    [matchingCoupons, matchingStatuses, status],
  );

  const pages = Math.max(1, Math.ceil(filtered.length / 10));
  const currentPage = Math.min(page, pages);
  useEffect(() => setPage(1), [search, status, selectedStoreId]);

  const pagedCoupons = useMemo(
    () => filtered.slice((currentPage - 1) * 10, currentPage * 10),
    [filtered, currentPage]
  );

  const active = coupons.filter(c => effectiveStatus(c) === 'ACTIVE').length;
  const occupied = active + coupons.filter(c => effectiveStatus(c) === 'PENDING_BLOCK_APPROVAL' &&
    (!c.statusBeforeBlock || c.statusBeforeBlock === 'ACTIVE')).length;
  const pending = coupons.filter(c => ['PENDING_APPROVAL', 'PENDING_ADMIN_APPROVAL'].includes(effectiveStatus(c))).length;
  const discount = (c: Coupon) => c.discountType === 'PERCENTAGE' ? `${Number(c.discountValue)}%` : money(c.discountValue);
  const statusText = (c: Coupon) => effectiveStatus(c) === 'EXPIRED' && c.expiresAt && Date.parse(c.expiresAt) <= Date.now()
    ? 'Hết hạn' : labels[effectiveStatus(c)];
  const copy = (c: Coupon) => <button type="button" aria-label={'Sao chép mã '+c.displayCode} onClick={()=>onCopy(c.displayCode)}>{copiedCode===c.displayCode?<Check/>:<Copy/>}</button>;
  return <section className="kc-workspace">
    <ToolkitMetrics label="Thống kê mã ưu đãi" items={[
      ['Tổng mã', loading && !coupons.length ? '—' : coupons.length, Ticket, `${pending} mã chờ duyệt · ${historyCount} mã lịch sử`],
      ['Mã hoạt động', loading && !coupons.length ? '—' : `${occupied} / 3`, TicketCheck, `${summary.totalOrders} đơn được ghi nhận`],
      ['Sắp hết hạn', loading && !coupons.length ? '—' : coupons.filter(c=>effectiveStatus(c)==='ACTIVE' && c.expiresAt && new Date(c.expiresAt).getTime() <= Date.now()+7*86400000).length, CalendarClock, 'Trong 7 ngày tới'],
      ['Lượt sử dụng', loading && !coupons.length ? '—' : coupons.reduce((sum,c)=>sum+Number(c.usageCount || 0),0), BarChart3, 'Tổng lượt đã áp dụng'],
    ]}/>
    <div className="tm-panel">
      <div className="tm-tools tm-coupon-tools">
        <label><Search/><input aria-label="Tìm mã ưu đãi hoặc cửa hàng" placeholder="Tìm mã ưu đãi, cửa hàng..." value={search} onChange={e=>setSearch(e.target.value)}/></label>
        <label><Layers/><select aria-label="Lọc trạng thái mã" value={status} onChange={e=>setStatus(e.target.value as FilterKey)}>
          {filters.map(([key, label]) => {
            const count = matchingStatuses.filter(value => matchesStatusFilter(key, value)).length;
            return <option key={key} value={key}>{key === 'ALL' ? 'Tất cả trạng thái' : label} ({loading && !coupons.length ? '—' : count.toLocaleString('vi-VN')})</option>;
          })}
        </select></label>
        <label><Store/><select aria-label="Lọc theo cửa hàng" value={selectedStoreId} onChange={e=>setSelectedStoreId(e.target.value)}>
          <option value="ALL">Tất cả cửa hàng</option>
          {storeOptions.map(st=><option key={st.id} value={st.id}>{st.name}</option>)}
        </select></label>
      </div>
    {error ? <div className="kc-empty" role="alert">{error}<button type="button" onClick={onRetry}>Thử lại</button></div> : loading && !coupons.length ? <div className="kc-empty">Đang tải mã ưu đãi…</div> : !filtered.length ? <div className="kc-empty"><Tag size={28} /><strong>{status === 'HISTORY' ? 'Chưa có mã trong lịch sử' : search || status !== 'ALL' || selectedStoreId !== 'ALL' ? 'Không có mã phù hợp' : 'Chưa có mã ưu đãi'}</strong>{status === 'ALL' && historyCount > 0 && <button type="button" onClick={() => setStatus('HISTORY')}>Xem {historyCount} mã trong lịch sử</button>}</div> : <>
      <div className="tm-coupons">
        <div className="tm-row tm-head">{['Mã ưu đãi','Điều kiện','Trạng thái','Đã dùng','Doanh số','Thù lao dự kiến','Thao tác'].map(t=><span key={t}>{t}</span>)}</div>
        {pagedCoupons.map(c=>{
          const state = effectiveStatus(c);
          const StateIcon = state==='ACTIVE' ? CircleCheck : state==='BLOCKED' ? Lock : state==='EXPIRED' ? Clock :
            state==='PAUSED' ? PauseCircle : state.startsWith('PENDING') ? Hourglass : CircleX;
          return <article className="tm-row" key={c.id}>
            <div><div className="tm-code"><strong title={c.displayCode}>{c.displayCode}</strong>{copy(c)}</div>
              <small title={c.store?.name}>{c.store?.name || 'Cửa hàng đối tác'}</small></div>
            <div title={Number(c.minimumOrderAmount)>0?'Đơn từ '+money(c.minimumOrderAmount):'Không yêu cầu đơn tối thiểu'}>
              <strong>{state==='PENDING_APPROVAL'?'Chưa thiết lập':'Giảm '+discount(c)}</strong>
              <small>{c.expiresAt?'Hết hạn: '+date(c.expiresAt):state==='PENDING_APPROVAL'?'Chờ cửa hàng':'Không giới hạn thời gian'}</small></div>
            <span className="tm-status" data-state={state}><StateIcon size={17}/>{statusText(c)}</span>
            <span data-label="Đã dùng">{c.usageCount} lượt</span>
            <span data-label="Doanh số">{money(c.totalSales)}</span>
            <span data-label="Thù lao dự kiến">{money(c.totalCommission)}</span>
            <div className="tm-actions">
              <ToolkitMenu label={'Thao tác '+c.displayCode}>
                <button type="button" onClick={()=>setDetails(c)}><ExternalLink/>Xem chi tiết</button>
                {['ACTIVE','PAUSED','PENDING_APPROVAL','REJECTED'].includes(state) &&
                  <button type="button" className="tm-danger" onClick={()=>onDelete(c)}><Trash2/>{state==='PENDING_APPROVAL'?'Hủy đề xuất':state==='REJECTED'?'Xóa mã':'Yêu cầu hủy mã'}</button>}
              </ToolkitMenu>
            </div>
          </article>;
        })}
      </div>
      {pages>1 && <nav className="kc-pagination" aria-label="Phân trang mã ưu đãi">
        <div><button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>Trước</button><span aria-current="page">Trang {currentPage} / {pages}</span><button type="button" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)}>Sau</button></div>
      </nav>}
    </>}
    </div>
    <Modal isOpen={Boolean(details)} onClose={() => setDetails(null)} title="Chi tiết mã ưu đãi" icon={<Ticket/>} maxWidth="2xl" stickyHeader className="kc-detail-modal">
      {details && <div className="kc-overview">
        <div className="kc-voucher-summary">
          <div><div className="tm-code"><strong>{details.displayCode}</strong>{copy(details)}</div>{details.store?.name}</div>
          <div><strong>{details.status==='PENDING_APPROVAL'?'—':discount(details)}</strong>Mức giảm</div>
          <div><Clock/><span>{statusText(details)}<b>{details.expiresAt ? date(details.expiresAt) : '—'}</b></span></div>
        </div>
        <div className="kc-columns">
        <section><h3>Điều kiện áp dụng</h3><dl className="kc-pairs">
                    <div><dt>Phạm vi</dt><dd>{details.scopeType === 'STORE_WIDE' ? 'Toàn cửa hàng' : details.scopeType === 'PRODUCTS' ? details.couponProducts?.map(p => p.product.title).join(', ') || 'Sản phẩm được chỉ định' : details.scopeType === 'CATEGORIES' ? details.couponCategories?.map(c => c.categoryName).join(', ') || 'Ngành hàng được chỉ định' : 'Theo cấu hình mã'}</dd></div>
          <div><dt>Đơn tối thiểu</dt><dd>{Number(details.minimumOrderAmount)>0 ? money(details.minimumOrderAmount) : 'Không yêu cầu'}</dd></div>
          <div><dt>Giảm tối đa</dt><dd>{details.discountType === 'FIXED_AMOUNT' ? 'Không áp dụng' : details.maximumDiscountAmount == null ? 'Không giới hạn' : money(details.maximumDiscountAmount)}</dd></div>
          <div><dt>Lượt sử dụng</dt><dd>{details.usageCount} / {details.usageLimitTotal ?? 'Không giới hạn'}</dd></div>
        </dl></section>
        <section><h3>Lịch sử mã</h3><dl className="kc-pairs kc-timeline">
          <div><dt>Tạo mã</dt><dd>{date(details.createdAt,'—')}</dd></div>
          {details.approvedAt && <div><dt>Được duyệt</dt><dd>{date(details.approvedAt)}</dd></div>}
          <div><dt>Bắt đầu</dt><dd>{date(details.startsAt,'Không ấn định')}</dd></div>
          <div><dt>Hết hạn</dt><dd>{date(details.expiresAt)}</dd></div>
        </dl></section>
        </div>
        <dl className="kc-pairs">
          {details.rejectedReason && <div><dt>Lý do từ chối</dt><dd>{details.rejectedReason}</dd></div>}
          {details.blockedReason && <div><dt>{effectiveStatus(details) === 'PENDING_BLOCK_APPROVAL' ? 'Lý do yêu cầu hủy' : 'Lý do xử lý'}</dt><dd>{details.blockedReason}</dd></div>}
        </dl>
        <section className="kc-usage" aria-labelledby="kc-usage-heading" aria-busy={detailLoading}>
          <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-[#EAE4D7] bg-[#FAF8F5] px-3 py-2.5">
            <h3 id="kc-usage-heading" className="m-0 flex items-center gap-2 text-xs font-semibold text-[#1A1612]">
              <History size={16} className="shrink-0 text-[#B88E4F]" aria-hidden="true" /> Lượt sử dụng gần đây
            </h3>
            {!!details.usageHistoryTotal && <span className="rounded-full border border-[#EEDFC6] bg-[#FBF5EB] px-2 py-0.5 text-[11px] text-[#715126] tabular-nums">{details.usageHistoryTotal.toLocaleString('vi-VN')} lượt</span>}
          </header>
          {detailLoading ? <div role="status" className="px-3 py-4 text-xs text-[#7D715E]">Đang tải lịch sử…</div>
            : detailError ? <div role="alert" className="px-3 py-4 text-xs text-[#DC2626]">{detailError}</div>
            : !details.usageHistory?.length ? <div className="px-3 py-4 text-xs text-[#7D715E]">{details.usageHistory ? 'Chưa có lượt sử dụng' : 'Chưa có dữ liệu lịch sử'}</div>
            : <table className="w-full text-left text-xs">
              <thead className="border-b border-[#EAE4D7] text-[#7D715E]">
                <tr><th scope="col" className="px-3 py-2 font-medium">Ngày</th><th scope="col" className="px-2 py-2 font-medium">Trạng thái</th><th scope="col" className="px-3 py-2 text-right font-medium">Tiền giảm</th></tr>
              </thead>
              <tbody className="divide-y divide-[#EAE4D7]">
                {details.usageHistory.map(row => <tr key={row.id}>
                  <td className="px-3 py-2.5 whitespace-nowrap tabular-nums">{date(row.createdAt)}</td>
                  <td className="px-2 py-2.5"><span className="inline-block rounded-md bg-[#FAF8F5] px-1.5 py-0.5 text-[#715126]">{usageLabels[row.status] ?? 'Chưa xác định'}</span></td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{money(row.discountAmount)}</td>
                </tr>)}
              </tbody>
            </table>}
        </section>
      </div>}
    </Modal>
  </section>;
}
