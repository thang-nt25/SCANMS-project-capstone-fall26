import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { AlertCircle, Check, Send, ShieldCheck, Store, Ticket, X } from 'lucide-react';
import { couponService } from '../../services/coupon.service';
import { CouponProductPicker } from '../coupons/CouponProductPicker';

interface ProposeCouponInChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  storeId: string;
  storeName: string;
  onSuccess: (cardPayload: any) => void;
}

export function ProposeCouponInChatModal({
  isOpen,
  onClose,
  storeId,
  storeName,
  onSuccess,
}: ProposeCouponInChatModalProps) {
  const [code, setCode] = useState('');
  const [selection, setSelection] = useState<{ storeId: string; ids: string[] }>({ storeId, ids: [] });
  const productIds = selection.storeId === storeId ? selection.ids : [];
  const desiredPercent = 10;
  const validityDays = 30;
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialog = useRef<HTMLDivElement>(null);

  const trimmedCode = code.trim().toUpperCase();
  const isLengthValid = trimmedCode.length >= 4 && trimmedCode.length <= 20;
  const isAlphanumeric = /^[A-Z0-9]+$/.test(trimmedCode);
  const hasLetter = /[A-Z]/.test(trimmedCode);
  const isBanned = [
    'ADMIN',
    'SCANMS',
    'OFFICIAL',
    'SYSTEM',
    'SUPPORT',
    'ROOT',
    'MODERATOR',
    'STAFF',
    'HELPDESK',
    'VOUCHER',
    'PROMO',
    'DISCOUNT',
  ].some((word) => trimmedCode === word || trimmedCode.includes(word));

  const isCodeValid = isLengthValid && isAlphanumeric && hasLetter && !isBanned;
  const codeFeedback = isBanned ? 'Mã có từ không được phép.'
    : trimmedCode && !isLengthValid ? 'Mã cần từ 4 đến 20 ký tự.'
    : trimmedCode && (!isAlphanumeric || !hasLetter) ? 'Chỉ dùng chữ và số, có ít nhất một chữ cái.'
    : isCodeValid ? 'Mã hợp lệ'
    : '4–20 ký tự chữ và số, có ít nhất một chữ cái.';

  useEffect(() => {
    if (!isOpen) return;
    const previous = document.activeElement as HTMLElement | null;
    dialog.current?.focus({ preventScroll: true });
    return () => { previous?.focus({ preventScroll: true }); };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !loading) {
        onClose();
      }
      if (e.key !== 'Tab') return;
      const controls = dialog.current?.querySelectorAll<HTMLElement>('button:enabled, input:enabled, textarea:enabled');
      if (!controls?.length) return;
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeId) {
      setError('Không xác định được ID cửa hàng đối tác.');
      return;
    }
    if (!isCodeValid) {
      setError('Mã ưu đãi không hợp lệ (4-20 ký tự chữ và số, có ít nhất 1 chữ cái).');
      return;
    }
    if (!productIds.length) {
      setError('Vui lòng chọn sản phẩm áp dụng mã.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const startsAt = new Date().toISOString();
      const expiresAt = validityDays > 0
        ? new Date(Date.now() + validityDays * 24 * 60 * 60 * 1000).toISOString()
        : undefined;

      const res = await couponService.proposeCoupon({
        storeId,
        code: trimmedCode,
        discountType: 'PERCENTAGE',
        discountValue: desiredPercent,
        startsAt,
        expiresAt,
        scopeType: 'PRODUCTS',
        productIds,
        note: note.trim() || undefined,
      });

      const couponId = res?.coupon?.id || res?.id || res?.data?.id || (res as any)?.couponId;

      const cardPayload = {
        type: 'COUPON_PROPOSAL',
        couponId,
        code: trimmedCode,
        discountType: 'PERCENTAGE',
        discountValue: desiredPercent,
        desiredDiscount: desiredPercent,
        validityDays,
        startsAt,
        expiresAt,
        scopeType: 'PRODUCTS',
        note: note.trim() || undefined,
        storeId,
        storeName,
        status: 'PENDING_APPROVAL',
      };

      onSuccess(
        res?.chatMessage || {
          ...cardPayload,
          conversationId: res?.conversationId,
        }
      );
      onClose();
    } catch (err: any) {
      console.error('Lỗi khi đề xuất mã giảm giá:', err);
      setError(err?.response?.data?.message || 'Không thể gửi đề xuất lúc này. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-[#231D15]/40 p-4"
      onClick={event => {
        if (event.target === event.currentTarget && !loading) onClose();
      }}
    >
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="chat-coupon-title" tabIndex={-1}
        className="flex h-[min(760px,85dvh)] w-full max-w-[720px] flex-col overflow-hidden rounded-2xl border border-[#EAE4D7] bg-white text-left shadow-xl outline-none">
        <header className="flex shrink-0 items-center justify-between gap-3 border-b border-[#EAE4D7] px-5 py-5 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] text-[#B88E4F]"><Ticket size={19} aria-hidden="true" /></span>
            <div className="min-w-0">
              <h2 id="chat-coupon-title" className="text-lg font-semibold text-[#1A1612] sm:text-xl">Đề xuất mã ưu đãi KOL</h2>
              <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-xs text-[#7D715E]" title={storeName}><Store size={13} className="shrink-0" aria-hidden="true" /><span className="truncate">{storeName}</span></p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng đề xuất mã" disabled={loading}
            className="shrink-0 rounded-lg p-2 text-[#7D715E] hover:bg-[#F3EFE6] disabled:opacity-50">
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 sm:px-6">
            {error && (
              <div role="alert" className="mb-4 flex items-center gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#B91C1C]">
                <AlertCircle size={16} className="shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {storeId && <div className="mb-4"><CouponProductPicker key={storeId} storeId={storeId} selected={productIds} disabled={loading}
              onChange={ids => setSelection({ storeId, ids })} /></div>}
            <div className="grid gap-4 sm:grid-cols-2">
              <section aria-labelledby="chat-coupon-form-heading" className="flex min-w-0 flex-col rounded-xl border border-[#EAE4D7] bg-white">
                <h3 id="chat-coupon-form-heading" className="border-b border-[#EAE4D7] px-4 py-3 text-sm font-semibold text-[#1A1612]">Thông tin đề xuất</h3>
                <div className="grid flex-1 content-start gap-4 p-4">
                  <div>
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label htmlFor="in-chat-coupon-code" className="text-sm font-semibold text-[#1A1612]">Mã mong muốn <span className="text-[#DC2626]">*</span></label>
                      <span className="rounded-md bg-[#FAF8F5] px-1.5 py-0.5 text-[11px] text-[#7D715E] tabular-nums">{trimmedCode.length}/20</span>
                    </div>
                    <input id="in-chat-coupon-code" type="text" value={code}
                      onChange={event => setCode(event.target.value.toUpperCase().replace(/\s/g, ''))}
                      placeholder="VD: MAIVIP10" maxLength={20} autoComplete="off" spellCheck={false} required
                      aria-describedby="chat-coupon-code-rules"
                      aria-invalid={Boolean(trimmedCode) && !isCodeValid}
                      className="h-11 w-full rounded-lg border border-[#EAE4D7] bg-[#FAF8F5] px-3 font-mono text-sm font-semibold tracking-wide text-[#1A1612] outline-none focus:border-[#C59B58] focus:bg-white focus:ring-2 focus:ring-[#FBF5EB]"
                    />
                    <p id="chat-coupon-code-rules" className={`mt-1.5 flex min-h-8 items-start gap-1.5 text-xs leading-4 ${isBanned ? 'text-[#B91C1C]' : 'text-[#7D715E]'}`}>
                      {isCodeValid && <Check size={14} className="shrink-0 text-[#059669]" aria-hidden="true" />}
                      {codeFeedback}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Gợi ý mã ưu đãi">
                      {['VIP10', 'SALE10', 'DEAL5'].map(suggestion => <button key={suggestion} type="button" aria-pressed={trimmedCode === suggestion} onClick={() => setCode(suggestion)}
                        className="min-h-8 rounded-md border border-[#EAE4D7] bg-white px-2.5 font-mono text-xs text-[#715126] hover:border-[#C59B58] aria-pressed:border-[#C59B58] aria-pressed:bg-[#FBF5EB]">
                        {suggestion}
                      </button>)}
                    </div>
                  </div>
                  <div className="border-t border-[#EAE4D7] pt-3">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label htmlFor="in-chat-coupon-note" className="text-sm font-semibold text-[#1A1612]">Lời nhắn <span className="text-xs font-normal text-[#7D715E]">(tùy chọn)</span></label>
                      <span className="text-[11px] text-[#7D715E] tabular-nums">{note.length}/150</span>
                    </div>
                    <textarea id="in-chat-coupon-note" rows={3} value={note} onChange={event => setNote(event.target.value)}
                      placeholder="VD: Mã dùng cho video review" maxLength={150}
                      className="block w-full resize-none rounded-lg border border-[#EAE4D7] bg-[#FAF8F5] px-3 py-2.5 text-sm outline-none focus:border-[#C59B58] focus:bg-white focus:ring-2 focus:ring-[#FBF5EB]"
                    />
                  </div>
                </div>
              </section>

              <section className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-[#EAE4D7] bg-[#FAF8F5]" aria-labelledby="chat-coupon-terms">
                <h3 id="chat-coupon-terms" className="border-b border-[#EAE4D7] px-4 py-3 text-sm font-semibold text-[#1A1612]">Điều kiện ưu đãi</h3>
                <dl className="m-4 grid grid-cols-2 overflow-hidden rounded-lg border border-[#EAE4D7] bg-white text-xs">
                  {[
                    ['Phạm vi', 'Sản phẩm đã chọn'],
                    ['Mức giảm', '3%–20%'],
                    ['Lượt dùng', 'Không giới hạn trong hạn dùng'],
                    ['Hạch toán', 'Trừ doanh thu đơn hàng'],
                  ].map(([label, value]) => <div key={label} className="grid min-w-0 content-start gap-1 border-[#EAE4D7] p-2.5 even:border-l nth-[n+3]:border-t">
                    <dt className="text-[#7D715E]">{label}</dt><dd className="font-semibold leading-relaxed text-[#1A1612]">{value}</dd>
                  </div>)}
                </dl>
                <div className="mx-4 mb-4 mt-auto flex items-start gap-2.5 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] p-3 text-xs leading-5 text-[#715126]">
                  <ShieldCheck size={17} className="mt-0.5 shrink-0 text-[#B88E4F]" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="font-semibold text-[#1A1612]">Phê duyệt mã</p>
                    <p>Shop đặt mức giảm, giảm tối đa mỗi đơn, đơn tối thiểu và hạn dùng. System Manager duyệt trước khi kích hoạt.</p>
                  </div>
                </div>
              </section>
            </div>
          </div>

          <footer className="flex shrink-0 items-center justify-end gap-2.5 border-t border-[#EAE4D7] px-5 py-3 sm:px-6">
            <button type="button" onClick={onClose} disabled={loading}
              className="min-h-9 rounded-lg border border-[#EAE4D7] bg-white px-3 text-xs font-semibold text-[#7D715E] hover:bg-[#FAF8F5] disabled:opacity-50">
              Hủy
            </button>
            <button type="submit" disabled={loading || !isCodeValid || !productIds.length} aria-busy={loading}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#C59B58] bg-[#C59B58] px-3 text-xs font-semibold text-[#231D15] hover:enabled:bg-[#B88E4F] disabled:border-[#EEDFC6] disabled:bg-[#FBF5EB] disabled:text-[#7D715E]">
              <Send size={14} aria-hidden="true" /> {loading ? 'Đang gửi…' : 'Gửi đề xuất mã'}
            </button>
          </footer>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modalContent, document.body) : modalContent;
}
