import '../affiliate/deal-dialogs.css';
import { useDealRate } from './useDealRate';
import { DealProductRate, DealApprovalInfo } from './DealRateInfo';
import { DealDatePreview, DealTermField, useDealTerm, validDealDays } from './DealDatePreview';
import { useCommissionPolicy } from '../../services/commission-policy.service';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  Handshake, Send,
  X,
  Loader2,
  Check, Store,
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
  onChangeStore?: () => void;
  sourceProduct?: {title:string;imageUrl?:string|null;store:{name:string}};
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
  tierName?: string | null; standardRate?: number; maxRate?: number; approvalThreshold?: number; maxVoucherRate?: number; policyVersion?: string;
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

// Reuse only the most recently targeted store, including its in-flight request.
let preview: { user: string; store: string; until: number; request: Promise<ProductItem[]> } | undefined;

export function preloadDealStore(store: string) {
  const user = authService.getCurrentUser()?.id;
  if (!user || !store) return;
  if (preview?.user === user && preview.store === store && preview.until > Date.now()) return;
  const request = referralLinksService.getCollaboratorDealProducts(user, store);
  preview = { user, store, until: Date.now() + 10000, request };
  const clear = () => { if (preview?.request === request) preview = undefined; };
  request.catch(clear);
  window.setTimeout(clear, 10000);
}

export function ExclusiveOfferModal({
  collaborator, sourceProduct, onChangeStore,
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
    'Thực hiện video review chuyên sâu giới thiệu sản phẩm và hướng dẫn khách mua qua link tiếp thị độc quyền.'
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

  const [retry, setRetry] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);
  const targetCollabId = collaboratorId || currentUser?.id || '';
  const initialKey = JSON.stringify(initialProductIds);
  // Load products with lock status (khóa chặt theo cửa hàng được chọn)
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadFailed(false);
    setProducts([]);
    setSelectedProductIds([]);
    const requested: string[] = JSON.parse(initialKey);
    if (!requested.length && productId) requested.push(productId);
    setError(null);


    const ready = sourceProduct && !retry && preview && preview.user === targetCollabId &&
      preview.store === storeId && preview.until > Date.now() ? preview.request : undefined;
    if (ready) preview = undefined;
    (ready ?? referralLinksService.getCollaboratorDealProducts(targetCollabId, storeId))
      .then((items: ProductItem[]) => {
        if (!active) return;

        const target = storeId || items.find(p => requested.includes(p.id))?.storeId;
        const catalog = items.filter(p => !target || p.storeId === target);
        const availableIds = new Set(catalog.filter(p => !p.activeDeal?.isLocked).map(p => p.id));
        const selected = requested.filter(id => availableIds.has(id));
        if (!requested.length && availableIds.size) selected.push([...availableIds][0]);
        const requestedIds = new Set(requested);
        setProducts([...catalog.filter(p => requestedIds.has(p.id)), ...catalog.filter(p => !requestedIds.has(p.id))]);
        setSelectedProductIds(selected);
      })
      .catch(() => {
        if (active) setLoadFailed(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [targetCollabId, storeId, productId, initialKey, retry, sourceProduct]);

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
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="koc-deal-title" className={sourceProduct ? 'exclusive-deal-dialog sc-deal sc-offer' : 'exclusive-deal-dialog'}>
      <header className="exclusive-deal-header"><div>{sourceProduct && <Handshake/>}<h2 id="koc-deal-title">{mode === 'proposal' ? 'Đề xuất Deal' : 'Đề nghị Deal'}</h2>{!sourceProduct && <p>{primaryProduct?.storeName}</p>}</div><button type="button" disabled={busy} onClick={onClose} aria-label="Đóng đề xuất Deal"><X size={20} /></button></header>
      <form onSubmit={submit} className="exclusive-deal-form">
        <div className="exclusive-deal-columns">
          <section className="exclusive-deal-catalog" aria-label="Sản phẩm áp dụng">
            <div className="exclusive-deal-section-heading"><h3>Chọn sản phẩm</h3><span>Đã chọn {selectedProducts.length}</span></div>
            <div className="exclusive-deal-search"><Search size={17} /><input aria-label="Tìm sản phẩm trong cửa hàng" placeholder="Tìm sản phẩm…" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} /></div>
            <div className="exclusive-deal-products">
              {sourceProduct && !loading && !loadFailed && !products.some(p=>p.id===productId) && <div className="exclusive-deal-product">
                <img src={getSafeProductImageUrl(sourceProduct.imageUrl)} onError={handleProductImageError} alt=""/>
                <span className="exclusive-deal-product-info"><strong>{sourceProduct.title}</strong><span>{sourceProduct.store.name}</span><small>Sản phẩm không còn đủ điều kiện đề xuất Deal.</small></span><Lock size={16}/>
              </div>}
              {loadFailed ? <p role="alert" className="exclusive-deal-empty">Không tải được sản phẩm. <button type="button" onClick={()=>setRetry(n=>n+1)}>Thử lại</button></p> : loading ? sourceProduct ? (
                <div className="exclusive-deal-product" role="status">
                  <img src={getSafeProductImageUrl(sourceProduct.imageUrl)} onError={handleProductImageError} alt=""/>
                  <span className="exclusive-deal-product-info"><strong>{sourceProduct.title}</strong><span>{sourceProduct.store.name}</span><small>Đang kiểm tra điều kiện Deal…</small></span>
                  <Loader2 size={16} className="animate-spin"/>
                </div>
              ) : <p className="exclusive-deal-empty" role="status"><Loader2 size={20} className="animate-spin" />Đang tải sản phẩm…</p> : !filteredProducts.length && !products.length && sourceProduct && onChangeStore ? (
                <button className="deal-change-store" type="button" disabled={busy} onClick={onChangeStore}><Store size={16}/>Đổi cửa hàng</button>
              ) : !filteredProducts.length ? <p className="exclusive-deal-empty">{products.length ? 'Không tìm thấy sản phẩm phù hợp.' : 'Cửa hàng chưa có sản phẩm đủ điều kiện đề xuất Deal.'}</p> : filteredProducts.map(p => {
                const selected = selectedProductIds.includes(p.id);
                const locked = Boolean(p.activeDeal?.isLocked);
                return <button key={p.id} type="button" disabled={locked || busy} aria-pressed={selected} className="exclusive-deal-product" onClick={() => toggleProduct(p)}>
                  <img src={getSafeProductImageUrl(p.imageUrl)} onError={handleProductImageError} alt={p.title} />
                  <span className="exclusive-deal-product-info"><strong>{p.title}</strong>{sourceProduct ? <span>{p.storeName}</span> : <><span>{formatMoney(p.price)}</span><DealProductRate product={p} offer={selected ? rate : undefined} /></>}{p.activeDeal && <small>Đang có Deal {p.activeDeal.effectiveRate}%{locked && p.activeDeal.remainingDays != null ? ` · Còn ${p.activeDeal.remainingDays} ngày` : ''}</small>}</span>
                  <span className="exclusive-deal-check" aria-hidden="true">{locked ? <Lock size={13} /> : selected ? <Check size={14} /> : null}</span>
                </button>;
              })}
            </div>
          </section>
          <fieldset disabled={!!sourceProduct && !selectedProducts.length} className="exclusive-deal-terms" aria-label="Điều kiện Deal">
            <h3>Điều kiện Deal</h3>
            <div className="exclusive-deal-field"><label htmlFor="deal-rate">Thù lao đề xuất *</label><div className="exclusive-deal-unit"><input id="deal-rate" type="number" readOnly={!available} min={minRate} max={maxRate} step="0.1" value={rate} onChange={e => handleRateChange(e.target.value)} onBlur={()=>{if(rate==='')setRate(null)}} required /><span>%</span></div>
              {!sourceProduct && <div className="exclusive-deal-presets" role="group" aria-label="Mức thù lao gợi ý">{presetPills.map(value => <button key={value} type="button" aria-pressed={rate === value} onClick={() => handleRatePreset(value)}>{value}%</button>)}</div>}
              {available && isRateInvalid && <p role="alert" className="mt-2 text-xs text-[#DC2626]">Nhập mức Deal từ {minRate}% đến {maxRate}%.</p>}
              {policyProduct && policy && !available && <p role="alert" className="mt-2 text-xs text-[#DC2626]">Không có mức Deal cao hơn thù lao tiêu chuẩn trong giới hạn hiện tại.</p>}
              {(!sourceProduct || Number(rate)>approvalThreshold) && <DealApprovalInfo offer={rate} threshold={approvalThreshold} ceiling={maxRate} />}
            </div>
            <div className="exclusive-deal-targets">
              <div className="exclusive-deal-field"><label htmlFor="deal-orders">KPI đơn hàng *</label><div className="exclusive-deal-unit"><input id="deal-orders" type="number" min="1" max="10000" step="1" value={targetOrders} onChange={e => setTargetOrders(e.target.value === '' ? '' : Math.max(1, Math.min(10000, Math.round(Number(e.target.value)))))} onBlur={() => setTargetOrders(prev => prev === '' ? 30 : Math.max(1, Math.min(10000, Math.round(Number(prev)))))} required /><span>đơn</span></div></div>
              <DealTermField id="deal-days" value={duration} disabled={busy}/>
            </div>
            <DealDatePreview days={duration.days} summary={!!sourceProduct}/>
            <div className="exclusive-deal-field"><label htmlFor="deal-plan">Kế hoạch nội dung *</label><textarea id="deal-plan" value={plan} onChange={e => setPlan(e.target.value)} placeholder="Nội dung review và kênh chia sẻ (tối thiểu 5 ký tự)…" rows={3} minLength={5} maxLength={1000} required /></div>
            {error && <p className="exclusive-deal-error" role="alert"><AlertCircle size={16} />{error}</p>}
          </fieldset>
        </div>
        <footer className="exclusive-deal-footer">{!sourceProduct && <span>{selectedProductIds.length} sản phẩm đã chọn</span>}<div><button type="button" disabled={busy} onClick={onClose}>Hủy</button><button type="submit" disabled={!policy || isRateInvalid || busy || loading || !selectedProducts.length}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}{busy ? 'Đang gửi…' : 'Gửi đề xuất'}</button></div></footer>
      </form>
    </div>
  </div>;

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
