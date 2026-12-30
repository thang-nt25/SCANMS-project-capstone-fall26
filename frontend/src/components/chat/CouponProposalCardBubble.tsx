import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, Clock3, Copy, Ticket } from 'lucide-react';
import { toast } from 'sonner';
import { type CouponProposalCard } from '@/utils/chat-explorer';
import { useEffect, useRef, useState } from 'react';
import api from '@/services/api';
import { useVisibleRefresh } from '@/hooks/useVisibleRefresh';

interface CouponProposalCardProps {
  card: CouponProposalCard;
  isShop: boolean;
  storeName?: string;
}

const formatMoney = (value: number) => `${value.toLocaleString('vi-VN')} ₫`;

export function CouponProposalCardBubble({ card: snapshot, isShop, storeName }: CouponProposalCardProps) {
  const navigate = useNavigate();
  const [current, setCurrent] = useState<Partial<CouponProposalCard> | null>(null);
  const requestVersion = useRef(0);
  useEffect(() => {
    setCurrent(null);
    requestVersion.current++;
    return () => { requestVersion.current++; };
  }, [snapshot.couponId]);
  useVisibleRefresh(async () => {
    const version = requestVersion.current;
    const response = await api.get(`/coupons/${snapshot.couponId}/chat-status`, {
      headers: { 'x-skip-cache': 'true' },
    });
    if (version === requestVersion.current) setCurrent(response.data);
  }, Boolean(snapshot.couponId), true);
  const card = { ...snapshot, ...current };
  const approved = card.status === 'ACTIVE' || card.status === 'APPROVED'
    || (!current && card.type === 'COUPON_PROPOSAL_APPROVED');
  const rejected = card.status === 'REJECTED';
  const waitingManager = card.status === 'PENDING_ADMIN_APPROVAL';
  const canReview = isShop && card.status === 'PENDING_APPROVAL' && card.couponId;
  const statusLabel = ({ PAUSED: 'Tạm ngừng', EXPIRED: 'Đã hết hạn', BLOCKED: 'Đã ngừng',
    DELETED: 'Đã xóa', PENDING_BLOCK_APPROVAL: 'Chờ duyệt ngừng' } as Record<string, string>)[card.status || '']
    || (approved ? 'Đã duyệt' : rejected ? 'Đã từ chối' : waitingManager ? 'Chờ Quản lý' : 'Chờ Cửa hàng');
  const discount = card.discountValue ?? card.discountPercent ?? card.desiredDiscount;
  const discountText = discount === undefined
    ? undefined
    : card.discountType === 'FIXED_AMOUNT' ? formatMoney(discount) : `${discount}%`;
  const expiresAt = card.expiresAt ? new Date(card.expiresAt) : null;
  const validity = expiresAt && Number.isFinite(expiresAt.getTime())
    ? expiresAt.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
    : card.validityDays ? `${card.validityDays} ngày` : undefined;

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(card.code);
      toast.success('Đã sao chép mã ưu đãi');
    } catch {
      toast.error('Không sao chép được mã ưu đãi');
    }
  };

  return (
    <article className="coupon-chat-proposal w-[300px] max-w-full overflow-hidden rounded-xl border border-[#EAE4D7] bg-white text-left text-[#1A1612]">
      <header className="coupon-chat-proposal-heading">
        <span className="coupon-chat-proposal-icon"><Ticket size={17} aria-hidden="true" /></span>
        <strong>Mã ưu đãi CTV</strong>
        <span className="coupon-chat-proposal-status" data-state={rejected ? 'rejected' : approved ? 'approved' : 'pending'}>
          {statusLabel}
        </span>
      </header>
      <div className="space-y-2 px-3 py-3 text-xs">
        {card.code && (
          <div className="coupon-chat-proposal-code">
            <strong className="min-w-0 break-all font-mono text-sm">{card.code}</strong>
            <button type="button" onClick={copyCode} title="Sao chép mã" aria-label="Sao chép mã"
              className="grid size-7 shrink-0 place-items-center rounded-md text-[#795522] hover:bg-[#FBF5EB]">
              <Copy size={14} />
            </button>
          </div>
        )}
        <p className="break-words text-[#7D715E]">
          {[card.storeName || storeName, card.scopeType === 'STORE_WIDE' || card.scopeType === 'STORE' ? 'Toàn cửa hàng'
            : card.scopeType === 'PRODUCTS' ? 'Sản phẩm đã chọn' : undefined].filter(Boolean).join(' · ')}
        </p>
        {card.productNames?.length ? <p className="break-words text-[#7D715E]">{card.productNames.join(', ')}</p> : null}
        {discountText && <p>{approved ? 'Mức giảm' : 'Mức giảm đề xuất'} · <strong>{discountText}</strong></p>}
        {validity && <p>Hiệu lực · <strong>{validity}</strong></p>}
        {card.minimumOrderAmount !== undefined && <p>Đơn tối thiểu · {formatMoney(card.minimumOrderAmount)}</p>}
        {card.maximumDiscountAmount !== undefined && <p>Giảm tối đa · {formatMoney(card.maximumDiscountAmount)}</p>}
        {card.note && <p className="whitespace-pre-wrap break-words border-t border-[#EAE4D7] pt-2">{card.note}</p>}
      </div>
      {canReview && (
        <footer className="coupon-chat-proposal-footer">
          <button type="button"
            onClick={() => navigate(`/merchant/promotions?tab=creator-incentives&reviewCouponId=${encodeURIComponent(canReview)}`)}
            className="flex min-h-9 w-full items-center justify-center gap-2 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-3 text-xs font-semibold text-[#795522] hover:bg-[#F3EFE6]">
            Thiết lập & gửi duyệt <ArrowUpRight size={14} />
          </button>
        </footer>
      )}
      {!isShop && ['PENDING_APPROVAL', 'PENDING_ADMIN_APPROVAL'].includes(card.status || '') && (
        <footer className="coupon-chat-proposal-footer">
          <div className="coupon-chat-proposal-waiting">
            <Clock3 size={14} aria-hidden="true" />
            {waitingManager ? 'Chờ Quản lý xét duyệt' : 'Chờ Cửa hàng thiết lập ưu đãi'}
          </div>
        </footer>
      )}
    </article>
  );
}
