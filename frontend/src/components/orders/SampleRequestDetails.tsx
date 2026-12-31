import { handleProductImageError } from '@/utils/image-fallback.utils';
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Award, Clock, MapPin, PackageCheck, Truck, Users, X } from 'lucide-react';
import type { SampleRequestItem } from '../../pages/merchant/ShopSampleManagementTab';
import { sampleFreightLabel, sampleFreightSummary } from '../../utils/sample-freight';
import { getSafeProductImageUrl } from '../../utils/marketplace.utils';

export function SampleRequestDetails({ sample, onClose, children }: { sample: SampleRequestItem; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDivElement>(null);
  const tracking = sample.trackingCode || sample.shippingCharges?.find(charge => charge.environment === 'TEST')?.trackingNumber;
  const charges = sample.shippingCharges?.filter(charge => charge.trackingNumber === tracking) ?? [];
  const test = charges.some(charge => charge.environment === 'TEST');
  const cod = charges.filter(charge => (charge.environment === 'TEST') === test && charge.codAmount != null)
    .map(charge => Number(charge.codAmount)).filter(value => Number.isFinite(value) && value >= 0);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.focus();
    const key = (event: KeyboardEvent) => {
      const dialogs = [...document.querySelectorAll('[role="dialog"]')];
      if (dialogs.at(-1) !== dialog.current) return;
      if (event.key === 'Escape') { event.stopPropagation(); onClose(); }
      if (event.key === 'Tab') {
        const controls = [...(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input:not(:disabled),textarea:not(:disabled),select:not(:disabled),summary') || [])].filter(el => el.getClientRects().length);
        const first = controls[0], last = controls.at(-1);
        if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && (document.activeElement === last || document.activeElement === dialog.current)) { event.preventDefault(); first?.focus(); }
      }
    };
    document.addEventListener('keydown', key);
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', key); if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, [onClose]);
  return createPortal(<div className="fixed inset-0 z-50 grid place-items-center bg-[#231D15]/35 p-3 backdrop-blur-[2px]" onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="sample-details-title" tabIndex={-1} className="sample-detail-dialog flex max-h-[calc(100dvh-32px)] w-full max-w-[760px] flex-col overflow-hidden rounded-[6px] border border-[#EAE4D7] bg-white text-left font-sans text-[#1A1612] shadow-xl outline-none">
      <header className="flex items-center justify-between gap-3 border-b border-[#EAE4D7] px-5 py-4"><div className="flex items-center gap-3"><span className="sample-detail-heading-icon"><PackageCheck size={21} /></span><div><h2 id="sample-details-title" className="text-lg font-semibold">Chi tiết hàng mẫu</h2><p className="mt-1 text-xs text-[#7D715E]">Ngày yêu cầu · {new Date(sample.createdAt).toLocaleDateString('vi-VN')}</p></div></div><button type="button" onClick={onClose} aria-label="Đóng chi tiết hàng mẫu" className="grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-[4px] border border-[#EAE4D7] text-[#7D715E] hover:bg-[#F3EFE6] focus-visible:outline-2 focus-visible:outline-[#C59B58]"><X size={17} /></button></header>
      <div className="sample-detail-body min-h-0 overflow-y-auto text-xs">
        <section className="sample-detail-product flex items-center gap-3"><img src={getSafeProductImageUrl(sample.product.thumbnail, sample.product.title)} onError={handleProductImageError} alt={sample.product.title} className="h-14 w-14 shrink-0 rounded-[4px] border border-[#EAE4D7] bg-white object-contain" /><div className="min-w-0"><p className="mb-1 text-[11px] text-[#7D715E]">Sản phẩm mẫu</p><h3 className="text-[13px] font-semibold leading-relaxed">{sample.product.title}</h3><p className="mt-1 text-[11px] text-[#7D715E]">{sample.productVariantName || 'Bản tiêu chuẩn'}</p></div></section>
        <section className="sample-detail-recipient"><h3 className="mb-3 flex items-center gap-2 font-semibold"><MapPin size={15} className="text-[#B88E4F]" />Thông tin nhận hàng</h3><dl className="grid grid-cols-2 gap-3 leading-relaxed"><div><dt className="text-[11px] text-[#7D715E]">Người nhận</dt><dd className="mt-1 break-words font-medium">{sample.recipientName || 'Chưa cập nhật'}</dd></div><div><dt className="text-[11px] text-[#7D715E]">Điện thoại</dt><dd className="mt-1 tabular-nums">{sample.recipientPhone || 'Chưa cập nhật'}</dd></div><div className="col-span-2 border-t border-[#EAE4D7] pt-3"><dt className="text-[11px] text-[#7D715E]">Địa chỉ</dt><dd className="mt-1 break-words">{sample.shippingAddress || 'Chưa cập nhật'}</dd></div></dl></section>
        <section className="sample-detail-creator">
          <h3 className="mb-3 flex items-center gap-2 font-semibold"><Users size={15} className="text-[#B88E4F]" />Nhà sáng tạo</h3>
          <p className="mb-3 break-words text-[13px] font-semibold">{sample.collaboratorInfo?.fullName || 'Chưa cập nhật'}</p>
          <dl className="grid grid-cols-2 gap-3 border-t border-[#EAE4D7] pt-3">
            <div><dt className="text-[11px] text-[#7D715E]">Cấp bậc</dt><dd className="mt-1.5 flex items-center gap-1.5 font-semibold text-[#795A2D]"><Award size={14} className="shrink-0 text-[#B88E4F]" />{sample.collaboratorInfo?.tier || sample.collaboratorMetrics?.tierName || 'Mới'}</dd></div>
            <div><dt className="text-[11px] text-[#7D715E]">Người theo dõi</dt><dd className="mt-1.5 font-semibold tabular-nums">{sample.collaboratorMetrics?.totalFollowers != null ? sample.collaboratorMetrics.totalFollowers.toLocaleString('vi-VN') : 'Chưa cập nhật'}</dd></div>
          </dl>
        </section>
        <section className="sample-detail-shipping">
          <div className="mb-3 flex items-center gap-2.5"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#FBF5EB] text-[#B88E4F]"><Truck size={16} /></span><h3 className="text-[13px] font-semibold">Vận chuyển & thời hạn</h3></div>
          <dl className="divide-y divide-[#EAE4D7] rounded-xl bg-[#FAF8F5] px-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 py-3"><dt className="text-[11px] text-[#7D715E]">Mã vận đơn</dt><dd>{tracking ? <span className="break-all font-mono text-xs font-semibold text-[#795A2D]">{tracking}</span> : <span className="text-[11px] text-[#7D715E]">Chưa phát hành</span>}</dd></div>
            {tracking && <div className="flex justify-between gap-2 py-3 text-xs">
              <dt className="text-muted">Cước vận chuyển{test ? ' (thử nghiệm)' : ''}</dt>
              <dd>{sampleFreightLabel(sampleFreightSummary(charges, test ? 'TEST' : 'LIVE'))}</dd>
            </div>}
            {tracking && <div className="flex justify-between gap-2 py-3 text-xs">
              <dt className="text-muted">Thu hộ COD{test ? ' (thử nghiệm)' : ''}</dt>
              <dd>{cod.length ? `${Math.max(...cod).toLocaleString('vi-VN')} ₫` : 'Chưa ghi nhận'}</dd>
            </div>}
            <div className="py-3"><dt className="flex items-center gap-1.5 text-[11px] text-[#7D715E]"><Clock size={13} />Hạn nộp video</dt><dd className={`mt-1.5 leading-relaxed ${sample.deadlineAt ? 'font-medium' : 'text-[11px] text-[#7D715E]'}`}>{sample.deadlineAt ? new Date(sample.deadlineAt).toLocaleString('vi-VN') : 'Bắt đầu khi GHN xác nhận giao hàng.'}</dd></div>
          </dl>
          {children}
        </section>
      </div>
      <footer className="flex justify-end border-t border-[#EAE4D7] px-5 py-3"><button type="button" onClick={onClose} className="h-9 min-w-20 cursor-pointer rounded-[4px] border border-[#EEDFC6] bg-[#FBF5EB] px-4 text-xs font-semibold hover:bg-[#F3EFE6]">Đóng</button></footer>
    </div>
  </div>, document.body);
}
