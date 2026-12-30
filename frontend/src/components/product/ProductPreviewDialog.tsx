import './product-workspace.css';
import { useState } from 'react';
import type { Product } from '../../services/product.service';
import { formatMoney, getSafeProductImageUrl } from '../../utils/marketplace.utils';
import { handleProductImageError } from '../../utils/image-fallback.utils';
import { Badge } from '../ui/Badge';
import { Modal } from '../ui/Modal';
import { Info, Coins, Users } from 'lucide-react';

export function ProductPreviewDialog({ product, onClose, onEdit, onCost, onSuggestKol }: { product: Product; onClose: () => void; onEdit?: () => void; onCost?: () => void; onSuggestKol?: () => void }) {
  const [selectedImage, setSelectedImage] = useState(0);
  const [variantId, setVariantId] = useState<string | null>(null);
  const variants = (product.variants ?? []).filter(variant => variant.isActive !== false);
  const variant = variants.find(item => item.id === variantId);
  const images = [...new Set([product.imageUrl, ...(product.subImages ?? []), ...(product.mediaAssets ?? []).map(item => item.urlOrContent), ...variants.map(item => item.imageUrl)].filter((url): url is string => Boolean(url)).map(url => getSafeProductImageUrl(url)))];
  const prices = variants.length ? variants.map(item => Number(item.price ?? product.price)) : [Number(product.price)];
  const minimum = Math.min(...prices), maximum = Math.max(...prices);
  const floors = variants.map(item => Number(item.floorPrice ?? product.floorPrice ?? 0)).filter(value => value > 0);
  const floor = floors.length ? Math.min(...floors) : Number(product.floorPrice || 0);
  const status = product.moderationStatus === 'DRAFT' ? 'Chờ duyệt' : product.moderationStatus === 'REJECTED' ? 'Bị từ chối' : product.isActive === false ? 'Tạm ngừng' : product.stockQuantity === 0 ? 'Hết hàng' : 'Đang bán';
  const unavailable = product.moderationStatus && product.moderationStatus !== 'APPROVED'
    ? 'Gợi ý CTV khả dụng sau khi sản phẩm được duyệt và bật bán.'
    : product.isActive === false ? 'Bật bán lại sản phẩm để xem gợi ý CTV.' : '';
  return <Modal isOpen onClose={onClose} title="Xem trước sản phẩm" subtitle={product.moderationStatus === 'DRAFT' ? 'Bản xem trước trước khi gửi duyệt' : 'Bản xem trước thông tin sản phẩm'} maxWidth="5xl" stickyHeader overlayClassName="product-preview-overlay" className="product-preview-v2 product-dialog-v2 product-preview-reference" bodyClassName="product-preview-body" footer={<div className="product-dialog-buttons">{onSuggestKol && unavailable && <p id="match-reason">{unavailable}</p>}
    {onCost && <button type="button" onClick={onCost}><Coins size={16}/>Giá vốn sản phẩm</button>}
    {onSuggestKol && <button type="button" disabled={!!unavailable} aria-describedby={unavailable ? "match-reason" : undefined} onClick={onSuggestKol}><Users size={16} strokeWidth={2}/>Gợi ý CTV phù hợp</button>}
    {!onCost && !onSuggestKol && <>    {onEdit && <button type="button" onClick={onEdit}>Quay lại chỉnh sửa</button>}<button type="button" className="product-primary" onClick={onClose}>Đóng xem trước</button></>}</div>}>
    <div className="product-preview-layout">
      <div className="product-preview-gallery"><img src={getSafeProductImageUrl(images[selectedImage])} alt={product.title} onError={handleProductImageError}/><div className="product-preview-thumbnails">{images.map((url,index) => <button type="button" key={url} aria-label={`Xem ảnh ${index + 1}`} aria-pressed={selectedImage === index} onClick={() => setSelectedImage(index)}><img src={url} alt="" onError={handleProductImageError}/></button>)}</div></div>
      <div className="product-preview-information">
        <div className="preview-meta">{product.store?.name && <strong className="product-preview-store">{product.store.name}</strong>}<p className="product-preview-sku">SKU: {variant?.sku || product.sku}</p></div>
        <h4>{product.title}</h4>
        <dl className="product-preview-identity"><div><dt>Trạng thái</dt><dd><Badge variant={product.moderationStatus === 'REJECTED' ? 'danger' : 'amber'}>{status}</Badge></dd></div><div><dt>Giá bán</dt><dd className="product-preview-price">{variant ? formatMoney(variant.price ?? product.price) : `${minimum.toLocaleString('vi-VN')}${maximum > minimum ? ` – ${maximum.toLocaleString('vi-VN')}` : ''} ₫`}</dd></div>
        {variants.length > 0 && <div><dt>Phiên bản</dt><dd className="product-preview-variants" data-product-variants>{variants.map(item => <button type="button" key={item.id} aria-pressed={variantId === item.id} onClick={() => {setVariantId(item.id); if(item.imageUrl) {const index = images.indexOf(getSafeProductImageUrl(item.imageUrl));if(index >= 0)setSelectedImage(index);}}}>{item.name}</button>)}</dd></div>}
        <div><dt>Tồn kho</dt><dd><strong>{variant ? variant.stockQuantity ?? 0 : product.stockQuantity ?? 0}</strong></dd></div></dl>
        {product.moderationStatus === 'REJECTED' && product.moderationReason && <p className="product-preview-rejection">{product.moderationReason}</p>}
        {product.description && <p className="product-preview-description">{product.description}</p>}
        <dl className="product-preview-specs"><div><dt>Xuất xứ</dt><dd>{product.origin || 'Chưa bổ sung'}</dd></div><div><dt>Thành phần</dt><dd>{product.ingredients || 'Chưa bổ sung'}</dd></div><div><dt>Đóng gói</dt><dd>{product.packageWeight ? `${product.packageWeight} g` : 'Theo từng phân loại'}</dd></div></dl>
        <div className="product-preview-internal"><strong>Thông tin nội bộ <Info size={16}/></strong><div className="preview-financials">
          <span>Giá sàn <b>{floor ? `từ ${formatMoney(floor)}` : 'Chưa bổ sung'}</b></span>
          <span>Thù lao cơ sở <b>{Number(product.customCommissionRate ?? 0)}%</b></span>
        </div></div>
      </div>
    </div>
  </Modal>;
}
