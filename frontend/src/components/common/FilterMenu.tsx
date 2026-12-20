import './filter-menu.css';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { CalendarDays, Check, ChevronDown, Search } from 'lucide-react';

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replaceAll('đ', 'd');

export function FilterMenu({
  label,
  value,
  options,
  onChange,
  calendar = false,
  searchable = false,
  compactBelow = false,
  periodCaption,
  hint,
}: {
  label: string;
  value: string;
  options: [string, string][];
  onChange: (key: string) => void;
  calendar?: boolean;
  searchable?: boolean;
  compactBelow?: boolean;
  periodCaption?: string;
  hint?: string;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const caption = periodCaption ?? options.find(([key]) => key === value)?.[1] ?? options[0][1];
  const shown = options.filter(([, name]) => normalize(name).includes(normalize(query.trim())));
  useLayoutEffect(() => {
    const box = menu.current,
      button = trigger.current;
    if (!box || !button) return;
    function position() {
      if (!button || !box) return;
      const r = button.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) {
        box.hidePopover();
        return;
      }
      const viewport = document.documentElement.clientWidth;
      const width = Math.min(viewport, r.width);
      const below = innerHeight - r.bottom - 16,
        above = r.top - 16;
      const maxHeight = parseFloat(getComputedStyle(box).getPropertyValue('--filter-height')) || (periodCaption ? 320 : 280);
      const up = !compactBelow && below < Math.min(maxHeight, options.length * 40 + 64) && above > below;
      Object.assign(box.style, {
        width: width + 'px',
        left: Math.max(0, Math.min(r.left, viewport - width)) + 'px',
        maxHeight: Math.max(0, Math.min(maxHeight, up ? above : below)) + 'px',
        top: up ? 'auto' : r.bottom + 6 + 'px',
        bottom: up ? innerHeight - r.top + 6 + 'px' : 'auto',
      });
    }
    // The native popover can paint before React receives the toggle event.
    const beforeToggle = (event: ToggleEvent) => {
      if (event.newState !== 'open') return;
      if (compactBelow && innerHeight - button.getBoundingClientRect().bottom < 252) {
        button.scrollIntoView({ block: 'start', inline: 'nearest', behavior: 'instant' });
      }
      position();
    };
    box.addEventListener('beforetoggle', beforeToggle);
    if (!open) return () => box.removeEventListener('beforetoggle', beforeToggle);
    position();
    const observer = new ResizeObserver(position);
    observer.observe(button);
    const active = box.querySelector<HTMLButtonElement>('[aria-pressed=true]') ?? box.querySelector('button');
    active?.scrollIntoView({ block: 'nearest' });
    (box.querySelector('input') ?? active)?.focus({ preventScroll: true });
    const follow = (e: Event) => {
      if (!box.contains(e.target as Node)) position();
    };
    window.addEventListener('resize', position);
    document.addEventListener('scroll', follow, true);
    return () => {
      box.removeEventListener('beforetoggle', beforeToggle);
      observer.disconnect();
      window.removeEventListener('resize', position);
      document.removeEventListener('scroll', follow, true);
    };
  }, [open, options.length, periodCaption, compactBelow]);
  return (
    <>
      <button
        type="button"
        data-value={value}
        ref={trigger}
        aria-description={hint}
        aria-label={label + ' · ' + caption}
        aria-expanded={open}
        popoverTarget={id}
        className={periodCaption ? 'pm-picker period-button' : calendar ? 'pm-picker pm-month' : 'pm-picker'}
      >
        {calendar && <CalendarDays size={16} />}
        <span>{caption}</span>
        <ChevronDown size={15} />
      </button>
      <div
        id={id}
        ref={menu}
        popover="auto"
        data-compact-below={compactBelow || undefined}
        className={periodCaption ? 'pm-options period-menu' : 'pm-options'}
        aria-label={label}
        onToggle={(e) => {
          setOpen(e.newState === 'open');
          if (e.newState === 'closed') setQuery('');
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            menu.current?.hidePopover();
            trigger.current?.focus({preventScroll:true});
            return;
          }
          const buttons = Array.from(e.currentTarget.querySelectorAll('button'));
          const i = buttons.indexOf(e.target as HTMLButtonElement);
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            buttons[
              i < 0 ? 0 : (i + (e.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
            ]?.focus();
          }
          if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
            e.preventDefault();
            buttons[0]?.click();
          }
        }}
      >
        {searchable && (
          <div>
            <Search size={15} />
            <input
              aria-label={'Tìm ' + label.toLowerCase()}
              placeholder={'Tìm ' + label.toLowerCase() + '…'}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        )}
        <section>
          {shown.map(([key, name]) => (
            <button
              type="button"
              data-value={key}
              key={key}
              aria-pressed={key === value}
              onClick={() => {
                onChange(key);
                menu.current?.hidePopover();
                trigger.current?.focus({ preventScroll: true });
              }}
            >
              {name}
              {value === key && <Check size={16} />}
            </button>
          ))}
          {!shown.length && <p role="status">Không tìm thấy kết quả</p>}
        </section>
      </div>
    </>
  );
}
