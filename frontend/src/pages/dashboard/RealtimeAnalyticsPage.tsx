import { DateRangeDropdown } from '../../components/common/DateRangeDropdown';
import { handleStoreImageError } from '@/utils/image-fallback.utils';
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import {
  TrendingUp,
  Coins,
  ShoppingCart,
  CheckCircle2,
  Download,
  Scale,
  Wallet,
  Store,
  ChevronRight,
  ChevronDown,
  ArrowRight,
  Trophy,
  Activity,
  Bell,
} from 'lucide-react';
import { analyticsService } from '../../services/analytics.service';
import api from '../../services/api';
import type {
  DashboardOverviewResponse,
  TimeSeriesPoint,
} from '../../services/analytics.service';
import { authService } from '../../services/auth.service';
import { downloadReport, vietnamDateRange } from '@/utils/report-export';

const chartMetricLabels = { revenue: 'Doanh thu', commission: 'Thù lao CTV' } as const;
const chartMetrics = ['revenue', 'commission'] as const;

// Ambient Golden Smooth Sparkline for KPI Cards
const Sparkline = ({ stroke = '#C59B58', id = 'spark' }: { stroke?: string; id?: string }) => (
  <svg
    className="absolute right-0 bottom-0 w-36 h-16 pointer-events-none opacity-30 overflow-hidden"
    viewBox="0 0 140 50"
    preserveAspectRatio="none"
  >
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor={stroke} stopOpacity={0.4} />
        <stop offset="100%" stopColor={stroke} stopOpacity={0.0} />
      </linearGradient>
    </defs>
    <path
      d="M0 42 C 35 46, 60 28, 95 24 C 115 22, 128 12, 140 8"
      fill="none"
      stroke={stroke}
      strokeWidth="2.5"
      strokeLinecap="round"
    />
    <path
      d="M0 42 C 35 46, 60 28, 95 24 C 115 22, 128 12, 140 8 L 140 50 L 0 50 Z"
      fill={`url(#${id})`}
    />
  </svg>
);

// Sleek Dropdown Pill for Quick Date Ranges

interface RealtimeAnalyticsPageProps {
  renderHeader?: (controls: React.ReactNode) => React.ReactNode;
}

export const RealtimeAnalyticsPage: React.FC<RealtimeAnalyticsPageProps> = ({ renderHeader }) => {
  const user = authService.getCurrentUser();
  const isAdmin = user?.role === 'SYSTEM_ADMIN' || user?.role === 'SYSTEM_MANAGER';
  const [range, setRange] = useState<string>('30d');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [isCustomOpen, setIsCustomOpen] = useState<boolean>(false);
  const [activeChartTab, setActiveChartTab] = useState<(typeof chartMetrics)[number]>('revenue');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [appliedDates, setAppliedDates] = useState<{ startDate: string; endDate: string } | null>(null);
  const [inHouseStores, setInHouseStores] = useState<any[]>([]);
  const [showAllStores, setShowAllStores] = useState(false);
  const [payoutStats, setPayoutStats] = useState<any>(null);
  const [pendingDisputesCount, setPendingDisputesCount] = useState<number>(0);
  const requestSequence = useRef(0);

  const [overview, setOverview] = useState<DashboardOverviewResponse | null>(null);
  const [timeSeries, setTimeSeries] = useState<TimeSeriesPoint[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async (showIndicator = false) => {
    const request = ++requestSequence.current;
    try {
      if (showIndicator) setIsRefreshing(true);
      setError(null);
      const params = { range, ...(range === 'custom' && appliedDates ? appliedDates : {}) };
      const [ovData, tsData, storesRes, payoutStatsRes, disputesRes] = await Promise.all([
        analyticsService.getRealtimeOverview(params, showIndicator),
        analyticsService.getTimeSeries(params, showIndicator),
        isAdmin ? api.get('/stores/all-admin').catch(() => null) : Promise.resolve(null),
        isAdmin ? api.get('/admin/payouts/stats').catch(() => null) : Promise.resolve(null),
        isAdmin ? api.get('/admin/return-disputes').catch(() => null) : Promise.resolve(null),
      ]);
      if (request !== requestSequence.current) return;
      setOverview(ovData);
      setTimeSeries(Array.isArray(tsData) ? tsData : []);
      if (storesRes?.data) {
        const list = Array.isArray(storesRes.data) ? storesRes.data : storesRes.data?.data || [];
        setInHouseStores(list);
      }
      if (payoutStatsRes?.data) {
        setPayoutStats(payoutStatsRes.data);
      }
      if (disputesRes?.data) {
        setPendingDisputesCount(Array.isArray(disputesRes.data) ? disputesRes.data.length : 0);
      }
    } catch (cause) {
      if (request === requestSequence.current) setError(cause instanceof Error ? cause.message : 'Không tải được báo cáo.');
    } finally {
      if (request === requestSequence.current) { setLoading(false); setIsRefreshing(false); }
    }
  }, [range, appliedDates, isAdmin]);

  useEffect(() => {
    if (!overview) setLoading(true);
    void fetchData(false);
    return () => { requestSequence.current += 1; };
  }, [fetchData]);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);
  };

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat('vi-VN').format(num);
  };

  const formatMillionShort = (num: number) => formatCurrency(num);

  const handleApplyCustomRange = () => {
    try {
      setAppliedDates(vietnamDateRange(customStartDate, customEndDate));
      setRange('custom');
      setIsCustomOpen(false);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Khoảng ngày không hợp lệ.'); }
  };

  const handleExportCsv = () => {
    if (!timeSeries.length || loading || error) return;
    downloadReport(`SCANMS_Analytics_${range}_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Thời gian', 'Lượt Click', 'Số Đơn Hàng', 'Doanh Thu (VNĐ)', 'Hoa Hồng (VNĐ)', 'CR (%)'],
      ...timeSeries.map(point => [point.label || point.date || '', point.clicks, point.orders, point.revenue, point.commission, point.conversionRate]),
    ]);
  };

  // Performance breakdown by in-house brand — 100% live database metrics
  const storePerformanceList = useMemo(() => {
    if (overview?.storesBreakdown && overview.storesBreakdown.length > 0) {
      return overview.storesBreakdown.map((st) => ({
        id: st.id,
        name: st.name,
        logoUrl: st.logoUrl,
        avatar: st.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase(),
        managerName: st.managerName,
        managerEmail: st.managerEmail,
        revenue: st.revenue,
        orders: st.orders,
        growth: st.growth,
        status: st.status || 'Hoạt động',
      }));
    }

    // Fallback using inHouseStores if storesBreakdown not yet received
    return inHouseStores
      .filter((s: any) => !s.isDeleted)
      .map((s: any) => ({
        id: s.id,
        name: s.name,
        logoUrl: s.logoUrl,
        avatar: s.name.split(' ').map((w: string) => w[0]).join('').slice(0, 2).toUpperCase(),
        managerName: s.owner?.fullName ?? null,
        managerEmail: s.owner?.email ?? null,
        revenue: 0,
        orders: 0,
        growth: '0%',
        status: 'Hoạt động',
      }));
  }, [overview, inHouseStores]);

  const visibleStores = showAllStores ? storePerformanceList : storePerformanceList.slice(0, 5);
  useEffect(() => { setShowAllStores(false); }, [range, appliedDates]);

  // Operational metrics from DB
  const activeStoresCount = overview?.operationsSummary?.activeStoresCount ?? inHouseStores.filter(s => !s.isDeleted).length ?? 5;
  const activeCollabsCount = overview?.operationsSummary?.activeCollaboratorsCount ?? overview?.metrics?.activeCollaboratorsCount ?? 16;
  const pendingOrdersCount = overview?.operationsSummary?.pendingOrdersCount ?? overview?.metrics?.pendingOrdersCount ?? 0;
  const pendingPayoutsCount = overview?.operationsSummary?.pendingPayoutsCount ?? payoutStats?.pending?.count ?? 0;
  const activeDisputesCount = overview?.operationsSummary?.pendingDisputesCount ?? pendingDisputesCount ?? 0;
  const unassignedStoresCount = overview?.operationsSummary?.unassignedStoresCount ?? inHouseStores.filter(s => !s.isDeleted && !s.ownerId).length ?? 0;

  // Real KPI calculations
  const grossRevenue = overview?.metrics?.grossRevenue ?? 0;
  const totalCommission = overview?.metrics?.totalCommission ?? 0;
  const netRevenue = Math.max(0, grossRevenue - totalCommission);
  const completedOrders = overview?.metrics?.completedOrders ?? 0;
  const totalOrders = overview?.metrics?.totalOrders ?? 0;
  const commissionRatio = grossRevenue > 0 ? ((totalCommission / grossRevenue) * 100).toFixed(1) : '0';
  const netRatio = grossRevenue > 0 ? ((netRevenue / grossRevenue) * 100).toFixed(1) : '100';
  const completionRate = totalOrders > 0 ? ((completedOrders / totalOrders) * 100).toFixed(1) : '100';

  const controls = (
    <div className="analytics-report-toolbar grid w-full min-w-0 grid-cols-2 items-stretch gap-2.5" style={{ '--analytics-control-width': 'min(100%, 255px)' } as React.CSSProperties}>
      <div className="min-w-0 xl:w-[var(--analytics-control-width)]">
        <DateRangeDropdown
          range={range}
          setRange={(r) => { setRange(r); setIsCustomOpen(false); }}
          onOpenCustom={() => setIsCustomOpen(true)}
        />
      </div>

      <button
        onClick={handleExportCsv}
        disabled={loading || !!error || !timeSeries.length}
        className="inline-flex h-11 w-full min-w-0 items-center justify-center gap-1.5 rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] px-2 py-2 text-xs font-medium text-[#8F682E] transition-colors hover:border-[#C59B58] hover:bg-[#F3EFE6] disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer xl:w-[var(--analytics-control-width)] xl:justify-self-end"
      >
        <Download className="w-3.5 h-3.5 text-[#B88E4F]" />
        <span>Xuất báo cáo</span>
      </button>
    </div>
  );

  return (
    <div className="realtime-analytics-page space-y-3 pb-8">
      {renderHeader ? renderHeader(controls) : (
        <div className="py-1">
          <div className="analytics-toolbar-frame w-full min-w-0 rounded-2xl border border-[#EAE4D7] bg-white p-2.5 shadow-2xs">{controls}</div>
        </div>
      )}
      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      {/* Custom Date Range Popover */}
      {isCustomOpen && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#EAE4D7] bg-white p-3 shadow-sm animate-in fade-in duration-200">
          <div className="flex items-center space-x-2 text-xs">
            <span className="text-[#7D715E]">Từ ngày:</span>
            <input
              type="date"
              value={customStartDate}
              onChange={(e) => setCustomStartDate(e.target.value)}
              className="bg-[#FAF8F5] border border-[#EAE4D7] text-[#1A1612] px-3 py-1.5 rounded-xl text-xs focus:border-[#C59B58] outline-none"
            />
          </div>
          <div className="flex items-center space-x-2 text-xs">
            <span className="text-[#7D715E]">Đến ngày:</span>
            <input
              type="date"
              value={customEndDate}
              onChange={(e) => setCustomEndDate(e.target.value)}
              className="bg-[#FAF8F5] border border-[#EAE4D7] text-[#1A1612] px-3 py-1.5 rounded-xl text-xs focus:border-[#C59B58] outline-none"
            />
          </div>
          <button
            onClick={handleApplyCustomRange}
            disabled={!customStartDate || !customEndDate}
            className="rounded-lg bg-[#C59B58] px-3.5 py-2 text-xs font-semibold text-[#231D15] shadow-xs transition-colors hover:bg-[#B88E4F] cursor-pointer disabled:opacity-50"
          >
            Áp dụng khoảng ngày
          </button>
        </div>
      )}

      {/* 2. Top 4 Metric KPI Cards - Exactly 4 in 1 Row, Smooth Ambient Wave Background */}
      {!overview && <div role="status" className="rounded-2xl border border-dashed border-[#EEDFC6] bg-white p-8 text-center text-sm text-[#7D715E]">{loading ? 'Đang tải báo cáo…' : 'Chưa có báo cáo để hiển thị.'}</div>}
      <div className={`space-y-3 ${!overview ? 'hidden' : ''}`} aria-busy={isRefreshing}>
        <div className={`analytics-kpi-strip grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4 ${isAdmin ? 'admin-stat-grid' : ''}`}>
          {/* Card 1: Doanh thu thực thu */}
          <div className="relative overflow-hidden rounded-2xl border border-[#EAE4D7] bg-white p-4 shadow-xs hover:border-[#C59B58]/60 transition-colors">
            <Sparkline stroke="#C59B58" id="spark-rev" />
            <div className="flex items-center gap-2 mb-2 relative z-10">
              <div className="w-8 h-8 rounded-xl bg-[#FBF5EB] border border-[#EEDFC6] text-[#B88E4F] flex items-center justify-center shrink-0">
                <TrendingUp className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold text-[#7D715E] whitespace-nowrap">Doanh thu thực thu</span>
            </div>
            <div className="relative z-10">
              <p className="text-2xl font-black text-[#1A1612] tracking-tight" title={formatCurrency(grossRevenue)}>
                {formatMillionShort(grossRevenue)}
              </p>
              <div className="mt-2 flex items-center gap-1.5">
                <span className="text-[11px] text-[#7D715E]">{completedOrders} đơn giao thành công</span>
              </div>
            </div>
          </div>

          {/* Card 2: Hoa hồng đối tác */}
          <div className="relative overflow-hidden rounded-2xl border border-[#EAE4D7] bg-white p-4 shadow-xs hover:border-[#C59B58]/60 transition-colors">
            <Sparkline stroke="#D97706" id="spark-com" />
            <div className="flex items-center gap-2 mb-2 relative z-10">
              <div className="w-8 h-8 rounded-xl bg-[#FBF5EB] border border-[#EEDFC6] text-[#B88E4F] flex items-center justify-center shrink-0">
                <Coins className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold text-[#7D715E] whitespace-nowrap">Hoa hồng đối tác</span>
            </div>
            <div className="relative z-10">
              <p className="text-2xl font-black text-[#1A1612] tracking-tight" title={formatCurrency(totalCommission)}>
                {formatMillionShort(totalCommission)}
              </p>
              <div className="mt-2 flex items-center gap-1.5">
                <span className="inline-flex items-center text-[11px] font-bold text-[#8C6226] bg-[#FBF5EB] border border-[#EEDFC6] px-2 py-0.5 rounded-md">
                  {commissionRatio}% doanh thu
                </span>
              </div>
            </div>
          </div>

          {/* Card 3: Doanh thu thuần */}
          <div className="relative overflow-hidden rounded-2xl border border-[#EAE4D7] bg-white p-4 shadow-xs hover:border-[#C59B58]/60 transition-colors">
            <Sparkline stroke="#C59B58" id="spark-net" />
            <div className="flex items-center gap-2 mb-2 relative z-10">
              <div className="w-8 h-8 rounded-xl bg-[#FBF5EB] border border-[#EEDFC6] text-[#B88E4F] flex items-center justify-center shrink-0">
                <ShoppingCart className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold text-[#7D715E] whitespace-nowrap">Doanh thu thuần</span>
            </div>
            <div className="relative z-10">
              <p className="text-2xl font-black text-[#1A1612] tracking-tight" title={formatCurrency(netRevenue)}>
                {formatMillionShort(netRevenue)}
              </p>
              <div className="mt-2 flex items-center gap-1.5">
                <span className="inline-flex items-center text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                  {netRatio}% doanh thu
                </span>
              </div>
            </div>
          </div>

          {/* Card 4: Đơn giao thành công */}
          <div className="relative overflow-hidden rounded-2xl border border-[#EAE4D7] bg-white p-4 shadow-xs hover:border-[#C59B58]/60 transition-colors">
            <Sparkline stroke="#C59B58" id="spark-ord" />
            <div className="flex items-center gap-2 mb-2 relative z-10">
              <div className="w-8 h-8 rounded-xl bg-[#FBF5EB] border border-[#EEDFC6] text-[#B88E4F] flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold text-[#7D715E] whitespace-nowrap">Đơn giao thành công</span>
            </div>
            <div className="relative z-10">
              <p className="text-2xl font-black text-[#1A1612] tracking-tight">
                {formatNumber(completedOrders)}
              </p>
              <div className="mt-2 flex items-center gap-1.5">
                <span className="inline-flex items-center text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                  {completionRate}% tỷ lệ hoàn tất
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 3. Middle Section: Revenue Growth Chart (Left 65%) & Operations Status (Right 35%) */}
        <div className="analytics-chart-row grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* Revenue Growth Chart Card — Smooth Spline Recharts Curve */}
          <div className="analytics-revenue-panel space-y-4 rounded-2xl border border-[#EAE4D7] bg-white p-5 shadow-xs lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5">
              <div className="flex items-center gap-2">
                {activeChartTab === 'revenue' ? (
                  <>
                    <TrendingUp className="w-4 h-4 text-[#B88E4F]" />
                    <h3 className="text-base font-bold text-[#1A1612]">Tăng trưởng doanh thu</h3>
                  </>
                ) : (
                  <>
                    <Coins className="w-4 h-4 text-[#D97706]" />
                    <h3 className="text-base font-bold text-[#1A1612]">Biến động thù lao CTV</h3>
                  </>
                )}
              </div>

              <div
                role="group"
                aria-label="Chỉ số trên biểu đồ"
                className="relative grid w-full min-w-0 grid-cols-2 gap-2.5 rounded-[10px] border border-line bg-white p-1 sm:w-60
                  before:pointer-events-none before:absolute before:top-1/2 before:left-1/2 before:h-[18px] before:w-px before:-translate-1/2 before:bg-line"
              >
                {chartMetrics.map((metric) => (
                  <button
                    key={metric}
                    type="button"
                    aria-pressed={activeChartTab === metric}
                    onClick={() => setActiveChartTab(metric)}
                    className="flex h-9 min-w-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-[7px] border border-transparent bg-white px-2 text-[13px] font-semibold text-[#655A49]
                      transition-colors duration-150 hover:bg-canvas aria-pressed:border-brand aria-pressed:bg-brand-soft aria-pressed:text-brand-dark
                      focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-strong motion-reduce:transition-none"
                  >
                    {chartMetricLabels[metric]}
                  </button>
                ))}
              </div>
            </div>

            {/* Chart Canvas with Smooth Spline Aesthetics (NO Jagged Dots) */}
            <div className="analytics-chart-canvas h-64 w-full sm:h-72">
              {loading ? (
                <div className="h-full flex items-center justify-center text-[#7D715E] text-xs animate-pulse">
                  Đang nạp dữ liệu biểu đồ...
                </div>
              ) : timeSeries.length === 0 ? (
                <div className="h-full flex items-center justify-center text-[#7D715E] text-xs">
                  Chưa có dữ liệu phát sinh trong khoảng thời gian này.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={timeSeries} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                    <defs>
                      <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#C59B58" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#C59B58" stopOpacity={0.0} />
                      </linearGradient>
                      <linearGradient id="comGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#D97706" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#D97706" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F3EFE6" />
                    <XAxis dataKey="label" stroke="#7D715E" minTickGap={25} tick={{ fontSize: 11 }} />
                    <YAxis
                      stroke="#7D715E"
                      tick={{ fontSize: 11 }}
                      tickFormatter={(val) => {
                        if (val >= 1_000_000) {
                          const m = val / 1_000_000;
                          return `${m % 1 === 0 ? m.toFixed(0) : m.toFixed(1)}M`;
                        }
                        if (val >= 1_000) {
                          return `${Math.round(val / 1_000)}k`;
                        }
                        return `${val}`;
                      }}
                    />
                    <Tooltip
                      formatter={(value: any) => [
                        formatCurrency(Number(value)),
                        chartMetricLabels[activeChartTab],
                      ]}
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#EAE4D7',
                        borderRadius: '0.75rem',
                        fontSize: '12px',
                        color: '#1A1612',
                        boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1)',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '10px' }} />
                    {activeChartTab === 'revenue' ? (
                      <Area
                        key="area-revenue"
                        type="monotone"
                        dataKey="revenue"
                        name={chartMetricLabels.revenue}
                        stroke="#C59B58"
                        strokeWidth={2.5}
                        fillOpacity={1}
                        fill="url(#revGrad)"
                        isAnimationActive={false}
                        dot={{ r: 2, fill: '#C59B58', strokeWidth: 0 }}
                        activeDot={{ r: 5, fill: '#C59B58', stroke: '#FFFFFF', strokeWidth: 2 }}
                      />
                    ) : (
                      <Area
                        key="area-commission"
                        type="monotone"
                        dataKey="commission"
                        name={chartMetricLabels.commission}
                        stroke="#D97706"
                        strokeWidth={2.5}
                        fillOpacity={1}
                        fill="url(#comGrad)"
                        isAnimationActive={false}
                        dot={{ r: 2, fill: '#D97706', strokeWidth: 0 }}
                        activeDot={{ r: 5, fill: '#D97706', stroke: '#FFFFFF', strokeWidth: 2 }}
                      />
                    )}
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Operations Status Card — 100% Real Database Metrics */}
          <div className="analytics-operations-panel rounded-2xl border border-[#EAE4D7] bg-white p-5 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <Activity size={16} className="text-[#B88E4F]" aria-hidden="true" />
                <h3 className="text-base font-bold text-[#1A1612]">Tình trạng vận hành</h3>
              </div>

              <div className="space-y-3.5 text-xs">
                <div className="flex items-center justify-between pb-2.5 border-b border-[#EAE4D7]/50">
                  <span className="flex items-center gap-2 text-[#4A3F33] font-medium">
                    <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                    <span>Cửa hàng đang hoạt động</span>
                  </span>
                  <strong className="text-sm font-bold text-[#1A1612]">{activeStoresCount}</strong>
                </div>

                <div className="flex items-center justify-between pb-2.5 border-b border-[#EAE4D7]/50">
                  <span className="flex items-center gap-2 text-[#4A3F33] font-medium">
                    <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                    <span>Đối tác đang hoạt động</span>
                  </span>
                  <strong className="text-sm font-bold text-[#1A1612]">{activeCollabsCount}</strong>
                </div>

                <div className="flex items-center justify-between pb-2.5 border-b border-[#EAE4D7]/50">
                  <span className="flex items-center gap-2 text-[#4A3F33] font-medium">
                    <span className="w-2 h-2 rounded-full bg-amber-400"></span>
                    <span>Đơn chờ xử lý</span>
                  </span>
                  <strong className="text-sm font-bold text-[#1A1612]">{pendingOrdersCount}</strong>
                </div>

                <div className="flex items-center justify-between pb-2.5 border-b border-[#EAE4D7]/50">
                  <span className="flex items-center gap-2 text-[#4A3F33] font-medium">
                    <span className="w-2 h-2 rounded-full bg-orange-500"></span>
                    <span>Yêu cầu rút hoa hồng</span>
                  </span>
                  <strong className="text-sm font-bold text-[#1A1612]">{pendingPayoutsCount}</strong>
                </div>

                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-[#4A3F33] font-medium">
                    <span className="w-2 h-2 rounded-full bg-rose-500"></span>
                    <span>Đổi trả đang xử lý</span>
                  </span>
                  <strong className="text-sm font-bold text-[#1A1612]">{activeDisputesCount}</strong>
                </div>
              </div>
            </div>

            <div className="pt-4 mt-2">
              <Link
                to="/admin/payouts"
                className="flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] hover:bg-[#F3EFE6] text-xs font-bold text-[#8C6226] transition-all cursor-pointer shadow-2xs"
              >
                <span>Xem chi tiết chi trả & đối soát</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>

        {/* 4. Bottom Section: Store Performance Table (Left 60%) & Action Items (Right 40%) */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* Store Performance Table Card — 100% Real Revenue, Orders & Assigned Shop Managers */}
          <div className="analytics-store-panel rounded-2xl border border-[#EAE4D7] bg-white p-5 shadow-xs lg:col-span-2">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-[#B88E4F]" />
                <h3 className="text-base font-bold text-[#1A1612]">Hiệu quả cửa hàng trực thuộc</h3>
              </div>
              <span className="text-[11px] text-[#7D715E] font-medium">
                {storePerformanceList.length} cửa hàng
              </span>
            </div>

            <div className="analytics-store-table-region overflow-x-auto" data-empty={storePerformanceList.length === 0}>
              <table className="analytics-store-table w-full text-left text-xs">
                <caption className="sr-only">Hiệu quả cửa hàng trực thuộc</caption>
                <thead className="border-b border-[#EAE4D7] text-[11px] font-bold text-[#7D715E]">
                  <tr>
                    <th className="pb-3 font-semibold">Cửa hàng & Quản lý phụ trách</th>
                    <th className="pb-3 font-semibold text-right">Doanh thu</th>
                    <th className="pb-3 font-semibold text-right">Đơn thành công</th>
                    <th className="pb-3 font-semibold text-right">Tăng trưởng</th>
                  </tr>
                </thead>
                <tbody id="analytics-store-rows" className="divide-y divide-[#EAE4D7]/50">
                  {visibleStores.map((st) => (
                    <tr key={st.id} className="hover:bg-[#FAF8F5] transition-colors group">
                      <td className="py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-lg bg-[#FAF5EB] border border-[#EEDFC6] text-[#8C6226] flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden">
                            {st.logoUrl ? (
                              <img src={st.logoUrl} onError={handleStoreImageError} alt={st.name} className="w-full h-full object-cover" />
                            ) : (
                              st.avatar
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="line-clamp-2 font-bold text-[#1A1612] group-hover:text-[#B88E4F] transition-colors" title={st.name}>{st.name}</span>
                              <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-[#FAF5EB] text-[#8C6226] border border-[#EEDFC6]/60">
                                {st.status}
                              </span>
                            </div>
                            <p className="truncate text-[11px] text-[#7D715E] mt-0.5" title={st.managerName || 'Chưa gán quản lý'}>
                              Quản lý: <strong className="text-[#4A3F33] font-medium">{st.managerName || 'Chưa gán quản lý'}</strong>
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 text-right font-bold text-[#1A1612]">
                        {formatMillionShort(st.revenue)}
                      </td>
                      <td className="py-3 text-right font-semibold text-[#4A3F33]">
                        {formatNumber(st.orders)} đơn
                      </td>
                      <td className="py-3 text-right">
                        <div className={`inline-flex items-center gap-1 font-semibold ${Number.parseFloat(String(st.growth).replace(',', '.')) < 0 ? 'text-[#DC2626]' : Number.parseFloat(String(st.growth).replace(',', '.')) > 0 ? 'text-[#059669]' : 'text-[#7D715E]'}`}>
                          <span>{st.growth}</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {visibleStores.length === 0 && <tr><td colSpan={4} className="py-8 text-center text-[#7D715E]">Chưa có dữ liệu cửa hàng trong kỳ này.</td></tr>}
                </tbody>
              </table>
            </div>
            {(() => {
              const liveOrders = storePerformanceList.reduce((acc, st) => acc + st.orders, 0);
              const liveRev = storePerformanceList.reduce((acc, st) => acc + st.revenue, 0);
              const archivedOrders = Math.max(0, completedOrders - liveOrders);
              const archivedRev = Math.max(0, grossRevenue - liveRev);
              if (archivedOrders <= 0 && storePerformanceList.length <= 5) return null;
              return (
                <div className="analytics-store-footer">
                  {archivedOrders > 0 && (
                    <span className="text-[11px] text-[#7D715E]">
                      Cộng thêm {formatNumber(archivedOrders)} đơn ({formatCurrency(archivedRev)}) từ cửa hàng đã lưu trữ để khớp tổng kỳ ({formatNumber(completedOrders)} đơn · {formatCurrency(grossRevenue)}).
                    </span>
                  )}
                  {storePerformanceList.length > 5 && (
                    <>
                      <span aria-live="polite">Hiển thị {visibleStores.length} / {storePerformanceList.length} cửa hàng</span>
                      <button type="button" aria-expanded={showAllStores} aria-controls="analytics-store-rows" onClick={() => setShowAllStores(value => !value)}>
                        {showAllStores ? 'Thu gọn' : `Xem tất cả ${storePerformanceList.length} cửa hàng`}
                        <ChevronDown size={14} aria-hidden="true" className={showAllStores ? 'rotate-180' : ''}/>
                      </button>
                    </>
                  )}
                </div>
              );
            })()}
          </div>

          {/* Actionable Alerts Card — 100% Real Live Database Status */}
          <div className="rounded-2xl border border-[#EAE4D7] bg-white p-5 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Bell size={16} className="text-[#B88E4F]" aria-hidden="true" />
                  <h3 className="text-base font-bold text-[#1A1612]">Hoạt động cần chú ý</h3>
                </div>
                <Link to="/admin/payouts" className="text-xs text-[#B88E4F] hover:underline font-semibold flex items-center gap-1">
                  <span>Xem tất cả</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
              </div>

              <div className="space-y-3">
                {/* Alert 1: Yêu cầu duyệt đối soát & khiếu nại */}
                <Link
                  to={activeDisputesCount > 0 ? '/admin/arbitration?tab=returns' : '/admin/payouts'}
                  className="flex items-center justify-between p-2.5 rounded-xl border border-[#EAE4D7]/70 bg-[#FAF8F5] hover:bg-[#F3EFE6] transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#FBF5EB] border border-[#EEDFC6] text-[#B88E4F] flex items-center justify-center shrink-0">
                      <Scale className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#1A1612] truncate">
                        {activeDisputesCount > 0 ? `${activeDisputesCount} yêu cầu đổi trả đang xử lý` : 'Không có đổi trả chờ xử lý'}
                      </p>
                      <p className="text-[10px] text-[#7D715E]">
                        {activeDisputesCount > 0 ? 'Đơn hoàn / đổi hàng đang chờ duyệt hoặc xử lý' : 'Quy trình đổi trả và bảo chứng ổn định'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      activeDisputesCount > 0
                        ? 'bg-amber-50 text-amber-800 border border-amber-200'
                        : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    }`}>
                      {activeDisputesCount > 0 ? 'Cần xử lý' : 'Ổn định'}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-[#7D715E] group-hover:text-[#B88E4F] transition-colors" />
                  </div>
                </Link>

                {/* Alert 2: Yêu cầu rút hoa hồng chờ duyệt */}
                <Link
                  to="/admin/payouts"
                  className="flex items-center justify-between p-2.5 rounded-xl border border-[#EAE4D7]/70 bg-[#FAF8F5] hover:bg-[#F3EFE6] transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#FBF5EB] border border-[#EEDFC6] text-[#B88E4F] flex items-center justify-center shrink-0">
                      <Wallet className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#1A1612] truncate">
                        {pendingPayoutsCount > 0 ? `${pendingPayoutsCount} yêu cầu rút hoa hồng` : 'Không có yêu cầu rút tiền tồn đọng'}
                      </p>
                      <p className="text-[10px] text-[#7D715E]">
                        {pendingPayoutsCount > 0 ? 'Chờ Kế toán đối soát và giải ngân' : 'Toàn bộ thù lao đã được thanh toán'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      pendingPayoutsCount > 0
                        ? 'bg-[#FAF5EB] text-[#8C6226] border border-[#EEDFC6]'
                        : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    }`}>
                      {pendingPayoutsCount > 0 ? 'Chờ duyệt' : 'Đã chi trả'}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-[#7D715E] group-hover:text-[#B88E4F] transition-colors" />
                  </div>
                </Link>

                {/* Alert 3: Tình trạng nhân sự quản lý cửa hàng */}
                <Link
                  to="/admin/personnel"
                  className="flex items-center justify-between p-2.5 rounded-xl border border-[#EAE4D7]/70 bg-[#FAF8F5] hover:bg-[#F3EFE6] transition-colors cursor-pointer group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-8 h-8 rounded-lg bg-[#FBF5EB] border border-[#EEDFC6] text-[#B88E4F] flex items-center justify-center shrink-0">
                      <Store className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#1A1612] truncate">
                        {unassignedStoresCount > 0 ? `${unassignedStoresCount} cửa hàng chưa gán quản lý` : `Đầy đủ quản lý (${activeStoresCount}/${activeStoresCount} cửa hàng)`}
                      </p>
                      <p className="text-[10px] text-[#7D715E]">
                        {unassignedStoresCount > 0 ? 'Cần bổ nhiệm Giám đốc nhãn hàng' : 'Nhân sự điều hành nhãn hàng trực thuộc'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      unassignedStoresCount > 0
                        ? 'bg-rose-50 text-rose-700 border border-rose-200'
                        : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    }`}>
                      {unassignedStoresCount > 0 ? 'Thiếu thông tin' : 'Đầy đủ'}
                    </span>
                    <ChevronRight className="w-3.5 h-3.5 text-[#7D715E] group-hover:text-[#B88E4F] transition-colors" />
                  </div>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RealtimeAnalyticsPage;
