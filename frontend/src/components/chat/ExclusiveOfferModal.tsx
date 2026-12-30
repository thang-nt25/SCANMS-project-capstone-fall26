import { useDealRate } from './useDealRate';
import { DealProductRate, DealApprovalInfo } from './DealRateInfo';
import { DealDatePreview, DealTermField, useDealTerm, validDealDays } from './DealDatePreview';
import { DealKpiProgress } from '../affiliate/DealKpiProgress';
import { describeProductDeal, type ProductActiveDealSummary } from './dealProductStatus';
import { useCommissionPolicy } from '../../services/commission-policy.service';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  Handshake,
  X,
  Loader2,
  Check,
  AlertCircle,
  Search,
} from 'lucide-react';
import api from '../../services/api';
import { authService } from '../../services/auth.service';
import { referralLinksService } from '../../services/referral-links.service';
import { formatMoney, getSafeProductImageUrl, handleProductImageError } from '../../utils/marketplace.utils';
import { calculateMinSafePrice } from '../../utils/pricing-math';

type Choice = { id: string; fullName: string };

interface Props {
  collaborator?: Choice;
  productId?: string;
  storeId?: string;
  onClose: () => void;
  onSuccess: (conversationId: string) => void;
  mode?: 'offer' | 'proposal';
  initialProductIds?: string[];
}

interface ProductItem {
  id: string;
  title: string;
  imageUrl?: string;
  price: number;
  floorPrice?: number;
  storeId: string;
  storeName: string;
  baseRate: number;
  tierName?: string | null; standardRate?: number; maxRate?: number; approvalThreshold?: number; maxVoucherRate?: number; policyVersion?: string;
  activeDeal?: ProductActiveDealSummary | null;
}

export function ExclusiveOfferModal({
  collaborator,
  productId,
  storeId,
  onClose,
  onSuccess,
  mode = 'proposal',
  initialProductIds = [],
}: Props) {
  const { data: globalPolicy } = useCommissionPolicy();

  const currentUser = authService.getCurrentUser();
  const collaboratorId =
    collaborator?.id || (currentUser?.role === 'COLLABORATOR' ? currentUser.id : '');

  const [products, setProducts] = useState<ProductItem[]>([]);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>(
    initialProductIds.length > 0 ? initialProductIds : productId ? [productId] : []
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [targetOrders, setTargetOrders] = useState<number | ''>(30);
  const duration = useDealTerm();
  const days = duration.days;
  const [plan, setPlan] = useState<string>(
    'Thực hiện video đánh giá chuyên sâu giới thiệu sản phẩm và hướng dẫn khách mua qua liên kết tiếp thị độc quyền.'
  );
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const lock = useRef(false);

  const selectedPolicyProducts=products.filter(product=>selectedProductIds.includes(product.id));
  const policyProduct=selectedPolicyProducts[0]??products[0];
  const policy=policyProduct?.maxRate!=null?{baseRate:Math.max(...(selectedPolicyProducts.length?selectedPolicyProducts:[policyProduct]).map(product=>product.standardRate??product.baseRate)),maxRate:policyProduct.maxRate,approvalThreshold:policyProduct.approvalThreshold??0}:globalPolicy;
  const {rate,setRate,minRate,maxRate,approvalThreshold,available,invalid:isRateInvalid,presets}=useDealRate(policyProduct ? policy : undefined);

  // Load products with lock status (khóa chặt theo cửa hàng được chọn)
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    const targetCollabId = collaboratorId || currentUser?.id || '';
    referralLinksService
      .getCollaboratorDealProducts(targetCollabId, storeId)
      .then((items: ProductItem[]) => {
        if (!active) return;

        // Xác định chính xác storeId mục tiêu:
        // 1. Ưu tiên storeId được truyền trực tiếp từ tab Shop
        // 2. Nếu không có, suy ra từ productId hoặc initialProductIds
        const effectiveStoreId =
          storeId ||
          (productId ? items.find((p) => p.id === productId)?.storeId : undefined) ||
          (initialProductIds.length > 0
            ? items.find((p) => initialProductIds.includes(p.id))?.storeId
            : undefined);

        // Khóa chặt: chỉ hiển thị sản phẩm của đúng 1 cửa hàng đó
        const storeItems = effectiveStoreId
          ? items.filter((p) => p.storeId === effectiveStoreId)
          : items;

        setProducts(storeItems);

        // Giữ lại các ID hợp lệ thuộc cửa hàng này và CHƯA bị khóa Deal
        const validSelectedIds = selectedProductIds.filter((id) =>
          storeItems.some((p) => p.id === id && !p.activeDeal?.isLocked)
        );

        if (validSelectedIds.length > 0) {
          setSelectedProductIds(validSelectedIds);
        } else if (storeItems.length > 0) {
          const firstUnlocked = storeItems.find((p) => !p.activeDeal?.isLocked);
          setSelectedProductIds(firstUnlocked ? [firstUnlocked.id] : []);
        }
      })
      .catch(() => {
        if (active) setError('Không tải được danh sách sản phẩm. Vui lòng đóng và thử lại.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [collaboratorId, storeId, productId]);

  // Handle escape & outside click
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, busy]);

  const targetStoreId =
    storeId ||
    (productId ? products.find((p) => p.id === productId)?.storeId : undefined) ||
    (selectedProductIds.length > 0
      ? products.find((p) => selectedProductIds.includes(p.id))?.storeId
      : undefined);

  const filteredProducts = products.filter((p) => {
    const matchesStore = targetStoreId ? p.storeId === targetStoreId : true;
    const matchesSearch = p.title.toLowerCase().includes(searchQuery.toLowerCase().trim());
    return matchesStore && matchesSearch;
  });

  const toggleProduct = (p: ProductItem) => {
    if (p.activeDeal?.isLocked) return;
    // Chặn chọn sản phẩm của cửa hàng khác
    if (targetStoreId && p.storeId !== targetStoreId) return;
    setSelectedProductIds((prev) => {
      if (prev.includes(p.id)) {
        if (prev.length === 1) return prev; // Keep at least one
        return prev.filter((id) => id !== p.id);
      } else {
        return [...prev, p.id];
      }
    });
  };

  const selectedProducts = products.filter((p) => selectedProductIds.includes(p.id));
  const primaryProduct = selectedProducts[0] || filteredProducts[0] || products[0];

  const handleRatePreset = (preset: number) => {
    setRate(preset);
  };

  const handleRateChange = (val: string) => {
    if (val === '') {
      setRate('');
      return;
    }
    const num = parseFloat(val);
    if (!isNaN(num)) {
      setRate(num);
    }
  };

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (isRateInvalid || lock.current || selectedProductIds.length === 0 || !primaryProduct) return;
    lock.current = true;
    setBusy(true);
    setError(null);

    const numRate = Number(rate);
    const numTargetOrders = Math.max(1, Math.min(10000, Math.round(Number(targetOrders) || 30)));
    const numDays = days;
    if (!validDealDays(numDays)) {
      setError('Thời hạn cam kết từ 7 đến 366 ngày.');
      lock.current = false;
      setBusy(false);
      return;
    }

    try {
      const storeScopeId = primaryProduct.storeId || targetStoreId;
      const validProductIds = selectedProductIds.filter((id) => {
        const item = products.find((p) => p.id === id);
        return item && !item.activeDeal?.isLocked && (!storeScopeId || item.storeId === storeScopeId);
      });
      if (validProductIds.length === 0) {
        setError('Sản phẩm đã chọn đang có thỏa thuận độc quyền. Vui lòng chọn sản phẩm khác.');
        lock.current = false;
        setBusy(false);
        return;
      }
      const finalProductIds = validProductIds;
      const isMulti = finalProductIds.length > 1;
      const scopeType = isMulti ? 'SELECTED_PRODUCTS' : 'SINGLE_PRODUCT';

      const response: any = await api.post(
        mode === 'proposal' ? '/affiliate-deals/proposals' : '/affiliate-deals/offers',
        {
          ...(mode === 'offer' ? { collaboratorId } : {}),
          productId: finalProductIds[0],
          proposedCommissionRate: numRate,
          scopeType,
          ...(isMulti ? { productIds: finalProductIds } : {}),
          targetOrders: numTargetOrders,
          commitmentDays: numDays,
          videoReviewCommitment: true,
          salesCommitment: plan.trim(),
        },
        { timeout: 95000 }
      );

      const offer = response?.data?.data || response?.data || response;
      if (!offer?.conversationId) {
        throw new Error('Phản hồi chưa có mã cuộc hội thoại.');
      }
      onSuccess(offer.conversationId);
    } catch (caught: any) {
      const message = caught?.response?.data?.message || caught?.message;
      setError(
        Array.isArray(message) ? message.join('. ') : message || 'Không gửi được đề xuất thỏa thuận.'
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const presetPills = presets;

  const modalContent = <div className="exclusive-deal-overlay" onClick={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="koc-deal-title" className="exclusive-deal-dialog">
      <header className="exclusive-deal-header"><div><h2 id="koc-deal-title">{mode === 'proposal' ? 'Đề xuất thỏa thuận' : 'Đề nghị thỏa thuận'}</h2><p>{primaryProduct?.storeName}</p></div><button type="button" disabled={busy} onClick={onClose} aria-label="Đóng đề xuất thỏa thuận"><X size={20} /></button></header>
      <form onSubmit={submit} className="exclusive-deal-form">
        <div className="exclusive-deal-columns">
          <section className="exclusive-deal-catalog" aria-label="Sản phẩm áp dụng">
            <div className="exclusive-deal-section-heading"><h3>Chọn sản phẩm</h3><span>Đã chọn {selectedProductIds.length}</span></div>
            <div className="exclusive-deal-search"><Search size={17} /><input aria-label="Tìm sản phẩm trong cửa hàng" placeholder="Tìm sản phẩm…" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} /></div>
            <div className="exclusive-deal-products">
              {loading ? <p className="exclusive-deal-empty" role="status"><Loader2 size={20} className="animate-spin" />Đang tải sản phẩm…</p> : !filteredProducts.length ? <p className="exclusive-deal-empty">Không có sản phẩm phù hợp.</p> : filteredProducts.map(p => {
                const selected = selectedProductIds.includes(p.id);
                const locked = Boolean(p.activeDeal?.isLocked);
                const dealSummary = p.activeDeal ? describeProductDeal(p.activeDeal) : null;
                if (locked && p.activeDeal) {
                  return (
                    <div key={p.id} className="exclusive-deal-product cursor-default bg-[#FAF8F5]/75">
                      <img src={getSafeProductImageUrl(p.imageUrl)} onError={handleProductImageError} alt={p.title} />
                      <span className="exclusive-deal-product-info">
                        <strong>{p.title}</strong>
                        <span>{formatMoney(p.price)}</span>
                        <DealProductRate product={p} />
                        {dealSummary && <small className="font-medium text-[#895514]">{dealSummary.headline} · {dealSummary.deadline}</small>}
                      </span>
                      <DealKpiProgress
                        id={p.activeDeal.id}
                        product={p}
                        storeName={p.storeName}
                        collaboratorName={collaborator?.fullName}
                        triggerLabel="Chi tiết deal"
                        wrapperClassName="shrink-0"
                        triggerClassName="inline-flex h-8 items-center justify-center rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-2.5 text-[11px] font-semibold text-[#855F2D] hover:border-[#C59B58] hover:bg-[#F5E6CA] whitespace-nowrap cursor-pointer"
                      />
                    </div>
                  );
                }
                return (
                  <div key={p.id} className={`exclusive-deal-product ${selected ? '!bg-[#FBF5EB] rounded-[10px]' : ''}`}>
                    <button type="button" disabled={busy} aria-pressed={selected} className="flex flex-1 min-w-0 items-center gap-[10px] text-left cursor-pointer bg-transparent border-0 p-0" onClick={() => toggleProduct(p)}>
                      <img src={getSafeProductImageUrl(p.imageUrl)} onError={handleProductImageError} alt={p.title} />
                      <span className="exclusive-deal-product-info">
                        <strong>{p.title}</strong>
                        <span>{formatMoney(p.price)}</span>
                        <DealProductRate product={p} offer={selected ? rate : undefined} />
                        {dealSummary && <small className="!text-[#7D715E]">{dealSummary.headline} · {dealSummary.deadline}</small>}
                      </span>
                      <span className="exclusive-deal-check" aria-hidden="true">{selected ? <Check size={14} /> : null}</span>
                    </button>
                    {p.activeDeal && (
                      <DealKpiProgress
                        id={p.activeDeal.id}
                        product={p}
                        storeName={p.storeName}
                        collaboratorName={collaborator?.fullName}
                        triggerLabel="Thỏa thuận trước"
                        wrapperClassName="shrink-0"
                        triggerClassName="inline-flex h-7 items-center justify-center rounded-lg border border-[#EAE4D7] bg-white px-2 text-[11px] font-medium text-[#7D715E] hover:border-[#C59B58] hover:text-[#855F2D] whitespace-nowrap cursor-pointer"
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </section>
          <section className="exclusive-deal-terms" aria-label="Điều kiện thỏa thuận">
            <h3>Điều kiện thỏa thuận</h3>
            <div className="exclusive-deal-field"><label htmlFor="deal-rate">Thù lao thỏa thuận đề xuất *</label><div className="exclusive-deal-unit"><input id="deal-rate" type="number" readOnly={!available} min={minRate} max={maxRate} step="0.1" value={rate} onChange={e => handleRateChange(e.target.value)} onBlur={()=>{if(rate==='')setRate(null)}} required /><span>%</span></div>
              <div className="exclusive-deal-presets" role="group" aria-label="Mức thù lao gợi ý">{presetPills.map(value => <button key={value} type="button" aria-pressed={rate === value} onClick={() => handleRatePreset(value)}>{value}%</button>)}</div>
              {available && isRateInvalid && <p role="alert" className="mt-2 text-xs text-[#DC2626]">Nhập mức thỏa thuận từ {minRate}% đến {maxRate}%.</p>}
              {policyProduct && policy && !available && <p role="alert" className="mt-2 text-xs text-[#DC2626]">Không có mức thỏa thuận cao hơn thù lao tiêu chuẩn trong giới hạn hiện tại.</p>}
              <DealApprovalInfo offer={rate} threshold={approvalThreshold} ceiling={maxRate} />
            </div>
            <div className="exclusive-deal-targets">
              <div className="exclusive-deal-field"><label htmlFor="deal-orders">Chỉ tiêu đơn hàng *</label><div className="exclusive-deal-unit"><input id="deal-orders" type="number" min="1" max="10000" step="1" value={targetOrders} onChange={e => setTargetOrders(e.target.value === '' ? '' : Math.max(1, Math.min(10000, Math.round(Number(e.target.value)))))} onBlur={() => setTargetOrders(prev => prev === '' ? 30 : Math.max(1, Math.min(10000, Math.round(Number(prev)))))} required /><span>đơn</span></div></div>
              <DealTermField id="deal-days" value={duration} disabled={busy}/>
            </div>
            <DealDatePreview days={duration.days}/>
            {selectedProducts.length > 0 && rate !== null && rate !== '' && Number.isFinite(Number(rate)) && (() => {
              const dealRateNum = Number(rate);
              const avgPrice = selectedProducts.reduce((sum, item) => sum + Number(item.price || 0), 0) / selectedProducts.length;
              const avgFloor = selectedProducts.reduce((sum, item) => sum + Number(item.floorPrice || 0), 0) / selectedProducts.length;
              const maxVoucherPct = Number(policyProduct?.maxVoucherRate ?? 10);
              const minSafePrice = avgFloor > 0 ? calculateMinSafePrice(avgFloor, maxVoucherPct / 100, dealRateNum / 100) : 0;
              const netAfterDealAndVoucher = Math.round(avgPrice * (1 - dealRateNum / 100 - maxVoucherPct / 100));
              const belowFloor = avgFloor > 0 && netAfterDealAndVoucher < avgFloor;
              const stdRateNum = Number(policyProduct?.standardRate ?? policyProduct?.baseRate ?? 10);
              const totalPerOrder = Math.round(avgPrice * dealRateNum / 100);
              const stdPerOrder = Math.round(avgPrice * stdRateNum / 100);
              const diffPerOrder = Math.max(0, totalPerOrder - stdPerOrder);
              const ordersGoal = Math.max(1, Number(targetOrders) || 0);
              return (
                <div className="rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] p-3 text-xs space-y-1.5" data-testid="ctv-deal-income-estimate">
                  <div className="flex items-center justify-between gap-2 font-semibold text-[#1A1612]">
                    <span>Ước tính thu nhập CTV {selectedProducts.length > 1 ? '(theo đơn giá TB)' : ''}</span>
                    <span className="tabular-nums text-[#895514]">{formatMoney(totalPerOrder)} / đơn</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[#7D715E] tabular-nums">
                    <span>Tiêu chuẩn mở khóa sau 14 ngày ({stdRateNum}%)</span>
                    <span className="font-medium text-[#1A1612]">{formatMoney(stdPerOrder)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[#7D715E] tabular-nums">
                    <span>Chênh lệch giữ chờ đạt chỉ tiêu ({Math.max(0, Number((dealRateNum - stdRateNum).toFixed(1)))}%)</span>
                    <span className="font-medium text-[#B88E4F]">{formatMoney(diffPerOrder)}</span>
                  </div>
                  {ordersGoal > 0 && (
                    <div className="flex items-center justify-between gap-2 border-t border-[#EEDFC6] pt-1.5 font-semibold text-[#1A1612] tabular-nums">
                      <span>Tổng kỳ vọng nếu đạt {ordersGoal} đơn</span>
                      <span className="text-[#895514]">{formatMoney(totalPerOrder * ordersGoal)}</span>
                    </div>
                  )}
                  {avgFloor > 0 && (
                    <div className={`mt-1.5 rounded-lg border px-2.5 py-2 text-[11px] leading-snug ${belowFloor ? 'border-[#DC2626]/30 bg-[#FEF2F2] text-[#991B1B]' : 'border-[#EAE4D7] bg-white text-[#655A49]'}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums">
                        <span>Giá sàn{selectedProducts.length > 1 ? ' TB' : ''}: <strong>{formatMoney(avgFloor)}</strong></span>
                        {minSafePrice > 0 && <span>Giá an toàn: <strong>{formatMoney(minSafePrice)}</strong></span>}
                        <span>Thu ròng (trừ {dealRateNum}% + mã ≤{maxVoucherPct}%): <strong>{formatMoney(netAfterDealAndVoucher)}</strong></span>
                      </div>
                      {belowFloor && <p className="m-0 mt-1 font-semibold">Cảnh báo: Thấp hơn giá sàn {formatMoney(avgFloor - netAfterDealAndVoucher)}/đơn nếu khách áp mã tối đa.</p>}
                    </div>
                  )}
                </div>
              );
            })()}
            <div className="exclusive-deal-field"><label htmlFor="deal-plan">Kế hoạch nội dung *</label><textarea id="deal-plan" value={plan} onChange={e => setPlan(e.target.value)} placeholder="Nội dung đánh giá và kênh chia sẻ (tối thiểu 5 ký tự)…" rows={3} minLength={5} maxLength={1000} required /></div>
            {error && <p className="exclusive-deal-error" role="alert"><AlertCircle size={16} />{error}</p>}
          </section>
        </div>
        <footer className="exclusive-deal-footer"><span>{selectedProductIds.length} sản phẩm đã chọn</span><div><button type="button" disabled={busy} onClick={onClose}>Hủy</button><button type="submit" disabled={!policy || isRateInvalid || busy || loading || !selectedProductIds.length}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Handshake size={16} />}{busy ? 'Đang gửi…' : 'Gửi đề xuất'}</button></div></footer>
      </form>
    </div>
  </div>;

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
