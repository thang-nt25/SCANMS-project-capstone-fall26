import { registerPrivateCacheReset } from '@/utils/private-cache-session';
import { useState, useEffect, useCallback } from 'react';
import {
  Tag,
  Plus,
  Clock3,
  CheckCircle2,
  ShieldCheck,
  Ban,
  Calendar,
  Search,
  Eye,
} from 'lucide-react';
import { pricingApi, requestError } from '../../services/enterprise-pricing.service';
import { ProposePromotionModal } from './ProposePromotionModal';
import { getSafeProductImageUrl, handleProductImageError } from '@/utils/marketplace.utils';
import { toast } from '../../utils/toast';
import { Modal } from '../ui/Modal';
import { Select } from '../ui/Select';

const money = (val: unknown) =>
  val == null ? '0 đ' : `${Number(val).toLocaleString('vi-VN')} đ`;

let lastPricePromotionsSnapshot: { promotions: any[]; catalog: any[] } | null = null;
registerPrivateCacheReset(() => { lastPricePromotionsSnapshot = null; });

export function ShopPricePromotionsTab({ onChanged }: { onChanged?: () => void } = {}) {
  const [promotions, setPromotions] = useState<any[]>(() => lastPricePromotionsSnapshot?.promotions || []);
  const [catalog, setCatalog] = useState<any[]>(() => lastPricePromotionsSnapshot?.catalog || []);
  const [loading, setLoading] = useState<boolean>(() => !lastPricePromotionsSnapshot);
  const [error, setError] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'ACTIVE' | 'FINISHED'>('ALL');
  const [isCreateOpen, setIsCreateOpen] = useState<boolean>(false);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<any | null>(null);
  const [search, setSearch] = useState('');
  const [viewingId, setViewingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [promotionsRes, catalogRes] = await Promise.all([
        pricingApi.promotions(),
        pricingApi.catalog(),
      ]);
      setPromotions(Array.isArray(promotionsRes) ? promotionsRes : []);
      setCatalog(Array.isArray(catalogRes) ? catalogRes : []);
      lastPricePromotionsSnapshot = { promotions: Array.isArray(promotionsRes) ? promotionsRes : [], catalog: Array.isArray(catalogRes) ? catalogRes : [] };
    } catch (err) {
      setError(requestError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCancelPromotion = async (id: string) => {
    if (cancellingId) return;
    setCancellingId(id);
    try {
      await pricingApi.cancel(id);
      setCancelTarget(null);
      toast.success('Đã hủy chương trình giảm giá.');
      await loadData();
      onChanged?.();
    } catch (err) {
      toast.error(requestError(err));
    } finally {
      setCancellingId(null);
    }
  };

  // Filtered promotions
  const filteredPromotions = promotions.filter((p) => {
    const keyword = search.trim().toLocaleLowerCase('vi-VN');
    if (keyword && ![p.product?.title, p.product?.sku, p.variant?.name, p.variant?.sku, p.reason].some(value => String(value || '').toLocaleLowerCase('vi-VN').includes(keyword))) return false;
    if (activeFilter === 'ALL') return true;
    if (activeFilter === 'PENDING') return p.status === 'PENDING';
    if (activeFilter === 'APPROVED') return p.status === 'APPROVED';
    if (activeFilter === 'ACTIVE') return p.status === 'ACTIVE';
    if (activeFilter === 'FINISHED') return ['REJECTED', 'EXPIRED', 'CANCELLED'].includes(p.status);
    return true;
  });

  // KPI Metrics
  const pendingCount = promotions.filter((p) => p.status === 'PENDING').length;
  const activeCount = promotions.filter((p) => p.status === 'ACTIVE').length;
  const totalBudgetUsed = promotions.reduce((sum, p) => sum + Number(p.budgetUsed || 0), 0);

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'PENDING':
        return (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#FDE68A] bg-[#FEF3C7] px-2 py-0.5 text-xs font-semibold text-[#B45309]">
            <Clock3 className="h-3 w-3" />
            Chờ Ban Quản Trị duyệt
          </span>
        );
      case 'APPROVED':
        return (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#EEDFC6] bg-[#F3EFE6] px-2 py-0.5 text-xs font-semibold text-[#8C6226]">
            <ShieldCheck className="h-3 w-3" />
            Đã duyệt · Chờ bắt đầu
          </span>
        );
      case 'ACTIVE':
        return (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-xs font-semibold text-[#059669]">
            <CheckCircle2 className="h-3 w-3" />
            Đang áp dụng
          </span>
        );
      case 'REJECTED':
        return (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 text-xs font-semibold text-[#DC2626]">
            <Ban className="h-3 w-3" />
            Bị từ chối
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F1F5F9] px-2 py-0.5 text-xs font-semibold text-[#64748B]">
            Đã hủy
          </span>
        );
      case 'EXPIRED':
      default:
        return (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#E2E8F0] bg-[#F1F5F9] px-2 py-0.5 text-xs font-semibold text-[#64748B]">
            Đã kết thúc
          </span>
        );
    }
  };

  return (
    <div className="space-y-4">
      {/* Search, cost summary and status filter */}
      <div className="shop-price-filter-toolbar">
        <div className="shop-price-filter-search"><Search size={16} aria-hidden="true"/><input aria-label="Tìm đề xuất giảm giá" placeholder="Tìm sản phẩm, SKU hoặc lý do đề xuất…" value={search} onChange={event => setSearch(event.target.value)}/></div>
        <div className="shop-price-filter-cost"><span>Chi phí giảm giá</span><strong>{money(totalBudgetUsed)}</strong></div>
        <Select aria-label="Lọc trạng thái đề xuất giảm giá" value={activeFilter} onChange={event => setActiveFilter(event.target.value as typeof activeFilter)} searchable={false} portal className="shop-price-filter-status" options={[
          {value:'ALL', label:'Tất cả trạng thái'},
          {value:'PENDING', label:`Chờ duyệt (${pendingCount})`},
          {value:'ACTIVE', label:`Đang áp dụng (${activeCount})`},
          {value:'APPROVED', label:`Đã duyệt (${promotions.filter(item => item.status === 'APPROVED').length})`},
          {value:'FINISHED', label:`Lịch sử (${promotions.filter(item => ['REJECTED','EXPIRED','CANCELLED'].includes(item.status)).length})`},
        ]}/>

        <div className="flex items-stretch">
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] px-5 py-2.5 text-sm font-semibold text-[#715126] transition-colors hover:bg-[#F3EFE6]"
          >
            <Plus className="h-4 w-4" />
            <span>Tạo đề xuất giảm giá</span>
          </button>
        </div>
      </div>

      {/* Error alert */}
      {error && (
        <div className="rounded-xl border border-[#DC2626]/30 bg-[#FEF2F2] p-3 text-xs text-[#DC2626]">
          {error}
        </div>
      )}

      {/* Promotion List */}
      {loading ? (
        <div className="rounded-2xl border border-[#EAE4D7] bg-white p-8 text-center text-xs text-[#7D715E]">
          Đang tải danh sách chương trình giảm giá...
        </div>
      ) : filteredPromotions.length === 0 ? (
        <div className="rounded-2xl border border-[#EAE4D7] bg-white p-8 text-center">
          <Tag className="mx-auto h-8 w-8 text-[#7D715E]/40" />
          <h4 className="mt-2 text-sm font-semibold text-[#1A1612]">
            Chưa có chương trình giảm giá nào
          </h4>
          <p className="mt-1 text-xs text-[#7D715E]">
            {activeFilter === 'ALL'
              ? 'Tạo đề xuất giảm giá sản phẩm để xúc tiến thương mại có kiểm soát biên lợi nhuận.'
              : 'Không có chương trình nào thuộc bộ lọc này.'}
          </p>
          <button
            onClick={() => setIsCreateOpen(true)}
            className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-[#C59B58] px-4 py-2 text-xs font-bold text-[#1A1612] shadow-2xs hover:bg-[#B88E4F]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tạo đề xuất ngay</span>
          </button>
        </div>
      ) : (
        <div className="shop-price-request-grid">
          {filteredPromotions.map((item) => {
            const product = item.product;
            const variant = item.variant;
            const listPrice = Number(variant?.listPrice ?? variant?.price ?? product?.listPrice ?? product?.price ?? 0);
            const proposedPrice = Number(item.proposedPrice);
            const discountPct = listPrice > 0 ? Math.round(((listPrice - proposedPrice) / listPrice) * 100) : 0;
            const floorPrice = Number(variant?.floorPrice ?? product?.floorPrice ?? 0);
            const budgetUsed = Number(item.budgetUsed || 0);
            const budgetTotal = Number(item.budgetTotal || 1);
            const budgetPct = Math.min(100, Math.round((budgetUsed / budgetTotal) * 100));

            const imgUrl = getSafeProductImageUrl(
              variant?.imageUrl || product?.imageUrl,
              product?.title,
            );

            return (
              <article key={item.id} className="shop-price-request shop-price-request-summary">
                <header className="shop-price-request-header">
                  <img src={imgUrl} alt={product?.title || 'Sản phẩm'} onError={handleProductImageError}/>
                  <div className="shop-price-request-product">
                    <h3>{product?.title || 'Sản phẩm'}</h3>
                    <p>SKU: {variant?.sku || product?.sku || 'Chưa ghi nhận'}</p>
                    <span>{variant ? `Phân loại: ${variant.name}` : 'Toàn bộ phân loại'}</span>
                  </div>
                  <div className="shop-price-request-state">{getStatusBadge(item.status)}</div>
                </header>
                <dl className="shop-price-summary-metrics"><div><dt>Giá đề xuất</dt><dd>{money(proposedPrice)}</dd></div><div><dt>Mức giảm</dt><dd>{discountPct > 0 ? `−${discountPct}%` : '0%'}</dd></div><div><dt>Hết hạn</dt><dd>{new Date(item.endsAt).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</dd></div></dl>
                <div className="shop-price-summary-actions"><button type="button" onClick={() => setViewingId(item.id)}><Eye size={16}/>Xem hồ sơ</button>{['PENDING','APPROVED','ACTIVE'].includes(item.status) && <button type="button" className="shop-price-summary-cancel" onClick={() => setCancelTarget(item)} disabled={cancellingId === item.id}><Ban size={15}/>{cancellingId === item.id ? 'Đang hủy…' : item.status === 'ACTIVE' ? 'Dừng giảm giá' : 'Hủy đề xuất'}</button>}</div>
                <Modal isOpen={viewingId === item.id} onClose={() => setViewingId(null)} title="Hồ sơ đề xuất giảm giá" subtitle={product?.title} icon={<Tag size={22}/>} maxWidth="3xl" stickyHeader className="price-details-dialog shop-price-details" bodyClassName="price-details-body" footer={<div className="price-details-footer"><span>Giờ Việt Nam · GMT+7</span><div><button type="button" className="price-details-close" onClick={() => setViewingId(null)}>Đóng</button>{['PENDING','APPROVED','ACTIVE'].includes(item.status) && <button type="button" className="price-details-cancel" onClick={() => {setViewingId(null);setCancelTarget(item);}}>{item.status === 'ACTIVE' ? 'Dừng giảm giá' : 'Hủy đề xuất'}</button>}</div></div>}>
                <div className="price-details-product"><img src={imgUrl} onError={handleProductImageError} alt={product?.title || 'Sản phẩm'}/><div><h4>{product?.title || 'Sản phẩm'}</h4><p>{variant?.name || 'Toàn bộ phân loại'}</p><span>SKU: {variant?.sku || product?.sku || 'Chưa ghi nhận'}</span></div>{getStatusBadge(item.status)}</div>
                <div className="shop-price-request-body">
                  <section className="shop-price-request-price">
                    <span>Giá đề xuất</span>
                    <div><strong>{money(proposedPrice)}</strong>{discountPct > 0 && <b>−{discountPct}%</b>}</div>
                    <dl><div><dt>Giá niêm yết</dt><dd>{money(listPrice)}</dd></div><div><dt>Giá sàn tối thiểu</dt><dd>{floorPrice > 0 ? money(floorPrice) : 'Chưa thiết lập'}</dd></div></dl>
                  </section>
                  <section className="shop-price-request-period">
                    <h4><Calendar size={15} aria-hidden="true"/> Thời gian áp dụng</h4>
                    <dl>{[['Bắt đầu', item.startsAt], ['Kết thúc', item.endsAt]].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{new Date(value).toLocaleString('vi-VN', {timeZone:'Asia/Ho_Chi_Minh', hour:'2-digit', minute:'2-digit', day:'2-digit', month:'2-digit', year:'numeric'})}</dd></div>)}</dl>
                    <small>Giờ Việt Nam</small>
                  </section>
                  <section className="shop-price-request-reason"><h4>Lý do đề xuất</h4><p>{item.reason || 'Chưa có nội dung'}</p></section>
                </div>
                <footer className="shop-price-request-footer">
                  <div><span>Chi phí giảm đã ghi nhận</span><strong>{money(budgetUsed)}</strong>{budgetTotal < 1000000000000 && <small>/ {money(budgetTotal)} · {budgetPct}% ngân sách</small>}</div>
                </footer>
                {item.reviewNote && <div className="shop-price-request-review"><ShieldCheck size={15} aria-hidden="true"/><div><strong>Phản hồi xét duyệt</strong><p>{item.reviewNote}</p></div></div>}
                {item.createdAt && <p className="shop-price-details-created">Gửi lúc {new Date(item.createdAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</p>}
                </Modal>
              </article>
            );
          })}
        </div>
      )}

      {/* Propose Promotion Modal */}
      <Modal isOpen={Boolean(cancelTarget)} onClose={() => { if (!cancellingId) setCancelTarget(null); }} title={cancelTarget?.status === 'ACTIVE' ? 'Dừng giảm giá sản phẩm?' : 'Hủy đề xuất giảm giá?'} icon={<Ban size={21}/>} maxWidth="xl" className="shop-price-cancel-dialog" footer={<div className="shop-price-cancel-actions"><button type="button" disabled={Boolean(cancellingId)} onClick={() => setCancelTarget(null)}>Giữ lại</button><button type="button" disabled={Boolean(cancellingId)} onClick={() => void handleCancelPromotion(cancelTarget.id)}>{cancellingId ? 'Đang xử lý…' : cancelTarget?.status === 'ACTIVE' ? 'Xác nhận dừng' : 'Xác nhận hủy'}</button></div>}>
        {cancelTarget && <>
          <div className="shop-price-cancel-product"><img src={getSafeProductImageUrl(cancelTarget.variant?.imageUrl || cancelTarget.product?.imageUrl)} onError={handleProductImageError} alt=""/><div><strong>{cancelTarget.product?.title || 'Sản phẩm'}</strong><span>{cancelTarget.variant?.name || 'Toàn bộ phân loại'}</span><b>{money(cancelTarget.proposedPrice)}</b></div></div>
          <p className="shop-price-cancel-message">{cancelTarget.status === 'PENDING' ? 'Đề xuất sẽ được rút khỏi danh sách chờ duyệt.' : 'Ưu đãi sẽ ngừng áp dụng cho đơn hàng mới. Đơn đã đặt giữ nguyên giá.'}</p>
        </>}
      </Modal>
      {isCreateOpen && (
        <ProposePromotionModal
          isOpen={isCreateOpen}
          onClose={() => setIsCreateOpen(false)}
          catalog={catalog}
          onSuccess={() => { void loadData(); onChanged?.(); }}
        />
      )}
    </div>
  );
}
