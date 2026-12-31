import { ReviewMedia, type ReviewFile } from './ReviewMedia';
import { handleProductImageError } from '@/utils/image-fallback.utils';
import { useEffect, useRef, useState } from 'react';
import { BadgeCheck, Loader2, Star, X } from 'lucide-react';
import { customerService, type CustomerOrder } from '../../services/customer.service';
import { uploadService } from '../../services/upload.service';
import { toast } from '../../utils/toast';
import { Select } from '../ui/Select';
import { getSafeProductImageUrl } from '../../utils/marketplace.utils';

interface Props {
  order: CustomerOrder;
  onClose: () => void;
  onSubmitted: () => void;
}

export function VerifiedReviewModal({ order, onClose, onSubmitted }: Props) {
  const reviewedIds = new Set((order.productReviews || []).map((review: any) => review.productId));
  const products = order.orderItems.filter((item, index, items) => item.product && !reviewedIds.has(item.productId) && items.findIndex(row => row.productId === item.productId) === index);
  const [productId, setProductId] = useState(products[0]?.productId || '');
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const selected = products.find(item => item.productId === productId);
  const [files, setFiles] = useState<ReviewFile[]>([]);
  const currentFiles = useRef<ReviewFile[]>([]);
  const changeFiles = (next: ReviewFile[]) => {
    currentFiles.current = next;
    setFiles(next);
  };
  const clearFiles = () => currentFiles.current.forEach(item => URL.revokeObjectURL(item.url));
  useEffect(() => clearFiles, []);
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const dialog = useRef<HTMLFormElement>(null);
  const busy = useRef(false);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.focus();
    const keyboard = (event: KeyboardEvent) => {
      if (dialog.current?.querySelector('dialog[open]')) return;
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); if (!busy.current) close.current(); }
      if (event.key !== 'Tab') return;
      const controls = [...(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), textarea:not(:disabled), select:not(:disabled), input:not(:disabled)') || [])].filter(el => el.getClientRects().length);
      const first = controls[0], last = controls.at(-1);
      if (event.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    document.addEventListener('keydown', keyboard, true);
    return () => { document.body.style.overflow = overflow; document.removeEventListener('keydown', keyboard, true); if (previous?.isConnected) previous.focus(); };
  }, []);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy.current || checking || !productId || order.status !== 'COMPLETED') return;
    if (rating < 1 || rating > 5) return toast.error('Vui lòng chọn số sao đánh giá');
    if (comment.trim().length < 10) return toast.error('Nội dung đánh giá cần ít nhất 10 ký tự');
    busy.current = true;
    setSubmitting(true);
    try {
      const folder = `scanms/reviews/${order.id}`;
      const clip = files.find(item => item.duration);
      const video = clip ? await uploadService.uploadVideo(clip.file, folder) : undefined;
      const imageUrls = await Promise.all(files.filter(item => !item.duration).map(item => uploadService.uploadImage(item.file, folder)));
      const result = await customerService.submitVerifiedReview(order.id, { productId, rating, comment: comment.trim(), images: imageUrls, video });
      toast.success(result.message || 'Đã gửi đánh giá');
      onSubmitted();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error?.message || 'Không thể đăng đánh giá');
    } finally {
      setSubmitting(false);
      busy.current = false;
    }
  };

  return (
    <div className="fixed inset-0 z-[70] bg-[#231D15]/60 backdrop-blur-sm flex items-center justify-center p-4">
      <form ref={dialog} role="dialog" aria-modal="true" aria-labelledby="verified-review-title" aria-busy={submitting} tabIndex={-1} onSubmit={submit} className="review-sheet flex w-full max-w-3xl max-h-[92dvh] flex-col overflow-hidden border border-[#EAE4D7] bg-white text-left shadow-xl">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#EAE4D7] px-5 py-4">
          <div><h2 id="verified-review-title" className="text-lg font-bold text-[#1A1612]">Đánh giá sản phẩm</h2><p className="text-xs text-[#7D715E] mt-1">Đơn hàng #{order.externalOrderSn}</p></div>
          <button type="button" disabled={submitting} aria-label="Đóng đánh giá" onClick={onClose} className="flex h-9 w-9 shrink-0 items-center justify-center border border-[#EAE4D7] bg-white text-[#7D715E] hover:bg-[#F3EFE6] disabled:opacity-50"><X className="w-4 h-4" /></button>
        </div>
        {products.length === 0 ? <p className="py-8 text-center text-sm text-[#7D715E]">Bạn đã đánh giá tất cả sản phẩm trong đơn này.</p> : <div className="min-h-0 overflow-y-auto overscroll-contain p-4 sm:p-5 space-y-4">
          {products.length > 1 && <label className="block text-xs font-bold">Sản phẩm
            <div className="mt-1.5">
              <Select disabled={submitting || checking} value={productId} onChange={(e) => { setProductId(e.target.value); setRating(0); setComment(''); clearFiles(); changeFiles([]); }} className="w-full text-xs font-medium">
                {products.map((item) => <option key={item.productId} value={item.productId}>{item.product?.title}</option>)}
              </Select>
            </div>
          </label>}
          <div className="border border-[#EAE4D7]">
            <div data-review-product className="flex items-center gap-4 bg-[#FAF8F5] p-3">
              <img src={getSafeProductImageUrl(selected?.product?.imageUrl, selected?.product?.title)}
                onError={handleProductImageError} alt={selected?.product?.title || 'Sản phẩm'}
                className="shrink-0 border border-[#EAE4D7] bg-white object-contain" />
              <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 break-words">
                  <p className="text-base font-semibold leading-snug">{selected?.product?.title}</p>
                  <p className="mt-1 text-sm text-[#7D715E]">{selected?.variant?.name || 'Phân loại tiêu chuẩn'}</p>
                </div>
                <span className="flex items-center gap-1.5 text-xs font-medium text-[#795A2D]">
                  <BadgeCheck size={17} /> Đã mua hàng
                </span>
              </div>
            </div>
            <div className="grid items-center justify-items-center gap-1 border-t border-[#EAE4D7] p-3 sm:grid-cols-[1fr_auto_1fr]">
              <span className="text-sm font-semibold sm:justify-self-start">Chất lượng sản phẩm</span>
              <div role="group" aria-label="Chọn số sao" className="flex">
                {[1,2,3,4,5].map(value => (
                  <button type="button" disabled={submitting} key={value}
                    className="grid size-11 place-items-center hover:bg-[#FBF5EB] focus-visible:outline-[#C59B58]"
                    onClick={() => setRating(value)} aria-pressed={rating === value} aria-label={`${value} sao`}>
                    <Star size={26} className={value <= rating ? 'fill-[#C59B58] text-[#C59B58]' : 'text-[#BDAB90]'} />
                  </button>
                ))}
              </div>
              <p aria-live="polite" className="text-sm font-medium text-[#795A2D] sm:justify-self-end sm:text-right">
                {rating === 0 ? 'Chọn số sao' : <>{rating}/5 · {['Rất không hài lòng', 'Không hài lòng', 'Bình thường', 'Hài lòng', 'Rất hài lòng'][rating - 1]}</>}
              </p>
            </div>
          </div>
          <div>
            <label className="block text-sm font-semibold">
              <span className="flex items-center justify-between">Nhận xét
                <span className="text-xs font-normal tabular-nums text-[#7D715E]">{comment.length}/1000</span>
              </span>
              <textarea disabled={submitting} required minLength={10} maxLength={1000} rows={4}
                value={comment} onChange={e => setComment(e.target.value)}
                placeholder="Bạn hài lòng điều gì về sản phẩm? (Ít nhất 10 ký tự)"
                className="mt-2 block w-full resize-y border border-[#EAE4D7] bg-white p-3 text-sm font-normal outline-none focus:border-[#C59B58]" />
            </label>
          </div>
          <ReviewMedia files={files} onChange={changeFiles} disabled={submitting || checking} onChecking={setChecking} />
        </div>}
        <div className="grid shrink-0 grid-cols-2 gap-3 px-4 py-3 sm:flex sm:justify-end sm:px-5 border-t border-[#EAE4D7]"><button type="button" disabled={submitting} onClick={onClose} className="min-h-11 px-4 sm:min-w-36 border border-[#EAE4D7] bg-white hover:bg-[#FBF5EB] text-sm font-semibold text-[#1A1612]">Để sau</button>{products.length > 0 && <button type="submit" disabled={submitting || checking || !productId || rating === 0 || comment.trim().length < 10} className="min-h-11 px-4 sm:min-w-36 bg-[#C59B58] hover:bg-[#B88E4F] disabled:opacity-50 text-[#1A1612] text-sm font-semibold flex justify-center items-center gap-2">{submitting && <Loader2 className="w-4 h-4 animate-spin" />}Gửi đánh giá</button>}</div>
      </form>
    </div>
  );
}
