import { createPortal } from 'react-dom';
import { CalendarDays, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import './finance-period.css';
import { useState } from 'react';
import { FilterMenu } from '../common/FilterMenu';
import { Modal } from '../ui/Modal';
import type { ReportRange } from './finance-export';

export const vnToday = () => new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
export const presets = { today: 'Hôm nay', week: '7 ngày qua', recent: '30 ngày gần nhất', month: 'Tháng này', previous: 'Tháng trước', all: 'Tất cả thời gian' };
export type Period = keyof typeof presets | Required<ReportRange>;

export function periodRange(period: Period, today = vnToday()): ReportRange {
  if (typeof period !== 'string') return period;
  const shift = (day: string, days: number) => new Date(Date.parse(day) + days * 86400000).toISOString().slice(0, 10);
  const first = today.slice(0, 7) + '-01';
  if (period === 'all') return {};
  if (period === 'previous') {
    const to = shift(first, -1);
    return { from: to.slice(0, 7) + '-01', to };
  }
  return { from: period === 'month' ? first : shift(today, { today: 0, week: -6, recent: -29 }[period]), to: today };
}

export function FinancePeriod({ value, onChange, hint, compactBelow }: { compactBelow?: boolean; hint: string; value: Period; onChange: (value: Period) => void }) {
  const [draft, setDraft] = useState<ReportRange | null>(null);
  const custom = typeof value !== 'string';
  const short = (date: string) => date.split('-').reverse().join('/').slice(0, 5);
  return <>
    <div className="payout-period-control">
      <FilterMenu calendar compactBelow={compactBelow} label="Thời gian báo cáo" hint={hint}
        value={custom ? 'custom' : value}
        periodCaption={custom ? short(value.from)+' – '+short(value.to) : presets[value]}
        options={[...Object.entries(presets), ['custom','Tùy chỉnh']]}
        onChange={key=>{
          if(key==='custom') setDraft(periodRange(value==='all'?'recent':value));
          else onChange(key as keyof typeof presets);
        }}/>
    </div>
    {draft && createPortal(
      <PeriodDialog initial={draft} close={() => setDraft(null)} apply={range => {
        onChange(range);
        setDraft(null);
      }}/>,
      document.body
    )}
  </>;
}

type Range = Required<ReportRange>;
const displayDate = (iso:string) => iso.split('-').reverse().join('/');
const monthStart = (iso:string) => Date.parse(iso.slice(0,7)+'-01');

function PeriodDialog({initial,close,apply}:{
  initial:ReportRange;
  close:()=>void;
  apply:(range:Range)=>void;
}) {
  const today = vnToday();
  const [from,setFrom] = useState(initial.from || today);
  const [to,setTo] = useState(initial.to || today);
  const [field,setField] = useState<keyof Range>('from');
  const [month,setMonth] = useState(()=>monthStart(from));
  const first = new Date(month);
  const year = first.getUTCFullYear();
  const index = first.getUTCMonth();
  const offset = (first.getUTCDay()+6)%7;
  const days = new Date(Date.UTC(year,index+1,0)).getUTCDate();
  const lastMonth = monthStart(today);
  const valid = from<=to && to<=today;
  function focusField(next:keyof Range) {
    setField(next);
    setMonth(monthStart(next==='from'?from:to));
  }
  function choose(date:string) {
    if(field==='from') {
      setFrom(date);
      if(date>to) setTo(date);
      setField('to');
    } else {
      setTo(date);
    }
  }
  function navigate(step:number) {
    setMonth(Math.min(lastMonth,Date.UTC(year,index+step,1)));
  }
  return <Modal isOpen stickyHeader maxWidth="xl" className="finance-calendar" onClose={close}
    title="Chọn khoảng thời gian" icon={<CalendarDays size={18}/>}
    footer={<div className="period-actions">
      <button type="button" onClick={()=>{setMonth(lastMonth);choose(today)}}>Hôm nay</button>
      <button type="button" onClick={close}>Hủy</button>
      <button type="button" disabled={!valid} onClick={()=>apply({from,to})}>Áp dụng</button>
    </div>}>
    <div className="period-fields">
      {(['from','to'] as const).map(key=><button type="button" key={key} aria-pressed={field===key} onClick={()=>focusField(key)}>
        <span>{key==='from'?'Từ ngày':'Đến ngày'}</span>
        <strong>{displayDate(key==='from'?from:to)}<CalendarDays size={16}/></strong>
      </button>)}
    </div>
    <div className="period-month">
      <button type="button" aria-label="Năm trước" disabled={year<=1000} onClick={()=>navigate(-12)}><ChevronsLeft/></button>
      <button type="button" aria-label="Tháng trước" disabled={year===1000 && index===0} onClick={()=>navigate(-1)}><ChevronLeft/></button>
      <strong aria-live="polite">Tháng {index+1} năm {year}</strong>
      <button type="button" aria-label="Tháng sau" disabled={month>=lastMonth} onClick={()=>navigate(1)}><ChevronRight/></button>
      <button type="button" aria-label="Năm sau" disabled={year>=new Date(lastMonth).getUTCFullYear()} onClick={()=>navigate(12)}><ChevronsRight/></button>
    </div>
    <div className="period-days" role="group" aria-label={field==='from'?'Chọn ngày bắt đầu':'Chọn ngày kết thúc'}>
      {['T2','T3','T4','T5','T6','T7','CN'].map(day=><span key={day}>{day}</span>)}
      {Array.from({length:42},(_,i)=>{
        const day=i-offset+1;
        if(day<1||day>days) return <span key={i}/>;
        const iso=new Date(month+(day-1)*86400000).toISOString().slice(0,10);
        return <button type="button" key={i} aria-label={displayDate(iso)}
          disabled={iso>today || (field==='to' && iso<from)}
          aria-current={iso===today?'date':undefined}
          aria-pressed={iso===from||iso===to} data-between={iso>from&&iso<to}
          onClick={()=>choose(iso)}>{day}</button>;
      })}
    </div>
  </Modal>;
}
