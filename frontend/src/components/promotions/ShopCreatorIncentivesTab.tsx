import './KolCodeList.css';
import { Modal } from '../ui/Modal';
import { registerPrivateCacheReset } from '@/utils/private-cache-session';
import { useState, useLayoutEffect, useEffect, useCallback, useRef, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Tag, ShoppingBag, ChevronLeft, ChevronRight, Pause,
  Pencil, Info, Send,
  Trophy,
  Search,
  CheckCircle2,
  Copy,
  Check,
  X,
  Clock,
  Ticket,
  XCircle,
  MessageSquare,
  Plus,
  ChevronDown,
  History,
} from 'lucide-react';
import api from '../../services/api';
import { storeService } from '../../services/store.service';
import { couponService } from '../../services/coupon.service';
import { toVietnamDateTime, parseVietnamDateTime, vietnamPickerNow } from '../../utils/date-time.utils';
import { DateTimePicker } from '../common/DateTimePicker';
import VndAmountInput from '../wallet/TopUpAmountInput';
import { toast } from '../../utils/toast';
import { ShopMonthlyBonusPanel } from './ShopMonthlyBonusPanel';
import { IssueKolCouponModal } from './IssueKolCouponModal';
import { ShopCouponPauseButton } from './ShopCouponPauseButton';
import { useVisibleRefresh } from '@/hooks/useVisibleRefresh';

interface CreatorCoupon {
  id: string;
  codeNormalized: string;
  displayCode: string;
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
  discountValue: number;
  minimumOrderAmount?: number | string | null;
  maximumDiscountAmount?: number | string | null;
  usageCount: number;
  usageLimitTotal?: number | null;
  budgetTotal?: number;
  budgetUsed?: number;
  status: string;
  startsAt?: string;
  expiresAt?: string;
  rejectedReason?: string | null;
  blockedReason?: string | null;
  benefitType?: string;
  scopeType?: string;
  pendingPolicy?: object | null;
  couponProducts?: { product: { id: string; title: string } }[];
  couponCategories?: { categoryName: string }[];
  collaboratorId?: string;
  collaborator?: {
    id: string;
    fullName: string;
    avatarUrl?: string;
    email?: string;
    collaboratorProfile?: {
      avatarUrl?: string | null;
      tier?: { name?: string } | null;
    } | null;
  };
  createdAt: string;
}

function voucherState(coupon: CreatorCoupon, now: number) {
  if (coupon.status !== 'ACTIVE') return coupon.status;
  const remaining = coupon.expiresAt ? Date.parse(coupon.expiresAt) - now : Infinity;
  if (remaining <= 0) return 'EXPIRED';
  if (coupon.usageLimitTotal && coupon.usageCount >= coupon.usageLimitTotal) return 'EXHAUSTED';
  return remaining <= 72 * 3600000 ? 'EXPIRING' : 'ACTIVE';
}

function describeCouponScope(coupon: CreatorCoupon) {
  switch (coupon.scopeType) {
    case 'PRODUCTS':
      return coupon.couponProducts?.map(row => row.product.title).join(', ') || 'Sản phẩm được chỉ định';
    case 'STORE_WIDE':
      return 'Toàn bộ cửa hàng';
    case 'CATEGORIES':
      return coupon.couponCategories?.map(row => row.categoryName).join(', ') || 'Danh mục được chỉ định';
    case 'CAMPAIGN':
      return 'Theo chiến dịch';
    default:
      return 'Chưa ghi nhận';
  }
}

let lastCreatorIncentivesSnapshot: { coupons: CreatorCoupon[]; partnerKols: any[]; currentStoreId: string; } | null = null;
registerPrivateCacheReset(() => { lastCreatorIncentivesSnapshot = null; });

export function ShopCreatorIncentivesTab({ issuing, onIssuingChange, section, hideNavigation = false, onCouponCount, onMilestonesChanged }: { issuing?: boolean; onIssuingChange?: (open:boolean)=>void; section?: 'coupons' | 'milestones'; hideNavigation?: boolean; onCouponCount?: (count: number) => void; onMilestonesChanged?: () => void } = {}) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const reviewCouponId = searchParams.get('reviewCouponId');
  const handledReviewCouponRef = useRef<string | null>(null);
  const [localSection, setActiveSection] = useState<'coupons' | 'milestones'>(() => searchParams.get('section') === 'milestones' ? 'milestones' : 'coupons');
  const activeSection = section ?? localSection;
  const [openMenu, setOpenMenu] = useState<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    if (!openMenu) return;
    const anchor = openMenu.previousElementSibling;
    if (!anchor) return;
    const position = () => {
      if (!openMenu.matches(':popover-open')) return;
      const rect = anchor.getBoundingClientRect();
      const gap = 5;
      const below = window.innerHeight - rect.bottom - 2 * gap;
      const above = rect.top - 2 * gap;
      const height = openMenu.scrollHeight + openMenu.offsetHeight - openMenu.clientHeight;
      const flip = below < height && above > below;
      openMenu.style.maxHeight = Math.max(0, flip ? above : below) + 'px';
      openMenu.style.left = Math.max(gap, Math.min(rect.right, window.innerWidth - gap) - openMenu.offsetWidth) + 'px';
      openMenu.style.top = (flip ? rect.top - gap - openMenu.offsetHeight : rect.bottom + gap) + 'px';
      openMenu.style.visibility = 'visible';
    };
    position();
    window.addEventListener('scroll', position, true);
    window.addEventListener('resize', position);
    return () => {
      window.removeEventListener('scroll', position, true);
      window.removeEventListener('resize', position);
      openMenu.style.visibility = '';
    };
  }, [openMenu]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [historyKolId, setHistoryKolId] = useState<string | null>(null);
  const [avatarErrorByKol, setAvatarErrorByKol] = useState<Record<string, boolean>>({});
  const [coupons, setCoupons] = useState<CreatorCoupon[]>(() => (reviewCouponId ? [] : lastCreatorIncentivesSnapshot?.coupons || []));
  const [currentStoreId, setCurrentStoreId] = useState<string>(() => lastCreatorIncentivesSnapshot?.currentStoreId || '');
  const [loading, setLoading] = useState<boolean>(() => !lastCreatorIncentivesSnapshot);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [loadError, setLoadError] = useState('');
  const [searchQuery, setSearchQuery] = useState<string>(() => searchParams.get('search') || '');
  useEffect(() => {
    const q = searchParams.get('search');
    if (q !== null) setSearchQuery(q);
  }, [searchParams]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Modal states
  const [localIssue, setLocalIssue] = useState(false);
  const isIssueCouponOpen = issuing ?? localIssue;
  const setIsIssueCouponOpen = onIssuingChange ?? setLocalIssue;
  const [page, setPage] = useState(1);
  useEffect(() => {
    if (!isIssueCouponOpen) {
      setSelectedKolId('');
      setCustomCode('');
    }
  }, [isIssueCouponOpen]);
  const [partnerKols, setPartnerKols] = useState<any[]>(() => Array.isArray(lastCreatorIncentivesSnapshot?.partnerKols) ? lastCreatorIncentivesSnapshot.partnerKols : []);
  const [selectedKolId, setSelectedKolId] = useState<string>('');
  const [customCode, setCustomCode] = useState<string>('');
  const [couponDiscountPercent, setCouponDiscountPercent] = useState<number>(10);
  const [couponMaxDiscount, setCouponMaxDiscount] = useState<number>(50000);
  const [couponMinimum, setCouponMinimum] = useState(0);
  const [couponExpiresAt, setCouponExpiresAt] = useState(() =>
    toVietnamDateTime(new Date(Date.now() + 14 * 86_400_000)),
  );
  const [issuingCoupon, setIssuingCoupon] = useState<boolean>(false);

  // Proposal Review Modal states
  const [reviewingProposal, setReviewingProposal] = useState<CreatorCoupon | null>(null);
  const [reviewDiscountPercent, setReviewDiscountPercent] = useState<number>(10);
  const [reviewMaxDiscount, setReviewMaxDiscount] = useState('50000');
  const [reviewMinOrder, setReviewMinOrder] = useState('0');
  const [reviewExpiresAt, setReviewExpiresAt] = useState(() =>
    toVietnamDateTime(new Date(Date.now() + 14 * 86_400_000)),
  );
  const reviewCalendarRef = useRef<HTMLDivElement>(null);
  const [isApproving, setIsApproving] = useState<boolean>(false);

  // Proposal Reject Modal states
  const [rejectingProposal, setRejectingProposal] = useState<CreatorCoupon | null>(null);
  const [rejectReason, setRejectReason] = useState<string>('');
  const [isRejecting, setIsRejecting] = useState<boolean>(false);

  // Coupon Detail / Extend / Block Modal states
  const [detailCoupon, setDetailCoupon] = useState<CreatorCoupon | null>(null);
  const [extendExpiresAt, setExtendExpiresAt] = useState<string>('');
  const [editDiscount, setEditDiscount] = useState('');
  const [editCap, setEditCap] = useState('');
  const [editMinimum, setEditMinimum] = useState('');
  const earliestExpiry = Math.floor(Date.now() / 60_000) * 60_000 + 60_000;
  const selectedExpiry = parseVietnamDateTime(extendExpiresAt);
  const canSaveExpiry = Number.isFinite(selectedExpiry) && selectedExpiry >= earliestExpiry;
  const [isUpdatingPolicy, setIsUpdatingPolicy] = useState<boolean>(false);
  const [blockReasonInput, setBlockReasonInput] = useState<string>('');
  const [showBlockInput, setShowBlockInput] = useState<boolean>(false);
  const [isBlockingCoupon, setIsBlockingCoupon] = useState<boolean>(false);

  const loadData = useCallback(async (showIndicator = false) => {
    if (showIndicator) setIsRefreshing(true);
    setLoadError('');
    try {
      const store = await storeService.getMyStore();
      const sId = store?.id || '';
      setCurrentStoreId(sId);

      const [couponsRes, pendingRes, partnersRes] = await Promise.allSettled([
        sId ? couponService.getStoreCoupons(sId, { limit: 100 }) : api.get('/coupons'),
        sId ? couponService.getStoreCoupons(sId, { status: 'PENDING_APPROVAL', limit: 100 }) : Promise.resolve([]),
        api.get('/store-collaborators/shop', { params: sId ? { storeId: sId } : undefined }),
      ]);
      if (couponsRes.status === 'rejected' || partnersRes.status === 'rejected')
        setLoadError('Chưa tải đủ mã ưu đãi và đối tác. Dữ liệu đang hiển thị có thể chưa được cập nhật.');

      let mergedCoupons: CreatorCoupon[] = [];
      if (couponsRes.status === 'fulfilled') {
        const resVal = couponsRes.value as any;
        const raw = resVal?.data?.data || resVal?.data || resVal?.items || (Array.isArray(resVal) ? resVal : []);
        if (Array.isArray(raw)) mergedCoupons = raw;
      }
      if (pendingRes.status === 'fulfilled') {
        const pVal = pendingRes.value as any;
        const pRaw = pVal?.data?.data || pVal?.data || pVal?.items || (Array.isArray(pVal) ? pVal : []);
        if (Array.isArray(pRaw) && pRaw.length > 0) {
          const seen = new Set(mergedCoupons.map((c) => c.id));
          const extra = pRaw.filter((c: CreatorCoupon) => c?.id && !seen.has(c.id));
          if (extra.length > 0) mergedCoupons = [...extra, ...mergedCoupons];
        }
      }
      if (couponsRes.status === 'fulfilled' || pendingRes.status === 'fulfilled') {
        setCoupons(mergedCoupons);
      }

      let loadedPartners: any[] = [];
      if (partnersRes.status === 'fulfilled') {
        const body = (partnersRes.value as any)?.data?.data || (partnersRes.value as any)?.data || partnersRes.value;
        const raw = body?.members || body?.items || (Array.isArray(body) ? body : []);
        const list = Array.isArray(raw)
          ? raw.filter((item: any) => item.status === 'APPROVED').map((item: any) => ({
              id: item.collaboratorId || item.collaborator?.id || item.id,
              fullName: item.collaborator?.fullName || item.fullName || 'Nhà Sáng Tạo',
              email: item.collaborator?.email || item.email || '',
              avatarUrl: item.collaborator?.avatarUrl || item.collaborator?.collaboratorProfile?.avatarUrl || item.avatarUrl || '',
              tier: item.collaborator?.collaboratorProfile?.tier?.name || item.tier || 'KOL',
            }))
          : [];
        loadedPartners = list;
        setPartnerKols(list);
      }
      lastCreatorIncentivesSnapshot = { coupons: mergedCoupons, partnerKols: loadedPartners, currentStoreId: sId };
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Không tải được ưu đãi của cửa hàng.');
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  useVisibleRefresh(() => loadData(false), activeSection === 'coupons'
    && !isApproving && !isRejecting && !issuingCoupon && !isUpdatingPolicy && !isBlockingCoupon);

  useEffect(() => {
    if (!reviewCouponId || coupons.length === 0) return;
    if (handledReviewCouponRef.current === reviewCouponId) return;
    const target = coupons.find((c) => c.id === reviewCouponId);
    if (!target) return;
    handledReviewCouponRef.current = reviewCouponId;
    const targetKolKey = target.collaboratorId || target.collaborator?.id || target.collaborator?.email || '';
    if (targetKolKey && ['EXPIRED', 'REJECTED', 'BLOCKED'].includes(target.status)) {
      setHistoryKolId(targetKolKey);
    }
    if (target.status === 'PENDING_APPROVAL') {
      setReviewingProposal(target);
      setReviewDiscountPercent(target.discountValue > 0 && target.discountValue <= 20 ? target.discountValue : 10);
    } else {
      setDetailCoupon(target);
      const baseDate = target.expiresAt ? new Date(target.expiresAt) : new Date(Date.now() + 14 * 86_400_000);
      setExtendExpiresAt(toVietnamDateTime(baseDate));
    }
  }, [reviewCouponId, coupons]);

  const handleCopy = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const handleKolSelect = (kolId: string) => {
    setSelectedKolId(kolId);
    if (!kolId) {
      setCustomCode('');
      return;
    }
    const kol = partnerKols.find((k) => k.id === kolId || k.userId === kolId);
    const kolNameClean = (kol?.fullName || 'KOL')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .slice(0, 10);
    setCustomCode(`${kolNameClean}${couponDiscountPercent}`);
  };

  const handleDiscountChange = (pct: number) => {
    setCouponDiscountPercent(pct);
    if (selectedKolId) {
      const kol = partnerKols.find((k) => k.id === selectedKolId || k.userId === selectedKolId);
      const kolNameClean = (kol?.fullName || 'KOL')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9]/g, '')
        .toUpperCase()
        .slice(0, 10);
      setCustomCode(`${kolNameClean}${pct}`);
    }
  };

  const handleIssueCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedKolId) {
      toast.error('Vui lòng chọn KOL cần cấp mã ưu đãi.');
      return;
    }
    if (!currentStoreId) {
      toast.error('Không tìm thấy thông tin gian hàng trực thuộc.');
      return;
    }

    const kol = partnerKols.find((k) => k.id === selectedKolId || k.userId === selectedKolId);
    const kolNameClean = (kol?.fullName || 'KOL')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase()
      .slice(0, 10);
    const fallbackCode = `${kolNameClean}${couponDiscountPercent}`;
    const finalCode = (customCode || fallbackCode).trim().toUpperCase();

    if (couponMaxDiscount < 10000 || couponMaxDiscount % 10000 !== 0) {
      toast.error('Mức giảm tối đa phải là bội số của 10.000 ₫, tối thiểu 10.000 ₫.');
      return;
    }
    const expiry = parseVietnamDateTime(couponExpiresAt);
    if (!Number.isFinite(expiry) || expiry <= Date.now()) {
      toast.error('Thời hạn của mã phải sau thời điểm hiện tại.');
      return;
    }

    setIssuingCoupon(true);
    try {
      await couponService.createStoreCoupon(currentStoreId, {
        code: finalCode,
        collaboratorId: kol?.id || kol?.userId || selectedKolId,
        discountType: 'PERCENTAGE',
        discountValue: couponDiscountPercent,
        maximumDiscountAmount: couponMaxDiscount,
        minimumOrderAmount: couponMinimum,
        expiresAt: new Date(expiry).toISOString(),
        scopeType: 'STORE_WIDE',
        benefitType: 'GOODS',
      } as any);

      toast.success(`Mã "${finalCode}" đang chờ System Manager duyệt.`);
      setIsIssueCouponOpen(false);
      setSelectedKolId('');
      setCustomCode('');
      await loadData(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Không thể tạo mã ưu đãi.');
    } finally {
      setIssuingCoupon(false);
    }
  };

  const handleConfirmApprove = async () => {
    if (!reviewingProposal || !currentStoreId || isApproving) return;
    if (reviewDiscountPercent < 3 || reviewDiscountPercent > 20) {
      toast.error('Mức giảm giá phải từ 3% đến tối đa 20%.');
      return;
    }
    const maximumDiscountAmount = Number(reviewMaxDiscount);
    const minimumOrderAmount = Number(reviewMinOrder);
    if (!Number.isSafeInteger(maximumDiscountAmount) || maximumDiscountAmount < 10000) {
      toast.error('Giảm tối đa / đơn phải từ 10.000₫ trở lên.');
      return;
    }
    if (!Number.isSafeInteger(minimumOrderAmount) || minimumOrderAmount < 0) {
      toast.error('Vui lòng nhập giá trị đơn tối thiểu hợp lệ.');
      return;
    }
    const expiresAt = parseVietnamDateTime(reviewExpiresAt);
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      toast.error('Chọn hạn dùng sau thời điểm hiện tại.');
      return;
    }
    setIsApproving(true);
    try {
      await couponService.approveCoupon(currentStoreId, reviewingProposal.id, {
        discountType: 'PERCENTAGE',
        discountValue: reviewDiscountPercent,
        maximumDiscountAmount,
        minimumOrderAmount,
        expiresAt: new Date(expiresAt).toISOString(),
      });
      toast.success('Đã gửi điều kiện mã để System Manager duyệt.');
      setReviewingProposal(null);
      await loadData(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Không thể phê duyệt mã.');
    } finally {
      setIsApproving(false);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectingProposal || !currentStoreId) return;
    if (!rejectReason.trim() || rejectReason.trim().length < 5) {
      toast.error('Lý do từ chối phải có ít nhất 5 ký tự.');
      return;
    }
    setIsRejecting(true);
    try {
      await couponService.rejectCoupon(currentStoreId, rejectingProposal.id, rejectReason.trim());
      toast.success(`Đã từ chối đề xuất mã "${rejectingProposal.displayCode}".`);
      setRejectingProposal(null);
      setRejectReason('');
      await loadData(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Không thể từ chối đề xuất mã.');
    } finally {
      setIsRejecting(false);
    }
  };

  // Filtered coupons: Lọc bỏ voucher freeship / voucher sàn rác cũ, chỉ hiển thị Coupon KOL Attribution hợp lệ
  const validKolCoupons = useMemo(
    () =>
      coupons.filter((c: any) => {
        if (c.benefitType === 'SHIPPING' || (c.discountType === 'PERCENTAGE' && Number(c.discountValue) >= 100)) return false;
        if (!c.collaborator && !c.collaboratorId) return false;
        return true;
      }),
    [coupons],
  );

  useEffect(() => { onCouponCount?.(validKolCoupons.length); }, [onCouponCount, validKolCoupons.length]);
  const [voucherNow, setVoucherNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setVoucherNow(Date.now()), 60000);
    return () => window.clearInterval(timer);
  }, []);
  const couponFilterCounts = useMemo(() => {
    let pending = 0;
    let active = 0;
    let history = 0;
    for (const c of validKolCoupons) {
      if (['PENDING_APPROVAL', 'PENDING_ADMIN_APPROVAL'].includes(c.status)) pending++;
      else if (['ACTIVE', 'EXPIRING'].includes(voucherState(c, voucherNow))) active++;
      else if (['PAUSED', 'PENDING_BLOCK_APPROVAL'].includes(c.status)) continue;
      else history++;
    }
    return { all: validKolCoupons.length, pending, active, history };
  }, [validKolCoupons, voucherNow]);

  const filteredCoupons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return validKolCoupons.filter((c: any) => {
      const state = voucherState(c, voucherNow);
      if (statusFilter === 'PENDING') {
        if (!['PENDING_APPROVAL', 'PENDING_ADMIN_APPROVAL'].includes(state)) return false;
      } else if (statusFilter === 'ACTIVE') {
        if (!['ACTIVE', 'EXPIRING'].includes(state)) return false;
      } else if (statusFilter === 'HISTORY') {
        if (!['EXPIRED', 'EXHAUSTED', 'REJECTED', 'BLOCKED'].includes(state)) return false;
      } else if (statusFilter !== 'ALL' && state !== statusFilter) return false;

      if (!q) return true;
      return (
        c.displayCode?.toLowerCase().includes(q) ||
        c.codeNormalized?.toLowerCase().includes(q) ||
        c.collaborator?.fullName?.toLowerCase().includes(q) ||
        c.collaborator?.email?.toLowerCase().includes(q)
      );
    });
  }, [validKolCoupons, statusFilter, searchQuery, voucherNow]);

  const kolGroups = useMemo(() => {
    const partnerById = new Map<string, any>();
    for (const p of partnerKols) {
      if (p?.id) partnerById.set(p.id, p);
    }

    const groups = new Map<
      string,
      {
        kolId: string;
        fullName: string;
        email: string;
        avatarUrl: string;
        tier: string;
        pendingProposals: CreatorCoupon[];
        activeCoupons: CreatorCoupon[];
        historyCoupons: CreatorCoupon[];
      }
    >();

    for (const c of filteredCoupons) {
      const kolId = c.collaboratorId || c.collaborator?.id || c.collaborator?.email || 'unknown';
      const partner = partnerById.get(kolId);
      let group = groups.get(kolId);
      if (!group) {
        group = {
          kolId,
          fullName: c.collaborator?.fullName || partner?.fullName || 'KOL Đối Tác',
          email: c.collaborator?.email || partner?.email || '',
          avatarUrl:
            c.collaborator?.avatarUrl ||
            c.collaborator?.collaboratorProfile?.avatarUrl ||
            partner?.avatarUrl ||
            '',
          tier:
            c.collaborator?.collaboratorProfile?.tier?.name ||
            partner?.tier ||
            '',
          pendingProposals: [],
          activeCoupons: [],
          historyCoupons: [],
        };
        groups.set(kolId, group);
      } else if (!group.avatarUrl) {
        group.avatarUrl =
          c.collaborator?.avatarUrl ||
          c.collaborator?.collaboratorProfile?.avatarUrl ||
          partner?.avatarUrl ||
          '';
      }

      if (['PENDING_APPROVAL', 'PENDING_ADMIN_APPROVAL'].includes(c.status)) {
        group.pendingProposals.push(c);
      } else if (['ACTIVE', 'PENDING_BLOCK_APPROVAL', 'PAUSED'].includes(c.status)) {
        group.activeCoupons.push(c);
      } else {
        group.historyCoupons.push(c);
      }
    }

    return Array.from(groups.values()).sort((a, b) => {
      if (a.pendingProposals.length > 0 && b.pendingProposals.length === 0) return -1;
      if (a.pendingProposals.length === 0 && b.pendingProposals.length > 0) return 1;
      if (a.activeCoupons.length > 0 && b.activeCoupons.length === 0) return -1;
      if (a.activeCoupons.length === 0 && b.activeCoupons.length > 0) return 1;
      return a.fullName.localeCompare(b.fullName, 'vi');
    });
  }, [filteredCoupons, partnerKols]);

  const rows = kolGroups.flatMap(group =>
    [...group.pendingProposals, ...group.activeCoupons, ...group.historyCoupons].map(coupon => ({group, coupon})));
  const pageCount = Math.max(1, Math.ceil(rows.length / 10));
  const currentPage = Math.min(pageCount, page);
  const stats = [
    ['Tổng mã ưu đãi', couponFilterCounts.all, Ticket, 'ALL'],
    ['Đang hoạt động', couponFilterCounts.active, CheckCircle2, 'ACTIVE'],
    ['Chờ duyệt', couponFilterCounts.pending, Clock, 'PENDING'],
    ['Tổng lượt dùng', validKolCoupons.reduce((sum,c)=>sum + Number(c.usageCount || 0),0), ShoppingBag, null],
  ] as const;
  const historyGroup = kolGroups.find(group => group.kolId === historyKolId);

  const openCouponDetail = (c: CreatorCoupon) => {
    setDetailCoupon(c);
    setEditDiscount(String(c.discountValue));
    setEditCap(String(c.maximumDiscountAmount ?? 50000));
    setEditMinimum(String(c.minimumOrderAmount ?? 0));
    const baseDate = c.expiresAt ? new Date(c.expiresAt) : new Date(Date.now() + 14 * 86_400_000);
    setExtendExpiresAt(toVietnamDateTime(baseDate));
    setShowBlockInput(false);
    setBlockReasonInput('');
  };

  const renderStatusBadge = (status: string, blockedReason?: string | null) => {
    if (status === 'ACTIVE') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FBF5EB] text-[#8C6226] border border-[#EEDFC6]">
          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
          Đang hoạt động
        </span>
      );
    }
    if (status === 'PAUSED') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full border border-[#EAE4D7] bg-[#FAF8F5] px-2.5 py-0.5 text-[11px] font-semibold text-[#655A49]">
          <Pause className="h-3 w-3" />
          Tạm ngưng
        </span>
      );
    }
    if (status === 'PENDING_APPROVAL') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
          <Clock className="w-3 h-3 text-amber-600" />
          Chờ Shop duyệt
        </span>
      );
    }
    if (status === 'PENDING_ADMIN_APPROVAL') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
          <Clock className="w-3 h-3 text-amber-600" />
          Chờ vận hành duyệt
        </span>
      );
    }
    if (status === 'PENDING_BLOCK_APPROVAL') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-[#92400E] border border-amber-200">
          <Clock className="w-3 h-3 text-[#D97706]" />
          Chờ Vận hành duyệt ngừng
        </span>
      );
    }
    if (status === 'REJECTED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
          <XCircle className="w-3 h-3 text-rose-600" />
          Đã từ chối
        </span>
      );
    }
    if (status === 'BLOCKED') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-[#DC2626] border border-rose-200">
          <XCircle className="w-3 h-3 text-[#DC2626]" />
          {blockedReason?.startsWith('Đã thay thế bởi mã định danh mới:') ? 'Đã thay thế' : 'Đã khóa'}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-stone-100 text-stone-600 border border-stone-200">
        <Clock className="w-3 h-3" />
        Đã thay thế / Hết hạn
      </span>
    );
  };

  return (
    <div className="space-y-4 animate-in fade-in-50 duration-200">
      {loadError && (
        <div role="alert" className="rounded-xl border border-[#EEDFC6] bg-white p-4 text-sm text-[#DC2626]">
          {loadError}
          <button
            type="button"
            disabled={isRefreshing}
            onClick={() => void loadData(true)}
            className="ml-2 inline-flex min-h-11 items-center font-semibold underline"
          >
            Thử lại
          </button>
        </div>
      )}
      {/* Sub-navigation tabs: Chuẩn 2 Trụ Cột Đãi Ngộ KOL */}
      {!hideNavigation && (
        <div className="grid w-full grid-cols-1 gap-4 lg:grid-cols-2">
          <div
            className="w-full rounded-2xl border border-[#EAE4D7] bg-white p-2"
            role="group"
            aria-label="Chức năng đãi ngộ KOL"
          >
            <div className="relative grid grid-cols-2 items-stretch gap-4 before:pointer-events-none before:absolute before:bottom-2 before:left-1/2 before:top-2 before:w-px before:-translate-x-1/2 before:bg-[#EAE4D7]">
              <button
                type="button"
                aria-pressed={activeSection === 'coupons'}
                onClick={() => setActiveSection('coupons')}
                className={`inline-flex min-h-12 min-w-0 items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-medium leading-5 transition-colors ${activeSection === 'coupons' ? 'border-[#EEDFC6] bg-[#FBF5EB] text-[#715126]' : 'border-transparent bg-white text-[#7D715E] hover:bg-[#FAF8F5]'}`}
              >
                <Tag
                  className={`w-3.5 h-3.5 ${activeSection === 'coupons' ? 'text-[#B88E4F]' : 'text-[#7D715E]'}`}
                />
                <span>Mã ưu đãi KOL</span>
                <span className="inline-flex min-w-5 items-center justify-center rounded-md bg-[#F3EFE6] px-1.5 py-0.5 text-[10px] leading-4 text-[#7D715E] tabular-nums">
                  {validKolCoupons.length}
                </span>
              </button>

              <button
                type="button"
                aria-pressed={activeSection === 'milestones'}
                onClick={() => setActiveSection('milestones')}
                className={`inline-flex min-h-12 min-w-0 items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-medium leading-5 transition-colors ${activeSection === 'milestones' ? 'border-[#EEDFC6] bg-[#FBF5EB] text-[#715126]' : 'border-transparent bg-white text-[#7D715E] hover:bg-[#FAF8F5]'}`}
              >
                <Trophy
                  className={`w-3.5 h-3.5 ${activeSection === 'milestones' ? 'text-[#B88E4F]' : 'text-[#7D715E]'}`}
                />
                <span>Thưởng mốc tháng</span>
              </button>
            </div>
          </div>
        </div>
      )}
      {/* SECTION 1: ATTRIBUTION COUPONS (GROUPED BY KOL) */}
      {activeSection === 'coupons' && (
        <div className="shop-price-list kol-code-list space-y-3">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {stats.map(([label, value, Icon, filter]) => {
              const body = (
                <>
                  <span className="flex items-center justify-between gap-1 text-sm font-semibold">
                    {label}
                    <span className="rounded-md bg-[#FBF5EB] p-2 text-[#B88E4F]">
                      <Icon size={18} />
                    </span>
                  </span>
                  <strong className="text-2xl font-semibold tabular-nums">
                    {loading || loadError ? '—' : value.toLocaleString('vi-VN')}
                  </strong>
                </>
              );
              const style =
                'flex min-h-[118px] flex-col justify-between gap-3 rounded-lg border border-[#EAE4D7] bg-white p-3 text-left sm:p-4';
              return filter ? (
                <button
                  key={label}
                  type="button"
                  aria-pressed={statusFilter === filter}
                  className={
                    style + ' hover:border-[#C59B58] aria-pressed:border-[#C59B58] aria-pressed:bg-[#FBF5EB]'
                  }
                  onClick={() => {
                    setPage(1);
                    setStatusFilter(filter);
                  }}
                >
                  {body}
                </button>
              ) : (
                <div key={label} className={style}>
                  {body}
                </div>
              );
            })}
          </div>
          <section className="min-w-0 rounded-lg border border-[#EAE4D7] bg-white">
            <div className="flex flex-wrap items-center gap-3 p-3 sm:px-4">
              <h2 className="mr-auto flex items-center gap-2 text-lg font-bold">
                <Ticket size={21} color="#B88E4F"/>Voucher độc quyền
                <span className="rounded-md bg-[#FBF5EB] px-2 text-sm text-[#805B27]">{rows.length}</span>
              </h2>
              <div className="relative w-full lg:max-w-[32%]">
                <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#7D715E]" />
                <input
                  type="text"
                  placeholder="Tìm KOL, email, mã voucher..."
                  value={searchQuery}
                  onChange={(e) => {
                    setPage(1);
                    setSearchQuery(e.target.value);
                  }}
                  aria-label="Tìm theo mã coupon hoặc tên KOL"
                  className="h-11 w-full rounded-xl border border-[#EAE4D7] bg-white pl-9 pr-3 text-sm text-[#1A1612] outline-none focus:border-[#C59B58] focus:ring-2 focus:ring-[#FBF5EB]"
                />
              </div>
              <div className="relative w-full lg:w-[190px]">
                <select
                  aria-label="Lọc trạng thái mã ưu đãi"
                  value={statusFilter}
                  onChange={(event) => {
                    setPage(1);
                    setStatusFilter(event.target.value);
                  }}
                  className="flex h-11 w-full appearance-none items-center [&::picker-icon]:hidden rounded-xl border border-[#EAE4D7] bg-white py-0 pl-3 pr-9 text-sm leading-normal [background-image:none]!"
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  <option value="PENDING">Chờ duyệt ({couponFilterCounts.pending})</option>
                  <option value="ACTIVE">Đang hoạt động ({couponFilterCounts.active})</option>
                  <option value="EXPIRING">Sắp hết hạn</option>
                  <option value="EXHAUSTED">Đã hết lượt</option>
                  <option value="PAUSED">Tạm ngưng</option>
                  <option value="PENDING_BLOCK_APPROVAL">Chờ duyệt ngưng</option>
                  <option value="HISTORY">Lịch sử ({couponFilterCounts.history})</option>
                  <option value="EXPIRED">Hết hạn</option>
                  <option value="BLOCKED">Đã khóa / thay thế</option>
                  <option value="REJECTED">Đã từ chối</option>
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-[#7D715E]"
                />
              </div>
              {!hideNavigation && <button onClick={() => setIsIssueCouponOpen(true)}>Cấp mã độc quyền</button>}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] table-fixed text-center text-[13px] tabular-nums">
                <thead className="bg-[#F3EFE6]">
                  <tr className="h-[46px] [&>th]:font-semibold">
                    <th className="w-[22%] pl-4 text-left">Đối tác KOL</th>
                    <th className="w-[16%] text-left">Mã voucher</th>
                    <th className="w-[10%]">Mức giảm</th>
                    <th className="w-[9%]">Lượt dùng</th>
                    <th className="w-[13%]">Thời hạn</th>
                    <th className="w-[17%]">Trạng thái</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice((currentPage - 1) * 10, currentPage * 10).map(({ group, coupon }) => {
                    const code = coupon.displayCode || coupon.codeNormalized;
                    const pending = coupon.status === 'PENDING_APPROVAL';
                    const state = voucherState(coupon, voucherNow);
                    const attention = pending || state === 'EXPIRING';
                    const used = Number(coupon.usageCount || 0);
                    const limit = Number(coupon.usageLimitTotal || 0);
                    const id = 'coupon-actions-' + coupon.id;
                    return (
                      <tr key={coupon.id} className="h-[74px] border-b border-[#EAE4D7] hover:bg-[#FAF8F5]">
                        <td className="px-4 text-left">
                          <div className="flex items-center gap-3">
                            {group.avatarUrl && !avatarErrorByKol[group.kolId] ? (
                              <img
                                alt=""
                                src={group.avatarUrl}
                                className="size-10 shrink-0 rounded-md object-cover"
                                onError={() => setAvatarErrorByKol((prev) => ({ ...prev, [group.kolId]: true }))}
                              />
                            ) : (
                              <span className="grid size-10 shrink-0 place-items-center rounded-md bg-[#FBF5EB] font-semibold text-[#93672D]">
                                {group.fullName
                                  .trim()
                                  .split(/\s+/)
                                  .slice(-2)
                                  .map((part) => part[0])
                                  .join('')
                                  .toUpperCase()}
                              </span>
                            )}
                            <div className="min-w-0">
                              <p title={group.fullName} className="truncate text-sm font-semibold">
                                {group.fullName}
                              </p>
                              <p title={group.email} className="truncate text-xs text-[#7D715E]">
                                {group.email}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td>
                          <button
                            type="button"
                            aria-label={'Sao chép mã ' + code}
                            title={code}
                            className="flex max-w-full items-center gap-2 font-mono font-semibold text-[#805B27]"
                            onClick={() => handleCopy(code)}
                          >
                            <span className="truncate">{code}</span>
                            {copiedCode === code ? <Check size={14} /> : <Copy className="shrink-0" size={14} />}
                          </button>
                        </td>
                        <td className="font-semibold text-[#93672D]">
                          {coupon.discountType === 'FIXED_AMOUNT'
                            ? Number(coupon.discountValue).toLocaleString('vi-VN') + ' ₫'
                            : coupon.discountValue + '%'}
                        </td>
                        <td
                          title={
                            coupon.usageLimitTotal ? 'Giới hạn ' + coupon.usageLimitTotal + ' lượt' : undefined
                          }
                        >
                          <div className="mx-auto w-20 max-w-full">
                            {used}{limit > 0 && <>
                              /{limit}
                              <div className="mt-1 h-1 overflow-hidden rounded-sm bg-[#F3EFE6]">
                                <div className="h-full bg-[#C59B58]" style={{width: Math.min(100, used / limit * 100) + '%'}}/>
                              </div>
                            </>}
                          </div>
                        </td>
                        <td>
                          {coupon.expiresAt
                            ? new Date(coupon.expiresAt).toLocaleDateString('vi-VN', {
                                timeZone: 'Asia/Ho_Chi_Minh',
                              })
                            : 'Theo hợp đồng'}
                        </td>
                        <td>
                          <span className={'code-state state-' + state}>
                            {state === 'EXPIRING' ? <span><i className="voucher-dot"/>Sắp hết hạn</span>
                              : state === 'EXHAUSTED' ? <span>Đã hết lượt</span>
                              : renderStatusBadge(state, coupon.blockedReason)}
                          </span>
                        </td>
                        <td>
                          <div className="code-actions voucher-actions">
                            <button
                              title="Xem hồ sơ"
                              aria-label={'Chi tiết mã ' + code}
                              onClick={() => openCouponDetail(coupon)}
                            >
                              Chi tiết
                            </button>
                            <button
                              title="Thao tác khác"
                              aria-label={'Thao tác khác ' + code}
                              popoverTarget={id}
                            >
                              <ChevronDown size={15} />
                              {attention && <i className="voucher-dot" aria-hidden="true"/>}
                            </button>
                            <div
                              id={id}
                              popover="auto"
                              className="code-menu"
                              onToggle={event => {
                                const menu = event.currentTarget;
                                const opened = menu.matches(':popover-open');
                                setOpenMenu(current => opened ? menu : current === menu ? null : current);
                              }}
                              onClick={(event) => {
                                if ((event.target as Element).closest('button')) event.currentTarget.hidePopover();
                              }}
                            >
                            <button
                              title="Nhắn tin"
                              aria-label={'Nhắn tin KOL ' + group.fullName}
                              onClick={() =>
                                navigate(
                                  '/merchant/kol-hub?kol=' + encodeURIComponent(group.kolId) + '&tab=messages',
                                )
                              }
                            >
                              <MessageSquare size={16} /> Nhắn tin
                            </button>
                              {pending && (
                                <>
                                  <button
                                    onClick={() => {
                                      setReviewingProposal(coupon);
                                      setReviewDiscountPercent(coupon.discountValue <= 5 ? 5 : 10);
                                    }}
                                  >
                                    <Check size={15} />
                                    Duyệt và gán %
                                  </button>
                                  <button
                                    onClick={() => {
                                      setRejectingProposal(coupon);
                                      setRejectReason('');
                                    }}
                                  >
                                    <X size={15} />
                                    Từ chối
                                  </button>
                                </>
                              )}
                              <button
                                onClick={() => {
                                  handleKolSelect(group.kolId);
                                  setIsIssueCouponOpen(true);
                                }}
                              >
                                <Plus size={15} />
                                Cấp mã mới
                              </button>
                              {group.historyCoupons.length > 0 && (
                                <button
                                  aria-label={'Lịch sử mã của ' + group.fullName}
                                  onClick={() => setHistoryKolId(group.kolId)}
                                >
                                  <History size={15} />
                                  Lịch sử mã
                                </button>
                              )}
                              <ShopCouponPauseButton
                                storeId={currentStoreId}
                                coupon={coupon}
                                onUpdated={(updated) => {
                                  const applyStatus = (item: CreatorCoupon) =>
                                    item.id === updated.id ? { ...item, status: updated.status } : item;
                                  setCoupons((current) => current.map(applyStatus));
                                  setDetailCoupon((current) => (current ? applyStatus(current) : current));
                                  if (lastCreatorIncentivesSnapshot?.currentStoreId === currentStoreId) {
                                    lastCreatorIncentivesSnapshot.coupons =
                                      lastCreatorIncentivesSnapshot.coupons.map(applyStatus);
                                  }
                                }}
                              />
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {!rows.length && (
              <p className="p-8 text-center text-sm text-[#7D715E]">
                {loading
                  ? 'Đang tải mã ưu đãi…'
                  : loadError
                    ? 'Chưa tải được danh sách mã.'
                    : 'Không có mã ưu đãi phù hợp.'}
              </p>
            )}
            {pageCount > 1 && (
              <nav aria-label="Phân trang mã ưu đãi" className="code-actions justify-end! p-3">
                <button
                  aria-label="Trang trước"
                  disabled={currentPage === 1}
                  onClick={() => setPage(currentPage - 1)}
                >
                  <ChevronLeft size={16} />
                </button>
                {Array.from(
                  { length: Math.min(pageCount, 3) },
                  (_, i) => Math.max(1, Math.min(currentPage - 1, pageCount - 2)) + i,
                ).map((n) => (
                  <button key={n} aria-current={n === currentPage ? 'page' : undefined} onClick={() => setPage(n)}>
                    {n}
                  </button>
                ))}
                <button
                  aria-label="Trang sau"
                  disabled={currentPage === pageCount}
                  onClick={() => setPage(currentPage + 1)}
                >
                  <ChevronRight size={16} />
                </button>
              </nav>
            )}
          </section>
        </div>
      )}

      {/* SECTION 2: MONTHLY MILESTONE RULES (FR-09) - CHUẨN DOANH SỐ THÁNG */}
      {activeSection === 'milestones' && (
        <ShopMonthlyBonusPanel storeId={currentStoreId} onChanged={onMilestonesChanged} />
      )}

      {isIssueCouponOpen && (
        <IssueKolCouponModal
          partners={partnerKols}
          selectedId={selectedKolId}
          code={customCode}
          discount={couponDiscountPercent}
          maxDiscount={couponMaxDiscount}
          minimumOrder={couponMinimum}
          onMinimumOrder={setCouponMinimum}
          expiresAt={couponExpiresAt}
          busy={issuingCoupon}
          onSelect={handleKolSelect}
          onCode={setCustomCode}
          onDiscount={handleDiscountChange}
          onMaxDiscount={setCouponMaxDiscount}
          onExpiresAt={setCouponExpiresAt}
          onClose={() => setIsIssueCouponOpen(false)}
          onSubmit={handleIssueCoupon}
        />
      )}

      {reviewingProposal && (
        <Modal
          isOpen
          stickyHeader
          maxWidth="2xl"
          title="Xét duyệt mã KOL"
          icon={<Ticket size={18} aria-hidden="true" />}
          onClose={() => {
            if (!isApproving) setReviewingProposal(null);
          }}
          bodyClassName="space-y-4"
          footer={
            <div className="flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                disabled={isApproving}
                onClick={() => setReviewingProposal(null)}
                className="min-h-10 min-w-24 rounded-[10px] border border-[#EAE4D7] bg-white px-4 text-sm font-medium text-[#7D715E] hover:bg-[#FAF8F5] disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmApprove}
                disabled={isApproving}
                className="inline-flex min-h-10 min-w-36 items-center justify-center gap-2 rounded-[10px] border border-[#EEDFC6] bg-[#FBF5EB] px-4 text-sm font-semibold text-[#1A1612] hover:bg-[#F3EFE6] disabled:opacity-50"
              >
                <Check size={16} aria-hidden="true" />
                {isApproving ? 'Đang xử lý…' : 'Gửi duyệt'}
              </button>
            </div>
          }
        >
          <dl className="m-0 grid gap-3 rounded-[14px] border border-[#EEDFC6] bg-[#FBF5EB] p-3.5 sm:grid-cols-[1fr_1.4fr_1.2fr] sm:gap-0 sm:divide-x sm:divide-[#EEDFC6] sm:px-0">
            <div className="min-w-0 sm:px-4">
              <dt className="text-xs text-[#7D715E]">Mã đề xuất</dt>
              <dd className="m-0 mt-1 break-all font-mono text-base font-bold text-[#79592C]">
                {reviewingProposal.displayCode || reviewingProposal.codeNormalized}
              </dd>
            </div>
            <div className="min-w-0 sm:px-4">
              <dt className="text-xs text-[#7D715E]">KOL đề xuất</dt>
              <dd className="m-0 mt-1 wrap-anywhere text-sm font-semibold">
                {reviewingProposal.collaborator?.fullName || 'KOL đối tác'}
              </dd>
            </div>
            <div className="min-w-0 sm:px-4">
              <dt className="text-xs text-[#7D715E]">Phạm vi mã</dt>
              <dd className="m-0 mt-1 text-sm font-semibold wrap-anywhere">
                {describeCouponScope(reviewingProposal)}
              </dd>
            </div>
          </dl>

          <fieldset disabled={isApproving} className="m-0 grid min-w-0 gap-4 border-0 p-0">
            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="review-coupon-discount" className="text-sm font-semibold">
                  Mức giảm
                </label>
                <span className="text-xs text-[#7D715E]">3%–20%</span>
              </div>
              <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                {[5, 10, 15, 20].map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    aria-pressed={reviewDiscountPercent === pct}
                    onClick={() => setReviewDiscountPercent(pct)}
                    className="min-h-10 min-w-0 rounded-[10px] border border-[#EAE4D7] bg-white px-1 text-xs font-semibold text-[#79592C] transition-colors hover:bg-[#FAF8F5] aria-pressed:border-[#C59B58] aria-pressed:bg-[#FBF5EB]"
                  >
                    {pct}%
                  </button>
                ))}
                <div className="flex min-w-0 items-center gap-0.5 rounded-[10px] border border-[#EAE4D7] bg-white px-1.5 focus-within:border-[#C59B58] sm:gap-1 sm:px-2">
                  <input
                    id="review-coupon-discount"
                    type="number"
                    min={3}
                    max={20}
                    value={reviewDiscountPercent || ''}
                    onChange={(event) => setReviewDiscountPercent(Number(event.target.value))}
                    className="w-full min-w-0 appearance-none bg-transparent text-center text-xs font-semibold outline-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <span aria-hidden="true" className="text-xs text-[#7D715E]">
                    %
                  </span>
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
                Giảm tối đa / đơn
                <span className="flex min-h-11 items-center gap-2 rounded-[10px] border border-[#EAE4D7] bg-white px-3 focus-within:border-[#C59B58]">
                  <VndAmountInput
                    value={reviewMaxDiscount}
                    onAmountChange={setReviewMaxDiscount}
                    className="w-full min-w-0 bg-transparent tabular-nums outline-none"
                  />
                  <span className="text-xs font-normal text-[#7D715E]">₫</span>
                </span>
              </label>
              <label className="grid min-w-0 gap-1.5 text-sm font-semibold">
                Đơn tối thiểu
                <span className="flex min-h-11 items-center gap-2 rounded-[10px] border border-[#EAE4D7] bg-white px-3 focus-within:border-[#C59B58]">
                  <VndAmountInput
                    value={reviewMinOrder}
                    onAmountChange={setReviewMinOrder}
                    className="w-full min-w-0 bg-transparent tabular-nums outline-none"
                  />
                  <span className="text-xs font-normal text-[#7D715E]">₫</span>
                </span>
              </label>
            </div>

            <div className="min-w-0">
              <DateTimePicker
                label="Hạn dùng"
                popoverTitle="Giờ Việt Nam (UTC+7)"
                value={reviewExpiresAt}
                onChange={setReviewExpiresAt}
                minDateTime={toVietnamDateTime(new Date())}
                getCurrentDate={vietnamPickerNow}
                inlinePopoverRef={reviewCalendarRef}
                disabled={isApproving}
                compact
                smallCalendar
                required
              />
              <div ref={reviewCalendarRef} className="mt-2 empty:hidden" />
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-[10px] border border-[#EAE4D7] bg-[#FAF8F5] px-3 py-2.5 text-xs">
            <strong className="text-[#79592C]">Kích hoạt sau khi System Manager duyệt</strong>
            <span className="text-[#7D715E]">· Không giới hạn tổng lượt dùng · Shop chịu chi phí giảm giá</span>
          </div>
        </Modal>
      )}

      {/* Modal Từ Chối Đề Xuất Mã KOL */}
      {rejectingProposal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl shadow-2xl border border-[#EAE4D7] w-full max-w-md p-5 sm:p-6 text-left animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between gap-3 mb-4 pb-3 border-b border-[#EAE4D7]">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center shrink-0">
                  <XCircle className="w-4 h-4" />
                </span>
                <div>
                  <h3 className="text-base font-extrabold text-[#1A1612] m-0">Từ chối đề xuất mã</h3>
                  <p className="text-xs text-[#7D715E] m-0 mt-0.5">Nhập lý do gửi phản hồi tới KOL</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRejectingProposal(null)}
                className="w-8 h-8 rounded-lg text-[#7D715E] hover:bg-[#FAF8F5] flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4">
              <p className="text-xs text-[#7D715E] m-0">
                Bạn đang từ chối mã <strong>{rejectingProposal.displayCode}</strong> do KOL{' '}
                <strong>{rejectingProposal.collaborator?.fullName}</strong> đề xuất.
              </p>

              <div>
                <label className="text-xs font-bold text-[#1A1612] block mb-1">
                  Lý do từ chối <span className="text-[#DC2626]">*</span>
                </label>
                <textarea
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  placeholder="Ví dụ: Tên mã chưa phù hợp với quy chuẩn nhận diện thương hiệu gian hàng, vui lòng đề xuất lại..."
                  rows={3}
                  className="w-full p-2.5 text-xs bg-[#FAF8F5] border border-[#EAE4D7] rounded-xl focus:bg-white focus:border-[#C59B58] outline-none"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-3 border-t border-[#EAE4D7]">
                <button
                  type="button"
                  onClick={() => setRejectingProposal(null)}
                  className="px-4 py-2 rounded-xl border border-[#EAE4D7] text-xs font-semibold text-[#7D715E] hover:bg-[#F3EFE6] transition cursor-pointer"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReject}
                  disabled={isRejecting || rejectReason.trim().length < 5}
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-2xs transition cursor-pointer disabled:opacity-50"
                >
                  {isRejecting ? 'Đang gửi...' : 'Xác nhận từ chối'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {activeSection === 'coupons' && historyGroup && !detailCoupon && (
        <Modal
          isOpen
          stickyHeader
          maxWidth="3xl"
          title="Lịch sử mã ưu đãi"
          subtitle={`${historyGroup.fullName} · ${historyGroup.historyCoupons.length} mã`}
          bodyClassName="!p-0"
          onClose={() => setHistoryKolId(null)}
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead className="bg-[#FAF8F5] text-[#7D715E]">
                <tr>
                  {['Mã ưu đãi', 'Mức giảm', 'Lượt dùng', 'Thời hạn', 'Trạng thái', 'Thao tác'].map((label) => (
                    <th key={label} scope="col" className="px-4 py-2.5 font-semibold last:text-right">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE4D7]">
                {historyGroup.historyCoupons.map((c) => (
                  <tr key={c.id} className="hover:bg-[#FAF8F5] transition">
                    <td className="w-[28%] px-4 py-2.5">
                      <span className="whitespace-nowrap font-mono font-semibold text-[#715126]">
                        {c.displayCode || c.codeNormalized}
                      </span>
                    </td>
                    <td className="w-[14%] px-4 py-2.5 font-mono text-[#7D715E] tabular-nums">
                      {c.discountType === 'FIXED_AMOUNT'
                        ? `-${Number(c.discountValue).toLocaleString('vi-VN')} ₫`
                        : `-${c.discountValue}%`}
                    </td>
                    <td className="w-[12%] px-4 py-2.5 font-mono text-[#7D715E] tabular-nums">
                      {c.usageCount || 0}
                      {c.usageLimitTotal ? `/${c.usageLimitTotal}` : ''} lượt
                    </td>
                    <td className="w-[16%] px-4 py-2.5 text-[11px] text-[#7D715E] tabular-nums">
                      {c.expiresAt
                        ? new Date(c.expiresAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })
                        : 'Theo Hợp đồng VIP'}
                    </td>
                    <td className="w-[16%] px-4 py-2.5">{renderStatusBadge(c.status, c.blockedReason)}</td>
                    <td className="w-[14%] px-4 py-2.5 text-right">
                      <button
                        type="button"
                        aria-label={`Chi tiết mã ${c.displayCode || c.codeNormalized}`}
                        onClick={() => openCouponDetail(c)}
                        className="px-2.5 py-1 rounded-md border border-[#EAE4D7] bg-white text-[#7D715E] text-[11px] font-semibold hover:bg-[#FAF8F5] hover:text-[#1A1612] transition cursor-pointer"
                      >
                        Xem chi tiết
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Modal>
      )}

      {/* Modal Xem Chi Tiết / Gia Hạn / Khóa Mã KOL */}
      {detailCoupon && (
        <Modal
          isOpen
          onClose={() => {
            if (!isUpdatingPolicy && !isBlockingCoupon) setDetailCoupon(null);
          }}
          title={<span className="voucher-title">
            Chi tiết voucher
            <button type="button" title="Sao chép mã" onClick={() => handleCopy(detailCoupon.displayCode || detailCoupon.codeNormalized)}>
              <span className="truncate">{detailCoupon.displayCode || detailCoupon.codeNormalized}</span>
              {copiedCode === (detailCoupon.displayCode || detailCoupon.codeNormalized) ? <Check size={17}/> : <Copy size={17}/>}
            </button>
            <span className="voucher-status">{renderStatusBadge(detailCoupon.status, detailCoupon.blockedReason)}</span>
          </span>}
          icon={<Ticket size={19} aria-hidden="true" />}
          maxWidth="4xl"
          className="shop-coupon-detail-dialog voucher-detail"
          overlayClassName="p-4"
          bodyClassName="p-4 sm:p-5"
          stickyHeader
          footer={
            ['ACTIVE', 'PAUSED'].includes(detailCoupon.status) ? (
              <div className="voucher-footer">
                <button
                  type="button"
                  aria-expanded={showBlockInput}
                  aria-controls="shop-coupon-block-form"
                  disabled={isUpdatingPolicy || isBlockingCoupon}
                  onClick={() => {
                    if (showBlockInput) setBlockReasonInput('');
                    setShowBlockInput(!showBlockInput);
                  }}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-[#FECACA] bg-white px-3.5 text-xs font-semibold text-[#991B1B] hover:bg-[#FEF2F2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DC2626] enabled:cursor-pointer disabled:opacity-50"
                >
                  <XCircle size={14} aria-hidden="true" /> {showBlockInput ? 'Hủy yêu cầu' : 'Yêu cầu ngừng mã'}
                </button>
                {!showBlockInput && <>
                  <button type="button" disabled={isUpdatingPolicy || isBlockingCoupon} onClick={() => setDetailCoupon(null)}>Hủy</button>
                  {!detailCoupon.pendingPolicy && (
                      <button
                        type="button"
                        disabled={isUpdatingPolicy || isBlockingCoupon || !canSaveExpiry}
                        onClick={async () => {
                          if (!currentStoreId || !canSaveExpiry || isUpdatingPolicy || isBlockingCoupon) return;
                          setIsUpdatingPolicy(true);
                          try {
                            await couponService.updatePolicy(currentStoreId, detailCoupon.id, {
                              discountValue: Number(editDiscount),
                              maximumDiscountAmount: Number(editCap),
                              minimumOrderAmount: Number(editMinimum),
                              expiresAt: new Date(selectedExpiry).toISOString(),
                            });
                            setDetailCoupon(null);
                            toast.success('Đã gửi chỉnh sửa để System Manager duyệt.');
                            await loadData(true);
                          } catch (err: any) {
                            toast.error(err?.response?.data?.message || 'Không thể lưu hạn dùng lúc này.');
                          } finally {
                            setIsUpdatingPolicy(false);
                          }
                        }}
                        className="voucher-save h-[42px] rounded-[10px] border border-[#EEDFC6] bg-[#FBF5EB] px-3.5 text-xs font-bold text-[#231D15] hover:bg-[#F3EFE6] enabled:cursor-pointer disabled:opacity-50"
                      >
                        <Send size={16}/> {isUpdatingPolicy ? 'Đang gửi…' : 'Gửi chỉnh sửa'}
                      </button>
                  )}
                </>}
              </div>
            ) : historyGroup ? (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setDetailCoupon(null)}
                  className="h-10 cursor-pointer rounded-lg border border-[#EAE4D7] px-4 text-sm font-medium hover:bg-[#FAF8F5]"
                >
                  Về lịch sử
                </button>
              </div>
            ) : undefined
          }
        >
          <div className="voucher-layout">
            <section aria-label="Thông tin mã">
              <h4><Info size={18}/>Thông tin hiện tại</h4>
              <div className="voucher-partner">
                <span>{(detailCoupon.collaborator?.fullName || 'KOL').trim().split(/\s+/).slice(-2).map(word => word[0]).join('').toUpperCase()}</span>
                <div><strong>{detailCoupon.collaborator?.fullName || 'Nhà sáng tạo'}</strong><p>Đối tác KOL</p></div>
              </div>
              <dl className="voucher-values">
                <div>
                  <dt>Mức giảm</dt>
                  <dd className="text-[#805920]">
                    {detailCoupon.discountType === 'PERCENTAGE'
                      ? `${Number(detailCoupon.discountValue)}%`
                      : `${Number(detailCoupon.discountValue).toLocaleString('vi-VN')} ₫`}
                  </dd>
                </div>
                <div>
                  <dt>Giảm tối đa / đơn</dt>
                  <dd>
                    {Number(detailCoupon.maximumDiscountAmount) > 0
                      ? `${Number(detailCoupon.maximumDiscountAmount).toLocaleString('vi-VN')} ₫`
                      : 'Không giới hạn'}
                  </dd>
                </div>
              </dl>
              <dl className="voucher-facts">
                <div>
                  <dt>Lượt dùng</dt>
                  <dd>
                    {detailCoupon.usageCount ?? 0}
                    {detailCoupon.usageLimitTotal ? ` / ${detailCoupon.usageLimitTotal}` : ''}
                  </dd>
                </div>
                <div>
                  <dt>Phạm vi</dt>
                  <dd className="wrap-anywhere">{describeCouponScope(detailCoupon)}</dd>
                </div>
                <div>
                  <dt>Đơn tối thiểu</dt>
                  <dd>
                    {Number(detailCoupon.minimumOrderAmount) > 0
                      ? `${Number(detailCoupon.minimumOrderAmount).toLocaleString('vi-VN')} ₫`
                      : 'Không yêu cầu'}
                  </dd>
                </div>
                <div>
                  <dt>Hạn dùng</dt>
                  <dd>
                    {detailCoupon.expiresAt ? (
                      <time dateTime={detailCoupon.expiresAt}>
                        <span >
                          {new Date(detailCoupon.expiresAt).toLocaleDateString('vi-VN', {
                            timeZone: 'Asia/Ho_Chi_Minh',
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                          })}
                        </span>
                        <span> · 
                          {new Date(detailCoupon.expiresAt).toLocaleTimeString('vi-VN', {
                            timeZone: 'Asia/Ho_Chi_Minh',
                            hourCycle: 'h23',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </time>
                    ) : (
                      'Không giới hạn'
                    )}
                  </dd>
                </div>
                {detailCoupon.budgetTotal != null && (
                  <div>
                    <dt>Ngân sách</dt>
                    <dd>{Number(detailCoupon.budgetTotal).toLocaleString('vi-VN')} ₫</dd>
                  </div>
                )}
              </dl>
            </section>

            {(detailCoupon.rejectedReason || detailCoupon.blockedReason) && (
              <div className="rounded-xl border border-[#EEDFC6] bg-white px-3.5 py-2.5">
                <p className="m-0 text-xs font-semibold text-[#1A1612]">Lý do xử lý</p>
                <p className="m-0 mt-0.5 text-xs leading-relaxed wrap-anywhere text-[#7D715E]">
                  {detailCoupon.blockedReason || detailCoupon.rejectedReason}
                </p>
              </div>
            )}
            {detailCoupon.status === 'PENDING_BLOCK_APPROVAL' && (
              <p className="rounded-lg bg-[#FBF5EB] px-3 py-2.5 text-[#805920]">
                Yêu cầu ngừng mã đang chờ System Manager duyệt.
              </p>
            )}

            {['ACTIVE', 'PAUSED'].includes(detailCoupon.status) && (
              <section aria-label="Hạn dùng và ngừng mã" className="voucher-edit">
                <h4><Pencil size={18}/>Chỉnh sửa điều kiện</h4>
                {detailCoupon.pendingPolicy ? (
                  <p className="text-xs text-[#79592C]">
                    Đang chờ System Manager duyệt. Điều kiện mới tự áp dụng sau khi duyệt.
                  </p>
                ) : (
                  <>
                    <div className="voucher-inputs">
                      {[
                        { label: 'Mức giảm', value: editDiscount, change: setEditDiscount, percent: detailCoupon.discountType === 'PERCENTAGE' },
                        { label: 'Giảm tối đa / đơn', value: editCap, change: setEditCap },
                        { label: 'Đơn tối thiểu', value: editMinimum, change: setEditMinimum },
                      ].map(({label, value, change, percent}) => (
                        <label key={label}>{label}
                          <span>
                            <input aria-label={label} type={percent ? 'number' : 'text'} inputMode="numeric"
                              value={percent || !value ? value : Number(value).toLocaleString('vi-VN')}
                              onChange={e => change(percent ? e.target.value : e.target.value.replace(/\D/g, ''))}/>
                            <b>{percent ? '%' : '₫'}</b>
                          </span>
                        </label>
                      ))}
                    </div>
                    <div className="grid min-w-0 gap-3">
                      <div className="flex justify-between gap-1 flex-wrap">Thời điểm hết hạn <small>Giờ Việt Nam</small></div>
                      <DateTimePicker
                        compact
                        smallCalendar
                        disabled={isUpdatingPolicy || isBlockingCoupon}
                        aria-label="Hạn dùng mới · Giờ Việt Nam"
                        popoverTitle="Chọn hạn dùng mới"
                        placeholder="Chọn hạn dùng mới"
                        value={extendExpiresAt}
                        onChange={setExtendExpiresAt}
                        getCurrentDate={vietnamPickerNow}
                        minDateTime={toVietnamDateTime(new Date(earliestExpiry))}
                        inline
                      />
                      <p className="flex items-center gap-2 text-xs text-[#7D715E]"><Info size={15}/>Thay đổi sẽ được gửi để xét duyệt.</p>
                    </div>
                  </>
                )}
                {showBlockInput && (
                  <div id="shop-coupon-block-form" className="space-y-2 border-t border-[#EAE4D7] pt-2.5">
                    <p className="m-0 text-[11px] text-[#7D715E]">
                      Mã giữ trạng thái hiện tại trong lúc chờ System Manager duyệt.
                    </p>
                    <input
                      type="text"
                      aria-label="Lý do đề nghị ngừng mã"
                      autoFocus
                      value={blockReasonInput}
                      onChange={(e) => setBlockReasonInput(e.target.value)}
                      placeholder="Nhập lý do đề nghị ngừng mã (tối thiểu 5 ký tự)..."
                      className="w-full h-9 px-2.5 rounded-xl border border-rose-200 bg-white text-xs text-[#1A1612] outline-none focus:border-rose-400"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        disabled={isBlockingCoupon || isUpdatingPolicy || blockReasonInput.trim().length < 5}
                        onClick={async () => {
                          if (!currentStoreId) return;
                          setIsBlockingCoupon(true);
                          try {
                            await couponService.blockCoupon(
                              currentStoreId,
                              detailCoupon.id,
                              blockReasonInput.trim(),
                            );
                            toast.success('Đã gửi yêu cầu ngừng mã tới Bộ phận Vận hành xét duyệt.');
                            setDetailCoupon(null);
                            await loadData(true);
                          } catch (err: any) {
                            toast.error(err?.response?.data?.message || 'Không thể gửi yêu cầu ngừng mã.');
                          } finally {
                            setIsBlockingCoupon(false);
                          }
                        }}
                        className="px-3 py-1 rounded-lg bg-[#C59B58] hover:bg-[#B88E4F] text-[#1A1612] text-[11px] font-bold disabled:opacity-50 cursor-pointer"
                      >
                        {isBlockingCoupon ? 'Đang gửi...' : 'Gửi yêu cầu ngừng'}
                      </button>
                    </div>
                  </div>
                )}
              </section>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
