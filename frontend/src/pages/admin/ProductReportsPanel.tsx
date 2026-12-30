import { useEffect, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Flag, FileText, ClipboardCheck, Clock, CircleCheck, ArrowUpRight, ChevronDown, ChevronLeft, ChevronRight, Image, Search, Save, Video } from 'lucide-react';
import { FilterMenu as QueueFilter } from '../../components/common/FilterMenu';
import { QueueMetrics } from '../../components/product/QueueMetrics';
import { Modal } from '../../components/ui/Modal';
import { getSafeProductImageUrl } from '../../utils/marketplace.utils';
import { handleProductImageError } from '../../utils/image-fallback.utils';
import { toast } from '../../utils/toast';
import {
  productReportReasons, productReportStatuses, productReportsService,
  type ProductReportDecision, type ProductReportItem,
} from '../../services/product-reports.service';

const dateTime = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });
const button = 'inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg border border-[#EAE4D7] bg-white px-3 py-1.5 text-center text-xs font-semibold leading-tight text-[#715126] transition-colors hover:bg-[#FBF5EB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B88E4F] disabled:opacity-45';
const select = 'flex w-full min-w-0 cursor-pointer appearance-none items-center truncate rounded-md border border-[#EEDFC6]! bg-white pl-3 pr-8 py-0 text-left font-normal leading-5 [&::picker-icon]:hidden hover:border-[#C59B58]!';
const arrow = 'pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-[#7D715E]';
import { ProductCell, ProductQueueTable, RowAction, StoreCell, SubmissionCell } from './ProductQueueTable';


type EvidenceKind = 'image' | 'video';

function ReportPreview({reportId, kind}: {reportId: string; kind: EvidenceKind}) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const video = kind === 'video';
  const label = video ? 'video' : 'ảnh';

  useEffect(() => {
    const controller = new AbortController();
    let source = '';
    productReportsService.evidence(reportId, kind, controller.signal).then(blob => {
      if (controller.signal.aborted) return;
      if (blob.type !== (video ? 'video/mp4' : 'image/webp')) throw new Error('Invalid media');
      source = URL.createObjectURL(blob);
      setUrl(source);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => {
      controller.abort();
      if (source) URL.revokeObjectURL(source);
    };
  }, [reportId, kind, video, attempt]);

  return <div className="grid h-[clamp(160px,36dvh,252px)] md:h-[clamp(180px,calc(100dvh-390px),280px)] grid-rows-[minmax(0,1fr)] place-items-center rounded-md border border-[#EAE4D7] bg-[#FAF8F5] p-1.5">
    {failed ? <div role="alert">Không thể hiển thị {label} bằng chứng.
      <button type="button" className="ml-2 font-semibold underline" onClick={() => {
        setFailed(false);
        setUrl('');
        setAttempt(n => n + 1);
      }}>Thử lại</button>
    </div> : !url ? <p role="status">Đang tải {label}…</p> : video ?
      <video src={url} controls playsInline aria-label="Video bằng chứng" className="h-full w-full object-contain" onError={() => setFailed(true)} /> :
      <a href={url} target="_blank" rel="noopener noreferrer" className="relative grid h-full min-h-0 cursor-zoom-in place-items-center" aria-label="Xem ảnh lớn trong tab mới">
        <img src={url} alt="Ảnh bằng chứng" className="h-full min-h-0 max-w-full object-contain" onError={() => setFailed(true)} />
        <span className="absolute bottom-1 right-1 flex items-center gap-1 rounded border border-[#EAE4D7] bg-white px-2 py-1 text-xs">Xem lớn <ArrowUpRight size={14}/></span>
      </a>}
  </div>;
}

function ProductReportDetail({ report, admin, onClose, onChanged }: {
  report: ProductReportItem;
  admin: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [noteLength, setNoteLength] = useState(0);
  const formId = 'report-resolution-' + report.id;
  const canReview = report.status === 'PENDING' || (admin && report.status === 'ESCALATED');
  const attachments = [
    { kind: 'image', label: 'Ảnh', icon: Image, available: report.evidenceMime },
    { kind: 'video', label: 'Video', icon: Video, available: report.evidenceVideoMime },
  ] as const;
  const [preview, setPreview] = useState<EvidenceKind | null>(null);
  const availableAttachments = attachments.filter(attachment => attachment.available);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const decision = String(data.get('decision')) as ProductReportDecision;
    const note = String(data.get('note') || '').trim();
    if (note.length < 3) { setError('Vui lòng nhập lý do xử lý ít nhất 3 ký tự.'); return; }
    setBusy(true);
    setError('');
    try {
      await productReportsService.resolve(report.id, decision, note);
      toast.success('Đã cập nhật báo cáo.');
      onChanged();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Chưa cập nhật được báo cáo.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal isOpen title="Chi tiết báo cáo sản phẩm" icon={<Flag size={18}/>}
      maxWidth="3xl" className="product-report-dialog product-review-frame" bodyClassName="p-3! sm:p-4! md:p-6! [scrollbar-gutter:stable]"
      footer={<div className="report-footer">
        <button type="button" onClick={onClose} disabled={busy}>Đóng</button>
        {preview && <button type="button" className="report-save" onClick={() => setPreview(null)}>Quay lại báo cáo</button>}
        {canReview && !preview && <button type="submit" form={formId} className="report-save" disabled={busy}>
          <Save size={16} aria-hidden="true" />{busy ? 'Đang lưu…' : 'Lưu quyết định'}
        </button>}
      </div>} stickyHeader onClose={() => { if (!busy) onClose(); }}>
      <div className="grid min-h-full grid-rows-[auto_auto_1fr] min-w-0 gap-3 text-[13px] text-[#1A1612] wrap-anywhere">
        <div className="report-product flex flex-wrap items-center gap-3">
          <img src={getSafeProductImageUrl(report.product.imageUrl, report.product.title)} onError={handleProductImageError} alt="" className="size-14 shrink-0 rounded-md border border-[#EAE4D7] bg-white object-contain" />
          <div className="min-w-0 flex-[1_1_160px]">
            <p className="text-base font-semibold">{report.product.title}</p>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-[#655A49]">
              <span>{report.product.store.name}</span>
              <span className="border-l border-[#EAE4D7] pl-2">SKU {report.product.sku}</span>
            </p>
          </div>
          <span className="report-status">{report.status === 'PENDING' || report.status === 'ESCALATED' ? <Clock size={15}/> : <CircleCheck size={15}/>}{productReportStatuses[report.status]}</span>
        </div>
        <div className="report-links">
          {report.product.isActive && <Link target="_blank" rel="noreferrer" className={button} to={`/products/${report.product.id}`}>Xem sản phẩm <ArrowUpRight size={13} className="shrink-0" aria-hidden="true" /></Link>}
          {availableAttachments.map(({kind, label, icon: Icon}) => (
            <button key={kind} type="button" className={button + ' report-attachments'}
              aria-pressed={preview === kind} onClick={() => setPreview(active => active === kind ? null : kind)}>
              <Icon size={15} aria-hidden="true" /> Xem {label.toLowerCase()} bằng chứng
              <ChevronDown size={14} className={preview === kind ? "rotate-180" : ""} aria-hidden="true" />
            </button>
          ))}
        </div>
        {preview && <ReportPreview key={preview} reportId={report.id} kind={preview} />}
        <div hidden={!!preview} className={`${preview ? "hidden" : "grid"} gap-3 ${canReview ? 'md:grid-cols-2' : ''}`}>
          <section className="min-w-0 rounded-md border border-[#EAE4D7]">
            <h4 className="report-panel-heading"><FileText size={16}/>Nội dung báo cáo</h4>
            <dl className="mx-3 divide-y divide-[#EAE4D7] [&>div]:grid [&>div]:grid-cols-[95px_minmax(0,1fr)] [&>div]:gap-2 [&>div]:py-2.5 [&_dt]:text-[#7D715E]">
              <div><dt>Thời gian gửi</dt><dd className="tabular-nums">{dateTime.format(new Date(report.createdAt))}</dd></div>
              <div><dt>Phân loại</dt><dd>{report.variantName || 'Chưa chọn'}{report.variantSku && <span className="ml-2 font-mono text-xs text-[#7D715E]">{report.variantSku}</span>}</dd></div>
              <div><dt>Lý do báo cáo</dt><dd className="font-semibold">{productReportReasons[report.reason]}</dd></div>
              <div><dt>Ghi chú</dt><dd className="whitespace-pre-wrap">{report.details || 'Không có ghi chú'}</dd></div>
            </dl>
            {report.decisionNote && <div className="m-3 rounded-md border border-[#EEDFC6] bg-[#FBF5EB] p-3">
              <p className="text-xs font-semibold text-[#715126]">{report.reviewedAt ? dateTime.format(new Date(report.reviewedAt)) : 'Ghi chú xử lý'}</p>
              <p className="mt-1 whitespace-pre-wrap wrap-anywhere">{report.decisionNote}</p>
            </div>}
          </section>
          {canReview && (
            <form id={formId} onSubmit={submit} className="flex min-w-0 flex-col rounded-md border border-[#EAE4D7]">
              <h4 className="report-panel-heading"><ClipboardCheck size={16}/>Xử lý báo cáo</h4>
              <div className="grid gap-2.5 p-3">
                <label className="grid gap-2 text-[13px] font-semibold">Quyết định
                  <span className="relative block">
                    <select name="decision" required defaultValue="" className={select}>
                      <option value="" disabled>Chọn kết quả</option>
                      <option value="DISMISSED">Không phát hiện vi phạm</option>
                      <option value="CORRECTION_REQUESTED">Yêu cầu gian hàng chỉnh sửa</option>
                      {!admin && <option value="ESCALATED">Chuyển Quản trị xem xét</option>}
                      {admin && <option value="HIDDEN">Ẩn sản phẩm</option>}
                    </select>
                    <ChevronDown className={arrow} aria-hidden="true" />
                  </span>
                </label>
                <label className="grid gap-2 text-[13px] font-semibold"><span className="report-note-label">Lý do xử lý <small>{noteLength}/1000</small></span>
                  <textarea name="note" onChange={event => setNoteLength(event.target.value.length)} required minLength={3} maxLength={1000} rows={2}
                    placeholder="Nhập lý do xử lý (ít nhất 3 ký tự)…"
                    className="block min-h-16 w-full resize-y rounded-md border border-[#EAE4D7] bg-white px-3.5 py-2 text-[13px] leading-5 font-normal outline-none placeholder:text-[#7D715E] focus:border-[#C59B58] focus:ring-2 focus:ring-[#C59B58]/20" />
                </label>
                {error && <p role="alert" className="text-xs text-[#DC2626]">{error}</p>}

              </div>
            </form>
          )}
        </div>
      </div>
    </Modal>
  );

}

export default function ProductReportsPanel({ range,active = true, admin, onQueueChange }: { range?:{from?:string;to?:string};active?: boolean; admin: boolean; onQueueChange?: () => void }) {
  const [params, setParams] = useSearchParams();
  const target = params.get('report');
  const product = params.get('product');
  const [status, setStatus] = useState('PENDING');
  const [industry, setIndustry] = useState('');
  const [storeId, setStoreId] = useState('');
  const [search, setSearch] = useState('');
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const {from,to}=range??{};
  useEffect(()=>setPage(1),[from,to]);
  const requestKey = JSON.stringify([from,to,status, page, target, product, keyword, industry, storeId, revision]);
  const [cached, setCached] = useState<{ key: string; data: Awaited<ReturnType<typeof productReportsService.list>> }>();
  const result = cached?.key === requestKey ? cached.data : undefined;
  const [error, setError] = useState('');
  const [openedReport, setOpenedReport] = useState<ProductReportItem | null>(null);
  const selected = !active ? null : target ? result?.items.find(item => item.id === target) : openedReport;

  useEffect(() => {
    const timer = window.setTimeout(() => { setKeyword(search.trim()); setPage(1); }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!active) {
      setOpenedReport(null);
      return;
    }
    const abort = new AbortController();
    setError('');
    productReportsService.list(status, page, target, product, abort.signal, keyword, industry, storeId,from,to).then(data => {
      if (abort.signal.aborted) return;
      setCached({ key: requestKey, data });
    }).catch(() => { if (!abort.signal.aborted) setError('Chưa tải được báo cáo sản phẩm.'); });
    return () => abort.abort();
  }, [active, page, product, requestKey, status, target, keyword, industry, storeId,from,to]);

  function clearTarget() {
    setOpenedReport(null);
    if (!target) return;
    setParams(previous => {
      const next = new URLSearchParams(previous);
      next.delete('report');
      next.delete('status');
      return next;
    }, { replace: true });
  }

  const stores = cached?.data.stores ?? [];
  const industries = [...new Set(stores.map(s => s.industry).filter(Boolean))].sort((a,b) => a.localeCompare(b,'vi'));
  const shops = [...new Map(stores.filter(s => !industry || s.industry === industry).map(s => [s.id,s.name])).entries()]
    .sort((a,b) => a[1].localeCompare(b[1],'vi'));
  const counts = result?.counts;

  return (
    <section aria-label="Báo cáo sản phẩm" className="admin-product-reports min-w-0 overflow-hidden rounded-2xl border border-[#EAE4D7] bg-white">
      <header className="pm-board mb-3">
 {!target&&<QueueMetrics value={status} choose={key=>{setStatus(key);setPage(1)}} items={[
 ['ALL','Tất cả báo cáo',counts?.ALL,'Phản ánh sản phẩm'],
 ['PENDING','Chờ xử lý',counts?.PENDING,'Cần kiểm tra'],
 ['ESCALATED','Chờ Quản trị',counts?.ESCALATED,'Đã chuyển cấp'],
 ['RESOLVED','Đã xử lý',counts?.RESOLVED,'Đã có kết quả']
 ]}/>}
 <div className="pm-tools pm-list"><h2>Danh sách phản ánh</h2>
          <label><Search size={17} aria-hidden="true"/><input aria-label="Tìm báo cáo sản phẩm" type="search" value={search} maxLength={200} onChange={event => setSearch(event.target.value)} placeholder="Tìm sản phẩm, mã hàng, cửa hàng, nội dung báo cáo…"/></label>
          <QueueFilter searchable label="Ngành hàng" value={industry}
            options={[['','Ngành hàng'], ...industries.map((name): [string,string] => [name,name])]}
            onChange={value => { setIndustry(value); setStoreId(''); setPage(1); }}/>
          <QueueFilter searchable label="Cửa hàng" value={storeId} options={[['','Cửa hàng'], ...shops]}
            onChange={value => { setStoreId(value); setPage(1); }}/>
          {target
            ? <button type="button" className={button} onClick={clearTarget}>Xem danh sách</button>
            : <QueueFilter label="Trạng thái báo cáo" value={status}
                options={[['ALL','Tất cả trạng thái'],['PENDING','Chờ xử lý'],['ESCALATED','Chờ Quản trị'],['RESOLVED','Đã xử lý']]
                  .map(([key,label]) => [key, counts ? label + ' (' + counts[key] + ')' : label])}
                onChange={value => { setStatus(value); setPage(1); }}/>}
        </div>
          {product && <button type="button" className={button} onClick={() => {
            setStatus('PENDING');
            setPage(1);
            setParams(previous => {
              const next = new URLSearchParams(previous);
              next.delete('product');
              return next;
            }, { replace: true });
          }}>Bỏ lọc sản phẩm</button>}
      </header>
      <div className="admin-product-reports-list pq">
      {error ? <p role="alert" className="px-5 py-8 text-center text-sm text-[#DC2626]">{error}</p>
        : !result ? <p role="status" className="px-5 py-8 text-center text-sm text-[#7D715E]">Đang tải báo cáo…</p>
        : !result.items.length ? <p className="px-5 py-8 text-center text-sm text-[#7D715E]">Không có báo cáo phù hợp.</p>
        : <>
            <ProductQueueTable kind="reports" columns={['Lý do & bằng chứng','Trạng thái','Ngày gửi']}>
              {result.items.map(report => <tr key={report.id}>
                <ProductCell product={report.product} variant={{ name: report.variantName, sku: report.variantSku }}/>
                <StoreCell store={report.product.store} category={report.product.categoryName}/>
                <td>
                  <strong>{productReportReasons[report.reason]}</strong>
                  {(report.evidenceMime || report.evidenceVideoMime) && <small>
                    {report.evidenceMime && <span><Image size={13}/> Ảnh </span>}
                    {report.evidenceVideoMime && <span><Video size={13}/> Video</span>}
                  </small>}
                </td>
                <td><b>{productReportStatuses[report.status]}</b></td>
                <SubmissionCell value={report.createdAt}/>
                <RowAction onClick={() => setOpenedReport(report)}>Xem báo cáo</RowAction>
              </tr>)}
            </ProductQueueTable>
          </>}
      {!target && result && (page > 1 || result.total > result.pageSize) && (
        <footer className="border-t border-[#EAE4D7] px-4 py-3 sm:px-5">
          <div className="ml-auto grid max-w-64 grid-cols-[1fr_auto_1fr] items-center gap-3 text-xs tabular-nums text-[#7D715E]">
            <button type="button" className={button} disabled={page <= 1} onClick={() => setPage(n => n - 1)}><ChevronLeft size={15} aria-hidden="true" /> Trước</button>
            <span>{page} / {Math.max(1, Math.ceil(result.total / result.pageSize))}</span>
            <button type="button" className={button} disabled={page * result.pageSize >= result.total} onClick={() => setPage(n => n + 1)}>Sau <ChevronRight size={15} aria-hidden="true" /></button>
          </div>
        </footer>
      )}
      </div>
      {selected && <ProductReportDetail key={selected.id} report={selected} admin={admin} onClose={clearTarget} onChanged={() => { clearTarget(); setRevision(n => n + 1); onQueueChange?.(); }} />}
    </section>
  );
}
