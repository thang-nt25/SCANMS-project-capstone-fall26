import { DateRangeDropdown } from '../../components/common/DateRangeDropdown';
import { registerPrivateCacheReset } from '@/utils/private-cache-session';
import { useState, useEffect, useCallback, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import {
  Gift, Tag, RotateCcw, Activity,
  TrendingUp,
  Coins,
  ShoppingCart,
  CheckCircle2,
  Download,
  ArrowRight,
  Trophy,
  Box,
  MessageSquare,
  Users,
  Plus,
  Eye,
} from 'lucide-react';
import api from '../../services/api';
import { storeService, type StoreSettings } from '../../services/store.service';
import {
  analyticsService,
  type DashboardOverviewResponse,
  type TimeSeriesPoint,
} from '../../services/analytics.service';
import { productService, type Product } from '../../services/product.service';
import { orderService, type StoreOrderRecord } from '../../services/order.service';
import { downloadReport, vietnamDateRange } from '../../utils/report-export';
import { Modal } from '../../components/ui/Modal';

function KOCAvatar({ src, name }: { src?: string; name: string }) {
  const [hasError, setHasError] = useState(false);
  const initials = (() => {
    const clean = (name || '').trim().replace(/\s*\([^)]*\)/g, '');
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return (clean || 'KO').slice(0, 2).toUpperCase();
  })();

  const cleanSrc = src && !src.includes('placeholder') && !src.includes('default') && !src.endsWith('/null') && !src.endsWith('/undefined') ? src : null;

  if (!cleanSrc || hasError) {
    return (
      <span className="w-9 h-9 rounded-full bg-[#F3EFE6] text-[#B88E4F] border border-[#EEDFC6] font-bold text-xs flex items-center justify-center tracking-wider select-none shrink-0 shadow-2xs">
        {initials}
      </span>
    );
  }

  return (
    <img
      src={cleanSrc}
      alt={name}
      className="w-9 h-9 rounded-full object-cover border border-[#EAE4D7] shrink-0"
      onError={() => setHasError(true)}
    />
  );
}

// Date Range Dropdown Pill

// In-memory snapshot to enable Instant SWR rendering (Zero-Flicker Navigation)
let lastDashboardSnapshot: {
  store: StoreSettings | null;
  overview: DashboardOverviewResponse | null;
  timeSeries: TimeSeriesPoint[];
  topProducts: Product[];
  recentOrders: StoreOrderRecord[];
  storeKols: any[];
  pendingOrdersCount: number | null;
  pendingSamplesCount: number;
  pendingDealsCount: number;
  pendingReturnsCount: number;
} | null = null;
registerPrivateCacheReset(() => { lastDashboardSnapshot = null; });

export default function ShopDashboardPage() {
  const [currentStore, setCurrentStore] = useState<StoreSettings | null>(null);
  const [range, setRange] = useState<string>('30d');
  const [customStartDate, setCustomStartDate] = useState<string>('');
  const [customEndDate, setCustomEndDate] = useState<string>('');
  const [isCustomOpen, setIsCustomOpen] = useState<boolean>(false);
  const [appliedDates, setAppliedDates] = useState<{ startDate: string; endDate: string } | null>(null);
  const [detailTab, setDetailTab] = useState<'orders' | 'products' | 'kols'>('orders');
  const [activeChartTab, setActiveChartTab] = useState<'revenue' | 'commission'>('revenue');
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [compactNumbers, setCompactNumbers] = useState<boolean>(true);
  const [showCommissionModal, setShowCommissionModal] = useState<boolean>(false);
  const requestSequence = useRef(0);
  const currentStoreRef = useRef<StoreSettings | null>(null);
  currentStoreRef.current = currentStore;

  const [overview, setOverview] = useState<DashboardOverviewResponse | null>(() => lastDashboardSnapshot?.overview || null);
  const [timeSeries, setTimeSeries] = useState<TimeSeriesPoint[]>(() => lastDashboardSnapshot?.timeSeries || []);
  const [topProducts, setTopProducts] = useState<Product[]>(() => lastDashboardSnapshot?.topProducts || []);
  const [recentOrders, setRecentOrders] = useState<StoreOrderRecord[]>(() => lastDashboardSnapshot?.recentOrders || []);
  const [storeKols, setStoreKols] = useState<any[]>(() => lastDashboardSnapshot?.storeKols || []);

  // Actionable to-do counts
  const [pendingOrdersCount, setPendingOrdersCount] = useState<number | null>(() => lastDashboardSnapshot?.pendingOrdersCount ?? null);
  const [pendingSamplesCount, setPendingSamplesCount] = useState<number>(() => lastDashboardSnapshot?.pendingSamplesCount || 0);
  const [pendingDealsCount, setPendingDealsCount] = useState<number>(() => lastDashboardSnapshot?.pendingDealsCount || 0);
  const [pendingReturnsCount, setPendingReturnsCount] = useState<number>(() => lastDashboardSnapshot?.pendingReturnsCount || 0);

  const [loading, setLoading] = useState<boolean>(() => !lastDashboardSnapshot);
  const [error, setError] = useState<string | null>(null);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);
  };

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat('vi-VN').format(num);
  };

  const formatMillionShort = (num: number) => {
    if (num >= 1_000_000) {
      return `${(num / 1_000_000).toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} triệu đ`;
    }
    return formatCurrency(num);
  };

  const displayMoney = (num: number) => (compactNumbers ? formatMillionShort(num) : formatCurrency(num));

  const loadData = useCallback(async (showIndicator = false) => {
    const request = ++requestSequence.current;
    try {
      if (showIndicator) setIsRefreshing(true);
      setError(null);

      // 1. Khởi chạy song song ngay lập tức các API không phụ thuộc storeId (Zero-Waterfall)
      const teamPromise = api.get('/store-collaborators/shop').catch(() => null);
      const samplesPromise = api.get('/sample-requests/shop', { params: { status: 'PENDING' } }).catch(() => null);
      const dealsPromise = api.get('/affiliate-deals/shop').catch(() => null);
      const returnsPromise = api.get('/returns/shop', { params: { status: 'REQUESTED' } }).catch(() => null);

      // 2. Tái sử dụng store từ cache/state để loại bỏ hoàn toàn độ trễ nối tiếp
      const cachedStore = currentStoreRef.current;
      const store = cachedStore?.id && !showIndicator
        ? cachedStore
        : await storeService.getMyStore(showIndicator);

      if (!store?.id) throw new Error('Không xác định được nhãn hàng trực thuộc.');
      if (cachedStore?.id !== store.id) setCurrentStore(store);

      const params = {
        range,
        storeId: store.id,
        ...(range === 'custom' && appliedDates ? appliedDates : {}),
      };

      const [
        overviewData,
        seriesData,
        productsData,
        ordersData,
        teamRes,
        samplesRes,
        dealsRes,
        returnsRes,
      ] = await Promise.all([
        analyticsService.getRealtimeOverview(params, showIndicator),
        analyticsService.getTimeSeries(params, showIndicator),
        productService.getProducts({ storeId: store.id, page: 1, limit: 5 }, showIndicator).catch(() => null),
        orderService.getMyStoreOrders({ storeId: store.id, page: 1, limit: 10 }, showIndicator).catch(() => null),
        teamPromise,
        samplesPromise,
        dealsPromise,
        returnsPromise,
      ]);

      if (request !== requestSequence.current) return;

      if (overviewData) setOverview(overviewData);
      if (seriesData) setTimeSeries(Array.isArray(seriesData) ? seriesData : []);
      if (productsData?.items) setTopProducts(productsData.items);
      if (ordersData?.items) setRecentOrders(ordersData.items);

      // KOL team breakdown
      const teamList = (teamRes as any)?.data?.members || (teamRes as any)?.members || [];
      const sortedKols = Array.isArray(teamList)
        ? [...teamList].sort((a: any, b: any) => (b.stats?.totalRevenue || 0) - (a.stats?.totalRevenue || 0))
        : [];
      setStoreKols(sortedKols);

      // Operational pending counts
      const pendingOrdersTotal = ordersData?.metrics?.pending ?? null;
      setPendingOrdersCount(pendingOrdersTotal);

      const samplesList = (samplesRes as any)?.data || samplesRes || [];
      const pendingSamples = Array.isArray(samplesList)
        ? samplesList.filter((s: any) => s.status === 'PENDING')
        : [];
      setPendingSamplesCount(Array.isArray(samplesList) && samplesList.length > 0 && !samplesList.some((s: any) => s.status !== 'PENDING') ? samplesList.length : pendingSamples.length);

      const dealsList = (dealsRes as any)?.data || dealsRes || [];
      const pendingDeals = Array.isArray(dealsList)
        ? dealsList.filter((d: any) => d.status === 'PENDING')
        : [];
      setPendingDealsCount(pendingDeals.length);

      const returnsData = (returnsRes as any)?.data || returnsRes || {};
      const pendingReturnsCountVal = typeof returnsData.total === 'number'
        ? returnsData.total
        : Array.isArray(returnsData.items)
          ? returnsData.items.filter((r: any) => r.status === 'REQUESTED' || r.status === 'PENDING').length
          : Array.isArray(returnsData)
            ? returnsData.filter((r: any) => r.status === 'REQUESTED' || r.status === 'PENDING').length
            : 0;
      setPendingReturnsCount(pendingReturnsCountVal);
      lastDashboardSnapshot = {
        store,
        overview: overviewData || overview,
        timeSeries: Array.isArray(seriesData) ? seriesData : timeSeries,
        topProducts: productsData?.items || topProducts,
        recentOrders: ordersData?.items || recentOrders,
        storeKols: sortedKols,
        pendingOrdersCount: pendingOrdersTotal,
        pendingSamplesCount: pendingSamples.length,
        pendingDealsCount: pendingDeals.length,
        pendingReturnsCount: pendingReturnsCountVal,
      };
    } catch (err) {
      if (request === requestSequence.current) {
        setError(err instanceof Error ? err.message : 'Chưa tải được dữ liệu nhãn hàng. Vui lòng thử lại.');
      }
    } finally {
      if (request === requestSequence.current) {
        setLoading(false);
        setIsRefreshing(false);
      }
    }
  }, [range, appliedDates]);

  useEffect(() => {
    if (!overview) setLoading(true);
    void loadData(false);
    return () => { requestSequence.current += 1; };
  }, [loadData]);

  useEffect(() => {
    let lastRefresh = Date.now();
    const refreshOnReturn = () => {
      if (document.visibilityState !== 'visible' || Date.now() - lastRefresh < 30000) return;
      lastRefresh = Date.now();
      void loadData(true);
    };
    window.addEventListener('focus', refreshOnReturn);
    document.addEventListener('visibilitychange', refreshOnReturn);
    return () => {
      window.removeEventListener('focus', refreshOnReturn);
      document.removeEventListener('visibilitychange', refreshOnReturn);
    };
  }, [loadData]);

  const handleApplyCustomRange = () => {
    try {
      setAppliedDates(vietnamDateRange(customStartDate, customEndDate));
      setRange('custom');
      setIsCustomOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Khoảng ngày không hợp lệ.');
    }
  };

  const sales = activeChartTab === 'revenue';
  const reportTitle = sales ? 'Doanh số' : 'Thù lao CTV';
  const ReportIcon = sales ? TrendingUp : Coins;
  const handleExportCsv = () => {
    if (!timeSeries.length || loading || error) return;
    downloadReport(`SCANMS_${currentStore?.slug || 'Store'}_${sales ? 'DoanhSo' : 'ThuLaoCTV'}_${range}_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Thời gian', reportTitle + ' (VNĐ)', 'Số đơn hàng', 'Lượt nhấp', 'Chuyển đổi (%)'],
      ...timeSeries.map(point => [point.label || point.date || '', point[activeChartTab], point.orders, point.clicks, point.conversionRate]),
    ]);
  };

  const metrics = overview?.metrics;
  const grossRevenue = metrics?.grossRevenue || 0;
  const totalCommission = metrics?.totalCommission || 0;
  const netRevenue = Math.max(0, grossRevenue - totalCommission);
  const completedOrders = metrics?.completedOrders || 0;
  const totalOrders = metrics?.totalOrders || 0;
  const commissionRatio = grossRevenue > 0 ? ((totalCommission / grossRevenue) * 100).toFixed(1) : '0.0';
  const netRatio = grossRevenue > 0 ? ((netRevenue / grossRevenue) * 100).toFixed(1) : '100.0';
  const completionRate = totalOrders > 0 ? ((completedOrders / totalOrders) * 100).toFixed(1) : '0.0';

  const getTierLabel = (tierName?: string) => {
    const t = (tierName || '').toUpperCase();
    if (t.includes('DIAMOND') || t.includes('KIM CƯƠNG')) return { label: 'Kim cương', color: 'bg-[#E0F2FE] text-[#0369A1] border-[#BAE6FD]' };
    if (t.includes('GOLD') || t.includes('VÀNG')) return { label: 'Vàng', color: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]' };
    if (t.includes('SILVER') || t.includes('BẠC')) return { label: 'Bạc', color: 'bg-[#F1F5F9] text-[#475569] border-[#E2E8F0]' };
    return { label: 'Đồng', color: 'bg-[#FFFBEB] text-[#92400E] border-[#FDE68A]' };
  };

  return (
    <div className="w-full min-w-0 text-[#1A1612] space-y-4 pb-6" id="shop-dashboard-workspace">
      {error && (
        <p role="alert" className="rounded-none border border-[#EAE4D7] bg-white p-3 text-sm text-[#DC2626]">
          {error}
        </p>
      )}

      <div className="shop-dashboard-toolbar merchant-report-head flex-wrap">
          <h1 aria-live="polite" className="mr-auto flex items-center gap-2 text-xl font-bold">
            <ReportIcon size={22} className="text-[#B88E4F]" aria-hidden="true"/>{reportTitle}
          </h1>
          <div className="flex flex-wrap items-center gap-3">
          <DateRangeDropdown compact range={range}
            setRange={(r) => { setRange(r); setIsCustomOpen(false); }}
            onOpenCustom={() => setIsCustomOpen(true)}
          />
          <button
            type="button"
            onClick={() => setCompactNumbers(prev => !prev)}
            className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl border border-[#EAE4D7] bg-white px-3 text-xs font-semibold text-[#1A1612] hover:bg-[#FAF8F5] transition cursor-pointer"
            title="Chuyển định dạng số liệu thu gọn hoặc đầy đủ"
          >
            {compactNumbers ? 'Thu gọn · Xem đầy đủ' : 'Đầy đủ · Thu gọn'}
          </button>
          <button
            onClick={handleExportCsv}
            disabled={loading || !timeSeries.length}
            className="shop-report-export inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap border px-3 font-semibold cursor-pointer disabled:opacity-50"
            title={`Xuất báo cáo ${reportTitle}`}
          >
            <Download className="w-4 h-4" />
            <span>{sales ? 'Xuất doanh số' : 'Xuất thù lao'}</span>
          </button>
          </div>
          <div className="shop-report-tabs" role="group" aria-label="Chỉ số biểu đồ">
            {([
              { value: 'revenue', label: 'Doanh số', Icon: TrendingUp },
              { value: 'commission', label: 'Thù lao CTV', Icon: Coins },
            ] as const).map(({value,label,Icon}) => (
              <button type="button" key={value} aria-pressed={activeChartTab === value} onClick={()=>setActiveChartTab(value)}>
                <Icon size={14}/>{label}
              </button>
            ))}
          </div>
      </div>

      {/* Custom Date Range Popover */}
      {isCustomOpen && (
        <div className="flex flex-wrap items-center gap-3 rounded-none border border-[#EAE4D7] bg-white p-3.5 shadow-sm animate-in fade-in duration-200">
          <div className="flex items-center space-x-2 text-xs">
            <span className="text-[#7D715E] font-medium">Từ ngày:</span>
            <input
              type="date"
              value={customStartDate}
              onChange={(e) => setCustomStartDate(e.target.value)}
              className="bg-[#FAF8F5] border border-[#EAE4D7] text-[#1A1612] px-3 py-1.5 rounded-none text-xs focus:border-[#C59B58] outline-none"
            />
          </div>
          <div className="flex items-center space-x-2 text-xs">
            <span className="text-[#7D715E] font-medium">Đến ngày:</span>
            <input
              type="date"
              value={customEndDate}
              onChange={(e) => setCustomEndDate(e.target.value)}
              className="bg-[#FAF8F5] border border-[#EAE4D7] text-[#1A1612] px-3 py-1.5 rounded-none text-xs focus:border-[#C59B58] outline-none"
            />
          </div>
          <button
            onClick={handleApplyCustomRange}
            disabled={!customStartDate || !customEndDate}
            className="rounded-none bg-[#C59B58] px-3.5 py-1.5 text-xs font-bold text-[#231D15] shadow-xs transition-colors hover:bg-[#B88E4F] cursor-pointer disabled:opacity-50"
          >
            Áp dụng khoảng ngày
          </button>
        </div>
      )}

      {/* 2. Top 4 Metric KPI Cards - Ambient Sparklines */}
      {!overview && (
        <div role="status" className="rounded-xl border border-dashed border-[#EEDFC6] bg-white p-8 text-center text-sm text-[#7D715E]">
          {loading ? 'Đang nạp báo cáo nhãn hàng…' : 'Chưa có dữ liệu để hiển thị.'}
        </div>
      )}

      <div className={`space-y-4 ${!overview ? 'hidden' : ''}`} aria-busy={isRefreshing}>
        <div className="shop-dashboard-kpis">
          {/* Card 1: Doanh số đã giao (GMV) */}
          <div className="relative overflow-hidden rounded-xl border border-[#EAE4D7] bg-white p-4.5 shadow-xs hover:border-[#C59B58]/60 transition-colors">
            <div className="flex items-center gap-2 mb-2 relative z-10">
              <div className="w-8 h-8 rounded-lg bg-[#FBF5EB] border border-[#EEDFC6] text-[#B88E4F] flex items-center justify-center shrink-0">
                <TrendingUp className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold text-[#7D715E] whitespace-nowrap">Doanh số đã giao</span>
            </div>
            <div className="relative z-10">
              <p className="text-2xl font-black text-[#1A1612] tracking-tight tabular-nums" title={formatCurrency(grossRevenue)}>
                {displayMoney(grossRevenue)}
              </p>
              <div className="mt-2 flex items-center gap-1.5">
                <span className={`inline-flex items-center text-[11px] font-bold ${Number(metrics?.growthRevenue)<0 ? "text-red-600" : "text-[#805b27]"} px-2 py-0.5 rounded-md`}>
                  {Number.isFinite(metrics?.growthRevenue) ? `${Number(metrics?.growthRevenue) > 0 ? '+' : ''}${Number(metrics?.growthRevenue).toLocaleString('vi-VN')}%` : '—'}
                </span>
                <span className="text-[11px] text-[#7D715E]">so với kỳ trước</span>
              </div>
            </div>
          </div>

          {/* Card 2: Thù lao CTV đã ghi nhận (Clickable Breakdown) */}
          <button
            type="button"
            onClick={() => setShowCommissionModal(true)}
            className="relative overflow-hidden rounded-xl border border-[#EAE4D7] bg-white p-4.5 text-left shadow-xs hover:border-[#C59B58] transition-colors cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2 mb-2 relative z-10">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#FBF5EB] border border-[#EEDFC6] text-[#B88E4F] flex items-center justify-center shrink-0">
                  <Coins className="w-4 h-4" />
                </div>
                <span className="text-xs font-semibold text-[#7D715E] whitespace-nowrap">Thù lao ghi nhận</span>
              </div>
              <span className="text-[11px] font-semibold text-[#895514]">Chi tiết ↗</span>
            </div>
            <div className="relative z-10">
              <p className="text-2xl font-black text-[#1A1612] tracking-tight tabular-nums" title={formatCurrency(totalCommission)}>
                {displayMoney(totalCommission)}
              </p>
              <div className="mt-2 flex items-center gap-1.5">
                <span className="inline-flex items-center text-[11px] font-bold text-[#8C6226] bg-[#FBF5EB] border border-[#EEDFC6] px-2 py-0.5 rounded-md">
                  {commissionRatio}% doanh số
                </span>
                <span className="text-[11px] text-[#7D715E]">{storeKols.length} CTV</span>
              </div>
            </div>
          </button>

          {/* Card 3: Doanh thu thuần */}
          <div className="relative overflow-hidden rounded-xl border border-[#EAE4D7] bg-white p-4.5 shadow-xs hover:border-[#C59B58]/60 transition-colors">
            <div className="flex items-center gap-2 mb-2 relative z-10">
              <div className="w-8 h-8 rounded-lg bg-[#FBF5EB] border border-[#EEDFC6] text-[#B88E4F] flex items-center justify-center shrink-0">
                <ShoppingCart className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold text-[#7D715E] whitespace-nowrap">Sau thù lao</span>
            </div>
            <div className="relative z-10">
              <p className="text-2xl font-black text-[#1A1612] tracking-tight tabular-nums" title={formatCurrency(netRevenue)}>
                {displayMoney(netRevenue)}
              </p>
              <div className="mt-2 flex items-center gap-1.5">
                <span className="inline-flex items-center text-[11px] font-bold text-[#805b27] bg-[#FBF5EB] border border-[#EEDFC6] px-2 py-0.5 rounded-md">
                  {netRatio}% sau trừ thù lao
                </span>
              </div>
            </div>
          </div>

          {/* Card 4: Tỷ lệ hoàn tất đơn hàng */}
          <div className="relative overflow-hidden rounded-xl border border-[#EAE4D7] bg-white p-4.5 shadow-xs hover:border-[#C59B58]/60 transition-colors">
            <div className="flex items-center gap-2 mb-2 relative z-10">
              <div className="w-8 h-8 rounded-lg bg-[#FBF5EB] border border-[#EEDFC6] text-[#B88E4F] flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <span className="text-xs font-semibold text-[#7D715E] whitespace-nowrap">Đơn giao thành công</span>
            </div>
            <div className="relative z-10">
              <p className="text-2xl font-black text-[#1A1612] tracking-tight tabular-nums">
                {formatNumber(completedOrders)} <span className="text-sm font-semibold text-[#7D715E]">/ {formatNumber(totalOrders)}</span>
              </p>
              <div className="mt-2 flex items-center gap-1.5">
                <span className="inline-flex items-center text-[11px] font-bold text-[#805b27] bg-[#FBF5EB] border border-[#EEDFC6] px-2 py-0.5 rounded-md">
                  {completionRate}% tỷ lệ hoàn tất
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* 3. Middle Section: Revenue Chart (Left 65%) & Operations To-Do Sentinel (Right 35%) */}
        <div className="shop-dashboard-middle">
          {/* Revenue & Remuneration Curve */}
          <div className="space-y-4 rounded-xl border border-[#EAE4D7] bg-white p-5 shadow-xs lg:col-span-2">
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <ReportIcon className="w-4 h-4 text-[#B88E4F]" />
                <h3 className="text-base font-bold text-[#1A1612]">Xu hướng theo thời gian</h3>
              </div>
            </div>

            {/* Chart Canvas */}
            <div className="shop-dashboard-chart">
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
                      <linearGradient id="shopRevGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#C59B58" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#C59B58" stopOpacity={0.0} />
                      </linearGradient>
                      <linearGradient id="shopComGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#D97706" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#D97706" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F3EFE6" />
                    <XAxis dataKey="label" stroke="#7D715E" minTickGap={25} tick={{ fontSize: 11 }} />
                    <YAxis
                      stroke="#7D715E"
                      tick={{ fontSize: 11 }}
                      tickFormatter={(val) => {
                        if (val >= 1_000_000) return `${(val / 1_000_000).toLocaleString("vi-VN")}M`;
                        if (val >= 1_000) return `${Math.round(val / 1_000)}k`;
                        return `${val}`;
                      }}
                    />
                    <Tooltip
                      formatter={(value: any) => [
                        formatCurrency(Number(value)),
                        reportTitle,
                      ]}
                      contentStyle={{
                        backgroundColor: '#FFFFFF',
                        borderColor: '#EAE4D7',
                        borderRadius: 0,
                        fontSize: '12px',
                        color: '#1A1612',
                        boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1)',
                      }}
                    />
                    {activeChartTab === 'revenue' ? (
                      <Area
                        key="area-shop-rev"
                        type="monotone"
                        dataKey="revenue"
                        name="Doanh số"
                        stroke="#C59B58"
                        strokeWidth={2.5}
                        fillOpacity={1}
                        fill="url(#shopRevGrad)"
                        dot={false}
                        activeDot={{ r: 5, fill: '#C59B58', stroke: '#FFFFFF', strokeWidth: 2 }}
                      />
                    ) : (
                      <Area
                        key="area-shop-com"
                        type="monotone"
                        dataKey="commission"
                        name="Thù lao CTV"
                        stroke="#D97706"
                        strokeWidth={2.5}
                        fillOpacity={1}
                        fill="url(#shopComGrad)"
                        dot={false}
                        activeDot={{ r: 5, fill: '#D97706', stroke: '#FFFFFF', strokeWidth: 2 }}
                      />
                    )}
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </div>

          {/* Actionable To-Do Sentinel Card */}
          <div className="rounded-xl border border-[#EAE4D7] bg-white p-5 shadow-xs flex flex-col justify-between">
            <div>
              <div className="flex items-center gap-2 mb-4">
                <Activity size={19} color="#B88E4F"/>
                <h3 className="text-base font-bold text-[#1A1612]">Cần xử lý</h3>
                {pendingOrdersCount !== null && <b className="bg-[#FBF5EB] px-2 text-[#805b27]">{pendingOrdersCount+pendingDealsCount+pendingSamplesCount+pendingReturnsCount}</b>}
              </div>

              <div className="dashboard-tasks">
                {[
                  {to:'/merchant/orders?status=PENDING',icon:Box,label:'Đơn chờ xử lý',count:pendingOrdersCount,unit:'đơn'},
                  {to:'/merchant/kol-hub?tab=deals',icon:Tag,label:'Đề xuất thỏa thuận',count:pendingDealsCount,unit:'đề xuất'},
                  {to:'/merchant/returns',icon:RotateCcw,label:'Yêu cầu đổi trả',count:pendingReturnsCount,unit:'yêu cầu'},
                  {to:'/merchant/kol-hub?tab=samples',icon:Gift,label:'Hàng mẫu chờ duyệt',count:pendingSamplesCount,unit:'yêu cầu'},
                ].map(({to,icon:Icon,label,count,unit})=>(
                  <Link key={to} to={to} className="flex items-center text-sm">
                    <Icon size={18} color="#B88E4F"/>{label}
                    <strong className="ml-auto">{count ?? '—'}<span className="sr-only"> {unit}</span></strong>
                    <ArrowRight size={15} color="#805b27"/>
                  </Link>
                ))}
              </div>
            </div>


          </div>
        </div>

        <section className="shop-dashboard-details" aria-label="Chi tiết hoạt động cửa hàng">
          <div className="shop-dashboard-detail-tabs" role="tablist" aria-label="Danh sách tổng quan">
            {([{id:'orders',label:'Đơn gần đây',icon:ShoppingCart},{id:'products',label:'Sản phẩm',icon:Box},{id:'kols',label:'CTV hợp tác',icon:Users}] as const).map(tab => <button type="button" role="tab" key={tab.id} id={`shop-detail-tab-${tab.id}`} aria-controls={`shop-detail-panel-${tab.id}`} aria-selected={detailTab===tab.id} onClick={()=>setDetailTab(tab.id)}><tab.icon size={16}/>{tab.label}</button>)}
          </div>
          {detailTab === 'orders' && <div role="tabpanel" id="shop-detail-panel-orders" aria-labelledby="shop-detail-tab-orders"><div className="shop-dashboard-detail-content border border-[#EAE4D7] bg-white p-5 shadow-xs">
          <div className="dashboard-section-heading flex items-center justify-between mb-4">
            <div>
              <h3 className="text-base font-bold text-[#1A1612]">Đơn gần đây</h3>
            </div>
            <Link
              to="/merchant/orders"
              className="dashboard-action-link"
            >
              <span>Xem đơn hàng</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          {recentOrders.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#7D715E]">
              Chưa có đơn hàng nào phát sinh gần đây.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#EAE4D7] text-[11px] font-bold text-[#7D715E]">
                  <tr>
                    <th className="pb-3 font-semibold">Mã / Thời gian</th>
                    <th className="pb-3 font-semibold">Khách hàng</th>
                    <th className="pb-3 font-semibold">Số lượng</th>
                    <th className="pb-3 font-semibold text-right">Tổng tiền</th>
                    <th className="pb-3 font-semibold text-center">Trạng thái GHN</th>
                    <th className="pb-3 font-semibold text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAE4D7]/50">
                  {recentOrders.slice(0, 5).map((order) => (
                    <tr key={order.id} className="hover:bg-[#FAF8F5] transition-colors group">
                      <td className="py-3 font-mono font-bold text-[#1A1612]">
                        #{order.externalOrderSn}<time className="shop-order-time" dateTime={order.createdAt}>{new Date(order.createdAt).toLocaleString('vi-VN', {timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'numeric'})}</time>
                      </td>
                      <td className="py-3 font-medium text-[#1A1612]">
                        {order.customerName}
                      </td>
                      <td className="py-3 text-[#7D715E]">
                        {order.items.length} sản phẩm
                      </td>
                      <td className="py-3 text-right font-mono font-bold text-[#1A1612]">
                        {Number(order.finalAmount).toLocaleString('vi-VN')} ₫
                      </td>
                      <td className="py-3 text-center">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[10px] font-bold border shadow-2xs ${
                            order.status === 'COMPLETED' || order.status === 'DELIVERED'
                              ? 'bg-[#FBF5EB] text-[#805b27] border-[#EEDFC6]'
                              : order.status === 'SHIPPING'
                                ? 'bg-[#F3EFE6] text-[#231D15] border-[#EAE4D7]'
                                : order.status === 'CANCELLED' || order.status === 'RETURNED'
                                  ? 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]'
                                  : 'bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]'
                          }`}
                        >
                          {order.status === 'COMPLETED'
                            ? 'Hoàn tất'
                            : order.status === 'DELIVERED'
                              ? 'Đã giao'
                              : order.status === 'SHIPPING'
                                ? 'Đang giao'
                                : order.status === 'CANCELLED'
                                  ? 'Đã hủy'
                                  : order.status === 'RETURNED'
                                    ? 'Đã hoàn hàng'
                                    : 'Chờ xử lý'}
                        </span>
                      </td>
                      <td className="py-3 text-right">
                        <Link
                          to={`/merchant/orders?orderId=${encodeURIComponent(order.id)}`}
                          className="dashboard-order-detail-link" aria-label={`Chi tiết đơn ${order.externalOrderSn}`}
                        >
                          <Eye size={14} aria-hidden="true" />Chi tiết
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div></div>}
          {detailTab === 'products' && <div role="tabpanel" id="shop-detail-panel-products" aria-labelledby="shop-detail-tab-products"><div className="shop-dashboard-detail-content rounded-xl border border-[#EAE4D7] bg-white p-5 shadow-xs flex flex-col justify-between">
            <div>
              <div className="dashboard-section-heading flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[#B88E4F]" />
                  <h3 className="text-base font-bold text-[#1A1612]">Sản phẩm gần đây</h3>
                </div>
                <div className="dashboard-section-actions">
                <Link
                  to="/merchant/products"
                  className="dashboard-action-link"
                >
                  <span>Xem sản phẩm</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
                <Link
                  to="/merchant/products?create=1"
                  className="dashboard-action-link dashboard-action-primary"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Thêm sản phẩm</span>
                </Link>
                </div>
              </div>

              {topProducts.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#7D715E]">
                  Chưa có sản phẩm nào được đăng tải.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#EAE4D7] text-[11px] font-bold text-[#7D715E]">
                      <tr>
                        <th className="pb-3 font-semibold">Sản phẩm</th>
                        <th className="pb-3 font-semibold text-right">Giá bán</th>
                        <th className="pb-3 font-semibold text-center">Tồn kho</th>
                        <th className="pb-3 font-semibold text-center">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EAE4D7]/50">
                      {topProducts.map((p) => (
                        <tr key={p.id} className="hover:bg-[#FAF8F5] transition-colors group">
                          <td className="py-3">
                            <div className="flex items-center gap-2.5">
                              {p.imageUrl ? (
                                <img
                                  src={p.imageUrl}
                                  alt={p.title}
                                  className="w-9 h-9 rounded-none object-cover border border-[#EAE4D7] bg-[#FAF8F5] shrink-0"
                                />
                              ) : (
                                <div className="w-9 h-9 rounded-none bg-[#FBF5EB] border border-[#EEDFC6] text-[#B88E4F] flex items-center justify-center font-bold text-xs shrink-0">
                                  <Box className="w-4 h-4" />
                                </div>
                              )}
                              <div className="min-w-0 max-w-[200px]">
                                <strong className="text-xs font-bold text-[#1A1612] truncate block group-hover:text-[#B88E4F] transition-colors" title={p.title}>
                                  {p.title}
                                </strong>
                                <span className="font-mono text-[10px] text-[#7D715E] block">
                                  {p.sku || 'Mã hàng'}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 text-right font-mono font-bold text-[#1A1612]">
                            {Number(p.price).toLocaleString('vi-VN')} ₫
                          </td>
                          <td className="py-3 text-center font-semibold text-[#1A1612]">
                            {p.stockQuantity}
                          </td>

                          <td className="py-3 text-center">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-none text-[10px] font-bold border shadow-2xs whitespace-nowrap ${
                                p.isActive
                                  ? 'bg-[#FBF5EB] text-[#B88E4F] border-[#EEDFC6]'
                                  : 'bg-[#FAF8F5] text-[#7D715E] border-[#EAE4D7]'
                              }`}
                            >
                              <span className={`w-1.5 h-1.5 rounded-full ${p.isActive ? 'bg-[#059669]' : 'bg-[#7D715E]'}`} />
                              <span>{p.isActive ? 'Mở bán' : 'Ẩn'}</span>
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-[#EAE4D7]/60 flex items-center justify-between">
              <span className="text-[11px] text-[#7D715E]">
                Hiển thị {topProducts.length} sản phẩm trọng tâm
              </span>
            </div>
          </div></div>}
          {detailTab === 'kols' && <div role="tabpanel" id="shop-detail-panel-kols" aria-labelledby="shop-detail-tab-kols"><div className="shop-dashboard-detail-content rounded-xl border border-[#EAE4D7] bg-white p-5 shadow-xs flex flex-col justify-between">
            <div>
              <div className="dashboard-section-heading flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#B88E4F]" />
                  <h3 className="text-base font-bold text-[#1A1612]">CTV hợp tác</h3>
                </div>
                <div className="dashboard-section-actions">
                <Link
                  to="/merchant/kol-hub"
                  className="dashboard-action-link"
                >
                  <span>Xem mạng lưới</span>
                  <ArrowRight className="w-3 h-3" />
                </Link>
                <Link
                  to="/merchant/kol-hub?tab=radar"
                  className="dashboard-action-link dashboard-action-primary"
                >
                  <span>Tìm CTV phù hợp</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
                </div>
              </div>

              {storeKols.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#7D715E]">
                  Chưa có đối tác CTV nào phát sinh doanh số cho nhãn hàng.
                </div>
              ) : (
                <div className="space-y-3">
                  {storeKols.slice(0, 5).map((member: any) => {
                    const collab = member.collaborator;
                    const tierInfo = getTierLabel(collab?.collaboratorProfile?.tier?.name);
                    const revenue = member.stats?.totalRevenue || 0;
                    const orders = member.stats?.totalOrders || 0;

                    return (
                      <div
                        key={member.id}
                        className="flex items-center justify-between p-3 rounded-none border border-[#EAE4D7]/70 bg-[#FAF8F5] hover:bg-[#F3EFE6] transition-colors group"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="relative shrink-0">
                            <KOCAvatar
                              src={collab?.avatarUrl || collab?.collaboratorProfile?.avatarUrl}
                              name={collab?.fullName || 'CTV'}
                            />
                            {collab?.collaboratorProfile?.kycStatus === 'VERIFIED' && (
                              <span
                                className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#059669] text-white flex items-center justify-center text-[7px] font-black border-2 border-white"
                                title="Đã xác minh danh tính"
                              >
                                ✓
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <strong className="text-xs font-bold text-[#1A1612] truncate block group-hover:text-[#B88E4F] transition-colors">
                                {collab?.fullName || 'Đối tác CTV'}
                              </strong>
                              <span className={`text-[9px] font-bold px-1.5 py-0.2 rounded border ${tierInfo.color}`}>
                                {tierInfo.label}
                              </span>
                            </div>
                            <span className="text-[11px] text-[#7D715E] block">
                              {orders} đơn hàng thành công
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <strong className="text-xs font-bold text-[#1A1612] tabular-nums">
                            {displayMoney(revenue)}
                          </strong>
                          <Link
                            to={`/merchant/kol-hub?kol=${collab?.id}&tab=messages`}
                            className="w-7 h-7 rounded-lg border border-[#EAE4D7] bg-white flex items-center justify-center text-[#7D715E] hover:text-[#B88E4F] hover:border-[#B88E4F] transition-colors"
                            title="Nhắn tin với CTV"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-[#EAE4D7]/60 flex items-center justify-between">
              <span className="text-[11px] text-[#7D715E]">
                Đội ngũ: {storeKols.length} CTV đang hợp tác
              </span>
            </div>
          </div></div>}
        </section>
      </div>
      {showCommissionModal && (
        <Modal
          isOpen={showCommissionModal}
          onClose={() => setShowCommissionModal(false)}
          title="Chi tiết thù lao CTV theo đối tác"
          subtitle={`Tổng thù lao ghi nhận kỳ hiện tại: ${formatCurrency(totalCommission)} (${commissionRatio}% doanh số)`}
          maxWidth="2xl"
          stickyHeader
          footer={
            <div className="flex items-center justify-between gap-3">
              <Link to="/merchant/kol-hub?tab=leaderboard" className="text-xs font-semibold text-[#895514] hover:underline" onClick={() => setShowCommissionModal(false)}>
                Mở Xếp hạng CTV ↗
              </Link>
              <button type="button" onClick={() => setShowCommissionModal(false)} className="rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-4 py-2 text-xs font-semibold text-[#1A1612]">
                Đóng
              </button>
            </div>
          }
        >
          {storeKols.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#7D715E]">Chưa ghi nhận doanh số đối tác CTV trong cửa hàng.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="border-b border-[#EAE4D7] text-[#7D715E]">
                  <tr>
                    <th className="py-2 pr-3 font-semibold">Cộng tác viên</th>
                    <th className="py-2 pr-3 font-semibold text-center">Bậc</th>
                    <th className="py-2 pr-3 font-semibold text-center">Đơn</th>
                    <th className="py-2 pr-3 font-semibold text-right">Doanh số</th>
                    <th className="py-2 font-semibold text-right">Thù lao CTV</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAE4D7]/60">
                  {storeKols.map((member: any) => {
                    const collab = member.collaborator;
                    const tierInfo = getTierLabel(collab?.collaboratorProfile?.tier?.name);
                    const revenue = Number(member.stats?.totalRevenue || 0);
                    const comm = Number(member.stats?.accruedCommission ?? member.stats?.totalCommission ?? 0);
                    return (
                      <tr key={member.id}>
                        <td className="py-2.5 pr-3 font-semibold text-[#1A1612]">{collab?.fullName || 'CTV'}</td>
                        <td className="py-2.5 pr-3 text-center"><span className={`inline-block rounded border px-1.5 py-0.5 text-[10px] font-semibold ${tierInfo.color}`}>{tierInfo.label}</span></td>
                        <td className="py-2.5 pr-3 text-center">{member.stats?.totalOrders || 0}</td>
                        <td className="py-2.5 pr-3 text-right">{formatCurrency(revenue)}</td>
                        <td className="py-2.5 text-right font-semibold text-[#895514]">{comm > 0 ? formatCurrency(comm) : 'Theo đơn'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
