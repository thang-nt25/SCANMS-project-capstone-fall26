import { CalendarDays } from "lucide-react";
import { useEffect, useState } from 'react';

const vietnamDate = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Asia/Ho_Chi_Minh',
});

export const MAX_DEAL_DAYS = 366;
const dayMs = 86400000;
const localDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' });

export function useDealTerm() {
  const [term, setTerm] = useState('days');
  const [manual, setManual] = useState('14');
  const [customEnd, setCustomEnd] = useState('');
  const [today, setToday] = useState(() => localDay.format(Date.now()));
  useEffect(() => {
    const refresh = () => setToday(localDay.format(Date.now()));
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);

  const start = Date.parse(today);
  const end = new Date(start);
  if (term === 'days') {
    end.setTime(start + Number(manual) * dayMs);
  } else if (term === 'custom') {
    end.setTime(Date.parse(customEnd));
  } else if (term) {
    // Clamp to the last day of the target month, e.g. Jan 31 → Feb 28.
    const day = end.getUTCDate();
    end.setUTCMonth(end.getUTCMonth() + Number(term) + 1, 0);
    end.setUTCDate(Math.min(day, end.getUTCDate()));
  }
  const dateAfter = (n: number) => new Date(start + n * dayMs).toISOString().slice(0, 10);
  return { manual, setManual, term, setTerm, customEnd, setCustomEnd, days: (end.getTime() - start) / dayMs,
    minEnd: dateAfter(7), maxEnd: dateAfter(MAX_DEAL_DAYS) };
}

export function validDealDays(value: unknown, review = false) {
  const days = Number(value);
  return Number.isInteger(days) && days >= (review ? 1 : 7) && days <= MAX_DEAL_DAYS;
}

export function DealDatePreview({ days, review = false, compact, summary }: { summary?:boolean; days: unknown; review?: boolean; compact?: boolean }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);


  if (summary && validDealDays(days,review)) return <div className="sc-date-preview" aria-live="polite">
    <CalendarDays/><div><strong>{vietnamDate.format(now)} – {vietnamDate.format(now + Number(days)*dayMs)} · {Number(days)} ngày</strong>
    <div>Thời gian thực tế tính từ ngày duyệt cuối cùng.</div></div>
  </div>;
  if (compact) return <div aria-live="polite" className="mt-2! text-xs leading-5 text-[#625643]">
    {validDealDays(days) ? <div className="flex items-center gap-1.5">
      <CalendarDays size={15} className="shrink-0 text-[#996628]"/>
      <span>Dự kiến {vietnamDate.format(now)} → {vietnamDate.format(now + Number(days)*dayMs)} · {Number(days)} ngày</span>
    </div> : 'Chọn thời hạn từ 7 đến 366 ngày.'}
  </div>;

  return (
    <div aria-live="polite" className="mt-2 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-3 py-2 text-xs leading-5 text-[#231D15]">
      {validDealDays(days, review) ? (
        <>
          <strong className="block tabular-nums">
            Dự kiến từ {vietnamDate.format(now)} đến {vietnamDate.format(now + Number(days) * 86400000)} · {Number(days)} ngày
          </strong>
          Deal bắt đầu khi được duyệt lần cuối. Nếu duyệt muộn hơn, ngày kết thúc sẽ lùi tương ứng.
        </>
      ) : 'Chọn thời hạn từ 7 đến 366 ngày.'}
    </div>
  );
}

export function DealTermField({ value, disabled, id, compact }: {
  compact?: boolean;
  value: ReturnType<typeof useDealTerm>; disabled: boolean; id: string;
}) {
  const field = 'h-[42px] w-full min-w-0 rounded-lg border border-[#EAE4D7] bg-white px-2 text-xs focus:border-[#B88E4F]';
  if (compact) {
    const custom=value.term==='custom';
    const manual=value.term==='days';
    const control=field+' flex! items-center! h-[42px]! rounded-[8px]! text-[13px]! font-medium';
    return <>
      <div className="min-w-0">
        <label className="mb-2 block text-[13px] font-medium" htmlFor={id+'-unit'}>Thời hạn <span className="text-[#DC2626]">*</span></label>
        <select className={control} id={id+'-unit'} disabled={disabled} value={value.term} onChange={e=>value.setTerm(e.target.value)}>
          <option value="days">Theo ngày</option>
          {[1,3,6,12].map(m=><option key={m} value={m}>{m} tháng</option>)}
          <option value="custom">Chọn ngày kết thúc</option>
        </select>
      </div>
      <div className="min-w-0">
        <label className="mb-2 block text-[13px] font-medium" htmlFor={id}>{custom?'Ngày kết thúc':'Số ngày'} {custom||manual?<span className="text-[#DC2626]">*</span>:null}</label>
        {custom ? <input className={control} id={id} type="date" required disabled={disabled} min={value.minEnd} max={value.maxEnd} value={value.customEnd} onChange={e=>value.setCustomEnd(e.target.value)}/>
        : <div className="relative">
          <input id={id} type="number" aria-label="Số ngày cam kết" className={control+' pr-11! read-only:bg-[#FAF8F5]'} min={7} max={366} required readOnly={!manual} disabled={disabled} value={manual?value.manual:value.days} onChange={e=>value.setManual(e.target.value)}/>
          <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center text-xs text-[#7D715E]">ngày</span>
        </div>}
      </div>
    </>;
  }
  return <div className="min-w-0">
    <label className="mb-2 block text-[13px] font-medium" htmlFor={id+'-unit'}>Thời hạn *</label>
    <div className="flex gap-1.5">
      <select className={field} id={id+'-unit'} disabled={disabled} value={value.term} onChange={e=>value.setTerm(e.target.value)}>
        <option value="days">Số ngày</option>
        {[1,3,6,12].map(m=><option key={m} value={m}>{m} tháng</option>)}
        <option value="custom">Ngày kết thúc</option>
      </select>
      {value.term==='days' && <input className={field+' max-w-[42%]'} aria-label="Số ngày cam kết" id={id} type="number" min={7} max={366} required disabled={disabled} value={value.manual} onChange={e=>value.setManual(e.target.value)}/>}
    </div>
    {value.term==='custom' && <input className={field+' mt-2'} aria-label="Ngày kết thúc dự kiến" id={id} type="date" required disabled={disabled} min={value.minEnd} max={value.maxEnd} value={value.customEnd} onChange={e=>value.setCustomEnd(e.target.value)}/>}
  </div>;
}
