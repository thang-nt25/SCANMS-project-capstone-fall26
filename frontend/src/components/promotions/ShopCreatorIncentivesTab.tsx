import './KolCodeList.css';
import { Modal } from '../ui/Modal';
import { registerPrivateCacheReset } from '@/utils/private-cache-session';
import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Tag, Ellipsis, ShoppingBag, ChevronLeft, ChevronRight, Pause,
  CalendarClock,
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
  Eye,
} from 'lucide-react';
import api from '../../services/api';
import { storeService } from '../../services/store.service';
import { couponService } from '../../services/coupon.service';
import { getStoreEntryPolicy } from '../../services/product-entry-policy.service';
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
  const [maxVoucherRate, setMaxVoucherRate] = useState<number>(10);
  const [policyCategoryName, setPolicyCategoryName] = useState<string>('');
  const [commissionReservePercent, setCommissionReservePercent] = useState<number | null>(null);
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

      const [couponsRes, pendingRes, partnersRes, entryPolicyRes] = await Promise.allSettled([
        sId ? couponService.getStoreCoupons(sId, { limit: 100 }) : api.get('/coupons'),
        sId ? couponService.getStoreCoupons(sId, { status: 'PENDING_APPROVAL', limit: 100 }) : Promise.resolve([]),
        api.get('/store-collaborators/shop', { params: sId ? { storeId: sId } : undefined, headers: { 'x-skip-cache': 'true' } }),
        sId ? getStoreEntryPolicy(sId) : Promise.reject(new Error('missing store')),
      ]);
      if (entryPolicyRes.status === 'fulfilled' && entryPolicyRes.value) {
        const pol = entryPolicyRes.value;
        const cap = Number(pol.categoryPolicy?.maxVoucherRate ?? pol.pricing?.voucherPercent ?? 10);
        if (Number.isFinite(cap) && cap >= 3) {
          setMaxVoucherRate(cap);
          setCouponDiscountPercent((prev) => Math.min(cap, Math.max(3, prev)));
          setReviewDiscountPercent((prev) => Math.min(cap, Math.max(3, prev)));
        }
        setPolicyCategoryName(pol.categoryName || '');
        if (Number.isFinite(Number(pol.pricing?.commissionPercent))) {
          setCommissionReservePercent(Number(pol.pricing.commissionPercent));
        }
      }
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
      setReviewDiscountPercent(
        target.discountValue >= 3 && target.discountValue <= maxVoucherRate
          ? target.discountValue
          : Math.min(10, maxVoucherRate),
      );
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
      toast.error('Vui lòng chọn CTV cần cấp mã ưu đãi.');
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

      toast.success(`Mã "${finalCode}" đang chờ Quản lý vận hành duyệt.`);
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
    if (reviewDiscountPercent < 3 || reviewDiscountPercent > maxVoucherRate) {
      toast.error(`Mức giảm giá phải từ 3% đến tối đa ${maxVoucherRate}% theo chính sách ngành.`);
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
      toast.success('Đã gửi điều kiện mã để Quản lý vận hành duyệt.');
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
  const couponFilterCounts = useMemo(() => {
    let pending = 0;
    let active = 0;
    let history = 0;
    for (const c of validKolCoupons) {
      if (['PENDING_APPROVAL', 'PENDING_ADMIN_APPROVAL'].includes(c.status)) pending++;
      else if (c.status === 'ACTIVE') active++;
      else if (['PAUSED', 'PENDING_BLOCK_APPROVAL'].includes(c.status)) continue;
      else history++;
    }
    return { all: validKolCoupons.length, pending, active, history };
  }, [validKolCoupons]);

  const filteredCoupons = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return validKolCoupons.filter((c: any) => {
      if (statusFilter === 'PENDING' && !['PENDING_APPROVAL', 'PENDING_ADMIN_APPROVAL'].includes(c.status)) return false;
      if (['ACTIVE','PAUSED','PENDING_BLOCK_APPROVAL'].includes(statusFilter) && c.status !== statusFilter) return false;
      if (
        statusFilter === 'HISTORY' &&
        !['EXPIRED', 'REJECTED', 'BLOCKED'].includes(c.status)
      )
        return false;

      if (['EXPIRED', 'BLOCKED', 'REJECTED'].includes(statusFilter) && c.status !== statusFilter) return false;

      if (!q) return true;
      return (
        c.displayCode?.toLowerCase().includes(q) ||
        c.codeNormalized?.toLowerCase().includes(q) ||
        c.collaborator?.fullName?.toLowerCase().includes(q) ||
        c.collaborator?.email?.toLowerCase().includes(q)
      );
    });
  }, [validKolCoupons, statusFilter, searchQuery]);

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
          fullName: c.collaborator?.fullName || partner?.fullName || 'CTV Đối Tác',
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

  const renderStatusBadge = (status: string, blockedReason?: string | null, expiresAt?: string | null) => {
    const effective = status === 'ACTIVE' && expiresAt && Date.parse(expiresAt) < Date.now() ? 'EXPIRED' : status;
    if (effective === 'ACTIVE') {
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
          Chờ cửa hàng duyệt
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
            aria-label="Chức năng đãi ngộ CTV"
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
                <span>Mã ưu đãi CTV</span>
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
              <h2 className="mr-auto text-lg font-bold">Danh sách mã ưu đãi</h2>
              <div className="relative w-full lg:max-w-[32%]">
                <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#7D715E]" />
                <input
                  type="text"
                  placeholder="Tìm CTV, email hoặc mã ưu đãi..."
                  value={searchQuery}
                  onChange={(e) => {
                    setPage(1);
                    setSearchQuery(e.target.value);
                  }}
                  aria-label="Tìm theo mã ưu đãi hoặc tên CTV"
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
              {!hideNavigation && <button onClick={() => setIsIssueCouponOpen(true)}>Phát hành mã cho CTV</button>}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1050px] table-fixed text-center text-[13px] tabular-nums">
                <thead className="bg-[#F3EFE6]">
                  <tr className="h-[46px] [&>th]:font-semibold">
                    <th className="w-[22%] pl-4 text-left">Nhà sáng tạo</th>
                    <th className="w-[16%] text-left">Mã ưu đãi</th>
                    <th className="w-[10%]">Mức giảm</th>
                    <th className="w-[9%]">Lượt dùng</th>
                    <th className="w-[13%]">Hạn sử dụng</th>
                    <th className="w-[17%]">Trạng thái</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice((currentPage - 1) * 10, currentPage * 10).map(({ group, coupon }) => {
                    const code = coupon.displayCode || coupon.codeNormalized;
                    const pending = coupon.status === 'PENDING_APPROVAL';
                    const id = 'coupon-actions-' + coupon.id;
                    return (
                      <tr key={coupon.id} className="h-[74px] border-b border-[#EAE4D7] hover:bg-[#FAF8F5]">
                        <td className="px-4 text-left">
                          <div className="flex items-center gap-3">
                            {group.avatarUrl && !avatarErrorByKol[group.kolId] ? (
                              <img
                                alt=""
                                src={group.avatarUrl}
                                className="size-10 shrink-0 object-cover"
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
                            ? '−' + Number(coupon.discountValue).toLocaleString('vi-VN') + ' ₫'
                            : '−' + coupon.discountValue + '%'}
                        </td>
                        <td
                          title={
                            coupon.usageLimitTotal ? 'Giới hạn ' + coupon.usageLimitTotal + ' lượt' : undefined
                          }
                        >
                          {coupon.usageCount || 0}
                        </td>
                        <td>
                          {coupon.expiresAt
                            ? new Date(coupon.expiresAt).toLocaleDateString('vi-VN', {
                                timeZone: 'Asia/Ho_Chi_Minh',
                              })
                            : 'Theo hợp đồng'}
                        </td>
                        <td>
                          <span className={'code-state state-' + coupon.status}>
                            {renderStatusBadge(coupon.status, coupon.blockedReason, coupon.expiresAt)}
                          </span>
                        </td>
                        <td>
                          <div className="code-actions">
                            <button
                              title="Xem hồ sơ"
                              aria-label={'Chi tiết mã ' + code}
                              onClick={() => openCouponDetail(coupon)}
                            >
                              <Eye size={16} />
                            </button>
                            <button
                              title="Nhắn tin"
                              aria-label={'Nhắn tin CTV ' + group.fullName}
                              onClick={() =>
                                navigate(
                                  '/merchant/kol-hub?kol=' + encodeURIComponent(group.kolId) + '&tab=messages',
                                )
                              }
                            >
                              <MessageSquare size={16} />
                            </button>
                            <button
                              title="Thao tác khác"
                              aria-label={'Thao tác khác ' + code}
                              popoverTarget={id}
                              onClick={(event) => {
                                const rect = event.currentTarget.getBoundingClientRect();
                                const menu = document.getElementById(id)!;
                                menu.style.left = Math.max(5, rect.right - 196) + 'px';
                                menu.style.top =
                                  rect.bottom + 210 < window.innerHeight ? rect.bottom + 5 + 'px' : 'auto';
                                menu.style.bottom =
                                  rect.bottom + 210 < window.innerHeight
                                    ? 'auto'
                                    : window.innerHeight - rect.top + 5 + 'px';
                              }}
                            >
                              <Ellipsis size={16} />
                            </button>
                            <div
                              id={id}
                              popover="auto"
                              className="code-menu"
                              onClick={(event) => {
                                if ((event.target as Element).closest('button')) event.currentTarget.hidePopover();
                              }}
                            >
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
                                Cấp mã cho CTV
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
          maxDiscountPercent={maxVoucherRate}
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
          title="Xét duyệt mã CTV"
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
              <dt className="text-xs text-[#7D715E]">CTV đề xuất</dt>
              <dd className="m-0 mt-1 wrap-anywhere text-sm font-semibold">
                {reviewingProposal.collaborator?.fullName || 'CTV đối tác'}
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
                <span className="text-xs text-[#7D715E]">
                  3%–{maxVoucherRate}%{policyCategoryName ? ` · ${policyCategoryName}` : ' theo ngành'}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5 sm:gap-2">
                {[...new Set((maxVoucherRate <= 10 ? [3, 5, 8, maxVoucherRate] : [5, 10, 15, maxVoucherRate]).filter((pct) => pct >= 3 && pct <= maxVoucherRate))].sort((a, b) => a - b).map((pct) => (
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
                    max={maxVoucherRate}
                    value={reviewDiscountPercent || ''}
                    onChange={(event) => setReviewDiscountPercent(Number(event.target.value))}
                    className="w-full min-w-0 appearance-none bg-transparent text-center text-xs font-semibold outline-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <span aria-hidden="true" className="text-xs text-[#7D715E]">
                    %
                  </span>
                </div>
              </div>
              {commissionReservePercent !== null && (
                <p className="m-0 text-xs text-[#7D715E]">
                  Tổng mức giảm ({reviewDiscountPercent}%) và dự phòng hoa hồng tối đa ({commissionReservePercent}%) là{' '}
                  <strong className="font-semibold text-[#1A1612]">
                    {Number((reviewDiscountPercent + commissionReservePercent).toFixed(1))}%
                  </strong>
                  ; hệ thống tự đối chiếu giá sàn khi duyệt.
                </p>
              )}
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
            <strong className="text-[#79592C]">Kích hoạt sau khi Quản lý vận hành duyệt</strong>
            <span className="text-[#7D715E]">· Không giới hạn tổng lượt dùng · Cửa hàng chịu chi phí giảm giá</span>
          </div>
        </Modal>
      )}

      {/* Modal Từ Chối Đề Xuất Mã CTV */}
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
                  <p className="text-xs text-[#7D715E] m-0 mt-0.5">Nhập lý do gửi phản hồi tới CTV</p>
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
                Bạn đang từ chối mã <strong>{rejectingProposal.displayCode}</strong> do CTV{' '}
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
                        : 'Theo thỏa thuận độc quyền'}
                    </td>
                    <td className="w-[16%] px-4 py-2.5">{renderStatusBadge(c.status, c.blockedReason, c.expiresAt)}</td>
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
          title={`Chi tiết mã ${detailCoupon.displayCode || detailCoupon.codeNormalized}`}
          subtitle={detailCoupon.collaborator?.fullName || 'Đối tác CTV'}
          icon={<Ticket size={19} aria-hidden="true" />}
          maxWidth="xl"
          className="kol-cooperation-dialog shop-coupon-detail-dialog"
          overlayClassName="p-4"
          bodyClassName="kol-cooperation-dialog-body p-4 sm:p-5"
          stickyHeader
          footer={
            ['ACTIVE', 'PAUSED'].includes(detailCoupon.status) ? (
              <div className="flex justify-end">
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
                  <XCircle size={14} aria-hidden="true" /> {showBlockInput ? 'Hủy' : 'Yêu cầu ngừng mã'}
                </button>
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
          <div className="space-y-3 text-sm">
            <section
              aria-label="Thông tin mã"
              className="space-y-3 rounded-2xl border border-[#EAE4D7] bg-white p-3.5 sm:p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold text-[#1A1612]">Thông tin mã</h4>
                {renderStatusBadge(detailCoupon.status, detailCoupon.blockedReason, detailCoupon.expiresAt)}
              </div>
              <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-[#EAE4D7] bg-[#EAE4D7] text-center sm:grid-cols-4 [&>div]:min-w-0 [&>div]:bg-[#FAF8F5] [&>div]:px-2 [&>div]:py-2.5 [&_dt]:text-[11px] [&_dt]:text-[#7D715E] [&_dd]:mt-1 [&_dd]:text-xs [&_dd]:font-bold [&_dd]:tabular-nums [&_dd]:wrap-anywhere">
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
                <div>
                  <dt>Lượt dùng</dt>
                  <dd>
                    {detailCoupon.usageCount ?? 0}
                    {detailCoupon.usageLimitTotal ? ` / ${detailCoupon.usageLimitTotal}` : ''}
                  </dd>
                </div>
                <div>
                  <dt>Hạn dùng</dt>
                  <dd>
                    {detailCoupon.expiresAt ? (
                      <time dateTime={detailCoupon.expiresAt}>
                        <span className="block">
                          {new Date(detailCoupon.expiresAt).toLocaleDateString('vi-VN', {
                            timeZone: 'Asia/Ho_Chi_Minh',
                            day: '2-digit',
                            month: '2-digit',
                            year: 'numeric',
                          })}
                        </span>
                        <span className="block text-[11px] font-medium text-[#7D715E]">
                          {new Date(detailCoupon.expiresAt).toLocaleTimeString('vi-VN', {
                            timeZone: 'Asia/Ho_Chi_Minh',
                            hourCycle: 'h23',
                            hour: '2-digit',
                            minute: '2-digit',
                            second: '2-digit',
                          })}
                        </span>
                      </time>
                    ) : (
                      'Không giới hạn'
                    )}
                  </dd>
                </div>
              </dl>
              <dl className="grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-flow-col sm:auto-cols-fr sm:grid-cols-none [&>div]:min-w-0 [&_dt]:text-[11px] [&_dt]:text-[#7D715E] [&_dd]:mt-0.5 [&_dd]:text-xs [&_dd]:font-semibold [&_dd]:tabular-nums">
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
                Yêu cầu ngừng mã đang chờ Quản lý vận hành duyệt.
              </p>
            )}

            {['ACTIVE', 'PAUSED'].includes(detailCoupon.status) && (
              <section
                aria-label="Hạn dùng và ngừng mã"
                className="space-y-3 rounded-2xl border border-[#EAE4D7] bg-white p-3.5 sm:p-4"
              >
                <h4 className="flex items-center gap-1.5 text-sm font-bold text-[#1A1612]">
                  <CalendarClock size={15} className="text-[#8C6226]" aria-hidden="true" />
                  Chỉnh sửa điều kiện
                </h4>
                {detailCoupon.pendingPolicy ? (
                  <p className="text-xs text-[#79592C]">
                    Đang chờ Quản lý vận hành duyệt. Điều kiện mới tự áp dụng sau khi duyệt.
                  </p>
                ) : (
                  <>
                    <div className="grid gap-2 sm:grid-cols-3">
                      <label className="grid gap-1 text-xs">
                        Mức giảm
                        {detailCoupon.discountType === 'PERCENTAGE' ? ' (%)' : ' (₫)'}
                        <input
                          type="number"
                          min={0}
                          value={editDiscount}
                          onChange={(event) => setEditDiscount(event.target.value)}
                          className="h-10 min-w-0 rounded-lg border border-[#EAE4D7] px-2"
                        />
                      </label>
                      <label className="grid gap-1 text-xs">
                        Giảm tối đa / đơn (₫)
                        <input
                          type="number"
                          min={10000}
                          value={editCap}
                          onChange={(event) => setEditCap(event.target.value)}
                          className="h-10 min-w-0 rounded-lg border border-[#EAE4D7] px-2"
                        />
                      </label>
                      <label className="grid gap-1 text-xs">
                        Đơn tối thiểu (₫)
                        <input
                          type="number"
                          min={0}
                          value={editMinimum}
                          onChange={(event) => setEditMinimum(event.target.value)}
                          className="h-10 min-w-0 rounded-lg border border-[#EAE4D7] px-2"
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-1 items-start gap-2 sm:grid-cols-[minmax(0,1fr)_auto]">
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
                            toast.success('Đã gửi chỉnh sửa để Quản lý vận hành duyệt.');
                            await loadData(true);
                          } catch (err: any) {
                            toast.error(err?.response?.data?.message || 'Không thể lưu hạn dùng lúc này.');
                          } finally {
                            setIsUpdatingPolicy(false);
                          }
                        }}
                        className="h-[42px] rounded-[10px] border border-[#EEDFC6] bg-[#FBF5EB] px-3.5 text-xs font-bold text-[#231D15] hover:bg-[#F3EFE6] enabled:cursor-pointer disabled:opacity-50"
                      >
                        {isUpdatingPolicy ? 'Đang gửi…' : 'Gửi chỉnh sửa'}
                      </button>
                    </div>
                  </>
                )}
                {showBlockInput && (
                  <div id="shop-coupon-block-form" className="space-y-2 border-t border-[#EAE4D7] pt-2.5">
                    <p className="m-0 text-[11px] text-[#7D715E]">
                      Mã giữ trạng thái hiện tại trong lúc chờ Quản lý vận hành duyệt.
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
