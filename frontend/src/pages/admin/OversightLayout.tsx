import { ChevronLeft, ChevronRight, type LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { HubTabs, type HubTabItem } from '@/components/common/HubTabs';
import './oversight-layout.css';

export function OversightHeader({tabs, activeTab, onChange, children}: {
  tabs: HubTabItem[]; activeTab: string; onChange: (id:string)=>void; children?: ReactNode;
}) {
  const current = tabs.find(tab=>tab.id===activeTab) ?? tabs[0];
  return <header className="ops-head">
    <div className="ops-heading"><h1><current.icon size={22}/>{activeTab === 'ai-matching' && 'SCANMS – '}{current.label}</h1>{children}</div>
    <HubTabs tabs={tabs} activeTab={activeTab} onChange={onChange} stretchTabs variant="framed" tone="white" className="mb-0"/>
  </header>;
}

export function OversightMetrics({items, busy}: {
  items: [string, ReactNode, LucideIcon, string?][]; busy?: boolean;
}) {
  return <div className="ops-metrics" aria-busy={busy}>
    {items.map(([label,value,Icon,hint])=><div key={label} title={hint}>
      <span>{label}</span><Icon size={34}/><strong>{busy?'—':value}</strong>{hint && <small>{hint}</small>}
    </div>)}
  </div>;
}

export function OversightPager({page,total,onChange,size=10,showRange=true}: {
  page:number; total:number; onChange:(page:number)=>void; size?:number; showRange?:boolean;
}) {
  if (!total) return null;
  const last=Math.ceil(total/size);
  if (!showRange && last === 1) return null;
  const first=Math.max(2,Math.min(page-1,last-3));
  const pages=[...new Set([1,first,first+1,first+2,last])].filter(n=>n<=last);
  return <div className="ops-pager">
    {showRange && <span>{(page-1)*size+1}–{Math.min(page*size,total)} / {total}</span>}
    {last>1 && <nav aria-label="Phân trang">
      <button type="button" disabled={page<=1} aria-label="Trang trước" onClick={()=>onChange(page-1)}><ChevronLeft size={15}/></button>
      {pages.map((n,i)=><span key={n}>{n-pages[i-1]>1 && '…'}<button type="button" aria-current={page===n?'page':undefined} onClick={()=>onChange(n)}>{n}</button></span>)}
      <button type="button" disabled={page>=last} aria-label="Trang sau" onClick={()=>onChange(page+1)}><ChevronRight size={15}/></button>
    </nav>}
  </div>;
}
