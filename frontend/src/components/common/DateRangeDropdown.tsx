import { FilterMenu } from './FilterMenu';

const options: [string, string][] = [
  ['today', 'Hôm nay'],
  ['7d', '7 ngày qua'],
  ['30d', '30 ngày gần nhất'],
  ['this_quarter', 'Quý này'],
  ['this_year', 'Năm nay'],
  ['custom', 'Tùy chỉnh ngày'],
];
export function DateRangeDropdown({
  compact,
  range,
  setRange,
  onOpenCustom,
}: {
  compact?: boolean;
  range: string;
  setRange: (r: string) => void;
  onOpenCustom: () => void;
}) {
  return (
    <div className="min-w-0">
      <FilterMenu
        calendar
        label="Thời gian báo cáo"
        value={range}
        options={options}
        periodCaption={compact && range === '30d' ? '30 ngày qua' : compact && range === 'custom' ? 'Tùy chỉnh' : options.find(([key]) => key === range)?.[1] ?? 'Tháng này'}
        onChange={(key) => (key === 'custom' ? onOpenCustom() : setRange(key))}
      />
    </div>
  );
}
