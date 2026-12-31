import { useId, useState } from 'react';
import {
  ResponsiveContainer, AreaChart, Area,
  CartesianGrid, XAxis, YAxis, Tooltip,
} from 'recharts';
import { FileSpreadsheet } from 'lucide-react';
import { DailyPerformanceDialog } from './DailyPerformanceDialog';
import type { TimeSeriesPoint } from '@/services/analytics.service';

type Metric = 'clicks' | 'orders' | 'revenue' | 'commission';
const labels: Record<Metric, string> = {
  clicks: 'Lượt nhấp', orders: 'Đơn phát sinh', revenue: 'Giá trị đơn đã giao', commission: 'Thù lao đã duyệt',
};
const number = (value: number) => Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0;
const money = (key: Metric) => key === 'revenue' || key === 'commission';
const format = (value: number, key: Metric) => `${number(value).toLocaleString('vi-VN')}${money(key) ? ' ₫' : ''}`;
const compact = (value: number) => new Intl.NumberFormat('vi-VN', { notation: 'compact', maximumFractionDigits: 1 }).format(value);

function DayTooltip({ active, payload, metric }: { active?: boolean; payload?: readonly any[]; metric: Metric }) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div className="rounded-lg border border-[#EEDFC6] bg-white px-2.5 py-2 shadow-sm text-[11px]">
      <p className="m-0 mb-1 text-[10px] leading-4 text-[#7D715E]">{point.label}</p>
      <div className="flex items-center justify-between gap-3 leading-4"><span className="text-[#7D715E]">{labels[metric]}</span><strong className="font-semibold tabular-nums text-[#1A1612]">{format(point[metric], metric)}</strong></div>
    </div>
  );
}

export default function AffiliatePerformanceChart({ points, metric }: { points: TimeSeriesPoint[]; metric: Metric }) {
  const [showTable, setShowTable] = useState(false);
  const uid = useId().replace(/:/g, '');
  const data = points.map(point => ({ ...point, clicks: number(point.clicks), orders: number(point.orders), revenue: number(point.revenue), commission: number(point.commission) }));
  const total = data.reduce((sum, point) => sum + point[metric], 0);
  const activeDays = data.filter(point => point[metric] > 0).length;
  const currency = money(metric);
  const common = { data, margin: { top: 20, right: 16, left: 0, bottom: 8 }, accessibilityLayer: true };
  const axes = <>
    <CartesianGrid vertical stroke="#EAE4D7" strokeDasharray="3 5" />
    <XAxis dataKey="label" axisLine={false} tickLine={false} minTickGap={30} tickMargin={12} tick={{ fill: '#7D715E', fontSize: 12 }} />
    <YAxis axisLine={false} tickLine={false} width={58} tickCount={5} allowDecimals={currency} tickFormatter={compact} tick={{ fill: '#7D715E', fontSize: 12 }} domain={[0, 'auto']} />
    <Tooltip content={<DayTooltip metric={metric} />} offset={12} cursor={{ stroke: '#EEDFC6', strokeDasharray: '4 4' }} />
  </>;
  return (
    <div className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#7D715E]">
        <span aria-live="polite"><strong className="text-[#1A1612]">{labels[metric]} · {format(total, metric)}</strong> · {activeDays}/{data.length} ngày có phát sinh</span>
        <button type="button" aria-haspopup="dialog" onClick={() => setShowTable(true)} className="text-[#805720]"><FileSpreadsheet size={14}/>Số liệu theo ngày</button>
      </div>
      <div className="relative mt-2 h-[185px] w-full min-w-0" role="group" aria-label={`Xu hướng ${labels[metric]} theo ngày; tổng ${format(total, metric)}`}>
        <ResponsiveContainer key={metric} width="100%" height="100%">
            <AreaChart {...common}>
              <defs><linearGradient id={`affiliate-area-${uid}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#C59B58" stopOpacity={.32} /><stop offset="100%" stopColor="#C59B58" stopOpacity={.02} /></linearGradient></defs>
              {axes}<Area type="monotone" dataKey={metric} name={labels[metric]} stroke="#B88E4F" strokeWidth={2.5} fill={`url(#affiliate-area-${uid})`} dot={data.length <= 14 ? { r: 4, strokeWidth: 2, fill: '#fff' } : false} activeDot={{ r: 5, stroke: '#fff', strokeWidth: 2 }} isAnimationActive={false} />
            </AreaChart>
        </ResponsiveContainer>
        {total === 0 && <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <span className="rounded-md bg-white/95 px-3 py-1 text-center text-sm text-[#715126]">
            {metric === 'orders' ? 'Chưa có đơn hàng' : metric === 'commission' ? 'Chưa có thù lao được duyệt' : metric === 'clicks' ? 'Chưa có lượt nhấp' : 'Chưa có đơn đã giao'} trong kỳ này
          </span>
        </div>}
      </div>
      {showTable && <DailyPerformanceDialog points={data} metric={metric} onClose={() => setShowTable(false)}/>}
    </div>
  );
}
