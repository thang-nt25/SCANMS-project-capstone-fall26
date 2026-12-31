import { handleProductImageError } from '@/utils/image-fallback.utils';
import { useState } from 'react';
import { ChevronDown, ChevronRight, Package, Truck, X } from 'lucide-react';
import { getSafeProductImageUrl } from '../../utils/marketplace.utils';

export const customerOrderStatuses: Record<string, string> = {
  PENDING: 'Chờ xác nhận',
  SHIPPING: 'Đang giao hàng',
  DELIVERED: 'Đã giao hàng',
  COMPLETED: 'Hoàn tất',
  CANCELLED: 'Đã hủy',
  RETURN_REQUESTED: 'Yêu cầu trả hàng',
  DISPUTED: 'Đang khiếu nại',
  RETURNED: 'Đã trả hàng',
  REFUNDED: 'Đã hoàn tiền',
};

export type DraftOrder = {
  id: string;
  code: string;
  title: string;
  image?: string | null;
  status: string;
};
type SharedOrder = DraftOrder & {
  variant?: string;
  quantity?: number;
  extra: number;
  total: number;
  tracking: string;
  carrier: string;
};
type Share = {
  message: string;
  store: { name: string; logoUrl?: string };
  orders: SharedOrder[];
};

export function readOrderShare(text?: string): Share | null {
  if (!text?.includes('ORDER_SHARE')) return null;
  try {
    const data = JSON.parse(text);
    return data?.type === 'ORDER_SHARE' &&
      typeof data.message === 'string' &&
      typeof data.store?.name === 'string' &&
      Array.isArray(data.orders) &&
      data.orders.length &&
      data.orders.length <= 5 &&
      data.orders.every(
        (o: SharedOrder) =>
          o &&
          [o.id, o.code, o.title, o.status, o.tracking, o.carrier].every(
            (v) => typeof v === 'string',
          ) &&
          Number.isFinite(o.total) &&
          (!o.variant || typeof o.variant === 'string') &&
          (!o.image || typeof o.image === 'string') &&
          (!o.quantity || Number.isInteger(o.quantity)) &&
          Number.isInteger(o.extra),
      )
      ? data
      : null;
  } catch {
    return null;
  }
}

function Status({ value }: { value: string }) {
  return (
    <span
      className={
        'shrink-0 rounded-full px-2 py-1 text-xs font-semibold ' +
        (value === 'REFUNDED'
          ? 'bg-[#F0EAFB] text-[#62428C]'
          : 'bg-[#FBF0D8] text-[#82551C]')
      }
    >
      {customerOrderStatuses[value] || value}
    </span>
  );
}

function Photo({ order }: { order: DraftOrder }) {
  return (
    <img
      className="size-14 shrink-0 rounded-lg border border-[#EAE4D7] object-cover sm:size-16"
      src={getSafeProductImageUrl(order.image || undefined, order.title)}
      alt=""
      onError={handleProductImageError}
    />
  );
}

export function OrderDraft({
  orders,
  remove,
}: {
  orders: DraftOrder[];
  remove: (id: string) => void;
}) {
  const [open, setOpen] = useState(true);
  return (
    <section className="order-draft-panel mx-3 mt-2 border border-[#EAE4D7] bg-white text-sm text-[#1A1612]">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-2 bg-[#FBF5EB] px-3 py-2 font-semibold hover:bg-[#F3EFE6]"
      >
        <Package size={18} color="#B88E4F" />
        Đã chọn {orders.length} đơn hàng
        <ChevronDown
          size={17}
          className={'ml-auto ' + (open ? 'rotate-180' : '')}
        />
      </button>
      {open && (
        <div className="max-h-[min(26dvh,200px)] overflow-y-auto">
          {orders.map((o) => (
            <div
              key={o.id}
              className="flex items-center gap-3 border-t border-[#EAE4D7] px-3 py-2"
            >
              <Photo order={o} />
              <div className="min-w-0 flex-1">
                <strong className="block truncate">#{o.code}</strong>
                <span className="line-clamp-2 text-xs text-[#625744]">
                  {o.title}
                </span>
              </div>
              <Status value={o.status} />
              <button
                type="button"
                className="grid size-8 shrink-0 place-items-center text-[#7D715E] hover:bg-[#FBF5EB] hover:text-[#DC2626]"
                aria-label={'Bỏ đơn ' + o.code}
                onClick={() => remove(o.id)}
              >
                <X size={17} />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function OrderShare({
  data,
  buyer,
  avatar = false,
}: {
  data: Share;
  buyer: boolean;
  avatar?: boolean;
}) {
  const logo = avatar && buyer && (
    <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#FBF5EB] text-xs">
      {data.store.logoUrl ? (
        <img
          className="size-full object-cover"
          src={data.store.logoUrl}
          alt={data.store.name}
        />
      ) : (
        data.store.name.slice(0, 2)
      )}
    </span>
  );
  return (
    <div className="w-[400px] max-w-full space-y-2 text-left text-sm text-[#1A1612]">
      {data.message && (
        <div className="flex items-start gap-2">
          {logo}
          <p className="min-w-0 whitespace-pre-wrap rounded-xl border border-[#EAE4D7] bg-white px-3 py-2 [overflow-wrap:anywhere]">
            {data.message}
          </p>
        </div>
      )}
      {data.orders.map((o) => (
        <div key={o.id} className="flex items-start gap-2">
          {logo}
          <article className="min-w-0 flex-1 rounded-lg border border-[#EAE4D7] bg-white px-3">
            <div className="flex flex-wrap items-center gap-1.5 py-2">
              <Package size={17} color="#B88E4F" />
              <strong className="mr-auto break-all">#{o.code}</strong>
              <Status value={o.status} />
            </div>
            <div className="flex items-center gap-3 pb-2">
              <Photo order={o} />
              <div className="min-w-0">
                <strong className="line-clamp-2 leading-snug">{o.title}</strong>
                <div className="mt-1 text-xs text-[#7D715E]">
                  {[
                    o.variant,
                    o.quantity && 'SL ' + o.quantity,
                    o.extra > 0 && '+' + o.extra + ' sản phẩm',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EAE4D7] py-2">
              {o.tracking && (
                <span className="flex items-center gap-1 break-all text-xs">
                  <Truck size={16} color="#96692D" />
                  {o.carrier || 'Vận đơn'} · {o.tracking}
                </span>
              )}
              <strong className="ml-auto tabular-nums">
                {o.total.toLocaleString('vi-VN')} ₫
              </strong>
            </div>
            {buyer && (
              <a
                className="flex items-center justify-center gap-1 border-t border-[#EAE4D7] py-2 font-semibold text-[#855717]"
                href={'/customer/orders/' + encodeURIComponent(o.id)}
              >
                Xem chi tiết đơn hàng
                <ChevronRight size={16} />
              </a>
            )}
          </article>
        </div>
      ))}
    </div>
  );
}
