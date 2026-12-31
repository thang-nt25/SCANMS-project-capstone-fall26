import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown, Heart, Hourglass, Package, Tag, Loader2, Search, Store, X } from 'lucide-react';
import { formatMoney, getSafeProductImageUrl, handleProductImageError, normalizeSearch } from '@/utils/marketplace.utils';
import type { CustomerWishlistItem } from '../../services/customer.service';
import { toast } from '../../utils/toast';
import { CustomerListPagination } from '../../components/customer/CustomerListPagination';

const PAGE_SIZE = 10;
type Product = CustomerWishlistItem['product'];
const inStock = (product: Product) => product.isActive && product.stockQuantity > 0;
const filters = [
  { label: 'Tất cả', Icon: Heart, matches: () => true },
  { label: 'Đang giảm giá', Icon: Tag, matches: (product: Product) => Number(product.originalPrice) > Number(product.price) },
  { label: 'Còn hàng', Icon: Package, matches: inStock },
  { label: 'Hết hàng', Icon: Hourglass, matches: (product: Product) => !inStock(product) },
];

interface CustomerWishlistTabProps {
  items: CustomerWishlistItem[];
  loading: boolean;
  onRemove: (productId: string) => Promise<void>;
  onBuy: (product: CustomerWishlistItem['product']) => void;
}

export function CustomerWishlistTab({ items, loading, onRemove }: CustomerWishlistTabProps) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState("newest");
  const [page, setPage] = useState(1);
  const [removing, setRemoving] = useState<string[]>([]);
  const search = normalizeSearch(query.trim());
  const [active, setActive] = useState(filters[0]);
  const results = items.filter(({ product }) => normalizeSearch(`${product.title} ${product.store?.name || ''}`).includes(search));
  const filtered = results.filter(({ product }) => active.matches(product));
  filtered.sort((a, b) => {
    const price = Number(a.product.price) - Number(b.product.price);
    if (sort === 'priceAsc') return price;
    if (sort === 'priceDesc') return -price;
    const time = Date.parse(b.createdAt) - Date.parse(a.createdAt);
    return sort === 'oldest' ? -time : time;
  });
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * PAGE_SIZE;
  const visible = filtered.slice(start, start + PAGE_SIZE);
  const changeQuery = (value: string) => { setQuery(value); setPage(1); };
  const changePage = (value: number) => {
    setPage(value);
    document.querySelector('.workspace-page-column')?.scrollTo({ top: 0, behavior: 'smooth' });
  };
  const removeItem = async (productId: string) => {
    if (removing.includes(productId)) return;
    setRemoving(ids => [...ids, productId]);
    try { await onRemove(productId); }
    catch { toast.error('Chưa bỏ lưu được sản phẩm. Vui lòng thử lại.'); }
    finally { setRemoving(ids => ids.filter(id => id !== productId)); }
  };

  return <section className="customer-wishlist" aria-label="Sản phẩm yêu thích">
    <div className="customer-wishlist-toolbar">
    <header className="customer-wishlist-heading">
      <h2><Heart aria-hidden="true" />Sản phẩm yêu thích</h2>
      <span className="customer-wishlist-count" aria-live="polite">{loading ? 'Đang tải…' : `${items.length} sản phẩm`}</span>
      <div className="customer-wishlist-search"><Search size={17} aria-hidden="true"/><input aria-label="Tìm trong sản phẩm yêu thích" placeholder="Tìm sản phẩm, cửa hàng…" value={query} onChange={event => changeQuery(event.target.value)}/>{query && <button type="button" aria-label="Xóa từ khóa" onClick={() => changeQuery('')}><X size={15}/></button>}</div>
      <div className="customer-wishlist-sort">
        <select aria-label="Sắp xếp sản phẩm" value={sort} onChange={event => {
          setSort(event.target.value);
          setPage(1);
        }}>
          <option value="newest">Mới lưu nhất</option>
          <option value="oldest">Lưu lâu nhất</option>
          <option value="priceAsc">Giá tăng dần</option>
          <option value="priceDesc">Giá giảm dần</option>
        </select>
        <ChevronDown size={16} aria-hidden="true" />
      </div>
    </header>
    <div className="wishlist-filters" role="group" aria-label="Lọc sản phẩm yêu thích">
      {filters.map(filter => (
        <button key={filter.label} type="button" aria-pressed={active === filter}
          onClick={() => { setActive(filter); setPage(1); }}>
          <filter.Icon size={16} aria-hidden="true" />
          {filter.label}
          {!loading && <span>{results.filter(({ product }) => filter.matches(product)).length}</span>}
        </button>
      ))}
    </div>
    </div>
    <div className="customer-wishlist-list" aria-labelledby="wishlist-list-heading">
      <h3 className="sr-only" id="wishlist-list-heading">Danh sách sản phẩm đã lưu</h3>
      {!loading && visible.length > 0 && (
        <div className="customer-wishlist-columns" aria-hidden="true">
          <span>Sản phẩm</span><span>Giá bán</span><span>Thao tác</span>
        </div>
      )}
      {loading ? <div className="customer-wishlist-empty" role="status"><Loader2 size={24} className="animate-spin"/><p>Đang tải sản phẩm đã lưu…</p></div>
        : !visible.length ? <div className="customer-wishlist-empty">{items.length ? <Search size={25}/> : <Heart size={25}/>}<h3>{items.length ? 'Không tìm thấy sản phẩm' : 'Chưa có sản phẩm yêu thích'}</h3>{items.length ? <button type="button" onClick={() => { setActive(filters[0]); changeQuery(''); }}>Xem tất cả sản phẩm</button> : <Link to="/marketplace">Khám phá sản phẩm <ArrowRight size={14}/></Link>}</div>
        : visible.map(({ wishlistId, product }) => {
          const unavailable = !inStock(product);
          const busy = removing.includes(product.id);
          const productUrl = `/products/${product.sku || product.id}`;
          return <article key={wishlistId} className="customer-wishlist-row">
            <Link to={productUrl} className="customer-wishlist-photo" aria-label={`Xem ${product.title}`}><img src={getSafeProductImageUrl(product.imageUrl, product.title)} alt={product.title} loading="lazy" onError={handleProductImageError}/></Link>
            <div className="customer-wishlist-info"><Link className="customer-wishlist-product" to={productUrl} title={product.title}>{product.title}</Link><Link className="customer-wishlist-store" to={product.store?.id ? `/shops/${product.store.id}` : '/marketplace'}><Store size={17}/><span>{product.store?.name || 'Cửa hàng'}</span></Link>{unavailable && <span className="customer-wishlist-availability">{product.isActive ? 'Tạm hết hàng' : 'Ngừng bán'}</span>}</div>
            <div className="customer-wishlist-price"><strong>{formatMoney(product.price)}</strong></div>
            <div className="customer-wishlist-actions"><Link to={productUrl}>Xem sản phẩm <ArrowRight size={17}/></Link><button type="button" disabled={busy} onClick={() => void removeItem(product.id)} aria-label={`Bỏ yêu thích ${product.title}`} title="Bỏ lưu">{busy ? <Loader2 size={16} className="animate-spin"/> : <Heart size={18} fill="currentColor"/>}</button></div>
          </article>;
        })}
      {!loading && pageCount > 1 && (
        <CustomerListPagination
          page={currentPage}
          total={filtered.length}
          limit={PAGE_SIZE}
          itemLabel="sản phẩm đã lưu"
          onPageChange={changePage}
        />
      )}
    </div>
  </section>;
}
