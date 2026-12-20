import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Info, X } from 'lucide-react';
import './matching-help.css';

export function MatchingHelp({title, children, wide}: {title:string; children:ReactNode; wide?:boolean}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  function dismiss() {
    setOpen(false);
    trigger.current?.focus({preventScroll:true});
  }
  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        event.preventDefault();
        dismiss();
      }
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape, true);
    };
  }, [open]);

  return <div className={wide ? "sg-help sg-wide" : "sg-help"} ref={root}>
    <button type="button" aria-label={title} aria-expanded={open} aria-controls={open ? id : undefined}
      onClick={() => setOpen(!open)}><Info size={18}/></button>
    {open && <aside id={id} aria-label={title}>
      <div className="sg-help-title">{title}
        <button type="button" aria-label="Đóng hướng dẫn" onClick={dismiss}><X size={16}/></button>
      </div>
      <div className="sg-notes" tabIndex={0}>
        {children}
      </div>
    </aside>}
  </div>;
}

