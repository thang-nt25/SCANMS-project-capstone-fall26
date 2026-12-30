import {BatchFloor} from '../admin/BatchFloor';
import './proposal-review.css';
import { createPortal } from 'react-dom';
import { FilterMenu as QueueFilter } from '../../components/common/FilterMenu';
import { QueueMetrics } from '../../components/product/QueueMetrics';
import { ProductCell, ProductQueueTable, RowAction, StoreCell, SubmissionCell } from '../admin/ProductQueueTable';
import { handleProductImageError } from '@/utils/image-fallback.utils';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  pricingApi,
  requestError,
} from "../../services/enterprise-pricing.service";
import { CustomSelect } from "../../components/ui/CustomSelect";
import { Select } from "../../components/ui/Select";
import { Modal } from "../../components/ui/Modal";
import { getSafeProductImageUrl } from "@/utils/marketplace.utils";
import { authService } from "../../services/auth.service";
import {
  ShieldCheck,
  Tag,
  RefreshCw,
  Calendar,
  Coins,
  Store,
  Info,
  Search,
  Eye,
  XCircle,
} from "lucide-react";

const money = (value: unknown) =>
  value == null
    ? "Chưa cấu hình"
    : `${Number(value).toLocaleString("vi-VN")} ₫`;

const statusBadges: Record<
  string,
  { label: string; bg: string; text: string; border: string }
> = {
  PENDING: {
    label: "Chờ thẩm định",
    bg: "bg-[#FEF3C7]",
    text: "text-[#92400E]",
    border: "border-[#FDE68A]",
  },
  APPROVED: {
    label: "Đã duyệt · Chờ kích hoạt",
    bg: "bg-[#FBF5EB]",
    text: "text-[#805B27]",
    border: "border-[#EEDFC6]",
  },
  ACTIVE: {
    label: "Đang áp dụng",
    bg: "bg-[#FAF8F5]",
    text: "text-[#715126]",
    border: "border-[#EAE4D7]",
  },
  REJECTED: {
    label: "Bị từ chối",
    bg: "bg-[#FEF2F2]",
    text: "text-[#991B1B]",
    border: "border-[#FECACA]",
  },
  EXPIRED: {
    label: "Đã kết thúc",
    bg: "bg-[#F1F5F9]",
    text: "text-[#475569]",
    border: "border-[#E2E8F0]",
  },
  CANCELLED: {
    label: "Đã hủy",
    bg: "bg-[#F1F5F9]",
    text: "text-[#475569]",
    border: "border-[#E2E8F0]",
  },
};

const localDate = (date: Date) =>
  new Date(date.getTime() - date.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);

const floorInputClass = "h-[42px] w-full min-w-0 appearance-none rounded-lg border border-[#EAE4D7] bg-white pl-2 pr-6 text-right text-xs font-semibold tabular-nums text-[#1A1612] placeholder:text-[10px] placeholder:font-normal placeholder:text-[#7D715E] focus:border-[#C59B58] focus:outline-none aria-invalid:border-[#DC2626] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none sm:text-sm";

type CatalogRow = {
  id: string;
  categoryName?: string;
  store?: { name?: string; categoryName?: string };
  floorPrice?: number | string | null;
  variants?: { sku?: string; floorPrice?: number | string | null }[];
};
const industryOf = (item: CatalogRow) => item.store?.categoryName || item.categoryName || '';
const hasFloor = (item: CatalogRow) => item.variants?.length
  ? item.variants.every(v => Number(v.floorPrice ?? item.floorPrice) > 0)
  : Number(item.floorPrice) > 0;

function ProposalRows({ reviewer, children }: { reviewer: boolean; children: React.ReactNode }) {
  if (!reviewer) return <div className="admin-price-proposal-grid" role="list" aria-label="Danh sách đề xuất giảm giá">{children}</div>;
  return <div className="pq pq-panel pq-results">
    <ProductQueueTable kind="proposals" columns={['Giá đề xuất / Giá bán', 'Mức giảm', 'Ngày gửi']}>{children}</ProductQueueTable>
  </div>;
}

export default function ProductPricingPage({
  actions,range,reviewer = false,
  pricingSection = 'floor',
  onPendingCountChange,
  onQueueChange,
}: {
  actions?:HTMLDivElement|null;range?:{from?:string;to?:string};reviewer?: boolean;
  pricingSection?: 'floor' | 'promotions';
  onPendingCountChange?: (count: number) => void;
  onQueueChange?: () => void;
}) {
  const [catalog, setCatalog] = useState<any[]>([]);
  const [promotions, setPromotions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [modal, setModal] = useState<
    "floor" | "promotion" | "review" | "cancel" | null
  >(null);
  const [productId, setProductId] = useState("");
  const [variantId, setVariantId] = useState("");
  const [selected, setSelected] = useState<any>(null);
  const [price, setPrice] = useState("");
  const [floors, setFloors] = useState<Record<string, string>>({});
  const [budget, setBudget] = useState("5000000");
  const [startsAt, setStartsAt] = useState(
    localDate(new Date(Date.now() + 15 * 60 * 1000)),
  );
  const [endsAt, setEndsAt] = useState(
    localDate(new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)),
  );
  const [note, setNote] = useState("");
  const [approve, setApprove] = useState(true);
  const [promoFilter, setPromoFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'ACTIVE' | 'HISTORY'>('ALL');
  const [promoSearch, setPromoSearch] = useState('');
  const [viewingPromotionId, setViewingPromotionId] = useState<string | null>(null);
  const [storeFilter, setStoreFilter] = useState<string>('ALL');
  const [showMapInfoModal, setShowMapInfoModal] = useState<boolean>(false);

  const [catalogSearch, setCatalogSearch] = useState("");

  const product = catalog.find((item) => item.id === productId);
  const floorProduct = modal === "floor" ? product ?? selected : null;
  const floorImage = floorProduct ? getSafeProductImageUrl(floorProduct.imageUrl, floorProduct.title, "") : "";
  const floorNoteError = modal === "floor" && error.startsWith("Lý do điều chỉnh") ? error : "";
  const floorCommonError = modal === "floor" && /^(Giá niêm yết|Giá bán hiện tại|Sản phẩm):/.test(error) ? error : "";
  const floorVariantErrorId = floorProduct?.variants?.find((variant: { id: string; sku?: string }) =>
    variant.sku && [`SKU ${variant.sku}:`, `Giá bán SKU ${variant.sku}:`, `Khuyến mãi SKU ${variant.sku}:`].some(prefix => error.startsWith(prefix)),
  )?.id;

  const [promoIndustry, setPromoIndustry] = useState('');
  const [promoStore, setPromoStore] = useState('');
  const promoIndustries = useMemo(() => [...new Set([
    ...catalog.map(industryOf),
    ...promotions.map(p => p.store?.categoryName || p.product?.categoryName),
  ].filter(Boolean))].sort((a,b) => a.localeCompare(b, 'vi')), [catalog, promotions]);
  const promoStores = useMemo(() => {
    const stores = new Map<string, string>();
    for (const p of promotions) {
      if (promoIndustry && (p.store?.categoryName || p.product?.categoryName) !== promoIndustry) continue;
      if (p.store?.name) stores.set(p.store.id || p.store.name, p.store.name);
    }
    return [...stores].sort((a,b) => a[1].localeCompare(b[1], 'vi'));
  }, [promotions, promoIndustry]);

  const pendingCount = useMemo(() => promotions.filter(p => p.status === 'PENDING').length, [promotions]);
  useEffect(() => {
    onPendingCountChange?.(pendingCount);
  }, [onPendingCountChange, pendingCount]);

  const promoMatches = useMemo(() => {
    const query = promoSearch.trim().toLocaleLowerCase('vi-VN');
    return promotions.filter(p => {
      if(range?.from||range?.to){
        const ts=Date.parse(p.createdAt);
        if(!Number.isFinite(ts))return false;
        const day=new Date(ts+7*3600000).toISOString().slice(0,10);
        if((range.from&&day<range.from)||(range.to&&day>range.to))return false;
      }
      if (promoIndustry && (p.store?.categoryName || p.product?.categoryName) !== promoIndustry) return false;
      if (promoStore && (p.store?.id || p.store?.name) !== promoStore) return false;
      return !query || [p.product?.title, p.product?.sku, p.variant?.name, p.variant?.sku, p.store?.name, p.reason]
        .filter(Boolean).join(' ').toLocaleLowerCase('vi-VN').includes(query);
    });
  }, [promotions, promoIndustry, promoStore, promoSearch,range?.from,range?.to]);

  const statusOptions = [
    ['ALL', 'Tất cả trạng thái'], ['PENDING', 'Chờ duyệt'], ['APPROVED', 'Đã duyệt'],
    ['ACTIVE', 'Đang áp dụng'], ['HISTORY', 'Lịch sử'],
  ] as const;
  const byStatus = (status: typeof promoFilter) => (p: { status: string }) =>
    status === 'ALL' || (status === 'HISTORY' ? ['REJECTED','CANCELLED','EXPIRED'].includes(p.status) : p.status === status);
  const filteredPromotions = promoMatches.filter(byStatus(promoFilter));

  const [industry, setIndustry] = useState('');
  const [floorStatus, setFloorStatus] = useState('ALL');
  const industries = useMemo(() => [...new Set(catalog.map(industryOf).filter(Boolean))]
    .sort((a,b) => a.localeCompare(b, 'vi')), [catalog]);
  const availableStores = useMemo(() => {
    const stores = new Map<string, string>();
    catalog.forEach(item => {
      if (industry && industryOf(item) !== industry) return;
      if (item.store?.name) stores.set(item.store.id || item.store.name, item.store.name);
    });
    return Array.from(stores, ([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'vi'));
  }, [catalog, industry]);

  const matches = useMemo(() => {
    const query = catalogSearch.trim().toLocaleLowerCase('vi-VN');
    return catalog.filter(item => {
      if (industry && industryOf(item) !== industry) return false;
      if (storeFilter !== 'ALL' && (item.store?.id || item.store?.name) !== storeFilter) return false;
      if (!query) return true;
      const fields = reviewer
        ? [item.title, item.sku, item.store?.name, ...(item.variants || []).map((v: {sku?: string}) => v.sku)]
        : [item.title];
      return fields.some(field => field?.toLocaleLowerCase('vi-VN').includes(query));
    });
  }, [catalog, industry, storeFilter, catalogSearch, reviewer]);
  const configured = matches.filter(hasFloor).length;
  const belowFloor = (p:typeof catalog[number]) => Number(p.price)<Number(p.floorPrice) ||
    p.variants?.some((v:{price?:number;floorPrice?:number})=>Number(v.price??p.price)<Number(v.floorPrice??p.floorPrice));
  const lowCount=matches.filter(belowFloor).length;
  const filteredCatalog = floorStatus==='LOW'?matches.filter(belowFloor):floorStatus === 'ALL' ? matches
    : matches.filter(item => hasFloor(item) === (floorStatus === 'SET'));


  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [items, requests] = await Promise.all([
        pricingApi.catalog(),
        pricingApi.promotions(),
      ]);
      setCatalog(items);
      // Older promotion responses omit the category. Match by ID, never by shop name.
      const productsById = new Map<string, CatalogRow>(items.map((item: CatalogRow) => [item.id, item]));
      setPromotions(requests.map((request: typeof requests[number]) => {
        const product = productsById.get(request.productId || request.product?.id);
        if (!product) return request;
        return {
          ...request,
          store: {
            ...request.store,
            categoryName: request.store?.categoryName || product.store?.categoryName,
          },
          product: {
            ...request.product,
            categoryName: request.product?.categoryName || product.categoryName,
          },
        };
      }));
    } catch (caught) {
      setError(requestError(caught));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function open(kind: typeof modal, item?: any, decision = true) {
    setSelected(item || null);
    setProductId(item?.id || catalog[0]?.id || "");
    setVariantId("");
    setPrice(kind === "floor" ? String(item?.floorPrice ?? "") : "");
    setFloors(
      Object.fromEntries(
        (item?.variants || []).map((variant: any) => [
          variant.id,
          String(variant.floorPrice ?? ""),
        ]),
      ),
    );
    setNote("");
    setError("");
    setApprove(decision);
    setModal(kind);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (modal === "floor" && note.trim().length < 10) {
      setError("Lý do điều chỉnh cần ít nhất 10 ký tự.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      if (modal === "floor") {
        await pricingApi.floor(productId, {
          floorPrice: Number(price),
          variants: Object.entries(floors)
            .filter(([, value]) => value !== "")
            .map(([varId, value]) => ({
              variantId: varId,
              floorPrice: Number(value),
            })),
          reason: note.trim(),
        });
      }
      if (modal === "promotion") {
        await pricingApi.create({
          productId,
          ...(variantId ? { variantId } : {}),
          proposedPrice: Number(price),
          budgetTotal: Number(budget),
          startsAt: new Date(startsAt).toISOString(),
          endsAt: new Date(endsAt).toISOString(),
          reason: note.trim(),
        });
      }
      if (modal === "review") {
        await pricingApi.review(selected.id, { approve, note: note.trim() });
      }
      if (modal === "cancel") {
        await pricingApi.cancel(selected.id);
      }
      setModal(null);
      onQueueChange?.();
      await load();
    } catch (caught) {
      setError(requestError(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={reviewer ? "product-pricing-review flex flex-col gap-3 text-[#1A1612] pb-6" : "space-y-6 bg-[#FAF8F5] p-4 text-[#1A1612] sm:p-6 min-h-screen"}>
      {/* Header section */}
      {!reviewer && (
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-2 border-b border-[#EAE4D7]">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#1A1612]">
                Quản lý giá bán & Khuyến mại sản phẩm
              </h1>
              <button
                type="button"
                onClick={() => setShowMapInfoModal(true)}
                title="Xem quy chuẩn kiểm soát giá sàn"
                className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#F3EFE6] hover:bg-[#EEDFC6] text-[#8C6226] border border-[#EAE4D7] transition ml-0.5"
              >
                <Info className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#EAE4D7] bg-white text-xs font-semibold text-[#1A1612] hover:bg-[#FBF5EB] transition cursor-pointer disabled:opacity-50"
              disabled={loading || busy}
              onClick={() => void load()}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[#7D715E] ${loading ? "animate-spin" : ""}`}
              />
              <span>Làm mới</span>
            </button>
            <button
              type="button"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C59B58] hover:bg-[#B88E4F] text-[#1A1612] text-xs font-bold shadow-2xs transition cursor-pointer disabled:opacity-50"
              disabled={loading || !catalog.length}
              onClick={() => open("promotion")}
            >
              <Tag className="w-3.5 h-3.5" />
              <span>Đề xuất khuyến mãi</span>
            </button>
          </div>
        </header>
      )}

      {actions&&reviewer&&createPortal(<BatchFloor items={catalog} loading={loading} refresh={()=>{void load();onQueueChange?.()}}/>,actions)}
      {error && !modal && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] font-medium"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-[#EAE4D7] text-xs text-[#7D715E] shadow-2xs">
            <RefreshCw className="w-4 h-4 text-[#B88E4F] animate-spin" />
            <span>Đang tải danh mục giá và yêu cầu thẩm định…</span>
          </div>
        </div>
      ) : (
        <>
          {/* Section 1: Promotion requests */}
          <section id={reviewer ? 'pricing-promotions-panel' : undefined} role={reviewer ? 'tabpanel' : undefined} aria-labelledby={reviewer ? 'hub-tab-promotions' : undefined} hidden={reviewer && pricingSection !== 'promotions'} className={reviewer ? 'pricing-promotions-panel space-y-3' : 'pricing-promotions-panel space-y-3.5'}>
            {reviewer ? (
              <div className="pm-board">
 <QueueMetrics value={promoFilter} choose={key=>setPromoFilter(key as typeof promoFilter)} items={[
 ['PENDING','Chờ duyệt',promoMatches.filter(byStatus('PENDING')).length,'Đề xuất cần xem xét'],
 ['APPROVED','Đã duyệt',promoMatches.filter(byStatus('APPROVED')).length,'Đề xuất đã phê duyệt'],
 ['ACTIVE','Đang áp dụng',promoMatches.filter(byStatus('ACTIVE')).length,'Giảm giá có hiệu lực'],
 ['HISTORY','Lịch sử',promoMatches.filter(byStatus('HISTORY')).length,'Đã từ chối, hủy hoặc hết hạn']
 ]}/>
 <div className="pm-tools pm-list"><h2>Danh sách đề xuất</h2>
                  <label>
                    <Search size={17} aria-hidden="true"/>
                    <input type="search" aria-label="Tìm đề xuất giảm giá" placeholder="Tìm sản phẩm, mã hàng, cửa hàng…"
                      value={promoSearch} onChange={e => setPromoSearch(e.target.value)}/>
                  </label>
                  <QueueFilter searchable label="Ngành hàng" value={promoIndustry}
                    options={[['','Ngành hàng'], ...promoIndustries.map((name): [string,string] => [name,name])]}
                    onChange={value => { setPromoIndustry(value); setPromoStore(''); }}/>
                  <QueueFilter searchable label="Cửa hàng" value={promoStore}
                    options={[['','Cửa hàng'], ...promoStores]} onChange={setPromoStore}/>
                  <QueueFilter label="Lọc trạng thái đề xuất" value={promoFilter}
                    options={statusOptions.map(([key,label]) => [key, label + ' (' + promoMatches.filter(byStatus(key)).length + ')'])}
                    onChange={value => setPromoFilter(value as typeof promoFilter)}/>
                </div>
              </div>
            ) : (
              <div className="admin-price-promotion-toolbar">
                <label className="admin-price-promotion-search"><Search size={17} aria-hidden="true"/><input aria-label="Tìm đề xuất giảm giá" placeholder="Tìm sản phẩm, mã hàng, cửa hàng…" value={promoSearch} onChange={event => setPromoSearch(event.target.value)}/></label>
                <Select aria-label="Lọc trạng thái đề xuất" value={promoFilter} onChange={event => setPromoFilter(event.target.value as typeof promoFilter)} searchable={false} portal
                  options={statusOptions.map(([value,label]) => ({value, label: label + ' (' + promotions.filter(byStatus(value)).length + ')'}))}/>
              </div>
            )}

            {!filteredPromotions.length ? (
              <div className="rounded-2xl border border-[#EAE4D7] bg-white p-8 text-center">
                <Tag className="w-8 h-8 text-[#A79B89] mx-auto mb-2 opacity-40" />
                <p className="text-xs font-semibold text-[#1A1612]">
                  {promoFilter === "PENDING"
                    ? "Không có yêu cầu chờ thẩm định"
                    : promoFilter === "APPROVED"
                      ? "Chưa có đề xuất đã duyệt chờ áp dụng"
                    : promoFilter === "ACTIVE"
                      ? "Chưa có đề xuất giảm giá bán đang áp dụng"
                      : promoFilter === "HISTORY"
                        ? "Chưa có chiến dịch trong lịch sử"
                        : "Chưa có đề xuất giảm giá bán"}
                </p>
              </div>
            ) : (
              <ProposalRows reviewer={reviewer}>
                {filteredPromotions.map((item) => {
                  const badge =
                    statusBadges[item.status] || statusBadges.PENDING;
                  const prodImg = getSafeProductImageUrl(
                    item.variant?.imageUrl || item.product?.imageUrl,
                    item.product?.title,
                    "",
                  );
                  const listPrice = Number(
                    item.product?.listPrice ?? item.product?.price ?? 0,
                  );
                  const proposedPrice = Number(item.proposedPrice ?? 0);
                  const sellingPrice = item.variant?.price ?? item.product?.price;
                  const discountPercent =
                    listPrice > proposedPrice
                      ? Math.round(
                          ((listPrice - proposedPrice) / listPrice) * 100,
                        )
                      : 0;

                  const safePrice = Number(item.minSafePrice);
                  const isClearance = item.isClearanceBelowSafeFloor ?? (safePrice > 0 && proposedPrice < safePrice);
                  const isAdmin = authService.getCurrentUser()?.role === "SYSTEM_ADMIN";
                  const details = (
                  <Modal
                    isOpen={viewingPromotionId === item.id}
                    onClose={() => setViewingPromotionId(null)}
                    title="Hồ sơ đề xuất giảm giá"
                    icon={<Tag size={18}/>}
                    maxWidth="3xl"
                    className="price-details-dialog proposal-review product-review-frame"
                    bodyClassName="price-details-body"
                    stickyHeader
                    footer={<div className="price-details-footer">
                      <span>Giờ Việt Nam · GMT+7</span>
                      <div>
                        {!(reviewer && item.status === 'PENDING') && <button type="button" className="price-details-close" onClick={() => setViewingPromotionId(null)}>Đóng</button>}
                        {((!reviewer && item.status === 'PENDING') || ['APPROVED','ACTIVE'].includes(item.status)) &&
                          <button type="button" className="price-details-cancel" onClick={() => {setViewingPromotionId(null); open('cancel',item);}}>Hủy đề xuất</button>}
                        {reviewer && item.status === 'PENDING' && <>
                          <button type="button" className="proposal-reject" onClick={() => {setViewingPromotionId(null); open('review',item,false);}}>
                            <XCircle size={16}/>Từ chối
                          </button>
                          {isClearance && !isAdmin
                            ? <span className="proposal-waiting">Chờ Quản trị duyệt</span>
                            : <button type="button" className="proposal-approve" onClick={() => {setViewingPromotionId(null); open('review',item,true);}}>
                                <ShieldCheck size={16}/>Phê duyệt
                              </button>}
                        </>}
                      </div>
                    </div>}>
                  <div className="price-details-product"><img src={prodImg} onError={handleProductImageError} alt={item.product?.title}/><div><h4>{item.product?.title}</h4><p><Store size={14}/>{item.store?.name}</p><span>{item.variant?.name ? `${item.variant.name} · ` : ''}Mã hàng: {item.variant?.sku || item.product?.sku || 'Chưa ghi nhận'}</span></div><span className={`price-details-status ${badge.bg} ${badge.text} ${badge.border}`}>{badge.label}</span></div>
                  <div className="price-details-grid">
                  <section className="price-details-price"><h4><Tag size={16}/>Giá đề xuất</h4><div className="price-details-offer"><strong>{money(proposedPrice)}</strong><span>−{discountPercent}%</span></div><dl><div><dt>Giá niêm yết</dt><dd>{money(listPrice)}</dd></div><div><dt>Giá sàn</dt><dd>{money(item.variant?.floorPrice ?? item.product?.floorPrice)}</dd></div><div><dt>Khách tiết kiệm</dt><dd>{money(Math.max(0,listPrice-proposedPrice))}/sản phẩm</dd></div></dl></section>
                  {/* Budget & Timeline */}
                  <section className="admin-price-proposal-details price-details-period"><h4><Calendar size={16}/>Thời gian áp dụng</h4>
                    <dl className="price-details-dates"><div><dt>Bắt đầu</dt><dd>{new Date(item.startsAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'numeric'})}</dd></div><div><dt>Kết thúc</dt><dd>{new Date(item.endsAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'numeric'})}</dd></div></dl>
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1">
                        <Coins className="w-3.5 h-3.5 text-[#B88E4F]" />
                        Chi phí giảm giá
                      </span>
                      <span className="font-semibold text-[#1A1612] tabular-nums">
                        {money(item.budgetUsed)}
                        {Number(item.budgetTotal) > 0 && Number(item.budgetTotal) < 1_000_000_000_000 && <span className="font-normal text-[#7D715E]"> / {money(item.budgetTotal)}</span>}
                      </span>
                    </div>

                  </section>
                  </div>

                  {/* Reason / Review notes */}
                    <div className="admin-price-proposal-reason price-details-reason">
                      <span className="text-[10px] text-[#7D715E] font-medium block">
                        Lý do đề xuất
                      </span>
                      <p className="text-[#1A1612] mt-0.5 whitespace-pre-wrap break-words">
                        {item.reason || 'Chưa có lý do đề xuất.'}
                      </p>
                    </div>

                  {item.reviewNote && (
                    <div className="admin-price-proposal-reason price-details-reason">
                      <span className="text-[10px] text-[#8C6226] font-semibold block">
                        Ý kiến thẩm định
                      </span>
                      <p className="text-[#1A1612] mt-0.5">
                        {item.reviewNote}
                      </p>
                    </div>
                  )}
                  {Number(item.proposedPrice) < Number(item.minSafePrice) && <div className="admin-price-proposal-warning"><span><ShieldCheck size={15}/>Cần Quản trị hệ thống duyệt ngoại lệ</span><span>Giá đề xuất thấp hơn ngưỡng dự phòng ngành. Dự kiến thiếu {money(item.maxLossPerUnit)}/sản phẩm.</span></div>}
                  </Modal>
                  );
                  if (reviewer) return (
                    <tr key={item.id}>
                      <ProductCell product={item.product} image={prodImg} variant={item.variant} status={badge.label}/>
                      <StoreCell store={item.store} category={item.product.categoryName}/>
                      <td>
                        <strong>{money(proposedPrice)}</strong>
                        <small>Giá bán: {sellingPrice == null ? '—' : money(sellingPrice)}</small>
                      </td>
                      <td title="Mức giảm so với giá niêm yết"><span className="pq-mobile">Mức giảm </span>{discountPercent}%</td>
                      <SubmissionCell value={item.createdAt}/>
                      <RowAction onClick={() => setViewingPromotionId(item.id)}>Xem hồ sơ</RowAction>
                      {viewingPromotionId === item.id && createPortal(details, document.body)}
                    </tr>
                  );
                  return (
                    <article
                      key={item.id}
                      role="listitem" className="admin-price-proposal-card admin-price-proposal-compact"
                    >
                      <div>
                        {/* Header card */}
                        <div className="admin-price-proposal-header">
                          <div className="flex items-start gap-3 min-w-0">
                            {prodImg ? (
                              <img
                                src={prodImg} onError={handleProductImageError}
                                alt={item.product?.title}
                                className="w-11 h-11 rounded-xl object-cover border border-[#EAE4D7] bg-[#FAF8F5] shrink-0"
                              />
                            ) : (
                              <div className="w-11 h-11 rounded-xl border border-[#EAE4D7] bg-[#FBF5EB] text-[#B88E4F] flex items-center justify-center shrink-0">
                                <Tag className="w-5 h-5" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <h3
                                className="text-sm font-bold text-[#1A1612] break-words"
                                title={item.product?.title}
                              >
                                {item.product?.title}
                              </h3>
                              {(item.variant?.sku || item.product?.sku) && <p className="admin-price-proposal-sku">Mã hàng: {item.variant?.sku || item.product?.sku}</p>}
                              <div className="flex items-center gap-1.5 text-xs text-[#7D715E] mt-0.5">
                                <Store className="w-3.5 h-3.5 text-[#B88E4F] shrink-0" />
                                <span className="truncate">
                                  {item.store?.name}
                                </span>
                                {item.variant && (
                                  <>
                                    <span>·</span>
                                    <span className="font-medium text-[#1A1612]">
                                      {item.variant.name}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <span
                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border shrink-0 ${badge.bg} ${badge.text} ${badge.border}`}
                          >
                            {badge.label}
                          </span>
                        </div>

                        {/* Price breakdown */}
                        <div className="admin-price-proposal-prices">
                          <div>
                            <span className="text-[11px] text-[#7D715E] block">
                              Giá niêm yết:
                            </span>
                            <span className="font-semibold text-[#7D715E] line-through tabular-nums">
                              {money(listPrice)}
                            </span>
                          </div>
                          <div>
                            <span className="text-[11px] text-[#8C6226] font-semibold block">
                              Giá đề xuất:
                            </span>
                            <span className="font-extrabold text-[#1A1612] tabular-nums text-sm">
                              {money(proposedPrice)}
                            </span>
                          </div>
                          <div>
                            <span className="text-[11px] text-[#7D715E] block">
                              Mức giảm:
                            </span>
                            <span className="font-bold text-[#93672D] tabular-nums">
                              -{discountPercent}%
                            </span>
                          </div>
                        </div>

                        {details}
                      </div>
                          <div className="admin-price-proposal-footer">
                            {isClearance ? (
                              <span
                                title={`Giá đề xuất thấp hơn ngưỡng an toàn (${money(safePrice)}). Lỗ tối đa ước tính ${money(item.maxLossPerUnit)}/sp.`}
                                className="admin-price-proposal-warning"
                              >
                                <span><ShieldCheck size={14}/>Cần duyệt ngoại lệ · Xem căn cứ trong hồ sơ</span>
                              </span>
                            ) : (
                              <span />
                            )}
                            <div className="admin-price-proposal-actions">
                              <button type="button" className="admin-price-proposal-view" onClick={() => setViewingPromotionId(item.id)}><Eye size={16}/>Xem hồ sơ</button>
                            </div>
                          </div>
                    </article>
                  );
                })}
              </ProposalRows>
            )}
          </section>

          {/* Section 2: Catalog and MAP configuration */}
          <section id={reviewer ? 'pricing-floor-panel' : undefined} role={reviewer ? 'tabpanel' : undefined} aria-labelledby={reviewer ? 'hub-tab-pricing' : undefined} hidden={reviewer && pricingSection !== 'floor'} className={reviewer ? "space-y-3" : "space-y-3.5 pt-4"}>
            {reviewer ? (
              <div className="pm-board">
 <QueueMetrics value={floorStatus} choose={setFloorStatus} items={[
 ['ALL','Tổng sản phẩm',matches.length,'Trong danh mục giá'],
 ['SET','Đã cấu hình',configured,'Đủ giá sàn'],
 ['MISSING','Chưa cấu hình',matches.length-configured,'Cần bổ sung giá sàn'],
 ['LOW','Dưới giá sàn',lowCount,'Cần kiểm tra giá bán']
 ]}/>
 <div className="pm-tools pm-list"><h2>Danh mục giá sàn</h2>
                  <label>
                    <Search size={17} aria-hidden="true"/>
                    <input type="search" aria-label="Tìm sản phẩm, mã hàng hoặc cửa hàng"
                      placeholder="Tìm sản phẩm, mã hàng, cửa hàng…" value={catalogSearch}
                      onChange={e => setCatalogSearch(e.target.value)}/>
                  </label>
                  <QueueFilter searchable label="Ngành hàng" value={industry}
                    options={[['', 'Ngành hàng'], ...industries.map((name): [string,string] => [name,name])]}
                    onChange={value => { setIndustry(value); setStoreFilter('ALL'); }}/>
                  <QueueFilter searchable label="Cửa hàng" value={storeFilter}
                    options={[['ALL','Cửa hàng'], ...availableStores.map(({value,label}): [string,string] => [value,label])]}
                    onChange={setStoreFilter}/>
                  <QueueFilter label="Trạng thái giá sàn" value={floorStatus}
                    options={[
                      ['ALL', 'Tất cả (' + matches.length + ')'],
                      ['LOW','Dưới giá sàn (' + lowCount + ')'],
                      ['SET', 'Đã cấu hình (' + configured + ')'],
                      ['MISSING', 'Chưa cấu hình (' + (matches.length - configured) + ')'],
                    ]}
                    onChange={setFloorStatus}/>
                </div>
              </div>
            ) : (
            <div className="admin-map-filter-bar rounded-2xl border border-[#EAE4D7] bg-white p-3 sm:p-3.5">
              {/* Filter by In-house Store and Search */}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative min-w-0 flex-1 admin-map-search">
                  <Search size={17} aria-hidden="true"/>
                  <input
                    type="text"
                    placeholder="Tìm tên sản phẩm…"
                    aria-label="Tìm tên sản phẩm"
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                    className="h-11 w-full px-3 rounded-xl border border-[#EAE4D7] bg-white text-xs text-[#1A1612] placeholder-[#A79B89] focus:border-[#C59B58] focus:outline-none"
                  />
                </div>
                {availableStores.length > 1 && (
                  <div className="pricing-store-filter w-full sm:w-[220px] sm:shrink-0">
                    <label htmlFor="pricing-store-filter" className="sr-only">Lọc nhãn hàng</label>
                    <CustomSelect id="pricing-store-filter" compact searchable placement="bottom"
                      value={storeFilter === 'ALL' ? '' : storeFilter}
                      onChange={value => setStoreFilter(value || 'ALL')}
                      placeholder={`Tất cả nhãn hàng (${availableStores.length})`}
                      options={availableStores} />
                  </div>
                )}
              </div>
            </div>
            )}

            {reviewer ? <div className="pq pq-panel pq-results pricing-map-queue">
              <ProductQueueTable kind="map" columns={['Giá bán / Giá sàn','Tồn kho','Giá niêm yết']}>
                {filteredCatalog.map(item => {
                  const hasMap = hasFloor(item);
                  return <tr key={item.id}>
                    <ProductCell product={item} status={hasMap ? 'Đã đặt giá sàn' : 'Chưa đặt giá sàn'}/>
                    <StoreCell store={item.store} category={item.categoryName}/>
                    <td><strong>{money(item.price)}</strong><small>Giá sàn: {Number(item.floorPrice) > 0 ? money(item.floorPrice) : hasMap ? 'Theo phân loại' : 'Chưa thiết lập'}</small></td>
                    <td><span className="pq-mobile">Tồn kho </span>{item.stockQuantity?.toLocaleString('vi-VN') ?? '—'}</td>
                    <td><span className="pq-mobile">Niêm yết </span>{money(item.listPrice ?? item.price)}</td>
                    <RowAction onClick={() => open('floor', item)}>Đặt giá sàn</RowAction>
                  </tr>;
                })}
              </ProductQueueTable>
              {!filteredCatalog.length && <p className="pq-empty">Không có sản phẩm phù hợp.</p>}
            </div> : (
            <div className="admin-map-table overflow-x-auto rounded-2xl border border-[#EAE4D7] bg-white shadow-2xs">
              <table className="w-full min-w-[700px] text-left text-xs">
                <thead className="border-b border-[#EAE4D7] bg-white text-[#1A1612] font-semibold">
                  <tr>
                    <th className="p-3.5">Sản phẩm / Nhãn hàng</th>
                    <th className="p-3.5 whitespace-nowrap">Giá niêm yết</th>
                    <th className="p-3.5 whitespace-nowrap">Giá hiện tại</th>
                    <th className="p-3.5 whitespace-nowrap">Giá sàn tối thiểu</th>
                    <th className="p-3.5 whitespace-nowrap text-right">
                      Thao tác
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAE4D7]">
                  {filteredCatalog.map((item) => {
                    const img = getSafeProductImageUrl(
                      item.imageUrl,
                      item.title,
                      "",
                    );
                    const hasMap =
                      item.floorPrice != null && Number(item.floorPrice) > 0;

                    return (
                      <tr
                        key={item.id}
                        className="hover:bg-[#FAF8F5] transition"
                      >
                        <td className="p-3.5">
                          <div className="flex items-center gap-3">
                            {img ? (
                              <img
                                src={img}
                                alt={item.title}
                                className="w-10 h-10 rounded-xl object-cover border border-[#EAE4D7] bg-[#FAF8F5] shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-xl border border-[#EAE4D7] bg-[#FAF8F5] text-[#A79B89] flex items-center justify-center shrink-0">
                                <Tag className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <span
                                className="font-bold text-[#1A1612] block truncate"
                                title={item.title}
                              >
                                {item.title}
                              </span>
                              <span className="text-[11px] text-[#7D715E] block mt-0.5">
                                {item.store?.name} · {item.variants?.length || 0}{" "}
                                phân loại
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="p-3.5 font-semibold text-[#7D715E] tabular-nums">
                          {money(item.listPrice ?? item.price)}
                        </td>
                        <td className="p-3.5 font-bold text-[#1A1612] tabular-nums">
                          {money(item.price)}
                        </td>
                        <td className="p-3.5 tabular-nums">
                          {hasMap ? (
                            <span className="inline-flex items-center gap-1 font-bold text-[#8C6226]">
                              <ShieldCheck className="w-3.5 h-3.5 text-[#B88E4F]" />
                              {money(item.floorPrice)}
                            </span>
                          ) : (
                            <span className="text-[#A79B89] text-[11px]">
                              Chưa cấu hình
                            </span>
                          )}
                        </td>
                        <td className="p-3.5 text-right">
                            <span className="text-xs text-[#7D715E]">
                              {item.variants?.length || 0} phân loại
                            </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!filteredCatalog.length && (
                <p className="p-6 text-center text-xs text-[#7D715E]">
                  Chưa có sản phẩm trong phạm vi quản lý.
                </p>
              )}
            </div>
            )}
          </section>
        </>
      )}

      {/* Modals for Floor Price configuration, Review, Cancel */}
      {modal && (
        <Modal
          isOpen
          onClose={() => {
            if (!busy) setModal(null);
          }}
          title={
            modal === "floor"
              ? "Cấu hình giá sàn tối thiểu"
              : modal === "promotion"
                ? "Đề xuất giá khuyến mãi"
                : modal === "cancel"
                  ? "Xác nhận hủy chiến dịch khuyến mãi"
                  : approve
                    ? "Phê duyệt chiến dịch khuyến mãi"
                    : "Từ chối chiến dịch khuyến mãi"
          }
          maxWidth="lg"
          className={modal === "floor" ? "map-floor-dialog max-w-[800px]" : undefined}
          stickyHeader={modal === "floor"}
          bodyClassName={modal === "floor" ? "p-4 sm:p-6" : undefined}
        >
          <form className="space-y-4" onSubmit={submit} aria-busy={busy}>
            {floorProduct && (
              <div className={modal === "floor" ? "map-floor-product flex items-center gap-3" : "flex items-center gap-3 border-b border-[#EAE4D7] pb-3"}>
                <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-lg border border-[#EAE4D7] bg-[#FAF8F5] text-[#B88E4F]">
                  {floorImage
                    ? <img src={floorImage} alt="" onError={handleProductImageError} className="size-full object-contain" />
                    : <Tag size={16} aria-hidden="true" />}
                </span>
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold text-[#1A1612]">{floorProduct.title}</p>
                  {floorProduct.sku && <p className="mt-0.5 break-words text-xs text-[#7D715E]">Mã hàng {floorProduct.sku}</p>}
                </div>
              </div>
            )}
            {modal === "promotion" && (
              <>
                <div>
                  <label className="text-xs font-bold text-[#1A1612] block mb-1">
                    Sản phẩm áp dụng <span className="text-[#DC2626]">*</span>
                  </label>
                  <select
                    className="w-full rounded-xl border border-[#EAE4D7] bg-white p-2.5 text-xs text-[#1A1612] focus:border-[#C59B58] focus:outline-none"
                    value={productId}
                    required
                    disabled={busy}
                    onChange={(e) => {
                      setProductId(e.target.value);
                      setVariantId("");
                    }}
                  >
                    {catalog.map((item) => (
                      <option value={item.id} key={item.id}>
                        {item.title} · {item.store?.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-[#1A1612] block mb-1">
                    Phạm vi phân loại sản phẩm
                  </label>
                  <select
                    className="w-full rounded-xl border border-[#EAE4D7] bg-white p-2.5 text-xs text-[#1A1612] focus:border-[#C59B58] focus:outline-none"
                    value={variantId}
                    disabled={busy}
                    onChange={(e) => setVariantId(e.target.value)}
                  >
                    <option value="">Tất cả phân loại</option>
                    {product?.variants.map((item: any) => (
                      <option value={item.id} key={item.id}>
                        {item.name} · Giá sàn{" "}
                        {money(item.floorPrice ?? product.floorPrice)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-bold text-[#1A1612] block mb-1">
                      Bắt đầu <span className="text-[#DC2626]">*</span>
                    </label>
                    <input
                      className="w-full rounded-xl border border-[#EAE4D7] bg-white p-2.5 text-xs text-[#1A1612] focus:border-[#C59B58] focus:outline-none"
                      type="datetime-local"
                      value={startsAt}
                      required
                      disabled={busy}
                      onChange={(e) => setStartsAt(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-bold text-[#1A1612] block mb-1">
                      Kết thúc <span className="text-[#DC2626]">*</span>
                    </label>
                    <input
                      className="w-full rounded-xl border border-[#EAE4D7] bg-white p-2.5 text-xs text-[#1A1612] focus:border-[#C59B58] focus:outline-none"
                      type="datetime-local"
                      value={endsAt}
                      min={startsAt}
                      required
                      disabled={busy}
                      onChange={(e) => setEndsAt(e.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <label className="text-xs font-bold text-[#1A1612] block mb-1">
                    Hạn mức ngân sách tối đa (₫){" "}
                    <span className="text-[#DC2626]">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    max="1000000000000"
                    className="w-full rounded-xl border border-[#EAE4D7] bg-white p-2.5 text-xs text-[#1A1612] focus:border-[#C59B58] focus:outline-none font-mono"
                    value={budget}
                    required
                    disabled={busy}
                    onChange={(e) => setBudget(e.target.value)}
                  />
                </div>
              </>
            )}

            {modal === "floor" && (
              <div className="map-floor-common grid grid-cols-1 items-center gap-2 sm:grid-cols-[minmax(0,1fr)_240px]">
                <label htmlFor="map-common-floor" className="text-sm font-semibold">Giá sàn chung <span className="text-[#DC2626]">*</span></label>
                <div className="relative">
                  <input id="map-common-floor" type="number" inputMode="numeric" min="1" step="1" max="1000000000000"
                    className={floorInputClass} value={price} required disabled={busy}
                    aria-invalid={Boolean(floorCommonError)} aria-describedby={floorCommonError ? "map-common-error" : undefined}
                    onChange={event => setPrice(event.target.value)} />
                  <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-2 grid place-items-center text-xs text-[#7D715E]">₫</span>
                </div>
                {floorCommonError && <p id="map-common-error" role="alert" className="col-span-2 text-xs text-[#DC2626]">{floorCommonError}</p>}
              </div>
            )}

            {modal === "promotion" && (
              <div>
                <label className="text-xs font-bold text-[#1A1612] block mb-1">
                  Mức giá sau giảm đề xuất (₫){" "}
                  <span className="text-[#DC2626]">*</span>
                </label>
                <input
                  aria-label="Giá cấu hình"
                  type="number"
                  min="1"
                  step="1"
                  max="1000000000000"
                  className="w-full rounded-xl border border-[#EAE4D7] bg-white p-2.5 text-xs text-[#1A1612] focus:border-[#C59B58] focus:outline-none font-mono font-bold"
                  value={price}
                  required
                  disabled={busy}
                  onChange={(e) => setPrice(e.target.value)}
                />
              </div>
            )}

            {floorProduct?.variants?.length > 0 && (
              <div className={`overflow-hidden rounded-lg border border-[#EAE4D7] ${modal === "floor" ? "map-floor-variants" : ""}`}>
                <table aria-label="Giá sàn theo phân loại" className="w-full table-fixed text-xs">
                  <thead className="bg-[#FAF8F5] text-[#655A49]">
                    <tr>
                      <th scope="col" className="w-[30%] px-2 py-2.5 text-left font-semibold sm:px-3">Phân loại</th>
                      <th scope="col" className="w-[25%] px-2 py-2.5 text-right font-semibold sm:px-3">Giá bán</th>
                      <th scope="col" className="px-2 py-2.5 text-right font-semibold sm:px-3">Giá sàn</th>
                    </tr>
                  </thead>
                  {floorProduct.variants.map((variant: any) => {
                    const variantError = floorVariantErrorId === variant.id;
                    return (
                      <tbody key={variant.id} className="border-t border-[#EAE4D7]">
                        <tr>
                          <th scope="row" className="break-words px-2 py-2 text-left font-semibold sm:px-3">{variant.name}</th>
                          <td className="break-words px-2 py-2 text-right tabular-nums text-[#655A49] sm:px-3">{money(variant.price ?? floorProduct.price)}</td>
                          <td className="px-2 py-2 sm:px-3">
                            <div className="relative">
                              <input type="number" inputMode="numeric" min="1" step="1"
                                aria-label={`Giá sàn cho ${variant.name}`}
                                aria-invalid={variantError}
                                aria-describedby={variantError ? `map-error-${variant.id}` : undefined}
                                value={floors[variant.id] ?? ""} disabled={busy}
                                placeholder={variant.floorPrice == null ? "Dùng giá sàn chung" : "Giữ giá đã lưu"}
                                className={floorInputClass}
                                onChange={event => setFloors(current => ({ ...current, [variant.id]: event.target.value }))} />
                              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-2 grid place-items-center text-xs text-[#7D715E]">₫</span>
                            </div>
                          </td>
                        </tr>
                        {variantError && <tr><td colSpan={3} className="px-3 pb-2 text-xs text-[#DC2626]"><p id={`map-error-${variant.id}`} role="alert">{error}</p></td></tr>}
                      </tbody>
                    );
                  })}
                </table>
              </div>
            )}

            {modal === "cancel" ? (
              <div className="p-3 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] text-xs text-[#92400E]">
                Giá bán của sản phẩm sẽ lập tức hoàn nguyên về giá niêm yết ban
                đầu. Các đơn hàng đã đặt trước thời điểm này vẫn được giữ nguyên
                giá ưu đãi.
              </div>
            ) : (
              <div>
                <label htmlFor="pricing-change-note" className="mb-1.5 flex items-center justify-between gap-2 text-xs font-bold text-[#1A1612]">
                  <span>
                  {modal === "review"
                    ? approve
                      ? "Ghi chú phê duyệt thẩm định"
                      : "Lý do từ chối yêu cầu"
                    : modal === "floor" ? "Lý do điều chỉnh" : "Căn cứ & Lý do điều chỉnh"}{" "}
                  <span className="text-[#DC2626]">*</span>
                  </span>
                  {modal === "floor" && <span className="whitespace-nowrap text-[11px] font-normal tabular-nums text-[#7D715E]">{note.length}/1.000</span>}
                </label>
                <textarea
                  id="pricing-change-note"
                  className={`w-full border border-[#EAE4D7] bg-white p-2.5 text-xs text-[#1A1612] focus:border-[#C59B58] focus:outline-none aria-invalid:border-[#DC2626] ${modal === "floor" ? "min-h-20 rounded-lg" : "rounded-xl"}`}
                  rows={3}
                  minLength={modal === "floor" ? undefined : 5}
                  maxLength={1000}
                  aria-invalid={Boolean(floorNoteError)}
                  aria-describedby={floorNoteError ? "map-note-error" : undefined}
                  value={note}
                  placeholder={
                    modal === "review"
                      ? approve
                        ? "Đã thẩm định biên lãi đạt ngưỡng an toàn..."
                        : "Biên lợi nhuận không đảm bảo chi phí hoa hồng..."
                      : modal === "floor" ? "Nhập lý do điều chỉnh giá sàn…" : "Căn cứ chi phí sản xuất và biến động giá thị trường..."
                  }
                  required
                  disabled={busy}
                  onChange={(e) => setNote(e.target.value)}
                />
                {floorNoteError && <p id="map-note-error" role="alert" className="mt-1 text-xs text-[#DC2626]">{floorNoteError}</p>}
              </div>
            )}

            {error && !floorNoteError && !floorCommonError && !floorVariantErrorId && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]"
              >
                {error}
              </div>
            )}

            <div className="flex justify-end gap-2.5 pt-3 border-t border-[#EAE4D7]">
              <button
                type="button"
                disabled={busy}
                className={`border border-[#EAE4D7] px-4 py-2 text-xs font-semibold text-[#655A49] transition hover:bg-[#F3EFE6] disabled:opacity-50 cursor-pointer ${modal === "floor" ? "h-[42px] rounded-lg" : "rounded-xl"}`}
                onClick={() => setModal(null)}
              >
                {modal === "floor" ? "Hủy" : "Đóng"}
              </button>
              <button
                type="submit"
                disabled={busy}
                className={`px-5 py-2 text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
                  modal === "floor"
                    ? "h-[42px] rounded-lg border border-[#EEDFC6] bg-[#C59B58] text-[#231D15] hover:bg-[#B88E4F]"
                    : modal === "review" && !approve
                      ? "rounded-xl bg-[#DC2626] text-white shadow-2xs hover:bg-rose-700"
                      : "rounded-xl bg-[#C59B58] text-[#1A1612] shadow-2xs hover:bg-[#B88E4F]"
                }`}
              >
                {modal === "floor" ? (busy ? "Đang lưu…" : "Lưu giá sàn") : (busy ? "Đang xử lý…" : "Xác nhận")}
              </button>
            </div>
          </form>
        </Modal>
      )}
      {/* Info Modal for MAP Governance */}
      {showMapInfoModal && (
        <Modal
          isOpen
          onClose={() => setShowMapInfoModal(false)}
          title="Quy chuẩn kiểm soát giá sàn & biên lãi"
          maxWidth="md"
        >
          <div className="space-y-3.5 text-xs text-[#1A1612]">
            <div className="p-3 rounded-xl bg-[#FBF5EB] border border-[#EEDFC6] space-y-1">
              <span className="font-bold text-[#8C6226] block">
                1. Giá sàn tối thiểu
              </span>
              <p className="text-[#7D715E]">
                Mức giá bán tối thiểu được cấu hình theo từng phân loại mã hàng nhằm bảo vệ giá trị thương hiệu và ngăn chặn việc bán phá giá hoặc lỗ ngân sách chiến dịch.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#EAE4D7] space-y-1">
              <span className="font-bold text-[#1A1612] block">
                2. Cơ chế kiểm soát Hai cấp (Đề xuất & Thẩm định)
              </span>
              <p className="text-[#7D715E]">
                Quản lý cửa hàng (Người đề xuất) đề xuất giảm giá kèm dự toán ngân sách. Quản lý vận hành / Quản trị hệ thống (Người thẩm định) thẩm định biên lãi an toàn trước khi chiến dịch được kích hoạt.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#EAE4D7] space-y-1">
              <span className="font-bold text-[#1A1612] block">
                3. Đảm bảo nguồn thù lao Tiếp thị Liên kết
              </span>
              <p className="text-[#7D715E]">
                Giá thực thu sau khuyến mãi và mã ưu đãi độc quyền của CTV luôn phải lớn hơn hoặc bằng giá sàn tối thiểu để đảm bảo khả năng thanh toán thù lao cho đối tác.
              </p>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setShowMapInfoModal(false)}
                className="px-4 py-2 rounded-xl bg-[#C59B58] hover:bg-[#B88E4F] text-[#1A1612] text-xs font-bold transition cursor-pointer"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
