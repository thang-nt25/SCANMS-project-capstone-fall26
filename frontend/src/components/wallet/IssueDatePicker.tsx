import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { vnToday } from './FinancePeriod';

const display = (date: string) => date.split('-').reverse().join('/');

export function IssueDatePicker({ onChange }: { onChange: () => void }) {
  const [date, setDate] = useState('');
  const [host, setHost] = useState<HTMLElement | null>(null);
  const [month, setMonth] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const today = vnToday();
  const first = new Date(month);
  const year = first.getUTCFullYear();
  const index = first.getUTCMonth();
  const offset = (first.getUTCDay() + 6) % 7;
  const move = (step: number) => setMonth(Date.UTC(year, index + step, 1));

  function choose(next: string) {
    setDate(next);
    setHost(null);
    trigger.current?.focus({ preventScroll: true });
    onChange();
  }

  useLayoutEffect(() => {
    const popup = panel.current;
    const button = trigger.current;
    if (!host || !popup || !button) return;
    function position() {
      if (!host || !popup || !button) return;
      const box = host.getBoundingClientRect();
      const field = button.getBoundingClientRect();
      const above = field.top - box.top - popup.offsetHeight - 8;
      const below = field.bottom - box.top + 8;
      const top = below + popup.offsetHeight <= host.clientHeight - 8 ? below : above;
      popup.style.top = Math.max(8, Math.min(top, host.clientHeight - popup.offsetHeight - 8)) + 'px';
      popup.style.right = Math.max(8, Math.min(box.right - field.right, host.clientWidth - popup.offsetWidth - 8)) + 'px';
    }
    const outside = (event: Event) => {
      if (!popup.contains(event.target as Node) && !button.contains(event.target as Node)) setHost(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      event.preventDefault();
      setHost(null);
      button.focus({ preventScroll: true });
    };
    position();
    popup.querySelector<HTMLButtonElement>('[aria-pressed=true], [aria-current=date]')?.focus({ preventScroll: true });
    const observer = new ResizeObserver(position);
    observer.observe(host);
    observer.observe(popup);
    host.addEventListener('scroll', position, true);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      observer.disconnect();
      host.removeEventListener('scroll', position, true);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [host]);

  return <div className="issue-date">
    <input type="hidden" name="issuedAt" value={date}/>
    <label htmlFor="certificate-date-trigger">Ngày phát hành</label>
    <button type="button" id="certificate-date-trigger" ref={trigger} aria-expanded={!!host}
      onClick={event => {
        setMonth(Date.parse((date || today).slice(0, 7) + '-01'));
        setHost(host ? null : event.currentTarget.closest<HTMLElement>('.finance-certificate-dialog'));
      }}>{date ? display(date) : 'Ngày / tháng / năm'}<CalendarDays size={17}/></button>
    {host && createPortal(<div className="issue-calendar" ref={panel} role="group" aria-label="Chọn ngày phát hành">
      <div>
        <button type="button" aria-label="Tháng trước" onClick={() => move(-1)}><ChevronLeft size={17}/></button>
        <strong aria-live="polite">Tháng {index + 1} năm {year}</strong>
        <button type="button" aria-label="Tháng sau" onClick={() => move(1)}><ChevronRight size={17}/></button>
      </div>
      <section>
        {['T2','T3','T4','T5','T6','T7','CN'].map(day => <span key={day}>{day}</span>)}
        {Array.from({ length: 42 }, (_, i) => {
          const day = new Date(Date.UTC(year, index, i + 1 - offset));
          const iso = day.toISOString().slice(0, 10);
          return <button type="button" key={iso} data-muted={day.getUTCMonth() !== index}
            aria-label={display(iso)} aria-current={today === iso ? 'date' : undefined}
            aria-pressed={date === iso} onClick={() => choose(iso)}>{day.getUTCDate()}</button>;
        })}
      </section>
      <div><button type="button" onClick={() => choose('')}>Xóa</button>
        <button type="button" onClick={() => choose(vnToday())}>Hôm nay</button></div>
    </div>, host)}
  </div>;
}
