import { downloadReport } from '../../utils/report-export';
import { createPortal } from 'react-dom';
import VndAmountInput from '../wallet/TopUpAmountInput';
import { useCommissionPolicy } from '../../services/commission-policy.service';
import { publicWebsiteUrl } from '@/utils/public-url';
import { handleAvatarImageError, handleProductImageError } from '@/utils/image-fallback.utils';
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Download, CalendarOff, Target, Layers, FileCheck2, Clock, History, MessageSquare,
  Copy,
  Check,
  Search,
  MoreHorizontal,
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
  'Chờ Quản trị duyệt': [ShieldAlert, 'bg-[#F1ECFC] text-[#674299]'],
  'Đang áp dụng': [FileCheck2, 'bg-[#EAF2FF] text-[#285689]'],
  'Đã hết hạn': [CalendarOff, 'bg-[#F0F1F3] text-[#535963]'],
  'Đã từ chối': [X, 'bg-[#FDECEC] text-[#B91C1C]'],
  'Đã đóng': [History, 'bg-[#F3EFE6] text-[#655A49]'],
  'Đã thay thế': [History, 'bg-[#F3EFE6] text-[#655A49]'],
  'Đã lưu lịch sử': [History, 'bg-[#F3EFE6] text-[#655A49]'],
} as const;

function DealStatus({ label }: { label: keyof typeof dealStatusStyles }) {
  const [Icon, colors] = dealStatusStyles[label];
  return <span className={`inline-flex w-full max-w-[134px] min-h-7 items-center justify-center gap-1 rounded-[5px]! px-1.5 py-1 text-[11px] font-semibold leading-tight ${colors}`}>
    <Icon size={13} aria-hidden="true" className="shrink-0"/>{label}
  </span>;
}

function historyDealState(item: ExclusiveDealProposal) {
  if (item.status === 'PENDING_ADMIN_APPROVAL') return 'Chờ Quản trị duyệt';
  if (item.status === 'REJECTED') return 'Đã từ chối';
  if (item.closedAt || item.shopResponse?.startsWith('[ĐÃ ĐÓNG DEAL / CHẾ TÀI]') || item.referralLink?.status === 'BLOCKED') return 'Đã đóng';
  if (item.commitmentEndsAt && Date.parse(item.commitmentEndsAt) <= Date.now()) return 'Đã hết hạn';
  if (item.isCurrentDeal === false) return 'Đã thay thế';
  return 'Đã lưu lịch sử';
}
function dealDate(value?: string | null) {
  return value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '—';
}

interface Props {
  actions?: HTMLElement | null;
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

export default function ShopActiveDealsTab({ onSelectKolForChat, actions }: Props) {
  const { data: commissionPolicy } = useCommissionPolicy();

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
  const [detailActiveDeal, setDetailActiveDeal] = useState<ActiveDealPartnerItem | null>(null);
  const [terminateReason, setTerminateReason] = useState('CTV không đạt chỉ tiêu đơn hàng/doanh số sau chu kỳ cam kết');
  const [escalateDispute, setEscalateDispute] = useState(false);
  const [submittingTerminate, setSubmittingTerminate] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [activeRes, proposalsRes] = await Promise.all([
        analyticsService.getShopActivePartners(true),
        referralLinksService.getShopExclusiveDeals(),
      ]);

      setActiveData({
        totalPartners: activeRes.totalPartners || 0,
        totalActiveDeals: activeRes.totalActiveDeals || 0,
        averageCommissionRate: activeRes.totalActiveDeals > 0 && activeRes.averageCommissionRate != null ? Number(activeRes.averageCommissionRate) : null,
        deals: activeRes.deals || [],
      });

      setAllProposals(proposalsRes || []);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Không tải được thỏa thuận. Vui lòng thử lại.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAll();
  }, [fetchAll]);

  // Derived Proposal counts
  const pendingProposals = useMemo(() => {
    return allProposals.filter(p => !p.closedAt && (p.status === 'PENDING' || p.status === 'PENDING_ADMIN_APPROVAL'));
  }, [allProposals]);

  const historyProposals = useMemo(() => {
    return allProposals.filter((p) => {
      if (p.status === 'PENDING' || p.status === 'PENDING_ADMIN_APPROVAL') return !!p.closedAt;
      const isTerminated = p.shopResponse?.startsWith('[ĐÃ ĐÓNG DEAL / CHẾ TÀI]') || p.referralLink?.status === 'BLOCKED';
      return p.status === 'REJECTED' || isTerminated || p.isCurrentDeal === false || !!p.closedAt
        || (p.status === 'APPROVED' && !!p.commitmentEndsAt && Date.parse(p.commitmentEndsAt) <= Date.now());
    });
  }, [allProposals]);

  const proposalQuery = searchQuery.trim().toLocaleLowerCase('vi');
  const historyRate = (item: ExclusiveDealProposal) => item.approvedCommissionRate ?? item.proposedCommissionRate;
  const matchesProposal = (item: ExclusiveDealProposal, rate: number) =>
    (rateFilter === 'ALL' || Number(rateFilter) === Number(rate)) &&
    (!proposalQuery || [item.collaborator?.fullName, item.collaboratorName, item.collaborator?.email, item.product?.title, item.productTitle]
      .some(value => value?.toLocaleLowerCase('vi').includes(proposalQuery)));
  const visiblePending = pendingProposals.filter(item => matchesProposal(item, item.proposedCommissionRate));
  const visibleHistory = historyProposals.filter(item => matchesProposal(item, historyRate(item)));
  const minimumRate = Math.ceil(commissionPolicy?.baseRate ?? 10);
  const rates = new Set(Array.from({ length: Math.max(0, Math.floor(commissionPolicy?.maxRate ?? 25) - minimumRate + 1) }, (_, i) => minimumRate + i));
  activeData.deals.forEach(item => rates.add(Number(item.dealCommissionRate)));
  pendingProposals.forEach(item => rates.add(Number(item.proposedCommissionRate)));
  historyProposals.forEach(item => rates.add(Number(historyRate(item))));
  const [page, setPage] = useState(1);
  const [selectedHistory, setSelectedHistory] = useState<ExclusiveDealProposal | null>(null);
  const [reviewProposalId, setReviewProposalId] = useState<string | null>(null);
  const [historyDetails, setHistoryDetails] = useState<ExclusiveDealProposal | null>(null);
  const [historyDetailError, setHistoryDetailError] = useState(false);
  const [historyRetry, setHistoryRetry] = useState(0);
  useEffect(() => { setPage(1); }, [searchQuery, rateFilter, activeSubTab]);
  useEffect(() => {
    if (!selectedHistory) return;
    let active = true;
    setHistoryDetails(null);
    setHistoryDetailError(false);
    void referralLinksService.getExclusiveDealDetails(selectedHistory.id).then(data => {
      if (active) setHistoryDetails({ ...selectedHistory, ...data });
    }).catch(() => { if (active) setHistoryDetailError(true); });
    return () => { active = false; };
  }, [selectedHistory, historyRetry]);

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
        toast.success(result?.status === 'PENDING_ADMIN_APPROVAL' ? 'Đã chấp thuận và chuyển Quản trị phê duyệt.' : 'Đã chấp thuận thỏa thuận độc quyền.');
      } else {
        await referralLinksService.rejectExclusiveDeal(proposalId);
        toast.info('Đã từ chối đề xuất thỏa thuận.');
      }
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
      toast.success('Đã đóng thỏa thuận độc quyền.');
      setSelectedDealToTerminate(null);
      await fetchAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Không thể đóng thỏa thuận lúc này.');
    } finally {
      setSubmittingTerminate(false);
    }
  };

  const handleReviewTermination = async (deal: any) => {
    setBusyId(deal.id);
    try {
      const progress = await referralLinksService.getDealProgress(deal.id);
      if (!progress.canTerminate) {
        toast.warning('Chưa thể đóng thỏa thuận: Chưa hết chu kỳ đối soát hoặc đã đạt chỉ tiêu.');
        return;
      }
      setSelectedDealToTerminate(deal);
    } catch {
      toast.error('Không kiểm tra được tiến độ chỉ tiêu.');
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
    try { await navigator.clipboard.writeText(url); } catch { toast.error('Không thể sao chép liên kết. Vui lòng thử lại.'); return; }
    setCopiedId(deal.id);
    toast.success('Đã sao chép liên kết thỏa thuận độc quyền!');
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Filtered active deals
  const filteredActiveDeals = useMemo(() => {
    return activeData.deals.filter((deal) => {
      if (deal.isExpired) return false;
      const matchSearch =
        searchQuery.trim() === '' ||
        deal.collaboratorName.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (deal.productTitle && deal.productTitle.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchRate =
        rateFilter === 'ALL' ||
        Number(rateFilter) === Number(deal.dealCommissionRate);

      return matchSearch && matchRate;
    });
  }, [activeData.deals, searchQuery, rateFilter]);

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
  const activeCount = activeData.deals.filter(deal => !deal.isExpired).length;
  const total = pendingProposals.length + activeCount + historyProposals.length;
  const dealRow = (deal: ActiveDealPartnerItem, productCount: number, dealCount: number) => {
    const channel = deal.primaryChannel;
    const progress = deal.progress;
    const hasOrderTarget = Number(deal.targetOrders ?? progress.targetOrders ?? 0) > 0;
    const revenueKpi = !hasOrderTarget && Number(deal.targetRevenue ?? progress.targetRevenue ?? 0) > 0;
    const target = revenueKpi ? Number(deal.targetRevenue ?? progress.targetRevenue) : Number(deal.targetOrders ?? progress.targetOrders ?? 0);
    const completed = Number(revenueKpi ? progress.validRevenue ?? 0 : progress.completedOrders ?? 0);
    const percent = target > 0 ? Math.max(0, Math.min(100, Math.round(completed / target * 100))) : 0;
    const end = deal.commitmentEndsAt ? new Date(deal.commitmentEndsAt) : null;
    const daysLeft = end ? Math.ceil((end.getTime() - Date.now()) / 86400000) : 0;
    return <div className="deal-product-row" key={`active-${deal.id}`}>
      <div className="deal-person group relative flex min-w-0 items-center gap-2" tabIndex={0}>
        <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-[6px] bg-[#FBF5EB] font-semibold text-[#895514]">
          {deal.collaboratorAvatar ? <img src={deal.collaboratorAvatar} alt="" onError={handleAvatarImageError} className="size-full object-cover"/> : deal.collaboratorName.charAt(0)}
        </span>
        <div className="min-w-0">
          <strong className="block truncate text-[13px]">{deal.collaboratorName}</strong>
          {channel && <span className="flex items-center gap-1 text-xs text-[#7D715E]"><SocialIcon platform={channel.platformName} className="size-3 shrink-0"/><span className="truncate">{channel.channelName || channel.platformName}</span></span>}
        </div>
        <div className="absolute top-full left-0 z-30 hidden w-56 rounded-[6px] border border-[#EAE4D7] bg-white p-3 text-xs shadow-md group-hover:grid group-focus-within:grid gap-2">
          <strong className="wrap-anywhere">{deal.collaboratorName}</strong>
          <div>{tierBadge(deal.collaboratorTier)}</div>
          {channel && <span className="wrap-anywhere">{channel.platformName} · {channel.channelName}{channel.followerCount != null && <> · {channel.followerCount.toLocaleString('vi-VN')} người theo dõi</>}</span>}
          <span>{productCount} sản phẩm · {dealCount} thỏa thuận</span>
        </div>
      </div>
      <div className="deal-row-product flex min-w-0 items-center gap-2.5">
        <img src={deal.productImage || '/assets/product-placeholder.svg'} onError={handleProductImageError} alt="" className="size-8 shrink-0 rounded-md border border-[#EAE4D7] bg-white object-contain"/>
        <div className="min-w-0"><strong className="block truncate text-[13px] font-semibold" title={deal.productTitle}>{deal.productTitle || 'Sản phẩm áp dụng'}</strong><span className="mt-0.5 block text-[11px] text-[#7D715E]">{deal.productPrice.toLocaleString('vi-VN')} ₫</span></div>
      </div>
      <div className="deal-row-rate text-right font-semibold tabular-nums text-[#90682F]">
        <span className="deal-mobile-label">Thù lao </span>{deal.dealCommissionRate}%
        {deal.productPrice > 0 && <small className="block text-[11px] font-normal text-[#7D715E]">~{Math.round(deal.productPrice * deal.dealCommissionRate / 100).toLocaleString('vi-VN')} ₫/đơn</small>}
      </div>
      <div className="deal-row-kpi min-w-0 text-right tabular-nums">
        <span className="deal-mobile-label">Chỉ tiêu </span>
        {target > 0 ? <div className="deal-kpi-inline">
          <progress aria-label={`Tiến độ chỉ tiêu ${deal.productTitle}`} max={100} value={percent} className="sr-only"/>
          {completed >= target ? <Check size={18} className="shrink-0 text-[#059669]" aria-hidden="true"/> :
            <svg width="28" height="28" viewBox="0 0 28 28" className="shrink-0" fill="none" strokeWidth="3" aria-hidden="true">
              <circle cx="14" cy="14" r="12" stroke="#EAE4D7"/>
              <circle cx="14" cy="14" r="12" stroke="#B88E4F" pathLength="100" strokeDasharray={`${percent} 100`} transform="rotate(-90 14 14)"/>
            </svg>}
          <strong className="text-xs font-semibold">{completed.toLocaleString('vi-VN')}/<wbr/>{target.toLocaleString('vi-VN')} {revenueKpi ? '₫' : 'đơn'}</strong>
          <span className="text-[11px] text-[#7D715E]">{percent}%</span>
        </div> : <strong className="text-xs">Không giới hạn chỉ tiêu</strong>}
      </div>
      {showAll ? <div className="text-xs"><DealStatus label="Đang áp dụng"/></div> :
        <div className="text-center text-[13px] font-medium tabular-nums"><span className="deal-mobile-label">Doanh số </span>{(progress.validRevenue ?? 0).toLocaleString('vi-VN')} ₫</div>}
      <div className="deal-row-deadline text-right text-xs"><span className="deal-mobile-label">Thời hạn </span>{end && !Number.isNaN(end.getTime()) ? <time dateTime={deal.commitmentEndsAt}>{end.toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</time> : <span className="text-[#7D715E]">Chưa xác định</span>}{(deal.isExpired || daysLeft > 0) && <small className="block text-[11px] text-[#895514]">{deal.isExpired ? 'Đã hết hạn' : `Còn ${daysLeft} ngày`}</small>}</div>
      <div className="deal-row-actions relative flex w-[156px] justify-self-end items-center justify-end gap-1.5">
        <button type="button" title="Xem chi tiết" aria-label={`Xem chi tiết thỏa thuận ${deal.productTitle}`} onClick={()=>setDetailActiveDeal(deal)} className="deal-action-view grid size-8! place-items-center rounded-[5px]! border border-[#EAE4D7] bg-white text-[#895514] hover:bg-[#FBF5EB]"><Eye size={15}/></button>
        {onSelectKolForChat && <button type="button" title="Nhắn tin" aria-label={`Nhắn tin với ${deal.collaboratorName}`} onClick={()=>onSelectKolForChat(deal.collaboratorId)} className="deal-action-chat grid place-items-center rounded-[5px]! border border-[#EAE4D7] bg-white text-[#895514]"><MessageSquare size={15}/></button>}
        <button type="button" title="Sao chép liên kết" aria-label={`Sao chép liên kết ${deal.productTitle}`} onClick={()=>void handleCopyLink(deal)} className="deal-action-copy grid size-8! place-items-center rounded-[5px]! border border-[#EAE4D7] bg-white text-[#90682F] hover:bg-[#FBF5EB]">{copiedId===deal.id?<Check size={15}/>:<Copy size={15}/>}</button>
        <details><summary aria-label={`Thao tác ${deal.productTitle}`} title="Thao tác" className="grid size-8! cursor-pointer list-none place-items-center rounded-[5px]! border border-[#EAE4D7] bg-white text-[#7D715E]"><MoreHorizontal size={16}/></summary>
          <div className="absolute right-0 top-full z-20 mt-1.5 min-w-[164px] w-auto rounded-[6px]! border border-[#EAE4D7] bg-white p-1 shadow-md">
            <button type="button" title="Đóng thỏa thuận do vi phạm cam kết" disabled={busyId === deal.id}
              onClick={event => {
                event.currentTarget.closest('details')?.removeAttribute('open');
                void handleReviewTermination(deal);
              }}
              className="flex h-8 w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-[4px]! px-2.5 text-center text-xs font-medium text-[#DC2626] hover:bg-[#FAF8F5] disabled:opacity-40">
              <ShieldAlert size={16} className="shrink-0" aria-hidden="true"/>
              {busyId === deal.id ? 'Đang kiểm tra' : 'Đóng thỏa thuận'}
            </button>
          </div>
        </details>
      </div>
    </div>;
  };
  const rowHead = <div className="deal-grid-heading">
    <span>Cộng tác viên</span><span>Sản phẩm</span><span>Thù lao</span>
    <span>{showAll ? 'Chỉ tiêu' : activeSubTab === 'ACTIVE' ? 'Tiến độ chỉ tiêu' : 'Chỉ tiêu cam kết'}</span>
    <span>{{ALL:'Trạng thái', ACTIVE:'Doanh số', PENDING:'Thời hạn', HISTORY:'Kết quả'}[activeSubTab]}</span>
    <span>{{ALL:'Thời hạn', ACTIVE:'Ngày kết thúc', PENDING:'Trạng thái', HISTORY:'Cập nhật'}[activeSubTab]}</span>
    <span>Thao tác</span>
  </div>;

  const proposalRow = (item: ExclusiveDealProposal, history: boolean) => {
    const waitingAdmin = item.status === 'PENDING_ADMIN_APPROVAL';
    const name = item.collaborator?.fullName || item.collaboratorName || 'CTV';
    const avatar = item.collaborator?.collaboratorProfile?.avatarUrl;
    const title = item.scopeType === 'STORE_WIDE' ? 'Toàn cửa hàng' : item.product?.title || item.productTitle || 'Sản phẩm trong thỏa thuận';
    const duration = item.commitmentDays != null ? `${item.commitmentDays} ngày` : 'Chưa xác định';
    const open = () => history || waitingAdmin ? setSelectedHistory(item) : setReviewProposalId(item.id);
    return <article key={item.id} className="deal-product-row cursor-pointer text-xs" onClick={open}>
      <div className="deal-person flex min-w-0 items-center gap-2">
        <span className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-md bg-[#FBF5EB] text-base text-[#895514]">
          {avatar ? <img src={avatar} onError={handleAvatarImageError} alt="" className="size-full object-cover"/> : name.charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0">
          <strong className="block truncate text-[13px]" title={name}>{name}</strong>
          <span className="block truncate text-[#7D715E]" title={item.collaborator?.email}>{item.collaborator?.email}</span>
        </div>
      </div>
      <div className="deal-row-product flex min-w-0 items-center gap-2.5">
        <img src={item.product?.imageUrl || '/assets/product-placeholder.svg'} onError={handleProductImageError} alt="" className="shrink-0 border border-[#EAE4D7] bg-white object-contain"/>
        <div className="min-w-0">
          <strong className="block truncate text-[13px] font-semibold" title={title}>{title}</strong>
          {item.product?.price != null && <span className="mt-0.5 block text-[11px] text-[#7D715E]">{Number(item.product.price).toLocaleString('vi-VN')} ₫</span>}
        </div>
      </div>
      <div className="deal-row-rate font-semibold text-[#90682F]">
        <span className="deal-mobile-label">Thù lao </span>{history ? historyRate(item) : item.proposedCommissionRate}%
        {(() => {
          const r = Number(history ? (item.approvedCommissionRate ?? item.proposedCommissionRate) : item.proposedCommissionRate);
          const p = Number(item.product?.price || 0);
          return p > 0 && Number.isFinite(r) && r > 0 ? <small className="block text-[11px] font-normal text-[#7D715E] tabular-nums">~{Math.round(p * r / 100).toLocaleString('vi-VN')} ₫/đơn</small> : null;
        })()}
      </div>
      <div className="deal-row-kpi">
        <span className="deal-mobile-label">Chỉ tiêu cam kết </span>
        <strong className="deal-kpi-inline">{!history && <Target size={16} className="shrink-0 text-[#B88E4F]" aria-hidden="true"/>}{item.targetOrders != null && item.targetOrders > 0 ? `${Number(item.targetOrders).toLocaleString('vi-VN')} đơn` : item.targetRevenue != null ? `${Number(item.targetRevenue).toLocaleString('vi-VN')} ₫ (mẫu cũ theo doanh số)` : 'Chưa ghi nhận'}</strong>
        {history && !showAll && <small className="block text-[11px] text-[#7D715E]">{duration}</small>}
      </div>
      {showAll ? <>
        <div><DealStatus label={history ? historyDealState(item) : waitingAdmin ? 'Chờ Quản trị duyệt' : 'Chờ duyệt'}/></div>
        <div><span className="deal-mobile-label">Thời hạn </span>{duration}</div>
      </> : history ? <>
        <div><span className="deal-mobile-label">Kết quả </span><DealStatus label={historyDealState(item)}/></div>
        <div><span className="deal-mobile-label">Cập nhật </span>{dealDate(item.updatedAt)}{item.updatedAt && <small className="block text-[11px] text-[#895514]">{new Date(item.updatedAt).toLocaleTimeString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit'})}</small>}</div>
      </> : <>
        <div><span className="deal-mobile-label">Thời hạn </span>{duration}</div>
        <div><DealStatus label={waitingAdmin ? 'Chờ Quản trị duyệt' : 'Chờ duyệt'}/></div>
      </>}
      <div className="deal-row-actions flex items-center gap-2" onClick={event => event.stopPropagation()}>
        <button type="button" className="deal-action-view grid place-items-center border border-[#EAE4D7] bg-white text-[#895514]" title="Xem hồ sơ" aria-label={`Xem hồ sơ thỏa thuận ${title} của ${name}`} onClick={open}><Eye size={16}/></button>
        {!history && !waitingAdmin && <button type="button" className="deal-pending-review grid place-items-center border border-[#EEDFC6] bg-[#FBF5EB] text-[#895514]" title="Xét duyệt" aria-label={`Xét duyệt ${title}`} onClick={open}><Check size={16}/></button>}
      </div>
    </article>;
  };

  const proposalEntry = (item: ExclusiveDealProposal, history: boolean) => ({
    render: () => proposalRow(item, history),
    report: () => [
      item.collaborator?.fullName || item.collaboratorName,
      item.scopeType === 'STORE_WIDE' ? 'Toàn cửa hàng' : item.product?.title || item.productTitle,
      history ? historyRate(item) : item.proposedCommissionRate,
      history ? historyDealState(item) : item.status === 'PENDING_ADMIN_APPROVAL' ? 'Chờ Quản trị duyệt' : 'Chờ duyệt',
      item.targetOrders, item.targetRevenue, item.commitmentDays,
    ],
  });
  const rows = [
    ...(showAll || activeSubTab === 'PENDING' ? visiblePending.map(item => proposalEntry(item, false)) : []),
    ...(showAll || activeSubTab === 'ACTIVE' ? groupedByCreator.flatMap(({deals}) => {
      const count = new Set(deals.map(deal => deal.productId)).size;
      return deals.map(deal => ({
        render: () => dealRow(deal, count, deals.length),
        report: () => [deal.collaboratorName, deal.productTitle, deal.dealCommissionRate, 'Đang áp dụng',
          deal.targetOrders ?? deal.progress.targetOrders, deal.targetRevenue ?? deal.progress.targetRevenue, deal.commitmentDays],
      }));
    }) : []),
    ...(showAll || activeSubTab === 'HISTORY' ? visibleHistory.map(item => proposalEntry(item, true)) : []),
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
        {([['ALL','Tất cả',total,Layers],['ACTIVE','Đang áp dụng',activeCount,FileCheck2],['PENDING','Chờ duyệt',pendingProposals.length,Clock],['HISTORY','Lịch sử',historyProposals.length,History]] as const).map(([key,label,total,Icon])=>
          <button key={key} type="button" aria-pressed={activeSubTab===key} onClick={()=>setActiveSubTab(key)}>
            <span>{label}<i><Icon size={16} aria-hidden="true"/></i></span>
            <strong>{loading ? '…' : total}</strong>
          </button>)}
      </div>
      <div className="deal-list-toolbar">
          <h2>{{ALL: 'Tất cả', ACTIVE: 'Đang áp dụng', PENDING: 'Chờ duyệt', HISTORY: 'Lịch sử'}[activeSubTab]}</h2>
          <label className="relative block min-w-0">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#7D715E]" />
            <input
              type="search"
              aria-label="Tìm CTV, sản phẩm"
              placeholder="Tìm CTV, sản phẩm…"
              value={searchQuery}
              onChange={event => setSearchQuery(event.target.value)}
              className="w-full min-w-0 rounded-lg border border-[#EAE4D7] bg-white pl-9 pr-2 text-xs focus:border-[#C59B58] focus:outline-none"
            />
          </label>
          <div className="deal-rate-filter">
            <select aria-label="Lọc mức thù lao" value={rateFilter} onChange={event => setRateFilter(event.target.value)}
              className="flex! items-center justify-between w-full rounded-[5px]! border border-[#EAE4D7] bg-white text-xs text-[#1A1612] focus:border-[#C59B58] focus:outline-none">
              <option value="ALL">Tất cả mức thù lao</option>
              {Array.from(rates).filter(Number.isFinite).sort((a, b) => a - b).map(rate => <option key={rate} value={String(rate)}>Thù lao: {rate}%</option>)}
            </select>
          </div>
          {actions ? createPortal(
            <button type="button" disabled={loading || !!loadError || !rows.length}
              className="inline-flex h-[42px] items-center justify-center gap-2 rounded-[5px]! border border-[#EEDFC6] bg-white px-4 text-sm font-semibold hover:bg-[#FBF5EB] disabled:opacity-50"
              title="Xuất tất cả thỏa thuận khớp bộ lọc ra CSV"
              onClick={() => downloadReport(`SCANMS_ThoaThuan_${activeSubTab}.csv`, [
                ['Cộng tác viên', 'Sản phẩm', 'Thù lao (%)', 'Trạng thái', 'Chỉ tiêu (đơn)', 'Chỉ tiêu (₫)', 'Thời hạn (ngày)'],
                ...rows.map(row => row.report()),
              ])}>
              <Download size={16}/>Xuất báo cáo
            </button>, actions) : null}
      </div>

      <div>
        <div className={`deal-flat-list deal-${activeSubTab.toLowerCase()}-list`}>
          {rowHead}
          {loading ? <div className="flex justify-center gap-2 py-10 text-xs"><Loader2 size={16} className="animate-spin"/>Đang tải danh sách…</div>
            : rows.length === 0 ? <div className="py-10 text-center text-xs text-[#7D715E]">{loadError ? 'Chưa tải được danh sách.' : 'Chưa có thỏa thuận phù hợp.'}</div>
            : rows.slice((currentPage - 1) * pageSize, currentPage * pageSize).map(row => row.render())}
          {!loading && pages > 1 && <nav aria-label="Phân trang thỏa thuận" className="flex items-center justify-end gap-3 border-t border-[#EAE4D7] px-4 py-3 text-xs text-[#7D715E]">
            <button type="button" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)} className="h-8 rounded-md border border-[#EAE4D7] px-3 disabled:opacity-40">Trước</button>
            <span>{currentPage}/{pages}</span>
            <button type="button" disabled={currentPage === pages} onClick={() => setPage(currentPage + 1)} className="h-8 rounded-md border border-[#EAE4D7] px-3 disabled:opacity-40">Sau</button>
          </nav>}
        </div>
      </div>

              {visiblePending.filter(item => item.id === reviewProposalId).map(item => {
                const terms = voucherTermsById[item.id] || defaultVipTerms;
                return (
                  <div key={item.id}>
                    <Modal isOpen={reviewProposalId === item.id} onClose={() => {if (!busyId) setReviewProposalId(null);}} title="Xét duyệt đề xuất thỏa thuận" subtitle="Kiểm tra cam kết và điều kiện mã ưu đãi độc quyền" icon={<Handshake size={22}/>} maxWidth="4xl" stickyHeader className="deal-proposal-review-dialog" bodyClassName="deal-proposal-review-body">
                  <div
                    className="deal-proposal-card space-y-4"
                  >
                    <div className="deal-review-product flex items-center gap-3">
                      <img src={item.product?.imageUrl || '/assets/product-placeholder.svg'} alt="" onError={handleProductImageError}
                        className="size-14 shrink-0 rounded-[5px]! border border-[#EAE4D7] object-contain"/>
                      <div className="min-w-0">
                        <h4 className="text-base font-semibold wrap-anywhere">{item.scopeType === 'STORE_WIDE' ? 'Toàn cửa hàng' : item.product?.title || item.productTitle || 'Sản phẩm'}</h4>
                        <p className="mt-1 text-xs text-[#7D715E]">{item.collaborator?.fullName || item.collaboratorName || 'CTV'}
                          {item.product?.price != null && <> · {Number(item.product.price).toLocaleString('vi-VN')} ₫</>}
                        </p>
                      </div>
                    </div>
                    <div className="deal-review-commitments grid grid-cols-3 divide-x divide-[#EAE4D7] border-y border-[#EAE4D7] bg-[#FBF5EB] py-3 text-xs tabular-nums">
                      <div><span>Thù lao đề xuất</span><strong className="text-[#895514]">{item.proposedCommissionRate}%</strong></div>
                      <div><span>Chỉ tiêu cam kết</span><strong>{item.targetOrders != null && item.targetOrders > 0 ? `${item.targetOrders.toLocaleString('vi-VN')} đơn` : item.targetRevenue != null ? `${Number(item.targetRevenue).toLocaleString('vi-VN')} ₫ (mẫu cũ theo doanh số)` : 'Chưa xác định'}</strong></div>
                      <div><span>Thời hạn thỏa thuận</span><strong>{item.commitmentDays != null ? `${item.commitmentDays} ngày` : 'Chưa xác định'}</strong></div>
                    </div>
                    {item.product?.price != null && Number(item.product.price) > 0 && (() => {
                      const unitPrice = Number(item.product.price);
                      const discPct = Number(terms.discountPercent) || 0;
                      const minOrd = Number(terms.minimumOrderAmount) || 0;
                      const maxDisc = Number(terms.maximumDiscountAmount) || 0;
                      const rawDisc = discPct > 0 && unitPrice >= minOrd ? Math.round(unitPrice * discPct / 100) : 0;
                      const discountApplied = maxDisc > 0 ? Math.min(rawDisc, maxDisc) : rawDisc;
                      const netAfterVoucher = Math.max(0, unitPrice - discountApplied);
                      const ctvCostPerUnit = Math.round(netAfterVoucher * Number(item.proposedCommissionRate || 0) / 100);
                      const enterpriseRetained = Math.max(0, netAfterVoucher - ctvCostPerUnit);
                      const floorVal = Number((item.product as { floorPrice?: number }).floorPrice || 0);
                      const belowFloor = floorVal > 0 && enterpriseRetained < floorVal;
                      return (
                        <div className={`rounded-lg border p-3 text-xs space-y-1.5 tabular-nums ${belowFloor ? 'border-[#FECACA] bg-[#FEF2F2]' : 'border-[#EEDFC6] bg-[#FAF8F5]'}`} data-testid="deal-review-financial-estimate">
                          <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-[#1A1612]">
                            <span>Dự toán dòng tiền trên 1 sản phẩm (đã tính mã ưu đãi)</span>
                            <span className="text-[#895514]">Thu ròng còn lại: {enterpriseRetained.toLocaleString('vi-VN')} ₫</span>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[#7D715E]">
                            <div>Giảm mã ưu đãi tối đa: <strong className="text-[#1A1612]">−{discountApplied.toLocaleString('vi-VN')} ₫</strong></div>
                            <div>Chi phí CTV / SP ({item.proposedCommissionRate}%): <strong className="text-[#1A1612]">−{ctvCostPerUnit.toLocaleString('vi-VN')} ₫</strong></div>
                            {item.targetOrders != null && item.targetOrders > 0 && (
                              <div>Tổng chi CTV ({item.targetOrders} đơn): <strong className="text-[#895514]">{(ctvCostPerUnit * item.targetOrders).toLocaleString('vi-VN')} ₫</strong></div>
                            )}
                          </div>
                          {belowFloor && (
                            <p role="alert" className="m-0 font-semibold text-[#DC2626]">
                              Cảnh báo: Thu ròng còn lại ({enterpriseRetained.toLocaleString('vi-VN')} ₫) đang thấp hơn giá sàn ({floorVal.toLocaleString('vi-VN')} ₫). Vui lòng giảm ưu đãi hoặc điều chỉnh tỷ lệ!
                            </p>
                          )}
                        </div>
                      );
                    })()}
                    {item.salesCommitment && <div className="deal-review-terms text-xs leading-relaxed"><span className="mb-1 block text-[11px] text-[#7D715E]">Điều khoản hợp tác</span><p className="whitespace-pre-wrap break-words text-[#1A1612]">{item.salesCommitment}</p></div>}

                    {/* Voucher Terms Config */}
                    <div className="deal-review-voucher border-t border-[#EAE4D7] pt-3 space-y-2">
                      <span className="text-xs font-bold text-[#1A1612] block">
                        Mã ưu đãi độc quyền
                      </span>

                      <div className="grid grid-cols-1 min-[420px]:grid-cols-2 sm:grid-cols-3 gap-3">
                        <label className="flex flex-col gap-1 text-[11px] text-[#7D715E]">
                          Mức giảm
                          <div className="relative flex items-center">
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
                              className="w-full min-w-0 rounded-[5px]! border border-[#EAE4D7] bg-white pl-3 pr-11! py-0 text-xs tabular-nums"
                            />
                            <span className="pointer-events-none absolute right-3 text-[11px] font-medium text-[#7D715E]">%</span>
                          </div>
                        </label>

                        <label className="flex flex-col gap-1 text-[11px] text-[#7D715E]">
                          Đơn tối thiểu
                          <div className="relative flex items-center">
                            <VndAmountInput disabled={busyId !== null}
                              value={String(terms.minimumOrderAmount ?? '')}
                              onAmountChange={digits => setVoucherTermsById(curr => ({
                                ...curr,
                                [item.id]: { ...terms, minimumOrderAmount: digits === '' ? ('' as unknown as number) : Number(digits) },
                              }))}
                              className="w-full min-w-0 rounded-[5px]! border border-[#EAE4D7] bg-white pl-3 pr-11! py-0 text-xs tabular-nums"
                            />
                            <span className="pointer-events-none absolute right-3 text-[11px] font-medium text-[#7D715E]">₫</span>
                          </div>
                        </label>

                        <label className="flex flex-col gap-1 text-[11px] text-[#7D715E]">
                          Giảm tối đa
                          <div className="relative flex items-center">
                            <VndAmountInput disabled={busyId !== null}
                              value={String(terms.maximumDiscountAmount ?? '')}
                              onAmountChange={digits => setVoucherTermsById(curr => ({
                                ...curr,
                                [item.id]: { ...terms, maximumDiscountAmount: digits === '' ? ('' as unknown as number) : Number(digits) },
                              }))}
                              className="w-full min-w-0 rounded-[5px]! border border-[#EAE4D7] bg-white pl-3 pr-11! py-0 text-xs tabular-nums"
                            />
                            <span className="pointer-events-none absolute right-3 text-[11px] font-medium text-[#7D715E]">₫</span>
                          </div>
                        </label>

                        <label className="flex flex-col gap-1 text-[11px] text-[#7D715E]">
                          Lượt dùng
                          <div className="relative flex items-center">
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
                              className="w-full min-w-0 rounded-[5px]! border border-[#EAE4D7] bg-white pl-3 pr-12! py-0 text-xs tabular-nums"
                            />
                            <span className="pointer-events-none absolute right-3 text-[11px] font-medium text-[#7D715E]">lượt</span>
                          </div>
                        </label>

                        <label className="flex flex-col gap-1 text-[11px] text-[#7D715E]">
                          Ngân sách
                          <div className="relative flex items-center">
                            <VndAmountInput disabled={busyId !== null}
                              value={String(terms.budgetTotal ?? '')}
                              onAmountChange={digits => setVoucherTermsById(curr => ({
                                ...curr,
                                [item.id]: { ...terms, budgetTotal: digits === '' ? ('' as unknown as number) : Number(digits) },
                              }))}
                              className="w-full min-w-0 rounded-[5px]! border border-[#EAE4D7] bg-white pl-3 pr-11! py-0 text-xs tabular-nums"
                            />
                            <span className="pointer-events-none absolute right-3 text-[11px] font-medium text-[#7D715E]">₫</span>
                          </div>
                        </label>

                        <label className="flex flex-col gap-1 text-[11px] text-[#7D715E]">
                          Hiệu lực mã ưu đãi
                          <div className="relative flex items-center">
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
                              className="w-full min-w-0 rounded-[5px]! border border-[#EAE4D7] bg-white pl-3 pr-12! py-0 text-xs tabular-nums"
                            />
                            <span className="pointer-events-none absolute right-3 text-[11px] font-medium text-[#7D715E]">ngày</span>
                          </div>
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
                        disabled={busyId !== null}
                        onClick={() => handleDecideProposal(item.id, true)}
                        className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-[5px]! bg-[#C59B58] hover:bg-[#B88E4F] text-[#231D15] text-xs font-bold transition shadow-2xs cursor-pointer"
                      >
                        {busyId === item.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Check className="w-3.5 h-3.5" />
                        )}
                        <span>{busyId === item.id ? 'Đang xử lý…' : item.proposedCommissionRate > (item.approvalThreshold ?? commissionPolicy?.approvalThreshold ?? 16) ? 'Chấp thuận & trình Quản trị' : 'Phê duyệt'}</span>
                      </button>
                    </div>
                  </div>
                    </Modal>
                  </div>
                );
              })}

      <Modal isOpen={!!selectedHistory} onClose={() => setSelectedHistory(null)} title="Chi tiết thỏa thuận độc quyền" subtitle="Cam kết hợp tác và ưu đãi độc quyền" icon={<Handshake size={22}/>} maxWidth="3xl" stickyHeader className="deal-history-details-dialog" bodyClassName="deal-history-details-body">
        {selectedHistory && <div className="deal-history-details-content">
          <div className="deal-history-details-product"><img src={selectedHistory.product?.imageUrl || '/assets/product-placeholder.svg'} onError={handleProductImageError} alt={selectedHistory.product?.title || 'Sản phẩm'}/><div><h4>{selectedHistory.product?.title || selectedHistory.productTitle || 'Sản phẩm trong thỏa thuận'}</h4><p>{selectedHistory.store?.name || 'Sản phẩm trong thỏa thuận'}{selectedHistory.product?.price != null ? ` · ${Number(selectedHistory.product.price).toLocaleString('vi-VN')} ₫` : ''}</p></div><span>{historyDealState(selectedHistory)}</span></div>
          <div className="deal-history-details-partner"><span className="deal-history-partner-avatar">{selectedHistory.collaborator?.collaboratorProfile?.avatarUrl ? <img src={selectedHistory.collaborator.collaboratorProfile.avatarUrl} onError={handleAvatarImageError} alt=""/> : (selectedHistory.collaborator?.fullName || selectedHistory.collaboratorName || 'K').charAt(0)}</span><div><small>Đối tác CTV</small><strong>{selectedHistory.collaborator?.fullName || selectedHistory.collaboratorName || 'Chưa ghi nhận'}</strong>{selectedHistory.collaborator?.email && <span>{selectedHistory.collaborator.email}</span>}</div>
          {activeData.deals.filter(deal => deal.isExpired && deal.id === selectedHistory.id).map(deal => (
            <button key={deal.id} type="button" className="ml-auto inline-flex items-center gap-1.5 rounded-[5px]! border border-[#EEDFC6] px-3 py-2 text-xs font-semibold text-[#895514] hover:bg-[#FBF5EB]" onClick={() => {
              setSelectedHistory(null);
              void handleReviewTermination(deal);
            }}><ShieldAlert size={15}/>Kiểm tra điều kiện đóng thỏa thuận</button>
          ))}
          </div>
          <dl className="deal-history-details-metrics">{[
            ['Thù lao', `${selectedHistory.approvedCommissionRate ?? selectedHistory.proposedCommissionRate}%`],
            ...(Number(selectedHistory.product?.price || 0) > 0 ? (() => {
              const unit = Number(selectedHistory.product?.price || 0);
              const r = Number(selectedHistory.approvedCommissionRate ?? selectedHistory.proposedCommissionRate);
              const perOrder = Math.round((unit * r) / 100);
              const ordersGoal = Number(selectedHistory.targetOrders || 0);
              return [
                ['Tiền CTV dự kiến / đơn', `${perOrder.toLocaleString('vi-VN')} ₫`],
                ...(ordersGoal > 0 ? [['Tổng chi tối đa (' + ordersGoal.toLocaleString('vi-VN') + ' đơn)', `${(perOrder * ordersGoal).toLocaleString('vi-VN')} ₫`]] : []),
              ];
            })() : []),
            ['Chỉ tiêu cam kết', selectedHistory.targetRevenue != null ? `${Number(selectedHistory.targetRevenue).toLocaleString('vi-VN')} ₫` : selectedHistory.targetOrders != null ? `${selectedHistory.targetOrders} đơn` : 'Chưa ghi nhận'],
            ['Thời hạn thỏa thuận', selectedHistory.commitmentDays != null ? `${selectedHistory.commitmentDays} ngày` : 'Chưa ghi nhận'],
          ].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          <section className="deal-history-details-section"><h4>Mốc thời gian <small className="font-normal text-[#7D715E]">· Giờ Việt Nam (UTC+7)</small></h4><dl className="deal-history-details-dates">
            {[
              ['Ngày đề xuất', selectedHistory.createdAt], ['Kết thúc cam kết', selectedHistory.commitmentEndsAt], ['Ngày đóng', selectedHistory.closedAt], ['Cập nhật gần nhất', selectedHistory.updatedAt],
            ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'numeric'}) : 'Chưa ghi nhận'}</dd></div>)}
          </dl></section>
          <section className="deal-history-details-section"><h4>Điều khoản hợp tác</h4><p>{(historyDetails || selectedHistory).salesCommitment || 'Chưa ghi nhận điều khoản trong hồ sơ này.'}</p></section>
          {(historyDetails || selectedHistory).shopResponse && <section className="deal-history-details-section"><h4>Phản hồi / Lý do xử lý</h4><p>{(historyDetails || selectedHistory).shopResponse}</p></section>}
          {!historyDetails && !historyDetailError && <p role="status" className="text-xs text-[#7D715E]">Đang tải thông tin mã ưu đãi…</p>}
          {historyDetailError && <p role="alert" className="text-xs text-[#DC2626]">Chưa tải được chi tiết bổ sung. <button type="button" onClick={() => setHistoryRetry(value => value + 1)} className="underline">Thử lại</button></p>}
          {historyDetails && <section className="deal-history-details-section deal-history-details-voucher"><div className="flex flex-wrap items-baseline justify-between gap-2"><h4>Mã ưu đãi độc quyền</h4><p className="deal-history-voucher-code">{historyDetails.vipVoucherCode || historyDetails.referralLink?.customCouponCode || 'Chưa ghi nhận mã ưu đãi'}</p></div>
            {historyDetails.couponTerms && <dl className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">{[
              ['Giảm', 'discountPercent', '%'], ['Đơn tối thiểu', 'minimumOrderAmount', ' ₫'], ['Giảm tối đa', 'maximumDiscountAmount', ' ₫'], ['Lượt dùng', 'usageLimitTotal', ''], ['Ngân sách', 'budgetTotal', ' ₫'], ['Hiệu lực mã ưu đãi', 'validDays', ' ngày'],
            ].map(([label, key, unit]) => <div key={key}><dt className="text-[#7D715E]">{label}</dt><dd className="mt-1 tabular-nums">{historyDetails.couponTerms?.[key] != null ? `${Number(historyDetails.couponTerms[key]).toLocaleString('vi-VN')}${unit}` : '—'}</dd></div>)}</dl>}
          </section>}
        </div>}
      </Modal>

      {/* ========================================================================= */}
      {/* MODAL: TERMINATION CONFIRMATION                                           */}
      {/* ========================================================================= */}
      {detailActiveDeal && (
        <Modal
          isOpen
          title="Chi tiết thỏa thuận đang áp dụng"
          subtitle={`${detailActiveDeal.collaboratorName} · ${detailActiveDeal.productTitle || 'Sản phẩm áp dụng'}`}
          maxWidth="lg"
          onClose={() => setDetailActiveDeal(null)}
        >
          <dl className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-[#EAE4D7] bg-[#FAF8F5] p-3">
              <dt className="text-[#7D715E]">Mức thù lao Deal</dt>
              <dd className="m-0 mt-1 text-base font-bold text-[#895514] tabular-nums">{detailActiveDeal.dealCommissionRate}%</dd>
            </div>
            <div className="rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] p-3">
              <dt className="text-[#7D715E]">Tiền CTV dự kiến / đơn</dt>
              <dd className="m-0 mt-1 text-base font-bold text-[#1A1612] tabular-nums">
                {detailActiveDeal.productPrice > 0 ? `${Math.round(detailActiveDeal.productPrice * detailActiveDeal.dealCommissionRate / 100).toLocaleString('vi-VN')} ₫` : '—'}
              </dd>
            </div>
            <div className="rounded-lg border border-[#EAE4D7] bg-white p-3">
              <dt className="text-[#7D715E]">Giá bán sản phẩm</dt>
              <dd className="m-0 mt-1 font-semibold tabular-nums">{detailActiveDeal.productPrice > 0 ? `${detailActiveDeal.productPrice.toLocaleString('vi-VN')} ₫` : '—'}</dd>
            </div>
            <div className="rounded-lg border border-[#EAE4D7] bg-white p-3">
              <dt className="text-[#7D715E]">Chỉ tiêu &amp; Tiến độ</dt>
              <dd className="m-0 mt-1 font-semibold tabular-nums">
                {Number(detailActiveDeal.targetOrders ?? detailActiveDeal.progress.targetOrders ?? 0) > 0
                  ? `${Number(detailActiveDeal.progress.completedOrders ?? 0).toLocaleString('vi-VN')} / ${Number(detailActiveDeal.targetOrders ?? detailActiveDeal.progress.targetOrders).toLocaleString('vi-VN')} đơn`
                  : `${Number(detailActiveDeal.progress.validRevenue ?? 0).toLocaleString('vi-VN')} ₫`}
              </dd>
            </div>
            {detailActiveDeal.productPrice > 0 && Number(detailActiveDeal.targetOrders ?? detailActiveDeal.progress.targetOrders ?? 0) > 0 && (
              <div className="col-span-2 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] p-3">
                <dt className="text-[#7D715E]">Tổng chi tối đa nếu đạt chỉ tiêu</dt>
                <dd className="m-0 mt-1 text-sm font-bold text-[#895514] tabular-nums">
                  {(Math.round(detailActiveDeal.productPrice * detailActiveDeal.dealCommissionRate / 100) * Number(detailActiveDeal.targetOrders ?? detailActiveDeal.progress.targetOrders)).toLocaleString('vi-VN')} ₫
                </dd>
              </div>
            )}
            <div className="rounded-lg border border-[#EAE4D7] bg-white p-3">
              <dt className="text-[#7D715E]">Hạn cam kết</dt>
              <dd className="m-0 mt-1 font-semibold">{dealDate(detailActiveDeal.commitmentEndsAt)}</dd>
            </div>
            <div className="rounded-lg border border-[#EAE4D7] bg-white p-3">
              <dt className="text-[#7D715E]">Doanh số sạch hiện tại</dt>
              <dd className="m-0 mt-1 font-semibold tabular-nums">{Number(detailActiveDeal.progress.validRevenue ?? 0).toLocaleString('vi-VN')} ₫</dd>
            </div>
          </dl>
        </Modal>
      )}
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
                <h3 className="text-sm font-black text-[#1A1612]">Xác nhận đóng thỏa thuận</h3>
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
                  CTV: <strong className="text-[#1A1612]">{selectedDealToTerminate.collaboratorName || selectedDealToTerminate.collaborator?.fullName}</strong>
                </div>
              </div>

              <div>
                <label className="font-bold text-[#1A1612] block mb-1">
                  Lý do đóng thỏa thuận:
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
                  Gửi khiếu nại lên Quản trị hệ thống để thẩm định vi phạm cam kết.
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
                <span>Đóng thỏa thuận</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
