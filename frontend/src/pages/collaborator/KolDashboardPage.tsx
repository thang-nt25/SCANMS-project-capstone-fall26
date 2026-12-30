import AffiliatePerformanceChart from '../../components/affiliate/AffiliatePerformanceChart';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import {
  MousePointerClick,
  ShoppingBag,
  Target,
  Wallet,
  BarChart3,
  Crown,
  TrendingUp,
  ArrowUpRight,
  Clock,
  RefreshCw,
  PlusCircle,
  type LucideIcon,
} from 'lucide-react';
import { tierService, type TierStatus } from '@/services/tier.service';
import { monthlyRewards, currentRewardMonth } from '@/services/monthly-rewards.service';
import { walletService, type WalletSummary, type LedgerHistory } from '@/services/wallet.service';
import {
  analyticsService,
  type DashboardOverviewResponse,
  type TimeSeriesPoint,
} from '@/services/analytics.service';
import { Select } from '@/components/ui/Select';
import { kolDashboardRange } from '@/utils/kol-dashboard';
import { ledgerAmountPresentation } from '@/utils/ledger-amount';
import { KolRecentReferralOrders } from '../../components/affiliate/KolRecentReferralOrders';
import { KolDiscoverabilityCard } from '../../components/ai/KolDiscoverabilityCard';
import { aiRecommendationService, type KolDiscoverabilityStatus } from '../../services/ai-recommendation.service';

function DashboardMetric({ label, value, note, growth, icon: Icon }: {
  label: string;
  value: ReactNode;
  note: ReactNode;
  growth?: number;
  icon: LucideIcon;
}) {
  return (
    <div className="flex flex-col gap-1.5 min-w-0 p-3 sm:p-4 border-b sm:border-b-0 sm:border-r border-[#EAE4D7] last:border-r-0 last:border-b-0">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <span className="text-[11px] text-[#7D715E] leading-tight">{label}</span>
        {growth !== undefined && (
          <span
            title="So với kỳ trước"
            className={`inline-flex items-center gap-0.5 text-[10px] font-semibold leading-tight whitespace-nowrap ${
              growth > 0 ? 'text-[#059669]' : growth < 0 ? 'text-[#DC2626]' : 'text-[#7D715E]'
            }`}
          >
            {growth !== 0 && <TrendingUp size={11} className={growth < 0 ? 'rotate-180' : ''} aria-hidden="true" />}
            {growth > 0 ? '+' : ''}{growth.toFixed(1)}%
          </span>
        )}
      </div>
      <div className="flex items-center gap-2 mt-1">
        <span className="grid place-items-center shrink-0 w-7 h-7 rounded-lg bg-[#FBF5EB] text-[#B88E4F]">
          <Icon className="w-4 h-4" aria-hidden="true" />
        </span>
        <strong className="text-xl sm:text-2xl font-bold tracking-tight text-[#1A1612] tabular-nums truncate">
          {value}
        </strong>
      </div>
      <span className="text-[10px] text-[#7D715E] mt-auto leading-relaxed">{note}</span>
    </div>
  );
}

export default function KolDashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [period, setPeriod] = useState('7');
  const [metric, setMetric] = useState<'clicks' | 'orders' | 'revenue' | 'commission'>('clicks');
  const [errors, setErrors] = useState<Partial<Record<'wallet' | 'ledger' | 'overview' | 'series', string>>>({});

  // TanStack Query Hooks with 3-minute stale cache and seamless keepPreviousData
  const { data: wallet, isFetching: isFetchingWallet } = useQuery<WalletSummary | null>({
    queryKey: ['kol-wallet'],
    queryFn: () => walletService.getMyWallet().catch(() => null),
    staleTime: 1000 * 60 * 3,
  });

  const { data: ledger } = useQuery<LedgerHistory | null>({
    queryKey: ['kol-ledger'],
    queryFn: () => walletService.getMyLedger(1).catch(() => null),
    staleTime: 1000 * 60 * 3,
  });

  const rewardMonth = currentRewardMonth();
  const { data: monthlyRewardData } = useQuery({
    queryKey: ['kol-monthly-rewards', rewardMonth],
    queryFn: () => monthlyRewards.list(rewardMonth).catch(() => null),
    staleTime: 1000 * 60 * 3,
  });
  const approvedMonthlyPolicies = (monthlyRewardData?.policies ?? []).filter((p) => p.status === 'APPROVED');

  const { data: overview, isFetching: isFetchingOverview } = useQuery<DashboardOverviewResponse | null>({
    queryKey: ['kol-overview', period],
    queryFn: () => {
      const days = Number(period) || 7;
      const query = kolDashboardRange(days);
      return analyticsService.getRealtimeOverview(query).catch(() => {
        setErrors((prev) => ({ ...prev, overview: 'Chưa thể tải tổng quan.' }));
        return null;
      });
    },
    staleTime: 1000 * 60 * 3,
    placeholderData: keepPreviousData,
  });

  const { data: timeSeries = [] } = useQuery<TimeSeriesPoint[]>({
    queryKey: ['kol-timeseries', period],
    queryFn: async () => {
      const days = Number(period) || 7;
      const query = kolDashboardRange(days);
      const res = await analyticsService.getTimeSeries({
        ...query,
        interval: 'daily',
      }).catch(() => {
        setErrors(prev => ({ ...prev, series: 'Chưa thể tải dữ liệu biểu đồ.' }));
        return [];
      });
      if (Array.isArray(res) && res.length > 0) setErrors(prev => {
        const next = { ...prev };
        delete next.series;
        return next;
      });
      return Array.isArray(res) ? res : [];
    },
    staleTime: 1000 * 60 * 3,
    placeholderData: keepPreviousData,
  });

  const { data: tierStatus, isPending: tierLoading, isError: tierError } = useQuery<TierStatus | null>({
    queryKey: ['kol-tier-status'],
    queryFn: () => tierService.getMyTierStatus(),
    staleTime: 1000 * 60 * 5,
  });

  const { data: discoverability } = useQuery<KolDiscoverabilityStatus | null>({
    queryKey: ['kol-discoverability'],
    queryFn: () => aiRecommendationService.getMyDiscoverability().catch(() => null),
    staleTime: 1000 * 60 * 2,
  });

  const loading = isFetchingOverview || isFetchingWallet;
  const nextTier = tierStatus?.nextTier;
  const tierProgress = Math.min(100, Math.max(0, Number(tierStatus?.progressPercentage) || 0));

  const handleRefresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['kol-overview'] }),
      queryClient.invalidateQueries({ queryKey: ['kol-timeseries'] }),
      queryClient.invalidateQueries({ queryKey: ['kol-wallet'] }),
      queryClient.invalidateQueries({ queryKey: ['kol-ledger'] }),
      queryClient.invalidateQueries({ queryKey: ['kol-referral-orders'] }),
      queryClient.invalidateQueries({ queryKey: ['kol-recent-referral-orders'] }),
      queryClient.invalidateQueries({ queryKey: ['kol-top-products'] }),
      queryClient.invalidateQueries({ queryKey: ['kol-live-summary'] }),
      queryClient.invalidateQueries({ queryKey: ['kol-tier-status'] }),
      queryClient.invalidateQueries({ queryKey: ['kol-discoverability'] }),
    ]);
  };

  const metrics = overview?.metrics;
  const availBal = wallet ? Number(wallet.availableBalance) : null;
  const pendingBal = wallet ? Number(wallet.pendingBalance) : null;

  const getMetricValue = (point: TimeSeriesPoint) => {
    const value = Number(point[metric]);
    return Number.isFinite(value) ? Math.max(0, value) : 0;
  };

  const peakValue = Math.max(...timeSeries.map(getMetricValue), 0);
  const chartTotal = timeSeries.reduce((sum, point) => sum + getMetricValue(point), 0);
  const peakPoint = timeSeries.find(point => getMetricValue(point) === peakValue);
  const chartIsMoney = metric === 'revenue' || metric === 'commission';
  const chartValue = (value: number) => `${value.toLocaleString('vi-VN', { maximumFractionDigits: chartIsMoney ? 0 : 1 })}${chartIsMoney ? ' ₫' : ''}`;
  const chartMetricLabel = { clicks: 'lượt nhấp', orders: 'đơn phát sinh', revenue: 'giá trị đơn đã giao', commission: 'hoa hồng đã duyệt' }[metric];


  return (
    <section id="kol-overview" className="flex flex-col gap-3.5 w-full min-w-0 text-[#1A1612] text-left pb-12" aria-label="Tổng quan hiệu quả CTV">
      {Object.keys(errors).length > 0 && <div role="alert" className="rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] p-4 text-sm text-[#7D715E]">
        <p className="m-0">{Object.values(errors).join(' ')} Dấu — nghĩa là chưa có dữ liệu xác nhận, không phải số dư bằng 0.</p>
        <button type="button" disabled={loading} onClick={() => void handleRefresh()} className="mt-2 font-semibold text-[#B88E4F] underline disabled:opacity-50">Thử tải lại</button>
      </div>}
      <section className="flex w-full flex-col gap-3 rounded-xl border border-[#EAE4D7] bg-white p-3 shadow-[0_1px_3px_rgb(35_29_21_/_4%)] sm:flex-row sm:items-center sm:justify-between" aria-label="Bộ lọc và thao tác tổng quan CTV">
            <div className="w-full sm:w-[210px] sm:shrink-0">
              <Select
                className="w-full h-[42px] min-h-[42px] rounded-[10px] text-sm"
                id="kol-dashboard-period"
                value={period}
                onChange={(e) => setPeriod(e.target.value)}
                aria-label="Khoảng thời gian phân tích"
              >
                <option value="7">7 ngày gần nhất</option>
                <option value="30">30 ngày gần nhất</option>
                <option value="90">90 ngày gần nhất</option>
              </Select>
            </div>
          <div className="grid w-full min-w-0 grid-cols-2 items-stretch gap-3 sm:w-[380px] sm:shrink-0">
            <button
              type="button"
              className="inline-flex h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-[10px] border border-[#EAE4D7] bg-white px-4 text-xs font-semibold text-[#1A1612] transition-colors hover:border-[#C59B58] hover:bg-[#FBF5EB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B88E4F] cursor-pointer"
              onClick={() => navigate('/collaborator/wallet')}
            >
              <span className="inline-flex items-center justify-center gap-1.5 leading-4">
                Quản lý ví
                <ArrowUpRight size={14} className="text-[#B88E4F]" aria-hidden="true" />
              </span>
            </button>
            <button
              type="button"
              className="inline-flex h-[42px] items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] border border-[#C59B58] bg-[#C59B58] px-3 text-xs font-semibold text-white! transition-colors hover:border-[#B88E4F] hover:bg-[#B88E4F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B88E4F] cursor-pointer"
              onClick={() => navigate('/collaborator/marketing?tab=links')}
            >
              <PlusCircle size={15} aria-hidden="true" />
              <span>Liên kết tiếp thị</span>
            </button>
          </div>
      </section>
      <div className="min-w-0 rounded-xl border border-[#EAE4D7] bg-white shadow-xs">
        <section className="grid grid-cols-1 md:grid-cols-3 items-stretch gap-2.5 p-3.5" aria-label="Số dư ví CTV" aria-busy={loading}>
          {/* 1. Số dư khả dụng */}
          <div className="flex flex-col justify-between gap-2 p-3 sm:p-4 rounded-xl border border-[#EEDFC6] bg-gradient-to-b from-[#FBF5EB] to-white shadow-xs">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1A1612]">
                <Wallet size={15} className="text-[#B88E4F]" aria-hidden="true" />
                Số dư khả dụng
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#FAF8F5] text-[#059669] border border-[#EAE4D7]">
                Có thể yêu cầu rút
              </span>
            </div>
            <strong className="text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums text-[#1A1612] my-0.5">
              {availBal === null ? '—' : `${availBal.toLocaleString('vi-VN')} ₫`}
            </strong>
          </div>

          {/* 2. Chờ đối soát Escrow */}
          <div className="flex flex-col justify-between gap-2 p-3 sm:p-4 rounded-xl border border-[#EAE4D7] bg-[#FAF8F5]/80 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1A1612]">
                <Clock size={14} className="text-[#B88E4F]" aria-hidden="true" />
                Chờ đối soát
              </span>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white text-[#B88E4F] border border-[#EEDFC6]">
                14 ngày bảo chứng
              </span>
            </div>
            <strong className="text-2xl sm:text-3xl font-bold tracking-tight tabular-nums text-[#1A1612] my-0.5">
              {pendingBal === null ? '—' : `${pendingBal.toLocaleString('vi-VN')} ₫`}
            </strong>
          </div>

          {/* 3. Hoa hồng tạm tính */}
          <div className="flex flex-col justify-between gap-2 p-3 sm:p-4 rounded-xl border border-[#EEDFC6] bg-gradient-to-br from-white via-[#FBF5EB] to-white shadow-xs">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8C6226]">
                <ShoppingBag size={14} className="text-[#B88E4F]" aria-hidden="true" />
                Thù lao tạm tính
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-[#B88E4F] border border-[#EEDFC6]">
                {(metrics?.pendingOrdersCount || 0)} đơn mới
              </span>
            </div>
            <strong className="text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums text-[#B88E4F] my-0.5">
              {metrics?.estimatedCommission !== undefined ? `${metrics.estimatedCommission.toLocaleString('vi-VN')} ₫` : '—'}
            </strong>
          </div>
        </section>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-t border-[#EAE4D7]" role="group" aria-label="Hiệu quả tiếp thị trong khoảng thời gian đã chọn">
          <DashboardMetric
            label="Lượt nhấp tiếp thị"
            icon={MousePointerClick}
            value={metrics ? metrics.totalClicks.toLocaleString('vi-VN') : '—'}
            growth={metrics?.growthClicks}
            note={metrics ? `${metrics.activeReferralLinks} liên kết đang có lượt xem` : 'Chưa tải được số liệu'}
          />
          <DashboardMetric
            label="Đơn hàng thành công"
            icon={ShoppingBag}
            growth={metrics?.growthOrders}
            value={metrics ? <>{metrics.completedOrders}<span className="text-xs font-normal text-[#7D715E]"> / {metrics.totalOrders} đơn</span></> : '—'}
            note={`Chu kỳ ${period} ngày gần nhất`}
          />
          <DashboardMetric
            label="Đơn phát sinh / Lượt nhấp"
            icon={Target}
            value={metrics ? `${metrics.conversionRate.toFixed(2)}%` : '—'}
            note={metrics ? `${metrics.totalOrders} đơn phát sinh / ${metrics.totalClicks} lượt nhấp` : 'Chưa tải được số liệu'}
          />
          <DashboardMetric
            label="Doanh số tiếp thị"
            icon={Wallet}
            growth={metrics?.growthRevenue}
            value={metrics ? `${metrics.grossRevenue.toLocaleString('vi-VN')} ₫` : '—'}
            note={metrics ? <>Hoa hồng: <strong className="text-[#B88E4F]">{metrics.totalCommission.toLocaleString('vi-VN')} ₫</strong></> : 'Chưa tải được số liệu'}
          />
        </div>
      </div>

      {/* Real Chart and Commission Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(300px,0.4fr)] items-stretch gap-3.5">
        {/* Biểu đồ diễn biến */}
        <div className="flex flex-col gap-3.5 min-w-0 p-4 rounded-xl border border-[#EAE4D7] bg-white shadow-xs">
          <div className="flex items-center justify-between flex-wrap gap-2.5 pb-3 border-b border-[#EAE4D7]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="grid place-items-center shrink-0 w-8 h-8 rounded-lg border border-[#EEDFC6] bg-white text-[#B88E4F]">
                <BarChart3 className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-[#1A1612] m-0">Hiệu quả tiếp thị của bạn</h2>
              </div>
            </div>

            <span className="text-[11px] text-[#7D715E]">{period} ngày gần nhất</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="group" aria-label="Chọn chỉ số biểu đồ">
            {([
              { id: 'clicks', label: 'Lượt nhấp', icon: MousePointerClick },
              { id: 'orders', label: 'Đơn phát sinh', icon: ShoppingBag },
              { id: 'revenue', label: 'Đơn đã giao (₫)', icon: BarChart3 },
              { id: 'commission', label: 'Hoa hồng duyệt', icon: Wallet },
            ] as const).map(({ id, label, icon: Icon }) => (
              <button type="button" key={id} onClick={() => setMetric(id)} aria-pressed={metric === id}
                className={`inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-[11px] font-semibold cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[#B88E4F] ${metric === id ? 'border-[#EEDFC6] bg-[#FBF5EB] text-[#8A642C]' : 'border-[#EAE4D7] bg-white text-[#7D715E] hover:bg-[#FAF8F5]'}`}>
                <Icon size={13} aria-hidden="true" />{label}
              </button>
            ))}
          </div>

          {!loading && !errors.series && timeSeries.length > 0 && (
            <div className="grid grid-cols-3 gap-3 border-b border-[#F3EFE6] pb-3 tabular-nums">
              <div className="min-w-0"><span className="block text-[10px] text-[#7D715E]">Tổng {chartMetricLabel}</span><strong className="block mt-1 text-lg font-semibold text-[#1A1612] break-words">{chartValue(chartTotal)}</strong></div>
              <div className="min-w-0"><span className="block text-[10px] text-[#7D715E]">Trung bình / ngày</span><strong className="block mt-1 text-sm font-semibold text-[#1A1612] break-words">{chartValue(chartTotal / timeSeries.length)}</strong></div>
              <div className="min-w-0"><span className="block text-[10px] text-[#7D715E]">Cao nhất{peakValue > 0 && peakPoint ? ` · ${peakPoint.label}` : ''}</span><strong className="block mt-1 text-sm font-semibold text-[#B88E4F] break-words">{chartValue(peakValue)}</strong></div>
            </div>
          )}

          {loading ? (
            <div className="flex flex-col items-center justify-center gap-2 min-h-[220px] p-5 text-xs text-[#7D715E]" role="status">
              <RefreshCw size={20} className="animate-spin text-[#B88E4F]" aria-hidden="true" />
              <span>Đang tải dữ liệu biểu đồ…</span>
            </div>
          ) : errors.series ? (
            <p className="p-5 text-xs text-[#7D715E]">{errors.series} Không thể kết luận chưa phát sinh giao dịch.</p>
          ) : timeSeries.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 min-h-[220px] p-5 text-xs text-[#7D715E]">
              <BarChart3 className="w-8 h-8 text-[#EAE4D7] mb-1" />
              <span>Chưa có dữ liệu giao dịch trong chu kỳ được chọn.</span>
            </div>
          ) : (
            <AffiliatePerformanceChart points={timeSeries} metric={metric} />
          )}
        </div>

        {/* Lịch sử hoa hồng từ Ledger */}
        <div className="flex flex-col gap-3.5 min-w-0 self-start w-full p-4 rounded-xl border border-[#EAE4D7] bg-white shadow-xs">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EAE4D7]">
            <div className="flex items-center gap-2">
              <span className="grid place-items-center w-7 h-7 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] text-[#B88E4F]">
                <Wallet size={15} aria-hidden="true" />
              </span>
              <h2 className="text-sm font-semibold text-[#1A1612] m-0">Giao dịch ví gần đây</h2>
            </div>
            <button
              type="button"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#B88E4F] hover:text-[#1A1612] transition-colors cursor-pointer"
              onClick={() => navigate('/collaborator/wallet')}
            >
              <span>Xem tất cả</span>
              <ArrowUpRight size={13} aria-hidden="true" />
            </button>
          </div>

          <div className="kol-overview-ledger-list grid divide-y divide-[#EAE4D7]">
            {!ledger ? (
              <p className="py-6 text-center text-xs text-[#7D715E]">{loading ? 'Đang tải lịch sử hoa hồng…' : errors.ledger || 'Chưa tải được lịch sử hoa hồng.'}</p>
            ) : ledger.entries.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#7D715E] leading-relaxed">
                Chưa có phát sinh hoa hồng nào. Khi khách mua qua liên kết tiếp thị của bạn, tiền hoa hồng sẽ hiển thị tại đây!
              </div>
            ) : (
              ledger.entries.slice(0, 4).map((entry) => {
                const amount = ledgerAmountPresentation(entry.amount);
                const isPositive = amount.direction === 'credit';
                return (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2.5 py-3 first:pt-0 last:pb-0"
                  >
                    <span className="grid place-items-center w-7 h-7 shrink-0 text-[#B88E4F] bg-[#FAF8F5] rounded-lg" aria-hidden="true">
                      {isPositive ? <PlusCircle size={15} /> : <ArrowUpRight size={15} />}
                    </span>
                    <div className="flex-1 min-w-0">
                      <strong className="text-xs font-semibold text-[#1A1612] block truncate">
                        {entry.transactionType === 'COMMISSION_PENDING'
                          ? (isPositive ? 'Ghi nhận chờ đối soát 14 ngày' : 'Kết chuyển từ chờ đối soát')
                          : entry.transactionType === 'COMMISSION_APPROVED'
                          ? (isPositive ? 'Mở khóa sang ví khả dụng' : 'Khấu trừ / chuyển giỏ')
                          : entry.transactionType === 'PAYOUT_WITHDRAW'
                          ? 'Rút tiền về ngân hàng'
                          : entry.transactionType === 'REVERSAL' ? 'Thu hồi thù lao' : entry.transactionType === 'PAYOUT_REJECT_REFUND' ? 'Hoàn tiền rút bị từ chối' : 'Điều chỉnh ví'}
                      </strong>
                      <span className="text-[10px] text-[#7D715E] leading-tight block">
                        {new Date(entry.createdAt).toLocaleDateString('vi-VN', {
                          timeZone: 'Asia/Ho_Chi_Minh',
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>
                    <strong data-testid="dashboard-ledger-amount" data-direction={amount.direction}
                      className={`text-xs sm:text-sm font-bold tabular-nums shrink-0 ${
                        isPositive ? 'text-[#B88E4F]' : 'text-[#7D715E]'
                      }`}
                    >
                      {amount.text}
                    </strong>
                  </div>
                );
              })
            )}
          </div>

          <section aria-label="Cấp bậc CTV" aria-busy={tierLoading} className="overflow-hidden rounded-xl border border-[#EEDFC6] bg-white">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 bg-[#FBF5EB] px-3 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-[#EEDFC6] bg-white text-[#8A642C]">
                  <Crown size={16} aria-hidden="true" />
                </span>
                <strong className="text-sm font-semibold text-[#1A1612]">
                  {tierStatus?.currentTier
                    ? `${tierStatus.assessmentIncomplete ? 'Hạng đang lưu' : 'Hạng'} ${tierStatus.currentTier.name}`
                    : tierLoading ? 'Đang tải cấp bậc…' : tierError ? 'Chưa tải được cấp bậc' : 'Hạng khởi điểm'}
                </strong>
              </div>
              {tierStatus?.currentTier && (
                <div className="flex items-baseline gap-1.5 text-[11px] text-[#715126]">
                  <span>Mức theo ngành</span>
                  <strong className="text-sm font-semibold tabular-nums">
                    {Number(tierStatus.currentTier.extraBonusPercentage || 0) > 0
                      ? `+${Number(tierStatus.currentTier.extraBonusPercentage).toLocaleString('vi-VN')}% bậc`
                      : 'Cơ bản ngành'}
                  </strong>
                </div>
              )}
            </div>
            {tierStatus?.assessmentIncomplete ? (
              <p className="border-t border-[#EEDFC6] px-3 py-2.5 text-xs leading-relaxed text-[#7D715E]">
                Chờ đối soát {tierStatus.unassignedCompletedOrdersCount} đơn thiếu ngày hoàn tất. Hệ thống giữ hạng hiện tại trong lúc xác minh.
              </p>
            ) : nextTier ? (
              <div className="grid gap-2 border-t border-[#EEDFC6] px-3 py-2.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 text-xs">
                  <span className="font-medium text-[#1A1612]">Mốc hạng {nextTier.name}</span>
                  <span className="text-[#7D715E]">Còn thiếu <strong className="font-semibold text-[#715126] tabular-nums">{Math.round(Number(tierStatus?.revenueNeeded || 0)).toLocaleString('vi-VN')} ₫</strong></span>
                </div>
                <div role="progressbar" aria-label={`Tiến độ lên hạng ${nextTier.name}`} aria-valuenow={tierProgress} className="h-1.5 overflow-hidden rounded-full bg-[#F3EFE6]">
                  <div className="h-full rounded-full bg-[#B88E4F]" style={{ width: `${tierProgress}%` }} />
                </div>
                <p className="text-[11px] text-[#7D715E]">
                  Doanh số sạch {tierStatus?.revenueBasis === 'PREVIOUS_MONTH_VIETNAM' ? 'tháng trước' : 'lũy kế qua các kỳ đã đóng'}
                </p>
              </div>
            ) : tierStatus?.currentTier && (
              <p className="border-t border-[#EEDFC6] px-3 py-2.5 text-xs text-[#7D715E]">Đã đạt hạng cao nhất</p>
            )}
          </section>
        </div>
      </div>

      {/* THƯỞNG MỐC THÁNG (PHỤ TRỢ) */}
      {approvedMonthlyPolicies.length > 0 && (
        <section aria-label="Thưởng mốc doanh số tháng" className="rounded-2xl border border-[#EEDFC6] bg-white p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="m-0 text-sm font-bold text-[#1A1612]">Thưởng mốc tháng ({rewardMonth.split('-').reverse().join('/')})</h2>
              <p className="m-0 mt-0.5 text-[11px] text-[#7D715E]">Tính trên doanh số sạch đã qua 14 ngày không hoàn trả (chính sách phụ trợ).</p>
            </div>
            <span className="rounded-md border border-[#EEDFC6] bg-[#FBF5EB] px-2 py-0.5 text-[11px] font-semibold text-[#8C6226]">
              {approvedMonthlyPolicies.length} chương trình
            </span>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {approvedMonthlyPolicies.map((policy) => {
              const member = policy.members?.[0];
              const revenue = Number(member?.validRevenue || 0);
              const target = Math.max(1, Number(policy.targetRevenue || 1));
              const pct = Math.min(100, Math.round((revenue / target) * 100));
              const rawPct = Math.round((revenue / target) * 100);
              const statusLabel = member?.grant?.status === 'PAID'
                ? 'Đã cộng ví'
                : member?.grant?.status === 'PENDING'
                  ? 'Chờ duyệt thưởng'
                  : member?.eligible
                    ? 'Đủ điều kiện nhận thưởng'
                    : 'Đang tích lũy';
              return (
                <article key={policy.id} className="rounded-xl border border-[#EAE4D7] bg-[#FAF8F5] p-3 space-y-2 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <strong className="block truncate text-[#1A1612]">{policy.storeName}</strong>
                      <span className="text-[11px] text-[#7D715E]">{policy.name}</span>
                    </div>
                    <span className="shrink-0 rounded-full border border-[#EEDFC6] bg-[#FBF5EB] px-2 py-0.5 text-[10px] font-semibold text-[#8C6226]">
                      {statusLabel}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 tabular-nums">
                    <span className="text-[#7D715E]">
                      Đạt <strong className="text-[#1A1612]">{revenue.toLocaleString('vi-VN')} ₫</strong> / {Number(policy.targetRevenue || 0).toLocaleString('vi-VN')} ₫
                    </span>
                    <strong className="text-[#895514]">{rawPct}%</strong>
                  </div>
                  <div role="progressbar" aria-label={`Tiến độ thưởng tháng ${policy.storeName}`} aria-valuenow={pct} className="h-1.5 overflow-hidden rounded-full bg-[#EAE4D7]">
                    <div className="h-full rounded-full bg-[#C59B58]" style={{ width: `${pct}%` }} />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#7D715E] tabular-nums">
                    <span>Mức thưởng khi đạt mốc</span>
                    <strong className="text-[#1A1612]">{Number(policy.rewardAmount || 0).toLocaleString('vi-VN')} ₫</strong>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* HƯỚNG DẪN TỐI ƯU HIỂN THỊ TRÊN BẢNG ĐỀ XUẤT CỬA HÀNG */}
      <KolDiscoverabilityCard
        totalOrders={Math.max(Number(overview?.metrics?.totalOrders ?? 0), Number(tierStatus?.totalOrders ?? 0))}
        conversionRate={Number(overview?.metrics?.conversionRate ?? 0)}
        status={discoverability}
        onNavigate={navigate}
      />

      {/* KHỐI BÁO CÁO CHI TIẾT GỌN GÀNG DẠNG SUB-TABS (TRÁNH KÉO DÀI TRANG) */}
      <KolRecentReferralOrders />
  </section>
  );
}
