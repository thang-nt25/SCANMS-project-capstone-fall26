import { useEffect, useState } from 'react';
import { Check } from 'lucide-react';
import { couponService } from '../../services/coupon.service';
import { getSafeProductImageUrl, handleProductImageError } from '../../utils/marketplace.utils';

type Product = { id: string; title: string; imageUrl?: string | null };
type Props = {
  storeId: string;
  selected: string[];
  onChange: (ids: string[]) => void;
  disabled?: boolean;
};

export function CouponProductPicker({ storeId, selected, onChange, disabled }: Props) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [products, setProducts] = useState<Product[]>([]);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    const timer = window.setTimeout(() => {
      void couponService.getScopeProducts(storeId, page, search.trim(), controller.signal)
        .then(result => {
          if (controller.signal.aborted) return;
          setProducts(result.items);
          setTotalPages(result.totalPages);
        })
        .catch(() => { if (!controller.signal.aborted) setError(true); })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, search ? 200 : 0);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [storeId, page, search, revision]);

  return (
    <fieldset disabled={disabled} className="m-0 min-w-0 rounded-xl border border-[#EAE4D7] p-3">
      <legend className="px-1 text-sm font-semibold">Sản phẩm áp dụng *</legend>
      <input
        type="search" aria-label="Tìm sản phẩm áp dụng mã" placeholder="Tìm theo tên sản phẩm"
        value={search} onChange={event => { setSearch(event.target.value); setPage(1); }}
        className="min-h-10 w-full rounded-lg border border-[#EAE4D7] bg-white px-3 text-sm"
      />
      <div className="mt-2 max-h-48 space-y-1 overflow-y-auto">
        {loading ? <p role="status" className="p-2 text-sm">Đang tải sản phẩm…</p>
          : error ? <p role="alert" className="p-2 text-sm">Không tải được sản phẩm. <button type="button" onClick={() => setRevision(value => value + 1)} className="underline">Thử lại</button></p>
          : !products.length ? <p className="p-2 text-sm">Không tìm thấy sản phẩm.</p>
          : products.map(product => {
            const checked = selected.includes(product.id);
            return (
              <button
                key={product.id}
                type="button"
                role="checkbox"
                aria-checked={checked}
                disabled={disabled || (!checked && selected.length >= 50)}
                onClick={() => onChange(checked ? selected.filter(id => id !== product.id) : [...selected, product.id])}
                className="flex min-h-11 w-full items-center gap-3 rounded-lg bg-[#FAF8F5] px-3 py-2 text-left text-sm text-[#1A1612] enabled:hover:bg-[#FBF5EB] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#B88E4F] disabled:opacity-50"
              >
                <span aria-hidden="true" className={`grid size-4 shrink-0 place-items-center rounded border ${checked
                  ? 'border-[#B88E4F] bg-[#C59B58] text-[#231D15]'
                  : 'border-[#C9BDA9] bg-white'}`}>
                  {checked && <Check size={12} strokeWidth={2.5} />}
                </span>
                <img
                  src={getSafeProductImageUrl(product.imageUrl)}
                  onError={handleProductImageError}
                  alt=""
                  width={32}
                  height={32}
                  className="size-8 shrink-0 rounded-md border border-[#EAE4D7] bg-white object-cover"
                />
                <span className="min-w-0 break-words">{product.title}</span>
              </button>
            );
          })}
      </div>
      {totalPages > 1 && !error && <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <button type="button" disabled={loading || page <= 1} onClick={() => setPage(page - 1)} className="min-h-10 px-2 underline disabled:opacity-40">Trang trước</button>
        <span>{page}/{totalPages}</span>
        <button type="button" disabled={loading || page >= totalPages} onClick={() => setPage(page + 1)} className="min-h-10 px-2 underline disabled:opacity-40">Trang sau</button>
      </div>}
    </fieldset>
  );
}
