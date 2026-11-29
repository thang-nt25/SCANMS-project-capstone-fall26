import { CheckCircle2, Package, Ticket } from 'lucide-react';

const money = (value: number) => `${value.toLocaleString('vi-VN')} ₫`;
export function ProductPurchaseSummary({ price, stock, inStock, needsVariantChoice, inactive, quantity, voucher }: {
  price: number; stock: number; inStock: boolean;
  needsVariantChoice: boolean; inactive: boolean; quantity: number;
  voucher?: { code: string; discount: number; total: number };
}) {
  const available = inStock && !inactive;
  const availabilityLabel = inactive ? 'Tạm ngừng kinh doanh' : !available ? 'Tạm hết hàng' :
    needsVariantChoice ? 'Có phân loại còn hàng' : 'Còn hàng';

  return <div className="product-purchase-summary mb-3 rounded-2xl border border-[#EEDFC6] bg-[#FBF5EB] px-3.5 py-3 text-[#1A1612] sm:px-5 sm:py-4" data-product-price-panel>
    <div className="pps-prices flex flex-wrap items-center justify-between gap-x-4 gap-y-2" data-product-availability>
      <div className="grid min-w-0 gap-1">
        <span className="pps-price-label text-xs font-medium text-[#7D715E]">{needsVariantChoice ? 'Giá từ' : 'Giá bán'}</span>
        <strong className="pps-price text-[clamp(1.625rem,3vw,2.125rem)] leading-tight font-bold tracking-tight tabular-nums text-[#805920]">{money(price)}</strong>
      </div>
      <div className="flex flex-col items-start gap-1 sm:items-end" role="status" aria-live="polite">
        <span className="pps-stock inline-flex items-center gap-1.5 rounded-full border border-[#EEDFC6] bg-white px-3 py-1 text-xs font-semibold">
          {available ? <CheckCircle2 size={14} className="shrink-0 text-[#059669]" aria-hidden="true" /> : <Package size={14} className="shrink-0 text-[#7D715E]" aria-hidden="true" />}
          {availabilityLabel}
        </span>
        {available && !needsVariantChoice && (
          <span className="px-1 text-xs text-[#7D715E]">Còn {stock.toLocaleString('vi-VN')} sản phẩm</span>
        )}
      </div>
    </div>
    {voucher && <div className="pps-voucher mt-2.5 border-t border-[#EEDFC6] pt-2.5 [&>div]:flex [&>div]:flex-wrap [&>div]:items-center [&>div]:justify-between [&>div]:gap-x-3 [&>div]:gap-y-[5px] [&>div>span]:text-[11px] [&>div>span]:text-[#7D715E] [&_strong]:whitespace-nowrap [&_strong]:text-xl [&_strong]:font-bold [&_strong]:leading-[1.3] [&_strong]:text-[#8A642C] [&_p]:mt-[5px] [&_p]:mb-0 [&_p]:flex [&_p]:items-center [&_p]:gap-1.5 [&_p]:text-[11px] [&_p]:text-[#8A642C] [&_p]:[overflow-wrap:anywhere] [&_p_svg]:shrink-0 [&_small]:mt-[5px] [&_small]:block [&_small]:text-[10px] [&_small]:leading-[1.6] [&_small]:text-[#7D715E]" data-product-voucher-total aria-live="polite">
      <div><span>Tạm tính sau voucher · {quantity} sản phẩm</span><strong>{money(voucher.total)}</strong></div>
      <p><Ticket size={13} /><span>{voucher.code} · Giảm {money(voucher.discount)}</span></p>
      <small>Mã được kiểm tra khi thanh toán. Chưa gồm phí giao hàng.</small>
    </div>}
  </div>;
}
