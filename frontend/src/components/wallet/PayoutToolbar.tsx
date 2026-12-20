import { ChevronDown, Search, SlidersHorizontal } from 'lucide-react';

type Filter = {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
};

type Props = {
  title: string;
  search: string;
  placeholder: string;
  onSearch: (value: string) => void;
  status: Filter;
};

function ToolbarFilter({ filter }: { filter: Filter }) {
  return <label className="payout-status">
    <SlidersHorizontal size={16} aria-hidden="true"/>
    <select aria-label={filter.label} value={filter.value} onChange={e=>filter.onChange(e.target.value)}>
      {filter.options.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}
    </select>
    <ChevronDown size={16} aria-hidden="true"/>
  </label>;
}

export function PayoutToolbar({ title, search, placeholder, onSearch, status }: Props) {
  return <div className="kol-toolbar">
    <h2>{title}</h2>
    <label className="payout-search">
      <Search size={17} aria-hidden="true"/>
      <input type="search" aria-label={placeholder} placeholder={placeholder + '…'}
        value={search} onChange={event=>onSearch(event.target.value)}/>
    </label>
    <ToolbarFilter filter={status}/>
  </div>;
}
