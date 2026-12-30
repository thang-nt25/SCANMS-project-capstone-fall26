import type { CreateCouponPayload } from '../../services/coupon.service';

export const COUPON_PROPOSAL_NOTE_LIMIT = 1000;
export const COUPON_PROPOSAL_NOTICE = 'Cửa hàng thiết lập mức giảm theo chính sách ngành, giảm tối đa mỗi đơn, đơn tối thiểu và hạn dùng, sau đó chuyển Quản lý vận hành duyệt mã.';

export function couponProposalCodeError(value: string) {
  const code = value.trim().toUpperCase();
  if (code.length < 4 || code.length > 20) return 'Mã cần từ 4 đến 20 ký tự.';
  if (!/^[A-Z0-9]+$/.test(code)) return 'Chỉ dùng chữ cái không dấu và số.';
  if (!/[A-Z]/.test(code)) return 'Mã cần có ít nhất một chữ cái.';
  if (['ADMIN', 'SCANMS', 'OFFICIAL', 'SYSTEM', 'SUPPORT', 'ROOT', 'MODERATOR', 'STAFF', 'HELPDESK', 'VOUCHER', 'PROMO', 'DISCOUNT'].some(word => code.includes(word)))
    return 'Tên mã chứa từ khóa không được phép.';
  return '';
}

export function buildCouponProposal(storeId: string, code: string, note: string): CreateCouponPayload {
  if (!storeId) throw new Error('Vui lòng chọn gian hàng đang hợp tác.');
  const error = couponProposalCodeError(code);
  if (error) throw new Error(error);
  if (note.length > COUPON_PROPOSAL_NOTE_LIMIT) throw new Error('Ghi chú không được quá 1000 ký tự.');
  return { storeId, code: code.trim().toUpperCase(), scopeType: 'STORE_WIDE', note: note.trim() || undefined };
}
