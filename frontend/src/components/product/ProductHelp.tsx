import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Info, X } from 'lucide-react';
import './product-help.css';

export function ProductHelp({ label, title, children }: {
  label: string; title: string; children: ReactNode;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLElement>(null);
  const [host, setHost] = useState<HTMLElement | null>(null);
  const dismiss = () => {
    setHost(null);
    trigger.current?.focus({ preventScroll: true });
  };

  useLayoutEffect(() => {
    const box = panel.current;
    const button = trigger.current;
    if (!host || !box || !button) return;
    // Keep the help inside the modal's focus scope, above its clipping boundary.
    box.showPopover();
    const place = () => {
      const frame = host.getBoundingClientRect();
      const icon = button.querySelector('svg')!.getBoundingClientRect();
      const mid = icon.top + icon.height / 2;
      const gap = 12;
      const room = frame.left - gap * 2;
      const side = room >= 292;
      box.style.width = Math.min(310, side ? room : innerWidth - gap * 2) + 'px';
      const height = box.offsetHeight;
      const width = box.offsetWidth;
      const above = mid > innerHeight / 2;
      const x = side ? frame.left - gap - width :
        Math.max(gap, Math.min(icon.left - width / 2, innerWidth - gap - width));
      const y = Math.max(gap, Math.min(innerHeight - gap - height,
        side ? frame.top : above ? icon.top - gap - height : icon.bottom + gap));
      box.style.left = x + 'px';
      box.style.top = y + 'px';
      box.dataset.edge = side ? 'right' : above ? 'bottom' : 'top';
      const offset = side ? mid - y : icon.left + icon.width / 2 - x;
      box.style.setProperty('--tip', Math.max(16, Math.min(offset, (side ? height : width) - 16)) + 'px');
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(box);
    const outside = (e: Event) => {
      if (!button.contains(e.target as Node) && !box.contains(e.target as Node)) setHost(null);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      dismiss();
    };
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    window.addEventListener('keydown', escape, true);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('keydown', escape, true);
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside);
    };
  }, [host]);

  return <>
    <button type="button" className="price-estimate-help" ref={trigger}
      aria-label={'Xem ' + title.toLocaleLowerCase('vi')} aria-expanded={!!host}
      aria-controls={host ? id : undefined}
      onClick={e => setHost(host ? null : e.currentTarget.closest<HTMLElement>('[role="dialog"]'))}>
      {label} <Info size={16} aria-hidden/>
    </button>
    {host && createPortal(
      <aside ref={panel} id={id} popover="manual" aria-label={title} className="product-help-popover">
        <div className="product-help-inner">
          <div className="product-help-heading">{title}
            <button type="button" aria-label="Đóng hướng dẫn" onClick={dismiss}><X size={17}/></button>
          </div>
          {children}
        </div>
      </aside>, host)}
  </>;
}
