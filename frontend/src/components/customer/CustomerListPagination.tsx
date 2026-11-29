import { ChevronLeft, ChevronRight } from 'lucide-react';

const buttonClass = 'inline-flex min-h-9 min-w-16 items-center justify-center gap-1 rounded-lg border border-[#EAE4D7] bg-white px-2.5 font-semibold text-[#1A1612] transition-colors hover:enabled:bg-[#FBF5EB] disabled:cursor-not-allowed disabled:opacity-45';

export function CustomerListPagination({ page, total, limit, itemLabel, busy = false, onPageChange }: {
  page: number;
  total: number;
  limit: number;
  itemLabel: string;
  busy?: boolean;
  onPageChange: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / limit));
  return (
    <nav aria-label={`Phân trang ${itemLabel}`} aria-busy={busy} className="flex items-center justify-end border-t border-[#EAE4D7] bg-[#FAF8F5] px-4 py-3 text-xs text-[#7D715E]">
      <div className="grid grid-cols-[1fr_auto_1fr] items-center">
        <button type="button" className={buttonClass} disabled={busy || page <= 1} onClick={() => onPageChange(page - 1)}>
          <ChevronLeft size={14} aria-hidden="true" />
          Trước
        </button>
        <span className="min-w-[5.75rem] px-2 text-center font-medium tabular-nums" aria-current="page" aria-live="polite">Trang {page} / {pages}</span>
        <button type="button" className={buttonClass} disabled={busy || page >= pages} onClick={() => onPageChange(page + 1)}>
          Sau
          <ChevronRight size={14} aria-hidden="true" />
        </button>
      </div>
    </nav>
  );
}
