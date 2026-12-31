import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

type Metric = [string, ReactNode, LucideIcon, string?];
export function ToolkitMetrics({items, label}: {items: Metric[]; label: string}) {
  return <div className="ko-cards" role="group" aria-label={label}>
    {items.map(([name,value,Icon,hint]) => <article key={name}>
      <Icon aria-hidden="true" /><span>{name}</span><strong>{value}</strong>
      {hint && <div>{hint}</div>}
    </article>)}
  </div>;
}
