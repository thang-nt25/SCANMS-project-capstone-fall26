import { ChevronRight } from 'lucide-react';
import './product-queue.css';

export function QueueFilter({ label, value, options, onChange }: {
  label: string;
  value: string;
  options: [string, string][];
  onChange: (value: string) => void;
}) {
  const caption = options.find(([key]) => key === value)?.[1] ?? options[0][1];
  return (
    <div className="pq-filter" title={caption}>
      <span aria-hidden="true">{caption}</span>
      <ChevronRight size={16} aria-hidden="true"/>
      <select aria-label={label} value={value} onChange={e => onChange(e.target.value)}>
        {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </div>
  );
}
