import { DashboardMetric } from './DashboardMetric';
import AffiliatePerformanceChart from '../../components/affiliate/AffiliatePerformanceChart';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import {
  MousePointerClick, ShoppingBag, Wallet, Crown, TrendingUp, Link2, Star,
  ArrowUpRight, Clock, ArrowDown, ArrowUp, CalendarDays, ChevronDown,
} from 'lucide-react';
import { tierService, type TierStatus } from '@/services/tier.service';
import { walletService, type WalletSummary, type LedgerHistory } from '@/services/wallet.service';
import {
  analyticsService,
  type DashboardOverviewResponse,
  type TimeSeriesPoint,
} from '@/services/analytics.service';
import { Ranking } from './KolRanking';
import './kol-overview.css';
import { kolDashboardRange } from '@/utils/kol-dashboard';
import { ledgerAmountPresentation } from '@/utils/ledger-amount';
import { KolRecentReferralOrders } from '../../components/affiliate/KolRecentReferralOrders';
import { KolDiscoverabilityCard } from '../../components/ai/KolDiscoverabilityCard';

const tabs = [
  ['overview', 'Tổng quan', TrendingUp],
  ['links', 'Hiệu quả liên kết', Link2],
  ['products', 'Sản phẩm nổi bật', Star],
] as const;
type Tab = typeof tabs[number][0];
const count = (n?: number | null) => n == null ? '—' : n.toLocaleString('vi-VN');
const money = (n?: number | null) => n == null ? '—' : count(Number(n)) + ' ₫';

export default function KolDashboardPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [period, setPeriod] = useState('7');
  const [tab, setTab] = useState<Tab>('overview');
  const [productPeriod, setProductPeriod] = useState('30');
  const activePeriod = tab === 'products' ? productPeriod : period;
  const setActivePeriod = tab === 'products' ? setProductPeriod : setPeriod;
  const [, title, TitleIcon] = tabs.find(([key]) => key === tab) ?? tabs[0];
  const [metric, setMetric] = useState<'clicks' | 'orders' | 'commission'>('clicks');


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

  const { data: overview, isError: overviewError, isFetching: isFetchingOverview } = useQuery<DashboardOverviewResponse | null>({
    queryKey: ['kol-overview', period],
    refetchOnWindowFocus: 'always',
    queryFn: () => {
      const days = Number(period) || 7;
      const query = kolDashboardRange(days);
      return analyticsService.getRealtimeOverview(query);
    },
    retry: 1,
    staleTime: 1000 * 60 * 3,
    placeholderData: keepPreviousData,
  });

  const { data: timeSeries = [], isError: seriesError, isPending: seriesLoading } = useQuery<TimeSeriesPoint[]>({
    queryKey: ['kol-timeseries', period],
    refetchOnWindowFocus: 'always',
    queryFn: async () => {
      const days = Number(period) || 7;
      const query = kolDashboardRange(days);
      const res = await analyticsService.getTimeSeries({
        ...query,
        interval: 'daily',
      });
      return Array.isArray(res) ? res : [];
    },
    retry: 1,
    staleTime: 1000 * 60 * 3,
    placeholderData: keepPreviousData,
  });

  const { data: tierStatus, isPending: tierLoading, isError: tierError } = useQuery<TierStatus | null>({
    queryKey: ['kol-tier-status'],
    queryFn: () => tierService.getMyTierStatus(true),
    staleTime: 60_000,
    refetchInterval: 60_000,
    refetchOnMount: 'always',
    refetchOnWindowFocus: 'always',
    refetchOnReconnect: 'always',
  });

  const loading = isFetchingOverview || isFetchingWallet;
  const nextTier = tierStatus?.nextTier;
  const rate = Number(tierStatus?.commissionPolicy?.baseRate) + Number(tierStatus?.currentTier?.extraBonusPercentage);
  const seriesTotal = timeSeries.length && !seriesError
    ? timeSeries.reduce((sum, point) => sum + Number(point[metric]), 0) : undefined;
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
    ]);
  };

  const metrics = overview?.metrics;
  const availBal = wallet ? Number(wallet.availableBalance) : null;
  const pendingBal = wallet ? Number(wallet.pendingBalance) : null;

  return (
    <section id="kol-overview" className="flex flex-col gap-3.5 w-full min-w-0 text-[#1A1612] text-left pb-12" aria-label="Tổng quan hiệu quả KOL">
      {tab === 'overview' && (overviewError || seriesError || wallet === null || ledger === null) && <div role="alert" className="rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] p-4 text-sm text-[#7D715E]">
        <p className="m-0">{wallet === null && 'Chưa tải được ví. '}{ledger === null && 'Chưa tải được giao dịch. '}{overviewError && 'Chưa tải được tổng quan.'} {seriesError && 'Chưa tải được biểu đồ.'} Dấu — nghĩa là chưa có dữ liệu xác nhận, không phải số dư bằng 0.</p>
        <button type="button" disabled={loading} onClick={() => void handleRefresh()} className="mt-2 font-semibold text-[#B88E4F] underline disabled:opacity-50">Thử tải lại</button>
      </div>}
      <header className="ko-panel">
        <div className="ko-tools">
          <h1 aria-live="polite"><TitleIcon size={21} aria-hidden="true"/>{tab === 'overview' ? 'Tổng quan tiếp thị' : title}</h1>
          <label><CalendarDays size={17}/>
            <select id="kol-dashboard-period" value={activePeriod} onChange={e => setActivePeriod(e.target.value)} aria-label="Khoảng thời gian phân tích">
              {[7,30,90].map(days => <option key={days} value={days}>{days} ngày gần nhất</option>)}
              {tab === 'products' && <option value="all">Tất cả thời gian</option>}
            </select><ChevronDown size={15}/>
          </label>
          <button onClick={() => navigate('/collaborator/marketing?tab=links&openCreate=1')}><Link2 size={18}/>Tạo link tiếp thị</button>
        </div>
        <nav aria-label="Báo cáo tiếp thị">{tabs.map(([key,label,Icon]) =>
          <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)}><Icon size={18}/>{label}</button>)}</nav>
      </header>
      {tab !== 'overview' ? <Ranking key={tab+activePeriod} tab={tab} days={activePeriod === 'all' ? undefined : Number(activePeriod)}/> : <>
      <div className="ko-cards" aria-label="Số dư ví KOL">
        <DashboardMetric label="Số dư khả dụng" value={money(availBal)} icon={Wallet}
          note={<button onClick={() => navigate('/collaborator/wallet')}>Rút tiền <ArrowUpRight size={15}/></button>}/>
        <DashboardMetric label="Chờ đối soát" value={money(pendingBal)} icon={Clock} note="Thời hạn 14 ngày"/>
        <DashboardMetric label="Lượt nhấp" value={count(metrics?.totalClicks)} icon={MousePointerClick} note={count(metrics?.activeReferralLinks) + ' liên kết tiếp thị'}/>
        <DashboardMetric label="Đơn phát sinh" value={count(metrics?.totalOrders)} icon={ShoppingBag} note={'Tỷ lệ chuyển đổi ' + (metrics ? count(metrics.conversionRate) + '%' : '—')}/>
      </div>
      <div className="ko-main">
        <section className="ko-panel ko-chart">
          <div className="ko-row"><h2><TrendingUp size={20}/>Hiệu quả tiếp thị</h2>
            <div className="ko-switch">{([['clicks','Lượt nhấp'],['orders','Đơn hàng'],['commission','Thù lao']] as const).map(([key,label]) =>
              <button key={key} aria-pressed={metric === key} onClick={() => setMetric(key)}>{label}</button>)}</div>
          </div>
          {seriesError || !timeSeries.length ? <p className="m-auto py-16 text-sm">{seriesError ? 'Chưa tải được biểu đồ.' : (seriesLoading ? 'Đang tải…' : 'Chưa có dữ liệu ' + ({clicks:'lượt nhấp', orders:'đơn hàng', commission:'thù lao'}[metric]) + ' trong kỳ này.')}</p> :
            <AffiliatePerformanceChart points={timeSeries} metric={metric} />}
          <div className="ko-summary" aria-live="polite">
            {metric === 'clicks' ? <>
              <span>Tổng lượt nhấp<strong>{count(seriesTotal)}</strong></span>
              <span>Đơn phát sinh<strong>{count(metrics?.totalOrders)}</strong></span>
              <span>Tỷ lệ chuyển đổi<strong>{metrics ? count(metrics.conversionRate) + '%' : '—'}</strong></span>
            </> : metric === 'orders' ? <>
              <span>Đơn phát sinh<strong>{count(seriesTotal)}</strong></span>
              <span>Đơn đã giao<strong>{count(metrics?.completedOrders)}</strong></span>
              <span>Doanh số<strong>{money(metrics?.grossRevenue)}</strong></span>
            </> : <>
              <span>Đã duyệt (gồm đã trả)<strong>{money(seriesTotal)}</strong></span>
              <span>Thù lao tạm tính<strong>{money(metrics?.estimatedCommission)}</strong></span>
              <span>Doanh số<strong>{money(metrics?.grossRevenue)}</strong></span>
            </>}
          </div>
        </section>
        <div className="ko-panel ko-ledger">
          <div className="ko-row"><h2><Wallet size={20}/>Giao dịch gần đây</h2>
            <button onClick={() => navigate('/collaborator/wallet?section=ledger')}>Xem tất cả <ArrowUpRight size={15}/></button>
          </div>
          <div className="kol-overview-ledger-list grid divide-y divide-[#EAE4D7]">
            {!ledger ? (
              <p className="py-6 text-center text-xs text-[#7D715E]">{loading ? 'Đang tải lịch sử hoa hồng…' : 'Chưa tải được lịch sử hoa hồng.'}</p>
            ) : ledger.entries.length === 0 ? (
              <div className="py-6 text-center text-xs text-[#7D715E] leading-relaxed">
                Chưa có phát sinh hoa hồng nào. Khi khách mua qua link tiếp thị của bạn, tiền hoa hồng sẽ hiển thị tại đây!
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
                      {isPositive ? <ArrowUp size={17} /> : <ArrowDown size={17} />}
                    </span>
                    <div className="flex-1 min-w-0">
                      <strong className="text-xs font-semibold text-[#1A1612] block truncate">
                        {entry.transactionType === 'COMMISSION_PENDING'
                          ? 'Hoa hồng chờ duyệt'
                          : entry.transactionType === 'COMMISSION_APPROVED'
                          ? 'Thù lao khả dụng'
                          : entry.transactionType === 'PAYOUT_WITHDRAW'
                          ? 'Rút tiền'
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

          <details aria-label="Cấp bậc KOL" aria-busy={tierLoading} className="overflow-hidden rounded-xl border border-[#EEDFC6] bg-white">
            <summary className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 bg-[#FBF5EB] px-3 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-[#EEDFC6] bg-white text-[#8A642C]">
                  <Crown size={16} aria-hidden="true" />
                </span>
                <strong className="text-sm font-semibold text-[#1A1612]">
                  {tierStatus?.currentTier
                    ? `${tierStatus.assessmentIncomplete ? 'Hạng đang lưu' : 'Hạng'} ${tierStatus.currentTier.name}`
                    : tierLoading ? 'Đang tải cấp bậc…' : 'Chưa tải được cấp bậc'}
                </strong>
              </div>
              {tierStatus?.currentTier && (
                <div className="flex items-baseline gap-1.5 text-[11px] text-[#715126]">
                  <span>Thù lao tiêu chuẩn</span>
                  <strong className="text-sm font-semibold tabular-nums">{Number.isFinite(rate) ? count(+rate.toFixed(2)) + '%' : '—'}</strong>
                </div>
              )}
            </summary>
            {tierError && <p role="status" className="px-3 py-2 text-xs">Chưa thể cập nhật hạng mới nhất.</p>}
            {tierStatus?.assessmentIncomplete ? (
              <p className="border-t border-[#EEDFC6] px-3 py-2.5 text-xs leading-relaxed text-[#7D715E]">
                Chờ đối soát {tierStatus.unassignedCompletedOrdersCount} đơn thiếu ngày hoàn tất. Hệ thống giữ hạng hiện tại trong lúc xác minh.
              </p>
            ) : nextTier ? (
              <div className="grid gap-2 border-t border-[#EEDFC6] px-3 py-2.5">
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 text-xs">
                  <span className="font-medium text-[#1A1612]">Mốc hạng {nextTier.name}</span>
                  <span className="text-[#7D715E]">Còn thiếu <strong className="font-semibold text-[#715126] tabular-nums">{Number(tierStatus?.revenueNeeded || 0).toLocaleString('vi-VN')} ₫</strong></span>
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
          </details>
        </div>
      </div>

      <div className="ko-main ko-bottom">
        <KolRecentReferralOrders />
        <KolDiscoverabilityCard />
      </div>
      </>}
  </section>
  );
}
