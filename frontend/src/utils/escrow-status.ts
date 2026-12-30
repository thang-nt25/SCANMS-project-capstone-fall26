import { escrowAmounts, type EscrowAmounts } from './escrow-amounts';

type EscrowState = EscrowAmounts & { availableAt: string };

export function escrowStandardStatus(item: EscrowAmounts): string {
  if (['APPROVED', 'PAID'].includes(item.status || '')) return 'Đã nhận tiền';
  if (item.status === 'REVERSED') return 'Đã thu hồi';
  return '';
}

export function escrowDealStatus(item: EscrowState, now: number): string {
  if (item.status === 'REVERSED' || item.dealBonusStatus === 'CLAWED_BACK') return 'Đã thu hồi';
  if (item.dealBonusStatus === 'FORFEITED') return 'Không được giải ngân';
  if (item.dealBonusStatus === 'RELEASED') return 'Đã giải tỏa chênh lệch thỏa thuận';
  if (escrowAmounts(item).deal === 0) return 'Không có chênh lệch thỏa thuận đang giữ';
  const deadline = Date.parse(item.availableAt);
  const mature = Number.isFinite(deadline) && deadline <= now;
  if (item.dealBonusStatus === 'QUALIFIED') return mature ? 'Đủ chỉ tiêu · chờ giải tỏa' : 'Đủ chỉ tiêu · chờ đủ 14 ngày';
  if (item.dealBonusStatus === 'PENDING_KPI') return mature ? 'Thỏa thuận chờ chỉ tiêu' : 'Chờ chỉ tiêu & đủ 14 ngày';
  return 'Chưa xác định trạng thái thỏa thuận';
}

export function escrowSettlementStatus(item: EscrowState, now: number): string {
  if (item.status === 'REVERSED') return 'Đã thu hồi thù lao';
  if (['APPROVED', 'PAID'].includes(item.status || '')) {
    const deal = escrowAmounts(item).deal;
    return `Đã giải tỏa thù lao tiêu chuẩn${deal !== null && deal > 0 ? ` · ${escrowDealStatus(item, now)}` : ''}`;
  }
  const remaining = Date.parse(item.availableAt) - now;
  if (!Number.isFinite(remaining)) return 'Chưa xác định thời hạn';
  if (remaining <= 0) return item.status === 'PENDING'
    ? 'Đã đủ 14 ngày · chưa giải tỏa thù lao tiêu chuẩn'
    : 'Đã đủ 14 ngày · cần kiểm tra trạng thái giải tỏa';
  const minutes = Math.ceil(remaining / 60000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes % 1440 / 60);
  return days > 0 ? `Còn ${days} ngày ${hours} giờ` : hours > 0 ? `Còn ${hours} giờ ${minutes % 60} phút` : `Còn ${minutes} phút`;
}
