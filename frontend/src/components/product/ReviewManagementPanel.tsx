import { downloadReport } from '@/utils/report-export';
import { Ellipsis, Download, Eye, EyeOff, CalendarDays } from 'lucide-react';
import './product-workspace.css';
import { Modal } from '../ui/Modal';
import { Fragment, type ReactNode } from 'react';
import { FilterMenu } from '../common/FilterMenu';
import { periodRange, type Period } from '../wallet/FinancePeriod';
import { OversightMetrics, OversightPager } from '@/pages/admin/OversightLayout';
import { createPortal } from 'react-dom';
import { handleProductImageError } from '@/utils/image-fallback.utils';
import { useEffect, useState } from 'react';
import { UserRound, Image as ImageIcon, Info, Link, Pencil, Star, X, Search, ExternalLink, MessageSquareQuote, AlertTriangle, Flag } from 'lucide-react';
import api from '@/services/api';
import { toast } from '@/utils/toast';
import { getSafeProductImageUrl } from '@/utils/marketplace.utils';
import { Select } from '@/components/ui/Select';

const unwrap = (res: any) => res?.data?.data ?? res?.data ?? res;

export function ReviewManagementDialog({ admin, onClose, fetchReviews }: { fetchReviews?: () => Promise<unknown>; admin: boolean; onClose: () => void }) {
  const [total, setTotal] = useState<number | null>(null);
  return <Modal isOpen onClose={onClose} title={<span className="review-dialog-title"><Star size={20} color="#B88E4F"/>Đánh giá sản phẩm{total !== null && <small>{total}</small>}</span>} stickyHeader maxWidth="6xl"
    className="review-management-dialog review-reference-dialog product-dialog-v2" bodyClassName="review-dialog-body" overlayClassName="review-reference-overlay">
    <ReviewManagementPanel fetchReviews={fetchReviews} admin={admin} onClose={onClose} onTotalChange={setTotal}/>
  </Modal>;
}

export function ReviewManagementPanel({ fetchReviews, onModerated, exportSlot, admin = false, standalone = false, period = "all", onClose, onTotalChange }: { fetchReviews?: () => Promise<unknown>; onModerated?: () => void; exportSlot?: HTMLElement|null; admin?: boolean; standalone?: boolean; period?: Period; onClose?: () => void; onTotalChange?: (total: number) => void }) {
  const [allReviews, setReviews] = useState<any[]>([]);
  const [detailId,setDetailId] = useState('');
  const dashboard = standalone && admin;
  const Panel = dashboard ? 'div' : Fragment;
  const {from,to}=periodRange(period);
  const reviews = !from && !to ? allReviews : allReviews.filter(review=>{
    const time=Date.parse(review.createdAt);
    if (!Number.isFinite(time)) return false;
    const day=new Date(time+7*3600000).toISOString().slice(0,10);
    return (!from || day>=from) && (!to || day<=to);
  });
  const [loading, setLoading] = useState(true);
  const [loadError,setLoadError] = useState('');
  const [filter, setFilter] = useState('ALL');
  const [visibility, setVisibility] = useState('ALL');
  const [search,setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [productFilter, setProductFilter] = useState('ALL');
  const [ratingFilter, setRatingFilter] = useState('ALL');
  const pageSize = dashboard ? 10 : 2;
  useEffect(() => { setPage(1); }, [search, filter, visibility, productFilter, ratingFilter, pageSize, period]);
  const [action, setAction] = useState<{ id: string; kind: 'reply' | 'report' | 'resolve'; decision?: 'KEEP' | 'HIDE' } | null>(null);
  const [text, setText] = useState('');
  const [reason, setReason] = useState('UNRELATED');
  const [evidence, setEvidence] = useState('');
  const [reportImages, setReportImages] = useState<{url: string; name: string; size: number}[]>([]);
  const [uploadingEvidence, setUploadingEvidence] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState('');

  const load = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const byId = new Map<string,any>();
      let lastId: string | undefined;
      for(let page=1;;page++){
        const batch = unwrap(await (page === 1 && !dashboard && fetchReviews ? fetchReviews() : api.get('/products/reviews/moderation', dashboard || page > 1 ? {params:{page}} : undefined)));
        if (!Array.isArray(batch)) throw new Error('Không đọc được danh sách đánh giá.');
        const previous=byId.size;
        for(const review of batch) byId.set(review.id,review);
        if ((standalone && !dashboard) || batch.length < 100 || (previous === byId.size && batch[99]?.id === lastId)) break;
        lastId = batch[99]?.id;
      }
      const data=Array.from(byId.values());
      setReviews(data);
      onTotalChange?.(data.length);
    } catch (error: any) {
      setLoadError(error.message || 'Không tải được danh sách đánh giá');
      toast.error(error.message || 'Không tải được danh sách đánh giá');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const open = (id: string, kind: 'reply' | 'report' | 'resolve', decision?: 'KEEP' | 'HIDE') => {
    setAction({ id, kind, decision });
    setText(kind === 'reply' ? reviews.find(review => review.id === id)?.reply?.comment || '' : '');
    setEvidence('');
    setReportImages([]);
    setReason('UNRELATED');
    setActionError('');
  };

  const uploadReportImages = async (files: FileList | null) => {
    if (!files || !action || uploadingEvidence) return;
    const selected = Array.from(files);
    if (selected.length + reportImages.length > 5) { setActionError('Tối đa 5 ảnh minh chứng.'); return; }
    if (selected.some(file => !['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024)) { setActionError('Chọn ảnh JPG, PNG hoặc WEBP, tối đa 5 MB/ảnh.'); return; }
    setUploadingEvidence(true); setActionError('');
    try {
      for (const file of selected) {
        const body = new FormData(); body.append('file', file);
        const result = unwrap(await api.post(`/products/reviews/${action.id}/evidence`, body));
        const url = result?.secureUrl || result?.url;
        if (!url || !url.startsWith('https://')) throw new Error('Không nhận được liên kết ảnh hợp lệ.');
        setReportImages(current => [...current, {url, name:file.name, size:file.size}]);
      }
    } catch (error: any) { setActionError(error.message || 'Không tải được ảnh minh chứng.'); }
    finally { setUploadingEvidence(false); }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!action || saving || uploadingEvidence) return;
    const minimum = action.kind === 'reply' ? 3 : 10;
    if (text.trim().length < minimum) {
      setActionError(`Vui lòng nhập ${action.kind === 'reply' ? 'nội dung phản hồi' : 'lý do xử lý'} tối thiểu ${minimum} ký tự.`);
      return;
    }
    if (action.kind === 'report') {
      const links = evidence.split(/\n/).map(value => value.trim()).filter(Boolean);
      if (links.length > 3 || links.some(value => { try { return new URL(value).protocol !== 'https:'; } catch { return true; } })) { setActionError('Nhập tối đa 3 liên kết HTTPS hợp lệ.'); return; }
    }
    setActionError('');
    setSaving(true);
    try {
      const body =
        action.kind === 'reply'
          ? { comment: text.trim() }
          : action.kind === 'report'
            ? { reason, details: text.trim(), evidence: evidence.split(/\n/).map((url) => url.trim()).filter(Boolean), images: reportImages.map(item => item.url) }
            : { decision: action.decision, reason: text.trim() };
      const data = unwrap(await api.post(`/products/reviews/${action.id}/${action.kind}`, body));
      if (action.kind === 'resolve') onModerated?.();
      toast.success(data.message || 'Xử lý thành công');
      setAction(null);
      setDetailId('');
      await load();
    } catch (error: any) {
      toast.error(error.message || 'Không xử lý được yêu cầu');
    } finally {
      setSaving(false);
    }
  };

  const pending = (review: any) => review.status === 'PENDING' || review.reports?.some((report: any) => !report.resolved);
  const countPending = reviews.filter(pending).length;
  const countUnreplied = reviews.filter(review => !review.reply).length;
  const countApproved = reviews.filter((r) => r.status === 'APPROVED').length;
  const countLow = reviews.filter((r) => r.rating <= 2).length;
  const countHidden = reviews.filter((r) => r.status === 'HIDDEN').length;

  const shown = reviews.filter((review) => {
    if (productFilter !== 'ALL' && (review.product?.id || review.productId) !== productFilter) return false;
    if (ratingFilter !== 'ALL' && (ratingFilter === 'LOW' ? review.rating > 2 : Number(review.rating) !== Number(ratingFilter))) return false;
    const term=search.trim().toLocaleLowerCase('vi');
    if(term && ![review.product?.title,review.customerName,review.comment].some(value=>String(value||'').toLocaleLowerCase('vi').includes(term)))return false;
    if (visibility !== 'ALL' && review.status !== visibility) return false;
    if (filter === 'ALL') return true;
    if (filter === 'PENDING') return admin ? pending(review) : !review.reply;
    if (filter === 'LOW') return review.rating <= 2;
    if (filter === 'UNREPLIED') return !review.reply;
    if (filter === 'REPLIED') return Boolean(review.reply);
    if (filter === 'REPORTED') return review.reports?.some((report: any) => !report.resolved);
    return review.status === filter;
  });

  // Calculate metrics
  const rated = reviews.filter(review => Number.isFinite(Number(review.rating)) && Number(review.rating)>=1 && Number(review.rating)<=5);
  const avgRating = rated.length > 0 ? (rated.reduce((sum,review)=>sum+Number(review.rating),0)/rated.length).toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : '—';

  const filterTabs = [
    { key: 'ALL', label: 'Tất cả', count: reviews.length },
    { key: 'PENDING', label: admin ? 'Cần xử lý' : 'Chưa phản hồi', count: admin ? countPending : countUnreplied },
    { key: 'REPLIED', label: 'Đã phản hồi', count: reviews.length - countUnreplied },
    { key: 'REPORTED', label: 'Có báo cáo', count: reviews.filter(review => review.reports?.some((report: any) => !report.resolved)).length },
    ...(standalone ? [{ key: 'LOW', label: '1–2 sao', count: countLow }] : []),
  ];
  const productOptions = Array.from(new Map(reviews.map(review => [review.product?.id || review.productId, {value: review.product?.id || review.productId, label: review.product?.title || 'Sản phẩm'}])).values()).filter(option => option.value);

  const currentPage = Math.min(page, Math.max(1, Math.ceil(shown.length / pageSize)));
  const hasMetrics = !loading && !(loadError && !reviews.length);
  const metrics = [
    { label: 'Điểm trung bình', value: avgRating, rating: true },
    { label: 'Tổng đánh giá', value: reviews.length },
    { label: admin ? 'Cần xử lý' : 'Chưa phản hồi', value: admin ? countPending : countUnreplied },
  ];
  const searchField = (
    <label className={`review-search-field flex min-w-0 items-center gap-2 border border-[#EAE4D7] bg-white px-3 text-[#7D715E] focus-within:border-[#C59B58] ${standalone ? 'h-[42px] rounded-[6px]' : 'h-10 rounded-lg'}`}>
      <Search size={16} aria-hidden="true" className="shrink-0" /><span className="sr-only">Tìm đánh giá</span>
      <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Tìm sản phẩm, khách hàng, nội dung…" className="h-full min-w-0 flex-1 bg-transparent text-[13px] text-[#1A1612] outline-none" />
      {search && <button type="button" aria-label="Xóa tìm kiếm" onClick={() => setSearch('')} className="flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-[#FBF5EB]"><X size={14} /></button>}
    </label>
  );

  return (
    <div className={dashboard ? 'ops-reviews' : `review-management product-reviews-v2 text-left text-[#1A1612] ${standalone ? 'review-management-standalone space-y-3' : 'space-y-4'}`}>
      {dashboard && exportSlot && createPortal(<button type="button" className="review-export" disabled={loading || !!loadError || !shown.length}
        onClick={()=>downloadReport('danh-gia-san-pham.csv',[
          ['Ngày gửi','Khách hàng','Sản phẩm','SKU','Số sao','Nội dung','Trạng thái','Phản hồi'],
          ...shown.map(r=>[new Date(r.createdAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}),r.customerName,r.product?.title,r.product?.sku,r.rating,r.comment,
            ({APPROVED:'Công khai',HIDDEN:'Đã ẩn',PENDING:'Chờ duyệt',REJECTED:'Đã từ chối'} as Record<string,string>)[r.status] ?? r.status,r.reply?.comment])
        ])}><Download size={16}/>Xuất đánh giá</button>,exportSlot)}
      {dashboard && <OversightMetrics busy={!hasMetrics} items={[
        ['Điểm trung bình',<>{avgRating} <small>/ 5</small></>,Star],
        ['Tổng đánh giá',reviews.length,MessageSquareQuote],
        ['Cần xử lý',countPending,Flag],
        ['Đánh giá 1–2 sao',countLow,AlertTriangle],
      ]}/>}
      <Panel {...(dashboard ? {className:'ops-panel'} : {})}>
      {dashboard ? <div className="ops-tools ops-review-tools">
        <h2>Danh sách đánh giá</h2>
        {searchField}
        <FilterMenu label="Số sao" value={ratingFilter} onChange={setRatingFilter}
          options={[[ 'ALL','Số sao'],['LOW','1–2 sao'],['5','5 sao'],['4','4 sao'],['3','3 sao'],['2','2 sao'],['1','1 sao']]}/>
        <FilterMenu label="Trạng thái" value={visibility} onChange={setVisibility}
          options={[[ 'ALL','Trạng thái'],['APPROVED','Công khai'],['PENDING','Chờ duyệt'],['HIDDEN','Đã ẩn'],['REJECTED','Đã từ chối']]}/>
        <FilterMenu label="Phản hồi và báo cáo" value={filter} onChange={setFilter}
          options={[[ 'ALL','Phản hồi'],['PENDING','Cần xử lý'],['REPLIED','Đã phản hồi'],['UNREPLIED','Chưa phản hồi'],['REPORTED','Có báo cáo']]}/>
      </div> : <section aria-label="Tổng quan và bộ lọc đánh giá" className={standalone ? 'grid gap-3' : 'review-overview-compact'}>
        {standalone && <dl className={`m-0 grid ${standalone ? 'w-full grid-cols-1 gap-3 sm:grid-cols-3' : 'grid-cols-3 divide-x divide-[#EAE4D7]'} ${admin && !standalone ? 'admin-stat-grid' : ''}`}>
          {metrics.map(({ label, value, rating }) => (
            <div key={label} className={`flex min-w-0 ${standalone ? 'h-[96px] flex-col justify-center gap-1 rounded-[7px] border border-[#EAE4D7] bg-white px-5' : 'min-h-20 flex-col items-center justify-center gap-2 px-3 py-3 sm:px-4'}`}>
              <dt className="flex w-full min-w-0 items-center gap-2 text-xs font-normal leading-[18px] text-[#7D715E]">
                <span>{label}</span>
              </dt>
              <dd className="m-0 flex shrink-0 items-baseline gap-1.5 text-[23px] font-[650] leading-7 tracking-[-0.4px] tabular-nums text-[#1A1612]">
                {rating && !standalone && <Star size={16} aria-hidden="true" className="hidden shrink-0 self-center text-[#B88E4F] sm:block" />}
                {hasMetrics ? value : '—'}
                {rating && <span className="whitespace-nowrap text-xs font-normal text-[#7D715E] sm:text-sm">/ 5</span>}
              </dd>
            </div>
          ))}
        </dl>}
        <div className={`grid items-center gap-3 ${standalone ? 'review-standalone-toolbar rounded-[7px] border border-[#EAE4D7] bg-white p-3.5 grid-cols-[minmax(280px,1fr)_minmax(330px,0.85fr)_220px] overflow-x-auto' : 'review-compact-toolbar'}`}>
          <div className={`min-w-0 ${standalone ? 'order-1' : 'review-search-wrap'}`}>{searchField}</div>
          {!standalone && <div className="review-reference-filters"><Select aria-label="Lọc đánh giá theo sản phẩm" value={productFilter} onChange={event => setProductFilter(event.target.value)} options={[{value:'ALL', label:'Tất cả sản phẩm'}, ...productOptions]} placement="bottom"/><Select aria-label="Lọc số sao" value={ratingFilter} onChange={event => setRatingFilter(event.target.value)} options={[{value:'ALL',label:'Số sao'}, ...[5,4,3,2,1].map(value => ({value:String(value),label:`${value} sao`}))]} placement="bottom"/></div>}
          <div role="group" aria-label="Bộ lọc đánh giá" className={`grid grid-cols-3 ${standalone ? 'order-2 gap-2.5' : 'review-quick-filters'}`}>
            {filterTabs.map((tab) => (
              <div key={tab.key} className={standalone ? 'min-w-0' : 'min-w-0 px-1'}>
                <button type="button" style={{ borderRadius: standalone ? 5 : 8 }} onClick={() => setFilter(tab.key)} aria-pressed={filter === tab.key}
                  className={`flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2 text-xs transition-colors ${standalone ? 'min-h-[36px] text-xs' : 'min-h-[38px] font-medium sm:text-[13px]'} ${filter === tab.key ? 'border-[#EEDFC6] bg-[#FBF5EB] font-semibold text-[#8F682E]' : `${standalone ? 'border-[#EAE4D7] font-normal text-[#7D715E]' : 'border-transparent font-medium text-[#655A49]'} bg-white hover:bg-[#FAF8F5]`}`}>
                  <span>{tab.label}</span>
                  {!admin && !standalone && tab.key === 'PENDING' && hasMetrics && countUnreplied > 0 && <i aria-hidden="true" className="size-2 shrink-0 rounded-full bg-[#DC2626]"/>}<span className="tabular-nums">({hasMetrics ? tab.count : '—'})</span>
                </button>
              </div>
            ))}
          </div>
          <div className={standalone ? 'order-3 min-w-0' : 'review-visibility-wrap'}>
            <Select
              aria-label="Trạng thái hiển thị đánh giá"
              value={visibility}
              onChange={({ target }) => setVisibility(target.value)}
              options={[
                { value: 'ALL', label: 'Tất cả trạng thái' },
                { value: 'APPROVED', label: `Đang hiển thị (${countApproved})` },
                { value: 'HIDDEN', label: `Đã ẩn (${countHidden})` },
              ]}
              className={`min-h-0 w-full rounded-lg px-3 py-0 shadow-none sm:text-[13px] ${standalone ? 'h-[42px] rounded-[6px]' : 'h-[38px]'}`}
              menuClassName="review-visibility-menu"
              align="right"
              portal={standalone}
            />
          </div>
        </div>
      </section>}

      {/* Danh sách bài đánh giá */}
      {loading ? (
        <div className="py-12 text-center text-xs text-[#7D715E]">Đang tải dữ liệu đánh giá…</div>
      ) : loadError ? <div role="alert" className="review-empty">Không tải được đánh giá.<button type="button" onClick={()=>void load()}>Thử lại</button></div> : !shown.length ? (
        <div className="review-empty">
          <Star className="w-8 h-8 mx-auto text-[#C59B58]/40 stroke-1" />
          <h4 className="text-xs font-medium text-[#1A1612] m-0">{search || filter!=='ALL' || visibility !== 'ALL' ? 'Không có đánh giá phù hợp' : 'Chưa có đánh giá'}</h4>
        </div>
      ) : (
        <div key={standalone ? currentPage : JSON.stringify([search, filter, visibility, productFilter, ratingFilter])} className={dashboard?'ops-review-list':'review-list'}>
          {dashboard && <div className="ops-review-row ops-labels"><span>Khách hàng</span><span>Sản phẩm</span><span>Nội dung đánh giá</span><span>Trạng thái</span><span>Thao tác</span></div>}
          {(standalone ? shown.slice((currentPage - 1) * pageSize, currentPage * pageSize) : shown).map((review) => {
            const statusConfig = {
              APPROVED: { label: 'Đang công khai', bg: 'bg-[#FBF5EB]', text: 'text-[#805B27]', border: 'border-[#EEDFC6]' },
              PENDING: { label: 'Chờ duyệt', bg: 'bg-[#FAF8F5]', text: 'text-[#D97706]', border: 'border-[#EAE4D7]' },
              HIDDEN: { label: 'Đã ẩn vi phạm', bg: 'bg-[#FDF2F2]', text: 'text-[#DC2626]', border: 'border-[#F8D7DA]' },
              REJECTED: { label: 'Đã từ chối', bg: 'bg-[#FDF2F2]', text: 'text-[#DC2626]', border: 'border-[#F8D7DA]' },
            }[review.status as string] || { label: review.status, bg: 'bg-white', text: 'text-[#7D715E]', border: 'border-[#EAE4D7]' };

            return (
              <Fragment key={review.id}>
              {dashboard && <div className="ops-review-row">
                <div className="ops-person"><span>{review.order?.customer?.avatarUrl ? <img src={review.order.customer.avatarUrl} alt=""/> : String(review.customerName || 'KH').trim().split(/\s+/).map(part=>part[0]).slice(-2).join('').toUpperCase()}</span>
                  <div><strong>{review.customerName || 'Khách hàng'}</strong><time><CalendarDays size={13}/>{new Date(review.createdAt).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</time></div>
                </div>
                <div className="ops-person"><img alt="" src={getSafeProductImageUrl(review.product?.imageUrl)} onError={handleProductImageError}/><strong>{review.product?.title || 'Sản phẩm trực thuộc'}</strong></div>
                <div>
                  <div className="flex gap-0.5 text-[#B88E4F]" aria-label={review.rating+' trên 5 sao'}>
                    {[1,2,3,4,5].map(n=><Star key={n} size={15} fill={n<=review.rating?'#C59B58':'none'}/>)}
                    {!!review.images?.length && <ImageIcon size={15} className="ml-2"/>}
                    {review.reports?.some((r:any)=>!r.resolved) && <Flag size={15} className="ml-2 text-[#DC2626]"/>}
                  </div>
                  <p className="line-clamp-2 mt-1">{review.comment || 'Không có bình luận'}</p>
                </div>
                <span className={`ops-visibility ${statusConfig.bg} ${statusConfig.text}`}>{review.status==='HIDDEN'?<EyeOff size={14}/>:<i/>}{review.status==='HIDDEN'?'Đã ẩn':review.status==='APPROVED'?'Công khai':statusConfig.label}</span>
                <button type="button" aria-haspopup="dialog" onClick={()=>setDetailId(review.id)}>
                  <Eye size={15}/>Chi tiết
                </button>
              </div>}
              {(!dashboard || detailId===review.id) && <ReviewDetail dashboard={dashboard} onClose={()=>setDetailId('')}>
              <article className={dashboard ? "review-detail-body" : !standalone ? "feedback-item" : "review-row rounded-xl border border-[#EAE4D7] bg-white p-4 space-y-3 shadow-2xs"}>
                {!dashboard && <div className={standalone ? "review-author" : "feedback-person"}><span className={standalone ? "review-author-avatar" : "feedback-avatar"}>{String(review.customerName || 'KH').trim().split(/\s+/).map((part: string) => part[0]).slice(-2).join('')}</span><strong>{review.customerName || 'Khách hàng'}</strong><span className="review-rating-stars" aria-label={`${review.rating} trên 5 sao`}>{[1,2,3,4,5].map(value => <Star key={value} size={18} fill={value <= review.rating ? '#C59B58' : 'none'} color={value <= review.rating ? '#C59B58' : '#C9C0B2'}/>)}</span><time>{new Date(review.createdAt).toLocaleDateString('vi-VN')}</time></div>}
                <div className={standalone ? "review-content" : "feedback-body"}>
                {dashboard ? <>
                  <ReviewReference review={review}/>
                  <dl className="review-facts">
                    <div><dt>Cửa hàng</dt><dd>{review.product?.store?.name || '—'}</dd></div>
                    <div><dt>Ảnh đính kèm</dt><dd>{review.images?.length || 0}</dd></div>
                    <div><dt>Phản hồi của cửa hàng</dt><dd>{review.reply ? 'Đã phản hồi' : 'Chưa phản hồi'}</dd></div>
                    <div><dt>Báo cáo chờ xử lý</dt><dd>{review.reports?.filter((r:any)=>!r.resolved).length || 0}</dd></div>
                  </dl>
                </> : <><div className={standalone ? "review-product-heading" : "feedback-product"}><img src={getSafeProductImageUrl(review.product?.imageUrl, review.product?.title)} onError={handleProductImageError} alt=""/>{!standalone && review.status === 'APPROVED' && (review.product?.sku || review.product?.id || review.productId) ? <a className="feedback-link" href={`/products/${encodeURIComponent(review.product?.sku || review.product?.id || review.productId)}?review=${encodeURIComponent(review.id)}#review-${encodeURIComponent(review.id)}`} target="_blank" rel="noreferrer">{review.product?.title || 'Xem sản phẩm'} <ExternalLink size={13}/></a> : <strong>{review.product?.title || 'Sản phẩm trực thuộc'}</strong>}</div>
                {/* Nội dung nhận xét của khách */}
                <p className="review-comment text-xs sm:text-[13px] text-[#1A1612] whitespace-pre-wrap break-words leading-relaxed m-0">
                  {review.comment || 'Không có bình luận'}
                </p></>}

                {/* Ảnh khách hàng đính kèm */}
                {review.images && review.images.length > 0 && (
                  <div className="review-attachments flex flex-wrap gap-2">
                    {review.images.map((url: string) => (
                      <a key={url} href={url} target="_blank" rel="noreferrer">
                        <img
                          src={url}
                          alt="Ảnh khách hàng"
                          className="h-14 w-14 rounded-lg border border-[#EAE4D7] object-cover hover:opacity-90 transition"
                        />
                      </a>
                    ))}
                  </div>
                )}

                {/* Phản hồi từ Shop */}
                {review.reply && (
                  <div className="review-shop-reply rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] p-3 text-xs space-y-1">
                    <MessageSquareQuote size={17} aria-hidden="true"/><strong className="block text-[#8F682E] font-bold">{review.product?.store?.name || 'Cửa hàng'}:</strong>
                    <p className="text-[#1A1612] m-0 leading-relaxed">{review.reply.comment}</p>
                  </div>
                )}

                {/* Báo cáo vi phạm đang chờ xử lý */}
                {review.reports?.map((report: any) => (
                  <div
                    key={report.id}
                    className="rounded-lg border border-[#F8D7DA] bg-[#FDF2F2] p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center gap-1.5 text-[#DC2626] font-bold">
                      <AlertTriangle size={13} />
                      <span>{report.resolved ? 'Báo cáo đã xử lý' : 'Báo cáo vi phạm đang chờ hệ thống thẩm định'}</span>
                    </div>
                    <p className="text-[#1A1612] m-0">{report.details}</p>
                  </div>
                ))}

                </div>
                {/* Hàng nút hành động */}
                <div className={standalone ? "review-actions flex items-center gap-2" : "feedback-actions"}><span className={`review-visibility-badge ${statusConfig.bg} ${statusConfig.text}`}>{statusConfig.label}</span>
                  {standalone && review.status === 'APPROVED' && (review.product?.sku || review.product?.id || review.productId) && <a className="review-public-link" href={`/products/${encodeURIComponent(review.product?.sku || review.product?.id || review.productId)}?review=${encodeURIComponent(review.id)}#review-${encodeURIComponent(review.id)}`} target="_blank" rel="noreferrer">Xem sản phẩm<ExternalLink size={13}/></a>}
                  {admin ? (
                    <>
                      {(review.status !== 'APPROVED' || pending(review)) && <button
                        type="button"
                        onClick={() => open(review.id, 'resolve', 'KEEP')}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FBF5EB] border border-[#EEDFC6] text-[#8F682E] hover:bg-[#F3EFE6] transition cursor-pointer"
                      >
                        {review.status==='HIDDEN'?'Khôi phục':review.status==='APPROVED'?'Giữ công khai':'Duyệt công khai'}
                      </button>}
                      {review.status !== 'HIDDEN' && <button
                        type="button"
                        onClick={() => open(review.id, 'resolve', 'HIDE')}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-[#F8D7DA] text-[#DC2626] hover:bg-[#FDF2F2] transition cursor-pointer"
                      >
                        Ẩn đánh giá
                      </button>}
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => open(review.id, 'reply')}
                        className={`${review.reply ? 'review-edit-reply' : 'review-new-reply'} inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#FBF5EB] border border-[#EEDFC6] text-[#8F682E] hover:bg-[#F3EFE6] transition cursor-pointer`}
                      >
                        {review.reply ? <Pencil size={16}/> : <MessageSquareQuote size={16}/>}
                        <span>{review.reply ? 'Sửa phản hồi' : standalone ? 'Trả lời khách hàng' : 'Trả lời'}</span>
                      </button>
                      {standalone ? (<button
                        type="button"
                        onClick={() => open(review.id, 'report')}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-[#EAE4D7] text-[#7D715E] hover:text-[#DC2626] hover:border-[#F8D7DA] transition cursor-pointer"
                      >
                        <Flag size={12} />
                        <span>Báo cáo vi phạm</span>
                      </button>) : <div className="feedback-more" onBlur={ev => {
                        if (!ev.currentTarget.contains(ev.relatedTarget)) ev.currentTarget.querySelector('details')?.removeAttribute('open');
                      }}>
                        <details onKeyDown={ev => {
                          if (ev.key === 'Escape' && ev.currentTarget.open) {
                            ev.stopPropagation();
                            ev.currentTarget.open = false;
                            ev.currentTarget.querySelector('summary')?.focus();
                          }
                        }}>
                          <summary aria-label="Thao tác khác"><Ellipsis size={18}/></summary>
                          <button type="button" onClick={ev => {
                            ev.currentTarget.closest('details')?.removeAttribute('open');
                            open(review.id, 'report');
                          }}><Flag size={14}/>Báo cáo vi phạm</button>
                        </details>
                      </div>}
                    </>
                  )}
                </div>

                </article>
              </ReviewDetail>}
              {/* Form thao tác phản hồi / báo cáo */}
                {action && action.id === review.id && createPortal(<div onClick={event => event.stopPropagation()}>
                  <Modal isOpen onClose={() => { if (!saving && !uploadingEvidence) setAction(null); }} stickyHeader maxWidth="2xl" overlayClassName={`!z-[70] ${action.kind === 'reply' ? 'review-reply-overlay' : ''}`} className={`product-review-action-dialog product-dialog-v2 ${action.kind === 'report' ? 'review-report-reference' : action.kind === 'reply' ? 'review-reply-reference' : ''}`}
                    footer={action.kind === 'report' ? <div className="review-report-footer"><button type="button" disabled={saving || uploadingEvidence} onClick={() => setAction(null)}>Hủy</button><button type="submit" form={`review-report-form-${review.id}`} disabled={saving || uploadingEvidence}>{saving ? 'Đang gửi…' : 'Gửi báo cáo'}</button></div> : action.kind === 'reply' ? <div className="review-reply-footer"><small>Khi chỉnh sửa: Lưu phản hồi</small><button type="button" disabled={saving} onClick={() => setAction(null)}>Hủy</button><button type="submit" form={`review-report-form-${review.id}`} disabled={saving}>{saving ? 'Đang gửi…' : review.reply ? 'Lưu phản hồi' : 'Gửi phản hồi'}</button></div> : undefined}
                    subtitle={action.kind === 'reply' ? `Phản hồi từ ${review.product?.store?.name || 'cửa hàng'}` : undefined} title={action.kind === 'reply' ? (review.reply ? 'Chỉnh sửa phản hồi' : 'Trả lời đánh giá') : action.kind === 'report' ? 'Báo cáo đánh giá' : action.decision === 'KEEP' ? 'Duyệt công khai đánh giá' : 'Ẩn đánh giá vi phạm'}>
                    {action.kind === 'report' ? <div className="review-report-context"><div className="review-report-customer"><span className="review-report-avatar" aria-hidden="true">{String(review.customerName || 'KH').trim().split(/\s+/).map((part: string) => part[0]).slice(-2).join('')}</span><strong>{review.customerName || 'Khách hàng'}</strong><time>{new Date(review.createdAt).toLocaleDateString('vi-VN')}</time><span className="review-rating-stars" aria-label={`${review.rating} trên 5 sao`}>{[1,2,3,4,5].map(value => <Star key={value} size={15} color={value <= review.rating ? '#B88E4F' : '#C9C0B2'} fill={value <= review.rating ? '#C59B58' : 'none'}/>)}</span><p>{review.comment}</p></div><div className="review-report-product"><img src={getSafeProductImageUrl(review.product?.imageUrl)} onError={handleProductImageError} alt=""/><strong>{review.product?.title}</strong></div></div> : <ReviewReference review={review} reply={action.kind==='reply'}/> }
                    <form id={`review-report-form-${review.id}`} noValidate onSubmit={submit} className={`review-action-form ${action.kind === 'report' ? 'review-report-compact' : ''}`}>
                    {action.kind === 'report' && (
                      <div className="review-report-reason"><span>Lý do báo cáo <small>*</small></span><Select
                        aria-label="Lý do báo cáo"
                        searchable={false}
                        placement="bottom"
                        menuClassName="review-report-reason-menu review-report-reference-menu"
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                        className="w-full rounded-lg border border-[#EAE4D7] bg-white p-2 text-xs text-[#1A1612] outline-none"
                      >
                        {[
                          ['UNRELATED', 'Nội dung không liên quan đến sản phẩm'],
                          ['ABUSE', 'Ngôn từ không phù hợp'],
                          ['SPAM', 'Quảng cáo / spam'],
                          ['OTHER', 'Lý do khác'],
                        ].map(([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ))}
                      </Select></div>
                    )}

                    {action.kind === 'reply' && (
                      <div className="review-reply-templates" role="group" aria-label="Mẫu trả lời nhanh">
                        <span>Trả lời nhanh</span>
                        <div>{[
                          ['Cảm ơn', `${review.product?.store?.name || 'Cửa hàng'} cảm ơn bạn đã tin tưởng và chia sẻ trải nghiệm. Rất mong tiếp tục được đồng hành cùng bạn!`],
                          ['Ghi nhận góp ý', 'Cảm ơn bạn đã góp ý. Cửa hàng ghi nhận phản hồi để kiểm tra và cải thiện chất lượng sản phẩm, dịch vụ.'],
                          ['Hỗ trợ khách hàng', 'Cửa hàng rất tiếc về trải nghiệm của bạn. Bạn vui lòng nhắn tin cho cửa hàng kèm mã đơn hàng để được kiểm tra và hỗ trợ theo chính sách.'],
                        ].map(([label, content]) => <button key={label} type="button" disabled={saving} onClick={() => { setText(content); setActionError(''); document.getElementById(`review-action-${review.id}`)?.focus({preventScroll:true}); }}>{label}</button>)}</div>
                      </div>
                    )}

                    <label className="review-action-description"><span>{action.kind === 'reply' ? 'Nội dung phản hồi' : 'Mô tả chi tiết'} <small>*</small></span><textarea
                      id={`review-action-${review.id}`}
                      autoFocus
                      disabled={saving || uploadingEvidence}
                      aria-invalid={Boolean(actionError)}
                      aria-describedby={`review-action-help-${review.id}`}
                      required
                      minLength={action.kind === 'reply' ? 3 : 10}
                      maxLength={action.kind === 'reply' ? 1000 : 2000}
                      value={text}
                      onChange={(event) => { setText(event.target.value); setActionError(''); }}
                      rows={3}
                      className="w-full rounded-lg border border-[#EAE4D7] bg-white p-2.5 text-xs text-[#1A1612] outline-none focus:border-[#C59B58]"
                      placeholder={
                        action.kind === 'reply'
                          ? 'Nhập nội dung phản hồi lịch sự, nhã nhặn…'
                          : 'Mô tả cụ thể lý do kèm bằng chứng vi phạm…'
                      }
                    /></label>
                    <div id={`review-action-help-${review.id}`} className="review-action-form-help">
                      <span className={actionError ? 'text-[#DC2626]' : ''} role={actionError ? 'alert' : undefined}>{actionError}</span>
                      <span>{action.kind === 'reply' ? `${text.length}/1000` : `${text.length.toLocaleString('vi-VN')} / 2.000`}</span>
                    </div>

                    {action.kind === 'report' && <div className="review-evidence-files"><strong>Minh chứng</strong>{reportImages.length > 0 && <div className={`review-evidence-list ${reportImages.length > 1 ? 'review-evidence-list-multiple' : ''}`}>{reportImages.map((image,index) => <div key={image.url}><ImageIcon size={16} aria-hidden="true"/><span>{image.name} <small>({image.size >= 1024 * 1024 ? `${(image.size / 1024 / 1024).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} MB` : `${Math.max(1, Math.ceil(image.size / 1024))} KB`})</small></span><button type="button" disabled={saving || uploadingEvidence} onClick={() => setReportImages(current => current.filter((_,itemIndex) => itemIndex !== index))} aria-label={`Xóa minh chứng ${index + 1}`}><X size={16}/></button></div>)}</div>}<label className={`review-evidence-upload ${reportImages.length ? 'review-evidence-additional' : ''}`}><input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={saving || uploadingEvidence || reportImages.length >= 5} onChange={event => { void uploadReportImages(event.target.files); event.target.value=''; }}/><span>{uploadingEvidence ? 'Đang tải ảnh…' : 'Thêm ảnh minh chứng'}</span><small>JPG, PNG, WEBP · Tối đa 5 MB/ảnh</small></label></div>}
                    {action.kind === 'report' && (
                      <details className="review-report-links"><summary><Link size={14} aria-hidden="true"/>Thêm liên kết <span>(không bắt buộc)</span></summary><label className="review-report-evidence block text-[11px] text-[#7D715E]">
                        <span>Bằng chứng <small>(không bắt buộc)</small></span>
                        <textarea
                          rows={3}
                          value={evidence}
                          onChange={(event) => setEvidence(event.target.value)}
                          className="mt-1 w-full rounded-lg border border-[#EAE4D7] bg-white p-2 text-xs"
                          placeholder="https://..."
                        />
                        <small>Tối đa 3 liên kết HTTPS, mỗi dòng một liên kết.</small>
                      </label></details>
                    )}

                    {action.kind === 'resolve' && <div className="review-action-form-buttons">
                      <button
                        disabled={saving || uploadingEvidence}
                        type="button"
                        onClick={() => setAction(null)}
                        className="px-3 py-1.5 rounded-lg border border-[#EAE4D7] bg-white text-xs text-[#7D715E] hover:text-[#1A1612]"
                      >
                        Hủy
                      </button>
                      <button
                        disabled={saving || uploadingEvidence}
                        type="submit"
                        className="px-4 py-1.5 rounded-lg text-[#1A1612] text-xs font-bold transition shadow-2xs disabled:opacity-50"
                      >
                        {saving ? 'Đang gửi…' : action.decision === 'HIDE' ? 'Xác nhận ẩn' : 'Xác nhận công khai'}
                      </button>
                    </div>}
                    <p className="review-action-notice">{action.kind === 'report' && <Info size={16} aria-hidden="true"/>}{action.kind === 'reply' ? 'Phản hồi được hiển thị công khai cùng đánh giá của khách hàng.' : action.kind === 'report' ? 'Báo cáo được gửi đến bộ phận vận hành xem xét. Việc gửi báo cáo không tự động ẩn đánh giá.' : 'Quyết định xử lý và lý do được lưu lại để đối chiếu.'}</p>
                  </form>
                  </Modal>
                </div>, document.body)}
              </Fragment>
            );
          })}
        </div>
      )}
      {standalone && !loading && !loadError && <div className={dashboard ? "contents" : "review-workspace-footer"}><OversightPager page={currentPage} total={shown.length} size={pageSize} showRange={!dashboard} onChange={setPage}/>{onClose && <button type="button" onClick={onClose}>Đóng</button>}</div>}
      </Panel>
    </div>
  );
}

function ReviewDetail({dashboard, onClose, children}: {dashboard:boolean; onClose:()=>void; children:ReactNode}) {
  if (!dashboard) return <>{children}</>;
  return createPortal(
    <Modal isOpen stickyHeader title="Chi tiết đánh giá" 
      maxWidth="2xl" className="admin-review-detail product-review-action-dialog product-dialog-v2" overlayClassName="!z-[60]"
      onClose={onClose}>
      {children}
    </Modal>, document.body
  );
}

function ReviewReference({review, reply=false}: {review:any; reply?:boolean}) {
  return <div className="review-action-reference"><div className="review-reference-customer">{reply && <span className="review-reply-avatar" aria-hidden="true"><UserRound size={22} fill="white" stroke="white"/></span>}<strong>{review.customerName || 'Khách hàng'}</strong><span>{[1,2,3,4,5].map(value => <Star key={value} size={17} color={value <= review.rating ? '#B88E4F' : '#C9C0B2'} fill={value <= review.rating ? '#C59B58' : 'none'}/>)}</span><time>{new Date(review.createdAt).toLocaleDateString('vi-VN', {day:'2-digit', month:'2-digit', year:'numeric'})}</time></div><div className="review-reference-product"><img src={getSafeProductImageUrl(review.product?.imageUrl)} onError={handleProductImageError} alt=""/><div><strong>{review.product?.title}</strong>{(review.variantName || review.variant?.name) && <small className="review-reply-variant">{review.variantName || review.variant?.name}</small>}<p>{review.comment || 'Không có bình luận'}</p></div></div></div>;
}
