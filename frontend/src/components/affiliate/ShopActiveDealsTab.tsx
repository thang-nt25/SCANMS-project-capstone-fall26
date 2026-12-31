import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck, Send, TriangleAlert } from 'lucide-react';
import VndAmountInput from '../wallet/TopUpAmountInput';
import { publicWebsiteUrl } from '@/utils/public-url';
import { handleAvatarImageError, handleProductImageError } from '@/utils/image-fallback.utils';
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  CalendarOff, Layers, FileCheck2, Clock, History, MessageSquare,
  Copy,
  Check,
  Search,
  ChevronLeft, ChevronRight,
  Medal,
  Gem,
  X,
  Loader2,
  ShieldAlert,
  ExternalLink,
  Eye,
  Handshake,
} from 'lucide-react';
import { analyticsService, type ActiveDealPartnerItem } from '../../services/analytics.service';
import { referralLinksService, type ExclusiveDealProposal } from '../../services/referral-links.service';
import { toast } from '../../utils/toast';
import { Modal } from '../ui/Modal';
import './shop-deal-list.css';

const dealStatusStyles = {
  'Chờ duyệt': [Clock, 'bg-[#FFF3D1] text-[#885000]'],
  'Chờ KOL phản hồi': [Clock, 'bg-[#FBF5EB] text-[#795A2D]'],
  'Chờ Admin duyệt': [ShieldAlert, 'bg-[#F1ECFC] text-[#674299]'],
  'Đang áp dụng': [FileCheck2, 'bg-[#EAF2FF] text-[#285689]'],
  'Đã hết hạn': [CalendarOff, 'bg-[#F0F1F3] text-[#535963]'],
  'Đã từ chối': [X, 'bg-[#FDECEC] text-[#B91C1C]'],
  'Đã quyết toán': [FileCheck2, 'bg-[#FBF5EB] text-[#805B27]'],
  'Đã chấm dứt': [ShieldAlert, 'bg-[#FDECEC] text-[#B91C1C]'],
  'Đã rút': [History, 'bg-[#F0F1F3] text-[#535963]'],
  'Đã đóng': [History, 'bg-[#F3EFE6] text-[#655A49]'],
  'Đã lưu lịch sử': [History, 'bg-[#F3EFE6] text-[#655A49]'],
} as const;

const dealCode = (id: string) => 'DL-' + id.slice(0, 8).toUpperCase();

function DealCode({ id }: { id: string }) {
  const code = dealCode(id);
  return <button type="button" title="Sao chép mã Deal" aria-label={`Sao chép mã ${code}`}
    className="inline-flex items-center gap-1 text-[11px] text-[#7D715E] hover:text-[#895514]"
    onClick={async event => {
      event.stopPropagation();
      try {
        await navigator.clipboard.writeText(code);
        toast.success(`Đã sao chép ${code}`);
      } catch { toast.error('Không thể sao chép mã Deal.'); }
    }}>{code}<Copy size={12}/></button>;
}

function DealStatus({ label }: { label: keyof typeof dealStatusStyles }) {
  const [, colors] = dealStatusStyles[label];
  return <span className={`inline-flex w-full max-w-[112px] min-h-7 items-center justify-center gap-1 rounded-[5px]! px-1 py-1 text-[11px] font-semibold leading-tight ${colors}`}>
    <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-current"/>{label}
  </span>;
}

function dealState(item: ExclusiveDealProposal): keyof typeof dealStatusStyles {
  const reason = item.shopResponse?.trim();
  if (reason === 'Withdrawn by participant') return 'Đã rút';
  if (reason?.startsWith('[ĐÃ QUYẾT TOÁN THÀNH CÔNG]')) return 'Đã quyết toán';
  if (reason?.startsWith('[ĐÃ ĐÓNG DEAL / CHẾ TÀI]')) return 'Đã chấm dứt';
  if (item.status === 'REJECTED') return 'Đã từ chối';
  if (item.closedAt || item.referralLink?.status === 'BLOCKED') return 'Đã đóng';
  if (item.status === 'PENDING_ADMIN_APPROVAL') return 'Chờ Admin duyệt';
  if (item.status === 'PENDING') {
    return item.initiatedById || item.initiatorRole === 'SHOP_MANAGER' ? 'Chờ KOL phản hồi' : 'Chờ duyệt';
  }
  if (item.commitmentEndsAt && Date.parse(item.commitmentEndsAt) <= Date.now()) return 'Đã hết hạn';
  return item.isCurrentDeal === false ? 'Đã lưu lịch sử' : 'Đang áp dụng';
}

function statusDate(item: ExclusiveDealProposal) {
  const state = dealState(item);
  if (state === 'Đã hết hạn') return dealDate(item.commitmentEndsAt);
  if (item.closedAt) return dealDate(item.closedAt);
  if (state === 'Đã từ chối' && item.updatedAt) return 'Cập nhật ' + dealDate(item.updatedAt);
  return 'Chưa rõ ngày';
}

function dealDate(value?: string | null) {
  return value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' }) : '—';
}

interface Props {
  onReviewCountChange?: (count: number) => void;
  onSelectKolForChat?: (kolId: string) => void;
}

function SocialIcon({ platform, className = 'w-3.5 h-3.5' }: { platform?: string; className?: string }) {
  const p = (platform || '').toUpperCase();
  if (p === 'TIKTOK') {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="currentColor">
        <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.29 0 .58.04.86.12V9.42a6.34 6.34 0 0 0-.86-.06 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.75a8.28 8.28 0 0 0 4.84 1.55V6.85a4.85 4.85 0 0 1-1.07-.16z" />
      </svg>
    );
  }
  if (p === 'YOUTUBE') {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="currentColor">
        <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.5 12 3.5 12 3.5s-7.505 0-9.377.55a3.016 3.016 0 0 0-2.122 2.136C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.55 9.376.55 9.376.55s7.505 0 9.377-.55a3.016 3.016 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" fill="#DC2626" />
      </svg>
    );
  }
  if (p === 'FACEBOOK') {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="currentColor">
        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z" fill="#1877F2" />
      </svg>
    );
  }
  return <ExternalLink className={className} />;
}

const getTierColor = (tier: string) => {
  const t = (tier || '').toUpperCase();
  if (t.includes('KIM CƯƠNG') || t.includes('DIAMOND')) {
    return 'bg-blue-50 text-blue-700 border-blue-200';
  }
  if (t.includes('VÀNG') || t.includes('GOLD')) {
    return 'bg-[#FBF5EB] text-[#B88E4F] border-[#EEDFC6]';
  }
  if (t.includes('BẠC') || t.includes('SILVER')) {
    return 'bg-slate-100 text-slate-700 border-slate-300';
  }
  return 'bg-[#F3EFE6] text-[#7D715E] border-[#EAE4D7]';
};

const defaultVipTerms = {
  discountPercent: 5,
  minimumOrderAmount: 200000,
  maximumDiscountAmount: 50000,
  usageLimitTotal: 20,
  budgetTotal: 1000000,
  validDays: 30,
};

export default function ShopActiveDealsTab({ onSelectKolForChat, onReviewCountChange }: Props) {

  const [voucherTermsById, setVoucherTermsById] = useState<Record<string, typeof defaultVipTerms>>({});
  const [activeSubTab, setActiveSubTab] = useState<'ALL' | 'ACTIVE' | 'PENDING' | 'HISTORY'>('ALL');

  // Active Deals Data
  const [activeData, setActiveData] = useState<{
    totalPartners: number;
    totalActiveDeals: number;
    averageCommissionRate: number | null;
    deals: ActiveDealPartnerItem[];
  }>({
    totalPartners: 0,
    totalActiveDeals: 0,
    averageCommissionRate: null,
    deals: [],
  });

  // All Proposals from backend (including pending & history)
  const [allProposals, setAllProposals] = useState<ExclusiveDealProposal[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Filters for active view
  const [searchQuery, setSearchQuery] = useState('');
  const [rateFilter, setRateFilter] = useState<string>('ALL');

  // Processing & Terminate states
  const [busyId, setBusyId] = useState<string | null>(null);
  const [selectedDealToTerminate, setSelectedDealToTerminate] = useState<any | null>(null);
  const [terminateReason, setTerminateReason] = useState('KOL không đạt chỉ tiêu đơn hàng/doanh số sau chu kỳ cam kết');
  const [escalateDispute, setEscalateDispute] = useState(false);
  const [submittingTerminate, setSubmittingTerminate] = useState(false);

  const requestVersion = useRef(0);
  const fetchAll = useCallback(async (silent = false) => {
    const version = ++requestVersion.current;
    if (!silent) {
      setLoading(true);
      setLoadError('');
    }
    try {
      const [activeRes, proposalsRes] = await Promise.all([
        analyticsService.getShopActivePartners(true),
        referralLinksService.getShopExclusiveDeals(),
      ]);

      if (version !== requestVersion.current) return;
      setLoadError('');
      setActiveData({
        totalPartners: activeRes.totalPartners || 0,
        totalActiveDeals: activeRes.totalActiveDeals || 0,
        averageCommissionRate: activeRes.totalActiveDeals > 0 && activeRes.averageCommissionRate != null ? Number(activeRes.averageCommissionRate) : null,
        deals: activeRes.deals || [],
      });

      setAllProposals(proposalsRes || []);
    } catch (err) {
      if (silent || version !== requestVersion.current) return;
      setLoadError(err instanceof Error ? err.message : 'Không tải được thỏa thuận. Vui lòng thử lại.');
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    if (loading) return;
    const refresh = () => { if (!document.hidden) void fetchAll(true); };
    const timer = window.setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [fetchAll, loading]);

  const pendingProposals: ExclusiveDealProposal[] = [];
  const historyProposals: ExclusiveDealProposal[] = [];
  const inactiveIds = new Set<string>();
  for (const proposal of allProposals) {
    const state = dealState(proposal);
    if (state === 'Đang áp dụng') continue;
    inactiveIds.add(proposal.id);
    if (state === 'Chờ duyệt' || state === 'Chờ Admin duyệt' || state === 'Chờ KOL phản hồi') pendingProposals.push(proposal);
    else historyProposals.push(proposal);
  }
  const pendingStates = pendingProposals.map(dealState);
  const reviewCount = pendingStates.filter(state => state === 'Chờ duyệt').length;
  const pendingLabel = new Set(pendingStates).size !== 1
    ? 'Đang chờ xử lý'
    : reviewCount > 0 ? 'Chờ shop duyệt' : pendingStates[0];
  useEffect(() => {
    onReviewCountChange?.(reviewCount);
  }, [reviewCount, onReviewCountChange]);

  const currentDeals = activeData.deals.filter(deal => !deal.isExpired && !inactiveIds.has(deal.id));

  const proposalQuery = searchQuery.trim().toLocaleLowerCase('vi');
  const historyRate = (item: ExclusiveDealProposal) => item.approvedCommissionRate ?? item.proposedCommissionRate;
  const matchesSearch = (...values: (string | null | undefined)[]) =>
    !proposalQuery || values.some(value => value?.toLocaleLowerCase('vi').includes(proposalQuery));
  const matchesProposal = (item: ExclusiveDealProposal) => matchesSearch(
    dealCode(item.id), item.collaborator?.fullName, item.collaboratorName,
    item.collaborator?.email, item.product?.title, item.productTitle,
  );
  const [statusFilter, setStatusFilter] = useState('ALL');
  const inTab = (tab: typeof activeSubTab) => activeSubTab === 'ALL' || activeSubTab === tab;
  const pendingRows = inTab('PENDING') ? pendingProposals.filter(matchesProposal) : [];
  const historyRows = inTab('HISTORY') ? historyProposals.filter(matchesProposal) : [];
  const activeRows = inTab('ACTIVE') ? currentDeals.filter(deal => matchesSearch(
    dealCode(deal.id), deal.collaboratorName, deal.collaboratorEmail, deal.productTitle,
  )) : [];
  const statuses = new Set<string>([
    ...pendingRows.map(dealState),
    ...(activeRows.length ? ['Đang áp dụng'] : []),
    ...historyRows.map(dealState),
  ]);
  const selectedStatus = statuses.has(statusFilter) ? statusFilter : 'ALL';
  useEffect(() => {
    if (!loading && !loadError && selectedStatus !== statusFilter) setStatusFilter('ALL');
  }, [loading, loadError, selectedStatus, statusFilter]);
  const matchesStatus = (label: string) => selectedStatus === 'ALL' || selectedStatus === label;
  const pending = pendingRows.filter(item => matchesStatus(dealState(item)));
  const past = historyRows.filter(item => matchesStatus(dealState(item)));
  const active = matchesStatus('Đang áp dụng') ? activeRows : [];
  const tabRates = [
    ...pending.map(item => item.proposedCommissionRate),
    ...active.map(deal => deal.dealCommissionRate),
    ...past.map(historyRate),
  ];
  const counts = new Map<number, number>();
  for (const value of tabRates) {
    const rate = Number(value);
    if (value != null && Number.isFinite(rate)) counts.set(rate, (counts.get(rate) ?? 0) + 1);
  }
  const selectedRate = counts.has(Number(rateFilter)) ? rateFilter : 'ALL';
  useEffect(() => {
    if (!loading && !loadError && selectedRate !== rateFilter) setRateFilter('ALL');
  }, [loading, loadError, selectedRate, rateFilter]);
  const matchesRate = (rate: number) => selectedRate === 'ALL' || Number(selectedRate) === Number(rate);
  const visiblePending = pending.filter(item => matchesRate(item.proposedCommissionRate));
  const visibleHistory = past.filter(item => matchesRate(historyRate(item)));
  const filteredActiveDeals = active.filter(deal => matchesRate(deal.dealCommissionRate));
  const [page, setPage] = useState(1);
  const [selectedHistory, setSelectedHistory] = useState<ExclusiveDealProposal | null>(null);
  const detailKolId = selectedHistory?.collaboratorId || selectedHistory?.collaborator?.id;
  const activeDetail = currentDeals.find(deal => deal.id === selectedHistory?.id);
  const [reviewProposalId, setReviewProposalId] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const detailOptions = (id: string) => ({
    queryKey: ['shop-deal-detail', id] as const,
    queryFn: () => referralLinksService.getExclusiveDealDetails(id),
    staleTime: 15000,
    gcTime: 60000,
    retry: false,
  });
  const warmDeal = (id: string) => {
    const load = () => void queryClient.prefetchQuery(detailOptions(id));
    return { onPointerEnter: load, onFocus: load };
  };
  const review = useQuery({
    ...detailOptions(reviewProposalId ?? ''),
    enabled: !!reviewProposalId,
    refetchInterval: reviewProposalId ? 30000 : false,
  });
  const history = useQuery({
    ...detailOptions(selectedHistory?.id ?? ''),
    enabled: !!selectedHistory,
  });
  const historyDetails = selectedHistory && history.data?.id === selectedHistory.id
    ? { ...selectedHistory, ...history.data } : null;
  const historyDetailError = history.isError;
  useEffect(() => { setPage(1); }, [searchQuery, rateFilter, activeSubTab, selectedStatus]);

  const proposalLock = useRef(false);
  // Handle Approve / Reject Pending
  const handleDecideProposal = async (proposalId: string, approve: boolean) => {
    if (proposalLock.current) return;
    proposalLock.current = true;
    setBusyId(proposalId);
    try {
      if (approve) {
        const terms = voucherTermsById[proposalId] || defaultVipTerms;
        const result = await referralLinksService.approveExclusiveDeal(proposalId, terms);
        toast.success(result?.status === 'PENDING_ADMIN_APPROVAL' ? 'Đã chấp thuận và chuyển Admin phê duyệt.' : 'Đã chấp thuận thỏa thuận độc quyền.');
      } else {
        await referralLinksService.rejectExclusiveDeal(proposalId);
        toast.info('Đã từ chối đề xuất Deal.');
      }
      queryClient.removeQueries({ queryKey: detailOptions(proposalId).queryKey });
      setReviewProposalId(null);
      await fetchAll();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Không thể xử lý đề xuất lúc này.');
    } finally {
      proposalLock.current = false;
      setBusyId(null);
    }
  };

  // Handle Terminate Active Deal
  const handleConfirmTerminate = async () => {
    if (!selectedDealToTerminate || submittingTerminate) return;
    setSubmittingTerminate(true);
    try {
      await referralLinksService.terminateExclusiveDeal(selectedDealToTerminate.id, {
        reason: terminateReason,
        escalateDispute,
      });
      toast.success('Đã đóng deal độc quyền.');
      queryClient.removeQueries({ queryKey: detailOptions(selectedDealToTerminate.id).queryKey });
      setSelectedDealToTerminate(null);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Không thể đóng deal lúc này.');
    } finally {
      setSubmittingTerminate(false);
    }
  };

  const handleReviewTermination = async (deal: any) => {
    setBusyId(deal.id);
    try {
      const progress = await referralLinksService.getDealProgress(deal.id);
      if (!progress.canTerminate) {
        toast.warning('Chưa thể đóng deal: Chưa hết chu kỳ đối soát hoặc đã đạt KPI.');
        return;
      }
      setSelectedDealToTerminate(deal);
    } catch {
      toast.error('Không kiểm tra được tiến độ KPI.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyLink = async (deal: ActiveDealPartnerItem) => {
    if (!deal.referralLink?.shortCode) {
      toast.error('Chưa có mã liên kết tiếp thị');
      return;
    }
    const url = publicWebsiteUrl(`/r/${deal.referralLink.shortCode}`);
    try { await navigator.clipboard.writeText(url); } catch { toast.error('Không thể sao chép link. Vui lòng thử lại.'); return; }
    setCopiedId(deal.id);
    toast.success('Đã sao chép link thỏa thuận độc quyền!');
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Grouped by creator for active deals
  const groupedByCreator = useMemo(() => {
    const map = new Map<string, { creator: ActiveDealPartnerItem; deals: ActiveDealPartnerItem[] }>();
    for (const deal of filteredActiveDeals) {
      const existing = map.get(deal.collaboratorId);
      if (existing) {
        existing.deals.push(deal);
      } else {
        map.set(deal.collaboratorId, {
          creator: deal,
          deals: [deal],
        });
      }
    }
    return Array.from(map.values());
  }, [filteredActiveDeals]);


  const tierBadge = (tier: string) => <span className={`inline-flex h-6 items-center gap-[5px] rounded-full border px-2 text-[11px] font-semibold ${getTierColor(tier)}`}>{/DIAMOND|KIM CƯƠNG/i.test(tier) ? <Gem size={14}/> : <Medal size={14}/>}<span>{tier}</span></span>;
  const showAll = activeSubTab === 'ALL';
  const activeCount = currentDeals.length;
  const total = pendingProposals.length + activeCount + historyProposals.length;
  const dealRow = (deal: ActiveDealPartnerItem, productCount: number, dealCount: number) => {
    const channel = deal.primaryChannel;
    const progress = deal.progress;
    const revenueKpi = Number(deal.targetRevenue ?? progress.targetRevenue ?? 0) > 0;
    const target = revenueKpi ? Number(deal.targetRevenue ?? progress.targetRevenue) : Number(deal.targetOrders ?? progress.targetOrders ?? 0);
    const completed = Number(revenueKpi ? progress.validRevenue ?? 0 : progress.completedOrders ?? 0);

    const end = deal.commitmentEndsAt ? new Date(deal.commitmentEndsAt) : null;
    const daysLeft = end ? Math.ceil((end.getTime() - Date.now()) / 86400000) : 0;
    return <div className="deal-product-row" key={`active-${deal.id}`}>
      <div className="deal-person group relative flex min-w-0 items-center gap-2" tabIndex={0}>
        <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-[6px] bg-[#FBF5EB] font-semibold text-[#895514]">
          {deal.collaboratorAvatar ? <img src={deal.collaboratorAvatar} alt="" onError={handleAvatarImageError} className="size-full object-cover"/> : deal.collaboratorName.charAt(0)}
        </span>
        <div className="min-w-0">
          <strong className="block truncate text-[13px]">{deal.collaboratorName}</strong>
          <DealCode id={deal.id}/>
        </div>
        <div className="absolute top-full left-0 z-30 hidden w-56 rounded-[6px] border border-[#EAE4D7] bg-white p-3 text-xs shadow-md group-hover:grid group-focus-within:grid gap-2">
          <strong className="wrap-anywhere">{deal.collaboratorName}</strong>
          {channel && <span className="flex items-center gap-1 text-xs text-[#7D715E]"><SocialIcon platform={channel.platformName} className="size-3 shrink-0"/><span className="truncate">{channel.channelName || channel.platformName}</span></span>}
          <div>{tierBadge(deal.collaboratorTier)}</div>
          {channel && <span className="wrap-anywhere">{channel.followerCount != null && <> · {channel.followerCount.toLocaleString('vi-VN')} người theo dõi</>}</span>}
          <span>{productCount} sản phẩm · {dealCount} Deal</span>
        </div>
      </div>
      <div className="deal-row-product flex min-w-0 items-center gap-2.5">
        <img src={deal.productImage || '/assets/product-placeholder.svg'} onError={handleProductImageError} alt="" className="size-8 shrink-0 rounded-md border border-[#EAE4D7] bg-white object-contain"/>
        <div className="min-w-0"><strong className="block truncate text-[13px] font-semibold" title={deal.productTitle}>{deal.productTitle || 'Sản phẩm áp dụng'}</strong><span className="mt-0.5 block text-[11px] text-[#7D715E]">{deal.productPrice.toLocaleString('vi-VN')} ₫</span></div>
      </div>
      <div className="deal-row-rate text-right font-semibold tabular-nums text-[#90682F]"><span className="deal-mobile-label">Thù lao </span>{deal.dealCommissionRate}%</div>
      <div className="deal-row-kpi min-w-0 text-right tabular-nums">
        <span className="deal-mobile-label">KPI </span>
        {target > 0 ? <div className="deal-kpi-inline">
          <strong className="text-xs font-semibold">{completed.toLocaleString('vi-VN')}/<wbr/>{target.toLocaleString('vi-VN')} {revenueKpi ? '₫' : 'đơn'}</strong>
        </div> : <strong className="text-xs">Không giới hạn KPI</strong>}
      </div>
      <div className="deal-state-stack"><DealStatus label="Đang áp dụng"/>
        <small title={dealDate(deal.commitmentEndsAt)}>{daysLeft > 0 ? `Còn ${daysLeft} ngày` : dealDate(deal.commitmentEndsAt)}</small>
      </div>
      <div className="deal-row-actions flex">
        <button type="button" className="deal-action-view" {...warmDeal(deal.id)} onClick={() => setSelectedHistory(
          allProposals.find(item => item.id === deal.id) ?? {
            id: deal.id, status: 'APPROVED', productId: deal.productId, storeId: '', conversationId: '',
            createdAt: '', salesCommitment: '', proposedCommissionRate: deal.dealCommissionRate,
            targetRevenue: deal.targetRevenue, targetOrders: deal.targetOrders, commitmentDays: deal.commitmentDays,
            commitmentEndsAt: deal.commitmentEndsAt, product: { id: deal.productId, title: deal.productTitle || 'Sản phẩm', imageUrl: deal.productImage, price: deal.productPrice },
            collaborator: { id: deal.collaboratorId, fullName: deal.collaboratorName, email: deal.collaboratorEmail || '', collaboratorProfile: { avatarUrl: deal.collaboratorAvatar } },
          }
        )}><Eye size={16}/>Chi tiết</button>
      </div>
    </div>;
  };
  const rowHead = <div className="deal-grid-heading">
    <span>Nhà sáng tạo</span><span>Sản phẩm</span><span>Thù lao</span>
    <span>{showAll ? 'KPI' : activeSubTab === 'ACTIVE' ? 'Tiến độ KPI' : 'KPI cam kết'}</span>
    <span>Trạng thái</span>
    <span>Thao tác</span>
  </div>;

  const proposalRow = (item: ExclusiveDealProposal, history: boolean) => {
    const readOnly = history || dealState(item) !== 'Chờ duyệt';
    const name = item.collaborator?.fullName || item.collaboratorName || 'KOL';
    const avatar = item.collaborator?.collaboratorProfile?.avatarUrl;
    const title = item.scopeType === 'STORE_WIDE' ? 'Toàn cửa hàng' : item.product?.title || item.productTitle || 'Sản phẩm trong Deal';
    const duration = item.commitmentDays != null ? `${item.commitmentDays} ngày` : 'Chưa xác định';
    const open = () => readOnly ? setSelectedHistory(item) : setReviewProposalId(item.id);
    return <article key={item.id} className="deal-product-row cursor-pointer text-xs" onClick={open}>
      <div className="deal-person flex min-w-0 items-center gap-2">
        <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-md bg-[#FBF5EB] text-base text-[#895514]">
          {avatar ? <img src={avatar} onError={handleAvatarImageError} alt="" className="size-full object-cover"/> : name.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <strong className="block truncate text-[13px]" title={name}>{name}</strong>
          <DealCode id={item.id}/>
        </div>
      </div>
      <div className="deal-row-product flex min-w-0 items-center gap-2.5">
        <img src={item.product?.imageUrl || '/assets/product-placeholder.svg'} onError={handleProductImageError} alt="" className="shrink-0 border border-[#EAE4D7] bg-white object-contain"/>
        <div className="min-w-0">
          <strong className="block truncate text-[13px] font-semibold" title={title}>{title}</strong>
          {item.product?.price != null && <span className="mt-0.5 block text-[11px] text-[#7D715E]">{Number(item.product.price).toLocaleString('vi-VN')} ₫</span>}
        </div>
      </div>
      <div className="deal-row-rate font-semibold text-[#90682F]"><span className="deal-mobile-label">Thù lao </span>{history ? historyRate(item) : item.proposedCommissionRate}%</div>
      <div className="deal-row-kpi">
        <span className="deal-mobile-label">KPI cam kết </span>
        <strong className="deal-kpi-inline">{item.targetRevenue != null ? `${Number(item.targetRevenue).toLocaleString('vi-VN')} ₫` : item.targetOrders != null ? `${Number(item.targetOrders).toLocaleString('vi-VN')} đơn` : 'Chưa ghi nhận'}</strong>
      </div>
      <div className="deal-state-stack">
        <DealStatus label={dealState(item)}/>
        <small>{history ? statusDate(item) : duration}</small>
      </div>
      <div className="deal-row-actions flex" onClick={event => event.stopPropagation()}>
        {readOnly
          ? <button type="button" className="deal-action-view" {...warmDeal(item.id)} onClick={open}><Eye size={16}/>Chi tiết</button>
          : <button type="button" className="deal-pending-review" {...warmDeal(item.id)} onClick={open}><Check size={16}/>Xét duyệt</button>}
      </div>
    </article>;
  };

  const rows = [
    ...(showAll || activeSubTab === 'PENDING' ? visiblePending.map(item => () => proposalRow(item, false)) : []),
    ...(showAll || activeSubTab === 'ACTIVE' ? groupedByCreator.flatMap(({deals}) => {
      const count = new Set(deals.map(deal => deal.productId)).size;
      return deals.map(deal => () => dealRow(deal, count, deals.length));
    }) : []),
    ...(showAll || activeSubTab === 'HISTORY' ? visibleHistory.map(item => () => proposalRow(item, true)) : []),
  ];
  const pageSize = 10;
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pages);

  return (
    <div className="shop-active-deals animate-in fade-in-50 duration-200">
      {loadError && <div role="alert" className="rounded-xl border border-[#EEDFC6] bg-white p-4 text-sm text-[#DC2626]">
        {loadError} Dữ liệu đang hiển thị có thể chưa được cập nhật.
        <button type="button" disabled={loading} onClick={() => void fetchAll()} className="ml-2 inline-flex min-h-11 items-center font-semibold underline">Thử lại</button>
      </div>}
      <div className="deal-summary">
        {([['ALL','Tất cả',total,Layers],['ACTIVE','Đang áp dụng',activeCount,FileCheck2],['PENDING',pendingLabel,pendingProposals.length,Clock],['HISTORY','Lịch sử',historyProposals.length,History]] as const).map(([key,label,total,Icon])=>
          <button key={key} type="button" aria-pressed={activeSubTab===key} onClick={()=>{setActiveSubTab(key); setStatusFilter('ALL');}}>
            <span>{label}<i className="relative"><Icon size={16} aria-hidden="true"/>
              {key === 'PENDING' && reviewCount > 0 && (
                <b aria-hidden="true" className="absolute -right-1 -top-1 size-2.5 rounded-full bg-[#DC2626] ring-2 ring-white" />
              )}
            </i></span>
            <strong>{loading ? '…' : total}</strong>
          </button>)}
      </div>
      <div className="deal-list-toolbar">
          <h2>{{ALL: 'Tất cả thỏa thuận', ACTIVE: 'Đang áp dụng', PENDING: pendingLabel, HISTORY: 'Lịch sử'}[activeSubTab]}</h2>
          <label className="relative block min-w-0">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#7D715E]" />
            <input
              type="search"
              aria-label="Tìm KOL, sản phẩm, mã Deal"
              placeholder="Tìm KOL, sản phẩm, mã Deal…"
              value={searchQuery}
              onChange={event => setSearchQuery(event.target.value)}
              className="w-full min-w-0 rounded-lg border border-[#EAE4D7] bg-white pl-9 pr-2 text-xs focus:border-[#C59B58] focus:outline-none"
            />
          </label>
          <div className="deal-status-filter">
            <select aria-label="Lọc trạng thái Deal" value={selectedStatus} onChange={event => setStatusFilter(event.target.value)}
              className="flex! items-center justify-between w-full rounded-[5px]! border border-[#EAE4D7] bg-white text-xs text-[#1A1612] focus:border-[#C59B58] focus:outline-none">
              <option value="ALL">Tất cả trạng thái</option>
              {Object.keys(dealStatusStyles).filter(label => statuses.has(label)).map(label =>
                <option key={label} value={label}>{label}</option>)}
            </select>
          </div>
          <div className="deal-rate-filter">
            <select aria-label="Lọc mức thù lao" value={selectedRate} onChange={event => setRateFilter(event.target.value)}
              className="flex! items-center justify-between w-full rounded-[5px]! border border-[#EAE4D7] bg-white text-xs text-[#1A1612] focus:border-[#C59B58] focus:outline-none">
              <option value="ALL">Tất cả mức thù lao ({tabRates.length})</option>
              {Array.from(counts.keys()).sort((a, b) => a - b).map(rate => <option key={rate} value={String(rate)}>{rate.toLocaleString('vi-VN', { maximumFractionDigits: 10 })}% ({counts.get(rate)})</option>)}
            </select>
          </div>
      </div>

      <div>
        <div className={`deal-flat-list deal-${activeSubTab.toLowerCase()}-list`}>
          {rowHead}
          {loading ? <div className="flex justify-center gap-2 py-10 text-xs"><Loader2 size={16} className="animate-spin"/>Đang tải danh sách…</div>
            : rows.length === 0 ? <div className="py-10 text-center text-xs text-[#7D715E]">{loadError ? 'Chưa tải được danh sách.' : 'Chưa có thỏa thuận phù hợp.'}</div>
            : rows.slice((currentPage - 1) * pageSize, currentPage * pageSize).map(renderRow => renderRow())}
          {!loading && pages > 1 && <nav aria-label="Phân trang Deal" className="flex items-center justify-end gap-3 border-t border-[#EAE4D7] px-4 py-3 text-xs text-[#7D715E]">
            <button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} aria-label="Trước" className="grid size-8 place-items-center rounded-none! border border-[#EAE4D7] disabled:opacity-40"><ChevronLeft size={16}/></button>
            <span>{currentPage} / {pages}</span>
            <button type="button" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)} aria-label="Sau" className="grid size-8 place-items-center rounded-none! border border-[#EAE4D7] disabled:opacity-40"><ChevronRight size={16}/></button>
          </nav>}
        </div>
      </div>

              {visiblePending.filter(item => item.id === reviewProposalId).map(item => {
                const terms = voucherTermsById[item.id] || defaultVipTerms;
                const policy = review.data?.id === item.id ? review.data : undefined;
                const rate = Number(item.proposedCommissionRate);
                const limit = Number(policy?.approvalThreshold);
                const ceiling = Number(policy?.maxRate);
                const ready = !!policy && !review.isError && policy.publicCommissionRate != null &&
                  [limit, ceiling, rate, Number(policy.publicCommissionRate)].every(Number.isFinite);
                const escalate = ready && rate > limit;
                const issue = !ready ? '' :
                  policy.status !== 'PENDING' ? 'Đề xuất không còn chờ shop duyệt. Vui lòng tải lại danh sách.' :
                  rate > ceiling ? `Đề xuất ${rate}% vượt trần ${ceiling}%. Hãy trao đổi với KOL để điều chỉnh.` :
                  policy.standardRate != null && rate <= policy.standardRate ? `Thù lao Deal phải cao hơn mức tiêu chuẩn ${policy.standardRate}% của KOL.` :
                  policy.maxVoucherRate != null && Number(terms.discountPercent) > policy.maxVoucherRate ? `Mức giảm voucher không được vượt ${policy.maxVoucherRate}%.` : '';
                const applied = policy?.categoryEffectiveAt && new Date(policy.categoryEffectiveAt);
                return (
                  <div key={item.id}>
                    <Modal isOpen={reviewProposalId === item.id} onClose={() => {if (!busyId) setReviewProposalId(null);}} title="Xét duyệt đề xuất Deal" subtitle="Kiểm tra cam kết và điều kiện voucher độc quyền" icon={<Handshake size={22}/>} maxWidth="4xl" stickyHeader overlayClassName="animate-none! backdrop-blur-none!" className="deal-proposal-review-dialog" bodyClassName="deal-proposal-review-body">
                  <div
                    className="deal-proposal-card space-y-4"
                  >
                    <div className="deal-review-product flex items-center gap-3">
                      <img src={item.product?.imageUrl || '/assets/product-placeholder.svg'} alt="" onError={handleProductImageError}
                        className="size-14 shrink-0 rounded-[5px]! border border-[#EAE4D7] object-contain"/>
                      <div className="min-w-0">
                        <h4 className="text-base font-semibold wrap-anywhere">{item.scopeType === 'STORE_WIDE' ? 'Toàn cửa hàng' : item.product?.title || item.productTitle || 'Sản phẩm'}</h4>
                        <p className="mt-1 text-xs text-[#7D715E]">{item.collaborator?.fullName || item.collaboratorName || 'KOL'}
                          {item.product?.price != null && <> · {Number(item.product.price).toLocaleString('vi-VN')} ₫</>}
                        </p>
                      </div>
                    </div>
                    <div className="deal-review-commitments grid grid-cols-3 divide-x divide-[#EAE4D7] border-y border-[#EAE4D7] bg-[#FBF5EB] py-3 text-xs tabular-nums">
                      <div><span>Thù lao đề xuất</span><strong className="text-[#895514]">{item.proposedCommissionRate}%</strong></div>
                      <div><span>KPI cam kết</span><strong>{item.targetRevenue != null ? `${Number(item.targetRevenue).toLocaleString('vi-VN')} ₫` : item.targetOrders != null ? `${item.targetOrders.toLocaleString('vi-VN')} đơn` : 'Chưa xác định'}</strong></div>
                      <div><span>Thời hạn Deal</span><strong>{item.commitmentDays != null ? `${item.commitmentDays} ngày` : 'Chưa xác định'}</strong></div>
                    </div>
                    <section className="rounded-[6px] border border-[#EEDFC6] p-3 text-xs" aria-live="polite">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck size={18} color="#B88E4F"/>Chính sách thù lao hiện hành</h4>
                        {ready && applied && Number.isFinite(applied.getTime()) && <span className="text-[#7D715E]">Ngành hàng áp dụng từ {applied.toLocaleDateString('vi-VN', {timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',year:'numeric'})}</span>}
                      </div>
                      {ready ? <>
                        <div className="deal-review-commitments mt-2 grid grid-cols-3 divide-x divide-[#EAE4D7] border-t border-[#EAE4D7] pt-2 tabular-nums">
                          <div>Hoa hồng cơ bản<strong>{policy.publicCommissionRate}%</strong></div>
                          <div>Shop tự duyệt<strong>≤ {limit}%</strong></div>
                          <div>Trần hoa hồng<strong>{ceiling}%</strong></div>
                        </div>
                        {(issue || escalate) && <div className={`mt-2 flex items-center gap-2 rounded-[4px] p-2 ${issue ? 'bg-red-50 text-red-700' : 'bg-[#FBF5EB] text-[#895514]'}`}>
                          <TriangleAlert size={16} className="shrink-0"/>{issue || `Đề xuất ${rate}% vượt mức tự duyệt ${limit}%. Cần Admin phê duyệt.`}
                        </div>}
                      </> : review.isPending ? <p className="mt-2">Đang kiểm tra chính sách…</p> :
                        <button type="button" className="mt-2 text-red-700 underline" onClick={() => void review.refetch()}>Chưa tải được chính sách. Thử lại</button>}
                    </section>
                    {item.salesCommitment && <div className="deal-review-terms text-xs leading-relaxed"><span className="mb-1 block text-[11px] text-[#7D715E]">Điều khoản hợp tác</span><p className="whitespace-pre-wrap break-words text-[#1A1612]">{item.salesCommitment}</p></div>}

                    {/* Voucher Terms Config */}
                    <div className="deal-review-voucher border-t border-[#EAE4D7] pt-3 space-y-2">
                      <span className="text-xs font-bold text-[#1A1612] block">
                        Voucher độc quyền
                      </span>

                      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-3 gap-3">
                        <label className="flex flex-col gap-1 text-[11px] text-[#7D715E]">
                          Mức giảm
                          <input
                            type="number" disabled={busyId !== null}
                            min={1}
                            max={20}
                            value={terms.discountPercent === 0 ? '' : (terms.discountPercent ?? '')}
                            onChange={(e) =>
                              setVoucherTermsById((curr) => ({
                                ...curr,
                                [item.id]: { ...terms, discountPercent: e.target.value === '' ? ('' as unknown as number) : Number(e.target.value) },
                              }))
                            }
                            className="w-full min-w-0 rounded-[5px]! border border-[#EAE4D7] bg-white px-3 py-0 text-xs tabular-nums"
                          />
                        </label>

                        <label className="flex flex-col gap-1 text-[11px] text-[#7D715E]">
                          Đơn tối thiểu
                          <VndAmountInput disabled={busyId !== null}
                            value={String(terms.minimumOrderAmount ?? '')}
                            onAmountChange={digits => setVoucherTermsById(curr => ({
                              ...curr,
                              [item.id]: { ...terms, minimumOrderAmount: digits === '' ? ('' as unknown as number) : Number(digits) },
                            }))}
                            className="w-full min-w-0 rounded-[5px]! border border-[#EAE4D7] bg-white px-3 py-0 text-xs tabular-nums"
                          />
                        </label>

                        <label className="flex flex-col gap-1 text-[11px] text-[#7D715E]">
                          Giảm tối đa
                          <VndAmountInput disabled={busyId !== null}
                            value={String(terms.maximumDiscountAmount ?? '')}
                            onAmountChange={digits => setVoucherTermsById(curr => ({
                              ...curr,
                              [item.id]: { ...terms, maximumDiscountAmount: digits === '' ? ('' as unknown as number) : Number(digits) },
                            }))}
                            className="w-full min-w-0 rounded-[5px]! border border-[#EAE4D7] bg-white px-3 py-0 text-xs tabular-nums"
                          />
                        </label>

                        <label className="flex flex-col gap-1 text-[11px] text-[#7D715E]">
                          Lượt dùng
                          <input
                            type="number" disabled={busyId !== null}
                            min={1}
                            value={terms.usageLimitTotal === 0 ? '' : (terms.usageLimitTotal ?? '')}
                            onChange={(e) =>
                              setVoucherTermsById((curr) => ({
                                ...curr,
                                [item.id]: { ...terms, usageLimitTotal: e.target.value === '' ? ('' as unknown as number) : Number(e.target.value) },
                              }))
                            }
                            className="w-full min-w-0 rounded-[5px]! border border-[#EAE4D7] bg-white px-3 py-0 text-xs tabular-nums"
                          />
                        </label>

                        <label className="flex flex-col gap-1 text-[11px] text-[#7D715E]">
                          Ngân sách
                          <VndAmountInput disabled={busyId !== null}
                            value={String(terms.budgetTotal ?? '')}
                            onAmountChange={digits => setVoucherTermsById(curr => ({
                              ...curr,
                              [item.id]: { ...terms, budgetTotal: digits === '' ? ('' as unknown as number) : Number(digits) },
                            }))}
                            className="w-full min-w-0 rounded-[5px]! border border-[#EAE4D7] bg-white px-3 py-0 text-xs tabular-nums"
                          />
                        </label>

                        <label className="flex flex-col gap-1 text-[11px] text-[#7D715E]">
                          Hiệu lực voucher
                          <input
                            type="number" disabled={busyId !== null}
                            min={1}
                            max={365}
                            value={terms.validDays === 0 ? '' : (terms.validDays ?? '')}
                            onChange={(e) =>
                              setVoucherTermsById((curr) => ({
                                ...curr,
                                [item.id]: { ...terms, validDays: e.target.value === '' ? ('' as unknown as number) : Number(e.target.value) },
                              }))
                            }
                            className="w-full min-w-0 rounded-[5px]! border border-[#EAE4D7] bg-white px-3 py-0 text-xs tabular-nums"
                          />
                        </label>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="deal-proposal-actions flex flex-wrap items-center justify-end gap-2 border-t border-[#EAE4D7] pt-3">
                      {onSelectKolForChat && (
                        <button
                          type="button"
                          onClick={() => item.collaboratorId && onSelectKolForChat(item.collaboratorId)}
                          className="mr-auto flex items-center gap-1 px-3 rounded-[5px]! border border-[#EAE4D7] bg-white text-xs font-semibold text-[#655A49] hover:bg-[#FAF8F5]"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          <span>Nhắn tin</span>
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => handleDecideProposal(item.id, false)}
                        className="flex items-center gap-1 px-3 py-1.5 rounded-[5px]! border border-[#EAE4D7] bg-white text-[#DC2626] text-xs font-bold hover:bg-neutral-50 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Từ chối</span>
                      </button>

                      <button
                        type="button"
                        disabled={busyId !== null || !ready || !!issue || review.isFetching}
                        onClick={() => handleDecideProposal(item.id, true)}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-[5px]! bg-[#C59B58] hover:bg-[#B88E4F] text-[#231D15] text-xs font-bold transition shadow-2xs cursor-pointer"
                      >
                        {busyId === item.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : escalate && !issue ? <Send size={15}/> : (
                          <Check className="w-3.5 h-3.5" />
                        )}
                        <span>{busyId === item.id ? 'Đang xử lý…' : issue ? 'Không thể duyệt' : escalate ? 'Chấp thuận & gửi Admin' : 'Phê duyệt'}</span>
                      </button>
                    </div>
                  </div>
                    </Modal>
                  </div>
                );
              })}

      <Modal isOpen={!!selectedHistory} onClose={() => setSelectedHistory(null)} title="Chi tiết thỏa thuận Deal" subtitle="Cam kết hợp tác và ưu đãi độc quyền" icon={<Handshake size={22}/>} maxWidth="3xl" stickyHeader overlayClassName="animate-none! backdrop-blur-none!" className="deal-history-details-dialog" bodyClassName="deal-history-details-body">
        {selectedHistory && <div className="deal-history-details-content">
          <div className="deal-history-details-product"><img src={selectedHistory.product?.imageUrl || '/assets/product-placeholder.svg'} onError={handleProductImageError} alt={selectedHistory.product?.title || 'Sản phẩm'}/><div><h4>{selectedHistory.product?.title || selectedHistory.productTitle || 'Sản phẩm trong Deal'}</h4><p>{selectedHistory.store?.name || 'Sản phẩm trong thỏa thuận'}{selectedHistory.product?.price != null ? ` · ${Number(selectedHistory.product.price).toLocaleString('vi-VN')} ₫` : ''}</p></div><div className="flex-none! min-w-0!"><DealStatus label={activeDetail ? 'Đang áp dụng' : dealState(selectedHistory)}/></div></div>
          <div className="deal-history-details-partner"><span className="deal-history-partner-avatar">{selectedHistory.collaborator?.collaboratorProfile?.avatarUrl ? <img src={selectedHistory.collaborator.collaboratorProfile.avatarUrl} onError={handleAvatarImageError} alt=""/> : (selectedHistory.collaborator?.fullName || selectedHistory.collaboratorName || 'K').charAt(0)}</span><div><small>Đối tác KOL</small><strong>{selectedHistory.collaborator?.fullName || selectedHistory.collaboratorName || 'Chưa ghi nhận'}</strong>{selectedHistory.collaborator?.email && <span>{selectedHistory.collaborator.email}</span>}</div>
          {activeData.deals.filter(deal => deal.isExpired && deal.id === selectedHistory.id && dealState(selectedHistory) === 'Đã hết hạn').map(deal => (
            <button key={deal.id} type="button" className="ml-auto inline-flex items-center gap-1.5 rounded-[5px]! border border-[#EEDFC6] px-3 py-2 text-xs font-semibold text-[#895514] hover:bg-[#FBF5EB]" onClick={() => {
              setSelectedHistory(null);
              void handleReviewTermination(deal);
            }}><ShieldAlert size={15}/>Kiểm tra điều kiện đóng Deal</button>
          ))}
          </div>
          <dl className="deal-history-details-metrics">{[
            ['Thù lao', `${selectedHistory.approvedCommissionRate ?? selectedHistory.proposedCommissionRate}%`],
            ['KPI cam kết', selectedHistory.targetRevenue != null ? `${Number(selectedHistory.targetRevenue).toLocaleString('vi-VN')} ₫` : selectedHistory.targetOrders != null ? `${selectedHistory.targetOrders} đơn` : 'Chưa ghi nhận'],
            ['Thời hạn Deal', selectedHistory.commitmentDays != null ? `${selectedHistory.commitmentDays} ngày` : 'Chưa ghi nhận'],
          ].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          <section className="deal-history-details-section"><h4>Mốc thời gian <small className="font-normal text-[#7D715E]">· Giờ Việt Nam (UTC+7)</small></h4><dl className="deal-history-details-dates">
            {[
              ['Ngày đề xuất', selectedHistory.createdAt], ['Kết thúc cam kết', selectedHistory.commitmentEndsAt], ['Ngày đóng', selectedHistory.closedAt], ['Cập nhật gần nhất', selectedHistory.updatedAt],
            ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'numeric'}) : 'Chưa ghi nhận'}</dd></div>)}
          </dl></section>
          <section className="deal-history-details-section"><h4>Điều khoản hợp tác</h4><p>{(historyDetails || selectedHistory).salesCommitment || 'Chưa ghi nhận điều khoản trong hồ sơ này.'}</p></section>
          {(historyDetails || selectedHistory).shopResponse && <section className="deal-history-details-section"><h4>Phản hồi / Lý do xử lý</h4><p>{(historyDetails || selectedHistory).shopResponse}</p></section>}
          {!historyDetails && !historyDetailError && <p role="status" className="text-xs text-[#7D715E]">Đang tải thông tin voucher…</p>}
          {historyDetailError && <p role="alert" className="text-xs text-[#DC2626]">Chưa tải được chi tiết bổ sung. <button type="button" onClick={() => void history.refetch()} className="underline">Thử lại</button></p>}
          <section className="deal-history-details-section deal-history-details-voucher"><div className="flex flex-wrap items-baseline justify-between gap-2"><h4>Voucher độc quyền</h4><p className="deal-history-voucher-code">{historyDetails?.vipVoucherCode || selectedHistory.vipVoucherCode || selectedHistory.referralLink?.customCouponCode || (historyDetails ? 'Chưa ghi nhận mã voucher' : '')}</p></div>
            <dl className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">{[
              ['Giảm', 'discountPercent', '%'], ['Đơn tối thiểu', 'minimumOrderAmount', ' ₫'], ['Giảm tối đa', 'maximumDiscountAmount', ' ₫'], ['Lượt dùng', 'usageLimitTotal', ''], ['Ngân sách', 'budgetTotal', ' ₫'], ['Hiệu lực voucher', 'validDays', ' ngày'],
            ].map(([label, key, unit]) => <div key={key}><dt className="text-[#7D715E]">{label}</dt><dd className="mt-1 tabular-nums">{historyDetails?.couponTerms?.[key] != null ? `${Number(historyDetails.couponTerms[key]).toLocaleString('vi-VN')}${unit}` : 'Chưa ghi nhận'}</dd></div>)}</dl>
          </section>
          <p className="col-span-full text-sm">Doanh số hợp lệ · <strong>{activeDetail ? (activeDetail.progress.validRevenue ?? 0).toLocaleString('vi-VN') + ' ₫' : selectedHistory.status === 'APPROVED' ? 'Chưa ghi nhận' : 'Không áp dụng'}</strong></p>
          <div className="deal-detail-tools">
            {activeDetail ? <>
              <button type="button" className="deal-close-action" disabled={!!busyId} onClick={() => {
                setSelectedHistory(null);
                void handleReviewTermination(activeDetail);
              }}><ShieldAlert size={16}/>Đóng Deal</button>
              <button type="button" onClick={() => void handleCopyLink(activeDetail)}>
                {copiedId === activeDetail.id ? <Check size={16}/> : <Copy size={16}/>}Sao chép link
              </button>
            </> : <DealCode id={selectedHistory.id}/>}
            {onSelectKolForChat && (activeDetail?.collaboratorId || detailKolId) && <button type="button" onClick={() => {
              setSelectedHistory(null);
              onSelectKolForChat(activeDetail?.collaboratorId || detailKolId!);
            }}><MessageSquare size={16}/>Nhắn tin</button>}
          </div>
        </div>}
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL: TERMINATION CONFIRMATION                                           */}
      {/* ========================================================================= */}
      {selectedDealToTerminate && (
        <div
          className="fixed inset-0 z-[150] flex items-center justify-center bg-[#231D15]/50 p-4 backdrop-blur-xs animate-in fade-in"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !submittingTerminate) setSelectedDealToTerminate(null);
          }}
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#EAE4D7] bg-white shadow-2xl overflow-hidden text-left">
            <div className="flex items-center justify-between gap-4 border-b border-[#EAE4D7] px-5 py-3.5 bg-[#FAF8F5]">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-rose-600" />
                <h3 className="text-sm font-black text-[#1A1612]">Xác Nhận Đóng Deal</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDealToTerminate(null)}
                disabled={submittingTerminate}
                className="rounded-lg p-1 text-[#7D715E] hover:bg-[#F3EFE6] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <div className="rounded-lg border border-[#EAE4D7] bg-[#FAF8F5] p-3 space-y-1">
                <div className="font-bold text-[#1A1612]">
                  {selectedDealToTerminate.productTitle || selectedDealToTerminate.product?.title}
                </div>
                <div className="text-[#7D715E]">
                  KOL: <strong className="text-[#1A1612]">{selectedDealToTerminate.collaboratorName || selectedDealToTerminate.collaborator?.fullName}</strong>
                </div>
              </div>

              <div>
                <label className="font-bold text-[#1A1612] block mb-1">
                  Lý do đóng deal:
                </label>
                <textarea
                  rows={2}
                  value={terminateReason}
                  onChange={(e) => setTerminateReason(e.target.value)}
                  className="w-full rounded-lg border border-[#EAE4D7] bg-white p-2.5 text-xs text-[#1A1612] focus:outline-hidden focus:border-[#C59B58]"
                  placeholder="Nhập lý do..."
                />
              </div>

              <label className="flex items-start gap-2 cursor-pointer bg-[#FAF8F5] p-2.5 rounded-lg border border-[#EAE4D7]">
                <input
                  type="checkbox"
                  checked={escalateDispute}
                  onChange={(e) => setEscalateDispute(e.target.checked)}
                  className="mt-0.5 rounded border-[#EAE4D7] text-[#C59B58] focus:ring-[#C59B58]"
                />
                <span className="text-[11px] text-[#7D715E]">
                  Gửi khiếu nại lên Ban Quản Trị Sàn để thẩm định vi phạm cam kết.
                </span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[#EAE4D7] px-5 py-3 bg-[#FAF8F5]">
              <button
                type="button"
                onClick={() => setSelectedDealToTerminate(null)}
                disabled={submittingTerminate}
                className="px-3 py-1.5 rounded-lg border border-[#EAE4D7] bg-white text-xs font-bold text-[#7D715E] cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={submittingTerminate}
                onClick={handleConfirmTerminate}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold transition shadow-2xs cursor-pointer disabled:opacity-50"
              >
                {submittingTerminate && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Đóng deal</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
