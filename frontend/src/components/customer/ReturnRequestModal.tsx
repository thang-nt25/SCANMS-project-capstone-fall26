import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ImagePlus, Loader2, Package, RotateCcw, Upload, Video, X } from 'lucide-react';
import { customerService, type CustomerOrder, type CustomerReturnRequest } from '../../services/customer.service';
import { uploadService } from '../../services/upload.service';
import { toast } from '../../utils/toast';
import { Select } from '../ui/Select';
import { getCustomerOrderActions, returnItemAvailability } from '../../utils/customer-order-actions';
import { useReturnWindowClock } from '../../hooks/useReturnWindowClock';

interface Props {
  order: CustomerOrder;
  onClose: () => void;
  onSubmitted: (request: CustomerReturnRequest) => void;
}

const reasons: Array<{ value: CustomerReturnRequest['reason']; label: string }> = [
  { value: 'DAMAGED', label: 'Sản phẩm hư hỏng' },
  { value: 'WRONG_ITEM', label: 'Giao sai sản phẩm' },
  { value: 'EXPIRED', label: 'Sản phẩm hết hạn' },
  { value: 'CHANGE_OF_MIND', label: 'Đổi ý / không còn nhu cầu' },
  { value: 'OTHER', label: 'Lý do khác' },
];

export function ReturnRequestModal({ order, onClose, onSubmitted }: Props) {
  const now = useReturnWindowClock([order]);
  const returnAllowed = getCustomerOrderActions(order, now).requestReturn;
  const dialogRef = useRef<HTMLFormElement>(null);
  const availableItems = useMemo(() => returnItemAvailability(order), [order]);
  const remainingQuantity = (orderItemId: string, _purchased: number) => availableItems.get(orderItemId) || 0;
  const [reason, setReason] = useState<CustomerReturnRequest['reason']>('DAMAGED');
  const [preferredResolution, setPreferredResolution] = useState<'REFUND' | 'EXCHANGE'>('EXCHANGE');
  const [selectedItems, setSelectedItems] = useState<Record<string, number>>(
    () => order.orderItems.length === 1 ? { [order.orderItems[0].id]: availableItems.get(order.orderItems[0].id) || 0 } : {},
  );
  const [details, setDetails] = useState('');
  const [images, setImages] = useState<File[]>([]);
  const [video, setVideo] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const daysLeft = useMemo(() => {
    const anchor = Date.parse(order.deliveredAt || '');
    return Number.isFinite(anchor) ? Math.max(0, Math.ceil((anchor + 14 * 86400000 - now) / 86400000)) : 0;
  }, [order.deliveredAt, now]);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.querySelector<HTMLElement>('button')?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      previousFocus?.focus();
    };
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!getCustomerOrderActions(order).requestReturn) {
      toast.error('Đơn hàng không còn trong thời hạn hoặc không đủ điều kiện đổi trả');
      return;
    }
    const items = Object.entries(selectedItems).filter(([, quantity]) => quantity > 0)
      .map(([orderItemId, quantity]) => ({ orderItemId, quantity }));
    if (!items.length) { toast.error('Vui lòng chọn ít nhất một sản phẩm cần đổi trả'); return; }
    if (images.length === 0 || (reason === 'DAMAGED' && !video)) {
      toast.error(reason === 'DAMAGED' ? 'Vui lòng cung cấp ảnh và video mở hộp' : 'Vui lòng cung cấp ít nhất 1 ảnh tình trạng sản phẩm');
      return;
    }
    setSubmitting(true);
    try {
      const imageUrls = await Promise.all(
        images.map((file) => uploadService.uploadImage(file, `scanms/returns/${order.id}/images`)),
      );
      const unboxingVideoUrl = video ? await uploadService.uploadVideo(video, `scanms/returns/${order.id}/video`) : undefined;
      const result = await customerService.createReturnRequest(order.id, {
        reason,
        preferredResolution,
        items,
        details: details.trim() || undefined,
        imageUrls,
        unboxingVideoUrl,
      });
      toast.success('Đã gửi yêu cầu trả hàng/hoàn tiền tới gian hàng');
      onSubmitted(result.returnRequest);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error?.message || 'Không thể gửi yêu cầu trả hàng');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-[#231D15]/60 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4" onClick={() => { if (!submitting) onClose(); }}>
      <form ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="return-request-title" aria-describedby="return-request-help"
        onSubmit={submit} onClick={event => event.stopPropagation()}
        onKeyDown={event => {
          if (event.key === 'Escape' && !submitting) { event.preventDefault(); onClose(); }
          if (event.key !== 'Tab') return;
          const focusable = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]') || []);
          const first = focusable[0], last = focusable[focusable.length - 1];
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
        }}
        className="flex w-full max-w-[900px] max-h-[calc(100dvh-24px)] flex-col overflow-hidden rounded-[10px] border border-[#EAE4D7] bg-white text-left shadow-2xl sm:max-h-[calc(100dvh-40px)]">
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-[#EAE4D7] bg-white px-5 py-5 sm:px-7">
          <div className="flex min-w-0 items-center gap-3">
            <span className="hidden size-11 shrink-0 place-items-center rounded-[6px] border border-[#EEDFC6] bg-[#FBF5EB] text-[#B88E4F] sm:grid"><RotateCcw size={22} aria-hidden="true" /></span>
            <div className="min-w-0">
            <h2 id="return-request-title" className="text-lg font-bold tracking-tight text-[#1A1612] sm:text-xl">Yêu cầu trả hàng / hoàn tiền</h2>
            <p className="mt-1 break-words text-xs leading-relaxed text-[#7D715E]">Đơn #{order.externalOrderSn} · {returnAllowed ? `Còn ${daysLeft} ngày để gửi yêu cầu` : 'Đã hết hạn hoặc không còn đủ điều kiện đổi trả'}</p>
            </div>
          </div>
          <button type="button" onClick={onClose} disabled={submitting} className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-[6px] border border-[#EAE4D7] bg-white text-[#7D715E] hover:bg-[#FBF5EB] disabled:opacity-50" aria-label="Đóng"><X className="w-4 h-4" /></button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5 sm:px-7">
        <div id="return-request-help" className="flex gap-2.5 rounded-[6px] border border-[#EEDFC6] bg-[#FBF5EB] px-4 py-3 text-xs leading-relaxed text-[#7D715E]">
          <AlertTriangle className="w-4 h-4 text-[#B88E4F] shrink-0" />
          <span>Đính kèm ảnh tình trạng sản phẩm. Video mở hộp bắt buộc khi hàng hư hỏng; tùy chọn với lý do khác.</span>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-x-5">
          <fieldset className="min-w-0 space-y-2.5 sm:col-span-2">
            <legend className="mb-1 text-sm font-semibold text-[#1A1612]">Sản phẩm cần đổi trả <span className="ml-1.5 text-xs font-normal text-[#7D715E]">{order.orderItems.length} sản phẩm trong đơn</span></legend>
            <p className="text-xs leading-relaxed text-[#7D715E]">Có thể gửi yêu cầu riêng cho các món còn lại trong 14 ngày, không cần chờ hồ sơ trước. Số lượng đang xử lý hoặc đã đổi trả sẽ được trừ khỏi phần có thể chọn.</p>
            {order.orderItems.map(item => <div key={item.id} className={`flex flex-wrap items-center gap-3 rounded-[6px] border p-3 text-xs transition-colors ${selectedItems[item.id] ? 'border-[#C59B58] bg-[#FBF5EB]' : 'border-[#EAE4D7] bg-white'}`}>
              <input type="checkbox" checked={Boolean(selectedItems[item.id])} disabled={remainingQuantity(item.id, item.quantity) === 0} aria-label={`Chọn ${item.product?.title || 'sản phẩm'}`}
                onChange={event => setSelectedItems(current => ({ ...current, [item.id]: event.target.checked ? remainingQuantity(item.id, item.quantity) : 0 }))} />
              <Package size={18} className="hidden shrink-0 text-[#B88E4F] sm:block" aria-hidden="true" />
              <span className="min-w-[120px] flex-1 break-words font-medium leading-relaxed text-[#1A1612]">{item.product?.title || 'Sản phẩm'}{item.variant?.name && <span className="mt-0.5 block text-[11px] font-normal text-[#7D715E]">{item.variant.name}</span>}{remainingQuantity(item.id, item.quantity) === 0 && <span className="mt-1 block text-[11px] font-normal text-[#B88E4F]">Đã có hồ sơ xử lý cho toàn bộ số lượng</span>}</span>
              <input type="number" min={1} max={remainingQuantity(item.id, item.quantity)} disabled={!selectedItems[item.id]}
                value={selectedItems[item.id] === 0 ? '' : (selectedItems[item.id] ?? '')} aria-label={`Số lượng trả ${item.product?.title || 'sản phẩm'}`}
                onChange={event => setSelectedItems(current => ({ ...current, [item.id]: event.target.value === '' ? ('' as unknown as number) : Number(event.target.value) }))}
                onBlur={() => setSelectedItems(current => ({ ...current, [item.id]: Math.max(1, Math.min(remainingQuantity(item.id, item.quantity), Number(current[item.id]) || 1)) }))}
                placeholder="—" className="h-10 w-16 rounded-[4px] border border-[#EAE4D7] bg-white p-2 text-center font-semibold tabular-nums outline-none focus:border-[#C59B58] focus:ring-2 focus:ring-[#EEDFC6] disabled:bg-[#F3EFE6] disabled:text-[#7D715E]" />
              <span className="w-16 text-xs text-[#7D715E]">/ {remainingQuantity(item.id, item.quantity)} còn lại</span>
            </div>)}
          </fieldset>
          <label className="block text-xs font-bold text-[#1A1612]">Lý do
            <div className="mt-1.5">
              <Select value={reason} onChange={(e) => { const next = e.target.value as CustomerReturnRequest['reason']; setReason(next); if (next === 'CHANGE_OF_MIND') setPreferredResolution('REFUND'); }} className="w-full text-xs font-medium">
                {reasons.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
              </Select>
            </div>
          </label>
          <label className="block text-xs font-bold text-[#1A1612]">Bạn muốn được xử lý thế nào?
            <div className="mt-1.5">
              <Select value={preferredResolution} onChange={(e) => setPreferredResolution(e.target.value as 'REFUND' | 'EXCHANGE')} className="w-full text-xs font-medium">
                <option value="EXCHANGE">Đổi sản phẩm mới</option>
                <option value="REFUND">Hoàn tiền vào Ví SCANMS</option>
              </Select>
            </div>
          </label>
          <label className="block text-xs font-bold text-[#1A1612] sm:col-span-2">Mô tả chi tiết <span className="font-normal text-[#7D715E]">(không bắt buộc)</span>
            <textarea value={details} onChange={(e) => setDetails(e.target.value)} rows={3} maxLength={2000} placeholder="Mô tả lỗi, tình trạng bao bì và mong muốn xử lý..." className="mt-1.5 w-full resize-y rounded-[6px] border border-[#EAE4D7] bg-white p-3 font-normal outline-none focus:border-[#C59B58]" />
          </label>

          <label className="block min-w-0 cursor-pointer rounded-[6px] border border-dashed border-[#C59B58] bg-[#FBF5EB]/60 p-4 transition-colors hover:bg-[#FBF5EB] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#B88E4F]">
            <span className="flex items-center gap-2 text-xs font-bold text-[#1A1612]"><ImagePlus className="w-4 h-4 text-[#B88E4F]" /> Ảnh bằng chứng (bắt buộc, tối đa 5)</span>
            <span className="block text-[11px] text-[#7D715E] mt-1">JPG, PNG hoặc WEBP · tối đa 5MB/ảnh</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple className="sr-only" onChange={(e) => {
              const files = Array.from(e.target.files || []);
              if (files.length > 5) { toast.error('Chỉ chọn tối đa 5 ảnh bằng chứng'); e.target.value = ''; return; }
              if (files.some(file => file.size > 5 * 1024 * 1024)) { toast.error('Mỗi ảnh phải nhỏ hơn 5MB'); e.target.value = ''; return; }
              setImages(files);
            }} />
            {images.length > 0 && <span className="mt-2 block break-words text-xs font-semibold text-[#B88E4F]">Đã chọn {images.length} ảnh: {images.map(file => file.name).join(', ')}</span>}
          </label>

          <label className="block min-w-0 cursor-pointer rounded-[6px] border border-dashed border-[#C59B58] bg-[#FBF5EB]/60 p-4 transition-colors hover:bg-[#FBF5EB] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#B88E4F]">
            <span className="flex items-center gap-2 text-xs font-bold text-[#1A1612]"><Video className="w-4 h-4 text-[#B88E4F]" /> Video mở hộp {reason === 'DAMAGED' ? '(bắt buộc)' : '(nếu có)'}</span>
            <span className="block text-[11px] text-[#7D715E] mt-1">MP4, MOV hoặc WEBM · tối đa 100MB</span>
            <input type="file" accept="video/mp4,video/quicktime,video/webm" className="sr-only" onChange={(e) => {
              const file = e.target.files?.[0];
              if (file && file.size > 100 * 1024 * 1024) { toast.error('Video phải nhỏ hơn 100MB'); e.target.value = ''; return; }
              setVideo(file || null);
            }} />
            {video && <span className="block mt-2 text-xs text-[#B88E4F] font-bold truncate">{video.name}</span>}
          </label>
        </div>
        </div>

        <div className="flex shrink-0 flex-col gap-3 border-t border-[#EAE4D7] bg-[#FAF8F5] px-5 py-4 sm:px-7">
          {returnAllowed && (!Object.values(selectedItems).some(quantity => quantity > 0) || !images.length || (reason === 'DAMAGED' && !video)) && (
            <p className="m-0 text-xs leading-relaxed text-[#7D715E]" role="status">
              Để gửi: chọn sản phẩm, thêm ít nhất 1 ảnh{reason === 'DAMAGED' ? ' và video mở hộp' : ''}.
            </p>
          )}
          <div className="grid grid-cols-2 gap-3 sm:flex sm:justify-end">
          <button type="button" onClick={onClose} disabled={submitting} className="min-h-11 cursor-pointer rounded-[6px] border border-[#EAE4D7] bg-white px-6 text-sm font-semibold text-[#514738] hover:bg-[#F3EFE6] disabled:opacity-50 sm:min-w-28">Đóng</button>
          <button type="submit" disabled={!returnAllowed || submitting || !Object.values(selectedItems).some(quantity => quantity > 0) || !images.length || (reason === 'DAMAGED' && !video)} className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[6px] border border-[#C59B58] bg-[#C59B58] px-5 text-sm font-semibold text-[#231D15] hover:bg-[#B88E4F] disabled:cursor-not-allowed disabled:border-[#EAE4D7] disabled:bg-[#F3EFE6] disabled:text-[#7D715E] sm:min-w-48">
            {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
            {submitting ? 'Đang tải bằng chứng...' : 'Gửi yêu cầu'}
          </button>
          </div>
        </div>
      </form>
    </div>
  );
}
