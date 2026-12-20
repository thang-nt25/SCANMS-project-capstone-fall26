import './coupon-inspection.css';
import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Package, ShieldAlert, CalendarDays, SlidersHorizontal, History, LayoutList, BadgeCheck, UserRound, Store } from 'lucide-react';
import api from '@/services/api';
import { authService } from '@/services/auth.service';
import type { CouponItem } from '@/services/coupon.service';
import { formatMoney, getSafeProductImageUrl, handleProductImageError } from '@/utils/marketplace.utils';

export const couponDate = (value?: string | null, fallback = 'Không giới hạn') => value ? new Date(value).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : fallback;
export const couponLimit = (value?: number | string | null) => value == null ? 'Không giới hạn' : formatMoney(Number(value));
export const couponExpiry = (coupon: CouponItem) => coupon.expiresAt ? couponDate(coupon.expiresAt) : coupon.status === 'EXPIRED' ? 'Chưa có ngày hết hạn' : 'Không giới hạn';
export const couponScope: Record<string, string> = { STORE_WIDE: 'Toàn cửa hàng', PRODUCTS: 'Sản phẩm chỉ định', CATEGORIES: 'Ngành hàng chỉ định', CAMPAIGN: 'Phạm vi theo thỏa thuận' };
const redemptionLabels: Record<string, string> = { RESERVED: 'Đang giữ lượt', USED: 'Đã sử dụng', CANCELLED: 'Đã hủy', PARTIALLY_REFUNDED: 'Hoàn một phần', REFUNDED: 'Đã hoàn' };
type Oversight = { coupon: CouponItem & { approver?: { fullName: string } | null }; history: { orderId: string; orderCode: string; status: string; discountAmount: string; createdAt: string }[]; meta: { page: number; total: number; totalPages: number } };

export function couponDetailsQuery(item: CouponItem, shop: boolean, page = 1) {
  const user = authService.getCurrentUser();
  return {
    queryKey: [user?.id, 'coupon-oversight', item.id, shop, item.storeId, item.updatedAt, page],
    staleTime: 5000,
    retry: false,
    queryFn: async () => {
      const response = await api.get(shop ? `/stores/${item.storeId}/coupons/${item.id}/oversight` : `/admin/coupons/${item.id}/oversight`, { params: { page }, headers: { 'x-skip-cache': 'true' } });
      const body = response.data ?? response;
      return ((body as { data?: Oversight }).data ?? body) as Oversight;
    },
  };
}

// The oversight endpoint returns 20 uses per request.
const HISTORY_BATCH = 20;
const HISTORY_SIZE = 5;

export function CouponOversightDetails({ item, shop }: { item: CouponItem; shop: boolean }) {
  const [showHistory, setShowHistory] = useState(false);
  const [page, setPage] = useState(1);
  const query = useQuery({
    ...couponDetailsQuery(item, shop, Math.floor((page - 1) * HISTORY_SIZE / HISTORY_BATCH) + 1),
    placeholderData: keepPreviousData,
    refetchInterval: query => query.state.error ? false : 5000,
    refetchIntervalInBackground: false,
  });
  const coupon: Oversight['coupon'] = query.data?.coupon ?? item;
  const start = ((page - 1) * HISTORY_SIZE) % HISTORY_BATCH;
  const history = query.data?.history.slice(start, start + HISTORY_SIZE) ?? [];
  const pages = Math.ceil((query.data?.meta.total ?? 0) / HISTORY_SIZE);
  const meta = query.data?.meta ?? { total: item._count?.redemptions, totalPages: 0 };
  const retry = <p role="alert">Chưa tải được chi tiết. <button type="button" onClick={() => void query.refetch()}>Thử lại</button></p>;
  const products = coupon.couponProducts ?? [];
  const reasons = [
    ['Từ chối', coupon.rejectedReason],
    [coupon.status === 'PENDING_BLOCK_APPROVAL' ? 'Yêu cầu hủy' : 'Khóa mã', coupon.blockedReason],
    ['Xóa mã', coupon.deleteReason],
  ].filter(([, reason]) => Boolean(reason));
  const time = (value?: string | null) => value ? `${couponDate(value)} · ${new Date(value).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' })}` : 'Chưa ghi nhận';
  const discount = coupon.discountType === 'PERCENTAGE'
    ? Number(coupon.discountValue).toLocaleString('vi-VN') + '%'
    : formatMoney(Number(coupon.discountValue));
  const groups = [
    { title: 'Điều kiện áp dụng', Icon: SlidersHorizontal, rows: [
      ['Đơn tối thiểu', Number(coupon.minimumOrderAmount ?? 0) === 0 ? 'Không yêu cầu' : formatMoney(Number(coupon.minimumOrderAmount))],
      ['Giảm tối đa', couponLimit(coupon.maximumDiscountAmount)],
      ['Lượt mỗi khách', coupon.usageLimitPerCustomer ?? 'Không giới hạn'],
      ['Phạm vi', couponScope[coupon.scopeType] ?? 'Chưa xác định'],
    ] },
    { title: 'Thời hạn và hạn mức', Icon: CalendarDays, rows: [
      ['Bắt đầu', coupon.startsAt ? time(coupon.startsAt) : 'Không ấn định'],
      ['Hết hạn', coupon.expiresAt ? time(coupon.expiresAt) : couponExpiry(coupon)],
      ['Lượt đã dùng', coupon.usageLimitTotal == null ? coupon.usageCount + ' · Không giới hạn' : coupon.usageCount + ' / ' + coupon.usageLimitTotal],
      ['Đã chi', formatMoney(Number(coupon.budgetUsed))],
      ['Ngân sách', couponLimit(coupon.budgetTotal)],
      ...(coupon.budgetTotal == null ? [] : [['Còn lại', formatMoney(Math.max(0, Number(coupon.budgetTotal) - Number(coupon.budgetUsed)))]]),
    ] },
  ];
  return <div className="coupon-oversight-details">
    <div className="coupon-identity">
      <div><span>Mã ưu đãi</span><strong>{coupon.displayCode || item.displayCode}</strong></div>
      <div><span>Mức giảm</span><strong>{discount}</strong></div>
      <div><span><UserRound/>KOL</span><strong>{coupon.collaborator?.fullName || 'Chưa có thông tin'}</strong></div>
      <div><span><Store/>Cửa hàng</span><strong>{coupon.store?.name || 'Chưa có thông tin'}</strong></div>
    </div>
    <div className="coupon-views" role="group" aria-label="Nội dung mã ưu đãi">
      <button type="button" aria-pressed={!showHistory} onClick={() => setShowHistory(false)}><LayoutList/>Tổng quan</button>
      <button type="button" aria-pressed={showHistory} onClick={() => setShowHistory(true)}><History/>Lịch sử sử dụng {meta.total != null && <span>{meta.total}</span>}</button>
    </div>
    {!showHistory ? <div className="coupon-view" key="overview">
      <div className="coupon-inspection-columns">
        {groups.map(({title, Icon, rows}) => <section key={title}>
          <h3><Icon/>{title}</h3>
          <dl>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        </section>)}
      </div>
    {coupon.scopeType === 'PRODUCTS' && <section className="coupon-detail-panel">
      <h3><Package size={16} aria-hidden="true"/> Sản phẩm áp dụng {products.length > 0 && <span>{products.length}</span>}</h3>
      {!query.data ? null : products.length ? (
        <ul className="coupon-detail-products">
          {products.map(({ id, product }) => (
            <li key={id}>
              <img src={getSafeProductImageUrl(product.imageUrl)} onError={handleProductImageError} alt="" loading="lazy"/>
              <span>{product.title}</span>
            </li>
          ))}
        </ul>
      ) : <p className="coupon-detail-panel-empty">Chưa có sản phẩm trong hồ sơ.</p>}
    </section>}
    {query.data && coupon.scopeType === 'CATEGORIES' && <section className="coupon-detail-section"><h3>Ngành hàng áp dụng</h3><p>{coupon.couponCategories?.map(row => row.categoryName).join(', ') || 'Chưa có ngành hàng trong hồ sơ.'}</p></section>}
    {coupon.status === 'EXPIRED' && !coupon.expiresAt && <p className="coupon-detail-reasons">Mã đang được ghi nhận hết hạn nhưng hồ sơ chưa có ngày hết hạn. Cần đối soát dữ liệu.</p>}
      <div className="coupon-decision-row">
        {reasons.map(([label, reason]) => <div className="coupon-reason" key={label}>
          <ShieldAlert size={16} aria-hidden="true"/>
          <div><strong>{label === 'Yêu cầu hủy' ? 'Lý do yêu cầu ngừng mã' : 'Lý do ' + label?.toLowerCase()}</strong>
            <p>{reason}</p>
          </div>
        </div>)}
      {query.isError ? retry : query.data && <div className="coupon-approval">
        <BadgeCheck/><strong>Phê duyệt</strong>
        <span>{coupon.approver?.fullName ?? (coupon.approvedBy ? 'Chưa có tên người duyệt' : 'Chưa ghi nhận người duyệt')}</span>
        {coupon.approvedAt && <time>{time(coupon.approvedAt)}</time>}
      </div>}
      </div>
    </div> : <div className="coupon-view coupon-history-view" key="history">
      {query.isError ? retry : query.isPending || query.isPlaceholderData ? <p role="status">Đang tải lịch sử…</p> : history.length ? <table className="coupon-uses" aria-label="Lịch sử sử dụng mã">
        <thead><tr><th>Mã đơn hàng</th><th>Thời gian</th><th>Tiền giảm</th><th>Trạng thái</th></tr></thead>
        <tbody>{history.map(row => <tr key={row.orderId}>
          <th scope="row">{row.orderCode}</th><td>{time(row.createdAt)}</td>
          <td>{formatMoney(Number(row.discountAmount))}</td>
          <td><span>{redemptionLabels[row.status] ?? row.status}</span></td>
        </tr>)}</tbody>
      </table> : <p className="coupon-no-uses">Chưa có lịch sử sử dụng mã.</p>}
      {pages > 1 && <nav className="coupon-history-pagination" aria-label="Trang lịch sử mã"><button type="button" disabled={page <= 1 || query.isFetching} onClick={() => setPage(value => value - 1)}>Trước</button><span>{query.isPlaceholderData ? 'Đang tải…' : page} / {pages}</span><button type="button" disabled={page >= pages || query.isFetching} onClick={() => setPage(value => value + 1)}>Sau</button></nav>}
    </div>}
  </div>;
}
