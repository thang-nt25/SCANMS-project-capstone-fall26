import { Fragment } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export function WalletPagination({ page, pages, pending, loading, onChange, label }: {
  page: number;
  pages: number;
  pending: number | null;
  loading: boolean;
  onChange: (page: number) => void;
  label: string;
}) {
  const target = pending ?? page;
  const numbers = Array.from({ length: pages }, (_, i) => i + 1).filter(
    (n) =>
      pages <= 7 ||
      n === 1 ||
      n === pages ||
      (target <= 4 ? n <= 5 : target >= pages - 3 ? n >= pages - 4 : Math.abs(n - target) <= 1),
  );
  return (
    <nav aria-label={label} aria-busy={pending !== null}>
      <button
        aria-label="Trang trước"
        disabled={loading || target <= 1}
        onClick={() => onChange(target - 1)}
      >
        <ChevronLeft />
      </button>
      {numbers.map((n, i) => (
        <Fragment key={n}>
          {i > 0 && n - numbers[i - 1] > 1 && <span>…</span>}
          <button
            aria-current={page === n ? 'page' : undefined}
            aria-label={'Trang ' + n}
            data-pending={pending === n}
            disabled={loading || target === n}
            onClick={() => onChange(n)}
          >
            {n}
          </button>
        </Fragment>
      ))}
      <button
        aria-label="Trang sau"
        disabled={loading || target >= pages}
        onClick={() => onChange(target + 1)}
      >
        <ChevronRight />
      </button>
    </nav>
  );
}
