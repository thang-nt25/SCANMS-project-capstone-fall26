import { useDialogFocus } from '@/hooks/useDialogFocus';
import { LockKeyhole } from 'lucide-react';
import { OversightMetrics, OversightPager } from '@/pages/admin/OversightLayout';
import { ChartColumn, CirclePlay } from 'lucide-react';
import { createPortal } from 'react-dom';
import { History, ShieldCheck } from 'lucide-react';
import { MarketingHistory } from '@/pages/admin/MarketingHistory';
import { useStoreEntryPolicy } from '../../services/product-entry-policy.service';
import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { ArrowRight, Check, Clock3, Copy, Eye, Search, ShieldAlert, Store, Tag, UserRound, X, ChevronLeft, ChevronRight } from "lucide-react";
import api from "@/services/api";
import { CustomSelect } from "@/components/ui/CustomSelect";
import { authService } from "@/services/auth.service";
import {
  couponService,
  type CouponItem,
  type CouponStatus,
  type ApproveCouponPayload,
} from "@/services/coupon.service";
import { formatMoney } from "@/utils/marketplace.utils";
import { couponDetailsQuery, CouponOversightDetails, couponDate, couponExpiry, couponLimit, couponScope } from "./CouponOversightDetails";

const labels: Record<string, string> = {
  PENDING_APPROVAL: "Chờ Cửa hàng thiết lập",
  PENDING_ADMIN_APPROVAL: "Chờ duyệt mã",
  PENDING_BLOCK_APPROVAL: "Chờ duyệt ngừng mã",
  ACTIVE: "Đang áp dụng",
  PAUSED: "Tạm dừng",
  BLOCKED: "Đã khóa",
  EXPIRED: "Hết hạn",
  REJECTED: "Đã từ chối",
  DELETED: "Đã xóa",
};
const unwrap = (response: any) =>
  response?.data?.data ?? response?.data ?? response;
const button =
  "rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] px-4 py-2 text-sm text-[#231D15] disabled:opacity-50";
const input =
  "w-full rounded-xl border border-[#EAE4D7] bg-white px-3 py-2 text-sm text-[#1A1612]";
type Action = {
  item: CouponItem;
  kind: "APPROVE" | "POLICY" | "REJECT" | "BLOCK" | "UNBLOCK" | "DETAIL" | "ADMIN_APPROVE" | "ADMIN_REJECT" | "REVIEW_BLOCK" | "POLICY_APPROVE" | "POLICY_REJECT";
};

function isClientError(error: unknown) {
  const status = (error as { status?: number } | null)?.status;
  return status != null && status >= 400 && status < 500;
}

// Older servers return only rows and pagination. Never infer global totals from a filtered page.
async function loadLegacyMetrics({ signal }: { signal: AbortSignal }) {
  const stores = new Map<string, { id: string; name: string }>();
  const seen = new Set<string>();
  const now = Date.now();
  let active = 0, pending = 0, uses = 0;
  for (let page = 1; ; page++) {
    signal.throwIfAborted();
    const result = await couponService.getAdminCoupons({ page, limit: 100 });
    if (result.summary) return result.summary;
    for (const item of result.data as CouponItem[]) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      if (item.store) stores.set(item.store.id, item.store);
      uses += Number(item.usageCount ?? 0);
      if (item.status === 'ACTIVE' && (!item.startsAt || Date.parse(item.startsAt) <= now)
        && (!item.expiresAt || Date.parse(item.expiresAt) > now)) active++;
      if (item.pendingPolicy || item.status === 'PENDING_ADMIN_APPROVAL' || item.status === 'PENDING_BLOCK_APPROVAL') pending++;
    }
    if (!result.data.length || !(page < result.meta.totalPages)) break;
  }
  return { active, pending, uses, total: seen.size, stores: [...stores.values()] };
}

/** Shared KOL-only oversight. Generic retail issuance and platform subsidy screens are retired. */
export function KolCouponManagement({ shop, actions }: { shop: boolean; actions?: HTMLElement | null }) {
  const [filterStore,setFilterStore] = useState('');
  const [history, setHistory] = useState(false);
  const queryClient = useQueryClient();
  const prepareDetails = (item: CouponItem) => void queryClient.prefetchQuery(couponDetailsQuery(item, shop));
  const user = authService.getCurrentUser();
  const manager = !shop && user?.role === "SYSTEM_MANAGER";
  const [params, setParams] = useSearchParams();
  const [page, setPage] = useState(1),
    [status, setStatus] = useState(""),
    [search, setSearch] = useState("");
  const [action, setAction] = useState<Action | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const { dialog } = useDialogFocus(action?.kind === "DETAIL", () => setAction(null));
  const lock = useRef(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const stores = useQuery({
    queryKey: [user?.id, "coupon-managed-stores"],
    enabled: shop,
    queryFn: async () => {
      const actor = unwrap(await api.get("/auth/me"));
      const result: { id: string; name: string }[] = Array.isArray(actor.stores)
        ? actor.stores
        : [];
      if (actor.storeId && !result.some((row) => row.id === actor.storeId))
        result.push({ id: actor.storeId, name: "Gian hàng được phân công" });
      return result;
    },
  });
  const requestedStore = params.get("storeId");
  const storeId =
    stores.data?.find((row) => row.id === requestedStore)?.id ||
    stores.data?.[0]?.id;
  const {data:industryPolicy}=useStoreEntryPolicy(action?.item.storeId??storeId,!!action);
  const voucherMax=industryPolicy?.pricing.voucherPercent??0;
  const list = useQuery({
    queryKey: [user?.id, "kol-coupons", storeId, shop, page, status, search, filterStore],
    enabled: shop ? Boolean(storeId) : actions !== null,
    retry: (count, error) => !isClientError(error) && count < 2,
    refetchInterval: query => busy || isClientError(query.state.error) ? false : 5_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: "always",
    refetchOnReconnect: "always",
    queryFn: () =>
      shop
        ? couponService.getStoreCoupons(storeId!, {
            page,
            limit: 10,
            status: (status || undefined) as CouponStatus | undefined,
            search,
          })
        : couponService.getAdminCoupons({
            page, storeId: filterStore || undefined,
            limit: 10,
            status: (status === "POLICY_PENDING" ? undefined : status || undefined) as CouponStatus | undefined,
            pendingPolicy: status === "POLICY_PENDING" ? "true" : undefined,
            search,
          }),
  });
  const needsMetrics = !shop && actions !== null && list.isSuccess && !list.data?.summary;
  const legacyMetrics = useQuery({
    queryKey: [user?.id, 'kol-coupons-legacy-metrics'],
    enabled: needsMetrics,
    queryFn: loadLegacyMetrics,
    staleTime: 60_000,
    retry: false,
    refetchInterval: query => busy || query.state.error ? false : 60_000,
  });
  const summary = list.data?.summary ?? legacyMetrics.data;
  const refreshCoupons = async () => {
    const result = await list.refetch();
    if (!shop && result.isSuccess && !result.data?.summary) await legacyMetrics.refetch();
  };

  const rows: CouponItem[] = list.data?.data || [];
  const defaultExpiryLocal = () => {
    const d = new Date(Date.now() + 14 * 86_400_000);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  };
  const [terms, setTerms] = useState({
    discountType: "PERCENTAGE",
    discountValue: "10",
    minimumOrderAmount: "0",
    maximumDiscountAmount: "50000",
    expiresAt: defaultExpiryLocal(),
    reason: "",
  });
  const open = (next: Action) => {
    const item = next.item;
    setError("");
    setAction(next);
    setTerms({
      discountType: item.discountType,
      discountValue: String(Number(item.discountValue) || 10),
      minimumOrderAmount: String(item.minimumOrderAmount ?? 0),
      maximumDiscountAmount: String(item.maximumDiscountAmount ?? 50000),
      expiresAt: item.expiresAt
        ? new Date(
            new Date(item.expiresAt).getTime() -
              new Date(item.expiresAt).getTimezoneOffset() * 60000,
          )
            .toISOString()
            .slice(0, 16)
        : defaultExpiryLocal(),
      reason: "",
    });
  };
  const submit = async () => {
    if (!action || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      const { item, kind } = action;
      if (kind === "APPROVE" || kind === "POLICY") {
        const values = [
          "discountValue",
          "maximumDiscountAmount",
        ] as const;
        for (const field of values)
          if (
            !Number.isFinite(Number(terms[field])) ||
            Number(terms[field]) <= 0
          )
            throw new Error("Nhập đầy đủ mức giảm và trần giảm tối đa hợp lệ.");
        if (!terms.expiresAt || new Date(terms.expiresAt).getTime() <= Date.now())
          throw new Error("Vui lòng chọn ngày hết hạn chiến dịch hợp lệ ở tương lai.");
        if (
          !Number.isFinite(Number(terms.minimumOrderAmount)) ||
          Number(terms.minimumOrderAmount) < 0 ||
          (terms.discountType === "PERCENTAGE" &&
            (Number(terms.discountValue) < 3 || Number(terms.discountValue) > voucherMax))
        )
          throw new Error(`Mức giảm phải từ 3% đến ${voucherMax}% theo ngành.`);
        if (
          terms.discountType === "FIXED_AMOUNT" &&
          (Number(terms.discountValue) < 10000 ||
            Number(terms.minimumOrderAmount) <= 0 ||
            Number(terms.discountValue) / Number(terms.minimumOrderAmount) > voucherMax/100)
        )
          throw new Error(`Mã ưu đãi cố định tối thiểu 10.000₫ và không vượt ${voucherMax}% đơn tối thiểu.`);
        const maxDiscount = Number(terms.maximumDiscountAmount);
        const body: ApproveCouponPayload = {
          discountType: terms.discountType as "PERCENTAGE" | "FIXED_AMOUNT",
          discountValue: Number(terms.discountValue),
          minimumOrderAmount: Number(terms.minimumOrderAmount),
          ...(maxDiscount > 0 ? { maximumDiscountAmount: maxDiscount } : {}),
          expiresAt: new Date(terms.expiresAt).toISOString(),
          scopeType: item.scopeType,
          productIds: item.couponProducts?.map((row) => row.product.id),
          categoryNames: item.couponCategories?.map((row) => row.categoryName),
          fundingSource: "SHOP_FUNDED",
          shopFundingRate: 100,
          platformFundingRate: 0,
          stackableWithProductDiscount: Boolean(
            item.stackableWithProductDiscount,
          ),
        };
        if (kind === "APPROVE")
          await couponService.approveCoupon(item.storeId, item.id, body);
        else await couponService.updatePolicy(item.storeId, item.id, body);
      } else if (kind === "ADMIN_APPROVE") {
        await couponService.adminApproveException(item.id, true);
      } else if (kind === "POLICY_APPROVE" || kind === "POLICY_REJECT") {
        await couponService.reviewCouponPolicy(item.storeId, item.id, kind === "POLICY_APPROVE");
      } else if (kind === "UNBLOCK")
        await couponService.adminUnblockCoupon(item.id);
      else {
        if (terms.reason.trim().length < 5)
          throw new Error("Nhập lý do ít nhất 5 ký tự.");
        if (kind === "ADMIN_REJECT") {
          await couponService.adminApproveException(item.id, false, terms.reason.trim());
        } else if (kind === "REJECT")
          await couponService.rejectCoupon(
            item.storeId,
            item.id,
            terms.reason.trim(),
          );
        else if (shop)
          await couponService.blockCoupon(
            item.storeId,
            item.id,
            terms.reason.trim(),
          );
        else await couponService.adminBlockCoupon(item.id, terms.reason.trim());
      }
      setAction(null);
      await refreshCoupons();
    } catch (caught: any) {
      setError(
        caught?.response?.data?.message ||
          caught.message ||
          "Chưa cập nhật được mã.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  const submitReviewBlock = async (approve: boolean) => {
    if (!action || action.kind !== "REVIEW_BLOCK" || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await couponService.reviewBlockRequest(
        action.item.id,
        approve,
        terms.reason.trim() || undefined,
      );
      setAction(null);
      await refreshCoupons();
    } catch (caught: any) {
      setError(
        caught?.response?.data?.message ||
          caught.message ||
          "Không thể xử lý yêu cầu ngừng mã.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  const editing = action?.kind === "APPROVE" || action?.kind === "POLICY";
  const unlimited = shop ? 'Không giới hạn' : <span title="Không giới hạn" aria-label="Không giới hạn" role="img">∞</span>;
  const controls = (item:CouponItem) => <>
              {shop && item.status === "PENDING_APPROVAL" && (
                <>
                  <button
                    type="button"
                    className={button}
                    onClick={() => open({ item, kind: "APPROVE" })}
                  >
                    Duyệt đề xuất
                  </button>
                  <button
                    type="button"
                    className={button}
                    onClick={() => open({ item, kind: "REJECT" })}
                  >
                    Từ chối
                  </button>
                </>
              )}
              {shop && ["ACTIVE", "PAUSED"].includes(item.status) && (
                <button
                  type="button"
                  className={button}
                  onClick={() => open({ item, kind: "POLICY" })}
                >
                  Sửa chính sách mã CTV
                </button>
              )}
              {["ACTIVE", "PAUSED"].includes(item.status) && (
                <button
                  type="button"
                  className={button + " coupon-block-action"}
                  onClick={() => open({ item, kind: "BLOCK" })}
                >
                  {action?.kind === "DETAIL" && <LockKeyhole size={15}/>} Khóa mã
                </button>
              )}
              {manager && item.status === "PENDING_ADMIN_APPROVAL" && (
                <>
                  <button
                    type="button"
                    className={button + " coupon-approve-action"}
                    onClick={() => open({ item, kind: "ADMIN_APPROVE" })}
                  >
                    <Check size={15} aria-hidden="true"/> Duyệt mã
                  </button>
                  <button
                    type="button"
                    className={button + " coupon-reject-action"}
                    onClick={() => open({ item, kind: "ADMIN_REJECT" })}
                  >
                    <X size={15} aria-hidden="true"/> Từ chối
                  </button>
                </>
              )}
              {shop && item.pendingPolicy && <span className="text-xs text-[#79592C]">Chỉnh sửa chờ duyệt</span>}
              {manager && item.pendingPolicy && <>
                {["ACTIVE", "PAUSED"].includes(item.status) && <button type="button" className={button} onClick={() => open({ item, kind: "POLICY_APPROVE" })}>Duyệt chỉnh sửa</button>}
                <button type="button" className={button} onClick={() => open({ item, kind: "POLICY_REJECT" })}>Từ chối chỉnh sửa</button>
              </>}
              {manager && item.status === "PENDING_BLOCK_APPROVAL" && (
                <button
                  type="button"
                  className={button + " coupon-review-action"}
                  onClick={() => open({ item, kind: "REVIEW_BLOCK" })}
                >
                  Xét yêu cầu hủy <ArrowRight size={14} aria-hidden="true"/>
                </button>
              )}
              {!shop && item.status === "BLOCKED" && (
                <button
                  type="button"
                  className={button}
                  onClick={() => open({ item, kind: "UNBLOCK" })}
                >
                  Mở khóa
                </button>
              )}
  </>;

  return (
    <section aria-label="Quản lý mã ưu đãi CTV" className="space-y-5 text-[#1A1612]">
      {actions && createPortal(<>
        <button type="button" onClick={() => setHistory(true)}><History/>Lịch sử duyệt</button>
        <button type="button" aria-pressed={status === 'PENDING_BLOCK_APPROVAL'} onClick={() => {
          setStatus(status === 'PENDING_BLOCK_APPROVAL' ? '' : 'PENDING_BLOCK_APPROVAL');
          setSearch(''); setFilterStore(''); setPage(1);
        }}><ShieldCheck/>Duyệt ngừng mã</button>
      </>, actions)}
      {needsMetrics && legacyMetrics.isError && <button onClick={() => void legacyMetrics.refetch()}>Chưa tải được thống kê. Thử lại</button>}
      {history && actions && <MarketingHistory scope="coupons" onClose={() => setHistory(false)}/>}
      {!shop && <OversightMetrics busy={!summary} items={[
        ['Tổng mã',summary?.total,Tag,'Mã độc quyền của CTV'],
        ['Đang áp dụng',summary?.active,CirclePlay,'Còn hiệu lực'],
        ['Chờ duyệt',summary?.pending,Clock3,'Cấp, sửa hoặc ngừng mã'],
        ['Lượt sử dụng',summary?.uses,ChartColumn,'Trên các đơn đã ghi nhận'],
      ]}/>}
      <section aria-label="Bộ lọc mã ưu đãi CTV" className={`kol-coupon-filters coupon-filter-toolbar grid w-full grid-cols-1 items-stretch gap-3 rounded-2xl border border-[#EAE4D7] bg-white p-3 ${shop ? 'sm:grid-cols-3' : 'sm:grid-cols-[minmax(0,1fr)_275px]'}`}>
        {!shop && <h2>Danh sách mã ưu đãi</h2>}
        {shop && (
          <select
            aria-label="Gian hàng phụ trách"
            className={input + " h-11 min-w-0"}
            value={storeId || ""}
            onChange={(event) => {
              setParams({ storeId: event.target.value });
              setPage(1);
            }}
          >
            {stores.data?.map((row) => (
              <option key={row.id} value={row.id}>
                {row.name}
              </option>
            ))}
          </select>
        )}
        <div className="relative min-w-0">
        <Search size={16} aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7D715E]"/>
        <input
          aria-label="Tìm mã CTV"
          className={input + " coupon-search-input h-[52px] min-w-0 !pl-10 outline-none focus:border-[#C59B58] focus:ring-2 focus:ring-[#FBF5EB]"}
          placeholder="Tìm mã, CTV, cửa hàng…"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
        </div>
        {!shop && <CustomSelect id="marketing-store" placeholder="Tất cả cửa hàng" allowClear={false} compact value={filterStore}
          options={[{value:'',label:'Tất cả cửa hàng'},...(summary?.stores ?? []).map((store:{id:string;name:string})=>({value:store.id,label:store.name}))]}
          onChange={value=>{setFilterStore(value);setPage(1)}}/>}
        <CustomSelect
          id="kol-coupon-status-filter"
          value={status}
          onChange={(value) => { setStatus(value); setPage(1); }}
          placeholder={status === "PENDING_BLOCK_APPROVAL" ? labels.PENDING_BLOCK_APPROVAL : "Tất cả trạng thái"}
          options={[
            { value: "", label: "Tất cả trạng thái" },
            ...(manager ? [{ value: "POLICY_PENDING", label: "Chỉnh sửa chờ duyệt" }] : []),
            ...Object.entries(labels)
              .filter(([value]) => shop || !actions || value !== "PENDING_BLOCK_APPROVAL")
              .map(([value, label]) => ({ value, label: shop && value === "DELETED" ? "Lưu trữ · Đã xóa" : label })),
          ]}
          allowClear={false}
          searchable={false}
          compact
          placement="bottom"
          className="coupon-status-picker"
        />
      </section>
      {(list.error || stores.error) && (
        <p role="alert" className="text-[#DC2626]">
          Không tải được dữ liệu. <button onClick={() => void (stores.error ? stores.refetch() : refreshCoupons())}>Thử lại</button>
        </p>
      )}
      {(list.isLoading || (shop && stores.isLoading)) && (
        <p role="status">Đang tải mã CTV…</p>
      )}
      {list.isSuccess && !rows.length && (
        <p className="rounded-2xl border border-[#EAE4D7] bg-white p-8 text-[#7D715E]">
          Chưa có mã CTV trong danh sách này.
        </p>
      )}
      <section className="kol-coupon-card-grid">
        {!shop && !!rows.length && <div className="marketing-coupon-heading"><span>Mã ưu đãi</span><span>CTV / Cửa hàng</span><span>Mức giảm</span><span>Hiệu lực</span><span>Lượt dùng</span><span>Đã chi</span><span>Trạng thái</span><span>Thao tác</span></div>}
        {rows.map((item) => (
          <article key={item.id} className="kol-coupon-card" data-stop-pending={!shop && item.status === "PENDING_BLOCK_APPROVAL" || undefined}>
            <header className="kol-coupon-card-header">
              <div className="kol-coupon-code"><Tag size={17}/><strong>{item.displayCode}</strong><button type="button" aria-label={`Sao chép mã ${item.displayCode}`} title={copiedId === item.id ? 'Đã sao chép' : 'Sao chép mã'} onClick={() => { void navigator.clipboard.writeText(item.displayCode).then(() => setCopiedId(item.id)).catch(() => setError('Không sao chép được mã.')); }}>{copiedId === item.id ? <Check size={15}/> : <Copy size={15}/>}</button></div>
              <div className={shop ? "contents" : "coupon-state-stack"}>
              {!shop && item.pendingPolicy && item.status === "ACTIVE" ? <span className="kol-coupon-status" title="Đang áp dụng · Chỉnh sửa chờ duyệt">Chờ chỉnh sửa</span> :
              <span className={`kol-coupon-status status-${item.status.toLowerCase()}`}>{!shop && item.status === "PENDING_BLOCK_APPROVAL" ? <><Clock3 size={14}/>Chờ ngừng mã</> : labels[item.status] || item.status}</span>}
              </div>
            </header>
            <div className="kol-coupon-owner">
              {!shop && <span className="coupon-initial" aria-hidden="true">{item.collaborator?.fullName?.trim().charAt(0).toUpperCase() || '–'}
                {item.collaborator?.collaboratorProfile?.avatarUrl && <img alt="" src={item.collaborator.collaboratorProfile.avatarUrl} onError={e=>{e.currentTarget.hidden=true}}/>}
              </span>}
              <strong>{item.collaborator?.fullName || 'Chưa có thông tin CTV'}</strong>
              {!shop && <span><Store size={13} aria-hidden="true"/>{item.store?.name || 'Chưa có thông tin cửa hàng'}</span>}
            </div>
            {!shop && item.status==='PENDING_APPROVAL' && <p className="coupon-pending-shop">Cửa hàng thiết lập mức giảm và điều kiện, sau đó chuyển Quản lý vận hành duyệt mã.</p>}
            {shop && item.status === "PENDING_BLOCK_APPROVAL" && (
              <details className="coupon-card-request">
                <summary><Clock3 size={14} aria-hidden="true"/><span>Đang chờ duyệt hủy</span><ChevronRight size={14} aria-hidden="true"/></summary>
                <p>{item.blockedReason || "Chưa có lý do"}</p>
              </details>
            )}
            <dl className="kol-coupon-terms">
              <div><dt>Mức giảm</dt><dd>{item.discountType === 'PERCENTAGE' ? `${Number(item.discountValue)}%` : formatMoney(Number(item.discountValue))}</dd></div>
              <div><dt>Đơn tối thiểu</dt><dd>{Number(item.minimumOrderAmount ?? 0) === 0 ? 'Không yêu cầu' : formatMoney(Number(item.minimumOrderAmount))}</dd></div>
              <div><dt>{shop ? 'Hết hạn' : 'Giảm tối đa'}</dt><dd>{shop ? couponExpiry(item) : couponLimit(item.maximumDiscountAmount)}</dd></div>
            </dl>
            {shop ? <p className="kol-coupon-start">Bắt đầu: {couponDate(item.startsAt, 'Không ấn định')} · Giảm tối đa: {couponLimit(item.maximumDiscountAmount)}</p> : (
              <dl className="coupon-validity">
                <div><dt>Bắt đầu</dt><dd>{couponDate(item.startsAt, 'Không ấn định')}</dd></div>
                <div><dt>Hết hạn</dt><dd>{couponExpiry(item)}</dd></div>
              </dl>
            )}
            <dl className="kol-coupon-stats">
              <div><dt>Lượt sử dụng</dt><dd>{item.usageCount} <span>/ {item.usageLimitTotal ?? unlimited}</span></dd>{item.usageLimitTotal != null && <small>Còn {Math.max(0, item.usageLimitTotal - item.usageCount)} lượt</small>}</div>
              <div><dt>Ngân sách đã dùng</dt><dd>{formatMoney(Number(item.budgetUsed))} <span>/ {item.budgetTotal == null ? unlimited : couponLimit(item.budgetTotal)}</span></dd>{item.budgetTotal != null && <small>Còn {formatMoney(Math.max(0, Number(item.budgetTotal) - Number(item.budgetUsed)))}</small>}</div>
            </dl>
            <div className={`kol-coupon-card-actions${manager && item.status === "PENDING_ADMIN_APPROVAL" ? " coupon-approval-actions" : ""}`}>
              <button
                type="button"
                className={button + " coupon-detail-action"}
                onPointerEnter={() => prepareDetails(item)}
                onFocus={() => prepareDetails(item)}
                onClick={() => open({ item, kind: "DETAIL" })}
              >
                {shop ? <><Eye size={14}/> Xem chi tiết</> : <>{manager && item.status === "PENDING_BLOCK_APPROVAL" ? "Xem xét" : "Chi tiết"} <ChevronRight size={14}/></>}
              </button>
              {shop && controls(item)}
            </div>
          </article>
        ))}
      </section>
      {!shop ? <OversightPager showRange={false} size={10} page={page} total={list.data?.meta?.total ?? 0} onChange={setPage}/> : <nav className="kol-coupon-pagination" aria-label="Phân trang mã ưu đãi">
        <span className="coupon-page-count">{list.data?.meta?.total ? `${(page-1)*10+1}–${(page-1)*10+rows.length} / ${list.data.meta.total} mã` : `${rows.length} mã`}<small>10 mã mỗi trang</small></span>
        <div className="coupon-page-controls">
        <button
          type="button"
          className={button}
          disabled={page <= 1 || list.isFetching}
          onClick={() => setPage(page - 1)}
        >
          <ChevronLeft size={15}/>Trước
        </button>
        <span className="coupon-current-page">
          Trang {page} / {Math.max(1, list.data?.meta?.totalPages || 1)}
        </span>
        <button
          type="button"
          className={button}
          disabled={
            page >= (list.data?.meta?.totalPages || 1) || list.isFetching
          }
          onClick={() => setPage(page + 1)}
        >
          Sau<ChevronRight size={15}/>
        </button>
        </div>
      </nav>}
      {error && !action && (
        <p role="alert" className="text-[#DC2626]">
          {error}
        </p>
      )}
      {action && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 p-4">
          <section
            ref={action.kind === "DETAIL" ? dialog : undefined}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-labelledby="kol-coupon-dialog"
            className={`coupon-action-dialog max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white ${action.kind === "DETAIL" ? "coupon-inspection-dialog" : action.kind === "REVIEW_BLOCK" ? "coupon-cancel-dialog" : ["ADMIN_APPROVE", "POLICY_APPROVE", "POLICY_REJECT"].includes(action.kind) ? "coupon-confirm-dialog" : ""}`}
          >
            <header className="mb-4 flex items-center justify-between">
              {action.kind === "REVIEW_BLOCK" ? (
                <div className="coupon-cancel-title">
                  <span className="coupon-oversight-icon"><ShieldAlert size={20} aria-hidden="true"/></span>
                  <div className="min-w-0">
                    <h2 id="kol-coupon-dialog">Xét yêu cầu hủy mã</h2>
                    <span>Chờ Quản lý vận hành quyết định</span>
                  </div>
                </div>
              ) : action.kind === "DETAIL" ? <div className="coupon-inspection-title">
                <span className="coupon-oversight-icon"><Tag size={22} aria-hidden="true"/></span>
                <h2 id="kol-coupon-dialog">Chi tiết mã ưu đãi CTV</h2>
                <span className="coupon-inspection-status">{labels[action.item.status] || action.item.status}</span>
              </div> : ["ADMIN_APPROVE", "POLICY_APPROVE", "POLICY_REJECT"].includes(action.kind) ? <div className="coupon-confirm-title">
                <span><Tag size={23} aria-hidden="true"/></span>
                <div><h2 id="kol-coupon-dialog">{action.kind === "ADMIN_APPROVE" ? "Duyệt mã ưu đãi CTV" : action.kind === "POLICY_REJECT" ? "Từ chối điều chỉnh mã" : "Duyệt điều chỉnh mã"}</h2><p>{action.item.displayCode}</p></div>
              </div> : <h2 id="kol-coupon-dialog" className="font-bold">
                Xác nhận cập nhật mã{" "}
                · {action.item.displayCode}
              </h2>}
              <button
                type="button"
                aria-label="Đóng"
                disabled={busy}
                onClick={() => setAction(null)}
              >
                <X />
              </button>
            </header>
            {action.kind === "DETAIL" ? (
              <><CouponOversightDetails key={action.item.id} item={action.item} shop={shop}/>
              <div className="kol-coupon-card-actions">
                {!shop && controls(action.item)}
                {shop && <button type="button" className="coupon-close" onClick={() => setAction(null)}>Đóng</button>}
              </div></>
            ) : action.kind === "REVIEW_BLOCK" ? (
              <>
                <div className="coupon-cancel-body">
                  <section className="coupon-cancel-summary" aria-label="Thông tin mã yêu cầu hủy">
                    <div className="coupon-cancel-code">
                      <Tag size={17} aria-hidden="true"/>
                      <strong>{action.item.displayCode}</strong>
                      <span>Chờ duyệt hủy</span>
                    </div>
                    <dl className="coupon-cancel-parties">
                      <div><span className="coupon-party-icon"><Store size={17} aria-hidden="true"/></span><div><dt>Cửa hàng</dt><dd>{action.item.store?.name || "—"}</dd></div></div>
                      <div><span className="coupon-party-icon"><UserRound size={17} aria-hidden="true"/></span><div><dt>Cộng tác viên</dt><dd>{action.item.collaborator?.fullName || "—"}</dd></div></div>
                    </dl>
                    <dl className="coupon-cancel-terms">
                      <div><dt>Mức giảm</dt><dd>{action.item.discountType === "PERCENTAGE" ? `${Number(action.item.discountValue)}%` : formatMoney(Number(action.item.discountValue))}</dd></div>
                      <div><dt>Giảm tối đa</dt><dd>{couponLimit(action.item.maximumDiscountAmount)}</dd></div>
                      <div><dt>Đơn tối thiểu</dt><dd>{Number(action.item.minimumOrderAmount ?? 0) === 0 ? "Không yêu cầu" : formatMoney(Number(action.item.minimumOrderAmount))}</dd></div>
                      <div><dt>Đã dùng</dt><dd>{action.item.usageCount} lượt</dd></div>
                      <div><dt>Hết hạn</dt><dd>{couponExpiry(action.item)}</dd></div>
                    </dl>
                  </section>
                  <div className="coupon-cancel-notice">
                    <div className="min-w-0">
                      <strong><ShieldAlert size={15} aria-hidden="true"/> Lý do yêu cầu hủy</strong>
                      <p>{action.item.blockedReason || "Chưa có lý do"}</p>
                    </div>
                  </div>
                  <label className="coupon-cancel-feedback">
                    <span>Phản hồi cho Cửa hàng và CTV <small>Tùy chọn</small></span>
                    <textarea
                      rows={3}
                      className={input}
                      disabled={busy}
                      placeholder="Nhập phản hồi…"
                      value={terms.reason}
                      onChange={(event) =>
                        setTerms({ ...terms, reason: event.target.value })
                      }
                    />
                  </label>
                  {error && (
                    <p role="alert" className="text-sm text-[#DC2626]">
                      {error}
                    </p>
                  )}
                </div>
                <div className="coupon-cancel-actions">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void submitReviewBlock(false)}
                    className={button}
                  >
                    <X size={16} aria-hidden="true"/> Từ chối hủy
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void submitReviewBlock(true)}
                    className={button + " coupon-review-action"}
                  >
                    <Check size={16} aria-hidden="true"/> Duyệt hủy mã
                  </button>
                  {busy && <span role="status" className="sr-only">Đang xử lý…</span>}
                </div>
              </>
            ) : (
              <form
                className="space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void submit();
                }}
              >
                {editing ? (
                  <>
                    <label className="block text-sm">
                      Hình thức giảm
                      <select
                        className={input}
                        disabled={busy}
                        value={terms.discountType}
                        onChange={(event) =>
                          setTerms({
                            ...terms,
                            discountType: event.target.value,
                          })
                        }
                      >
                        <option value="PERCENTAGE">Phần trăm</option>
                        <option value="FIXED_AMOUNT">Số tiền VNĐ</option>
                      </select>
                    </label>
                    {(
                      [
                        ["discountValue", "Mức giảm (% hoặc ₫)"],
                        ["minimumOrderAmount", "Đơn tối thiểu (₫)"],
                        ["maximumDiscountAmount", "Giảm tối đa / đơn (₫)"],
                      ] as const
                    ).map(([field, label]) => (
                      <label key={field} className="block text-sm">
                        {label}
                        <input
                          required
                          type="number"
                          min={field === "minimumOrderAmount" ? 0 : 1}
                          className={input}
                          disabled={busy}
                          value={terms[field]}
                          onChange={(event) =>
                            setTerms({ ...terms, [field]: event.target.value })
                          }
                        />
                      </label>
                    ))}
                    <label className="block text-sm">
                      Ngày hết hạn chiến dịch *
                      <input
                        required
                        type="datetime-local"
                        className={input}
                        disabled={busy}
                        value={terms.expiresAt}
                        onChange={(event) =>
                          setTerms({ ...terms, expiresAt: event.target.value })
                        }
                      />
                    </label>
                    <p className="text-xs text-[#7D715E]">Mã hoạt động không giới hạn số lượt trong suốt thời hạn hiệu lực (trừ doanh thu đơn hàng, bảo vệ bằng trần giảm tối đa/đơn).</p>
                  </>
                ) : (
                  action.kind !== "UNBLOCK" && action.kind !== "ADMIN_APPROVE" &&
                  action.kind !== "POLICY_APPROVE" && action.kind !== "POLICY_REJECT" && (
                    <label className="block text-sm">
                      Lý do
                      <textarea
                        minLength={5}
                        required
                        className={input}
                        disabled={busy}
                        value={terms.reason}
                        onChange={(event) =>
                          setTerms({ ...terms, reason: event.target.value })
                        }
                      />
                    </label>
                  )
                )}
                {["ADMIN_APPROVE", "POLICY_APPROVE", "POLICY_REJECT"].includes(action.kind) && (() => {
                  const change = action.kind === "ADMIN_APPROVE" ? undefined : action.item.pendingPolicy;
                  const rate = change?.discountValue ?? action.item.discountValue;
                  const type = change?.discountType ?? action.item.discountType;
                  const cap = change?.maximumDiscountAmount ?? action.item.maximumDiscountAmount;
                  const floor = change?.minimumOrderAmount ?? action.item.minimumOrderAmount;
                  const expiry = change?.expiresAt ?? action.item.expiresAt;
                  return <div className="coupon-confirm-content">
                    <dl className="coupon-confirm-parties">
                      <div><dt><UserRound size={15} aria-hidden="true"/> Cộng tác viên</dt><dd>{action.item.collaborator?.fullName || "Chưa có thông tin"}</dd></div>
                      <div><dt><Store size={15} aria-hidden="true"/> Cửa hàng</dt><dd>{action.item.store?.name || "Chưa có thông tin"}</dd></div>
                    </dl>
                    <h3>Điều kiện áp dụng</h3>
                    <dl className="coupon-confirm-terms">
                    <div><dt>Mức giảm</dt><dd>{type === "PERCENTAGE" ? `${rate}%` : formatMoney(Number(rate))}</dd></div>
                    <div><dt>Giảm tối đa / đơn</dt><dd>{couponLimit(cap)}</dd></div>
                    <div><dt>Đơn tối thiểu</dt><dd>{Number(floor || 0) > 0 ? formatMoney(Number(floor)) : "Không yêu cầu"}</dd></div>
                    <div><dt>Phạm vi</dt><dd>{couponScope[action.item.scopeType] || "Theo thỏa thuận"}</dd></div>
                    <div><dt>Bắt đầu</dt><dd>{action.item.startsAt ? new Date(action.item.startsAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "Không ấn định"}</dd></div>
                    <div><dt>Hạn dùng</dt><dd>{expiry ? new Date(expiry).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "Không giới hạn"}</dd></div>
                    </dl>
                    <p className="coupon-confirm-note">Giờ Việt Nam · Cửa hàng chịu chi phí ưu đãi · Giá thực thu sau mã và hoa hồng được hệ thống đối chiếu giá sàn trước khi kích hoạt.</p>
                  </div>;
                })()}
                {error && (
                  <p role="alert" className="text-sm text-[#DC2626]">
                    {error}
                  </p>
                )}
                <div className="coupon-confirm-footer">
                {["ADMIN_APPROVE", "POLICY_APPROVE", "POLICY_REJECT"].includes(action.kind) && <button type="button" className={button} disabled={busy} onClick={() => setAction(null)}>Hủy</button>}
                <button
                  type="submit"
                  disabled={busy}
                  className={button + " bg-[#C59B58]"}
                >
                  {busy ? "Đang xử lý…" : action.kind === "ADMIN_APPROVE" ? <><Check size={16} aria-hidden="true"/> Duyệt mã</> : "Xác nhận"}
                </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </section>
  );
}
