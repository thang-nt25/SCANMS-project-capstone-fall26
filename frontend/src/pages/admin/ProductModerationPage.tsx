import { handleProductImageError } from '@/utils/image-fallback.utils';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BadgeCheck, Calendar, ClipboardCheck, ExternalLink, Eye, FileText, Image as ImageIcon, Package, Search, Store, XCircle } from 'lucide-react';
import { CustomSelect } from '../../components/ui/CustomSelect';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { productService, type Product } from '../../services/product.service';
import { toast } from '../../utils/toast';
import { authService } from '../../services/auth.service';
import { isOwnProductSubmission } from '../../utils/product-moderation.policy';
import { newestProductsFirst } from '../../utils/product-moderation-order';
import { calculateMinSafePrice, estimateMaxLossPerUnit } from '../../utils/pricing-math';

type ModerationProduct = Product & {
  floorPrice?: number | string | null;
  createdAt?: string;
  moderationStatus?: 'DRAFT' | 'APPROVED' | 'REJECTED';
  moderationReason?: string | null;
  moderatedAt?: string | null;
  store?: Product['store'] & {
    slug?: string;
    logoUrl?: string | null;
    owner?: { id: string; fullName?: string | null; email?: string | null };
  };
  mediaAssets?: Array<{ id: string; urlOrContent: string; title?: string | null }>;
  variants?: Array<{ id: string; name: string; sku: string; price: number | string | null; floorPrice?: number | null; listPrice?: number | null; attributes?: Record<string, string>; imageUrl?: string | null; stockQuantity: number }>;
};

type FilterStatus = 'DRAFT' | 'APPROVED' | 'REJECTED' | 'ALL';

const FILTERS: Array<{ value: FilterStatus; label: string }> = [
  { value: 'DRAFT', label: 'Chờ duyệt' },
  { value: 'APPROVED', label: 'Đã duyệt' },
  { value: 'REJECTED', label: 'Đã từ chối' },
  { value: 'ALL', label: 'Tất cả' },
];

function extractItems(response: any): ModerationProduct[] {
  const body = response?.data ?? response;
  const items = Array.isArray(body) ? body : body?.items;
  return Array.isArray(items) ? items : [];
}

function money(value?: number) {
  return Number(value || 0).toLocaleString('vi-VN') + ' ₫';
}

function imageUrl(product: ModerationProduct) {
  return product.imageUrl || product.mediaAssets?.[0]?.urlOrContent || '';
}

export default function ProductModerationPage({ onQueueChange }: { onQueueChange?: () => void } = {}) {
  const actorId = authService.getCurrentUser()?.id;
  const [filter, setFilter] = useState<FilterStatus>('DRAFT');
  const [search, setSearch] = useState('');
  const [products, setProducts] = useState<ModerationProduct[]>([]);
  const [selected, setSelected] = useState<ModerationProduct | null>(null);
  const [rejectionTarget, setRejectionTarget] = useState<ModerationProduct | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [reviewTab, setReviewTab] = useState<'INFO' | 'EVIDENCE' | 'DESCRIPTION' | 'VARIANTS'>('INFO');
  useEffect(() => { setGalleryIndex(0); setReviewTab('INFO'); }, [selected?.id]);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    try {
      const response = await productService.getModerationProducts(filter);
      setProducts(newestProductsFirst(extractItems(response)));
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error?.message || 'Không tải được hàng đợi kiểm duyệt sản phẩm.');
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => { void loadProducts(); }, [loadProducts]);

  const filteredProducts = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase('vi-VN');
    if (!keyword) return products;
    return products.filter((product) => [
      product.title,
      product.sku,
      product.store?.name,
      product.store?.owner?.fullName,
      product.store?.owner?.email,
    ].some((value) => String(value || '').toLocaleLowerCase('vi-VN').includes(keyword)));
  }, [products, search]);

  const moderate = async (product: ModerationProduct, status: 'APPROVED' | 'REJECTED', reason?: string) => {
    if (isOwnProductSubmission(product, actorId)) {
      toast.error('Hồ sơ do bạn tạo hoặc gửi. Cần người kiểm duyệt độc lập.'); return;
    }
    setSavingId(product.id);
    try {
      await productService.moderateProduct(product.id, status, reason);
      onQueueChange?.();
      toast.success(status === 'APPROVED' ? 'Đã duyệt sản phẩm và đưa lên sàn.' : 'Đã từ chối sản phẩm và gửi lý do cho Shop.');
      setSelected(null);
      setRejectionTarget(null);
      setRejectionReason('');
      await loadProducts();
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
      <div className="space-y-3">
        <section className="moderation-toolbar product-review-filters admin-product-filter-bar rounded-xl border border-[#EAE4D7] bg-white p-3">
          <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
            <label className="relative block min-w-0">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7D715E]" />
              <input aria-label="Tìm sản phẩm, SKU hoặc Shop" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm sản phẩm, SKU, cửa hàng…" className="h-[42px] w-full rounded-lg border border-[#EAE4D7] bg-white pl-9 pr-3 text-[13px] outline-none focus:border-[#C59B58]" />
            </label>
            <div className="min-w-0">
              <label htmlFor="product-review-status" className="sr-only">Trạng thái kiểm duyệt</label>
              <CustomSelect id="product-review-status" compact value={filter} onChange={value => setFilter((value || 'ALL') as FilterStatus)} placeholder="Tất cả trạng thái" options={FILTERS.filter(item => item.value !== 'ALL')} />
            </div>
          </div>
        </section>

        {loading ? (
          <div className="rounded-2xl border border-[#EAE4D7] bg-white p-12 text-center text-sm text-[#7D715E]">Đang tải hồ sơ sản phẩm...</div>
        ) : filteredProducts.length === 0 ? (
          <div className="moderation-empty flex min-h-[300px] flex-col items-center justify-center rounded-2xl border border-[#EAE4D7] bg-white px-6 py-10 text-center">
            <span className="moderation-empty-icon grid size-16 place-items-center rounded-[20px] border border-[#EEDFC6] bg-[#FBF5EB] text-[#B88E4F]"><ClipboardCheck size={30} /></span>
            <p className="mt-4 font-bold">{search.trim() ? 'Không tìm thấy hồ sơ phù hợp' : 'Không có sản phẩm trong danh sách này'}</p>
            <p className="mt-2 text-sm text-[#7D715E]">{search.trim() ? 'Thử tìm bằng tên sản phẩm, mã SKU hoặc tên gian hàng khác.' : filter === 'DRAFT' ? 'Sản phẩm Shop gửi kiểm duyệt sẽ xuất hiện ở mục “Chờ duyệt”.' : 'Chọn trạng thái khác để xem các hồ sơ còn lại.'}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {filteredProducts.map((product) => {
              const pending = product.moderationStatus === 'DRAFT';
              const rejected = product.moderationStatus === 'REJECTED';
              return (
                <article key={product.id} data-moderation-product={product.id} className="moderation-product-card moderation-product-card-detailed">
                  <header className="moderation-card-header">
                    <div className="moderation-card-image">
                      {imageUrl(product) ? <img src={imageUrl(product)} onError={handleProductImageError} alt={product.title}/> : <ImageIcon size={25}/>}
                    </div>
                    <div className="moderation-card-info">
                      <div className="moderation-card-title-row">
                        <h2 title={product.title}>{product.title}</h2>
                        <span className={`moderation-card-status ${rejected ? 'is-rejected' : ''}`}>{pending ? <ClipboardCheck size={12}/> : rejected ? <XCircle size={12}/> : <BadgeCheck size={12}/>} {pending ? 'Chờ duyệt' : rejected ? 'Đã từ chối' : 'Đã duyệt'}</span>
                      </div>
                      <p className="moderation-card-store" title={product.store?.name}><Store size={13}/><span>{product.store?.name || 'Chưa có thông tin Shop'}</span></p>
                      <p className="moderation-card-sku">SKU: {product.sku || '—'}</p>
                    </div>
                  </header>
                  <div className="moderation-card-detail-body">
                    <section className="moderation-card-price-section"><h3>Giá bán</h3><strong className="moderation-card-price-value">{money(product.price)}</strong><dl><div><dt>Giá sàn MAP</dt><dd>{Number(product.floorPrice || 0) > 0 ? money(Number(product.floorPrice)) : 'Chưa thiết lập'}</dd></div><div><dt>Tồn kho</dt><dd>{Number(product.stockQuantity || 0).toLocaleString('vi-VN')}</dd></div></dl></section>
                    <section className="moderation-card-submission-section"><h3><Calendar size={15}/>Thông tin hồ sơ</h3><dl><div><dt>Ngày gửi</dt><dd>{product.createdAt ? new Date(product.createdAt).toLocaleString('vi-VN', {timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'numeric'}) : 'Chưa ghi nhận'}</dd></div><div><dt>Phân loại</dt><dd>{product.variants?.length ? `${product.variants.length} phân loại` : 'Sản phẩm đơn'}</dd></div></dl><span className="moderation-card-timezone">Giờ Việt Nam</span></section>
                    {product.categoryName && <div className="moderation-card-category"><span>Ngành hàng</span><strong>{product.categoryName}</strong></div>}
                  </div>
                  {Number(product.floorPrice || 0) > 0 && Number(product.price) < calculateMinSafePrice(Number(product.floorPrice)) && (
                    <p className="mx-4 mb-3 rounded-xl border border-[#F59E0B]/40 bg-[#FEF3C7]/50 px-3 py-2 text-xs font-semibold text-[#92400E]">
                      Biên mỏng: Giá dưới ngưỡng an toàn ({calculateMinSafePrice(Number(product.floorPrice)).toLocaleString('vi-VN')} ₫) · Rủi ro hụt tối đa {estimateMaxLossPerUnit(Number(product.price), Number(product.floorPrice)).toLocaleString('vi-VN')} ₫/sp
                    </p>
                  )}
                  {rejected && product.moderationReason && <p className="mx-4 mb-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">Lý do từ chối: {product.moderationReason}</p>}
                  <div className={`moderation-card-actions ${pending ? "has-review-actions" : ""}`}>
                    <Button size="sm" variant="outline" icon={<Eye className="h-4 w-4" />} onClick={() => setSelected(product)}>Xem hồ sơ</Button>
                    {pending && <>
                      <Button className="moderation-card-reject" size="sm" variant="outline" disabled={savingId === product.id || isOwnProductSubmission(product, actorId)} icon={<XCircle className="h-4 w-4" />} onClick={() => { setRejectionTarget(product); setRejectionReason(''); }}>Từ chối</Button>
                      <Button className="moderation-card-approve" size="sm" variant="outline" icon={<BadgeCheck className="h-4 w-4" />} loading={savingId === product.id} disabled={isOwnProductSubmission(product, actorId)} onClick={() => void moderate(product, 'APPROVED')}>Phê duyệt</Button>
                    </>}
                  </div>
                  {isOwnProductSubmission(product, actorId) && <p className="mx-4 mb-3 text-xs text-[#7D715E]">Hồ sơ do bạn tạo/gửi. Cần người kiểm duyệt khác.</p>}
                </article>
              );
            })}
          </div>
        )}
      </div>

      <Modal
        isOpen={Boolean(selected)}
        onClose={() => setSelected(null)}
        title="Hồ sơ kiểm duyệt sản phẩm"
        subtitle={selected?.store?.name || 'Thông tin do Shop cung cấp'}
        icon={<ClipboardCheck className="size-4" />}
        maxWidth="3xl"
        stickyHeader
        className="moderation-review-modal moderation-review-redesign max-w-[1020px] [&>.modal-header]:py-2.5 [&>.modal-header_h3]:text-base"
        bodyClassName="pt-3 [scrollbar-gutter:stable] sm:pt-3.5"
        footer={selected && <div className="moderation-review-footer flex flex-wrap items-center justify-between gap-3.5 py-1 [&>p]:max-w-[340px] [&>p]:text-[11px] [&>p]:leading-7 [&>p]:text-[#7D715E] [&>div]:flex [&>div]:flex-wrap [&>div]:gap-2 [&>div]:max-sm:w-full [&_button]:min-h-10 [&_button]:max-sm:flex-[1_1_150px]"><p>{isOwnProductSubmission(selected, actorId) ? 'Hồ sơ do bạn tạo/gửi. Cần người kiểm duyệt khác.' : isPending ? 'Sản phẩm chỉ lên sàn sau khi được duyệt.' : selected.moderationStatus === 'REJECTED' ? 'Hồ sơ đã bị từ chối.' : 'Hồ sơ đã được phê duyệt.'}</p>{isPending && <div><Button variant="outline" className="moderation-review-reject" disabled={savingId === selected.id || isOwnProductSubmission(selected, actorId)} icon={<XCircle size={14} />} onClick={() => { setRejectionTarget(selected); setRejectionReason(''); }}>Từ chối có lý do</Button><Button variant="gold" icon={<BadgeCheck size={14} />} loading={savingId === selected.id} disabled={isOwnProductSubmission(selected, actorId)} onClick={() => void moderate(selected, 'APPROVED')}>Phê duyệt sản phẩm</Button></div>}</div>}>
        {selected && <div className="moderation-review-content flex flex-col gap-4">
          <div className="moderation-review-overview grid grid-cols-1 gap-6 sm:grid-cols-[minmax(0,280px)_minmax(0,1fr)]">
            <div className="moderation-review-gallery min-w-0">
              <div className="moderation-review-photo grid aspect-square place-items-center overflow-hidden rounded-2xl border border-[#EAE4D7] bg-[#FAF8F5] text-[#B88E4F] max-sm:max-h-[280px] [&>a]:size-full [&_img]:size-full [&_img]:object-contain">{gallery[galleryIndex] ? <a href={gallery[galleryIndex]} target="_blank" rel="noreferrer" aria-label="Mở ảnh sản phẩm lớn"><img src={gallery[galleryIndex]} alt={selected.title} /></a> : <ImageIcon size={40} />}</div>
              {gallery.length > 1 && <div className="moderation-review-thumbnails mt-2.5 flex gap-2 overflow-x-auto pb-1 [&>button]:size-13 [&>button]:shrink-0 [&>button]:cursor-pointer [&>button]:overflow-hidden [&>button]:rounded-lg [&>button]:border [&>button]:border-[#EAE4D7] [&>button]:bg-white [&>button[aria-pressed=true]]:border-2 [&>button[aria-pressed=true]]:border-[#C59B58] [&_img]:size-full [&_img]:object-contain">{gallery.map((url,index) => <button type="button" key={url} aria-label={`Xem ảnh ${index + 1}`} aria-pressed={galleryIndex === index} onClick={() => setGalleryIndex(index)}><img src={url} alt={`Ảnh sản phẩm ${index + 1}`} /></button>)}</div>}
            </div>
            <div className="moderation-review-workspace min-w-0">
            <div className="moderation-review-summary [&>h2]:mt-3 [&>h2]:mb-5 [&>h2]:text-xl [&>h2]:font-bold [&>h2]:leading-relaxed [&>h2]:wrap-anywhere">
              <span className="moderation-status inline-flex items-center gap-1 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-2 py-1 text-[10px] font-semibold leading-snug text-[#8C6226]">{isPending ? 'Chờ duyệt' : selected.moderationStatus === 'REJECTED' ? 'Đã từ chối' : 'Đã duyệt'}</span>
              <h2>{selected.title}</h2>
              <dl className="moderation-review-facts grid grid-cols-2 gap-4 [&_dt]:mb-1.5 [&_dt]:text-[11px] [&_dt]:text-[#7D715E] [&_dd]:text-[13px] [&_dd]:font-semibold [&_dd]:wrap-anywhere">
                <div><dt>Giá bán</dt><dd className="moderation-review-price text-xl!">{money(selected.price)}</dd></div>
                <div><dt>Giá sàn bảo vệ</dt><dd>{Number(selected.floorPrice || 0) > 0 ? money(Number(selected.floorPrice)) : 'Chưa đặt'}</dd></div>
                <div><dt>Tồn kho</dt><dd>{Number(selected.stockQuantity || 0).toLocaleString('vi-VN')}</dd></div>
                <div><dt>SKU</dt><dd>{selected.sku || 'Chưa cung cấp'}</dd></div>
                <div><dt>Danh mục</dt><dd>{selected.categoryName || 'Chưa cung cấp'}</dd></div>
              </dl>
              {Number(selected.floorPrice || 0) > 0 && Number(selected.price) < calculateMinSafePrice(Number(selected.floorPrice)) && (
                <div className="mt-3 rounded-xl border border-[#F59E0B]/40 bg-[#FEF3C7]/60 p-3 text-xs leading-relaxed text-[#92400E]">
                  <strong>Cảnh báo biên mỏng (System Manager lưu ý):</strong> Giá bán đang thấp hơn ngưỡng an toàn {calculateMinSafePrice(Number(selected.floorPrice)).toLocaleString('vi-VN')} ₫. Nếu áp tối đa Voucher KOL + Deal 25%, doanh nghiệp có thể hụt tối đa {estimateMaxLossPerUnit(Number(selected.price), Number(selected.floorPrice)).toLocaleString('vi-VN')} ₫/sp so với giá sàn.
                </div>
              )}
            </div>
            </div>
          </div>
          <div
            className="moderation-review-tabs grid grid-cols-4 gap-2 rounded-xl border border-[#EAE4D7] bg-white p-1.5 [&>button+button]:before:absolute [&>button+button]:before:inset-y-2.5 [&>button+button]:before:-left-[5px] [&>button+button]:before:w-px [&>button+button]:before:bg-[#EAE4D7] [&>button+button]:before:content-['']"
            role="group"
            aria-label="Các nhóm thông tin hồ sơ"
          >
            {([
              { value: 'INFO', label: 'Thông tin' },
              { value: 'EVIDENCE', label: 'Minh chứng' },
              { value: 'DESCRIPTION', label: 'Mô tả' },
              { value: 'VARIANTS', label: 'Phân loại' },
            ] as const).map(tab => (
              <button
                key={tab.value}
                type="button"
                className="relative flex min-h-10 min-w-0 cursor-pointer flex-wrap items-center justify-center gap-x-1.5 rounded-lg border border-transparent px-1.5 py-1.5 text-center text-[11px] font-semibold leading-tight text-[#655A49] transition-colors hover:bg-[#FAF8F5] aria-pressed:border-[#EEDFC6] aria-pressed:bg-[#FBF5EB] aria-pressed:text-[#795A2D] focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-[#C59B58] sm:px-3 sm:text-xs"
                aria-pressed={reviewTab === tab.value}
                aria-controls="moderation-review-tab-content"
                onClick={() => setReviewTab(tab.value)}
              >
                {tab.label}
                {tab.value === 'VARIANTS' && <span className="rounded bg-[#F3EFE6] px-1 text-[10px] tabular-nums">{selected.variants?.length || 0}</span>}
              </button>
            ))}
          </div>
          <div id="moderation-review-tab-content" className="moderation-review-tab-content relative min-h-[150px] w-full min-w-0" role="region" aria-label={reviewTab === 'INFO' ? 'Thông tin sản phẩm và gian hàng' : reviewTab === 'EVIDENCE' ? 'Tài liệu minh chứng' : reviewTab === 'DESCRIPTION' ? 'Mô tả sản phẩm' : 'Phân loại sản phẩm'}>
            {reviewTab === 'INFO' && <div className="moderation-review-info-grid grid grid-cols-1 gap-5 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
              <section className="moderation-review-declarations [&>h3]:mb-3.5 [&>h3]:text-[13px] [&>h3]:font-bold [&>div]:grid [&>div]:gap-3.5"><h3>Thông tin công bố</h3><div><ReviewField title="Xuất xứ" value={selected.origin} /><ReviewField title="Thành phần" value={selected.ingredients} /><ReviewField title="Nhãn mác" value={selected.labelInfo} /></div></section>
              <section className="product-review-supplier">
                <header><Store size={18}/><h3>Gian hàng cung cấp</h3></header>
                <div className="product-review-supplier-identity"><span>{selected.store?.logoUrl ? <img src={selected.store.logoUrl} alt="Logo gian hàng" onError={handleProductImageError}/> : <Store size={23}/>}</span><div><strong>{selected.store?.name || 'Chưa cung cấp'}</strong><span>{selected.categoryName || 'Chưa có ngành hàng'}</span></div></div>
                <dl><div><dt>Quản lý phụ trách</dt><dd>{selected.store?.owner?.fullName || 'Chưa cung cấp'}</dd></div><div><dt>Email liên hệ</dt><dd>{selected.store?.owner?.email ? <a href={`mailto:${selected.store.owner.email}`}>{selected.store.owner.email}</a> : 'Chưa cung cấp'}</dd></div><div><dt>Ngày tạo hồ sơ</dt><dd>{selected.createdAt ? new Date(selected.createdAt).toLocaleString('vi-VN', { timeZone:'Asia/Ho_Chi_Minh' }) : 'Chưa ghi nhận'}</dd></div></dl>
              </section>
            </div>}
            {reviewTab !== 'INFO' && (
              <div key={reviewTab} className="min-w-0">
            {reviewTab === 'EVIDENCE' && <div className="moderation-review-evidence grid grid-cols-1 gap-4 sm:grid-cols-2"><ProofReviewField title="Nguồn gốc / xuất xứ" links={selected.originProofLinks} images={selected.originProofImages} /><ProofReviewField title="Nhãn mác / thông tin công bố" links={selected.labelProofLinks} images={selected.labelProofImages} /></div>}
            {reviewTab === 'DESCRIPTION' && <section className="product-review-description"><header><FileText size={18}/><h3>Mô tả sản phẩm</h3><span>{(selected.description || '').length.toLocaleString('vi-VN')} ký tự</span></header><p>{selected.description?.trim() || 'Chưa cung cấp mô tả sản phẩm.'}</p></section>}
            {reviewTab === 'VARIANTS' && (selected.variants?.length ? <section className="product-review-variant-panel"><header><Package size={18}/><h3>Phân loại sản phẩm</h3><span>{selected.variants.length} phân loại</span></header><div className="product-review-variant-list">{selected.variants.map(variant => <article key={variant.id}><div className="product-review-variant-name"><span>{variant.imageUrl ? <img src={variant.imageUrl} alt={variant.name} onError={handleProductImageError}/> : <ImageIcon size={22}/>}</span><div><strong>{variant.name}</strong><span>SKU: {variant.sku || 'Chưa cung cấp'}</span>{Object.keys(variant.attributes || {}).length > 0 && <p>{Object.entries(variant.attributes || {}).map(([key,value]) => `${key}: ${value}`).join(' · ')}</p>}</div></div><dl><div><dt>Giá bán</dt><dd>{money(Number(variant.price ?? selected.price))}</dd></div><div><dt>Giá sàn</dt><dd>{Number(variant.floorPrice) > 0 ? money(Number(variant.floorPrice)) : 'Chưa đặt'}</dd></div><div><dt>Tồn kho</dt><dd>{Number(variant.stockQuantity || 0).toLocaleString('vi-VN')} <small>sp</small></dd></div></dl></article>)}</div></section> : <div className="moderation-review-no-variants grid justify-items-center gap-3 rounded-2xl border border-dashed border-[#EEDFC6] bg-[#FBF5EB] p-6 text-center text-xs [&>p]:leading-7 [&>p]:text-[#7D715E]"><Package size={24} /><strong>Không có phân loại riêng</strong><p>Sản phẩm sử dụng SKU, giá bán và tồn kho trong phần tóm tắt.</p></div>)}
              </div>
            )}
          </div>
          {selected.moderationStatus === 'REJECTED' && selected.moderationReason && <p className="moderation-rejection-note rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] p-3.5 text-xs leading-7 text-[#1A1612]">Lý do từ chối: {selected.moderationReason}</p>}
        </div>}
      </Modal>

      <Modal isOpen={Boolean(rejectionTarget)} onClose={() => setRejectionTarget(null)} title="Từ chối sản phẩm" subtitle={rejectionTarget?.title} icon={<XCircle className="h-5 w-5" />} maxWidth="lg">
        <form onSubmit={submitRejection} className="space-y-4">
          <p className="text-sm text-[#7D715E]">Nêu rõ thông tin cần sửa hoặc tiêu chuẩn chưa đạt. Lý do này sẽ được gửi cho Shop và hiển thị trong quản lý sản phẩm.</p>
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

function ReviewField({ title, value }: { title: string; value?: string | null }) {
  return (
    <section className="moderation-review-field [&>h4]:mb-1.5 [&>h4]:text-[11px] [&>h4]:font-semibold [&>h4]:text-[#7D715E] [&>p]:text-xs [&>p]:leading-7 [&>p]:whitespace-pre-wrap [&>p]:wrap-anywhere">
      <h4>{title}</h4>
      <p>{value?.trim() || <span className="moderation-review-missing italic text-[#7D715E]">Chưa cung cấp</span>}</p>
    </section>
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
      {resources.length ? <div className="product-review-proof-resources">{resources.map((resource,index) => <a key={resource.url} href={resource.url} target="_blank" rel="noopener noreferrer" title={resource.url} className={resource.isImage ? 'product-review-proof-image' : 'product-review-proof-link'}>
        {resource.isImage ? <img src={resource.url} alt={`${title} · Minh chứng ${index + 1}`} loading="lazy"/> : <FileText size={22}/>}
        <div><strong>{resource.isImage ? `Ảnh minh chứng ${index + 1}` : `Tài liệu ${index + 1}`}</strong><span>{domain(resource.url)}</span></div><ExternalLink size={15}/>
      </a>)}</div> : <div className="product-review-proof-empty"><FileText size={28}/><strong>Chưa gửi minh chứng</strong><span>Không có ảnh hoặc liên kết trong hồ sơ này.</span></div>}
    </section>
  );
}
