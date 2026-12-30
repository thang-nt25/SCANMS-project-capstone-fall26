import { DealExceptionDecisionModal } from '../../components/affiliate/DealExceptionDecisionModal';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { normalizeSearch } from "../../utils/marketplace.utils";
import { useQueries, useQuery } from "@tanstack/react-query";
import { personnelService } from "../../services/personnel.service";
import {
  RefreshCw,
  Search,
  AlertTriangle,
  Package,
  ShieldCheck, ClipboardList, Layers, Clock3, CheckCircle2, XCircle, Target, Percent, ChartColumn, FileText, FileX2, ChevronLeft, ChevronRight,
  FileCheck2,
  ArrowRight,
} from "lucide-react";
import api from "../../services/api";
import {
  requestError,
  unwrap,
} from "../../services/enterprise-pricing.service";
import { CustomSelect } from "../../components/ui/CustomSelect";
import { Modal } from "../../components/ui/Modal";
import { toast } from "../../utils/toast";
import {
  formatMoney,
  getSafeProductImageUrl,
  handleProductImageError,
} from "../../utils/marketplace.utils";
import './vip-exceptions.css';

import { FinancePeriod, periodRange, type Period } from '../../components/wallet/FinancePeriod';
import { getCategoryEntryPolicies, getStoreEntryPolicy } from '../../services/product-entry-policy.service';

const statuses = [
  {key:'pending', label:'Chờ thẩm định', icon:Clock3, empty:'Không có đề xuất chờ thẩm định'},
  {key:'approved', label:'Đã phê duyệt', icon:CheckCircle2, empty:'Chưa có thỏa thuận được phê duyệt'},
  {key:'rejected', label:'Đã từ chối', icon:XCircle, empty:'Chưa có đề xuất bị từ chối'},
] as const;
const exceptionTabs = [{key:'all', label:'Tất cả', icon:Layers, empty:'Chưa có đề xuất'}, ...statuses] as const;
type TabType = typeof exceptionTabs[number]['key'];
const pageSize = 10;
const localDay = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Ho_Chi_Minh'});
const filterControl = "h-[42px] w-full min-w-0 rounded-lg border border-line bg-white px-3 py-0! text-sm leading-normal text-ink focus:border-brand-strong focus:outline-none";
const dateFormat = new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh" });
const numberFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });

function formatCommitment(orders: number, revenue: number) {
  return [orders > 0 ? `${numberFormat.format(orders)} đơn` : "", revenue > 0 ? formatMoney(revenue) : ""].filter(Boolean).join(" · ");
}

function dealProducts(item: any) {
  return item.scopeType === "SELECTED_PRODUCTS"
    ? (item.scopeProducts ?? []).map((entry: any) => entry.product).filter(Boolean)
    : item.product ? [item.product] : [];
}

export default function VipExceptionsPage() {
  const [activeTab, setActiveTab] = useState<TabType>("all");
  const [items, setItems] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [period,setPeriod] = useState<Period>('all');
  const {from,to} = periodRange(period);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStore, setSelectedStore] = useState<string>("ALL");
  const [selectedRateRange, setSelectedRateRange] = useState<string>("ALL");
  const keyword = normalizeSearch(searchQuery);
  const filtersActive = Boolean(keyword) || selectedStore !== "ALL" || selectedRateRange !== "ALL";

  const requestId = useRef(0);
  const stores = useQuery({ queryKey: ["vip-exception-store-options"], queryFn: () => personnelService.getAdminStores(false) });
  const [showPolicyModal, setShowPolicyModal] = useState(false);
  const rules = useQuery({queryKey:['exception-category-rules'],queryFn:getCategoryEntryPolicies,enabled:showPolicyModal});
  const [detailItem, setDetailItem] = useState<any>(null);

  // Decision Modal state
  const [selected, setSelected] = useState<any>(null);
  const [approve, setApprove] = useState(true);
  const [note, setNote] = useState("");

  // Product Detail Quick View Modal state
  const [previewProduct, setPreviewProduct] = useState<any | null>(null);

  const loadData = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      // The legacy "all" endpoint also returns closed requests. Combine only the three review queues.
      const groups = await Promise.all(statuses.map(async ({key}) => {
        const response = unwrap(await api.get('/affiliate-deals/exceptions', {
          params:{tab:key}, headers:{'x-skip-cache':'1'},
        }));
        return Array.isArray(response) ? response : response.items;
      }));
      if (id !== requestId.current) return;
      setItems(groups.flat().sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)));
    } catch (caught) {
      if (id === requestId.current) setError(requestError(caught));
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    return () => { requestId.current += 1; };
  }, [loadData]);

  const clearFilters = () => {
    setPage(1);
    setSearchQuery("");
    setSelectedStore("ALL");
    setSelectedRateRange("ALL");
  };

  const handleTabChange = (tab: TabType) => {
    setActiveTab(tab);
    setPage(1);
  };

  // Fetch only the selected store, or the stores in the results when comparing across stores.
  const candidates = useMemo(() => items.filter(item => {
      const matchSearch =
        !keyword || [...dealProducts(item).map((p:any)=>p.title), item.store?.name, item.collaborator?.fullName, item.collaborator?.email, item.product?.title, item.product?.sku, item.salesCommitment]
          .some(value => normalizeSearch(value ?? "").includes(keyword));
      const matchStore = selectedStore === "ALL" || item.store?.id === selectedStore;
      const sent = new Date(item.createdAt);
      const day = Number.isFinite(sent.getTime()) ? localDay.format(sent) : '';
      if ((from && day < from) || (to && (!day || day > to))) return false;
      return matchSearch && matchStore;
  }), [items, keyword, selectedStore, from, to]);

  const storeIds = selectedStore !== 'ALL' ? [selectedStore] : selectedRateRange === 'ALL' ? []
    : Array.from(new Set<string>(candidates.map(item => item.store?.id).filter(Boolean)));
  const policies = useQueries({
    queries: storeIds.map(storeId => ({
      queryKey: ['store-entry-policy', storeId],
      queryFn: () => getStoreEntryPolicy(storeId),
      staleTime: 0,
      refetchInterval: 30000,
      retry: 1,
    })),
  });
  const limits = new Map(policies.flatMap(({data,isError}) => {
    const actual = data?.actual;
    return !isError && data && actual && Number.isFinite(actual.approvalThreshold) &&
      Number.isFinite(actual.maxRate) && actual.approvalThreshold <= actual.maxRate
      ? [[data.storeId, actual] as const] : [];
  }));
  const selectedLimits = limits.get(selectedStore);
  const pendingLimits = policies.some(query => query.isPending);
  const missingLimits = !pendingLimits && (limits.size !== storeIds.length ||
    (selectedRateRange !== 'ALL' && candidates.some(item => !limits.has(item.store?.id))));
  const rateBusy = selectedRateRange !== 'ALL' && pendingLimits;
  const threshold = selectedLimits && numberFormat.format(selectedLimits.approvalThreshold) + '%';
  const ceiling = selectedLimits && numberFormat.format(selectedLimits.maxRate) + '%';
  const rateOptions = [
    { value:'shop', label: selectedLimits ? 'Tự duyệt ≤ ' + threshold : 'Trong ngưỡng tự duyệt' },
    { value:'admin', label: selectedLimits ? 'Quản trị > ' + threshold + ' đến ' + ceiling : 'Cần Quản trị duyệt' },
    { value:'cap', label: selectedLimits ? 'Đạt trần ' + ceiling : 'Đạt trần thù lao' },
    { value:'above', label: selectedLimits ? 'Vượt trần ' + ceiling : 'Vượt trần hiện hành' },
  ];
  const filteredItems = selectedRateRange === 'ALL' ? candidates : candidates.filter(item => {
    const rule = limits.get(item.store?.id);
    const raw = item.approvedCommissionRate ?? item.proposedCommissionRate;
    const rate = Number(raw);
    if (!rule || raw == null || !Number.isFinite(rate)) return false;
    switch (selectedRateRange) {
      case 'shop': return rate <= rule.approvalThreshold;
      case 'admin': return rate > rule.approvalThreshold && rate <= rule.maxRate;
      case 'cap': return rate === rule.maxRate;
      case 'above': return rate > rule.maxRate;
      default: return false;
    }
  });

  // Unique stores for filter
  const storeOptions = useMemo(() => {
    const names = new Map(stores.data?.map(store => [store.id, store.name] as const));
    items.forEach((item) => {
      if (item.store?.id && item.store?.name) names.set(item.store.id, item.store.name);
    });
    return Array.from(names);
  }, [items, stores.data]);


  async function handleDecisionSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy || !selected) return;

    if (!note.trim() || note.trim().length < 10) {
      setError("Vui lòng nhập căn cứ phê duyệt tối thiểu 10 ký tự để lưu nhật ký kiểm toán (Audit Log).");
      return;
    }

    setBusy(true);
    setError("");
    try {
      await api.patch(
        `/affiliate-deals/${selected.id}/exception-review`,
        { approve, note: note.trim() },
        { timeout: 95000 }
      );
      toast.success(
        approve
          ? `Đã phê duyệt đặc cách thù lao ${Number(selected.proposedCommissionRate)}% cho CTV ${selected.collaborator?.fullName}!`
          : `Đã từ chối đề xuất thù lao đặc cách của CTV ${selected.collaborator?.fullName}.`
      );
      setSelected(null);
      setDetailItem(null);
      setNote("");
      await loadData();
    } catch (caught) {
      const errMsg = requestError(caught);
      setError(errMsg);
      toast.error(errMsg);
    } finally {
      setBusy(false);
    }
  }

  const queues = {
    all: filteredItems,
    pending: filteredItems.filter(item=>item.status==='PENDING_ADMIN_APPROVAL'),
    approved: filteredItems.filter(item=>item.status==='APPROVED'),
    rejected: filteredItems.filter(item=>item.status==='REJECTED'),
  };
  const rows = queues[activeTab];
  const resultCount = rows.length;
  const pages = Math.ceil(resultCount / pageSize);
  const displayPage = Math.max(1, Math.min(page, pages));
  const visibleItems = rows.slice((displayPage-1)*pageSize,displayPage*pageSize);
  const summaryOrders = rows.reduce((sum,item)=>sum+Number(item.targetOrders||0),0);
  const summaryRevenue = rows.reduce((sum,item)=>sum+Number(item.targetRevenue||0),0);
  const summaryCount = rows.length;
  const summaryRate = rows.reduce((sum,item)=>sum+Number(item.approvedCommissionRate ?? item.proposedCommissionRate ?? 0),0)/summaryCount;
  const commitment = formatCommitment(summaryOrders, summaryRevenue);
  const averageRate = summaryCount > 0 && summaryRate !== undefined && Number.isFinite(summaryRate) ? `${numberFormat.format(summaryRate)}%` : "—";
  const currentSection = exceptionTabs.find(({key}) => key === activeTab) ?? exceptionTabs[0];
  const TitleIcon = currentSection.icon;
  const emptyMessage = currentSection.empty;
  const count = filteredItems.length;
  const approved = queues.approved.length;
  const unavailable = loading || rateBusy || !!error;
  const cards = [
    {label:'Tổng đề xuất',value:resultCount,caption:activeTab==='all' ? approved+' đã phê duyệt' : currentSection.label,icon:FileText},
    {label:'Tổng chỉ tiêu cam kết',value:commitment || '0 đơn',caption:'Theo đề xuất',icon:Target},
    {label:'Thù lao trung bình',value:averageRate,caption:'Mức thù lao thỏa thuận',icon:Percent},
    {label:'Tỷ lệ phê duyệt',value:count ? numberFormat.format(100*approved/count)+'%' : '—',caption:approved+'/'+count+' đề xuất · Tất cả trạng thái',icon:ChartColumn},
  ];

  return (
    <section id="vip-exceptions-workspace" aria-label="Phê duyệt Thỏa thuận Đặc cách" className="@container/exceptions w-full min-w-0 shrink-0 text-ink">
      <div className="exception-head">
        <div className="exception-title">
          <h1><TitleIcon size={22}/>Phê duyệt thỏa thuận đặc cách</h1>
          <FinancePeriod value={period} hint="Theo ngày gửi" onChange={value=>{setPeriod(value);setPage(1)}}/>
          <button type="button" aria-haspopup="dialog" onClick={()=>setShowPolicyModal(true)}><ClipboardList size={16}/>Tiêu chí xét duyệt</button>
        </div>
        <div role="tablist" aria-label="Trạng thái thỏa thuận" className="deal-review-tabs">
          {exceptionTabs.map(({ key, label, icon:Icon }) =>
            <button key={key} id={'exception-tab-'+key} type="button" role="tab" aria-selected={activeTab===key} aria-controls="exception-results" onClick={()=>handleTabChange(key)}>
              <Icon size={17}/>{label}<small>{unavailable?'—':queues[key].length}</small>
            </button>)}
        </div>
      </div>
      <dl className="deal-review-metrics">
        {cards.map(({label,value,caption,icon:Icon})=><div key={label}>
          <dt><Icon size={19}/>{label}</dt>
          <dd className={String(value).length>12?'long-value':''}>{unavailable?'—':value}</dd>
          <dd>{unavailable?'—':caption}</dd>
        </div>)}
      </dl>
      <div className="exception-workspace">
      <div className="deal-review-filters">
        <h2>Danh sách đề xuất</h2>
        <div className="relative min-w-0">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input type="search" aria-label="Tìm CTV, cửa hàng, sản phẩm" value={searchQuery} onChange={(event) => { setSearchQuery(event.target.value); setPage(1); }}
            placeholder="Tìm CTV, cửa hàng, sản phẩm…" className={`${filterControl} pl-9`} />
        </div>
        <div className="exception-select min-w-0">
          <label htmlFor="exception-store-filter" className="sr-only">Cửa hàng</label>
          <CustomSelect id="exception-store-filter" compact searchable placement="bottom"
            value={selectedStore === "ALL" ? "" : selectedStore}
            onChange={(value) => { setSelectedStore(value || "ALL"); setPage(1); }}
            placeholder="Tất cả cửa hàng"
            options={storeOptions.map(([value, label]) => ({ value, label }))} />
        </div>
        <div className="exception-select min-w-0">
          <label htmlFor="exception-rate-filter" className="sr-only">Mức thù lao</label>
          <CustomSelect id="exception-rate-filter" compact placement="bottom"
            value={selectedRateRange === "ALL" ? "" : selectedRateRange}
            onChange={(value) => { setSelectedRateRange(value || "ALL"); setPage(1); }}
            disabled={pendingLimits && selectedStore !== 'ALL' && selectedRateRange === 'ALL'}
            placeholder={pendingLimits && selectedStore !== 'ALL' ? 'Đang tải ngưỡng…' : 'Mức thù lao'}
            options={rateOptions} />
        </div>
      </div>
      {missingLimits && <div role="alert" className="flex flex-wrap items-center gap-3 px-4 pb-3 text-xs text-[#795A2D]">
        Chưa lấy được ngưỡng hiện hành của một số cửa hàng.
        {selectedRateRange !== 'ALL' && ' Kết quả chỉ gồm đề xuất có đủ dữ liệu chính sách.'}
        <button type="button" className="underline" onClick={()=>policies.forEach((query,i)=>{if(!limits.has(storeIds[i])) void query.refetch()})}>Thử lại</button>
      </div>}
      <div id="exception-results" role="tabpanel" aria-labelledby={`exception-tab-${activeTab}`} aria-busy={loading || rateBusy} className="exception-results">
      {!loading && error && !selected ? (
        <div role="alert" className="flex items-center gap-2 px-4 py-3 text-sm text-danger">
          <AlertTriangle size={16} className="shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1">{error}</span>
          <button type="button" disabled={busy} onClick={() => void loadData()} className="shrink-0 rounded-md px-2 py-1 font-semibold underline underline-offset-2 disabled:opacity-60">Thử lại</button>
        </div>
      ) : loading || rateBusy ? (
        <div role="status" className="flex items-center justify-center gap-2 p-7 text-sm text-muted">
          <RefreshCw size={16} className="animate-spin text-brand-strong motion-reduce:animate-none" aria-hidden="true" /> Đang tải đề xuất…
        </div>
      ) : resultCount === 0 ? (
        <div className="flex min-h-[112px] flex-col items-center justify-center gap-2 px-4 py-5 text-center text-sm">
          <FileCheck2 size={22} className="text-brand-strong" aria-hidden="true" />
          <p role="status" className="m-0 font-medium text-muted">
            {filtersActive ? "Không có kết quả phù hợp" : emptyMessage}
          </p>
          {!filtersActive && activeTab!=='all' && <button className="flex items-center gap-2 text-[#805B27]" onClick={()=>handleTabChange('all')}>Xem tất cả đề xuất <ArrowRight size={15}/></button>}
          {filtersActive && <button type="button" onClick={clearFilters} className="cursor-pointer font-semibold text-[#805B27] underline underline-offset-2">Xóa bộ lọc</button>}
        </div>
      ) : (
        <div>
          <div className={`exception-table-heading hidden gap-3 bg-canvas px-4 py-2.5 text-xs font-semibold text-muted @min-[850px]/exceptions:grid `} aria-hidden="true">
            <span>CTV / Cửa hàng</span><span>Sản phẩm</span><span className="text-right">Thù lao</span><span className="text-center">Chỉ tiêu cam kết</span><span className="text-center">Ngày gửi</span><span className="text-center">Trạng thái</span><span className="text-center">Thao tác</span>
          </div>
          <ul aria-label="Danh sách thỏa thuận đặc cách" className="m-0 list-none divide-y divide-line p-0 @min-[850px]/exceptions:border-t @min-[850px]/exceptions:border-line">
            {visibleItems.map((item) => {
              const products = dealProducts(item);
              const product = products[0];
              const storeWide = item.scopeType === "STORE_WIDE";
              const rate = Number(item.approvedCommissionRate ?? item.proposedCommissionRate);
              const sent = item.createdAt ? new Date(item.createdAt) : null;
              const sentLabel = sent && Number.isFinite(sent.getTime()) ? dateFormat.format(sent) : "—";
              const kpi = formatCommitment(Number(item.targetOrders ?? 0), Number(item.targetRevenue ?? 0));
              return (
                <li key={item.id} className={`exception-table-row grid min-h-[76px] min-w-0 grid-cols-2 items-center gap-x-3 gap-y-2.5 px-3 py-3 text-sm @min-[560px]/exceptions:px-4 `}>
                  <div className="exception-person">
                    {item.collaborator?.avatarUrl ? <img alt="" src={item.collaborator.avatarUrl} loading="lazy"/> : <b aria-hidden="true">{item.collaborator?.fullName?.[0] || 'K'}</b>}
                    <strong className="block font-semibold">{item.collaborator?.fullName || "Chưa có tên CTV"}</strong>
                    <span className="block text-xs text-muted" title={item.store?.name}>{item.store?.name || "Chưa có cửa hàng"}</span>
                  </div>
                  <div className="flex min-w-0 items-center gap-2">
                    {product && !storeWide ? (
                      <img src={getSafeProductImageUrl(product.imageUrl, product.title, product.categoryName)} alt="" loading="lazy" onError={handleProductImageError} className="size-10 shrink-0 rounded-md border border-line bg-white object-contain" />
                    ) : (
                      <span className="grid size-9 shrink-0 place-items-center rounded-md border border-line bg-canvas text-brand-strong"><Package size={16} aria-hidden="true" /></span>
                    )}
                    <div className="min-w-0">
                      <span className="line-clamp-2 text-xs font-medium leading-4 [overflow-wrap:anywhere]" title={product?.title}>
                        {storeWide ? "Toàn gian hàng" : product?.title || "Chưa có sản phẩm"}
                      </span>
                      {!storeWide && products.length > 1 && <span className="text-[11px] text-muted">+{products.length - 1} sản phẩm</span>}
                    </div>
                  </div>
                  <div className="tabular-nums @min-[850px]/exceptions:text-right">
                    <span className="block text-xs text-muted @min-[850px]/exceptions:sr-only">Thù lao</span>
                    <strong className="font-semibold text-[#805B27]">{Number.isFinite(rate) ? `${numberFormat.format(rate)}%` : "—"}</strong>
                    {Number.isFinite(rate) && products.length > 0 && Number(products[0]?.price || 0) > 0 && (
                      <small className="block text-[11px] font-normal text-muted">
                        ~{formatMoney(Math.round((Number(products[0].price) * rate) / 100))}/đơn
                      </small>
                    )}
                  </div>
                  <div className="min-w-0 text-xs font-medium tabular-nums [overflow-wrap:anywhere] @min-[850px]/exceptions:text-right">
                    <span className="block font-normal text-muted @min-[850px]/exceptions:sr-only">Chỉ tiêu cam kết</span>
                    {kpi || "Theo thỏa thuận"}
                  </div>
                  <div className="text-xs tabular-nums text-muted @min-[850px]/exceptions:text-right">
                    <span className="block @min-[850px]/exceptions:sr-only">Ngày gửi</span>
                    {sentLabel}
                  </div>
                  <div className="exception-state" data-state={item.status}>
                    {item.status==='APPROVED'? <><CheckCircle2 size={15}/>Đã phê duyệt</> : item.status==='REJECTED'? <><XCircle size={15}/>Đã từ chối</> : <><Clock3 size={15}/>Chờ thẩm định</>}
                  </div>
                  <button type="button" data-state={item.status} aria-haspopup="dialog" onClick={()=>setDetailItem(item)}>
                    {item.status==='APPROVED'? <><FileText size={15}/>Xem chi tiết</> : item.status==='REJECTED'? <><FileX2 size={15}/>Xem lý do</> : <><ClipboardList size={15}/>Thẩm định</>}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {!rateBusy && pages>1 && <nav className="exception-pages" aria-label="Phân trang đề xuất">
        <button aria-label="Trang trước" disabled={displayPage<=1} onClick={()=>setPage(displayPage-1)}><ChevronLeft size={15}/></button>
        {Array.from({length:Math.min(3,pages)},(_,i)=>Math.max(1,Math.min(displayPage-1,pages-2))+i).map(n=>
          <button key={n} aria-current={displayPage===n?'page':undefined} onClick={()=>setPage(n)}>{n}</button>)}
        <button aria-label="Trang sau" disabled={displayPage>=pages} onClick={()=>setPage(displayPage+1)}><ChevronRight size={15}/></button>
      </nav>}
      </div>
      </div>

      {detailItem && !selected && !previewProduct && (() => {
        const item = detailItem;
        const products = dealProducts(item);
        const rate = Number(item.approvedCommissionRate ?? item.proposedCommissionRate);
        const status = item.status === "APPROVED" ? "Đã phê duyệt" : item.status === "REJECTED" ? "Đã từ chối" : "Chờ thẩm định";
        const reviewer = item.exceptionReviewer ?? item.reviewer;
        const reviewedAt = item.adminApprovedAt ?? item.reviewedAt;
        const timestamp = (value?: string | null) => {
          const date = value ? new Date(value) : null;
          return date && Number.isFinite(date.getTime())
            ? date.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" })
            : "Chưa ghi nhận";
        };
        const scope = item.scopeType === "STORE_WIDE" ? "Toàn gian hàng" : item.scopeType === "SELECTED_PRODUCTS" ? `${products.length} sản phẩm` : "Sản phẩm đơn lẻ";
        const lifecycle = item.closedAt ? "Đã đóng" : item.commitmentEndsAt && Date.parse(item.commitmentEndsAt) <= Date.now() ? "Đã kết thúc kỳ chỉ tiêu" : item.commitmentStartedAt && Date.parse(item.commitmentStartedAt) <= Date.now() ? "Đã bắt đầu kỳ chỉ tiêu" : "Chưa ghi nhận ngày bắt đầu";
        return (
          <Modal isOpen title="Hồ sơ thỏa thuận đặc cách" maxWidth="4xl" stickyHeader
            onClose={() => setDetailItem(null)}
            subtitle={<span>{item.store?.name || "Chưa có nhãn hàng"} · {item.collaborator?.fullName || "Chưa có tên CTV"}</span>}
            footer={<div className="flex flex-wrap items-center justify-end gap-2">
              <button type="button" onClick={() => setDetailItem(null)} className="h-10 rounded-lg border border-line bg-white px-4 text-sm font-medium">Đóng</button>
              {item.status === "PENDING_ADMIN_APPROVAL" && <>
                <button type="button" onClick={() => { setSelected(item); setApprove(false); setNote(""); setError(""); }} className="h-10 rounded-lg border border-danger/30 px-4 text-sm font-semibold text-danger">Từ chối</button>
                <button type="button" onClick={() => { setSelected(item); setApprove(true); setNote(""); setError(""); }} className="h-10 rounded-lg border border-brand-strong bg-brand px-4 text-sm font-semibold text-brand-dark">Phê duyệt</button>
              </>}
            </div>}
          >
            <article className="space-y-4 text-sm text-ink">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${item.status === "REJECTED" ? "border-danger/20 text-danger" : "border-brand-border bg-brand-soft text-[#805B27]"}`}>{status}</span>
                <span className="text-xs text-muted">Gửi {timestamp(item.createdAt)}</span>
              </div>
              <dl className="m-0 grid grid-cols-3 divide-x divide-line border-y border-line py-3">
                {[
                  [item.approvedCommissionRate != null ? "Thù lao thỏa thuận" : "Thù lao đề xuất", Number.isFinite(rate) ? `${numberFormat.format(rate)}%` : "—"],
                  ["Chỉ tiêu cam kết", formatCommitment(Number(item.targetOrders ?? 0), Number(item.targetRevenue ?? 0)) || "Theo thỏa thuận"],
                  ["Thời hạn", item.commitmentDays ? `${item.commitmentDays} ngày` : "Chưa ghi nhận"],
                ].map(([label, value], index) => <div key={label} className="min-w-0 px-3 first:pl-0 last:pr-0">
                  <dt className="text-xs text-muted">{label}</dt>
                  <dd className={`m-0 mt-1.5 font-semibold tabular-nums [overflow-wrap:anywhere] ${index === 0 ? "text-xl text-[#805B27]" : "text-sm"}`}>{value}</dd>
                </div>)}
              </dl>

              <section aria-label="Sản phẩm áp dụng">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted"><strong className="font-medium">Sản phẩm áp dụng</strong><span>{scope}</span></div>
                {item.scopeType === "STORE_WIDE" ? <p className="m-0 py-2">Toàn bộ sản phẩm của {item.store?.name}</p> : products.length ? (
                  <div className="divide-y divide-line">
                    {products.map((product: any) => <div key={product.id} className="flex items-center gap-3 py-2.5">
                      <img src={getSafeProductImageUrl(product.imageUrl, product.title, product.categoryName)} alt="" onError={handleProductImageError} className="size-11 shrink-0 rounded-lg border border-line bg-canvas object-cover" />
                      <div className="min-w-0 flex-1">
                        <p className="m-0 font-semibold leading-5 [overflow-wrap:anywhere]">{product.title}</p>
                        <p className="m-0 mt-1 text-xs text-muted tabular-nums">{product.price != null ? formatMoney(product.price) : "Chưa có giá"}{product.floorPrice != null && <> · Giá sàn {formatMoney(product.floorPrice)}</>}</p>
                      </div>
                      <button type="button" onClick={() => setPreviewProduct({ ...product, storeName: item.store?.name })} className="min-h-9 shrink-0 rounded-lg border border-line px-3 text-xs font-semibold text-[#805B27] hover:bg-brand-soft">Chi tiết</button>
                    </div>)}
                  </div>
                ) : <p className="m-0 text-muted">Chưa gắn thông tin sản phẩm.</p>}
              </section>
              {(() => {
                if (!products.length || !Number.isFinite(rate)) return null;
                const avgPrice = products.reduce((sum: number, p: any) => sum + Number(p.price || 0), 0) / products.length;
                const avgFloor = products.reduce((sum: number, p: any) => sum + Number(p.floorPrice || 0), 0) / products.length;
                const maxVoucher = 0.1;
                const netNoVoucher = Math.round(avgPrice * (1 - rate / 100));
                const netWithVoucher = Math.round(avgPrice * (1 - rate / 100 - maxVoucher));
                const minSafe = avgFloor > 0 ? Math.ceil(avgFloor / (1 - rate / 100 - maxVoucher)) : 0;
                const belowFloor = avgFloor > 0 && netWithVoucher < avgFloor;
                const ctvPerOrder = Math.round((avgPrice * rate) / 100);
                const ordersGoal = Number(item.targetOrders || 0);
                return (
                  <div className={`rounded-lg border p-3 text-xs leading-relaxed ${belowFloor ? 'border-[#DC2626]/30 bg-[#FEF2F2] text-[#991B1B]' : 'border-[#EAE4D7] bg-[#FAF8F5] text-[#514737]'}`}>
                    <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 font-semibold text-[#1A1612]">
                      <span>Đối chiếu giá sàn &amp; biên ròng ({products.length} SP)</span>
                      {avgFloor > 0 && <span className="tabular-nums">Giá sàn{products.length > 1 ? ' TB' : ''}: {formatMoney(avgFloor)}{minSafe > 0 ? ` · An toàn (Deal ${numberFormat.format(rate)}% + mã 10%): ${formatMoney(minSafe)}` : ''}</span>}
                    </div>
                    <dl className="m-0 grid grid-cols-1 gap-1.5 sm:grid-cols-3 tabular-nums">
                      <div><dt className="text-[#7D715E]">Giá bán{products.length > 1 ? ' TB' : ''}</dt><dd className="m-0 font-semibold text-[#1A1612]">{formatMoney(avgPrice)}</dd></div>
                      <div><dt className="text-[#7D715E]">Thu ròng (trừ {numberFormat.format(rate)}%)</dt><dd className="m-0 font-semibold text-[#1A1612]">{formatMoney(netNoVoucher)}</dd></div>
                      <div><dt className="text-[#7D715E]">Nếu kèm mã 10%</dt><dd className={`m-0 font-semibold ${belowFloor ? 'text-[#DC2626]' : 'text-[#059669]'}`}>{formatMoney(netWithVoucher)}</dd></div>
                    </dl>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#EAE4D7] pt-2 text-[#1A1612] tabular-nums">
                      <span><strong>Thù lao CTV dự kiến:</strong> {formatMoney(ctvPerOrder)}/đơn ({numberFormat.format(rate)}% · không cộng dồn bậc)</span>
                      {ordersGoal > 0 && <span>Tổng nếu đạt {numberFormat.format(ordersGoal)} đơn: <strong className="text-[#805B27]">{formatMoney(ctvPerOrder * ordersGoal)}</strong></span>}
                    </div>
                    {belowFloor && <p className="m-0 mt-1.5 font-semibold">Cảnh báo: Thấp hơn giá sàn {formatMoney(avgFloor - netWithVoucher)}/đơn nếu khách dùng kèm mã 10%.</p>}
                  </div>
                );
              })()}

              <dl className="m-0 grid gap-3 border-y border-line py-3 sm:grid-cols-2 sm:gap-0 sm:divide-x sm:divide-line">
                <div className="min-w-0 sm:pr-4">
                  <dt className="text-xs font-semibold text-[#805B27]">Thù lao tiêu chuẩn</dt>
                  <dd className="m-0 mt-1 font-medium">10% + phần tăng theo bậc áp dụng</dd>
                  <dd className="m-0 mt-1 text-xs leading-5 text-muted">Mở khóa sau 14 ngày và đủ điều kiện đối soát.</dd>
                </div>
                <div className="min-w-0 sm:pl-4">
                  <dt className="text-xs font-semibold text-[#805B27]">Chênh lệch chờ chỉ tiêu</dt>
                  <dd className="m-0 mt-1 font-medium">{Number.isFinite(rate) ? `${numberFormat.format(rate)}%` : "Mức thỏa thuận"} − mức tiêu chuẩn</dd>
                  <dd className="m-0 mt-1 text-xs leading-5 text-muted">Mở khóa khi đạt chỉ tiêu và đủ điều kiện đối soát.</dd>
                </div>
              </dl>
              {item.salesCommitment && <section><h4 className="m-0 text-xs font-semibold text-muted">Kế hoạch</h4><p className="m-0 mt-1 whitespace-pre-wrap leading-6 [overflow-wrap:anywhere]">{item.salesCommitment}</p></section>}
              {(item.exceptionNote || (item.status === "REJECTED" && item.shopResponse)) && <section>
                <h4 className="m-0 text-xs font-semibold text-muted">{item.status === "REJECTED" ? "Lý do từ chối" : "Căn cứ phê duyệt"}</h4>
                <p className="m-0 mt-1 whitespace-pre-wrap leading-6 [overflow-wrap:anywhere]">{item.exceptionNote || item.shopResponse}</p>
              </section>}
              <dl className="m-0 grid gap-x-6 gap-y-3 border-t border-line pt-3 text-xs sm:grid-cols-2">
                <div><dt className="text-muted">Người duyệt</dt><dd className="m-0 mt-1 font-medium">{reviewer?.fullName || "Chưa ghi nhận"}</dd></div>
                <div><dt className="text-muted">Thời gian duyệt</dt><dd className="m-0 mt-1 tabular-nums">{timestamp(reviewedAt)}</dd></div>
                {item.status === "APPROVED" && <>
                  <div><dt className="text-muted">Kỳ chỉ tiêu</dt><dd className="m-0 mt-1">{lifecycle}</dd></div>
                  <div><dt className="text-muted">Bắt đầu / Kết thúc chỉ tiêu</dt><dd className="m-0 mt-1 tabular-nums">{timestamp(item.commitmentStartedAt)} / {timestamp(item.commitmentEndsAt)}</dd></div>
                </>}
              </dl>
            </article>
          </Modal>
        );
      })()}

      {/* 5. Product Quick View Modal */}
      {previewProduct && (
        <Modal
          isOpen
          title="Chi tiết Sản phẩm Thỏa thuận"
          onClose={() => setPreviewProduct(null)}
        >
          <div className="space-y-4 text-xs text-[#1A1612]">
            <div className="flex flex-col sm:flex-row gap-4 items-center sm:items-start">
              <img
                src={getSafeProductImageUrl(
                  previewProduct.imageUrl,
                  previewProduct.title,
                  previewProduct.categoryName
                )}
                alt={previewProduct.title}
                onError={handleProductImageError}
                className="w-36 h-36 rounded-lg object-cover border border-[#EAE4D7] shrink-0 bg-[#FAF8F5] shadow-2xs"
              />

              <div className="space-y-2 flex-1 w-full">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#F3EFE6] text-[#7D715E] border border-[#EAE4D7]">
                    {previewProduct.categoryName || "Mỹ phẩm & Chăm sóc"}
                  </span>
                  {previewProduct.sku && (
                    <span className="text-[10px] text-[#7D715E] font-mono">
                      SKU: {previewProduct.sku}
                    </span>
                  )}
                </div>

                <h3 className="text-sm font-bold text-[#1A1612] leading-snug">
                  {previewProduct.title}
                </h3>

                {previewProduct.storeName && (
                  <p className="text-[11px] text-[#7D715E]">
                    Gian hàng: <strong className="text-[#1A1612]">{previewProduct.storeName}</strong>
                  </p>
                )}

                {/* Price Grid */}
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="p-2.5 rounded-lg bg-[#FAF8F5] border border-[#EAE4D7]">
                    <span className="text-[10px] text-[#7D715E] block font-medium">Giá bán lẻ</span>
                    <strong className="text-sm font-bold text-[#B88E4F] tabular-nums">
                      {formatMoney(previewProduct.price)}
                    </strong>
                  </div>

                  <div className="p-2.5 rounded-lg bg-[#FAF8F5] border border-[#EAE4D7]">
                    <span className="text-[10px] text-[#7D715E] block font-medium">Giá sàn bảo vệ</span>
                    <strong className="text-sm font-bold text-[#1A1612] tabular-nums">
                      {previewProduct.floorPrice ? formatMoney(previewProduct.floorPrice) : "Chưa thiết lập"}
                    </strong>
                  </div>
                </div>

                {/* Additional Specs */}
                <div className="flex items-center gap-3 pt-1 text-[11px] text-[#7D715E]">
                  <div>
                    Tồn kho: <strong className="text-[#1A1612]">{previewProduct.stockQuantity || 0}</strong>
                  </div>
                  <span>•</span>
                  <div>
                    Xuất xứ: <strong className="text-[#1A1612]">{previewProduct.origin || "Chính hãng"}</strong>
                  </div>
                  <span>•</span>
                  <div>
                    Mẫu thử: <strong className="text-[#1A1612]">{previewProduct.sampleEnabled ? "Có" : "Không"}</strong>
                  </div>
                </div>
              </div>
            </div>

            {/* Description / Content snippet */}
            {previewProduct.description && (
              <div className="p-3 rounded-lg bg-[#FAF8F5] border border-[#EAE4D7] space-y-1">
                <span className="text-[10px] font-bold text-[#7D715E] uppercase tracking-wider block">
                  Thông tin sản phẩm:
                </span>
                <p className="text-[11px] text-[#1A1612] leading-relaxed line-clamp-3">
                  {previewProduct.description.replace(/<[^>]*>/g, "")}
                </p>
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-[#EAE4D7]">
              <button
                type="button"
                onClick={() => setPreviewProduct(null)}
                className="px-4 py-1.5 rounded-lg bg-[#C59B58] text-white font-semibold text-xs hover:bg-[#B88E4F] transition cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </Modal>
      )}

      {selected && <DealExceptionDecisionModal proposal={selected} approve={approve} busy={busy}
        note={note} error={error} onNoteChange={setNote} onClose={() => setSelected(null)} onSubmit={handleDecisionSubmit} />}

      {showPolicyModal && (
        <Modal isOpen title="Tiêu chí xét duyệt" icon={<ClipboardList size={19}/>} maxWidth="3xl" className="deal-rules-dialog max-w-[720px]!" bodyClassName="!p-4 sm:!p-5" stickyHeader
          onClose={() => setShowPolicyModal(false)}
          footer={<div className="flex justify-end"><button type="button" onClick={() => setShowPolicyModal(false)} className="h-10 rounded-lg border border-brand-strong bg-brand px-5 text-sm font-semibold text-brand-dark">Đã hiểu</button></div>}
        >
          <div className="deal-rules">
            <h4><ShieldCheck size={17}/>Thẩm quyền phê duyệt</h4>
            <p><b>Shop &amp; Vận hành tự duyệt</b> đến ngưỡng quy định của ngành. Trên ngưỡng này, <b>Quản trị hệ thống (Admin)</b> xét duyệt cho CTV quan trọng trong phạm vi trần tối đa của ngành.</p>
            {rules.isLoading ? <p role="status">Đang tải quy định…</p> : rules.isError ?
              <button type="button" className="underline" onClick={()=>void rules.refetch()}>Không tải được quy định. Thử lại</button> :
              <table aria-label="Ngưỡng thù lao hiện hành theo ngành">
                <thead><tr><th scope="col">Ngành hàng</th><th scope="col">Shop &amp; Vận hành tự duyệt</th><th scope="col">Trần Admin duyệt</th></tr></thead>
                <tbody>{rules.data?.map(row=>{
                  const policy = row.current ?? row.baseline;
                  return <tr key={row.code}>
                    <th scope="row">{row.name}</th>
                    <td>{policy ? '≤ ' + numberFormat.format(policy.shopApprovalMaxRate) + '%' : '—'}</td>
                    <td>{policy ? numberFormat.format(policy.adminCeilingRate) + '%' : '—'}</td>
                  </tr>;
                })}</tbody>
              </table>}
            <div className="deal-rule-notes">
              <section>
                <h4><Target size={17}/>Chỉ tiêu và đối soát</h4>
                <p>Kiểm tra số đơn hoặc doanh thu cam kết. Thù lao tiêu chuẩn được mở khóa sau <b>14 ngày</b> nếu đủ điều kiện đối soát. Phần chênh lệch thỏa thuận cần đạt thêm chỉ tiêu.</p>
              </section>
              <section>
                <h4><ClipboardList size={17}/>Lưu vết xét duyệt</h4>
                <p>Khi duyệt hoặc từ chối, nhập lý do ít nhất <b>10 ký tự</b>. Hệ thống lưu người xét duyệt, thời gian, quyết định và lý do.</p>
              </section>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}
