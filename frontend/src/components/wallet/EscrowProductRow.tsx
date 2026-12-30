import { useState } from 'react';
import { createPortal } from 'react-dom';
import { Info } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { handleProductImageError } from '@/utils/image-fallback.utils';

interface ProductLine {
  quantity: number;
  unitPrice: string;
  incomeState?: string;
  refundedQuantity?: number;
  remainingQuantity?: number;
  returnId?: string | null;
  product: { title: string; imageUrl?: string | null };
  variant?: { name: string } | null;
}
export function EscrowProductRow({ line, showIncome, storeName, compact = false }: { line: ProductLine; showIncome?: boolean; storeName?: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const refunded = line.incomeState === 'REFUNDED';
  const label = refunded ? 'Đã hoàn tiền' : line.incomeState === 'HELD' ? 'Tạm giữ'
    : line.incomeState === 'PARTIALLY_REFUNDED' ? 'Hoàn một phần' : line.incomeState === 'EXCHANGED' ? 'Đã đổi hàng' : 'Được tính';
  const detail = refunded ? 'Đã hoàn tiền cho khách hàng. Sản phẩm này không còn được tính thù lao CTV.'
    : line.incomeState === 'HELD' ? 'Hồ sơ đổi trả, tranh chấp hoặc hoàn tiền chưa hoàn tất. Thù lao tiếp tục được tạm giữ để đối soát.'
    : line.incomeState === 'PARTIALLY_REFUNDED' ? `Đã hoàn ${line.refundedQuantity}/${line.quantity} sản phẩm. ${line.remainingQuantity} sản phẩm còn lại tiếp tục được xét thù lao.`
    : line.incomeState === 'EXCHANGED' ? 'Đổi hàng 1–1 đã hoàn tất. Thù lao được bảo lưu và tiếp tục xét điều kiện đối soát.'
    : 'Sản phẩm này chưa bị loại khỏi phần tính thù lao do hoàn tiền. Tiền chỉ được giải tỏa khi đủ điều kiện đối soát; phần thêm thỏa thuận cần đạt chỉ tiêu.';
  const name = line.product.title.trim();
  const variant = line.variant?.name.trim();
  const title = variant && !name.toLocaleLowerCase('vi').includes(variant.toLocaleLowerCase('vi'))
    ? name + ' ' + variant : name;
  return <>
    {compact ? (
      <button type="button" className="escrow-product-compact" title={title}
        aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
        {line.product.imageUrl && <img src={line.product.imageUrl} onError={handleProductImageError} alt=""/>}
        <span>
          <strong>{title.charAt(0).toLocaleUpperCase('vi') + title.slice(1)}</strong>
          <span className="escrow-store-name">{storeName}</span>
        </span>
      </button>
    ) : (
    <div className="flex min-w-0 items-start gap-2 py-1.5" data-escrow-product-state={line.incomeState}>
      {line.product.imageUrl && <img src={line.product.imageUrl} onError={handleProductImageError} alt="" className="size-9 shrink-0 rounded-lg border border-[#EAE4D7] bg-white object-contain" />}
      <div className="min-w-0 flex-1">
        <strong title={line.product.title} className="block text-xs font-semibold leading-[18px]">{line.product.title}</strong>
        <div className="mt-1 flex min-w-0 items-center gap-1.5 text-[10px] leading-4 text-[#7D715E]">
          <span title={line.variant?.name || 'Không có biến thể'} className="min-w-0 flex-1 truncate">{line.variant?.name || 'Không có biến thể'}</span>
          <span className="shrink-0 tabular-nums">×{line.quantity}</span>
          {showIncome && line.incomeState && <button type="button" aria-label={`Chi tiết thù lao: ${line.product.title}`} aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)} className={`inline-flex min-h-6 shrink-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C59B58] ${refunded ? 'border-[#FECACA] bg-[#FEF2F2] text-[#B91C1C]' : 'border-[#EAE4D7] bg-[#FAF8F5] text-[#715126]'}`}>
            {label}<Info size={11} aria-hidden="true" />
          </button>}
        </div>
      </div>
      <span className="shrink-0 pt-0.5 text-right text-xs font-semibold leading-[18px] tabular-nums text-[#1A1612]" aria-label="Đơn giá">{Number(line.unitPrice).toLocaleString('vi-VN')} đ</span>
    </div>
    )}
    {open && createPortal(<Modal isOpen title="Thù lao theo sản phẩm" subtitle={line.product.title} maxWidth="lg" stickyHeader onClose={() => setOpen(false)} bodyClassName="p-4 sm:p-6" footer={line.returnId ? <a href={`/admin/returns/${encodeURIComponent(line.returnId)}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] px-4 text-sm font-medium text-[#715126]">Xem hồ sơ đổi trả ↗</a> : undefined}>
      <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-5 gap-y-3 text-sm">
        <dt className="text-[#7D715E]">Phân loại</dt><dd className="m-0 break-words">{line.variant?.name || 'Không có biến thể'}</dd>
        <dt className="text-[#7D715E]">Số lượng</dt><dd className="m-0">{line.quantity}</dd>
        <dt className="text-[#7D715E]">Đơn giá</dt><dd className="m-0 tabular-nums">{Number(line.unitPrice).toLocaleString('vi-VN')} đ</dd>
        <dt className="text-[#7D715E]">Trạng thái</dt><dd className={`m-0 font-medium ${refunded ? 'text-[#B91C1C]' : 'text-[#715126]'}`}>{label}</dd>
      </dl>
      {line.incomeState && <p className="mb-0 mt-5 rounded-xl border border-[#EAE4D7] bg-[#FAF8F5] p-3 text-sm leading-6 text-[#7D715E]">{detail}</p>}
    </Modal>, document.body)}
  </>;
}
