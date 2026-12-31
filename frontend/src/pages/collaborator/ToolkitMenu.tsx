import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Ellipsis } from 'lucide-react';
import './toolkit-tables.css';

export function ToolkitMenu({label, children}: {label:string; children:ReactNode}) {
  const id = useId();
  const panel = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    if (!open) return;
    const menu = panel.current!;
    const button = trigger.current!;
    const place = () => {
      const box = button.getBoundingClientRect();
      const bottom = button.closest('.workspace-page-column')?.getBoundingClientRect().bottom ?? innerHeight;
      const above = Math.min(bottom, innerHeight) - box.bottom < menu.offsetHeight + 8;
      menu.style.top = above ? 'auto' : 'calc(100% + 4px)';
      menu.style.bottom = above ? 'calc(100% + 4px)' : 'auto';
      menu.style.right = box.right < menu.offsetWidth + 8 ? 'auto' : '0';
      menu.style.left = box.right < menu.offsetWidth + 8 ? '0' : 'auto';
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (!trigger.current?.parentElement?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus({preventScroll:true});
      }
    };
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return <div className="tm-menu-anchor">
    <button ref={trigger} type="button" className="tm-more" aria-label={label}
      aria-controls={id} aria-expanded={open} onClick={()=>setOpen(value=>!value)}>
      <Ellipsis size={19}/>
    </button>
    <div id={id} ref={panel} hidden={!open} className="tm-menu"
      onClick={event => { if ((event.target as Element).closest('button, a[href]')) setOpen(false); }}>
      {children}
    </div>
  </div>;
}
