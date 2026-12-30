import { handleAvatarImageError } from '@/utils/image-fallback.utils';
import { useCallback, useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Trophy,
  Crown,
  TrendingUp,
  TrendingDown,
  Minus,
  Award,
  RefreshCw,
  ChevronRight,
  ChevronDown,
  X,
  ArrowUpRight,
  Store,
} from 'lucide-react';
import { leaderboardService } from '../../services/leaderboard.service';
import type {
  LeaderboardFullResponse,
  LeaderboardItem,
  LeaderboardMetric,
  LeaderboardScope,
  LeaderboardTimeRange,
  CreatorHallOfFameProfile,
} from '../../services/leaderboard.service';
import { toast } from '../../utils/toast';
import api from '../../services/api';
import { authService } from '../../services/auth.service';
import { workspaceButton } from '@/components/ui/FeatureWorkspace';
import './leaderboard.css';

function WinnerLaurels() {
  return (
    <svg className="ranking-laurels" viewBox="0 0 148 96" aria-hidden="true">
      {[1, -1].map(side => (
        <g key={side} transform={side === 1 ? undefined : 'translate(148 0) scale(-1 1)'}>
          <path d="M55 91 Q10 75 19 21" stroke="currentColor" fill="none" />
          {[ [19,30,8], [18,41,-5], [19,52,-16], [23,63,-28], [29,73,-40], [38,82,-53], [49,89,-65] ].map(([x,y,angle]) => (
            <path key={y} transform={`translate(${x} ${y}) rotate(${angle})`} fill="currentColor"
              d="M0 0 Q-9 -4 -9 -15 Q-1 -10 0 0 M0 1 Q0 -8 8 -12 Q7 -3 0 1" />
          ))}
        </g>
      ))}
    </svg>
  );
}

export default function LeaderboardPage({ alignToContainer = false, renderHeader }: {
  alignToContainer?: boolean;
  renderHeader?: (controls: React.ReactNode) => React.ReactNode;
} = {}) {
  const [data, setData] = useState<LeaderboardFullResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState('');
  const requestSequence = useRef(0);

  // Filters
  const [metric, setMetric] = useState<LeaderboardMetric>('REVENUE');
  const [timeRange, setTimeRange] = useState<LeaderboardTimeRange>('this_month');
  const [scope, setScope] = useState<LeaderboardScope>('GLOBAL');
  const [stores, setStores] = useState<Array<{ id: string; name: string }>>([]);
  const [storesLoading, setStoresLoading] = useState(false);
  const [selectedStoreId, setSelectedStoreId] = useState('');
  const currentUser = authService.getCurrentUser();
  const isAdmin = currentUser?.role === 'SYSTEM_ADMIN' || currentUser?.role === 'SYSTEM_MANAGER';
  const canChangeScope = isAdmin || currentUser?.role === 'SHOP_MANAGER';

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    setStoresLoading(true);
    api.get('/stores/marketplace', { headers: { 'x-skip-cache': 'true' } }).then((response: any) => {
      const body = response?.data?.data || response?.data || response;
      const list = Array.isArray(body) ? body : Array.isArray(body?.items) ? body.items : [];
      if (!active) return;
      const OFFICIAL_ORDER = [
        'sora skincare',
        'aura activewear',
        'greenbio',
        'lumière',
        'lumiere',
      ];
      const validStores = list
        .filter((store: any) => store?.id && store?.name && !store.name.toLowerCase().includes('fixture'))
        .map((store: any) => ({ id: store.id, name: store.name }))
        .sort((a: any, b: any) => {
          const idxA = OFFICIAL_ORDER.findIndex(n => a.name.toLowerCase().includes(n));
          const idxB = OFFICIAL_ORDER.findIndex(n => b.name.toLowerCase().includes(n));
          if (idxA !== -1 && idxB !== -1) return idxA - idxB;
          if (idxA !== -1) return -1;
          if (idxB !== -1) return 1;
          return a.name.localeCompare(b.name);
        });
      setStores(validStores);
      const defaultStoreId = validStores.find((s: any) => s.name.toLowerCase().includes('sora'))?.id || validStores[0]?.id || '';
      setSelectedStoreId((current) => current || defaultStoreId);
    }).catch((error: any) => {
      if (active) toast.error(error?.message || 'Không tải được danh sách gian hàng.');
    }).finally(() => { if (active) setStoresLoading(false); });
    return () => { active = false; };
  }, [isAdmin]);

  // Creator Modal
  const [selectedCreatorId, setSelectedCreatorId] = useState<string | null>(null);
  const [creatorProfile, setCreatorProfile] = useState<CreatorHallOfFameProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState<boolean>(false);
  const [profileError, setProfileError] = useState('');
  const profileRequest = useRef(0);
  const profileDialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!selectedCreatorId) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; profileDialog.current?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { profileRequest.current += 1; setSelectedCreatorId(null); setCreatorProfile(null); }
      if (event.key !== 'Tab') return;
      const controls = profileDialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], [tabindex="0"]');
      if (!controls?.length) return;
      const first = controls[0], last = controls[controls.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === profileDialog.current)) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', keydown);
    return () => { document.body.style.overflow = overflow; window.removeEventListener('keydown', keydown); previousFocus?.focus(); };
  }, [selectedCreatorId]);

  const fetchLeaderboard = useCallback(async () => {
    const requestId = ++requestSequence.current;
    if (scope === 'STORE' && isAdmin && !selectedStoreId) {
      setLoadError(stores.length ? 'Vui lòng chọn gian hàng để xem bảng xếp hạng.' : 'Chưa có gian hàng khả dụng để lọc.');
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setLoadError('');
      const res = await leaderboardService.getLeaderboard({
        metric,
        timeRange,
        scope,
        ...(scope === 'STORE' && isAdmin ? { storeId: selectedStoreId } : {}),
        limit: 10,
      });
      if (requestId !== requestSequence.current) return;
      setData(res);
    } catch (err: any) {
      if (requestId !== requestSequence.current) return;
      setLoadError(err?.message || 'Không tải được bảng xếp hạng.');
      toast.error(err?.message || 'Không tải được bảng xếp hạng.');
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
    }
  }, [isAdmin, metric, scope, selectedStoreId, stores.length, timeRange]);

  useEffect(() => {
    void fetchLeaderboard();
    return () => { requestSequence.current += 1; };
  }, [fetchLeaderboard]);

  const handleOpenCreatorModal = async (creatorId: string) => {
    const request = ++profileRequest.current;
    try {
      setCreatorProfile(null); setProfileError('');
      setSelectedCreatorId(creatorId);
      setLoadingProfile(true);
      const profile = await leaderboardService.getCreatorProfile(creatorId);
      if (request !== profileRequest.current) return;
      setCreatorProfile(profile);
    } catch (err) {
      if (request === profileRequest.current) setProfileError(err instanceof Error ? err.message : 'Không tải được hồ sơ.');
    } finally {
      if (request === profileRequest.current) setLoadingProfile(false);
    }
  };

  const handleCloseModal = () => {
    profileRequest.current += 1;
    setSelectedCreatorId(null);
    setCreatorProfile(null);
  };

  const formatVND = (val?: number) => {
    if (val === undefined || val === null) return '0 ₫';
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val);
  };

  const formatNumber = (val?: number) => {
    if (val === undefined || val === null) return '0';
    return new Intl.NumberFormat('vi-VN').format(val);
  };

  const metricLabels: Record<LeaderboardMetric, string> = {
    REVENUE: 'Doanh số',
    ORDERS: 'Đơn hàng',
    CONVERSION_RATE: 'Đơn / lượt nhấp',
    COMMISSION: 'Hoa hồng đã duyệt',
  };
  const formatMetricValue = (item?: LeaderboardItem | null) => {
    if (!item) return 'Chưa có dữ liệu';
    switch (metric) {
      case 'ORDERS': return `${formatNumber(item.totalOrders)} đơn`;
      case 'CONVERSION_RATE': return item.totalClicks > 0 && item.totalOrders <= item.totalClicks ? `${formatNumber(item.conversionRate)}%` : '—';
      case 'COMMISSION': return formatVND(item.totalCommission);
      case 'REVENUE':
      default: return formatVND(item.grossRevenue);
    }
  };

  const podium = data?.podium;
  const rankings = data?.rankings || [];
  const allTop = [...new Map([podium?.rank1, podium?.rank2, podium?.rank3, ...rankings]
    .filter((item): item is LeaderboardItem => Boolean(item)).map(item => [item.collaboratorId, item])).values()];
  const myRank = data?.myRankStatus;

  const timeOptions: { value: LeaderboardTimeRange; label: string }[] = [
    { value: 'this_month', label: 'Tháng này' },
    { value: 'last_month', label: 'Tháng trước' },
    { value: 'this_quarter', label: 'Quý này' },
    { value: 'all_time', label: 'Toàn thời gian' },
  ];
  const podiumEntries = [
    { slot: 2, creator: podium?.rank2 },
    { slot: 1, creator: podium?.rank1 },
    { slot: 3, creator: podium?.rank3 },
  ].filter((entry): entry is { slot: number; creator: LeaderboardItem } => Boolean(entry.creator));
  const scopeLabel = scope === 'GLOBAL' ? 'Toàn hệ thống' : isAdmin
    ? (stores.find(store => store.id === selectedStoreId)?.name || 'Gian hàng')
    : 'Gian hàng của bạn';

  const summary = (
      <section className={renderHeader ? 'ranking-header-stats' : 'ranking-summary'} aria-label="Tổng quan xếp hạng" aria-busy={loading}>
        {!renderHeader && <div className="ranking-heading">
          <Trophy size={34} aria-hidden="true" />
          <div>
            <h2>Bảng vinh danh đối tác</h2>
            <span>{loading ? 'Đang tải…' : loadError ? scopeLabel : [data?.periodLabel, scopeLabel].filter(Boolean).join(' · ')}</span>
          </div>
        </div>}
        <div>
          <span>{renderHeader && <Award size={15} aria-hidden="true" />}CTV được xếp hạng</span>
          <strong>{!loading && !loadError && data ? formatNumber(data.totalParticipants) : '—'}</strong>
        </div>
        <div>
          <span>{renderHeader && <TrendingUp size={15} aria-hidden="true" />}Doanh số nhóm dẫn đầu</span>
          <strong>{!loading && !loadError && data ? formatVND(allTop.reduce((sum, item) => sum + item.grossRevenue, 0)) : '—'}</strong>
        </div>
      </section>
  );

  const content = (
    <div className={`creator-leaderboard-page flex flex-col gap-3.5 w-full min-w-0 text-[#1A1612] ${alignToContainer ? 'p-0 pb-1 gap-3' : 'p-4 sm:p-5'}`}>
      {!renderHeader && summary}
      <section className="leaderboard-controls p-3.5 sm:p-4 min-w-0 overflow-x-auto border border-[#EAE4D7] rounded-[15px] bg-white" data-scope-filter={canChangeScope} aria-label="Bộ lọc bảng vinh danh">
        <div className={`leaderboard-filter-row grid min-w-[780px] items-center gap-2.5 ${canChangeScope ? 'grid-cols-6' : 'grid-cols-5'}`}>
          <div className="contents">
            <div className="contents" role="group" aria-label="Khoảng thời gian xếp hạng">
              {timeOptions.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={timeRange === option.value}
                  onClick={() => setTimeRange(option.value)}
                  className={`flex items-center justify-center gap-1.5 min-h-11 px-2 py-2 rounded-lg text-xs transition-all cursor-pointer ${
                    timeRange === option.value
                      ? 'bg-[#FBF5EB] border border-[#EEDFC6] text-[#8F682E] font-semibold'
                      : 'bg-white border border-[#EAE4D7] text-[#7D715E] hover:bg-[#FAF8F5] hover:text-[#1A1612]'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          <div className="contents">

            {/* Select Metric */}
            <div className="relative w-full min-w-0">
              <select
                id="lb-metric-select" title="Đơn đã giao/hoàn tất trong kỳ / lượt nhấp hợp lệ trong kỳ × 100. Hai tập ghi nhận khác nhau; có thể vượt 100%."
                aria-label="Tiêu chí xếp hạng"
                value={metric}
                onChange={(event) => setMetric(event.target.value as LeaderboardMetric)}
                className="flex w-full h-11 items-center justify-center rounded-xl border border-[#EAE4D7] bg-white px-8 text-center [text-align-last:center] text-xs font-semibold text-[#1A1612] appearance-none [&::picker-icon]:hidden focus:outline-none focus:border-[#C59B58] focus:ring-1 focus:ring-[#C59B58] transition-all cursor-pointer hover:border-[#C59B58]"
              >
                {Object.entries(metricLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#7D715E]"
              />
            </div>

            {/* Select Scope */}
            {canChangeScope && (
              <>
                <div className="relative w-full min-w-0">
                  <select
                    aria-label="Phạm vi xếp hạng"
                    value={scope}
                    onChange={(event) => setScope(event.target.value as LeaderboardScope)}
                    className="flex w-full h-11 items-center justify-center rounded-xl border border-[#EAE4D7] bg-white px-8 text-center [text-align-last:center] text-xs font-semibold text-[#1A1612] appearance-none [&::picker-icon]:hidden focus:outline-none focus:border-[#C59B58] focus:ring-1 focus:ring-[#C59B58] transition-all cursor-pointer hover:border-[#C59B58]"
                  >
                    <option value="GLOBAL">Toàn hệ thống</option>
                    <option value="STORE">{isAdmin ? 'Theo gian hàng' : 'Gian hàng của tôi'}</option>
                  </select>
                  <ChevronDown
                    aria-hidden="true"
                    className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#7D715E]"
                  />
                </div>

                {/* Select Specific Store when scope is STORE */}
                {scope === 'STORE' && isAdmin && (
                  <div className="relative col-span-full w-full max-w-[320px] min-w-0 animate-in fade-in duration-150">
                    <Store
                      aria-hidden="true"
                      className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#B88E4F]"
                    />
                    <select
                      aria-label="Chọn gian hàng để xếp hạng"
                      value={selectedStoreId}
                      onChange={(event) => setSelectedStoreId(event.target.value)}
                      disabled={!stores.length}
                      className="w-full h-9 rounded-xl border border-[#EEDFC6] bg-[#FDFBF7] pl-8.5 pr-8 text-xs font-semibold text-[#1A1612] appearance-none focus:outline-none focus:border-[#C59B58] focus:ring-1 focus:ring-[#C59B58] transition-all cursor-pointer shadow-2xs hover:border-[#C59B58] disabled:opacity-60 disabled:cursor-not-allowed"
                    >
                      {stores.length ? (
                        stores.map((store) => (
                          <option key={store.id} value={store.id}>
                            {store.name}
                          </option>
                        ))
                      ) : (
                        <option value="">{storesLoading ? 'Đang tải gian hàng…' : 'Không có gian hàng'}</option>
                      )}
                    </select>
                    <ChevronDown
                      aria-hidden="true"
                      className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#7D715E]"
                    />
                  </div>
                )}
              </>
            )}
          </div>
        </div>
        {loading && <span className="sr-only" role="status" aria-live="polite">Đang cập nhật bảng xếp hạng…</span>}
      </section>

      {!loading && !loadError && myRank && (
        <section className="leaderboard-my-rank leaderboard-my-rank-compact" aria-label="Vị trí của bạn trên bảng xếp hạng">
          <div className="flex items-center gap-3 min-w-0">
            <span className="leaderboard-rank-badge">{myRank.myRank === null ? <Award aria-hidden="true" size={17} /> : `#${myRank.myRank}`}</span>
            <div>
              <div className="flex items-center flex-wrap gap-2"><h2 className="m-0 text-[13px] font-semibold text-[#1A1612]">{myRank.myRank === null ? 'Chưa được xếp hạng' : 'Hạng của bạn'}</h2>
                {metric === 'REVENUE' && myRank.rankDelta > 0 && <span className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#B88E4F]"><TrendingUp aria-hidden="true" className="w-3.5 h-3.5" /> Tăng {myRank.rankDelta} bậc</span>}
              </div>
              <p className="m-0 mt-0.5 text-[11px] text-[#7D715E]">{metricLabels[metric]}</p>
            </div>
          </div>
          <strong className="leaderboard-personal-value">{metric === 'REVENUE' ? formatVND(myRank.myRevenue) : metric === 'ORDERS' ? `${formatNumber(myRank.myOrders)} đơn` : metric === 'CONVERSION_RATE' ? `${formatNumber(myRank.myConversionRate)}%` : formatVND(myRank.myCommission)}</strong>
          {metric === 'REVENUE' && myRank.myRank !== null && myRank.myRank > 10 && <div className="flex flex-col gap-0.5 text-right"><span className="text-[11px] text-[#7D715E]">Chênh lệch doanh số với nhóm 10 dẫn đầu</span><strong className="text-xs font-semibold text-[#1A1612]">{formatVND(myRank.gapToTop10Revenue)}</strong></div>}
        </section>
      )}


      {loadError && <div role="alert" className="p-3 sm:px-4 border border-[#EEDFC6] rounded-xl bg-white text-xs sm:text-sm text-[#DC2626]">{loadError}</div>}

      {loading ? (
        <div className="p-8 text-center text-xs sm:text-sm text-[#7D715E] border border-[#EAE4D7] rounded-[15px] bg-white" role="status">
          Đang tải bảng vinh danh…
        </div>
      ) : loadError ? null : !podiumEntries.length ? (
        <div className="p-8 text-center text-xs sm:text-sm text-[#7D715E] border border-[#EAE4D7] rounded-[15px] bg-white space-y-2">
          <Trophy aria-hidden="true" className="w-7 h-7 mx-auto text-[#B88E4F]" />
          <h2 className="text-base font-semibold text-[#1A1612]">Chưa có cộng tác viên đủ điều kiện vinh danh</h2>
          <p className="max-w-md mx-auto">Kỳ này chưa có kết quả theo tiêu chí {metricLabels[metric].toLowerCase()}. Chọn khoảng thời gian khác để xem thành tích.</p>
          {timeRange === 'this_month' && (
            <button
              type="button"
              className="inline-flex items-center gap-1 px-3 py-1.5 border border-[#EEDFC6] rounded-lg bg-[#FBF5EB] text-xs font-semibold text-[#1A1612] hover:bg-[#F3EFE6]"
              onClick={() => setTimeRange('last_month')}
            >
              Xem tháng trước<ArrowUpRight aria-hidden="true" className="w-3.5 h-3.5 text-[#B88E4F]" />
            </button>
          )}
        </div>
      ) : (
        <div className="ranking-podium" aria-label="Các đối tác dẫn đầu">
          {podiumEntries.map(({ slot, creator }) => {
            const handle = creator.primaryChannelHandle?.replace(/^@+/, '');
            const tier = creator.tierName?.replace(/\s*\((Bronze|Silver|Gold|Diamond)\)$/i, '');
            return (
              <article key={creator.collaboratorId} data-podium-rank={slot} data-current={creator.isCurrentUser || undefined}>
                <span className="ranking-medal" aria-label={`Hạng ${slot}`}>{slot}</span>
                <span className="ranking-tier">{tier && !/^(Bậc|Chưa)/i.test(tier) && 'Bậc '}{tier}</span>
                <button type="button" className="ranking-profile"
                  aria-label={`Xem hồ sơ ${creator.fullName}`}
                  onClick={() => handleOpenCreatorModal(creator.collaboratorId)}>
                  <span className="ranking-portrait" aria-hidden="true">
                    {slot === 1 && <><WinnerLaurels /><Crown size={24} fill="currentColor" /></>}
                    <span className="ranking-avatar">
                      {creator.fullName?.trim().charAt(0).toUpperCase() || slot}
                      {creator.avatarUrl && <img key={creator.avatarUrl} src={creator.avatarUrl} alt=""
                        onError={event => { event.currentTarget.hidden = true; }} />}
                    </span>
                  </span>
                  <strong title={creator.fullName}>{creator.fullName}</strong>
                  <span className="ranking-handle">{[creator.isCurrentUser && 'Bạn', handle && '@' + handle].filter(Boolean).join(' · ')}</span>
                </button>
                <div className="ranking-score">{metricLabels[metric]}<strong>{formatMetricValue(creator)}</strong></div>
                <div className="ranking-stats">
                  <div>Đơn hàng<strong>{formatNumber(creator.totalOrders)}</strong></div>
                  <div>Lượt nhấp<strong>{formatNumber(creator.totalClicks)}</strong></div>
                  <div title="Đơn đã giao/hoàn tất chia lượt nhấp hợp lệ trong kỳ, có thể vượt 100%.">
                    Đơn / lượt nhấp<strong title={creator.totalOrders > creator.totalClicks ? 'Có đơn đặt qua mã ưu đãi hoặc trực tiếp không qua lượt nhấp liên kết' : undefined}>{creator.totalClicks > 0 && creator.totalOrders <= creator.totalClicks ? formatNumber(creator.conversionRate) + '%' : '—'}</strong>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {(loading || loadError || rankings.length > 0) && <section className="leaderboard-ranking-table border border-[#EAE4D7] rounded-[15px] bg-white overflow-hidden" aria-label="Bảng xếp hạng cộng tác viên">
        <div className="overflow-x-auto" role="region" aria-label="Danh sách cộng tác viên tiếp theo" tabIndex={0}>
          <table className="w-full min-w-[900px] border-collapse text-xs text-[#7D715E] text-left">
            <thead className="bg-[#FAF8F5]"><tr>
              <th scope="col" className="text-center px-3.5 py-3 border-t border-[#EAE4D7] font-medium text-[11px] whitespace-nowrap">Hạng</th><th scope="col" className="px-3.5 py-3 border-t border-[#EAE4D7] font-medium text-[11px] whitespace-nowrap">Đối tác</th><th scope="col" className="px-3.5 py-3 border-t border-[#EAE4D7] font-medium text-[11px] whitespace-nowrap">Cấp bậc</th>
              <th scope="col" className="text-right px-3.5 py-3 border-t border-[#EAE4D7] font-medium text-[11px] whitespace-nowrap">Lượt nhấp</th><th scope="col" className={`text-right px-3.5 py-3 border-t border-[#EAE4D7] font-medium text-[11px] whitespace-nowrap ${metric === 'ORDERS' ? 'bg-[#FBF5EB] text-[#1A1612] font-semibold' : ''}`}>Đơn hàng</th>
              <th scope="col" className={`text-right px-3.5 py-3 border-t border-[#EAE4D7] font-medium text-[11px] whitespace-nowrap ${metric === 'CONVERSION_RATE' ? 'bg-[#FBF5EB] text-[#1A1612] font-semibold' : ''}`}>Đơn / lượt nhấp</th>
              <th scope="col" className={`text-right px-3.5 py-3 border-t border-[#EAE4D7] font-medium text-[11px] whitespace-nowrap ${metric === 'REVENUE' ? 'bg-[#FBF5EB] text-[#1A1612] font-semibold' : ''}`}>Doanh số</th>
              <th scope="col" className={`text-right px-3.5 py-3 border-t border-[#EAE4D7] font-medium text-[11px] whitespace-nowrap ${metric === 'COMMISSION' ? 'bg-[#FBF5EB] text-[#1A1612] font-semibold' : ''}`}>Hoa hồng đã duyệt</th><th scope="col" className="text-center px-3.5 py-3 border-t border-[#EAE4D7] font-medium text-[11px] whitespace-nowrap">Hồ sơ</th>
            </tr></thead>
            <tbody>
              {loading || loadError || !rankings.length ? <tr><td colSpan={9} className="py-8 px-4 text-center text-xs sm:text-sm text-[#7D715E]">{loading ? 'Đang tải danh sách CTV…' : loadError ? 'Chưa tải được danh sách. Vui lòng tải lại trang.' : 'Chưa có cộng tác viên được xếp hạng.'}</td></tr> : rankings.map(item => (
                <tr key={item.collaboratorId} className={`hover:bg-[#FDFBF7] transition-colors ${item.isCurrentUser ? 'bg-[#FDFAF4]' : ''}`}>
                  <td className="text-center px-3.5 py-3 border-t border-[#EAE4D7]">
                    <div className="inline-flex items-center justify-center gap-1.5"><strong className="text-xs sm:text-[13px] font-semibold text-[#1A1612]">#{item.rank < 10 ? `0${item.rank}` : item.rank}</strong>
                      {metric === 'REVENUE' && (item.rankDelta > 0
                        ? <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#B88E4F]" title={`Tăng ${item.rankDelta} bậc`}><TrendingUp aria-hidden="true" className="w-3 h-3" />{item.rankDelta}</span>
                        : item.rankDelta < 0 ? <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#DC2626]" title={`Giảm ${Math.abs(item.rankDelta)} bậc`}><TrendingDown aria-hidden="true" className="w-3 h-3" />{Math.abs(item.rankDelta)}</span>
                        : <Minus className="w-3 h-3 text-[#7D715E]" aria-label="Không đổi hạng" />)}
                    </div>
                  </td>
                  <td className="px-3.5 py-3 border-t border-[#EAE4D7]"><div className="flex items-center gap-2.5 max-w-[245px]">
                    <span className="relative grid place-items-center w-8 h-8 rounded-full overflow-hidden shrink-0 bg-[#FAF8F5] border border-[#EAE4D7] text-[#B88E4F] text-xs font-semibold" aria-hidden="true">{item.fullName?.charAt(0) || 'K'}{item.avatarUrl && <img src={item.avatarUrl} alt="" className="absolute inset-0 w-full h-full object-cover" onError={event => { event.currentTarget.style.display = 'none'; }} />}</span>
                    <div className="min-w-0"><div className="flex items-center flex-wrap gap-1"><strong className="text-xs font-semibold text-[#1A1612] truncate">{item.fullName}</strong>{item.isCurrentUser && <span className="inline-flex items-center px-1.5 py-0.5 border border-[#EEDFC6] rounded bg-[#FBF5EB] text-[#B88E4F] text-[10px] font-semibold">Bạn</span>}</div><p className="m-0 mt-0.5 text-[11px] text-[#7D715E] truncate" title={item.primaryChannelHandle || undefined}>{item.primaryChannelHandle ? item.primaryChannelHandle.replace(/^@+/, '@') : 'Chưa cập nhật kênh'}</p></div>
                  </div></td>
                  <td className="px-3.5 py-3 border-t border-[#EAE4D7]"><span className="inline-flex items-center px-2 py-0.5 border border-[#EAE4D7] rounded-md bg-white text-[11px] font-medium text-[#7D715E]">{item.tierName}</span></td>
                  <td className="text-right px-3.5 py-3 border-t border-[#EAE4D7] tabular-nums whitespace-nowrap">{formatNumber(item.totalClicks)}</td>
                  <td className={`text-right px-3.5 py-3 border-t border-[#EAE4D7] tabular-nums whitespace-nowrap ${metric === 'ORDERS' ? 'bg-[#FBF5EB] text-[#1A1612] font-semibold' : ''}`}>{formatNumber(item.totalOrders)} đơn</td>
                  <td title={item.totalOrders > item.totalClicks ? 'Có đơn đặt qua mã ưu đãi hoặc trực tiếp không qua lượt nhấp liên kết' : undefined} className={`text-right px-3.5 py-3 border-t border-[#EAE4D7] tabular-nums whitespace-nowrap ${metric === 'CONVERSION_RATE' ? 'bg-[#FBF5EB] text-[#1A1612] font-semibold' : ''}`}>{item.totalClicks > 0 && item.totalOrders <= item.totalClicks ? `${formatNumber(item.conversionRate)}%` : '—'}</td>
                  <td className={`text-right px-3.5 py-3 border-t border-[#EAE4D7] tabular-nums whitespace-nowrap ${metric === 'REVENUE' ? 'bg-[#FBF5EB] text-[#1A1612] font-semibold' : ''}`}>{formatVND(item.grossRevenue)}</td>
                  <td className={`text-right px-3.5 py-3 border-t border-[#EAE4D7] tabular-nums whitespace-nowrap ${metric === 'COMMISSION' ? 'bg-[#FBF5EB] text-[#1A1612] font-semibold' : ''}`}>{formatVND(item.totalCommission)}</td>
                  <td className="text-center px-3.5 py-3 border-t border-[#EAE4D7]"><button className="inline-flex items-center justify-center gap-1 px-2.5 py-1 border border-[#EAE4D7] rounded-md bg-white text-[#7D715E] text-xs hover:bg-[#FBF5EB] hover:text-[#1A1612] transition-colors cursor-pointer" onClick={() => handleOpenCreatorModal(item.collaboratorId)}>Xem <ChevronRight aria-hidden="true" className="w-3.5 h-3.5" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>}

      {/* ─── 5. MODAL HỒ SƠ VINH DANH CREATOR (CREATOR HALL OF FAME) ─────── */}
      {selectedCreatorId && createPortal(
        <div role="dialog" aria-modal="true" aria-labelledby="creator-hall-profile-title" className="creator-hall-overlay fixed inset-0 z-50 flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div ref={profileDialog} tabIndex={-1} className="creator-hall-modal bg-white border border-[#EAE4D7] rounded-2xl max-w-2xl w-full p-5 sm:p-6 space-y-5 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[#EAE4D7] pb-4">
              <div className="flex items-center space-x-2">
                <Trophy className="w-6 h-6 text-[#8F682E]" />
                <h3 id="creator-hall-profile-title" className="text-lg font-bold text-[#1A1612]">Hồ sơ vinh danh CTV</h3>
              </div>
              <button
                onClick={handleCloseModal}
                aria-label="Đóng hồ sơ CTV"
                className="p-1.5 rounded-xl text-[#7D715E] hover:text-[#1A1612] hover:bg-[#F3EFE6] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {profileError ? <div role="alert" className="py-8 text-center text-xs text-[#DC2626]">{profileError}<button className={`${workspaceButton} ml-2`} onClick={() => void handleOpenCreatorModal(selectedCreatorId)}>Thử lại</button></div> : loadingProfile || !creatorProfile ? (
              <div className="py-12 text-center text-[#7D715E] space-y-2">
                <RefreshCw className="w-6 h-6 animate-spin mx-auto text-[#8F682E]" />
                <p className="text-xs">Đang tải hồ sơ thành tích...</p>
              </div>
            ) : (
              <div className="space-y-6">
                {/* Creator Header Info */}
                <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 text-center sm:text-left">
                  <div className="w-20 h-20 rounded-full bg-[#FBF5EB] border border-[#EEDFC6] p-1 flex-shrink-0 shadow-lg">
                    <div className="w-full h-full rounded-full bg-white flex items-center justify-center text-2xl font-bold text-[#8F682E] overflow-hidden">
                      {creatorProfile.avatarUrl ? (
                        <img src={creatorProfile.avatarUrl} onError={handleAvatarImageError} alt={creatorProfile.fullName} className="w-full h-full object-cover" />
                      ) : (
                        creatorProfile.fullName?.charAt(0)
                      )}
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                      <h4 className="text-xl font-extrabold text-[#1A1612]">{creatorProfile.fullName}</h4>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#FBF5EB] text-[#8F682E] border border-[#EEDFC6]">
                        {creatorProfile.tierName}
                      </span>
                    </div>
                    <p className="text-xs text-[#7D715E]">{creatorProfile.bio}</p>
                    <p className="text-xs text-[#7D715E]">{creatorProfile.email}</p>
                  </div>
                </div>

                {/* Lifetime Stats */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 bg-[#FAF8F5] rounded-2xl border border-[#EAE4D7] text-center">
                    <span className="text-[11px] text-[#7D715E]">Tổng Đơn Hàng</span>
                    <div className="text-base font-bold text-[#1A1612]">{formatNumber(creatorProfile.lifetimeStats.totalOrders)}</div>
                  </div>
                  <div className="p-3 bg-[#FAF8F5] rounded-2xl border border-[#EAE4D7] text-center">
                    <span className="text-[11px] text-[#7D715E]">Tổng Doanh Thu</span>
                    <div className="text-base font-bold text-[#8F682E]">{formatVND(creatorProfile.lifetimeStats.totalRevenue)}</div>
                  </div>
                  <div className="p-3 bg-[#FAF8F5] rounded-2xl border border-[#EAE4D7] text-center">
                    <span className="text-[11px] text-[#7D715E]">Tổng Hoa Hồng</span>
                    <div className="text-base font-bold text-[#8F682E]">{formatVND(creatorProfile.lifetimeStats.totalCommission)}</div>
                  </div>
                  <div className="p-3 bg-[#FAF8F5] rounded-2xl border border-[#EAE4D7] text-center">
                    <span className="text-[11px] text-[#7D715E]">Mẫu Thử Đã Nhận</span>
                    <div className="text-base font-bold text-[#1A1612]">{creatorProfile.lifetimeStats.totalSamplesReceived} mẫu</div>
                  </div>
                </div>

                {/* Badges */}
                {creatorProfile.badges.length > 0 && <div className="space-y-2">
                  <h5 className="text-xs font-bold text-[#7D715E] uppercase tracking-wider">Huy Hiệu Danh Dự</h5>
                  <div className="flex flex-wrap gap-2">
                    {creatorProfile.badges.map((b) => (
                      <span
                        key={b.id}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#FBF5EB] text-[#8F682E] border border-[#EEDFC6] flex items-center space-x-1.5"
                      >
                        <Award className="w-3.5 h-3.5 text-[#8F682E]" />
                        <span>{b.name}</span>
                      </span>
                    ))}
                  </div>
                </div>}

                {/* Social Channels */}
                {creatorProfile.socialChannels.length > 0 && (
                  <div className="space-y-2">
                    <h5 className="text-xs font-bold text-[#7D715E] uppercase tracking-wider">Kênh Mạng Xã Hội</h5>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {creatorProfile.socialChannels.map((s, idx) => (
                        <div key={idx} className="p-2.5 bg-[#FAF8F5] rounded-xl border border-[#EAE4D7] flex items-center justify-between text-xs">
                          <div>
                            <span className="font-bold text-[#1A1612]">{s.platform}</span>
                            <p className="text-[#7D715E] text-[11px]">{s.channelName ? `@${s.channelName}` : 'Chưa đặt tên'}</p>
                          </div>
                          <span className="text-[#7D715E] font-medium">{formatNumber(s.followerCount)} theo dõi</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Actions */}
                <div className="flex justify-end gap-3 pt-4 border-t border-[#EAE4D7]">
                  <button
                    onClick={handleCloseModal}
                    className="px-4 py-2 bg-[#F3EFE6] hover:bg-[#F3EFE6] text-[#7D715E] text-xs font-semibold rounded-xl transition-colors"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>,
        document.body,
      )}
    </div>
  );

  return renderHeader ? <>{renderHeader(summary)}{content}</> : content;
}
