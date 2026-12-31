import { Link } from 'react-router-dom';
import { MessageCircle, Store, type LucideIcon } from 'lucide-react';
import type { CustomerOrder } from '../../services/customer.service';

export function CustomerOrderSummary({
  order,
  statusLabel,
  statusIcon: StatusIcon,
  onChat,
}: {
  order: CustomerOrder;
  statusLabel: string;
  statusIcon: LucideIcon;
  onChat: () => void;
}) {
  const completed = statusLabel === 'Hoàn thành' || statusLabel === 'Đã giao hàng';
  const iconColor = order.status === 'CANCELLED' ? '#DC2626'
    : order.returnRequest?.status === 'REQUESTED' ? '#D97706'
    : completed ? '#059669' : '#B88E4F';
  return (
    <header className="flex flex-wrap items-center gap-3 px-4 py-3 text-sm">
      <strong className="flex items-center gap-2 min-w-0 text-base">
        <Store size={20} className="shrink-0 text-[#B88E4F]" />
        <span className="truncate">{order.store?.name || 'Cửa hàng chính hãng'}</span>
      </strong>
      <button type="button" onClick={onChat} className="flex items-center gap-2 hover:text-[#946B30]">
        <MessageCircle size={16} color="#B88E4F"/> Chat
      </button>
      <Link to={`/shops/${order.store?.slug || order.storeId}`} className="flex items-center gap-2 border-l border-[#EAE4D7] pl-3 hover:text-[#946B30]">
        <Store size={16} color="#B88E4F"/> Xem Shop
      </Link>
      <span className="ml-auto flex items-center gap-2 font-semibold">
        <StatusIcon size={18} color={iconColor} />
        {statusLabel}
      </span>
    </header>
  );
}
