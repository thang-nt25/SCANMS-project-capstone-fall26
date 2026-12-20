import { useState, type ReactNode } from 'react';
import { UsersRound, Handshake, UserRound, Store, ChevronLeft, ChevronRight, CircleCheck, LockKeyhole, type LucideIcon } from 'lucide-react';
import './directory-controls.css';

export const directorySections = [
  { id: 'staff', label: 'Nhân sự nội bộ', icon: UsersRound },
  { id: 'kol', label: 'KOL / Cộng tác viên', icon: Handshake },
  { id: 'customers', label: 'Khách hàng', icon: UserRound },
  { id: 'stores', label: 'Cửa hàng & Kho', icon: Store },
] as const;
export function DirectoryHeading({children,section}: {children?: ReactNode;section:typeof directorySections[number]['id']}) {
  const current = directorySections.find(item=>item.id===section) ?? directorySections[0];
  return <header className="dir-heading">
    <h1><current.icon size={21}/>{current.label}</h1>{children}
  </header>;
}

export function DirectoryMetrics<T extends string>({items,active,onSelect}: {
  items: [T,string,number | undefined,LucideIcon][];
  active: string;
  onSelect: (key:T) => void;
}) {
  return <div className="dir-metrics">{items.map(([key,label,count,Icon]) =>
    <button key={key} type="button" aria-pressed={active === key} onClick={() => onSelect(key)}>
      <Icon size={20}/><strong>{count ?? '—'}</strong>{label}
    </button>)}</div>;
}

export function DirectoryAvatar({name,url}: {name:string;url?:string|null}) {
  const [failed,setFailed] = useState('');
  return <span aria-hidden="true" className="dir-avatar">
    {url && url !== failed ? <img src={url} alt="" onError={() => setFailed(url)}/> : name?.trim().charAt(0).toUpperCase() || '—'}
  </span>;
}

export function DirectoryState({active, inactive='Đã khóa'}:{active:boolean;inactive?:string}) {
  return <span className="inline-flex items-center gap-2 text-xs font-medium">
    {active ? <CircleCheck size={15} color="#059669"/> : <LockKeyhole size={15} color="#DC2626"/>}
    {active ? 'Hoạt động' : inactive}
  </span>;
}

export function DirectoryPager({page,pages,onChange}:{page:number;pages:number;onChange:(page:number)=>void}) {
  if (pages <= 1) return null;
  const start = Math.max(1,Math.min(page-2,pages-4));
  return <nav aria-label="Phân trang" className="dir-pages">
    <button aria-label="Trang trước" disabled={page<=1} onClick={()=>onChange(page-1)}><ChevronLeft size={16}/></button>
    {Array.from({length:Math.min(5,pages)},(_,i)=>start+i).map(n =>
      <button key={n} aria-current={n===page?'page':undefined} onClick={()=>onChange(n)}>{n}</button>)}
    <button aria-label="Trang sau" disabled={page>=pages} onClick={()=>onChange(page+1)}><ChevronRight size={16}/></button>
  </nav>;
}
