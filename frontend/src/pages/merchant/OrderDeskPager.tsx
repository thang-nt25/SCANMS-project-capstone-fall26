import { ChevronLeft, ChevronRight } from 'lucide-react';

type Props = {
  page: number;
  pages: number;
  size: number;
  total: number;
  label: string;
  hideRange?: boolean;
  disabled?: boolean;
  onChange: (page: number) => void;
};

export function OrderDeskPager({ page, pages, size, total, label, hideRange, disabled, onChange }: Props) {
  if (!total) return null;
  const numbers = Array.from({length: pages}, (_, i) => i+1)
    .filter(n => n === 1 || n === pages || Math.abs(n-page) <= 1 || pages <= 5);
  return <nav className="desk-pager" aria-label={'Phân trang '+label}>
    <span className={hideRange ? "sr-only" : undefined} aria-live="polite">{(page-1)*size+1}–{Math.min(total,page*size)} / {total} {label}</span>
    <div>
      <button type="button" aria-label="Trang trước" disabled={disabled || page<=1} onClick={()=>onChange(page-1)}><ChevronLeft size={15}/></button>
      {numbers.map((n,i)=><span key={n}>
        {i>0 && numbers[i-1]<n-1 && <span aria-hidden>…</span>}
        <button type="button" disabled={disabled} aria-current={n===page?'page':undefined} onClick={()=>onChange(n)}>{n}</button>
      </span>)}
      <button type="button" aria-label="Trang sau" disabled={disabled || page>=pages} onClick={()=>onChange(page+1)}><ChevronRight size={15}/></button>
    </div>
  </nav>;
}
