import { useState } from 'react';
import { ShoppingBag, ChevronRight } from 'lucide-react';

export interface ProductInquiryCardData {
  type: 'PRODUCT_INQUIRY';
  productId: string;
  productTitle: string;
  productImage?: string;
  productPrice?: number;
  productSku?: string;
  commissionRate?: number;
  message?: string;
}

export function ProductInquiryCardBubble({ card, suggested }: {
  card: ProductInquiryCardData;
  isMine: boolean;
  suggested?: boolean;
}) {
  const [failedImage, setFailedImage] = useState<string | null>(null);
  return (
    <article className="product-inquiry-card">
      <header>
        <span><ShoppingBag size={16} aria-hidden="true" /></span>
        <strong>{suggested ? 'Sản phẩm gợi ý' : 'Trao đổi sản phẩm'}</strong>
        {card.commissionRate != null && <small>Hoa hồng {card.commissionRate}%</small>}
      </header>
      <div className="inquiry-item">
        <div className="inquiry-photo">
          {card.productImage && failedImage !== card.productImage ? (
            <img src={card.productImage} alt={card.productTitle} onError={() => setFailedImage(card.productImage || null)} />
          ) : <ShoppingBag size={24} aria-hidden="true" />}
        </div>
        <div className="min-w-0">
          <h4 title={card.productTitle}>{card.productTitle}</h4>
          {card.productSku && <p>SKU: {card.productSku}</p>}
          {typeof card.productPrice === 'number' && <strong>{card.productPrice.toLocaleString('vi-VN')} ₫</strong>}
        </div>
      </div>
      {card.message?.trim() && <blockquote>{card.message}</blockquote>}
      <a href={`/products/${encodeURIComponent(card.productSku || card.productId)}`} target="_blank" rel="noopener noreferrer">
        Xem chi tiết sản phẩm <ChevronRight size={16} aria-hidden="true" />
      </a>
    </article>
  );
}
