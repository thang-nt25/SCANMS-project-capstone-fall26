import { DealDatePreview, useDealTerm, validDealDays } from './DealDatePreview';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  Handshake,
  X,
  Loader2,
  Check,
  AlertCircle,
  Search,
  Lock,
} from 'lucide-react';
import api from '../../services/api';
import { authService } from '../../services/auth.service';
import { referralLinksService } from '../../services/referral-links.service';
import { formatMoney, getSafeProductImageUrl, handleProductImageError } from '../../utils/marketplace.utils';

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
  storeId: string;
  storeName: string;
  baseRate: number;
  standardRate: number;
  tierName: string;
  tierMultiplier: number;
  activeDeal?: {
    id: string;
    status: string;
    proposedRate: number;
    approvedRate: number | null;
    effectiveRate: number;
    commitmentEndsAt: string | null;
    isLocked: boolean;
    remainingDays: number | null;
  } | null;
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
  const currentUser = authService.getCurrentUser();
  const collaboratorId =
    collaborator?.id || (currentUser?.role === 'COLLABORATOR' ? currentUser.id : '');

  const [products, setProducts] = useState<ProductItem[]>([]);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>(
    initialProductIds.length > 0 ? initialProductIds : productId ? [productId] : []
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [rate, setRate] = useState<number | ''>('');
  const [targetRevenue, setTargetRevenue] = useState<number | ''>('');
  const { term, setTerm, customEnd, setCustomEnd, days, minEnd, maxEnd } = useDealTerm();
  const [plan, setPlan] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dealPolicy, setDealPolicy] = useState<{ shopApprovalMaxRate: number; adminCeilingRate: number } | null>(null);

  const dialogRef = useRef<HTMLDivElement>(null);
  const lock = useRef(false);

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

  useEffect(() => {
    if (!targetStoreId) return;
    let active = true;
    setDealPolicy(null);
    void api.get(`/stores/commission-policy/${targetStoreId}`, { headers: { 'x-skip-cache': 'true' } })
      .then((res: any) => { if (active) {
        const policy = res.data ?? res;
        setDealPolicy(policy);
      } })
      .catch((e: any) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [targetStoreId]);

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
  const highestStandard = selectedProducts.length ? Math.max(...selectedProducts.map(p => p.standardRate)) : NaN;
  const validRate = dealPolicy != null && Number.isFinite(highestStandard) && Number.isFinite(Number(rate)) && Number(rate) > highestStandard && Number(rate) <= Number(dealPolicy.adminCeilingRate);
  const primaryProduct = selectedProducts[0] || filteredProducts[0] || products[0];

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
    if (!validDealDays(days) || lock.current || selectedProductIds.length === 0 || !primaryProduct) return;
    lock.current = true;
    setBusy(true);
    setError(null);

    const numRate = rate === '' ? NaN : Number(rate);
    const numTargetRevenue = Number(targetRevenue);

    const numDays = Number(days);

    try {
      if (!Number.isFinite(numTargetRevenue) || numTargetRevenue < 1 || numTargetRevenue > 1e12) throw new Error('Vui lòng nhập doanh số cam kết hợp lệ bằng VNĐ.');
      if (!validRate)
        throw new Error(`Deal phải cao hơn mức tiêu chuẩn ${highestStandard}% và không vượt trần cửa hàng ${dealPolicy?.adminCeilingRate ?? 'đang tải'}%.`);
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

      const terms = {
        productId: finalProductIds[0],
        proposedCommissionRate: numRate,
        targetRevenue: numTargetRevenue,
        commitmentDays: numDays,
        salesCommitment: plan.trim(),
      };
      const response: any = mode === 'offer'
        ? await referralLinksService.createShopDealOffer({
            ...terms, collaboratorId, productIds: finalProductIds,
          })
        : await api.post('/affiliate-deals/proposals', {
            ...terms, scopeType, videoReviewCommitment: true,
            ...(isMulti ? { productIds: finalProductIds } : {}),
          }, { timeout: 95000 });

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


  const modalContent = <div className="exclusive-deal-overlay" onClick={e => { if (e.target === e.currentTarget && !busy) onClose(); }}>
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="koc-deal-title" className="exclusive-deal-dialog">
      <header className="exclusive-deal-header"><div><h2 id="koc-deal-title">{mode === 'proposal' ? 'Đề xuất Deal' : 'Đề nghị Deal'}</h2><p>{mode === 'offer' ? collaborator?.fullName : primaryProduct?.storeName}</p></div><button type="button" disabled={busy} onClick={onClose} aria-label="Đóng đề xuất Deal"><X size={20} /></button></header>
      <form onSubmit={submit} className="exclusive-deal-form">
        <div className="exclusive-deal-columns">
          <section className="exclusive-deal-catalog" aria-label="Sản phẩm áp dụng">
            <div className="exclusive-deal-section-heading"><h3>Chọn sản phẩm</h3><span>Đã chọn {selectedProductIds.length}</span></div>
            <div className="exclusive-deal-search"><Search size={17} /><input aria-label="Tìm sản phẩm trong cửa hàng" placeholder="Tìm sản phẩm…" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} /></div>
            <div className="exclusive-deal-products">
              {loading ? <p className="exclusive-deal-empty" role="status"><Loader2 size={20} className="animate-spin" />Đang tải sản phẩm…</p> : !filteredProducts.length ? <p className="exclusive-deal-empty">Không có sản phẩm phù hợp.</p> : filteredProducts.map(p => {
                const selected = selectedProductIds.includes(p.id);
                const locked = Boolean(p.activeDeal?.isLocked);
                return <button key={p.id} type="button" disabled={locked || busy} aria-pressed={selected} className="exclusive-deal-product" onClick={() => toggleProduct(p)}>
                  <img src={getSafeProductImageUrl(p.imageUrl)} onError={handleProductImageError} alt={p.title} />
                  <span className="exclusive-deal-product-info"><strong>{p.title}</strong><span>{formatMoney(p.price)}<span className="exclusive-deal-base"> · Tiêu chuẩn {p.standardRate}% ({p.tierName}, {p.tierMultiplier}x)</span></span>{p.activeDeal && <small>Đang có Deal {p.activeDeal.effectiveRate}%{locked && p.activeDeal.remainingDays != null ? ` · Còn ${p.activeDeal.remainingDays} ngày` : ''}</small>}</span>
                  <span className="exclusive-deal-check" aria-hidden="true">{locked ? <Lock size={13} /> : selected ? <Check size={14} /> : null}</span>
                </button>;
              })}
            </div>
          </section>
          <section className="exclusive-deal-terms" aria-label="Điều kiện Deal">
            <h3>Điều kiện Deal</h3>
            <div className="exclusive-deal-field"><label htmlFor="deal-rate">Hoa hồng Deal đề xuất (%) *</label><div className="exclusive-deal-unit"><input id="deal-rate" type="number" min="0.01" max={dealPolicy?.adminCeilingRate} step="0.01" value={rate} disabled={!dealPolicy} onChange={e => handleRateChange(e.target.value)} required /><span>%</span></div>
              {dealPolicy && Number(rate) > Number(dealPolicy.shopApprovalMaxRate) && <p className="exclusive-deal-admin-note">Cần Admin phê duyệt (ngưỡng Shop {dealPolicy.shopApprovalMaxRate}%)</p>}
            </div>
            <div className="rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] p-3 text-xs leading-6" aria-live="polite">
              {selectedProducts.map(p => <p key={p.id}>{p.title}: tiêu chuẩn {p.standardRate}% · Chênh lệch Deal {rate === '' ? '—' : Math.max(0, Math.round((Number(rate) - p.standardRate) * 100) / 100)}%</p>)}
              <p>Deal phải cao hơn mức tiêu chuẩn; phần chênh lệch chờ đủ KPI và đối soát 14 ngày.</p>
            </div>
            <div className="exclusive-deal-targets">
              <div className="exclusive-deal-field"><label htmlFor="deal-orders">Doanh số cam kết (VNĐ) *</label><div className="exclusive-deal-unit"><input id="deal-orders" type="number" min="1" max="1000000000000" step="1" value={targetRevenue} onChange={e => setTargetRevenue(e.target.value === '' ? '' : Number(e.target.value))}  required /><span>₫</span></div></div>
              <div className="exclusive-deal-field">
                <label htmlFor="deal-term">Thời hạn hợp tác *</label>
                <select id="deal-term" required value={term} onChange={e => setTerm(e.target.value)}
                  className="w-full rounded-[10px] border border-[#EAE4D7] bg-white px-3 text-sm focus:border-[#C59B58]">
                  <option value="" disabled>Chọn thời hạn</option>
                  {[1, 3, 6, 12].map(months => <option key={months} value={months}>{months} tháng</option>)}
                  <option value="custom">Tùy chỉnh</option>
                </select>
              </div>
            </div>
            {term === 'custom' && (
              <div className="exclusive-deal-field">
                <label htmlFor="deal-end">Ngày kết thúc dự kiến *</label>
                <div className="exclusive-deal-unit">
                  <input id="deal-end" type="date" required min={minEnd} max={maxEnd}
                    value={customEnd} onChange={e => setCustomEnd(e.target.value)} />
                </div>
                {customEnd && !validDealDays(days) && <p role="alert" className="exclusive-deal-error">Ngày kết thúc nằm ngoài thời hạn cho phép.</p>}
              </div>
            )}
            <DealDatePreview days={days} />
            <div className="exclusive-deal-field"><label htmlFor="deal-plan">Kế hoạch nội dung *</label><textarea id="deal-plan" value={plan} onChange={e => setPlan(e.target.value)} placeholder="Nội dung review và kênh chia sẻ (tối thiểu 5 ký tự)…" rows={3} minLength={5} maxLength={1000} required /></div>
            {error && <p className="exclusive-deal-error" role="alert"><AlertCircle size={16} />{error}</p>}
          </section>
        </div>
        <footer className="exclusive-deal-footer"><span>{selectedProductIds.length} sản phẩm đã chọn</span><div><button type="button" disabled={busy} onClick={onClose}>Hủy</button><button type="submit" disabled={busy || loading || !targetRevenue || plan.trim().length < 5 || !selectedProductIds.length || !validRate || !validDealDays(days)}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Handshake size={16} />}{busy ? 'Đang gửi…' : 'Gửi đề xuất'}</button></div></footer>
      </form>
    </div>
  </div>;

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
