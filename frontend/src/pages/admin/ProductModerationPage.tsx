import type { AlertData } from './AlertControls';

import {Clock,CheckCircle,ArrowRight} from 'lucide-react';
import './product-dashboard.css';
import { ProductVerificationReview, isVerificationComplete, verificationFields, type VerificationCheck } from '../../components/product/ProductVerificationReview';
import { CategoryWarning, useCategoryCheck, type CategoryCheck } from '../../components/product/ProductCategoryCheck';
import '../../components/product/product-verification-review.css';
import { ProtectedProofImage, ProofPreviewScope } from '../../components/product/ProtectedProofImage';
import { productProofBlob } from '../../services/product-evidence.service';
import { privateProofId, openProductProof } from '../../services/product-evidence.service';
import { handleProductImageError } from '@/utils/image-fallback.utils';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BadgeCheck, ChevronLeft, ChevronRight, ClipboardCheck, ExternalLink, FileText, Image as ImageIcon, Package, Search, Store, XCircle } from 'lucide-react';
import { FilterMenu as ProductFilter } from '../../components/common/FilterMenu';
import './product-queue.css';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { productService, type Product } from '../../services/product.service';
import { toast } from '../../utils/toast';
import { authService } from '../../services/auth.service';
import { isOwnProductSubmission } from '../../utils/product-moderation.policy';
import { monthOf } from './moderation-catalog';
import { calculateMinSafePrice, estimateMaxLossPerUnit } from '../../utils/pricing-math';

export type ModerationProduct = Product & AlertData & {
  categoryCheck?: CategoryCheck;
  pricing?:{voucherPercent:number;commissionPercent:number;monthlyBonusPercent:number};
  floorPrice?: number | string | null;
  createdAt?: string;
  moderationStatus?: 'DRAFT' | 'APPROVED' | 'REJECTED';
  moderationReason?: string | null;
  moderatedAt?: string | null;
  store?: Product['store'] & {
    categoryName?:string|null;
    slug?: string;
    logoUrl?: string | null;
    owner?: { id: string; fullName?: string | null; email?: string | null };
  };
  mediaAssets?: Array<{ id: string; urlOrContent: string; title?: string | null }>;
  variants?: Array<{ id: string; name: string; sku: string; price: number | string | null; floorPrice?: number | null; listPrice?: number | null; attributes?: Record<string, string>; imageUrl?: string | null; stockQuantity: number }>;
};

const cards = [
 {value:'DRAFT', label:'Chờ duyệt', hint:'Sản phẩm cần duyệt', action:'Kiểm duyệt', Icon:Clock},
 {value:'APPROVED', label:'Đã duyệt', hint:'Đã được phê duyệt', action:'Xem sản phẩm', Icon:CheckCircle},
 {value:'REJECTED', label:'Đã từ chối', hint:'Không đạt yêu cầu', action:'Xem lý do', Icon:XCircle},
 {value:'MISSING', label:'Cần bổ sung', hint:'Thiếu minh chứng', action:'Xem yêu cầu', Icon:FileText}
] as const;
type FilterStatus = typeof cards[number]['value'] | 'ALL';

function statusOf(p:ModerationProduct){
 if(p.moderationStatus==='APPROVED')return cards[1];
 if(p.moderationStatus==='REJECTED')return cards[2];
 const evidence=[p.originProofLinks,p.originProofImages,p.labelProofLinks,p.labelProofImages];
 return evidence.some(group=>group?.some(item=>item.trim()))?cards[0]:cards[3];
}
function sentDate(p:ModerationProduct){
 const date=Date.parse(p.createdAt||'');
 return Number.isFinite(date)?dateFormat.format(date):'—';
}
const categoryOf = (p: ModerationProduct) => p.store?.categoryName || p.categoryName || '';
const storeKey = (p: ModerationProduct) => p.storeId || p.store?.id || p.store?.name || '';
const displayStoreName = (name?: string | null) => name?.trim().replace(/\s+test$/i, '');


const dateFormat = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' });


function priceRisk(product:ModerationProduct){
  const p=product.pricing;
  if(!p)return {minimum:0,shortage:0};
  const voucher=p.voucherPercent/100, commission=(p.commissionPercent+p.monthlyBonusPercent)/100;
  const floor=Number(product.floorPrice||0);
  return {minimum:calculateMinSafePrice(floor,voucher,commission),shortage:estimateMaxLossPerUnit(Number(product.price),floor,voucher,commission)};
}



function money(value?: number) {
  return Number(value || 0).toLocaleString('vi-VN') + ' ₫';
}

function imageUrl(product: ModerationProduct) {
  return product.imageUrl || product.mediaAssets?.[0]?.urlOrContent || '';
}



export default function ProductModerationPage({ onQueueChange, products, loading, selected, setSelected, month, failed, retry }: {
  onQueueChange: () => void; products: ModerationProduct[]; loading: boolean; month: string; failed:boolean; retry:()=>void;
  selected: ModerationProduct | null; setSelected: (item: ModerationProduct | null) => void;
}) {
  const actorId = authService.getCurrentUser()?.id;
  const [prepared, setPrepared] = useState<ModerationProduct | null>(null);
  const candidate = selected ?? prepared;
  const previews = useMemo(() => new Map<string, {request: Promise<Blob>; controller: AbortController}>(),
    [candidate?.id, actorId]);
  useEffect(() => () => {
    for (const entry of previews.values()) entry.controller.abort();
    previews.clear();
  }, [previews]);
  useEffect(() => {
    if (selected || !prepared) return;
    const timer = setTimeout(() => {
      for (const url of [prepared.originProofImages?.[0], prepared.labelProofImages?.[0]]) {
        if (!url || !privateProofId(url) || previews.has(url)) continue;
        const controller = new AbortController();
        const request = productProofBlob(url, controller.signal);
        previews.set(url, {request, controller});
        void request.catch(() => {
          if (previews.get(url)?.request === request) previews.delete(url);
        });
      }
    }, 120);
    return () => clearTimeout(timer);
  }, [prepared, selected, previews]);
  const [filter, setFilter] = useState<FilterStatus>('ALL');
  const [search, setSearch] = useState('');
  const categoryPreview=useCategoryCheck(selected?.categoryCheck?.status==='REVIEW'?selected.title:'',
    selected?.store?.categoryName||selected?.categoryName,selected?.productGroup,selected?.description);
  const [rejectionTarget, setRejectionTarget] = useState<ModerationProduct | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');

  const [savingId, setSavingId] = useState<string | null>(null);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [reviewTab, setReviewTab] = useState<'INFO' | 'EVIDENCE' | 'DESCRIPTION' | 'VARIANTS' | 'VERIFY'>('INFO');
  const reviewPanel = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (reviewPanel.current) reviewPanel.current.scrollTop = 0;
  }, [reviewTab, selected?.id]);
  const [verification,setVerification]=useState<VerificationCheck[]>([]);
  useEffect(()=>setVerification([]),[selected?.id]);
  useEffect(() => { setGalleryIndex(0); setReviewTab('INFO'); }, [selected?.id]);

  useEffect(()=>setPage(1),[month]);

  const [category, setCategory] = useState('');
  const [shop, setShop] = useState('');
  const [page, setPage] = useState(1);
  const size = 10;
  const categories = useMemo(() => [...new Set(products.map(categoryOf).filter(Boolean))].sort((a,b) => a.localeCompare(b,'vi')), [products]);
  const shops = useMemo(() => {
    const options = new Map<string,string>();
    for (const p of products) {
      if (p.store?.name && (!category || categoryOf(p) === category)) options.set(storeKey(p), displayStoreName(p.store.name) || p.store.name);
    }
    return [...options].sort((a,b) => a[1].localeCompare(b[1],'vi'));
  }, [products, category]);
  const matches = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase('vi-VN');
    return products.filter(p => (!month||monthOf(p)===month) && (!category || categoryOf(p) === category)
      && (!shop || storeKey(p) === shop)
      && (!keyword || [p.title, p.sku, p.store?.name, p.store?.owner?.fullName, p.store?.owner?.email, ...(p.variants || []).map(v => v.sku)]
        .some(value => value?.toLocaleLowerCase('vi-VN').includes(keyword))));
  }, [products, search, category, shop,month]);
  const rows = useMemo(() => filter === 'ALL' ? matches : matches.filter(p => statusOf(p).value === filter), [matches, filter]);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const current = Math.min(page, pages);
  const start = (current - 1) * size;


  const moderate = async (product: ModerationProduct, status: 'APPROVED' | 'REJECTED', reason?: string) => {
    if (isOwnProductSubmission(product, actorId)) {
      toast.error('Hồ sơ do bạn tạo hoặc gửi. Cần người kiểm duyệt độc lập.'); return;
    }
    if (status === 'APPROVED' && (selected?.id !== product.id || !verificationFields.every(([key]) =>
      isVerificationComplete(verification.find(item => item.field === key))))) {
      setSelected(product);
      setReviewTab('VERIFY');
      toast.warning(verification.some(item => item.result === 'NOT_APPLICABLE' && !isVerificationComplete(item))
        ? 'Nhập lý do ít nhất 3 ký tự cho mục “Không áp dụng”.'
        : 'Chọn kết luận cho đủ 6 mục đối chiếu.');
      return;
    }
    setSavingId(product.id);
    try {
      await productService.moderateProduct(product.id, status, reason,status==='APPROVED'?verification:undefined);
      onQueueChange?.();
      toast.success(status === 'APPROVED' ? 'Đã duyệt sản phẩm và mở bán trên hệ thống.' : 'Đã từ chối sản phẩm và gửi lý do cho cửa hàng.');
      setSelected(null);
      setRejectionTarget(null);
      setRejectionReason('');

    } catch (error: any) {
      toast.error(error?.response?.data?.message || error?.message || 'Không thể lưu quyết định kiểm duyệt.');
    } finally {
      setSavingId(null);
    }
  };

  const submitRejection = (event: React.FormEvent) => {
    event.preventDefault();
    if (!rejectionTarget || rejectionReason.trim().length < 3) return;
    void moderate(rejectionTarget, 'REJECTED', rejectionReason.trim());
  };

  const isPending = selected?.moderationStatus === 'DRAFT';
  const gallery = selected
    ? [...new Set([selected.imageUrl, ...(selected.mediaAssets || []).map((asset) => asset.urlOrContent), ...(selected.subImages || [])].filter(Boolean) as string[])]
    : [];

  return (
    <div id="product-moderation-page" className="w-full min-w-0 text-[#1A1612] pb-6 space-y-3.5">

<section className="pm-board" aria-label="Kiểm duyệt sản phẩm" aria-busy={loading}>
<div className="pm-cards">{cards.map(({value,label,hint,Icon})=>
<button key={value} aria-pressed={filter===value} onClick={()=>{setFilter(filter===value?'ALL':value);setPage(1)}}>
<Icon size={20}/><span>{label}</span><strong>{loading||failed?'—':matches.filter(p=>statusOf(p).value===value).length}</strong><small>{hint}</small>
</button>)}</div>
<div className="pm-list">
<div className="pm-tools"><h2>Danh sách sản phẩm</h2>
<label><Search size={17}/><input type="search" aria-label="Tìm sản phẩm, mã hàng hoặc cửa hàng" placeholder="Tìm sản phẩm, mã hàng, cửa hàng…" value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}/></label>
            <ProductFilter searchable label="Ngành hàng" value={category}
              options={[['', 'Ngành hàng'], ...categories.map((c): [string,string] => [c,c])]}
              onChange={value => { setCategory(value); setShop(''); setPage(1); }}/>
            <ProductFilter searchable label="Cửa hàng" value={shop}
              options={[['', 'Cửa hàng'], ...shops]}
              onChange={value => { setShop(value); setPage(1); }}/>
            <ProductFilter label="Trạng thái kiểm duyệt" value={filter}
              options={[['ALL','Tất cả trạng thái'],...cards.map((c):[string,string]=>[c.value,c.label])]}
              onChange={value => { setFilter(value as FilterStatus); setPage(1); }}/>
          </div>
        <div className="pm-table">
          {failed ? <p className="pq-empty" role="alert">Không tải được danh sách. <button onClick={retry}>Thử lại</button></p> : loading || !rows.length ? (
            <p role="status" className="pq-empty">{loading ? 'Đang tải hồ sơ sản phẩm…' : 'Không có sản phẩm phù hợp với bộ lọc.'}</p>
          ) : <>
            <table>
              <thead><tr>{['Sản phẩm','Cửa hàng / Ngành hàng','Giá bán / Giá sàn','Tồn kho','Trạng thái','Thao tác'].map(title => <th key={title} scope="col">{title}</th>)}</tr></thead>
              <tbody>{rows.slice(start, start + size).map(p => {
                const risk = priceRisk(p);
                const state=statusOf(p);
                return <tr key={p.id} data-moderation-product={p.id}>
                  <td>
                    <div className="pq-product">
                      <span>{imageUrl(p) ? <img loading="lazy" src={imageUrl(p)} onError={handleProductImageError} alt=""/> : <ImageIcon size={22}/>}</span>
                      <div>
                        <strong>{p.title}</strong>
                        <small>{p.sku || "—"} · {sentDate(p)}</small>
                        {p.moderationStatus === 'DRAFT' && isOwnProductSubmission(p, actorId) && <small>Cần người kiểm duyệt khác.</small>}
                      </div>
                    </div>
                  </td>
                  <td><strong>{displayStoreName(p.store?.name) || "—"}</strong><small>{categoryOf(p) || 'Chưa có ngành hàng'}</small>
                    {p.moderationStatus === 'DRAFT' && p.categoryCheck && p.categoryCheck.status !== 'MATCH' && <b>{p.categoryCheck.status === 'BLOCK' ? 'Sai ngành' : 'Cần xác minh ngành'}</b>}
                  </td>
                  <td><strong className={Number(p.price)<Number(p.floorPrice)?"pm-low":""}>{money(p.price)}</strong><small>Giá sàn {Number(p.floorPrice) > 0 ? money(Number(p.floorPrice)) : 'Chưa thiết lập'}</small>
                    {Number(p.floorPrice) > 0 && Number(p.price) < risk.minimum && <b>Giá an toàn từ {money(risk.minimum)} · Thiếu {money(risk.shortage)}/sp</b>}
                  </td>
                  <td><span className="pq-mobile">Tồn kho </span>{Number(p.stockQuantity || 0).toLocaleString('vi-VN')}</td>
                  <td><span className={"pm-status "+state.value}><state.Icon size={16}/>{state.label}</span></td>
<td><button className={state.value} onPointerEnter={()=>setPrepared(p)} onPointerLeave={()=>setPrepared(null)}
  onFocus={()=>setPrepared(p)} onBlur={()=>setPrepared(null)}
  onClick={()=>{setPrepared(null);setSelected(p);}}>{state.action}{state.value==='DRAFT'&&<ArrowRight size={16}/>}</button></td>
                </tr>;
              })}</tbody>
            </table>
            {pages > 1 && <footer>
              <button type="button" aria-label="Trang trước" disabled={current === 1} onClick={() => setPage(current-1)}><ChevronLeft size={16}/></button>
              {Array.from({length:pages},(_,i)=>i+1).map(n=>n===1||n===pages||Math.abs(n-current)<=1?<button key={n} aria-current={current===n?'page':undefined} onClick={()=>setPage(n)}>{n}</button>:Math.abs(n-current)===2?<span key={n}>…</span>:null)}
              <button type="button" aria-label="Trang sau" disabled={current === pages} onClick={() => setPage(current+1)}><ChevronRight size={16}/></button>
            </footer>}
          </>}
        </div>
      </div></section>


      <Modal
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Hồ sơ kiểm duyệt sản phẩm"
        subtitle={selected && statusOf(selected).value==="MISSING" ? "Cần bổ sung ít nhất một ảnh hoặc liên kết chứng minh nguồn gốc hoặc nhãn sản phẩm." : displayStoreName(selected?.store?.name) || 'Thông tin do cửa hàng cung cấp'}
        icon={<ClipboardCheck className="size-4" />}
        maxWidth="3xl"
        stickyHeader
        className="moderation-review-modal moderation-review-redesign max-w-[920px] [&>.modal-footer]:py-2 [&>.modal-header]:py-2.5 [&>.modal-header_h3]:text-base"
        bodyClassName="p-3 sm:px-5 sm:py-3 [scrollbar-gutter:stable]"
        footer={selected && <div className="moderation-review-footer flex flex-wrap items-center justify-between gap-2 [&>p]:max-w-[340px] [&>p]:text-[11px] [&>p]:leading-5 [&>p]:text-[#7D715E] [&>div]:flex [&>div]:flex-wrap [&>div]:gap-2 [&>div]:max-sm:w-full [&_button]:min-h-10 [&_button]:max-sm:flex-[1_1_150px]"><p>{isOwnProductSubmission(selected, actorId) ? 'Hồ sơ do bạn tạo/gửi. Cần người kiểm duyệt khác.' : isPending ? 'Sản phẩm chỉ mở bán trên hệ thống sau khi được duyệt.' : selected.moderationStatus === 'REJECTED' ? 'Hồ sơ đã bị từ chối.' : 'Hồ sơ đã được phê duyệt.'}</p>{isPending && <div><Button variant="outline" className="moderation-review-reject" disabled={savingId === selected.id || isOwnProductSubmission(selected, actorId)} icon={<XCircle size={14} />} onClick={() => { setRejectionTarget(selected); setRejectionReason(''); }}>Từ chối có lý do</Button><Button variant="gold" icon={<BadgeCheck size={14} />} loading={savingId === selected.id} disabled={selected?.categoryCheck?.status === 'BLOCK' || isOwnProductSubmission(selected, actorId)} onClick={() => void moderate(selected, 'APPROVED')}>Phê duyệt sản phẩm</Button></div>}</div>}>
        {selected && <div key={selected.id} className="moderation-review-content flex flex-col gap-3">
          <div className="moderation-review-overview grid grid-cols-[82px_minmax(0,1fr)] items-center gap-3 sm:gap-5 sm:grid-cols-[136px_minmax(0,1fr)]">
            <div className="moderation-review-gallery min-w-0">
              <div className="moderation-review-photo grid aspect-square place-items-center overflow-hidden rounded-lg border border-[#EAE4D7] bg-[#FAF8F5] text-[#B88E4F] w-full [&>a]:size-full [&_img]:size-full [&_img]:object-contain">{gallery[galleryIndex] ? <a href={gallery[galleryIndex]} target="_blank" rel="noreferrer" aria-label="Mở ảnh sản phẩm lớn"><img src={gallery[galleryIndex]} alt={selected.title} /></a> : <ImageIcon size={40} />}</div>
              {gallery.length > 1 && <div className="moderation-review-thumbnails mt-1.5 flex justify-center gap-1 [&>button]:aspect-square [&>button]:min-w-0 [&>button]:flex-1 [&>button]:max-w-8  [&>button]:cursor-pointer [&>button]:overflow-hidden [&>button]:rounded-lg [&>button]:border [&>button]:border-[#EAE4D7] [&>button]:bg-white [&>button[aria-pressed=true]]:border-2 [&>button[aria-pressed=true]]:border-[#C59B58] [&_img]:size-full [&_img]:object-contain">{gallery.map((url,index) => <button type="button" key={url} aria-label={`Xem ảnh ${index + 1}`} aria-pressed={galleryIndex === index} onClick={() => setGalleryIndex(index)}><img src={url} alt={`Ảnh sản phẩm ${index + 1}`} /></button>)}</div>}
            </div>
            <div className="moderation-review-workspace min-w-0 max-sm:contents">
              <div className="moderation-review-summary flex min-w-0 flex-wrap items-center gap-2">
                <h2 className="text-base font-bold leading-snug wrap-anywhere sm:text-lg">{selected.title}</h2>
                <span className="moderation-status inline-flex items-center gap-1 rounded border border-[#EEDFC6] bg-[#FBF5EB] px-2 py-1 text-[10px] font-semibold leading-snug text-[#8C6226]">{isPending ? 'Chờ duyệt' : selected.moderationStatus === 'REJECTED' ? 'Đã từ chối' : 'Đã duyệt'}</span>
              </div>
              <dl className="moderation-review-facts grid grid-cols-2 gap-2 rounded-md border border-[#EAE4D7] bg-[#FAF8F5] p-3 max-sm:col-span-2 sm:mt-3 md:grid-cols-5 md:gap-0 md:divide-x md:divide-[#EAE4D7] md:[&>div+div]:pl-3 [&>div]:min-w-0 [&_dt]:mb-1 [&_dt]:text-xs [&_dt]:text-[#7D715E] [&_dd]:text-sm [&_dd]:font-semibold [&_dd]:tabular-nums [&_dd]:wrap-anywhere">
                <div><dt>Giá bán</dt><dd className="moderation-review-price text-[#805B27]">{money(selected.price)}</dd></div>
                <div><dt>Giá sàn bảo vệ</dt><dd>{Number(selected.floorPrice || 0) > 0 ? money(Number(selected.floorPrice)) : 'Chưa đặt'}</dd></div>
                <div><dt>Giá an toàn</dt><dd className={Number(selected.floorPrice || 0) > 0 && priceRisk(selected).minimum > 0 && Number(selected.price) < priceRisk(selected).minimum ? 'text-[#B45309]' : 'text-[#059669]'}>{Number(selected.floorPrice || 0) > 0 && priceRisk(selected).minimum > 0 ? money(priceRisk(selected).minimum) : '—'}</dd></div>
                <div><dt>Tồn kho</dt><dd>{Number(selected.stockQuantity || 0).toLocaleString('vi-VN')}</dd></div>
                <div><dt>Mã hàng / Barcode</dt><dd>{selected.sku || 'Chưa cung cấp'}{selected.barcode ? ` · ${selected.barcode}` : ''}</dd></div>
              </dl>
              <CategoryWarning check={categoryPreview.result?.suggestion?categoryPreview.result:selected.categoryCheck}/>
              {Number(selected.floorPrice || 0) > 0 && Number(selected.price) < priceRisk(selected).minimum && (
                <div className="mt-3 rounded-xl border border-[#F59E0B]/40 bg-[#FEF3C7]/60 p-3 text-xs leading-relaxed text-[#92400E]">
                  <strong>Cảnh báo biên mỏng (Quản lý vận hành lưu ý):</strong> Giá bán đang thấp hơn ngưỡng an toàn {priceRisk(selected).minimum.toLocaleString('vi-VN')} ₫. Theo dự phòng ngành, doanh nghiệp dự kiến thiếu {priceRisk(selected).shortage.toLocaleString('vi-VN')} ₫/sp so với giá sàn.
                </div>
              )}
            </div>
          </div>
          <div
            className="moderation-review-tabs grid grid-flow-col auto-cols-[minmax(max-content,1fr)] overflow-x-auto gap-2 rounded-md border border-[#EAE4D7] bg-white p-1 [&>button+button]:before:absolute [&>button+button]:before:inset-y-2.5 [&>button+button]:before:-left-[5px] [&>button+button]:before:w-px [&>button+button]:before:bg-[#EAE4D7] [&>button+button]:before:content-['']"
            role="group"
            aria-label="Các nhóm thông tin hồ sơ"
          >
            {([
              { value: 'INFO', label: 'Thông tin' },
              { value: 'EVIDENCE', label: 'Minh chứng' },
              { value: 'VERIFY', label: 'Đối chiếu & xác nhận' },
              { value: 'DESCRIPTION', label: 'Mô tả' },
              { value: 'VARIANTS', label: 'Phân loại' },
            ] as const).map(tab => (
              <button
                key={tab.value}
                type="button"
                className="relative flex min-h-9 min-w-0 cursor-pointer whitespace-nowrap items-center justify-center gap-x-1.5 rounded border border-transparent px-1.5 py-1.5 text-center text-[11px] font-semibold leading-tight text-[#655A49] transition-colors hover:bg-[#FAF8F5] aria-pressed:border-[#EEDFC6] aria-pressed:bg-[#FBF5EB] aria-pressed:text-[#795A2D] focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-[#C59B58] sm:px-3 sm:text-xs"
                aria-pressed={reviewTab === tab.value}
                aria-controls="moderation-review-tab-content"
                onClick={() => setReviewTab(tab.value)}
              >
                {tab.label}
                {tab.value === 'VARIANTS' && <span className="rounded bg-[#F3EFE6] px-1 text-[10px] tabular-nums">{selected.variants?.length || 0}</span>}
              </button>
            ))}
          </div>
          <div id="moderation-review-tab-content" ref={reviewPanel} className="moderation-review-tab-content relative min-h-[150px] w-full min-w-0" role="region" aria-label={reviewTab === 'INFO' ? 'Thông tin sản phẩm và gian hàng' : reviewTab === 'EVIDENCE' ? 'Tài liệu minh chứng' : reviewTab === 'VERIFY' ? 'Đối chiếu & xác nhận' : reviewTab === 'DESCRIPTION' ? 'Mô tả sản phẩm' : 'Phân loại sản phẩm'}>
            {reviewTab === 'INFO' && <div className="moderation-review-info-grid grid grid-cols-1 gap-3 md:grid-cols-2">
              <section className="product-review-supplier moderation-review-declarations">
                <header><FileText size={17}/><h3>Thông tin công bố</h3></header>
                <dl>
                  <ReviewField title="Danh mục" value={selected.categoryName}/>
                  <ReviewField title="Xuất xứ" value={selected.origin}/>
                  <ReviewField title="Thành phần" value={selected.ingredients}/>
                  <ReviewField title="Nhãn mác" value={selected.labelInfo}/>
                </dl>
              </section>
              <section className="product-review-supplier">
                <header><Store size={18}/><h3>Gian hàng cung cấp</h3></header>
                <div className="product-review-supplier-identity"><span>{selected.store?.logoUrl ? <img src={selected.store.logoUrl} alt="Logo gian hàng" onError={handleProductImageError}/> : <Store size={23}/>}</span><div><strong>{displayStoreName(selected.store?.name) || 'Chưa cung cấp'}</strong><span>{selected.store?.categoryName || selected.categoryName || 'Chưa có ngành hàng'}</span></div></div>
                <dl><div><dt>Quản lý phụ trách</dt><dd>{selected.store?.owner?.fullName || 'Chưa cung cấp'}</dd></div><div><dt>Email liên hệ</dt><dd>{selected.store?.owner?.email ? <a href={`mailto:${selected.store.owner.email}`}>{selected.store.owner.email}</a> : 'Chưa cung cấp'}</dd></div><div><dt>Ngày tạo hồ sơ</dt><dd>{selected.createdAt ? new Date(selected.createdAt).toLocaleString('vi-VN', { timeZone:'Asia/Ho_Chi_Minh' }) : 'Chưa ghi nhận'}</dd></div></dl>
              </section>
            </div>}
            <ProofPreviewScope initial={previews}>
            <ReviewPanel active={reviewTab === 'VERIFY'}><ProductVerificationReview key={selected.id} product={selected} checks={verification} onChange={setVerification} readOnly={selected.moderationStatus!=='DRAFT'}/></ReviewPanel>
            <div hidden={reviewTab !== 'EVIDENCE'}><div className="moderation-review-evidence grid grid-cols-1 gap-4 sm:grid-cols-2"><ProofReviewField title="Nguồn gốc / xuất xứ" links={selected.originProofLinks} images={selected.originProofImages} /><ProofReviewField title="Nhãn mác / thông tin công bố" links={selected.labelProofLinks} images={selected.labelProofImages} /></div></div>
            </ProofPreviewScope>
            {reviewTab === 'DESCRIPTION' && <section className="product-review-description"><header><FileText size={18}/><h3>Mô tả sản phẩm</h3><span>{(selected.description || '').length.toLocaleString('vi-VN')} ký tự</span></header><p>{selected.description?.trim() || 'Chưa cung cấp mô tả sản phẩm.'}</p></section>}
            {reviewTab === 'VARIANTS' && (selected.variants?.length
              ? <ReviewVariants variants={selected.variants} price={Number(selected.price)}/>
              : <div className="moderation-review-no-variants grid justify-items-center gap-3 rounded-2xl border border-dashed border-[#EEDFC6] bg-[#FBF5EB] p-6 text-center text-xs [&>p]:leading-7 [&>p]:text-[#7D715E]"><Package size={24} /><strong>Không có phân loại riêng</strong><p>Sản phẩm sử dụng mã hàng, giá bán và tồn kho trong phần tóm tắt.</p></div>)}
          </div>
          {selected.moderationStatus === 'REJECTED' && selected.moderationReason && <p className="moderation-rejection-note rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] p-3.5 text-xs leading-7 text-[#1A1612]">Lý do từ chối: {selected.moderationReason}</p>}
        </div>}
      </Modal>

      <Modal isOpen={Boolean(rejectionTarget)} onClose={() => setRejectionTarget(null)} title="Từ chối sản phẩm" subtitle={rejectionTarget?.title} icon={<XCircle className="h-5 w-5" />} maxWidth="lg">
        <form onSubmit={submitRejection} className="space-y-4">
          <p className="text-sm text-[#7D715E]">Nêu rõ thông tin cần sửa hoặc tiêu chuẩn chưa đạt. Lý do này sẽ được gửi cho cửa hàng và hiển thị trong quản lý sản phẩm.</p>
          <label className="block text-sm font-semibold">Lý do từ chối <span className="text-rose-600">*</span>
            <textarea value={rejectionReason} onChange={(event) => setRejectionReason(event.target.value)} minLength={3} maxLength={1000} required rows={5} placeholder="Ví dụ: Thiếu thông tin thành phần hoặc xuất xứ chưa rõ ràng..." className="mt-1 w-full rounded-xl border border-[#EAE4D7] bg-[#FAF8F5] px-3 py-2 text-sm outline-none focus:border-[#C59B58]" />
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setRejectionTarget(null)}>Hủy</Button>
            <Button type="submit" variant="danger" loading={savingId === rejectionTarget?.id} disabled={rejectionReason.trim().length < 3 || isOwnProductSubmission(rejectionTarget, actorId)}>Gửi lý do & từ chối</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

type ReviewVariant = NonNullable<Product['variants']>[number];

const variantLabels: Record<string,string> = {
  volume:'Dung tích / khối lượng', formula:'Dạng sản phẩm', package:'Quy cách', shade:'Tông màu',
  finish:'Hiệu ứng', scent:'Mùi hương', weight:'Khối lượng / số lượng', flavor:'Hương vị',
  model:'Phiên bản', color:'Màu sắc', capacity:'Dung lượng', size:'Kích cỡ', style:'Kiểu dáng',
  type:'Loại', specification:'Quy cách', shelfLife:'Hạn dùng', keyActives:'Hoạt chất', notificationNumber:'Số công bố',
};

function variantSpecs({attributes = {}, name}: ReviewVariant) {
  const parts = name.split(/[,·]/).map(part => part.trim().toLowerCase());
  const specs: string[] = [];
  for (const [key,label] of Object.entries(variantLabels)) {
    const value = attributes?.[key];
    if (typeof value !== 'string' && typeof value !== 'number') continue;
    const text = String(value).trim();
    if (text && !parts.includes(text.toLowerCase())) specs.push(label + ': ' + text);
  }
  const dimensions = [attributes?.packageLength, attributes?.packageWidth, attributes?.packageHeight].map(Number);
  const parcel = [];
  if (Number(attributes?.packageWeight) > 0) parcel.push(Number(attributes.packageWeight).toLocaleString('vi-VN') + ' g');
  if (dimensions.every(n => n > 0)) parcel.push(dimensions.map(n => n.toLocaleString('vi-VN')).join(' × ') + ' cm');
  if (parcel.length) specs.push('Đóng gói: ' + parcel.join(' · '));
  return specs;
}

function ReviewVariants({ variants, price }: { variants: ReviewVariant[]; price: number }) {
  const rows = variants.map(variant => ({ variant, specs: variantSpecs(variant) }));
  const common = rows[0].specs.filter(text => rows.every(row => row.specs.includes(text)));
  return <section className="product-review-variant-panel">
    <header><Package size={18}/><h3>Phân loại sản phẩm</h3><span>{variants.length} phân loại</span></header>
    {common.length > 0 && <div className="flex flex-wrap gap-x-5 gap-y-1 border-b border-[#EAE4D7] px-[14px] py-2 text-xs text-[#655A49]">
      {common.map(text => <span key={text} className="min-w-0 break-words">{text}</span>)}
    </div>}
    <div className="product-review-variant-list">{rows.map(({variant, specs}) => {
      const extra = specs.filter(text => !common.includes(text));
      return <article key={variant.id}>
        <div className="product-review-variant-name">
          <span>{variant.imageUrl ? <img src={variant.imageUrl} alt={variant.name} onError={handleProductImageError}/> : <ImageIcon size={22}/>}</span>
          <div><strong>{variant.name}</strong><span>Mã phân loại: {variant.sku || 'Chưa cung cấp'}</span>
            {extra.length > 0 && <p>{extra.join(' · ')}</p>}
          </div>
        </div>
        <dl>
          <div><dt>Giá bán</dt><dd>{money(Number(variant.price ?? price))}</dd></div>
          <div><dt>Giá sàn</dt><dd>{Number(variant.floorPrice) > 0 ? money(Number(variant.floorPrice)) : 'Chưa đặt'}</dd></div>
          <div><dt>Tồn kho</dt><dd>{Number(variant.stockQuantity || 0).toLocaleString('vi-VN')} <small>sp</small></dd></div>
        </dl>
      </article>;
    })}</div>
  </section>;
}

function ReviewField({ title, value }: { title: string; value?: string | null }) {
  return (
    <div className="moderation-review-field">
      <dt>{title}</dt>
      <dd className="whitespace-pre-wrap">{value?.trim() || <span className="moderation-review-missing italic text-[#7D715E]">Chưa cung cấp</span>}</dd>
    </div>
  );
}

function ProofReviewField({ title, links = [], images = [] }: { title: string; links?: string[]; images?: string[] }) {
  const resources = [...new Set([...images, ...links])].filter(url => /^(https?:\/\/|\/(?!\/))/.test(url)).map(url => ({
    url, isImage: images.includes(url) || /\.(png|jpe?g|webp|gif)(?:[?#]|$)|\/image\/upload\//i.test(url),
  }));
  const domain = (url: string) => { try { return new URL(url, window.location.origin).hostname; } catch { return 'Tài liệu đính kèm'; } };
  return (
    <section className="product-review-proof">
      <header><span className="product-review-section-icon"><ClipboardCheck size={18}/></span><h4>{title}</h4><span className="product-review-count">{resources.length ? `${resources.length} tài liệu` : 'Chưa có'}</span></header>
      {resources.length ? <div className="product-review-proof-resources">{resources.map((resource,index) => <a key={resource.url} href={resource.url} onClick={event=>{if(privateProofId(resource.url)){event.preventDefault();void openProductProof(resource.url).catch(()=>toast.error('Không mở được ảnh minh chứng. Vui lòng thử lại.'));}}} target="_blank"  rel="noopener noreferrer" title={resource.url} className={resource.isImage ? 'product-review-proof-image' : 'product-review-proof-link'}>
        {resource.isImage ? <ProtectedProofImage url={resource.url} alt={`${title} · Minh chứng ${index + 1}`}/> : <FileText size={22}/>}
        <div><strong>{resource.isImage ? `Ảnh minh chứng ${index + 1}` : `Tài liệu ${index + 1}`}</strong><span>{privateProofId(resource.url) ? 'Ảnh riêng tư' : domain(resource.url)}</span></div><ExternalLink size={15}/>
      </a>)}</div> : <div className="product-review-proof-empty"><FileText size={28}/><strong>Chưa gửi minh chứng</strong><span>Không có ảnh hoặc liên kết trong hồ sơ này.</span></div>}
    </section>
  );
}

// Keep private previews only for the lifetime of this product dialog.
function ReviewPanel({ active, children }: { active: boolean; children: ReactNode }) {
  const [visited, setVisited] = useState(active);
  useEffect(() => {
    if (active) setVisited(true);
  }, [active]);
  return active || visited ? <div hidden={!active} className="min-w-0">{children}</div> : null;
}
