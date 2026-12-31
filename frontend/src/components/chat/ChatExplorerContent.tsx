import { ChevronRight, ShoppingBag } from 'lucide-react';
import { handleProductImageError } from '@/utils/image-fallback.utils';
import { Fragment } from 'react';
import { chatContentText, chatContentUrl, parseChatContent } from '@/utils/chat-explorer';
import { ProductInquiryCardBubble, type ProductInquiryCardData } from './ProductInquiryCardBubble';
import { CouponVoucherCardBubble, type CouponVoucherCardData } from './CouponVoucherCardBubble';

export function Highlight({ text, query }: { text: string; query: string }) {
  if (!query) return <>{text}</>;
  const parts = [];
  let offset = 0;
  const lower = text.toLocaleLowerCase();
  let at = lower.indexOf(query.toLocaleLowerCase());
  while (at >= 0) {
    parts.push(<Fragment key={at}>{text.slice(offset, at)}<mark className="rounded bg-[#EEDFC6] text-[#1A1612]">{text.slice(at, at + query.length)}</mark></Fragment>);
    offset = at + query.length;
    at = lower.indexOf(query.toLocaleLowerCase(), offset);
  }
  return <>{parts}{text.slice(offset)}</>;
}

export function ChatExplorerContent({ text, query, compact = false }: { text: string; query: string; compact?: boolean }) {
  const card = parseChatContent(text);
  if (card?.type === 'PRODUCT_INQUIRY' && typeof card.productId === 'string' && card.productId && typeof card.productTitle === 'string') {
    if (compact) {
      const sku = typeof card.productSku === 'string' && card.productSku;
      return <>
        <a className="explorer-product" href={`/products/${encodeURIComponent(sku || card.productId)}`} target="_blank" rel="noopener noreferrer">
          {typeof card.productImage === 'string' && card.productImage
            ? <img loading="lazy" alt="" src={card.productImage} onError={handleProductImageError}/>
            : <ShoppingBag size={24} color="#B88E4F"/>}
          <div className="min-w-0 flex-1">
            <strong className="line-clamp-2 break-words"><Highlight text={card.productTitle} query={query}/></strong>
            {sku && query && sku.toLowerCase().includes(query.toLowerCase()) && <small><Highlight text={sku} query={query}/></small>}
            {typeof card.productPrice === 'number' && <div className="font-semibold tabular-nums text-[#805923]">{card.productPrice.toLocaleString('vi-VN')} ₫</div>}
          </div>
          <ChevronRight size={16} color="#B88E4F"/>
        </a>
        {typeof card.message === 'string' && card.message && <p className="line-clamp-2 break-words text-[13px]"><Highlight text={card.message} query={query}/></p>}
      </>;
    }
    return <ProductInquiryCardBubble card={card as unknown as ProductInquiryCardData} isMine={false} />;
  }
  if (card?.type === 'COUPON_VOUCHER' && typeof card.couponId === 'string' && typeof card.couponCode === 'string' && typeof card.discountValue === 'number') {
    return <CouponVoucherCardBubble compact={compact} card={card as unknown as CouponVoucherCardData} />;
  }
  const content = chatContentText(text);
  return <p className={`whitespace-pre-wrap break-words text-[#1A1612] ${compact ? 'line-clamp-2 text-[13px]' : 'text-sm'}`}>
    {content.split(/(https?:\/\/[^\s<>]+)/gi).map((part, index) => {
      const url = chatContentUrl(part);
      return url ? <a key={index} href={url} target="_blank" rel="noopener noreferrer" className="text-[#795A2D] underline underline-offset-2"><Highlight text={part} query={query} /></a>
        : <Fragment key={index}><Highlight text={part} query={query} /></Fragment>;
    })}
  </p>;
}
