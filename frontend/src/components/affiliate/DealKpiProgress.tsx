import { useEffect, useState } from "react";
import { createPortal } from 'react-dom';
import { Modal } from '@/components/ui/Modal';
import '../../pages/collaborator/link-insights.css';
import './deal-dialogs.css';
import { ChartNoAxesCombined, Target, CircleDashed, Clock3, Wallet, CheckCircle, Info, Lock } from "lucide-react";
import { getSafeProductImageUrl, handleProductImageError } from '@/utils/marketplace.utils';
import {
  referralLinksService,
  type DealKpiProgress as Progress,
} from "@/services/referral-links.service";

const labels: Record<Progress["state"], string> = {
  PENDING_ADMIN_APPROVAL: "Chờ Admin phê duyệt",
  PENDING: "Chờ Shop chấp thuận",
  ACTIVE: "Đang thực hiện",
  SETTLING: "Chờ đối soát",
  ACHIEVED: "Đã đạt KPI",
  REVIEW_REQUIRED: "Chờ cửa hàng xem xét",
  CLOSED: "Deal đã đóng",
  LEGACY: "Cam kết cũ",
  REJECTED: "Đề xuất đã bị từ chối",
};

const formatVnd = (val: number) => (val || 0).toLocaleString('vi-VN') + ' ₫';

export function DealKpiProgress({ id, product, storeName, collaboratorName, triggerLabel = 'Xem chi tiết', readOnly = false, heldAmount, standardRate, bonusRate }: { id: string; product?: { title?: string; imageUrl?: string | null }; storeName?: string; collaboratorName?: string; triggerLabel?: React.ReactNode; readOnly?: boolean; heldAmount?: number; standardRate?: number; bonusRate?: number }) {
  const amount = (n:number) => progress?.targetRevenue ? formatVnd(n) : n.toLocaleString('vi-VN') + ' đơn';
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
              "Không thể tải tiến độ KPI"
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

  const target = Number(progress?.targetRevenue || progress?.targetOrders || 0);
  const achieved = Number((progress?.targetRevenue ? progress.validRevenue : progress?.completedOrders) || 0);
  const date = (value:string) => new Date(value).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',year:'numeric'});
  return (
    <div className="deal-kpi-entry">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="deal-kpi-details-button"
        title="Xem tiến độ và thời hạn Deal"
      >
        {triggerLabel}
      </button>

      {open && createPortal(
        <Modal isOpen={open} onClose={() => setOpen(false)} title="Tiến độ Deal" maxWidth="3xl" stickyHeader
          icon={<ChartNoAxesCombined/>} className="link-insights deal-insights" bodyClassName="li-body">
          <div className="li-product">
            <img src={getSafeProductImageUrl(product?.imageUrl)} onError={handleProductImageError} alt=""/>
            <div><strong title={product?.title}>{product?.title || 'Sản phẩm tiếp thị'}</strong><span>{storeName}</span></div>
            <div><small>Bắt đầu</small><span>{progress?.startsAt ? date(progress.startsAt) : progress ? 'Chưa bắt đầu' : '—'}</span></div>
            <div><small>Hạn hoàn thành</small><span>{progress?.endsAt ? date(progress.endsAt) : progress ? 'Chưa thiết lập' : '—'}</span></div>
          </div>
          {busy && !progress && <p role="status" className="deal-kpi-loading">Đang tải tiến độ…</p>}
          {error && <p role="alert" className="deal-kpi-error">{error}</p>}
          {progress && <>
            {readOnly && <section className="deal-kpi-money" aria-label="Khoản giữ trên đơn đang xem">
              <div><span>Chênh lệch đang giữ · đơn này</span><strong>{heldAmount == null ? 'Chưa có dữ liệu' : formatVnd(heldAmount)}</strong></div>
              <div className="deal-kpi-agreement">
                <div className="deal-agreement-heading"><span className="deal-tier-badge">Mức đã ghi nhận trên đơn</span><span className="deal-standard-label">Tiêu chuẩn {standardRate == null ? '—' : `${standardRate}%`}</span></div>
                <div className="deal-agreement-rate"><span>Deal thỏa thuận</span><strong>{ratesKnown ? `${standardRate + bonusRate}` : '—'}<small>%</small></strong></div>
                <div className="deal-agreement-extra"><span>Phần thêm chờ KPI</span><b>{bonusRate == null ? '—' : `${bonusRate}%`}</b></div>
<button type="button" className="deal-kpi-info-button" aria-label="Xem thông tin KOL và cách tính thù lao" aria-haspopup="dialog" onClick={() => setInfoOpen(true)}><Info size={18} /></button>
              </div>
            </section>}
            <div className="li-metrics">
              <div><Target size={17}/>Mục tiêu<strong>{target ? amount(target) : '—'}</strong></div>
              <div><CheckCircle size={17}/>Đã đạt<strong>{amount(achieved)}</strong></div>
              <div><CircleDashed size={17}/>Còn thiếu<strong>{target ? amount(Math.max(0,target-achieved)) : '—'}</strong></div>
              <div><Clock3 size={17}/>Trạng thái<strong>{labels[progress.state]}</strong></div>
            </div>
            <div className="li-charts">
              <section>
                <h4>{progress.targetRevenue ? 'Tiến độ doanh thu' : 'Tiến độ đơn hàng'}</h4>
                <div className="li-quality">
                  <div className="li-ring" role="progressbar" aria-label="Hoàn thành KPI" aria-valuenow={Math.min(100,Math.max(0,progress.percent))}
                    style={{background:`conic-gradient(#C59B58 ${Math.min(100,Math.max(0,progress.percent))}%, #F3EFE6 0)`}}>
                    <div><strong>{Number(progress.percent).toLocaleString('vi-VN',{maximumFractionDigits:1})}%</strong>KPI</div>
                  </div>
                  <div className="li-legend">
                    <div>Đã đạt<b>{amount(achieved)}</b></div>
                    <div>Còn thiếu<b>{target ? amount(Math.max(0,target-achieved)) : '—'}</b></div>
                  </div>
                </div>
              </section>
              <section>
                <h4>Thù lao đã ghi nhận{readOnly ? ' · toàn Deal' : ''}</h4>
                <div className="li-source"><Wallet size={20}/>Tiêu chuẩn<b>{formatVnd(progress.baseCommissionEarned || 0)}</b></div>
                <div className="li-source"><Lock size={20}/>Chênh lệch<b>{formatVnd(progress.vipRebateEscrow || 0)}</b></div>
              </section>
            </div>
            <p className="li-note"><Lock size={15} /><span>{progress.rebateStatus === 'UNLOCKED' ? 'Chênh lệch Deal đã được mở khóa.' : progress.rebateStatus === 'FORFEITED' ? 'Chênh lệch không được mở khóa do chưa đạt KPI.' : progress.state === 'PENDING' || progress.state === 'PENDING_ADMIN_APPROVAL' ? 'Thời hạn bắt đầu khi Deal được duyệt.' : 'Mở khóa chênh lệch khi đủ KPI và hoàn tất đối soát 14 ngày.'}</span></p>
            {!readOnly && progress.state === 'ACHIEVED' && progress.rebateStatus !== 'UNLOCKED' && <button type="button" disabled={busy} className="deal-kpi-settle" onClick={async () => {
              try { setBusy(true); await referralLinksService.settleDeal(id); setReload(n => n + 1); }
              catch (e: any) { setError(e?.response?.data?.message || 'Không thể quyết toán Deal'); }
              finally { setBusy(false); }
            }}><CheckCircle size={16} />Quyết toán &amp; mở khóa chênh lệch</button>}
          </>}
        </Modal>, document.body
      )}
      {open && infoOpen && createPortal(
        <Modal isOpen onClose={() => setInfoOpen(false)} title="Thông tin thù lao KOL" subtitle="Mức áp dụng trên đơn đang xem" maxWidth="lg" stickyHeader overlayClassName="z-[60]" className="deal-kpi-info-dialog">
          <section className="deal-kpi-explanation">
                  <dl>
                    <div><dt>KOL</dt><dd>{collaboratorName || 'Chưa có thông tin'}</dd></div>
                    <div><dt>Thù lao tiêu chuẩn</dt><dd>{standardRate != null ? `${standardRate}% đã ghi nhận trên đơn` : 'Chưa có dữ liệu'}</dd></div>
                    <div><dt>Deal đã thỏa thuận</dt><dd>{ratesKnown ? `${standardRate + bonusRate}% tổng thù lao` : 'Chưa có dữ liệu'}</dd></div>
                    <div><dt>Phần thêm khi đạt KPI</dt><dd>{ratesKnown ? `${standardRate + bonusRate}% − ${standardRate}% = ${bonusRate}%${heldAmount == null ? '' : `, tương ứng ${formatVnd(heldAmount)} của đơn này`}` : 'Chưa có dữ liệu'}</dd></div>
                  </dl>
                  <p>Các mức trên được lưu theo đơn, không tính lại khi Admin đổi chính sách. Phần thêm chỉ mở khóa khi đủ KPI và hoàn tất đối soát 14 ngày.</p>
          </section>
        </Modal>, document.body
      )}
    </div>
  );
}
