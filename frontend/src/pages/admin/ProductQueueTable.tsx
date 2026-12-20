import type { ReactNode } from 'react';
import { ChevronRight, Image as ImageIcon, Store } from 'lucide-react';
import { handleProductImageError } from '../../utils/image-fallback.utils';
import './product-queue.css';

type ProductSummary = {
  title: string;
  sku?: string;
  imageUrl?: string | null;
  variants?: unknown[];
};

export function ProductCell({ product, image, variant, status, children }: {
  product: ProductSummary;
  image?: string;
  variant?: { name?: string | null; sku?: string | null };
  status?: string;
  children?: ReactNode;
}) {
  const src = image || product.imageUrl;
  const detail = variant?.name || (product.variants?.length ? product.variants.length + ' phân loại' : product.variants ? 'Sản phẩm đơn' : '');
  const sku = 'SKU: ' + (variant?.sku || product.sku || '—');
  return <td><div className="pq-product">
    <span>{src ? <img loading="lazy" src={src} onError={handleProductImageError} alt=""/> : <ImageIcon size={22}/>}</span>
    <div>
        <strong className="pq-line" title={product.title}>{product.title}</strong>
        <small className="pq-meta">
          <span className="pq-line" title={sku}>{sku}</span>
          {detail && <span className="pq-line" title={detail}>· {detail}</span>}
        </small>
      {status && <b>{status}</b>}
      {children}
    </div>
  </div></td>;
}

export function StoreCell({ store, category, children }: {
  store?: { name?: string; categoryName?: string | null };
  category?: string | null;
  children?: ReactNode;
}) {
  const industry = store?.categoryName || category || 'Chưa có ngành hàng';
  return <td>
    <span className="pq-line" title={store?.name}><Store size={14}/> {store?.name || '—'}</span>
    <small className="pq-line" title={industry}>{industry}</small>
    {children}
  </td>;
}

const dateFormat = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' });
const timeFormat = new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' });

export function SubmissionCell({ value }: { value?: string }) {
  const date = Date.parse(value || '');
  return <td title="Giờ Việt Nam">{Number.isFinite(date) ? <time dateTime={value}>{dateFormat.format(date)}<small>{timeFormat.format(date)}</small></time> : '—'}</td>;
}

export function RowAction({ children, onClick }: { children: ReactNode; onClick: () => void }) {
  return <td><button type="button" onClick={onClick}>{children} <ChevronRight size={15}/></button></td>;
}

export function ProductQueueTable({ columns, children, kind }: {
  columns: [string, string, string];
  children: ReactNode;
  kind: 'map' | 'proposals' | 'reports' | 'moderation';
}) {
  return <table className={'pq-table pq-' + kind}>
    <thead><tr>{['Sản phẩm', 'Cửa hàng / Ngành hàng', ...columns, 'Thao tác'].map(title => <th key={title} scope="col">{title}</th>)}</tr></thead>
    <tbody>{children}</tbody>
  </table>;
}
