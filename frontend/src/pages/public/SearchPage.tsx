import { useEffect, useState, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  X,
  LayoutGrid, RotateCw, Laptop, Shirt, Pill, SprayCan, Package, ArrowRight, FilterX,
  SlidersHorizontal,
  Check,
  Filter,
  BadgeCheck,
  MessageSquare,
  ChevronDown,
} from 'lucide-react';
import api from '../../services/api';
import './catalog-results.css';
import { PublicHeader } from '../../components/layout/PublicHeader';
import { authService } from '../../services/auth.service';
import { customerService } from '../../services/customer.service';
import { getSafeProductImageUrl, hasCatalogDiscount } from '@/utils/marketplace.utils';
import { sortCatalogProducts } from '@/utils/product-sort.utils';
import type { Product } from '@/types/marketplace.types';
import { getHomeCategoryGroup, HOME_CATEGORY_GROUPS, matchesHomeCategory } from '@/utils/marketplace-category.utils';
import { toast } from '../../utils/toast';
import { useCart } from '../../context/CartContext';
import { MarketplaceProductCard } from '../../components/marketplace/MarketplaceProductCard';
import { QuickCustomerAuth } from '../../components/marketplace/QuickCustomerAuth';

interface CategoryItem {
  name: string;
  count: number;
}

interface StoreItem {
  id: string;
  name: string;
  slug: string;
  logoUrl?: string;
  isVerified?: boolean;
}

const priceLabels: Record<string,string> = {
  under500: 'Dưới 500.000 đ', '500to1000': '500.000 đ - 1 triệu',
  '1000to3000': '1 - 3 triệu', above3000: 'Trên 3 triệu',
};

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const queryParam = searchParams.get('q') || '';
  const categoryParam = searchParams.get('category') || 'all';
  const categoryGroup = searchParams.get('categoryGroup') || '';
  const discountedOnly = searchParams.get('discount') === 'true';
  const categoryGroupLabel = HOME_CATEGORY_GROUPS.find((group) => group.id === categoryGroup)?.label;
  const storeParam = searchParams.get('store') || 'all';

  const [items, setItems] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [productsFailed, setProductsFailed] = useState(false);
  const [productAttempt, setProductAttempt] = useState(0);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [stores, setStores] = useState<StoreItem[]>([]);

  // Search & Filter state synced with URL params
  const [searchInput, setSearchInput] = useState(queryParam);
  const [selectedCategory, setSelectedCategory] = useState<string>(categoryParam);
  const [selectedStore, setSelectedStore] = useState<string>(storeParam);
  const [showAllStores, setShowAllStores] = useState(false);
  const minPrice = searchParams.get('min') || '';
  const maxPrice = searchParams.get('max') || '';
  const pricePreset = minPrice || maxPrice ? 'custom' : searchParams.get('preset') || 'all';
  const [from, setFrom] = useState(minPrice);
  const [to, setTo] = useState(maxPrice);
  const invalidRange = Boolean(from && to && Number(from) > Number(to));
  useEffect(() => {
    setFrom(minPrice);
    setTo(maxPrice);
  }, [minPrice, maxPrice, pricePreset]);
  const [onlyHasCommission, setOnlyHasCommission] = useState(searchParams.get('commission') === 'true');
  const [onlyInStock, setOnlyInStock] = useState(searchParams.get('inStock') === 'true');
  const sortParam = searchParams.get('sort');
  const sortBy = sortParam || (queryParam ? 'relevance' : 'popular');
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
  const [showAllCategories, setShowAllCategories] = useState(false);
  const { openCart, addItem, buyNow, cart, startCheckout } = useCart();
  const [pendingPurchase, setPendingPurchase] = useState<{ productId: string; variantId?: string; intent: 'cart' | 'buy' } | null>(null);

  const [currentUser, setCurrentUser] = useState(() => authService.getCurrentUser());
  const isKolUser = currentUser?.role === 'COLLABORATOR';
  const commissionFilterActive = isKolUser && onlyHasCommission;
  const [choosingProductId, setChoosingProductId] = useState<string | null>(null);
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(new Set());

  // Load customer wishlist & sync events
  useEffect(() => {
    const loadWishlist = () => {
      const user = authService.getCurrentUser();
      setCurrentUser(user);
      if (user?.role === 'CUSTOMER') {
        customerService
          .getWishlist()
          .then((items) => {
            if (Array.isArray(items)) {
              setWishlistIds(new Set(items.map((it) => it.product?.id).filter(Boolean) as string[]));
            }
          })
          .catch(() => {});
      } else {
        setWishlistIds(new Set());
      }
    };

    loadWishlist();

    const handleWishlistUpdated = (e: any) => {
      const { productId, wishlisted } = e.detail || {};
      if (!productId) return;
      setWishlistIds((prev) => {
        const next = new Set(prev);
        if (wishlisted) next.add(productId);
        else next.delete(productId);
        return next;
      });
    };

    window.addEventListener('auth-user-updated', loadWishlist);
    window.addEventListener('wishlist-updated', handleWishlistUpdated as EventListener);
    return () => {
      window.removeEventListener('auth-user-updated', loadWishlist);
      window.removeEventListener('wishlist-updated', handleWishlistUpdated as EventListener);
    };
  }, []);

  const handleToggleWishlist = async (productId: string) => {
    if (!currentUser) {
      toast.error('Vui lòng đăng nhập để thêm sản phẩm vào danh sách yêu thích!');
      navigate('/login?role=CUSTOMER');
      return;
    }
    if (currentUser.role !== 'CUSTOMER') {
      toast.error('Chức năng Yêu thích sản phẩm dành cho tài khoản Khách hàng mua sắm.');
      return;
    }

    try {
      const res = await customerService.toggleWishlist(productId);
      setWishlistIds((prev) => {
        const next = new Set(prev);
        if (res.wishlisted) {
          next.add(productId);
          toast.success('Đã lưu vào danh sách yêu thích!');
        } else {
          next.delete(productId);
          toast.info('Đã bỏ lưu sản phẩm');
        }
        return next;
      });
      window.dispatchEvent(
        new CustomEvent('wishlist-updated', {
          detail: { productId, wishlisted: res.wishlisted },
        })
      );
    } catch {
      toast.error('Không thể cập nhật danh sách yêu thích. Vui lòng thử lại.');
    }
  };

  useEffect(() => {
    const syncUser = () => setCurrentUser(authService.getCurrentUser());
    window.addEventListener('auth-user-updated', syncUser);
    return () => window.removeEventListener('auth-user-updated', syncUser);
  }, []);

  const handleContactShopFromCard = (product: Product) => {
    if (!currentUser) {
      toast.info('Vui lòng đăng nhập tài khoản KOL để trao đổi hợp tác cùng Shop');
      navigate(`/login?redirect=/products/${product.sku || product.id}`);
      return;
    }
    if (!isKolUser) {
      toast.info('Tính năng liên hệ shop trực tiếp dành riêng cho tài khoản KOL/Creator.');
      return;
    }
    const storeId = product.storeId || 'a7e7bd20-bebc-44c9-a98b-004de44cf773';
    navigate(
      `/collaborator/collaboration?tab=messages&storeId=${storeId}&productId=${product.id}&productTitle=${encodeURIComponent(product.name)}&productImage=${encodeURIComponent(product.image)}&productPrice=${product.price}&productSku=${product.sku || ''}&commissionRate=${product.commissionRate || 15}`
    );
  };

  const handlePurchase = (product: Product, intent: 'cart' | 'buy', variantId?: string, quantity = 1) => {
    if (!product.storeId) {
      toast.error('Chưa xác định được gian hàng. Vui lòng mở chi tiết sản phẩm.');
      return;
    }
    const payload = {
      product: { ...product, variants: product.variants?.filter((variant) => variant.isActive !== false) },
      store: { id: product.storeId, name: product.brand },
      variantId, quantity, openCartAfterAdd: false,
    };
    if (!authService.getCurrentUser() || !localStorage.getItem('token')) {
      addItem(payload);
      setPendingPurchase({ productId: product.id, variantId, intent });
    } else if (intent === 'buy') {
      buyNow(payload);
    } else {
      addItem(payload);
    }
  };

  const finishAuthentication = () => {
    if (!pendingPurchase) return;
    const matching = cart.filter((item) => item.productId === pendingPurchase.productId
      && (!pendingPurchase.variantId || item.variantId === pendingPurchase.variantId));
    const intent = pendingPurchase.intent;
    setPendingPurchase(null);
    if (intent === 'buy' && matching.length) startCheckout(matching);
  };

  // Sync state when URL params change
  useEffect(() => {
    setSearchInput(queryParam);
    setSelectedCategory(categoryParam);
    setSelectedStore(storeParam);
  }, [queryParam, categoryParam, storeParam]);

  useEffect(() => {
    setOnlyHasCommission(searchParams.get('commission') === 'true');
    setOnlyInStock(searchParams.get('inStock') === 'true');
  }, [searchParams]);

  // Update URL search parameters when filters change
  const updateUrlParams = (updates: Record<string, string | null>) => {
    const newParams = new URLSearchParams(searchParams);
    if ('category' in updates) newParams.delete('categoryGroup');
    Object.entries(updates).forEach(([key, value]) => {
      if (value === null || value === '' || value === 'all' || value === 'false') {
        newParams.delete(key);
      } else {
        newParams.set(key, value);
      }
    });
    setSearchParams(newParams, { replace: true });
  };

  // Fetch real categories and stores
  useEffect(() => {
    let mounted = true;

    api.get('/public/products/categories')
      .then((res) => {
        if (!mounted) return;
        const payload = res.data?.data !== undefined ? res.data.data : res.data;
        if (Array.isArray(payload)) {
          const featured = ['Mỹ phẩm & Chăm sóc da', 'Điện tử & Công nghệ', 'Thời trang & Phụ kiện', 'Thực phẩm chức năng & Sức khỏe'];
          const rank = (item: CategoryItem) => {
            const index = featured.indexOf(item.name);
            return index < 0 ? featured.length : index;
          };
          setCategories([...payload].sort((a, b) => rank(a) - rank(b)));
        }
      })
      .catch(() => {});

    api.get('/public/products/stores')
      .then((res) => {
        if (!mounted) return;
        const payload = res.data?.data !== undefined ? res.data.data : res.data;
        if (Array.isArray(payload)) {
          setStores(payload);
        }
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, []);

  // Fetch real products from backend
  useEffect(() => {
    let mounted = true;
    const controller = new AbortController();
    setLoading(true);
    setProductsFailed(false);
    setItems([]);

    const loadProducts = async () => {
      const products: any[] = [];
      let page = 1, totalPages = 1;
      do {
        const res = await api.get('/public/products', {
          params: { limit: 48, page, search: queryParam || undefined, sortBy: queryParam ? 'relevance' : 'newest' },
          signal: controller.signal, headers: { 'x-skip-cache': 'true' },
        });
        const payload = res.data?.data !== undefined ? res.data.data : res.data;
        const batch = Array.isArray(payload?.items) ? payload.items : Array.isArray(payload) ? payload : [];
        if (!mounted) return [];
        products.push(...batch);
        if (!batch.length) break;
        totalPages = Number(payload?.pagination?.totalPages) || 1;
        page++;
      } while (mounted && page <= totalPages);
      return products;
    };
    loadProducts().then((productList) => {
        if (!mounted) return;

        if (productList.length > 0) {
          const mapped: Product[] = productList.map((item: any) => {
            const commissionValue = item.customCommissionRate ?? item.commissionRate ?? item.store?.defaultCommissionRate;
            const parsedRate = commissionValue == null ? 0 : Number(commissionValue);
            const rawRate = Number.isFinite(parsedRate) && parsedRate > 0 ? parsedRate : 0;
            const priceNum = Number(item.price) || 0;
            const origNum = Number(item.listPrice ?? item.originalPrice) || 0;

            let badge = '';
            if (rawRate > 0) badge = `Thù lao ${rawRate}%`;
            else if (item.stockQuantity > 0) badge = 'Sẵn hàng';

            const resolvedBrand = item.store?.name || item.brand || 'Gian hàng đối tác';

            return {
              id: item.id,
              sku: item.sku || item.id,
              name: item.title || item.name,
              brand: resolvedBrand,
              category: item.categoryName || 'Khác',
              categoryLabel: item.categoryName || 'Khác',
              price: priceNum,
              origPrice: origNum,
              image: getSafeProductImageUrl(item.imageUrl || item.mediaAssets?.[0]?.urlOrContent, item.title || item.name, item.categoryName),
              rating: Number(item.rating || 0),
              reviews: Number(item.reviewCount || 0),
              sold: String(Number(item.soldCount ?? 0)),
              soldCount: Number(item.soldCount ?? 0),
              viewCount: Number(item.viewCount ?? 0),
              matchKind: item.matchKind === 'related' ? 'related' : 'direct',
              createdAt: item.createdAt,
              commissionRate: rawRate || undefined,
              commissionAmount: rawRate > 0 ? Math.round(priceNum * (rawRate / 100)) : undefined,
              seller: resolvedBrand,
              storeId: item.store?.id || item.storeId || '',
              stock: item.stockQuantity !== undefined ? item.stockQuantity : 100,
              stockQuantity: Number(item.stockQuantity || 0),
              variants: Array.isArray(item.variants) ? item.variants : [],
              badge,
              features: ['Chính hãng 100%', 'Đồng kiểm tận tay', 'Bảo hộ 14 ngày'],
            };
          });

          setItems(mapped);
        }
      })
      .catch((err) => {
        if (mounted) {
          setProductsFailed(true);
          console.error('Lỗi khi tải sản phẩm:', err);
        }
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
      controller.abort();
    };
  }, [queryParam, productAttempt]);


  // Use the lowest qualifying sale price for price filters, sorting and the card.
  const saleItems = useMemo(() => items.filter(p => hasCatalogDiscount(p, onlyInStock)).map(p => {
    const offer = p.variants?.filter(v => v.isActive !== false && (!onlyInStock || v.stockQuantity > 0)
      && Number(v.listPrice) > Number(v.price ?? p.price))
      .sort((a,b) => Number(a.price ?? p.price) - Number(b.price ?? p.price))[0];
    return offer ? {...p, price:Number(offer.price ?? p.price), origPrice:Number(offer.listPrice)} : p;
  }), [items,onlyInStock]);

  // Filter and Sort Logic
  const filteredProducts = useMemo(() => {
    return (discountedOnly ? saleItems : items).filter((p) => {
      if (!matchesHomeCategory(p.category, categoryGroup)) return false;

      // Keyword relevance, accents, aliases and typos use the same backend
      // matcher as autocomplete; don't discard those matches with includes().

      // 2. Category
      if (selectedCategory !== 'all') {
        if (p.category.toLowerCase() !== selectedCategory.toLowerCase()) {
          return false;
        }
      }

      // 3. Store
      if (selectedStore !== 'all') {
        if (p.storeId !== selectedStore && p.brand !== selectedStore) {
          return false;
        }
      }

      // 4. Price presets
      if (pricePreset === 'under500' && p.price >= 500000) return false;
      if (pricePreset === '500to1000' && (p.price < 500000 || p.price > 1000000)) return false;
      if (pricePreset === '1000to3000' && (p.price < 1000000 || p.price > 3000000)) return false;
      if (pricePreset === 'above3000' && p.price <= 3000000) return false;

      // 5. Custom price bounds
      if (minPrice && p.price < Number(minPrice)) return false;
      if (maxPrice && p.price > Number(maxPrice)) return false;

      // 6. Only with commission
      if (commissionFilterActive && (!p.commissionRate || p.commissionRate <= 0)) {
        return false;
      }

      // 7. Only in stock
      const variants = (p.variants || []).filter((variant) => variant.isActive !== false);
      const inStock = variants.length ? variants.some((variant) => variant.stockQuantity > 0) : (p.stockQuantity ?? 0) > 0;
      if (onlyInStock && !inStock) return false;

      return true;
    });
  }, [
    items, saleItems,
    searchInput,
    selectedCategory,
    selectedStore,
    pricePreset,
    minPrice,
    maxPrice,
    commissionFilterActive,
    onlyInStock,
    categoryGroup,
    discountedOnly,
  ]);

  // Sort
  const displayedProducts = useMemo(() => {
    return sortBy === 'relevance' ? filteredProducts : sortCatalogProducts(filteredProducts, sortBy);
  }, [filteredProducts, sortBy]);

  const chips: { label: string | false | undefined, clear: Record<string, null> }[] = [
    { label: searchInput, clear: { q: null } },
    { label: categoryGroupLabel, clear: { categoryGroup: null } },
    { label: selectedCategory !== 'all' && selectedCategory, clear: { category: null } },
    { label: selectedStore !== 'all' && (stores.find(s => s.id === selectedStore)?.name || 'Cửa hàng'), clear: { store: null } },
    { label: pricePreset !== 'all' || minPrice || maxPrice ?
      (priceLabels[pricePreset] || [minPrice && 'Từ ' + minPrice + ' đ', maxPrice && 'Đến ' + maxPrice + ' đ'].filter(Boolean).join(' ') || 'Khoảng giá') : '', clear: { preset: null, min: null, max: null } },
    { label: commissionFilterActive && 'Có thù lao', clear: { commission: null } },
    { label: discountedOnly && 'Đang giảm giá', clear: { discount: null } },
    { label: onlyInStock && 'Còn hàng', clear: { inStock: null } },
  ];
  const activeFilterCount = chips.filter(chip => chip.label).length;

  const handleResetFilters = () => {
    setSearchInput('');
    setSelectedCategory('all');
    setSelectedStore('all');
    setFrom('');
    setTo('');
    setOnlyHasCommission(false);
    setOnlyInStock(false);
    navigate('/search', { replace: true });
  };

  const isEmpty = !loading && !productsFailed && displayedProducts.length === 0;
  const categoryIcons = { skin: SprayCan, body: SprayCan, makeup: SprayCan, electronics: Laptop, fashion: Shirt, health: Pill };
  const visibleStores = showAllStores ? stores : stores.filter((store, index) => index < 4 || store.id === selectedStore);
  const renderFilterContent = () => (
    <div className="discover-filters text-left">
      <div>
        <h3>
          Tình trạng
        </h3>
        <label className={`search-status-choice ${discountedOnly ? 'is-selected' : ''}`}>
          <input type="checkbox" checked={discountedOnly} onChange={(event) => updateUrlParams({ discount: event.target.checked ? 'true' : null })}
            className="h-4 w-4 shrink-0 accent-[#C59B58] focus-visible:outline-[#C59B58]" />
          <span >Đang giảm giá</span>
        </label>
        <label className={`search-status-choice ${onlyInStock ? 'is-selected' : ''}`}>
          <input type="checkbox" checked={onlyInStock} onChange={(event) => {
            setOnlyInStock(event.target.checked);
            updateUrlParams({ inStock: event.target.checked ? 'true' : null });
          }} className="h-4 w-4 shrink-0 accent-[#C59B58] focus-visible:outline-[#C59B58]" />
          <span >Còn hàng</span>
        </label>
        {isKolUser && <label className={`search-status-choice ${onlyHasCommission ? 'is-selected' : ''}`}>
          <input type="checkbox" checked={onlyHasCommission} onChange={(event) => {
            setOnlyHasCommission(event.target.checked);
            updateUrlParams({ commission: event.target.checked ? 'true' : null });
          }} className="h-4 w-4 shrink-0 accent-[#C59B58] focus-visible:outline-[#C59B58]" />
          <span >Có thù lao CTV/KOL</span>
        </label>}
      </div>
      <div>
        <h3>Ngành hàng</h3>
        <button type="button" className="discover-category" aria-pressed={selectedCategory === 'all' && !categoryGroup}
          onClick={() => updateUrlParams({ category: null })}>
          <LayoutGrid size={18}/>Tất cả sản phẩm
          {selectedCategory === 'all' && !categoryGroup && <Check size={18}/>}
        </button>
        {categories.map(({name}, index) => {
          const active = name === selectedCategory;
          if (!showAllCategories && index >= 4 && !active) return null;
          const group = getHomeCategoryGroup(name);
          const Icon = group ? categoryIcons[group.id] : Package;
          return <button key={name} type="button" className="discover-category" aria-pressed={active}
            onClick={() => updateUrlParams({ category: name })}>
            <Icon size={18}/>{name}{active && <Check size={18}/>}
          </button>;
        })}
        {categories.length > 4 && <button type="button" className="discover-more" aria-expanded={showAllCategories}
          onClick={() => setShowAllCategories(!showAllCategories)}>
          {showAllCategories ? 'Thu gọn' : 'Xem thêm'} <ChevronDown size={16}/>
        </button>}
      </div>
      <details>
        <summary>Cửa hàng<ChevronDown size={17}/></summary>
        <div className="discover-stores">
          <button type="button" className="discover-category" aria-pressed={selectedStore === 'all'}
            onClick={() => updateUrlParams({ store: null })}>
            <span className="discover-store-mark" aria-hidden="true">{selectedStore === 'all' && <Check size={14}/>}</span>
            Tất cả cửa hàng
          </button>
          {visibleStores.map(store => (
            <button key={store.id} type="button" className="discover-category"
              aria-pressed={selectedStore === store.id} onClick={() => updateUrlParams({ store: store.id })}>
              <span className="discover-store-mark" aria-hidden="true">{selectedStore === store.id && <Check size={14}/>}</span>
              <span>{store.name}{store.isVerified && <BadgeCheck size={14} aria-label="Đã xác minh"/>}</span>
            </button>
          ))}
          {stores.length > 4 && <button type="button" className="discover-more" aria-expanded={showAllStores}
            onClick={() => setShowAllStores(!showAllStores)}>
            {showAllStores ? 'Thu gọn' : 'Xem thêm'} <ChevronDown size={16}/>
          </button>}
        </div>
      </details>
      <details>
        <summary>Khoảng giá<ChevronDown size={17}/></summary>
        <form className="discover-price" onSubmit={event => {
          event.preventDefault();
          if (!invalidRange && (from || to)) updateUrlParams({ preset: null, min: from || null, max: to || null });
        }}>
          <label className="discover-preset">
            <select aria-label="Mức giá" value={pricePreset} onChange={event => {
              setFrom('');
              setTo('');
              updateUrlParams({ preset: event.target.value, min: null, max: null });
            }}>
              <option value="all">Mọi mức giá</option>
              {Object.entries(priceLabels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              {pricePreset === 'custom' && <option value="custom" disabled>Giá tùy chọn</option>}
            </select>
            <ChevronDown size={16} aria-hidden="true"/>
          </label>
          <div className="discover-range">
            <label>Từ (₫)
              <input type="text" inputMode="numeric" placeholder="0" value={from} aria-invalid={invalidRange}
                onChange={event => setFrom(event.target.value.replace(/\D/g, ''))}/>
            </label>
            <label>Đến (₫)
              <input type="text" inputMode="numeric" placeholder="Tối đa" value={to} aria-invalid={invalidRange}
                onChange={event => setTo(event.target.value.replace(/\D/g, ''))}/>
            </label>
          </div>
          {invalidRange && <p role="alert">Giá tối đa phải bằng hoặc cao hơn giá tối thiểu.</p>}
          <button type="submit" disabled={invalidRange || (!from && !to)}>Áp dụng</button>
        </form>
      </details>
    </div>
  );

  return (
    <div className="discover-page min-h-screen bg-[#FAF8F5] text-[#1A1612] flex flex-col font-sans selection:bg-[#F3EFE6] selection:text-[#B88E4F] overflow-x-clip">

      {/* Unified Public Header */}
      <PublicHeader
        onOpenCart={openCart}
        defaultSearchQuery={searchInput}
        onSearchSubmit={(q) => {
          setSearchInput(q);
          updateUrlParams({ q: q || null });
        }}
        onOpenFilter={() => {
          if (window.innerWidth < 1024) {
            setIsMobileFilterOpen(true);
          } else {
            const filterEl = document.getElementById('search-filter-sidebar');
            if (filterEl) {
              filterEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
          }
        }}
      />

      <main className="catalog-results flex-1 w-full mx-auto px-3 sm:px-4 lg:px-6 py-4 sm:py-5 text-left">
        <div className="catalog-heading" data-search-sort-bar>
          <h1><LayoutGrid size={24}/>Khám phá sản phẩm</h1>
          <span aria-live="polite">{loading ? 'Đang tải…' : productsFailed ? 'Chưa tải được' : displayedProducts.length + ' sản phẩm'}</span>
          <button type="button" onClick={() => setIsMobileFilterOpen(true)} className="lg:hidden inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#EAE4D7] px-3 text-xs text-[#1A1612]"><Filter size={14} />Bộ lọc{activeFilterCount > 0 && <span className="text-[#B88E4F]">{activeFilterCount}</span>}</button>
          <label><span>Sắp xếp theo</span>
            <select aria-label="Sắp xếp theo" value={sortBy} onChange={e => updateUrlParams({sort:e.target.value})}>
              {queryParam && <option value="relevance">Liên quan</option>}
              <option value="popular">Phổ biến</option>
              <option value="newest">Mới nhất</option>
              <option value="sales">Bán chạy</option>
              <option value="price_asc">Giá tăng dần</option>
              <option value="price_desc">Giá giảm dần</option>
            </select>
            <ChevronDown size={16}/>
          </label>
        </div>
        <div className="discover-layout">
          <aside id="search-filter-sidebar" className="search-filter-panel hidden lg:flex flex-col rounded-[8px] border border-[#EAE4D7] bg-white p-3.5">
            <div className="flex h-11 shrink-0 items-center gap-2 border-b border-[#EAE4D7] mb-3">
              <SlidersHorizontal size={16} aria-hidden="true" />
              <strong className="text-sm font-semibold">Bộ lọc</strong>
              {activeFilterCount > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-md bg-[#FBF5EB] px-1 text-xs text-[#B88E4F]">{activeFilterCount}</span>}
              <button type="button" onClick={handleResetFilters} disabled={activeFilterCount === 0} className="ml-auto flex items-center gap-2 text-xs text-[#7D715E] hover:text-[#B88E4F] disabled:opacity-40"><RotateCw size={16}/>Đặt lại</button>
            </div>
            <div className="search-filter-options">{renderFilterContent()}</div>
          </aside>
          {/* RIGHT PRODUCT GRID COLUMN */}
          <div className={isEmpty ? "discover-empty-panel" : "min-w-0 space-y-3.5"}>
            {!loading && displayedProducts.some(product => product.matchKind === 'related') && <p role="status" data-search-related-note
              className="rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] px-4 py-3 text-sm text-[#7D715E]">
              Sản phẩm chăm sóc da liên quan đến “{queryParam}”. Xem công dụng của từng sản phẩm để lựa chọn phù hợp.
            </p>}

            {activeFilterCount > 0 && (
              <div className="discover-chips">
                <span><Filter size={17}/>Đã chọn</span>
                {chips.map(({label, clear}) => label ? (
                  <button key={Object.keys(clear)[0]} type="button" aria-label={'Bỏ lọc ' + label}
                    onClick={() => updateUrlParams(clear)}>{label}<X size={14}/></button>
                ) : null)}
                <button type="button" onClick={handleResetFilters}>Xóa tất cả</button>
              </div>
            )}

            {/* Product Cards Grid - SCANMS 5-Column Grid on Desktop */}
            {loading ? (
              <div className="discover-grid">
                {[...Array(10)].map((_, i) => (
                  <div key={i} className="bg-white border border-[#EAE4D7] rounded-xl p-2.5 animate-pulse">
                    <div className="aspect-square bg-[#F3EFE6] rounded-lg mb-2.5" />
                    <div className="h-3.5 bg-[#F3EFE6] rounded w-3/4 mb-2" />
                    <div className="h-3 bg-[#F3EFE6] rounded w-1/2 mb-3" />
                    <div className="h-5 bg-[#F3EFE6] rounded w-1/3" />
                  </div>
                ))}
              </div>
            ) : productsFailed ? (
              <div className="rounded-2xl border border-[#EAE4D7] bg-white p-8 text-center" role="alert">
                <strong className="block text-base text-[#1A1612]">Chưa tải được sản phẩm</strong>
                <p className="mt-2 text-xs text-[#7D715E]">Vui lòng thử lại. Các bộ lọc của bạn vẫn được giữ.</p>
                <button type="button" onClick={() => setProductAttempt(value => value + 1)} className="mt-4 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-4 py-2 text-xs font-semibold text-[#1A1612]">Thử lại</button>
              </div>
            ) : displayedProducts.length === 0 ? (
              <div className="catalog-empty" role="status">
                <img src="/catalog-empty.svg" alt=""/>
                <h2>Chưa có sản phẩm phù hợp</h2>
                <p>{activeFilterCount ? 'Thử bỏ bớt bộ lọc để xem thêm sản phẩm.' : 'Vui lòng quay lại sau.'}</p>
                {activeFilterCount > 0 && <div>
                  {(onlyInStock || discountedOnly) && <button type="button" onClick={() => updateUrlParams(onlyInStock ? {inStock:null} : {discount:null})}>
                    <FilterX size={20}/>{onlyInStock ? 'Bỏ lọc còn hàng' : 'Bỏ lọc giảm giá'}
                  </button>}
                  <button type="button" onClick={handleResetFilters}>Xem tất cả sản phẩm<ArrowRight size={19}/></button>
                </div>}
              </div>
            ) : (
              <div className="discover-grid">
                {displayedProducts.map((p) => (
                  <div key={p.id} className="flex h-full min-w-0 flex-col">
                    <MarketplaceProductCard
                      compact
                      product={p}
                      wished={wishlistIds.has(p.id)}
                      onWishlist={() => void handleToggleWishlist(p.id)}
                choosing={choosingProductId === p.id}
                onChoosingChange={open => setChoosingProductId(open ? p.id : null)}
                      onPurchase={(intent, variantId, quantity) => handlePurchase(p, intent, variantId, quantity)}
                    />
                      {/* Optional discreet Chat Shop for KOL partners */}
                      {isKolUser && (
                        <div className="space-y-1 px-2.5 pb-2 pt-2">
                          {(p.commissionRate || 0) > 0 && <span className="block text-center text-[10px] font-semibold text-[#B88E4F]">Thù lao {p.commissionRate}%</span>}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              handleContactShopFromCard(p);
                            }}
                            className="w-full py-1 px-2 rounded-md bg-[#FBF5EB] hover:bg-[#F3EFE6] border border-[#EEDFC6] text-[10px] font-bold text-[#B88E4F] flex items-center justify-center gap-1 transition cursor-pointer shadow-2xs active:scale-98"
                            title="Nhắn tin trực tiếp với Shop về mẫu thử và chính sách thù lao"
                          >
                            <MessageSquare className="w-3 h-3 text-[#B88E4F]" />
                            <span>Liên hệ Shop</span>
                          </button>
                        </div>
                      )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Mobile Filter Slide-Over Drawer */}
      {isMobileFilterOpen && (
        <div className="fixed inset-0 z-[120] lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-xs transition-opacity"
            onClick={() => setIsMobileFilterOpen(false)}
          />
          <div className="relative ml-auto w-full max-w-xs sm:max-w-sm bg-white h-full shadow-2xl p-5 overflow-y-auto flex flex-col justify-between z-10 text-left">
            <div>
              <div className="flex items-center justify-between pb-4 border-b border-[#EAE4D7] mb-4">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-[#FBF5EB] border border-[#EEDFC6] text-[#B88E4F] flex items-center justify-center shrink-0">
                    <SlidersHorizontal className="w-4 h-4 text-[#B88E4F]" />
                  </div>
                  <strong className="text-base font-black text-[#1A1612]">Bộ Lọc Chi Tiết</strong>
                </div>
                <button
                  type="button"
                  onClick={() => setIsMobileFilterOpen(false)}
                  className="p-1.5 rounded-xl hover:bg-[#FAF8F5] text-[#7D715E] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {renderFilterContent()}
            </div>

            <div className="pt-4 border-t border-[#EAE4D7] mt-6">
              <button
                type="button"
                onClick={() => setIsMobileFilterOpen(false)}
                className="w-full py-3 rounded-2xl bg-[#C59B58] text-[#1A1612] hover:bg-[#B88E4F] text-xs font-bold transition shadow-xs cursor-pointer active:scale-98"
              >
                Xem {displayedProducts.length} sản phẩm
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingPurchase && <QuickCustomerAuth onClose={() => setPendingPurchase(null)} onSuccess={finishAuthentication} />}
    </div>
  );
}
