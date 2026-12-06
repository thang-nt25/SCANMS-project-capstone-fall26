import { useState } from 'react';
import type { Product } from '../../services/product.service';
import { formatMoney, getSafeProductImageUrl } from '../../utils/marketplace.utils';
import { handleProductImageError } from '../../utils/image-fallback.utils';
import { Badge } from '../ui/Badge';
import { Modal } from '../ui/Modal';

interface ProductPreviewDialogProps {
  product: Product;
  onClose: () => void;
}

export function ProductPreviewDialog({ product, onClose }: ProductPreviewDialogProps) {
  const [selectedImage, setSelectedImage] = useState(0);
  const variants = (product.variants ?? []).filter((variant) => variant.isActive !== false);
  const images = [...new Set(
    [product.imageUrl, ...(product.subImages ?? []), ...variants.map((variant) => variant.imageUrl)]
      .filter((url): url is string => Boolean(url))
      .map((url) => getSafeProductImageUrl(url)),
  )];
  const status = product.moderationStatus === 'DRAFT'
    ? { label: 'Chờ kiểm duyệt', variant: 'warning' as const }
    : product.moderationStatus === 'REJECTED'
      ? { label: 'Bị từ chối', variant: 'danger' as const }
      : { label: 'Tạm dừng', variant: 'neutral' as const };

  return (
    <Modal isOpen onClose={onClose} title="Xem trước sản phẩm" maxWidth="3xl" stickyHeader>
      <div className="flex flex-col gap-5 sm:flex-row">
        <div className="w-full max-w-56 shrink-0 self-center sm:self-start">
          <img
            src={getSafeProductImageUrl(images[selectedImage])}
            alt={product.title}
            onError={handleProductImageError}
            className="aspect-square w-full rounded-xl border border-[#EAE4D7] bg-[#FAF8F5] object-contain"
          />
          {images.length > 1 && (
            <div className="mt-2 flex gap-2 overflow-x-auto">
              {images.map((url, index) => (
                <button
                  key={url}
                  type="button"
                  aria-label={`Xem ảnh ${index + 1}`}
                  aria-pressed={selectedImage === index}
                  onClick={() => setSelectedImage(index)}
                  className="size-12 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-[#EAE4D7] aria-pressed:border-[#B88E4F]"
                >
                  <img src={url} alt="" onError={handleProductImageError} className="size-full object-contain" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <Badge variant={status.variant}>{status.label}</Badge>
          <h4 className="wrap-anywhere text-lg font-bold text-[#1A1612]">{product.title}</h4>
          <div className="text-sm text-[#7D715E]">{product.sku}</div>
          <div className="text-lg font-semibold tabular-nums text-[#1A1612]">{formatMoney(product.price)}</div>
          <div className="text-sm text-[#7D715E]">Tồn kho {product.stockQuantity}</div>
          {product.moderationStatus === 'REJECTED' && product.moderationReason && (
            <p className="wrap-anywhere text-sm text-[#DC2626]">{product.moderationReason}</p>
          )}
          {product.description && (
            <p className="wrap-anywhere whitespace-pre-line text-sm leading-6 text-[#7D715E]">{product.description}</p>
          )}
        </div>
      </div>
      {variants.length > 0 && (
        <section data-product-variants className="mt-5 border-t border-[#EAE4D7] pt-4">
          <h4 className="text-sm font-semibold text-[#1A1612]">Phân loại sản phẩm ({variants.length})</h4>
          <ul className="mt-2 divide-y divide-[#EAE4D7] rounded-xl border border-[#EAE4D7]">
            {variants.map((variant) => (
              <li key={variant.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
                <div className="min-w-0 wrap-anywhere text-[#1A1612]">
                  <p className="font-medium">{variant.name}</p>
                  <p className="text-xs text-[#7D715E]">{variant.sku}</p>
                </div>
                <div className="flex flex-wrap gap-x-3 tabular-nums">
                  <span className="font-medium text-[#1A1612]">{formatMoney(variant.price ?? product.price)}</span>
                  {variant.stockQuantity !== undefined && (
                    <span className="text-[#7D715E]">Tồn {variant.stockQuantity}</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Modal>
  );
}
