import { useEffect, useRef } from 'react';
import type { FormEventHandler } from 'react';
import { Check, FlaskConical, Info, MapPin, Truck, X } from 'lucide-react';
import { handleProductImageError } from '../../utils/image-fallback.utils';
import { getSafeProductImageUrl } from '../../utils/marketplace.utils';

interface Props {
  sample: {
    id?: string;
    recipientName?: string | null;
    recipientPhone?: string | null;
    shippingAddress?: string | null;
    status: string;
    product: { title: string; thumbnail?: string | null; imageUrl?: string | null; sku?: string | null };
  };
  manualTracking?: { value: string; onChange: (value: string) => void };
  busy: boolean;
  error: string;
  onClose: () => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
}

export function SampleWaybillDialog({ sample, manualTracking, busy, error, onClose, onSubmit }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const canSubmit = manualTracking ? Boolean(manualTracking.value.trim()) : true;

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  useEffect(() => {
    if (error) errorRef.current?.scrollIntoView({ block: 'nearest' });
  }, [error]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="sample-shipping-title"
      onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}
      className="sample-waybill-create m-auto max-h-[calc(100dvh-24px)] w-[calc(100%-24px)] max-w-[660px] overflow-hidden rounded-2xl border border-[#EAE4D7] bg-white p-0 text-[#1A1612] shadow-xl backdrop:bg-[#231D15]/40"
    >
      <form onSubmit={event => {
        if (busy || !canSubmit) {
          event.preventDefault();
          return;
        }
        onSubmit(event);
      }} className="flex max-h-[calc(100dvh-26px)] min-h-0 flex-col">
        <header className="sample-waybill-create-heading flex shrink-0 items-center justify-between gap-3 border-b border-[#EAE4D7] px-5 py-3">
          <div className="sample-waybill-create-title"><span><Truck size={21} aria-hidden="true" /></span><div><h3 id="sample-shipping-title">Tạo vận đơn gửi mẫu</h3><p>Giao Hàng Nhanh{sample.id ? ` · Yêu cầu #${sample.id.slice(0,8).toUpperCase()}` : ''}</p></div></div>
          <button type="button" aria-label="Đóng khung tạo vận đơn" disabled={busy} onClick={onClose}
            className="grid size-8 shrink-0 place-items-center rounded-lg text-[#7D715E] hover:bg-[#FAF8F5] disabled:opacity-50"><X size={18} aria-hidden="true" /></button>
        </header>

        <div className="sample-waybill-create-body min-h-0 overflow-y-auto overscroll-contain px-5 py-4 text-sm">
          <section className="sample-waybill-create-product" aria-label="Sản phẩm gửi mẫu">
            <img src={getSafeProductImageUrl(sample.product.thumbnail || sample.product.imageUrl || undefined, sample.product.title)} onError={handleProductImageError} alt={sample.product.title} />
            <div><span>Sản phẩm gửi mẫu</span><strong>{sample.product.title}</strong>{sample.product.sku && <small>SKU: {sample.product.sku}</small>}</div>
            <span className="sample-waybill-create-free">Mẫu miễn phí</span>
          </section>
          <section className="sample-waybill-create-recipient" aria-label="Thông tin người nhận">
            <h4><MapPin size={16} aria-hidden="true"/>Thông tin người nhận</h4>
            <div><strong>{sample.recipientName || 'Chưa cập nhật người nhận'}</strong><span>{sample.recipientPhone || 'Chưa cập nhật số điện thoại'}</span></div>
            <p>{sample.shippingAddress || 'Chưa cập nhật địa chỉ'}</p>
          </section>

          <div className="sample-waybill-create-options">
            {manualTracking ? (
              <label className="block text-xs font-semibold">
                Mã vận đơn
                <input required disabled={busy} value={manualTracking.value} onChange={event => manualTracking.onChange(event.target.value)}
                  className="mt-2 h-10 w-full rounded-lg border border-[#EAE4D7] px-3" />
              </label>
            ) : (
              <>
                <div className="sample-waybill-create-choice border border-[#EEDFC6] bg-[#FBF5EB] text-[#231D15]" aria-label="Loại vận đơn: GHN thử nghiệm">
                  <FlaskConical size={19} aria-hidden="true"/>
                  <span><strong>GHN thử nghiệm</strong><small>Kiểm tra luồng giao hàng</small></span>
                  <Check size={15} className="sample-waybill-choice-check" aria-hidden="true"/>
                </div>
                <dl className="sample-waybill-create-costs">
                  <div><dt>KOL trả khi nhận hàng</dt><dd>0 ₫<small>Không thu hộ (COD)</small></dd></div>
                  <div><dt>Cước vận chuyển</dt><dd>Chỉ thử nghiệm<small>Không tính vào phí thực tế</small></dd></div>
                </dl>
              </>
            )}
          </div>

          {error && <div ref={errorRef} role="alert" className="mt-3 rounded-lg border border-[#FECACA] bg-[#FFF8F7] px-3 py-2 text-xs text-[#991B1B]">
            <p className="font-semibold">Chưa tạo được vận đơn gửi mẫu</p>
            <p className="mt-1 break-words leading-relaxed">{error}</p>
          </div>}
        </div>

        <footer className="sample-waybill-create-footer shrink-0 border-t border-[#EAE4D7] px-5 py-3">
          {!manualTracking && <p><Info size={14} aria-hidden="true" />Vận đơn thử nghiệm không giao hàng thật.</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" disabled={busy} onClick={onClose} className="h-10 rounded-lg! border border-[#EAE4D7] px-3 text-xs font-semibold text-[#655A49] hover:bg-[#FAF8F5] disabled:opacity-50">Hủy</button>
            <button type="submit" disabled={busy || !canSubmit}
              className="min-h-10 rounded-lg! bg-[#C59B58]! px-4 text-xs font-bold text-[#231D15] hover:bg-[#B88E4F]! disabled:opacity-50">
              {busy ? 'Đang xử lý…' : manualTracking ? 'Xác nhận đã gửi hàng' : 'Tạo vận đơn thử nghiệm'}
            </button>
          </div>
        </footer>
      </form>
    </dialog>
  );
}
