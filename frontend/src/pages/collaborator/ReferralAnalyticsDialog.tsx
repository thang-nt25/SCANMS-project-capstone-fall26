import { useClickRefresh } from './useClickRefresh';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarDays, ChevronDown, Info, Link2, MousePointerClick, Percent, ReceiptText, UserRound } from 'lucide-react';
import api from '../../services/api';
import './link-insights.css';
import { BarChart3, Loader2, Globe, QrCode } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import type { ReferralLinkItem } from '../../services/referral-links.service';
import { getSafeProductImageUrl, handleProductImageError } from '../../utils/marketplace.utils';

export { referralChannelLabel as getChannelLabel } from './referralChannels';

interface Props { link: ReferralLinkItem; data: any; loading: boolean; error: string | null; channelLabel: string; onClose: () => void }

interface Insights {
  rawClicks: number;
  validClicks: number;
  uniqueClicks: number;
  suspiciousClicks: number;
  conversions: number;
  conversionRate: number;
  breakdownByVia: { qr: number; link: number };
}

const number = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 2 });

export function ReferralAnalyticsDialog({ link, channelLabel, onClose }: Pick<Props, 'link' | 'channelLabel' | 'onClose'>) {
  const [days, setDays] = useState(0);
  const stats = useQuery<Insights>({
    queryKey: ['link-insights', link.id, days],
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnMount: 'always',
    refetchInterval: 15000,
    queryFn: async ({ signal }) => {
      const response = await api.get('/collaborator/referral-links/' + link.id + '/analytics', {
        signal, params: days ? { days } : {}, headers: { 'x-skip-cache': '1' },
      });
      const payload = response.data ?? response;
      const result = payload.analytics ?? payload;
      if (days && result.days !== days) throw new Error('Máy chủ chưa hỗ trợ lọc theo thời gian.');
      return result;
    },
  });
  useClickRefresh(true, stats.refetch);
  return <Modal isOpen stickyHeader title="Thống kê liên kết" icon={<BarChart3 size={24} />}
    onClose={onClose} maxWidth="4xl" className="link-insights" bodyClassName="li-body"
    headerAction={<label className="li-range">
      <CalendarDays size={18} />
      <select aria-label="Thời gian thống kê" value={days} onChange={e => setDays(Number(e.target.value))}>
        <option value={0}>Tất cả thời gian</option>
        {[7, 30, 90].map(n => <option key={n} value={n}>{n} ngày gần nhất</option>)}
      </select>
      <ChevronDown size={16} />
    </label>}>
    <div className="li-product">
      <img src={getSafeProductImageUrl(link.product?.imageUrl)} onError={handleProductImageError} alt="" />
      <div><strong title={link.product?.title}>{link.product?.title || 'Sản phẩm tiếp thị'}</strong><span>{link.store?.name}</span></div>
      <div><small>Mã liên kết</small><code>{link.shortCode}</code></div>
      <div><small>Kênh chia sẻ</small><span>{channelLabel}</span></div>
    </div>
    {stats.isPending ? <div className="li-message" role="status"><Loader2 className="animate-spin"/>Đang tải thống kê…</div>
      : stats.isError ? <div className="li-message" role="alert">
        {stats.error.message.startsWith('Máy chủ') ? stats.error.message : 'Không thể tải thống kê liên kết.'}
        <button onClick={() => stats.refetch()}>Thử lại</button></div>
      : <InsightCharts data={stats.data}/>}
    <p className="li-note"><Info size={17}/>Ghi nhận theo lượt nhấp cuối trong 30 ngày.</p>
  </Modal>;
}

function InsightCharts({ data }: { data: Insights }) {
  const total = data.rawClicks;
  const share = (value: number) => total ? value * 100 / total : 0;
  const metrics = [
    { label: 'Tổng lượt nhấp', value: number(total), Icon: MousePointerClick },
    { label: 'Nhấp duy nhất', value: number(data.uniqueClicks), Icon: UserRound },
    { label: 'Đơn ghi nhận', value: number(data.conversions), Icon: ReceiptText },
    { label: 'Tỷ lệ chuyển đổi', value: data.conversionRate == null ? '—' : number(Number(data.conversionRate)) + '%', Icon: Percent },
  ];
  return <>
    <div className="li-metrics">{metrics.map(({ label, value, Icon }) =>
      <div key={label}><Icon size={17}/>{label}<strong>{value}</strong></div>)}</div>
    <div className="li-charts">
      <section><h4>Chất lượng lượt nhấp</h4>
        <div className="li-quality">
          <div className="li-ring" style={{ background: 'conic-gradient(#C59B58 ' + share(data.validClicks) + '%, #DED5C9 0)' }}>
            <div><strong>{number(total)}</strong>lượt nhấp</div>
          </div>
          <div className="li-legend">
            <div>Hợp lệ<b>{number(data.validClicks)}</b></div>
            <div>Nghi ngờ / Bị chặn<b>{number(data.suspiciousClicks)}</b></div>
          </div>
        </div>
      </section>
      <section><h4>Nguồn truy cập</h4>
        {[
          { label: 'Qua mã QR', Icon: QrCode, count: data.breakdownByVia.qr },
          { label: 'Qua liên kết', Icon: Link2, count: data.breakdownByVia.link },
        ].map(({ label, Icon, count }) => <div className="li-source" key={label}>
          <Icon size={22}/><span>{label}</span>
          <span><b>{number(count)}</b> ({share(count).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%)</span>
          <div><div style={{ width: share(count) + '%' }}/></div>
        </div>)}
      </section>
    </div>
  </>;
}

export function ReferralAnalyticsContent({ link, data, loading, error, channelLabel }: Omit<Props, 'onClose'>) {
  const format = (value: unknown) => value == null ? '—' : Number(value).toLocaleString('vi-VN');
  const metrics = data ? [
    { label: 'Tổng lượt nhấp', value: data.rawClicks ?? link.totalClicks },
    { label: 'Nhấp hợp lệ', value: data.validClicks },
    { label: 'Nhấp duy nhất', value: data.uniqueClicks ?? link.uniqueClicks },
    { label: 'Nghi ngờ / Bị chặn', value: data.suspiciousClicks, warning: true },
    { label: 'Đơn ghi nhận', value: data.conversions ?? link.totalOrders },
    { label: 'Tỷ lệ chuyển đổi', value: data.conversionRate, percent: true },
  ] : [];
  return <>
    <div className="referral-share-product">
      <img src={getSafeProductImageUrl(link.product?.imageUrl)} onError={handleProductImageError} alt={link.product?.title || 'Sản phẩm'} />
      <div><h4>{link.product?.title || 'Sản phẩm tiếp thị'}</h4><p>{link.store?.name}</p><p><span className="referral-analytics-code">{link.shortCode}</span><span>· {channelLabel}</span></p></div>
    </div>
    {loading ? <div className="referral-analytics-loading" role="status"><Loader2 size={24} className="animate-spin" />Đang tải thống kê…</div> : error ? <p role="alert" className="referral-share-error">{error}</p> : data ? <>
      <div className="referral-analytics-metrics">
        {metrics.map(metric => <div key={metric.label} className={metric.percent ? 'is-highlight' : ''}><span>{metric.label}</span><strong className={metric.warning && Number(metric.value) > 0 ? 'is-warning' : ''}>{format(metric.value)}{metric.percent && metric.value != null ? '%' : ''}</strong></div>)}
      </div>
      <div className="referral-analytics-sources"><h4>Nguồn truy cập</h4><div>
        <div><span><Globe size={16} />Qua liên kết</span><strong>{format(data.breakdownByVia?.link)}</strong></div>
        <div><span><QrCode size={16} />Qua mã QR</span><strong>{format(data.breakdownByVia?.qr)}</strong></div>
      </div></div>
      <p className="referral-analytics-note">Lũy kế · Ghi nhận theo lượt nhấp cuối trong 30 ngày.</p>
    </> : null}
  </>;
}
