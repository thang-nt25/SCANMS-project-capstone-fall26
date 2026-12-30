import { useEffect, useState } from "react";
import { createPortal } from 'react-dom';
import { Modal } from '@/components/ui/Modal';
import { CheckCircle, Info, Lock } from "lucide-react";
import { getSafeProductImageUrl, handleProductImageError } from '@/utils/marketplace.utils';
import {
  referralLinksService,
  type DealKpiProgress as Progress,
} from "@/services/referral-links.service";

const labels: Record<Progress["state"], string> = {
  PENDING_ADMIN_APPROVAL: "Chờ Quản trị phê duyệt",
  PENDING: "Chờ Cửa hàng chấp thuận",
  ACTIVE: "Đang thực hiện",
  SETTLING: "Chờ đối soát",
  ACHIEVED: "Đã đạt chỉ tiêu",
  REVIEW_REQUIRED: "Chờ cửa hàng xem xét",
  CLOSED: "Thỏa thuận đã đóng",
  LEGACY: "Cam kết cũ",
  REJECTED: "Đề xuất đã bị từ chối",
};

const formatVnd = (val: number) => (val || 0).toLocaleString('vi-VN') + ' ₫';

export function DealKpiProgress({ id, product, storeName, collaboratorName, triggerLabel = 'Xem chi tiết', readOnly = false, heldAmount, standardRate, bonusRate, wrapperClassName, triggerClassName }: { id: string; product?: { title?: string; imageUrl?: string | null }; storeName?: string; collaboratorName?: string; triggerLabel?: string; readOnly?: boolean; heldAmount?: number; standardRate?: number; bonusRate?: number; wrapperClassName?: string; triggerClassName?: string }) {
  const [open, setOpen] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const ratesKnown = standardRate != null && bonusRate != null;

  useEffect(() => {
    if (!open) return;
    let active = true;
    let inFlight = false;
    const load = async () => {
      if (inFlight || document.hidden) return;
      inFlight = true;
      setBusy(true);
      try {
        const result = await referralLinksService.getDealProgress(id);
        if (active) {
          setProgress(result);
          setError("");
        }
      } catch (err: any) {
        if (active) {
          setError(
            err?.response?.data?.message ||
              err?.message ||
              "Không thể tải tiến độ chỉ tiêu"
          );
        }
      } finally {
        if (active) setBusy(false);
        inFlight = false;
      }
    };
    load();
    const interval = setInterval(load, 30_000);
    const onVisibility = () => {
      if (!document.hidden) load();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [id, open, reload]);

  return (
    <div className={wrapperClassName ?? "deal-kpi-entry"}>
      <button
        type="button"
        onClick={(e) => { e.stopPropagation(); setOpen(true); }}
        aria-haspopup="dialog"
        className={triggerClassName ?? "deal-kpi-details-button"}
        title="Xem tiến độ và thời hạn thỏa thuận"
      >
        {triggerLabel}
      </button>

      {open && createPortal(
        <Modal isOpen={open} onClose={() => setOpen(false)} title="Tiến độ thỏa thuận" maxWidth="3xl" stickyHeader overlayClassName="z-[160]"
          className="deal-kpi-dialog !max-w-[780px] !rounded-lg [&_.deal-kpi-product]:!mb-3 [&_.deal-kpi-product]:!pb-3 [&_.deal-kpi-product_img]:!size-10 [&_.deal-kpi-product_img]:!rounded [&_.deal-kpi-product_h4]:!m-0 [&_.deal-kpi-product_p]:!mt-0.5 [&_.deal-kpi-product_p]:!mb-0 [&_.deal-kpi-money]:!mt-3 [&_.deal-kpi-money]:!rounded [&_.deal-kpi-money>div]:!gap-1 [&_.deal-kpi-money>div]:!px-3 [&_.deal-kpi-money>div]:!py-3 [&_.deal-kpi-money_span]:!text-xs [&_.deal-kpi-money_strong]:!text-xl [&_.deal-kpi-agreement]:!gap-2 [&_.deal-agreement-rate_strong]:!text-2xl [&_.deal-agreement-extra]:!pt-2 [&_.deal-kpi-overview]:!mt-3 [&_.deal-kpi-progress-heading_strong]:!text-2xl [&_.deal-kpi-progress-heading_small]:!text-sm [&_.deal-kpi-progress-heading>div:first-child]:!flex [&_.deal-kpi-progress-heading>div:first-child]:!items-center [&_.deal-kpi-progress-heading>div:first-child]:!gap-3 [&_.deal-kpi-progress-heading_strong]:!mt-0 [&_.deal-kpi-track]:!my-2 [&_.deal-kpi-track]:!h-1.5 [&_.deal-kpi-state>span]:!rounded [&_.deal-kpi-state>span]:!px-2 [&_.deal-kpi-state>span]:!py-1 [&_.deal-kpi-state>span]:!text-xs [&_.deal-kpi-note]:!my-3 [&_.deal-kpi-dates]:!pt-3 [&_.deal-kpi-dates_dd]:!mt-1 [&_.deal-kpi-dates_dd]:!mb-0 [&_.deal-kpi-settle]:!mt-3 [&_.deal-kpi-settle]:!min-h-9"
          bodyClassName="deal-kpi-body !px-4 !py-3 sm:!px-5"
          footer={<div className="flex justify-end"><button type="button" onClick={() => setOpen(false)} className="min-h-9 rounded border border-[#EEDFC6] bg-[#FBF5EB] px-5 text-sm font-medium text-[#795A2D]">Đóng</button></div>}>
          {product && <div className="deal-kpi-product">
            <img src={getSafeProductImageUrl(product.imageUrl)} onError={handleProductImageError} alt={product.title || 'Sản phẩm'} />
            <div><h4>{product.title || 'Sản phẩm tiếp thị'}</h4><p>{storeName}</p></div>
          </div>}
          {busy && !progress && <p role="status" className="deal-kpi-loading">Đang tải tiến độ…</p>}
          {error && <p role="alert" className="deal-kpi-error">{error}</p>}
          {progress && <div className="deal-kpi-content">
            {!readOnly && (progress.proposedRate != null || progress.approvedRate != null) && (
              <section className="mb-3 grid grid-cols-3 gap-2 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-3 py-2.5 text-xs tabular-nums" aria-label="Thông tin thỏa thuận">
                <div>
                  <span className="block text-[11px] text-[#7D715E]">
                    {progress.state === 'PENDING' || progress.state === 'PENDING_ADMIN_APPROVAL' ? 'Mức đề xuất' : 'Mức thỏa thuận'}
                  </span>
                  <strong className="mt-0.5 block text-sm font-bold text-[#895514]">
                    {(progress.state === 'PENDING' || progress.state === 'PENDING_ADMIN_APPROVAL'
                      ? (progress.proposedRate ?? progress.approvedRate)
                      : (progress.approvedRate ?? progress.proposedRate))}%
                  </strong>
                </div>
                <div>
                  <span className="block text-[11px] text-[#7D715E]">Tiêu chuẩn ngành &amp; bậc</span>
                  <strong className="mt-0.5 block text-sm font-semibold text-[#1A1612]">{progress.baseRate != null ? `${progress.baseRate}%` : '—'}</strong>
                </div>
                <div>
                  <span className="block text-[11px] text-[#7D715E]">Thời hạn cam kết</span>
                  <strong className="mt-0.5 block text-sm font-semibold text-[#1A1612]">{progress.commitmentDays ? `${progress.commitmentDays} ngày` : '—'}</strong>
                </div>
              </section>
            )}
            {readOnly && <section className="deal-kpi-money" aria-label="Khoản giữ trên đơn đang xem">
              <div><span>Chênh lệch đang giữ · đơn này</span><strong>{heldAmount == null ? 'Chưa có dữ liệu' : formatVnd(heldAmount)}</strong></div>
              <div className="deal-kpi-agreement">
                <div className="deal-agreement-heading"><span className="deal-tier-badge">Mức đã ghi nhận trên đơn</span><span className="deal-standard-label">Tiêu chuẩn {standardRate == null ? '—' : `${standardRate}%`}</span></div>
                <div className="deal-agreement-rate"><span>Mức thỏa thuận</span><strong>{ratesKnown ? `${standardRate + bonusRate}` : '—'}<small>%</small></strong></div>
                <div className="deal-agreement-extra"><span>Phần thêm chờ đạt chỉ tiêu</span><b>{bonusRate == null ? '—' : `${bonusRate}%`}</b></div>
<button type="button" className="deal-kpi-info-button" aria-label="Xem thông tin CTV và cách tính thù lao" aria-haspopup="dialog" onClick={() => setInfoOpen(true)}><Info size={18} /></button>
              </div>
            </section>}
            <section className="deal-kpi-overview" aria-label="Tiến độ chỉ tiêu">
              <div className="deal-kpi-progress-heading"><div><span>Hoàn thành chỉ tiêu</span><strong>{Number(progress.percent).toLocaleString('vi-VN')}<small>%</small></strong></div>
                <div className="deal-kpi-state"><span>{labels[progress.state]}</span></div>
              </div>
              <div role="progressbar" aria-label="Tỷ lệ hoàn thành chỉ tiêu" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.max(0, progress.percent))} className="deal-kpi-track"><div style={{ width: `${Math.min(100, Math.max(0, progress.percent))}%` }} /></div>
              {(() => {
                const isOrderTarget = progress.kpiType === 'ORDERS' || (progress.targetOrders != null && progress.targetOrders > 0 && progress.kpiType !== 'REVENUE');
                const netRevenue = Number(progress.validRevenue ?? progress.validSales ?? 0);
                return (
                  <div className="space-y-1.5">
                    <div className="deal-kpi-target">
                      <span>Đã đạt <strong>{isOrderTarget ? `${progress.completedOrders} đơn` : formatVnd(netRevenue)}</strong></span>
                      <span>
                        Mục tiêu{' '}
                        <strong>
                          {isOrderTarget
                            ? `${progress.targetOrders} đơn`
                            : progress.targetRevenue
                              ? `${formatVnd(Number(progress.targetRevenue))} (mẫu cũ theo doanh số)`
                              : 'Chưa thiết lập'}
                        </strong>
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#7D715E]">
                      <span>Doanh số ròng ghi nhận: <strong className="text-[#1A1612]">{formatVnd(netRevenue)}</strong></span>
                      <span>Đơn hợp lệ / chờ 14 ngày: <strong className="text-[#1A1612]">{progress.completedOrders} đã đạt · {progress.pendingOrders} đang chờ</strong></span>
                    </div>
                  </div>
                );
              })()}
            </section>
            <section className="deal-kpi-money" aria-label="Chi tiết thù lao">
              <div><span>Tiêu chuẩn đã ghi nhận · toàn thỏa thuận</span><strong>{formatVnd(progress.baseCommissionEarned || 0)}</strong></div>
              <div><span>Chênh lệch đã ghi nhận · toàn thỏa thuận</span><strong>{formatVnd(progress.vipRebateEscrow || 0)}</strong></div>
            </section>
            {Array.isArray(progress.ordersBreakdown) && progress.ordersBreakdown.length > 0 && (
              <section className="mt-3 rounded-lg border border-[#EAE4D7] bg-[#FAF8F5] p-3" aria-label="Đơn hàng tính chỉ tiêu">
                <h5 className="m-0 mb-2 text-xs font-semibold text-[#1A1612]">Đơn hàng ghi nhận trong thỏa thuận ({progress.ordersBreakdown.length})</h5>
                <div className="max-h-40 overflow-y-auto">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead>
                      <tr className="border-b border-[#EAE4D7] text-[#7D715E]">
                        <th className="py-1 pr-2 font-medium">Mã đơn</th>
                        <th className="py-1 pr-2 font-medium">Ngày đặt</th>
                        <th className="py-1 pr-2 font-medium text-right">Giá trị hàng</th>
                        <th className="py-1 font-medium text-right">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EAE4D7]/60">
                      {progress.ordersBreakdown.map(o => (
                        <tr key={o.orderId}>
                          <td className="py-1.5 pr-2 font-mono font-medium text-[#1A1612]">{o.orderCode}</td>
                          <td className="py-1.5 pr-2 text-[#7D715E]">{new Date(o.createdAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</td>
                          <td className="py-1.5 pr-2 text-right font-medium text-[#1A1612]">{formatVnd(o.goodsAmount)}</td>
                          <td className="py-1.5 text-right">
                            <span className={o.qualified ? 'font-semibold text-[#059669]' : 'text-[#D97706]'}>
                              {o.qualified
                                ? 'Đạt chuẩn 14 ngày'
                                : ({
                                    DELIVERED: 'Chờ hết 14 ngày',
                                    RETURN_REQUESTED: 'Đang yêu cầu đổi trả',
                                    RETURNED: 'Đã hoàn hàng',
                                    COMPLETED: 'Chờ đối soát 14 ngày',
                                    CONFIRMED: 'Đã xác nhận',
                                    SHIPPING: 'Đang giao hàng',
                                    PENDING: 'Chờ xử lý',
                                    CANCELLED: 'Đã hủy',
                                  } as Record<string, string>)[o.status] || o.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
            <p className="deal-kpi-note"><Lock size={15} /><span>{progress.rebateStatus === 'UNLOCKED' ? 'Chênh lệch thỏa thuận đã được mở khóa.' : progress.rebateStatus === 'FORFEITED' ? 'Chênh lệch không được mở khóa do chưa đạt chỉ tiêu.' : progress.state === 'PENDING' || progress.state === 'PENDING_ADMIN_APPROVAL' ? 'Thời hạn bắt đầu khi thỏa thuận được duyệt.' : 'Mở khóa chênh lệch khi đạt chỉ tiêu và hoàn tất đối soát 14 ngày.'}</span></p>
            <dl className="deal-kpi-dates">
              <div><dt>Ngày bắt đầu</dt><dd>{progress.startsAt ? new Date(progress.startsAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : (progress.state === 'PENDING' || progress.state === 'PENDING_ADMIN_APPROVAL') ? 'Khi được duyệt' : 'Chưa bắt đầu'}</dd></div>
              <div><dt>Hạn hoàn thành</dt><dd>{progress.endsAt ? new Date(progress.endsAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : (progress.state === 'PENDING' || progress.state === 'PENDING_ADMIN_APPROVAL') ? (progress.commitmentDays ? `Sau khi duyệt (${progress.commitmentDays} ngày)` : 'Sau khi được duyệt') : 'Không giới hạn ngày'}</dd></div>
            </dl>
            {!readOnly && progress.state === 'ACHIEVED' && progress.rebateStatus !== 'UNLOCKED' && <button type="button" disabled={busy} className="deal-kpi-settle" onClick={async () => {
              try { setBusy(true); await referralLinksService.settleDeal(id); setReload(n => n + 1); }
              catch (e: any) { setError(e?.response?.data?.message || 'Không thể quyết toán thỏa thuận'); }
              finally { setBusy(false); }
            }}><CheckCircle size={16} />Quyết toán &amp; mở khóa chênh lệch</button>}
          </div>}
        </Modal>, document.body
      )}
      {open && infoOpen && createPortal(
        <Modal isOpen onClose={() => setInfoOpen(false)} title="Thông tin thù lao CTV" subtitle="Mức áp dụng trên đơn đang xem" maxWidth="lg" stickyHeader overlayClassName="z-[170]" className="deal-kpi-info-dialog">
          <section className="deal-kpi-explanation">
                  <dl>
                    <div><dt>Cộng tác viên</dt><dd>{collaboratorName || 'Chưa có thông tin'}</dd></div>
                    <div><dt>Thù lao tiêu chuẩn</dt><dd>{standardRate != null ? `${standardRate}% đã ghi nhận trên đơn` : 'Chưa có dữ liệu'}</dd></div>
                    <div><dt>Mức đã thỏa thuận</dt><dd>{ratesKnown ? `${standardRate + bonusRate}% tổng thù lao` : 'Chưa có dữ liệu'}</dd></div>
                    <div><dt>Phần thêm khi đạt chỉ tiêu</dt><dd>{ratesKnown ? `${standardRate + bonusRate}% − ${standardRate}% = ${bonusRate}%${heldAmount == null ? '' : `, tương ứng ${formatVnd(heldAmount)} của đơn này`}` : 'Chưa có dữ liệu'}</dd></div>
                  </dl>
                  <p>Các mức trên được lưu theo đơn, không tính lại khi Quản trị đổi chính sách. Phần thêm chỉ mở khóa khi đạt chỉ tiêu và hoàn tất đối soát 14 ngày.</p>
          </section>
        </Modal>, document.body
      )}
    </div>
  );
}
