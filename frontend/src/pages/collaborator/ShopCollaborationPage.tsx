import { handleProductImageError } from '@/utils/image-fallback.utils';
import { publicWebsiteUrl } from '@/utils/public-url';
import { registerPrivateCacheReset } from '@/utils/private-cache-session';
import { ExclusiveOfferModal } from '../../components/chat/ExclusiveOfferModal';
import { describeProductDeal, matchProductDealSummary } from '../../components/chat/dealProductStatus';
import { DealKpiProgress } from '@/components/affiliate/DealKpiProgress';
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Modal } from '../../components/ui/Modal';
import { SampleRequestSummary } from '../../components/returns/SampleRequestSummary';
import { sampleHistoryEvents, sampleEventLabel, sampleHistoryHasDateConflict } from '../../components/returns/SampleHistoryDialog';
import { DealProductPicker } from '@/components/affiliate/DealProductPicker';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { AddressLocationPicker, type AddressLocationResult } from '../../components/customer/AddressLocationPicker';
import { StoreCooperationPanel } from '../../components/affiliate/StoreCooperationPanel';
import { TerminateCooperationModal } from '../../components/affiliate/TerminateCooperationModal';
import { useStoreCooperations } from '../../hooks/useStoreCooperations';
import { mergeCooperationStores, type PartnerStore } from '../../utils/cooperation-stores';
import { authService } from '../../services/auth.service';
import { format, isToday, isYesterday } from 'date-fns';
import { vi } from 'date-fns/locale';
import { GhnTrackingTimeline } from '../../components/shipping/GhnTrackingTimeline';
import { SampleSandboxWaybills, SampleSandboxStatus, isSandboxShipment, sampleDisplayStatus } from '../../components/shipping/SampleGhnEnvironmentPicker';
import { useSandboxSampleStates } from '../../components/shipping/useSandboxSampleState';
import { isSamplePhoneValid, normalizeSamplePhone, SAMPLE_PHONE_ERROR } from '../../utils/sample-phone';
import {
  Store,
  MessageSquare,
  Package,
  Search,
  Handshake,
  Link2,
  ExternalLink,
  Ticket,
  MapPin,
  Plus,
  Loader2,
  Truck,
  CheckCircle2,
  Video,
  Download,
  ShieldAlert,
  Copy,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  X,
} from 'lucide-react';
import api from '../../services/api';
import { getChatSocket } from '../../services/chat-socket.service';
import { kycService, type KycProfile } from '../../services/kyc.service';
import { socialService, type SocialChannel } from '../../services/social.service';
import { referralLinksService } from '../../services/referral-links.service';
import { SubmitKolVideoModal } from '../../components/media/SubmitKolVideoModal';
import ChatBoxPage from '../chat/ChatBoxPage';
import { ProposeCouponInChatModal } from '../../components/chat/ProposeCouponInChatModal';
import { toast } from '../../utils/toast';
import { Select } from '../../components/ui/Select';
import QRCode from 'qrcode';

type SampleFilterGroup = 'ALL' | 'PENDING' | 'SHIPPING' | 'TO_REVIEW' | 'COMPLETED' | 'CLOSED';

const SAMPLE_FILTER_GROUPS: {
  id: SampleFilterGroup;
  label: string;
  statuses?: string[];
  isWarning?: boolean;
}[] = [
  { id: 'ALL', label: 'Tất cả' },
  { id: 'PENDING', label: 'Chờ duyệt', statuses: ['PENDING'] },
  { id: 'SHIPPING', label: 'Đang giao', statuses: ['APPROVED', 'SHIPPED', 'DELIVERY_ISSUE'] },
  { id: 'TO_REVIEW', label: 'Cần đánh giá', statuses: ['RECEIVED', 'REVISION_REQUIRED', 'APPEALED', 'OVERDUE'], isWarning: true },
  { id: 'COMPLETED', label: 'Hoàn tất', statuses: ['VIDEO_SUBMITTED', 'COMPLETED'] },
  { id: 'CLOSED', label: 'Đã đóng', statuses: ['REJECTED', 'CANCELLED'] },
];

const sampleVideoStatusLabels: Record<string, string> = {
  PENDING: 'Chờ cửa hàng duyệt',
  APPROVED: 'Đã được duyệt',
  REJECTED: 'Cần chỉnh sửa',
};

export type { PartnerStore } from '../../utils/cooperation-stores';

const getShopLogoUrl = (logoUrl?: string | null) => {
  const normalized = logoUrl?.trim();
  if (!normalized || /unsplash\.com/i.test(normalized)) return undefined;
  return normalized;
};

function StoreAvatar({
  name,
  logoUrl,
  className,
}: {
  name: string;
  logoUrl?: string;
  className: string;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => setImageFailed(false), [logoUrl]);

  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase() || 'S';

  return (
    <span className={`${className} relative inline-flex items-center justify-center overflow-hidden bg-[#F3EFE6] text-[#B88E4F] font-extrabold`}>
      {logoUrl && !imageFailed ? (
        <img
          src={logoUrl}
          alt={`Logo ${name}`}
          className="absolute inset-0 w-full h-full object-cover"
          onError={() => setImageFailed(true)}
          onLoad={(e) => {
            if (e.currentTarget.naturalWidth <= 2 || e.currentTarget.naturalHeight <= 2) {
              setImageFailed(true);
            }
          }}
        />
      ) : (
        <span aria-hidden="true">{initials}</span>
      )}
    </span>
  );
}

function formatConvTime(dateStr?: string | null) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  if (isToday(d)) return format(d, 'HH:mm');
  if (isYesterday(d)) return 'Hôm qua';
  return format(d, 'dd/MM/yy', { locale: vi });
}

function getChatMessagePreview(messageText?: string, mediaName?: string): string {
  if (!messageText) return mediaName ? `📎 ${mediaName}` : '';
  try {
    const parsed = JSON.parse(messageText);
    if (parsed.type === 'CAMPAIGN_INVITE') {
      const bonus = parsed.bonusCommissionRate ? ` (+${parsed.bonusCommissionRate}%)` : '';
      return `🎁 Thư mời chương trình ưu đãi: ${parsed.campaignName || parsed.title || 'Chương trình'}${bonus}`;
    }
    if (parsed.type === 'CAMPAIGN_ACCEPTED') {
      return `✅ Đã tham gia chương trình: ${parsed.campaignName || parsed.title || 'Chương trình'}`;
    }
    if (parsed.type === 'CAMPAIGN_REJECTED') {
      return `❌ Đã từ chối chương trình: ${parsed.campaignName || parsed.title || 'Chương trình'}`;
    }
    if (parsed.type === 'COUPON_PROPOSAL') {
      return `Đề xuất mã riêng: ${parsed.code || parsed.couponCode || 'Mã ưu đãi riêng'}`;
    }
    if (parsed.type === 'COUPON_PROPOSAL_APPROVED') {
      return `✅ Đã kích hoạt mã riêng: ${parsed.code || parsed.couponCode || 'Mã ưu đãi riêng'}`;
    }
    if (parsed.type === 'EXCLUSIVE_DEAL_PROPOSAL') {
      return `Đề xuất thỏa thuận độc quyền: ${parsed.productTitle || 'Sản phẩm'}`;
    }
    if (parsed.type === 'EXCLUSIVE_DEAL_DECISION') {
      return parsed.status === 'APPROVED' ? '✅ Đã duyệt thỏa thuận độc quyền' : '❌ Đã từ chối thỏa thuận độc quyền';
    }
    if (parsed.type === 'PRODUCT_INQUIRY') {
      return `🛍️ Hỏi về: ${parsed.productTitle || 'sản phẩm'}`;
    }
    if (parsed.type === 'COUPON_VOUCHER') {
      return `Mã ưu đãi: ${parsed.couponCode || 'ưu đãi'}`;
    }
    return messageText;
  } catch {
    return messageText;
  }
}

let cachedPartnerStores: PartnerStore[] = [];
let cachedTargetNewStore: PartnerStore | null = null;
let cachedLastSelectedStoreId: string = '';
let cachedRawConversations: any[] = [];
registerPrivateCacheReset(() => { cachedPartnerStores = []; cachedTargetNewStore = null; cachedLastSelectedStoreId = ''; cachedRawConversations = []; });

export default function ShopCollaborationPage() {
  const viewer = authService.getCurrentUser();
  const { data: cooperations = [], isPending: loadingCooperations, isError: cooperationError, refetch: reloadCooperations } = useStoreCooperations(viewer?.id, viewer?.role === 'COLLABORATOR');
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const shopParam = searchParams.get('shop') || searchParams.get('storeId');
  const tabParam = searchParams.get('tab') || 'messages';
  const approvedPartnerIds = useMemo(
    () => new Set(cooperations.filter((relation) => relation.status === 'APPROVED').map((relation) => relation.storeId)),
    [cooperations],
  );
  const sampleLinkShopApproved = Boolean(shopParam && approvedPartnerIds.has(shopParam));

  // Product context from query params
  const productId = searchParams.get('productId');
  const productTitle = searchParams.get('productTitle');
  const productImage = searchParams.get('productImage');
  const productPrice = searchParams.get('productPrice');
  const productSku = searchParams.get('productSku');
  const productVariantId = searchParams.get('productVariantId');
  const commissionRate = searchParams.get('commissionRate');

  const initialProductContext = useMemo(() => {
    if (!productId || !productTitle) return undefined;
    return {
      id: productId,
      title: productTitle,
      image: productImage || undefined,
      price: productPrice ? Number(productPrice) : 0,
      sku: productSku || undefined,
      productVariantId: productVariantId || undefined,
      commissionRate: commissionRate ? Number(commissionRate) : undefined,
    };
  }, [productId, productTitle, productImage, productPrice, productSku, commissionRate, productVariantId]);

  const [conversationStores, setStores] = useState<PartnerStore[]>(() => cachedPartnerStores);
  const stores = useMemo(() => mergeCooperationStores(conversationStores, cooperations), [conversationStores, cooperations]);
  const [activeTargetStore, setActiveTargetStore] = useState<PartnerStore | null>(() => cachedTargetNewStore);
  const [selectedStoreId, setSelectedStoreId] = useState<string>(() => {
    if (shopParam) return shopParam;
    if (cachedLastSelectedStoreId) return cachedLastSelectedStoreId;
    return cachedPartnerStores[0]?.id || '';
  });
  const [chatSearchRequest, setChatSearchRequest] = useState(0);
  const [activeTab, setActiveTab] = useState<'messages' | 'products' | 'samples'>(
    (tabParam as any) === 'media' ? 'products' : ((tabParam as any) || 'messages')
  );
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const [searchShopQuery, setSearchShopQuery] = useState('');
  const [shopFilter, setShopFilter] = useState<'ALL' | 'CHAT' | 'INVITATIONS' | 'SAMPLES' | 'HIGH_COMM' | 'NEEDS_ACTION' | 'HANDLED' | 'CLOSED'>('ALL');
  const [terminateOpen, setTerminateOpen] = useState(false);
  const [dealStoreIdsState, setDealStoreIdsState] = useState<Set<string>>(() => new Set());
  const [sampleStoreIdsState, setSampleStoreIdsState] = useState<Set<string>>(() => new Set());
  const shopParamRef = useRef(shopParam);
  shopParamRef.current = shopParam;

  // KOL verification profile & channels (Business Guard)
  const [kycProfile, setKycProfile] = useState<KycProfile | null>(null);
  const [socialChannels, setSocialChannels] = useState<SocialChannel[]>([]);
  const [sampleEligibility, setSampleEligibility] = useState<any>(null);
  const [loadingKyc, setLoadingKyc] = useState(true);

  // Tab 2: Products
  const [productSnapshot, setProducts] = useState<any[]>([]);
  const [productsStoreId, setProductsStoreId] = useState<string | null>(null);
  const products = productsStoreId === selectedStoreId ? productSnapshot : [];
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [productsLoadError, setProductsLoadError] = useState(false);
  const productLoadSequence = useRef(0);

  // Tab 3: Samples
  const [sampleSnapshot, setSamples] = useState<any[]>([]);
  const [samplesStoreId, setSamplesStoreId] = useState<string | null>(null);
  const samples = samplesStoreId === selectedStoreId ? sampleSnapshot : [];
  const [samplesLoadError, setSamplesLoadError] = useState(false);
  const sampleLoadSequence = useRef(0);
  const [loadingSamples, setLoadingSamples] = useState(false);
  const [sampleStatusFilter, setSampleStatusFilter] = useState<SampleFilterGroup>('ALL');

  // Per-store memory cache maps to prevent reloading on tab/store switches
  const productsStoreCache = useRef<Map<string, any[]>>(new Map());
  const samplesStoreCache = useRef<Map<string, any[]>>(new Map());
  const currentStoreIdRef = useRef(selectedStoreId);
  currentStoreIdRef.current = selectedStoreId;

  // Modal 1: Lấy Link Tiếp Thị Chuyên Nghiệp (Giải pháp 1)
  const [linkModalProduct, setLinkModalProduct] = useState<any | null>(null);
  const [generatedShortlink, setGeneratedShortlink] = useState<string>('');
  const [generatedQr, setGeneratedQr] = useState<string>('');
  const [linkLoading, setLinkLoading] = useState(false);
  const [linkError, setLinkError] = useState('');
  const linkRequest = useRef(0);
  const [exclusiveDeals, setExclusiveDeals] = useState<any[]>([]);

  // Modal 2: Xin Hàng Mẫu 4 Bước (Giải pháp 2)
  const [requestSampleModalProduct, setRequestSampleModalProduct] = useState<any | null>(null);
  const [sampleSocialChannelId, setSampleSocialChannelId] = useState<string>('');
  const [sampleContentType, setSampleContentType] = useState<string>('Video đánh giá 60 giây (Quy trình buổi sáng)');
  const [sampleTermsAccepted, setSampleTermsAccepted] = useState(false);
  const [sampleRecipientName, setSampleRecipientName] = useState('');
  const [sampleRecipientPhone, setSampleRecipientPhone] = useState('');
  const [sampleRecipientPhoneConfirmed, setSampleRecipientPhoneConfirmed] = useState(false);
  const [shippingAddress, setShippingAddress] = useState('');
  const [sampleLocation, setSampleLocation] = useState<AddressLocationResult | null>(null);
  const [sampleProvinces, setSampleProvinces] = useState<Array<{ ProvinceID: number; ProvinceName: string }>>([]);
  const [sampleDistricts, setSampleDistricts] = useState<Array<{ DistrictID: number; DistrictName: string }>>([]);
  const [sampleWards, setSampleWards] = useState<Array<{ WardCode: string; WardName: string }>>([]);
  const [sampleProvinceId, setSampleProvinceId] = useState('');
  const [sampleDistrictId, setSampleDistrictId] = useState('');
  const [sampleWardCode, setSampleWardCode] = useState('');
  const [sampleAddressError, setSampleAddressError] = useState('');
  const [sampleProvincesLoading, setSampleProvincesLoading] = useState(false);
  const [sampleDistrictsLoading, setSampleDistrictsLoading] = useState(false);
  const [sampleWardsLoading, setSampleWardsLoading] = useState(false);
  const [trackingSampleId, setTrackingSampleId] = useState<string | null>(null);
  const [submittingSample, setSubmittingSample] = useState(false);
  const sampleSubmissionInFlight = useRef(false);

  useEffect(() => {
    if (!requestSampleModalProduct) return;
    let active = true;
    const editing = requestSampleModalProduct._editingRequest;
    setSampleLocation(null);
    setSampleProvinceId(editing?.ghnProvinceId ? String(editing.ghnProvinceId) : '');
    setSampleDistrictId(editing?.ghnDistrictId ? String(editing.ghnDistrictId) : '');
    setSampleWardCode(editing?.ghnWardCode || '');
    setSampleAddressError('');
    setSampleProvinces([]);
    setSampleDistricts([]);
    setSampleWards([]);
    setSampleProvincesLoading(true);
    api.get('/shipping/ghn/provinces')
      .then((response: any) => {
        const data = response?.data?.data || response?.data || response;
        if (!Array.isArray(data) || !data.length) throw new Error('Không có danh mục GHN');
        if (active) setSampleProvinces(data);
      })
      .catch(() => { if (active) setSampleAddressError('Chưa tải được tỉnh/thành GHN. Vui lòng đóng và mở lại form để thử lại.'); })
      .finally(() => { if (active) setSampleProvincesLoading(false); });
    return () => { active = false; };
  }, [requestSampleModalProduct]);

  useEffect(() => {
    setSampleDistricts([]);
    if (!requestSampleModalProduct || !sampleProvinceId) { setSampleDistrictsLoading(false); return; }
    let active = true;
    setSampleDistrictsLoading(true);
    api.get(`/shipping/ghn/districts/${sampleProvinceId}`)
      .then((response: any) => {
        const data = response?.data?.data || response?.data || response;
        if (!Array.isArray(data) || !data.length) throw new Error('Không có danh mục GHN');
        if (active) setSampleDistricts(data);
      })
      .catch(() => { if (active) setSampleAddressError('Chưa tải được quận/huyện GHN. Vui lòng chọn lại tỉnh/thành.'); })
      .finally(() => { if (active) setSampleDistrictsLoading(false); });
    return () => { active = false; };
  }, [sampleProvinceId, requestSampleModalProduct]);

  useEffect(() => {
    setSampleWards([]);
    if (!requestSampleModalProduct || !sampleDistrictId) { setSampleWardsLoading(false); return; }
    let active = true;
    setSampleWardsLoading(true);
    api.get(`/shipping/ghn/wards/${sampleDistrictId}`)
      .then((response: any) => {
        const data = response?.data?.data || response?.data || response;
        if (!Array.isArray(data) || !data.length) throw new Error('Không có danh mục GHN');
        if (active) setSampleWards(data);
      })
      .catch(() => { if (active) setSampleAddressError('Chưa tải được phường/xã GHN. Vui lòng chọn lại quận/huyện.'); })
      .finally(() => { if (active) setSampleWardsLoading(false); });
    return () => { active = false; };
  }, [sampleDistrictId, requestSampleModalProduct]);

  // Modal 3: Nộp link video nghiệm thu
  const [submitVideoSample, setSubmitVideoSample] = useState<any | null>(null);

  // Modal 5: Đề xuất Deal hoa hồng riêng kèm cam kết (KOL -> Shop)
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [dealModalProduct, setDealModalProduct] = useState<any | null>(null);
  const [dealPickerStoreId, setDealPickerStoreId] = useState<string | null>(null);
  const [couponProposalStore, setCouponProposalStore] = useState<{ id: string; name: string } | null>(null);
  const [dealModalProducts, setDealModalProducts] = useState<any[]>([]);

  // Discover Stores Modal
  const [showDiscoverModal, setShowDiscoverModal] = useState(false);
  const [marketplaceStores, setMarketplaceStores] = useState<any[]>([]);
  const [loadingMarketplace, setLoadingMarketplace] = useState(false);
  const [discoverSearch, setDiscoverSearch] = useState('');
  const discoveredStores = useMemo(() => {
    const query = discoverSearch.trim().toLocaleLowerCase('vi');
    return marketplaceStores.filter((shop) =>
      `${shop.name || ''} ${shop.description || ''} ${shop.category || ''}`.toLocaleLowerCase('vi').includes(query),
    );
  }, [marketplaceStores, discoverSearch]);
  const [connectingStoreId, setConnectingStoreId] = useState<string | null>(null);

  useEffect(() => {
    if (!showDiscoverModal) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setShowDiscoverModal(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleEscape);
      previousFocus?.focus();
    };
  }, [showDiscoverModal]);

  // Sidebar Collapse state (Thu gọn / Mở rộng thanh bên gian hàng)
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('scanms_collab_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const toggleSidebarCollapse = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('scanms_collab_sidebar_collapsed', String(next));
      } catch {}
      return next;
    });
  };

  // Sync with URL query
  useEffect(() => {
    if (shopParam && shopParam !== selectedStoreId) {
      setSelectedStoreId(shopParam);
    }
    if (tabParam && ['messages', 'products', 'samples', 'media'].includes(tabParam)) {
      setActiveTab(tabParam === 'media' ? 'products' : (tabParam as any));
    }
  }, [shopParam, tabParam]);

  const updateUrl = (storeId: string, tab: string) => {
    setSearchParams({ shop: storeId, tab }, { replace: true });
  };

  // Load verification status of current KOL (deferred to prioritize chat & store rendering)
  useEffect(() => {
    let active = true;
    const fetchVerification = async () => {
      try {
        const [kycRes, socialRes, eligibilityRes] = await Promise.all([
          kycService.getMyKyc().catch(() => null),
          socialService.getMyChannels().catch(() => []),
          api.get('/sample-requests/my/eligibility').catch(() => null),
        ]);
        if (!active) return;
        setKycProfile(kycRes);
        setSocialChannels(socialRes || []);
        setSampleEligibility(eligibilityRes?.data || eligibilityRes);
        if (socialRes?.length) setSampleSocialChannelId((current) => current || socialRes[0].id);
      } finally {
        if (active) setLoadingKyc(false);
      }
    };
    const timer = setTimeout(fetchVerification, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, []);

  const isKycVerified = kycProfile?.kycStatus === 'VERIFIED';
  const hasSocialChannel = socialChannels.length > 0;
  const canRequestSample = Boolean(sampleEligibility?.canRequest ?? (isKycVerified && hasSocialChannel));
  const sandboxStates = useSandboxSampleStates(samples.flatMap(sample => isSandboxShipment(sample)
    ? [sample.shippingCharges.find((charge: any) => charge.environment === 'TEST').trackingNumber] : []));
  const displaySampleStatus = useCallback((sample: any) => sampleDisplayStatus(sample,
    sandboxStates[sample.shippingCharges?.find((charge: any) => charge.environment === 'TEST')?.trackingNumber || '']?.state,
  ), [sandboxStates]);
  const visibleSamples = useMemo(() => {
    if (sampleStatusFilter === 'ALL') return samples;
    const group = SAMPLE_FILTER_GROUPS.find((g) => g.id === sampleStatusFilter);
    if (!group || !group.statuses) return samples;
    return samples.filter((sample) => {
      const status = displaySampleStatus(sample) || 'PENDING';
      return group.statuses!.includes(status);
    });
  }, [samples, sampleStatusFilter, displaySampleStatus]);

  const groupCounts = useMemo(() => {
    const counts: Record<SampleFilterGroup, number> = {
      ALL: samples.length,
      PENDING: 0,
      SHIPPING: 0,
      TO_REVIEW: 0,
      COMPLETED: 0,
      CLOSED: 0,
    };
    samples.forEach((sample) => {
      const status = displaySampleStatus(sample) || 'PENDING';
      SAMPLE_FILTER_GROUPS.forEach((group) => {
        if (group.statuses && group.statuses.includes(status)) {
          counts[group.id]++;
        }
      });
    });
    return counts;
  }, [samples, displaySampleStatus]);

  const overdueSamplesCount = useMemo(() => {
    return samples.filter((s: any) => {
      if (s.status === 'OVERDUE') return true;
      if (['RECEIVED', 'REVISION_REQUIRED'].includes(s.status)) {
        const dl = s.revisionDeadlineAt || s.deadlineAt;
        if (dl && new Date(dl).getTime() <= Date.now()) return true;
      }
      return false;
    }).length;
  }, [samples]);

  const urgentSamplesCount = useMemo(() => {
    return samples.filter((s: any) => {
      if (['RECEIVED', 'REVISION_REQUIRED'].includes(s.status)) {
        const dl = s.revisionDeadlineAt || s.deadlineAt;
        if (dl) {
          const diff = new Date(dl).getTime() - Date.now();
          return diff > 0 && diff <= 3 * 86400000;
        }
      }
      return false;
    }).length;
  }, [samples]);

  const formatDeadlineCountdown = (deadlineStr: string) => {
    const diffMs = new Date(deadlineStr).getTime() - Date.now();
    if (diffMs <= 0) {
      return { isOverdue: true, text: 'Quá hạn 14 ngày', isUrgent: true, days: 0, hours: 0 };
    }
    const days = Math.floor(diffMs / 86400000);
    const hours = Math.floor((diffMs % 86400000) / 3600000);
    return {
      isOverdue: false,
      text: days > 0 ? `Còn ${days} ngày ${hours} giờ` : `Còn ${hours} giờ`,
      isUrgent: days <= 3,
      days,
      hours,
    };
  };

  const handleCancelSampleRequest = async (sampleId: string) => {
    try {
      await api.patch(`/sample-requests/${sampleId}/cancel`, {});
      toast.success('Đã hủy yêu cầu xin mẫu.');
      if (selectedStore?.id) await loadStoreSamples(selectedStore.id);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err.message || 'Không thể hủy yêu cầu mẫu.');
    }
  };

  useEffect(() => {
    if (searchParams.get('sampleRequest') !== '1' || !initialProductContext || !sampleLinkShopApproved) return;
    setRequestSampleModalProduct({
      ...initialProductContext,
      imageUrl: initialProductContext.image,
      sampleStoreId: shopParam,
    });
    setSampleTermsAccepted(false);
    setSampleRecipientName('');
    setSampleRecipientPhone('');
    setSampleRecipientPhoneConfirmed(false);
    setShippingAddress('');
    setActiveTab('products');
  }, [initialProductContext, sampleLinkShopApproved, searchParams, shopParam]);

  // Load conversations & stores (Tối ưu hóa: Bỏ quét toàn sàn /stores/marketplace, dùng targeted single-store fetch và sync module cache)
  const loadConversationsAndStores = useCallback(async () => {
    try {
      const [convRes, dealsRes, mySamplesRes]: [any, any, any] = await Promise.all([
        api.get('/chat/conversations').catch(() => []),
        referralLinksService.getMyExclusiveDeals().catch(() => []),
        api.get('/sample-requests/my').catch(() => []),
      ]);

      const convList = Array.isArray(convRes) ? convRes : convRes?.data || [];
      const dealsList: any[] = Array.isArray(dealsRes) ? dealsRes : dealsRes?.data || [];
      const mySamplesList: any[] = Array.isArray(mySamplesRes) ? mySamplesRes : mySamplesRes?.data || [];
      setExclusiveDeals(dealsList);

      // Tập hợp các ID gian hàng đã từng có deal hoặc xin hàng mẫu
      const dealStoreIds = new Set<string>();
      dealsList.forEach((d) => {
        const sid = d.storeId || d.store?.id;
        if (sid) dealStoreIds.add(sid);
      });
      const sampleStoreIds = new Set<string>();
      mySamplesList.forEach((s) => {
        const sid = s.product?.storeId || s.storeId;
        if (sid) sampleStoreIds.add(sid);
      });
      setDealStoreIdsState(dealStoreIds);
      setSampleStoreIdsState(sampleStoreIds);

      const mappedStores: PartnerStore[] = [];

      convList.forEach((conv: any) => {
        const st = conv.store || {};
        const storeId = st.id || conv.storeId;
        if (storeId && !mappedStores.some((store) => store.id === storeId)) {
          const lastMsg = conv.chatMessages?.[0];
          const hasDeal = dealStoreIds.has(storeId);
          const hasSample = sampleStoreIds.has(storeId);
          const msgCount = typeof conv.messageCount === 'number' ? conv.messageCount : 0;

          // Keep every existing conversation, including contacts with no messages yet.

          mappedStores.push({
            id: storeId,
            conversationId: conv.id,
            messageCount: typeof conv.messageCount === 'number' ? conv.messageCount : undefined,
            hasCooperationHistory: msgCount > 0 || hasDeal || hasSample,
            name: st.name || 'Gian hàng đối tác',
            slug: st.slug || '',
            logoUrl: getShopLogoUrl(st.logoUrl),
            ownerAvatarUrl: st.owner?.avatarUrl || undefined,
            ownerName: st.owner?.fullName || undefined,
            category: st.description?.slice(0, 30) || 'Gian hàng chính hãng',
            defaultCommissionRate: st.defaultCommissionRate ? Number(st.defaultCommissionRate) : 10,
            unreadCount: (conv._count?.chatMessages || 0) > 0 || (lastMsg && !lastMsg.isRead && lastMsg.senderId !== viewer?.id) ? 1 : 0,
            lastMessageText: getChatMessagePreview(lastMsg?.messageText, lastMsg?.mediaName) || (hasDeal ? 'Đã gửi đề xuất thỏa thuận độc quyền' : ''),
            lastMessageAt: lastMsg?.createdAt || conv.lastMessageAt || conv.createdAt,
          });
        }
      });

      // Nếu có gian hàng có deal nhưng chưa có trong danh sách chat
      dealsList.forEach((d) => {
        const sid = d.storeId || d.store?.id;
        if (sid && !mappedStores.some((store) => store.id === sid)) {
          const st = d.store || {};
          mappedStores.push({
            id: sid,
            name: st.name || 'Gian hàng đối tác',
            slug: st.slug || '',
            logoUrl: getShopLogoUrl(st.logoUrl),
            ownerAvatarUrl: st.owner?.avatarUrl || undefined,
            ownerName: st.owner?.fullName || undefined,
            category: st.description?.slice(0, 30) || 'Gian hàng chính hãng',
            defaultCommissionRate: st.defaultCommissionRate ? Number(st.defaultCommissionRate) : 10,
            unreadCount: 0,
            lastMessageText: 'Đã gửi đề xuất thỏa thuận độc quyền',
            lastMessageAt: d.updatedAt || d.createdAt,
          });
        }
      });

      for (const contact of mappedStores) {
        const activity = dealsList.reduce((latest, deal) => deal.storeId === contact.id
          ? Math.max(latest, Date.parse(deal.updatedAt || deal.createdAt || '') || 0) : latest,
        Date.parse(contact.lastMessageAt || '') || 0);
        if (activity) contact.lastActivityAt = new Date(activity).toISOString();
      }

      // Sắp xếp hội thoại có tin nhắn / liên hệ mới nhất lên đầu
      mappedStores.sort((a, b) => {
        const timeA = Date.parse(a.lastActivityAt || a.lastMessageAt || '') || 0;
        const timeB = Date.parse(b.lastActivityAt || b.lastMessageAt || '') || 0;
        return timeB - timeA;
      });

      // Xử lý khi KOL mở trang từ sản phẩm hoặc gian hàng qua URL query ?shop=xxx
      const activeShopParam = shopParamRef.current;
      let targetNewStore: PartnerStore | null = null;
      if (activeShopParam) {
        const matchedInMapped = mappedStores.find((s) => s.id === activeShopParam);
        if (!matchedInMapped) {
          try {
            const foundRes: any = await api.get(`/stores/public/id/${activeShopParam}`).catch(() => null);
            const found = foundRes?.data || foundRes;
            if (found && found.id) {
              targetNewStore = {
                id: found.id,
                name: found.name,
                slug: found.slug || '',
                logoUrl: getShopLogoUrl(found.logoUrl),
                ownerAvatarUrl: found.owner?.avatarUrl || undefined,
                ownerName: found.owner?.fullName || undefined,
                category: found.description?.slice(0, 30) || 'Gian hàng chính hãng',
                defaultCommissionRate: found.defaultCommissionRate ? Number(found.defaultCommissionRate) : 10,
                totalProducts: found._count?.products || 10,
                unreadCount: 0,
                lastMessageText: '',
                lastMessageAt: undefined,
              };
              if (!mappedStores.some((s) => s.id === targetNewStore!.id)) {
                mappedStores.unshift(targetNewStore);
              }
            }
          } catch {}
        }
      }

      cachedPartnerStores = mappedStores;
      cachedTargetNewStore = targetNewStore;
      cachedRawConversations = convList;

      if (!isMountedRef.current) return;
      setStores(mappedStores);
      setActiveTargetStore(targetNewStore);

      const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
      const targetStoreId = (activeShopParam && UUID_REGEX.test(activeShopParam))
        ? activeShopParam
        : cachedLastSelectedStoreId && mappedStores.some((s) => s.id === cachedLastSelectedStoreId)
          ? cachedLastSelectedStoreId
          : (mappedStores.length > 0 ? mappedStores[0].id : '');

      cachedLastSelectedStoreId = targetStoreId;
      if (targetStoreId) {
        setSelectedStoreId((curr) => (curr && mappedStores.some((s) => s.id === curr) ? curr : targetStoreId));
        if (!activeShopParam && mappedStores.length > 0 && isMountedRef.current) {
          updateUrl(targetStoreId, activeTabRef.current);
        }
      } else {
        setSelectedStoreId('');
      }
    } catch {
      if (!isMountedRef.current) return;
      setStores([]);
      setActiveTargetStore(null);
    }
  }, []);

  const handleConversationRead = useCallback((conversationId: string) => {
    setStores(previous => {
      const updated = previous.map(store => store.conversationId === conversationId ? { ...store, unreadCount: 0 } : store);
      cachedPartnerStores = updated;
      return updated;
    });
  }, []);

  useEffect(() => {
    loadConversationsAndStores();
    const onCoopChanged = () => {
      void reloadCooperations();
      void loadConversationsAndStores();
    };
    window.addEventListener('scanms_cooperation_changed', onCoopChanged);
    return () => window.removeEventListener('scanms_cooperation_changed', onCoopChanged);
  }, [loadConversationsAndStores, reloadCooperations]);

  const selectedStore = useMemo(() => {
    if (selectedStoreId) {
      const matchInStores = stores.find((s) => s.id === selectedStoreId);
      if (matchInStores) return matchInStores;
      if (activeTargetStore && activeTargetStore.id === selectedStoreId) return activeTargetStore;
      const matchInCache = cachedPartnerStores.find((s) => s.id === selectedStoreId);
      if (matchInCache) return matchInCache;
      return ({
        id: selectedStoreId,
        name: 'Đang tải gian hàng...',
        category: 'Gian hàng đối tác',
        defaultCommissionRate: 10,
      } as PartnerStore);
    }
    return stores[0] || activeTargetStore || null;
  }, [stores, selectedStoreId, activeTargetStore]);
  const sampleShopApproved = Boolean(selectedStore?.id && approvedPartnerIds.has(selectedStore.id));
  const tabScrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (tabScrollRef.current) tabScrollRef.current.scrollTop = 0;
  }, [selectedStore?.id, activeTab]);

  const storesRef = useRef(stores);
  storesRef.current = stores;

  const [tabCounts, setTabCounts] = useState<{
    storeId: string; messages: number | null; products: number | null;
    samples: number | null;
  }>({ storeId: '', messages: null, products: null, samples: null });

  useEffect(() => {
    let active = true;
    let fetching = false;
    const storeId = selectedStore?.id;
    if (!storeId) return;

    const cachedProds = productsStoreCache.current.get(storeId);
    const cachedSamps = samplesStoreCache.current.get(storeId);
    const currentStore = storesRef.current.find((s) => s.id === storeId);
    if (cachedProds || cachedSamps) {
      setTabCounts({
        storeId,
        messages: currentStore?.messageCount ?? null,
        products: cachedProds ? cachedProds.length : null,
        samples: cachedSamps ? cachedSamps.length : null,
      });
    }

    const refresh = async () => {
      if (fetching || document.hidden) return;
      fetching = true;
      try {
        const results = await Promise.allSettled([
          cachedProds ? Promise.resolve({ cachedCount: cachedProds.length }) : api.get('/products', { params: { storeId, limit: 1 } }),
          api.get('/sample-requests/my', { params: { storeId }, headers: { 'x-skip-cache': 'true' } }),
        ]);
        if (!active) return;
        const prodVal: any = results[0].status === 'fulfilled' ? results[0].value : null;
        const sampleVal: any = results[1].status === 'fulfilled' ? results[1].value : null;
        const prodData: any = prodVal?.data ?? prodVal;
        const sampleData: any = sampleVal?.data ?? sampleVal;
        if (Array.isArray(sampleData)) {
          samplesStoreCache.current.set(storeId, sampleData);
          if (currentStoreIdRef.current === storeId) {
            setSamples(sampleData);
            setSamplesStoreId(storeId);
            setSamplesLoadError(false);
          }
        }

        const latestStore = storesRef.current.find((s) => s.id === storeId);
        const msgCount = latestStore?.messageCount ?? null;

        setTabCounts({
          storeId,
          messages: msgCount,
          products: typeof prodVal?.cachedCount === 'number'
            ? prodVal.cachedCount
            : typeof prodData?.pagination?.total === 'number'
              ? prodData.pagination.total
              : null,
          samples: typeof sampleVal?.cachedCount === 'number'
            ? sampleVal.cachedCount
            : Array.isArray(sampleData)
              ? sampleData.length
              : null,
        });
      } finally {
        fetching = false;
      }
    };
    void refresh();

    const onMessage = () => {
      void loadConversationsAndStores().catch(() => undefined);
    };
    const socket = getChatSocket();
    socket.on('new_message', onMessage);
    const timer = window.setInterval(() => void refresh(), 30000);
    window.addEventListener('focus', refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      socket.off('new_message', onMessage);
      window.removeEventListener('focus', refresh);
    };
  }, [selectedStore?.id, selectedStore?.messageCount, loadConversationsAndStores]);

  const openStorefront = useCallback((store: PartnerStore) => {
    if (store.slug) {
      navigate(`/shop/${encodeURIComponent(store.slug)}`);
      return;
    }
    navigate(`/marketplace?shop=${encodeURIComponent(store.id)}`);
  }, [navigate]);

  // Load products (ưu tiên đọc từ memory cache để hiển thị 0ms latency)
  const loadStoreProducts = useCallback(async (storeId: string, _background = false) => {
    const sequence = ++productLoadSequence.current;
    const cached = productsStoreCache.current.get(storeId);
    if (cached) {
      setProducts(cached);
      setProductsStoreId(storeId);
      setLoadingProducts(false);
    } else {
      setProducts([]);
      setProductsStoreId(storeId);
      setLoadingProducts(true);
    }
    setProductsLoadError(false);
    try {
      const res: any = await api.get('/products', { params: { storeId, limit: 50 } });
      const list = Array.isArray(res)
        ? res
        : Array.isArray(res?.data)
        ? res.data
        : Array.isArray(res?.data?.items)
        ? res.data.items
        : Array.isArray(res?.items)
        ? res.items
        : null;
      if (!list) throw new Error('Không đọc được sản phẩm của gian hàng.');
      if (sequence !== productLoadSequence.current || currentStoreIdRef.current !== storeId) return;
      productsStoreCache.current.set(storeId, list);
      setProducts(list);
      setProductsStoreId(storeId);
      setProductsLoadError(false);
      setTabCounts((previous) => previous.storeId === storeId
        ? { ...previous, products: list.length }
        : previous);
    } catch {
      if (sequence !== productLoadSequence.current || currentStoreIdRef.current !== storeId) return;
      if (!cached) {
        setProducts([]);
        setProductsLoadError(true);
      }
    } finally {
      if (sequence === productLoadSequence.current && currentStoreIdRef.current === storeId) setLoadingProducts(false);
    }
  }, []);

  // Load samples (lọc trực tiếp theo storeId từ DB và dùng memory cache)
  const loadStoreSamples = useCallback(async (storeId: string, _background = false) => {
    const sequence = ++sampleLoadSequence.current;
    const cached = samplesStoreCache.current.get(storeId);
    if (cached) {
      setSamples(cached);
      setSamplesStoreId(storeId);
      setLoadingSamples(false);
    } else {
      setSamples([]);
      setLoadingSamples(true);
      setSamplesStoreId(null);
    }
    setSamplesLoadError(false);
    try {
      const res: any = await api.get('/sample-requests/my', { params: { storeId }, headers: { 'x-skip-cache': 'true' } });
      const list = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : null;
      if (!list) throw new Error('Không đọc được lịch sử xin mẫu.');
      if (sequence !== sampleLoadSequence.current || currentStoreIdRef.current !== storeId) return;
      samplesStoreCache.current.set(storeId, list);
      setSamples(list);
      setSamplesStoreId(storeId);
      setTabCounts((previous) => previous.storeId === storeId
        ? { ...previous, samples: list.length }
        : { storeId, messages: null, products: null, samples: list.length });
    } catch {
      if (sequence !== sampleLoadSequence.current || currentStoreIdRef.current !== storeId) return;
      if (!cached) {
        setSamples([]);
        setSamplesLoadError(true);
      }
    } finally {
      if (sequence === sampleLoadSequence.current && currentStoreIdRef.current === storeId) setLoadingSamples(false);
    }
  }, []);

  useEffect(() => {
    const storeId = selectedStore?.id;
    if (!storeId) return;
    if (activeTab === 'products') {
      void loadStoreProducts(storeId);
      void loadStoreSamples(storeId, true);
    }
    else if (activeTab === 'samples') {
      void loadStoreSamples(storeId);
    }
    return () => { productLoadSequence.current++; sampleLoadSequence.current++; };
  }, [selectedStore?.id, activeTab, loadStoreProducts, loadStoreSamples]);

  useEffect(() => {
    const storeId = selectedStore?.id;
    if (activeTab !== 'products' || !storeId || !['PENDING', 'APPROVED'].includes(selectedStore?.cooperationStatus || '')) return;
    let current = true;
    // Provision missing standard links as soon as the product tab opens.
    // The Link dialog retries this idempotent sync before reading the result.
    void referralLinksService.syncCooperationLinks(storeId).catch((error: any) => {
      if (current) toast.error(error?.response?.data?.message || 'Chưa tạo được liên kết sản phẩm. Bấm Lấy liên kết để thử lại.');
    });
    return () => { current = false; };
  }, [activeTab, selectedStore?.id, selectedStore?.cooperationStatus]);

  useEffect(() => {
    const storeId = selectedStore?.id;
    if (activeTab !== 'samples' || !storeId) return;
    const refresh = () => { if (!document.hidden) void loadStoreSamples(storeId, true); };
    const timer = window.setInterval(refresh, 15000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [selectedStore?.id, activeTab, loadStoreSamples]);

  useEffect(() => {
    setSelectedProductIds([]);
    setSampleStatusFilter('ALL');
    setTrackingSampleId(null);
  }, [selectedStoreId]);

  useEffect(() => {
    const storeId = selectedStore?.id;
    if (activeTab !== 'products' || !storeId) return;
    const refresh = () => { if (!document.hidden) void loadStoreProducts(storeId, true); };
    const timer = window.setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      // Invalidate responses for a shop/tab that is no longer selected.
      productLoadSequence.current++;
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [activeTab, selectedStore?.id, loadStoreProducts]);

  // Chọn / bỏ chọn sản phẩm để tạo gói deal
  const handleToggleProductSelection = (productId: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId],
    );
  };

  const handleSelectAllProducts = () => {
    if (selectedProductIds.length === filteredProducts.length && filteredProducts.length > 0) {
      setSelectedProductIds([]);
    } else {
      setSelectedProductIds(filteredProducts.map((p) => p.id));
    }
  };

  // Mở modal Đề xuất Deal hoa hồng riêng (Đơn lẻ hoặc Gói nhiều sản phẩm)
  const handleOpenDealModal = (singleProduct?: any, bulkProducts?: any[]) => {
    if (
      selectedStore?.cooperationStatus === 'CANCELLED' ||
      selectedStore?.cooperationStatus === 'REJECTED' ||
      selectedStore?.cooperationStatus === 'TERMINATED' ||
      selectedStore?.cooperationStatus === 'BLOCKED'
    ) {
      toast.error('Quan hệ hợp tác hiện đã từ chối hoặc chấm dứt. Vui lòng gửi yêu cầu hợp tác lại trước khi tạo thỏa thuận mới.');
      return;
    }
    let prodsToDeal: any[] = [];
    if (bulkProducts && bulkProducts.length > 0) {
      prodsToDeal = bulkProducts;
    } else if (singleProduct) {
      prodsToDeal = [singleProduct];
    } else if (selectedProductIds.length > 0) {
      prodsToDeal = products.filter((p) => selectedProductIds.includes(p.id));
    } else if (products.length > 0) {
      prodsToDeal = [products[0]];
    }

    if (!prodsToDeal.length) {
      toast.error('Cửa hàng chưa có sản phẩm để tạo đề xuất thỏa thuận.');
      return;
    }

    setDealModalProducts(prodsToDeal);
    setDealModalProduct(prodsToDeal[0]);
  };

  // Open Link Generator Modal
  const handleOpenLinkModal = async (prod: any) => {
    if (linkLoading) return;
    const ticket = ++linkRequest.current;
    setLinkModalProduct(prod);
    setGeneratedShortlink(''); setGeneratedQr(''); setLinkError(''); setLinkLoading(true);
    try {
      await referralLinksService.syncCooperationLinks(selectedStore?.id);
      let existing;
      let page = 1;
      do {
        const result = await referralLinksService.getMyLinks({ storeId: selectedStore?.id, status: 'ACTIVE', page, limit: 100 });
        existing = result.data.find(link => link.productId === prod.id && link.isActive !== false && (!link.expiresAt || Date.parse(link.expiresAt) > Date.now()));
        if (existing || page >= (result.meta.totalPages || 1)) break;
        page++;
      } while (true);
      if (ticket !== linkRequest.current) return;
      const link = existing;
      if (!link) throw new Error("Sản phẩm này chưa có liên kết tiếp thị đang hoạt động.");
      if (!link.shortCode) throw new Error('Chưa có mã liên kết tiếp thị hợp lệ.');
      const url = publicWebsiteUrl(`/r/${encodeURIComponent(link.shortCode)}`);
      const qrData = await QRCode.toDataURL(`${url}?via=qr`, { width: 512, margin: 2 });
      if (ticket !== linkRequest.current) return;
      setGeneratedShortlink(url);
      setGeneratedQr(qrData);
    } catch (error: any) {
      if (ticket === linkRequest.current) setLinkError(error?.response?.data?.message || error?.message || 'Không tải được liên kết tiếp thị.');
    } finally {
      if (ticket === linkRequest.current) setLinkLoading(false);
    }
  };

  const handleCopyLink = async () => {
    if (!generatedShortlink) return;
    try {
      await navigator.clipboard.writeText(generatedShortlink);
      toast.success('Đã sao chép liên kết tiếp thị.');
    } catch { toast.error('Không sao chép được. Vui lòng thử lại.'); }
  };

  // Submit sample request (Giải pháp 2)
  const handleEditSampleRequest = (sample: any) => {
    if (sample.status !== 'PENDING') return;
    setSampleRecipientName(sample.recipientName || '');
    setSampleRecipientPhone(sample.recipientPhone || '');
    const addressParts = String(sample.shippingAddress || '').split(',');
    setShippingAddress(addressParts.length >= 4 ? addressParts.slice(0, -3).join(',').trim() : String(sample.shippingAddress || ''));
    setSampleSocialChannelId(sample.socialChannelId || '');
    setSampleContentType(sample.contentType || '');
    setSampleRecipientPhoneConfirmed(false);
    setSampleTermsAccepted(false);
    setRequestSampleModalProduct({ ...sample.product, id: sample.productId || sample.product?.id, _editingRequest: sample });
  };

  const handleSubmitSampleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sampleSubmissionInFlight.current) return;
    const editingRequest = requestSampleModalProduct?._editingRequest;
    if (!editingRequest && !canRequestSample) {
      toast.error(sampleEligibility?.blockReason || 'Cần hoàn tất xác minh danh tính, liên kết kênh mạng xã hội và không bị Quản trị khóa quyền nhận mẫu.');
      return;
    }
    if (!requestSampleModalProduct) return;
    if (!editingRequest && !approvedPartnerIds.has(requestSampleModalProduct.sampleStoreId)) {
      toast.error('Cần được cửa hàng duyệt hợp tác trước khi xin mẫu.');
      return;
    }
    const missingAddressIndex = !sampleProvinceId ? 0 : !sampleDistrictId ? 1 : !sampleWardCode ? 2 : -1;
    if (missingAddressIndex >= 0) {
      const message = `Vui lòng chọn ${['Tỉnh/Thành phố', 'Quận/Huyện', 'Phường/Xã'][missingAddressIndex]} nhận hàng trước khi gửi yêu cầu.`;
      setSampleAddressError(message);
      toast.error(message);
      const addressGroup = document.getElementById('sample-delivery-address');
      addressGroup?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      addressGroup?.querySelectorAll<HTMLButtonElement>('button[aria-haspopup="listbox"]')[missingAddressIndex]?.focus({ preventScroll: true });
      return;
    }
    if (!sampleSocialChannelId || !sampleContentType.trim() || !sampleRecipientName.trim() || !sampleRecipientPhone.trim() || !shippingAddress.trim()) {
      toast.error('Vui lòng điền đủ kênh mạng xã hội, định dạng đánh giá và thông tin người nhận.');
      return;
    }
    setSampleAddressError('');
    if (!isSamplePhoneValid(sampleRecipientPhone)) {
      toast.error(SAMPLE_PHONE_ERROR);
      return;
    }
    if (!sampleRecipientPhoneConfirmed) {
      toast.error('Vui lòng xác nhận số điện thoại thuộc người nhận và GHN có thể liên hệ.');
      return;
    }
    if (!sampleTermsAccepted) {
      toast.error('Vui lòng xác nhận cam kết nộp video trong 14 ngày sau khi nhận hàng.');
      return;
    }

    sampleSubmissionInFlight.current = true;
    setSubmittingSample(true);
    try {
      const province = sampleProvinces.find((item) => String(item.ProvinceID) === sampleProvinceId);
      const district = sampleDistricts.find((item) => String(item.DistrictID) === sampleDistrictId);
      const ward = sampleWards.find((item) => item.WardCode === sampleWardCode);
      if (!province || !district || !ward) throw new Error('Địa chỉ GHN chưa đầy đủ.');
      const details = {
        recipientName: sampleRecipientName.trim(),
        recipientPhone: normalizeSamplePhone(sampleRecipientPhone),
        recipientPhoneConfirmed: true,
        shippingAddress: [shippingAddress.trim(), ward.WardName, district.DistrictName, province.ProvinceName].join(', '),
        ghnProvinceId: province.ProvinceID,
        ghnDistrictId: district.DistrictID,
        ghnWardCode: ward.WardCode,
        socialChannelId: sampleSocialChannelId,
        contentType: sampleContentType,
        termsAccepted: true,
      };
      if (editingRequest) {
        await api.patch(`/sample-requests/${editingRequest.id}/details`, details);
      } else {
        await api.post('/sample-requests', {
          ...details, productId: requestSampleModalProduct.id,
          productVariantId: requestSampleModalProduct.productVariantId,
        });
      }
      setRequestSampleModalProduct(null);
setActiveTab('samples');
      setSampleStatusFilter('ALL');
      if (selectedStore?.id) {
        updateUrl(selectedStoreId || selectedStore?.id, 'samples');
        void loadStoreSamples(selectedStore.id);
      }
      toast.success(editingRequest ? 'Đã cập nhật yêu cầu và gửi lại cửa hàng chờ duyệt.' : `Đã gửi yêu cầu nhận mẫu "${requestSampleModalProduct.title}" kèm cam kết video trong 14 ngày sau khi nhận hàng.`);
    } catch (err: any) {
      const message = String(err?.response?.data?.message || err?.message || 'Không thể gửi yêu cầu xin mẫu.');
      const duplicateRequest = message.includes('Bạn đã có yêu cầu xin mẫu cho sản phẩm này đang được xử lý');
      if (duplicateRequest || (editingRequest && (err.status === 409 || err.response?.status === 409))) {
        setRequestSampleModalProduct(null);
        setActiveTab('samples');
        setSampleStatusFilter('ALL');
        if (selectedStore?.id) updateUrl(selectedStoreId || selectedStore?.id, 'samples');
        toast.error(editingRequest ? message : 'Bạn đã có yêu cầu cho sản phẩm này. Xem tại tab Hàng mẫu.');
      } else {
        toast.error(message);
      }
      if (selectedStore?.id) void loadStoreSamples(selectedStore.id);
    } finally {
      sampleSubmissionInFlight.current = false;
      setSubmittingSample(false);
    }
  };

  // KOL confirms receiving sample -> starts countdown
  const handleConfirmReceivedSample = async (sampleId: string) => {
    try {
      await api.patch(`/sample-requests/${sampleId}/receive`, {});
      toast.success('Đã xác nhận nhận hàng! Bạn có 14 ngày để nộp video đánh giá.');
      if (selectedStore?.id) await loadStoreSamples(selectedStore.id);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err.message || 'Không thể xác nhận đã nhận hàng.');
    }
  };
  // Connect new store
  const handleConnectStore = async (store: any) => {
    setConnectingStoreId(store.id);
    try {
      await api.post('/store-collaborators/request', { storeId: store.id });
      window.dispatchEvent(new Event('scanms_cooperation_changed'));
      toast.success(`Đã gửi yêu cầu hợp tác tới ${store.name}, chờ cửa hàng duyệt.`);
      setShowDiscoverModal(false);
      await reloadCooperations();
      await loadConversationsAndStores();
      setSelectedStoreId(store.id);
      setActiveTab('messages');
      updateUrl(store.id, 'messages');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Không thể kết nối gian hàng');
    } finally {
      setConnectingStoreId(null);
    }
  };

  const loadMarketplaceStores = async () => {
    setLoadingMarketplace(true);
    try {
      const res: any = await api.get('/stores/marketplace');
      const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
      setMarketplaceStores(list);
    } catch {
      setMarketplaceStores([]);
    } finally {
      setLoadingMarketplace(false);
    }
  };

  const storeHasHistory = useCallback(
    (st: PartnerStore) =>
      Boolean(
        st.hasCooperationHistory ||
          (st.messageCount ?? 0) > 0 ||
          dealStoreIdsState.has(st.id) ||
          sampleStoreIdsState.has(st.id),
      ),
    [dealStoreIdsState, sampleStoreIdsState],
  );

  const isClosedRelation = (status?: string) =>
    status === 'CANCELLED' || status === 'REJECTED' || status === 'TERMINATED' || status === 'BLOCKED';

  const handledClosedDeepLinkRef = useRef<string | null>(null);
  useEffect(() => {
    if (!shopParam) {
      handledClosedDeepLinkRef.current = null;
      return;
    }
    if (handledClosedDeepLinkRef.current === shopParam) return;
    const match = stores.find((s) => s.id === shopParam);
    if (!match) return;
    handledClosedDeepLinkRef.current = shopParam;
    if (isClosedRelation(match.cooperationStatus) && !storeHasHistory(match)) {
      setShopFilter('CLOSED');
    }
  }, [shopParam, stores, storeHasHistory]);

  const closedStoresCount = useMemo(
    () => stores.filter((s) => isClosedRelation(s.cooperationStatus)).length,
    [stores],
  );
  const pendingStoreSamplesCount = stores.reduce((total, store) => total + Number(store.pendingSamplesCount || 0), 0);

  // Filtered stores
  const filteredStores = useMemo(() => {
    return stores.filter((s) => {
      const matchesSearch =
        s.name.toLowerCase().includes(searchShopQuery.toLowerCase()) ||
        (s.category || '').toLowerCase().includes(searchShopQuery.toLowerCase());
      if (!matchesSearch) return false;

      const closed = isClosedRelation(s.cooperationStatus);
      if (shopFilter === 'CLOSED') return closed;
      if (shopFilter === 'ALL' && closed && !storeHasHistory(s)) return false;

      const pending = Boolean(s.unreadCount || s.pendingSamplesCount || (s.cooperationStatus === 'PENDING' && !s.requestedByKol)
        || exclusiveDeals.some(deal => deal.storeId === s.id && deal.status === 'PENDING' && (deal.initiatorRole === 'SHOP_MANAGER' || Boolean(deal.initiatedById))));
      if (shopFilter === 'NEEDS_ACTION') return pending;
      if (shopFilter === 'HANDLED') return !pending;
      if (shopFilter === 'CHAT') return Boolean(s.unreadCount);
      if (shopFilter === 'INVITATIONS') return s.cooperationStatus === 'PENDING' && !s.requestedByKol;
      if (shopFilter === 'SAMPLES') return Boolean(s.pendingSamplesCount);
      if (shopFilter === 'HIGH_COMM')
        return Number(s.defaultCommissionRate || 0) >= 15;
      return true;
    });
  }, [stores, searchShopQuery, shopFilter, storeHasHistory, exclusiveDeals]);

  const filteredProducts = products;

  return (
    <div
      className="w-full flex flex-col gap-3 max-w-[1600px] mx-auto h-[calc(100dvh-110px)] min-h-[580px] max-h-[900px]"
      id="partner-collaboration-workspace"
    >
      {cooperationError && <div role="alert" className="flex shrink-0 items-center justify-between gap-3 rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] px-4 py-3 text-sm text-[#1A1612]">
        <span>Chưa tải được lời mời hợp tác. Danh sách bên dưới có thể chưa đầy đủ.</span>
        <button type="button" onClick={() => void reloadCooperations()} className="shrink-0 rounded-lg border border-[#EEDFC6] px-3 py-1.5 font-semibold hover:bg-[#F3EFE6]">Thử lại</button>
      </div>}
      {/* Top Warning Banner nếu KOL chưa xác minh */}
      {!loadingKyc && !canRequestSample && (
        <div className="shrink-0 bg-[#FBF5EB] border border-[#EAE4D7] px-4 py-2 rounded-2xl flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-[#B88E4F]">
            <ShieldAlert className="w-4 h-4 text-[#B88E4F] shrink-0" />
            <span>
              <strong>Lưu ý:</strong> Cần hoàn tất xác minh danh tính, liên kết ít nhất một kênh mạng xã hội và không bị khóa quyền nhận mẫu để xin mẫu. Quyết định khóa/mở khóa do Quản trị xét duyệt.
              {sampleEligibility?.blockReason ? ` ${sampleEligibility.blockReason}` : ''}
            </span>
          </div>
          <button
            type="button"
            onClick={() => sampleEligibility?.isBlocked ? setActiveTab('messages') : navigate('/collaborator/profile?tab=kyc')}
            className="px-3 py-1 bg-[#EBD08C] hover:bg-[#DEC07A] text-white font-extrabold rounded-xl transition shadow-2xs shrink-0 cursor-pointer"
          >
            {sampleEligibility?.isBlocked ? 'Liên hệ gian hàng để giải trình' : 'Xác minh danh tính ngay →'}
          </button>
        </div>
      )}

      {/* Main Unified Workspace */}
      <div className="collaboration-split-layout flex-1 min-h-0 bg-white border border-[#EAE4D7] rounded-2xl overflow-hidden flex flex-col md:flex-row shadow-[0_2px_8px_rgba(35,29,21,0.03)]">
        {/* LEFT COLUMN: Danh Sách Gian Hàng Tinh Gọn (Có thể thu nhỏ chỉ hiện icon) */}
        <div
          data-collapsed={isSidebarCollapsed}
          className={`${
            isSidebarCollapsed ? 'w-full md:w-[64px]' : 'w-full md:w-[260px] xl:w-[275px]'
          } shrink-0 border-b md:border-b-0 md:border-r border-[#EAE4D7] bg-[#FAF8F5]/60 flex flex-col h-auto md:h-full transition-all duration-300 select-none`}
        >
          {isSidebarCollapsed ? (
            /* COLLAPSED VIEW: Chỉ hiển thị icon gian hàng, bấm icon trên đỉnh để mở rộng */
            <>
              <div className="shrink-0 p-2.5 border-b border-[#EAE4D7] bg-white/95 backdrop-blur-xs flex flex-col items-center gap-2">
                <button
                  type="button"
                  onClick={toggleSidebarCollapse}
                  className="w-8 h-8 rounded-xl flex items-center justify-center bg-[#FAF8F5] hover:bg-[#F3EFE6] border border-[#EAE4D7] text-[#7D715E] hover:text-[#B88E4F] transition shadow-2xs cursor-pointer active:scale-95"
                  title="Mở rộng thanh gian hàng"
                  aria-label="Mở rộng thanh gian hàng"
                >
                  <ChevronRight className="w-4 h-4 text-[#B88E4F]" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowDiscoverModal(true);
                    loadMarketplaceStores();
                  }}
                  className="w-8 h-8 rounded-xl flex items-center justify-center bg-[#FBF5EB] hover:bg-[#F3EFE6] border border-[#EEDFC6] text-[#B88E4F] transition shadow-2xs cursor-pointer active:scale-95"
                  title="Khám phá cửa hàng trực thuộc"
                  aria-label="Khám phá cửa hàng trực thuộc"
                >
                  <Plus className="w-3.5 h-3.5 text-[#B88E4F]" />
                </button>
              </div>

              {/* Stores List: Chỉ hiển thị icon avatar gian hàng */}
              <div className="flex-1 overflow-x-auto md:overflow-y-auto py-2 flex flex-row md:flex-col items-center gap-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="list">
                {filteredStores.map((st) => {
                  const isSelected = selectedStore ? st.id === selectedStore.id : false;
                  return (
                    <div key={st.id} className="relative group">
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => {
                          cachedLastSelectedStoreId = st.id;
                          setSelectedStoreId(st.id);
                          updateUrl(st.id, activeTab);
                        }}
                        title={`${st.name}${st.lastMessageText ? ` • ${st.lastMessageText}` : ''}`}
                        className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-[#FBF5EB] ring-2 ring-[#C59B58] shadow-xs'
                            : 'hover:bg-white hover:shadow-2xs opacity-85 hover:opacity-100'
                        }`}
                      >
                        <StoreAvatar
                          name={st.name || st.ownerName || 'Gian hàng'}
                          logoUrl={st.logoUrl || st.ownerAvatarUrl}
                          className="w-8.5 h-8.5 rounded-lg border border-[#EAE4D7] bg-white shadow-2xs text-[11px]"
                        />
                        {st.unreadCount ? (
                          <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#EBD08C] border-2 border-white ring-1 ring-[#C59B58]/30 animate-pulse" />
                        ) : null}
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            /* EXPANDED VIEW: Tinh gọn, thanh mảnh, có nút thu nhỏ */
            <>
              {/* Top Search & Filter Bar */}
              <header className="collaboration-directory-heading">
                <span className="collaboration-directory-heading-icon"><Store size={16} /></span>
                <h3>CỬA HÀNG</h3><span className="collaboration-directory-total">{stores.length}</span>
                <div className="collaboration-directory-heading-actions">
                  <button type="button" className="collaboration-samples-shortcut" aria-label={pendingStoreSamplesCount > 0 ? `Có ${pendingStoreSamplesCount} mẫu thử cần xử lý` : 'Mẫu thử'} title={pendingStoreSamplesCount > 0 ? `Có ${pendingStoreSamplesCount} mẫu thử cần xử lý` : 'Mẫu thử'} aria-pressed={shopFilter === 'SAMPLES'} onClick={() => setShopFilter(shopFilter === 'SAMPLES' ? 'ALL' : 'SAMPLES')}>
                    <Package size={16} />
                    {pendingStoreSamplesCount > 0 && <span className="collaboration-samples-count">{pendingStoreSamplesCount > 99 ? '99+' : pendingStoreSamplesCount}</span>}
                  </button>
                  <button id="btn-discover-stores" type="button" aria-label="Khám phá cửa hàng" title="Khám phá cửa hàng" onClick={() => { setShowDiscoverModal(true); loadMarketplaceStores(); }}><Plus size={17} /></button>
                  <button type="button" aria-label="Thu gọn thanh bên" title="Thu gọn danh sách cửa hàng" onClick={toggleSidebarCollapse}><ChevronLeft size={17} /></button>
                </div>
              </header>
              <div className="collaboration-directory-toolbar shrink-0 p-2.5 border-b border-[#EAE4D7] bg-white/95 backdrop-blur-xs flex flex-col gap-2">
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#7D715E]" />
                    <input
                      id="search-partner-store"
                      type="text"
                      aria-label="Tìm gian hàng đối tác"
                      placeholder="Tìm gian hàng..."
                      value={searchShopQuery}
                      onChange={(e) => setSearchShopQuery(e.target.value)}
                      className="w-full pl-7.5 pr-2 py-1.5 bg-[#FAF8F5] border border-[#EAE4D7] rounded-xl text-xs font-medium text-[#1A1612] placeholder:text-[#7D715E]/70 focus:bg-white focus:outline-none focus:border-[#C59B58] transition"
                    />
                  </div>

                </div>

                {/* Filter chips */}
                <div className="collaboration-directory-filters" aria-label="Lọc danh sách gian hàng">
                  {[
                    { id: 'ALL', label: 'Tất cả' },
                    { id: 'NEEDS_ACTION', label: 'Cần xử lý' },
                    { id: 'INVITATIONS', label: 'Lời mời' },
                    ...((closedStoresCount > 0 || shopFilter === 'CLOSED')
                      ? [{ id: 'CLOSED', label: `Đã kết thúc (${closedStoresCount})` }]
                      : []),
                  ].map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      aria-pressed={shopFilter === f.id}
                      onClick={() => setShopFilter(f.id as any)}
                      className="collaboration-directory-filter-button"
                      data-filter={f.id}
                    >
                      <span>{f.label}</span>
                      {f.id === 'INVITATIONS' && stores.some(store => store.cooperationStatus === 'PENDING' && !store.requestedByKol) && <span className="collaboration-filter-count">{stores.filter(store => store.cooperationStatus === 'PENDING' && !store.requestedByKol).length}</span>}
                    </button>
                  ))}
                </div>

                {/* Nút khám phá gian hàng như bố cục cũ */}


              </div>

              {/* Stores List: Gọn gàng */}
              <div className="flex-1 overflow-x-auto md:overflow-y-auto divide-y divide-[#EAE4D7]/50" role="list">
                {filteredStores.length === 0 ? (
                  <div className="py-12 px-4 text-center text-xs text-[#7D715E] space-y-2.5">
                    <div className="w-10 h-10 mx-auto rounded-full bg-[#FBF5EB] border border-[#EEDFC6] flex items-center justify-center text-[#B88E4F]">
                      <MessageSquare className="w-5 h-5 stroke-1" />
                    </div>
                    <p className="font-semibold text-[#1A1612]">
                      {loadingCooperations
                        ? 'Đang tải lời mời hợp tác…'
                        : shopFilter === 'INVITATIONS'
                          ? 'Chưa có lời mời hợp tác đang chờ'
                          : shopFilter === 'CLOSED'
                            ? 'Chưa có hợp tác nào đã từ chối hoặc kết thúc'
                            : 'Chưa có cuộc trò chuyện nào'}
                    </p>
                    <p className="text-[11px] text-[#7D715E] leading-relaxed max-w-[200px] mx-auto">
                      Khám phá các gian hàng đối tác để bắt đầu trao đổi & nhận mẫu thử.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setShowDiscoverModal(true);
                        loadMarketplaceStores();
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#FAF8F5] border border-[#EEDFC6] text-xs font-bold text-[#B88E4F] hover:bg-[#FBF5EB] hover:border-[#C59B58] transition shadow-2xs cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Khám phá gian hàng</span>
                    </button>
                  </div>
                ) : (
                  filteredStores.map((st) => {
                    const isSelected = selectedStore ? st.id === selectedStore.id : false;
                    return (
                      <div
                        key={st.id}
                        id={`shop-item-${st.id}`}
                        data-selected={isSelected}
                        data-incoming-invitation={st.cooperationStatus === 'PENDING' && !st.requestedByKol}
                        className={`px-3 py-2.5 flex items-center gap-2.5 transition-all ${
                          isSelected
                            ? 'bg-[#FBF5EB] border-l-4 border-l-[#C59B58] text-[#1A1612]'
                            : 'hover:bg-[#FAF8F5] text-[#1A1612] border-l-4 border-l-transparent'
                        }`}
                      >
                        <div className="relative shrink-0">
                          <button
                            type="button"
                            onClick={() => openStorefront(st)}
                            title={`Mở gian hàng ${st.name}`}
                            aria-label={`Mở gian hàng ${st.name}`}
                            className="rounded-xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B58]"
                          >
                            <StoreAvatar
                              name={st.name || st.ownerName || 'Gian hàng'}
                              logoUrl={st.logoUrl || st.ownerAvatarUrl}
                              className="w-9 h-9 rounded-xl border border-[#EAE4D7] bg-white shadow-2xs text-xs"
                            />
                          </button>
                          {st.unreadCount ? (
                            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-[#EBD08C] border-2 border-white ring-1 ring-[#C59B58]/30 animate-pulse" />
                          ) : null}
                        </div>

                        <button
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => {
                            cachedLastSelectedStoreId = st.id;
                            setSelectedStoreId(st.id);
                            updateUrl(st.id, activeTab);
                          }}
                          className="flex-1 min-w-0 text-left cursor-pointer bg-transparent border-0 p-0"
                          aria-label={`Mở cuộc trò chuyện với ${st.name}`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <strong className="text-xs font-bold truncate text-[#1A1612] leading-snug" title={st.name}>
                              {st.name}
                            </strong>
                            {st.lastMessageAt && (
                              <span className="text-[10px] text-[#7D715E]/80 shrink-0 font-medium">
                                {formatConvTime(st.lastMessageAt)}
                              </span>
                            )}
                          </div>

                          {st.cooperationStatus === 'PENDING' && (st.requestedByKol
                            ? <span className="mt-1 inline-flex rounded-md border border-[#EEDFC6] bg-[#FBF5EB] px-1.5 py-0.5 text-[10px] font-semibold text-[#8C6226]">Chờ cửa hàng duyệt</span>
                            : <span className="collaboration-invitation-notice" title="Lời mời hợp tác từ cửa hàng"><Handshake size={13} /><span>Lời mời</span><ChevronRight size={12} aria-hidden="true" /></span>)}
                          {st.cooperationStatus === 'REJECTED' && <span className="mt-1 inline-flex rounded-md border border-[#FECACA] bg-[#FEF2F2] px-1.5 py-0.5 text-[10px] font-semibold text-[#DC2626]">Đã từ chối</span>}
                          {st.cooperationStatus === 'CANCELLED' && <span className="mt-1 inline-flex rounded-md border border-[#EAE4D7] bg-[#F3EFE6] px-1.5 py-0.5 text-[10px] font-semibold text-[#7D715E]">{st.requestedByKol ? 'Đã rút yêu cầu' : 'Cửa hàng đã thu hồi lời mời'}</span>}
                          {st.cooperationStatus === 'TERMINATED' && <span className="mt-1 inline-flex rounded-md border border-[#EAE4D7] bg-[#F3EFE6] px-1.5 py-0.5 text-[10px] font-semibold text-[#7D715E]">Đã chấm dứt</span>}
                          {st.cooperationStatus === 'BLOCKED' && <span className="mt-1 inline-flex rounded-md border border-[#FECACA] bg-[#FEF2F2] px-1.5 py-0.5 text-[10px] font-semibold text-[#DC2626]">Đã khóa</span>}

                          {!(st.cooperationStatus === 'PENDING' && !st.requestedByKol && (!st.lastMessageText || st.lastMessageText === 'Lời mời hợp tác từ Shop')) && <div className="flex items-center justify-between gap-1 mt-0.5">
                            <span
                              className={`text-[11px] truncate leading-tight flex-1 min-w-0 ${
                                st.unreadCount ? 'font-bold text-[#1A1612]' : 'text-[#7D715E]'
                              }`}
                              title={st.lastMessageText || 'Chưa có tin nhắn'}
                            >
                              {st.lastMessageText || 'Chưa có tin nhắn'}
                            </span>
                            {st.unreadCount ? (
                              <span className="w-2 h-2 rounded-full bg-[#C59B58] shrink-0" />
                            ) : null}
                          </div>}
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>

        {/* RIGHT COLUMN: Không Gian Làm Việc 1-1 Với Shop */}
        <div className="collaboration-chat-pane flex-1 h-full min-h-0 flex flex-col min-w-0 bg-white overflow-hidden">
          {!selectedStore ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#FAF8F5]">
              <div className="w-14 h-14 rounded-2xl bg-[#FBF5EB] border border-[#EEDFC6] text-[#B88E4F] flex items-center justify-center mb-3 shadow-2xs">
                <Store className="w-7 h-7" />
              </div>
              <h3 className="text-sm font-bold text-[#1A1612] m-0">Chưa có cuộc trò chuyện</h3>
              <p className="text-xs text-[#7D715E] max-w-sm mt-1 mb-4">
                Kết nối với cửa hàng trực thuộc để trao đổi hợp tác.
              </p>
              <button
                type="button"
                onClick={() => {
                  setShowDiscoverModal(true);
                  loadMarketplaceStores();
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#C59B58] hover:bg-[#B88E4F] text-white text-xs font-bold transition shadow-sm cursor-pointer"
              >
                <Store className="w-4 h-4" />
                <span>Khám phá gian hàng</span>
              </button>
            </div>
          ) : (
            <>
              {/* Shop Context Header Bar - Cố định ổn định, không co rút giật layout */}
              <div className="shrink-0 bg-white border-b border-[#EAE4D7] z-20">
                <div className="collaboration-shop-heading px-4 py-3 border-b border-[#EAE4D7] bg-white flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => openStorefront(selectedStore)}
                      title={`Mở gian hàng ${selectedStore.name}`}
                      aria-label={`Mở gian hàng ${selectedStore.name}`}
                      className="rounded-xl cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B58] shrink-0"
                    >
                      <StoreAvatar
                        name={selectedStore.name || selectedStore.ownerName || 'Gian hàng'}
                        logoUrl={selectedStore.logoUrl || selectedStore.ownerAvatarUrl}
                        className="w-10 h-10 rounded-xl border border-[#EAE4D7] shadow-2xs text-sm"
                      />
                    </button>

                    <div className="min-w-0">
                      <div className="collaboration-shop-title-row flex min-w-0 flex-wrap items-center gap-1.5 sm:gap-2">
                        <button
                          type="button"
                          onClick={() => openStorefront(selectedStore)}
                          className="min-w-0 max-w-full text-base font-semibold text-[#1A1612] truncate m-0 p-0 bg-transparent border-0 hover:text-[#B88E4F] cursor-pointer"
                          title={`Mở gian hàng ${selectedStore.name}`}
                        >
                          {selectedStore.name}
                        </button>
                        {selectedStore.cooperationStatus === 'APPROVED' && (
                          <button
                            type="button"
                            id="btn-kol-terminate-collab"
                            onClick={() => setTerminateOpen(true)}
                            className="inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2 py-0 text-[10px] font-semibold text-[#B91C1C] hover:border-[#FCA5A5] hover:bg-[#FEE2E2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#DC2626] transition-colors cursor-pointer"
                            title="Kiểm tra điều kiện & yêu cầu chấm dứt hợp tác với cửa hàng"
                          >
                            Chấm dứt hợp tác
                          </button>
                        )}
                      </div>
                      <div className="collaboration-shop-status">
                      {!(selectedStore.cooperationStatus === 'PENDING' && !selectedStore.requestedByKol) && <div className="collaboration-cooperation-inline">
                        <StoreCooperationPanel
                          mode="kol"
                          storeId={selectedStoreId || undefined}
                          onChanged={() => {
                            void reloadCooperations();
                            void loadConversationsAndStores();
                          }}
                        />
                      </div>}
                        <span className="collaboration-shop-verified"><CheckCircle2 size={13} aria-hidden="true" />Đã xác minh</span>

                      </div>
                    </div>
                  </div>

                  {/* Nút Đề xuất Deal & Xin mã ưu đãi */}
                  {(() => {
                    if (selectedStore.cooperationStatus === 'PENDING' && !selectedStore.requestedByKol) return <div className="collaboration-heading-invitation">
                      <StoreCooperationPanel mode="kol" storeId={selectedStore.id} onChanged={() => {
                        setShopFilter('ALL');
                        void reloadCooperations();
                        void loadConversationsAndStores();
                      }} />
                    </div>;
                    const isCoopLocked = selectedStore.cooperationStatus !== 'APPROVED';
                    const coopLockTitle = selectedStore.cooperationStatus === 'BLOCKED'
                      ? 'Cửa hàng đã khóa hợp tác'
                      : selectedStore.cooperationStatus === 'PENDING'
                        ? 'Cần xác nhận lời mời hợp tác trước khi tạo thỏa thuận / mã ưu đãi'
                        : isClosedRelation(selectedStore.cooperationStatus)
                          ? 'Hợp tác đã từ chối/chấm dứt — cần gửi yêu cầu hợp tác lại trước khi tạo mới'
                          : 'Cần gửi yêu cầu hợp tác và được cửa hàng duyệt trước khi tạo mới';
                    return (
                      <div className="collaboration-heading-actions" data-cooperation-locked={isCoopLocked}>
                        {!isCoopLocked && <button type="button"
                          onClick={() => navigate(`/collaborator/marketing?tab=links&storeId=${encodeURIComponent(selectedStore.id)}`)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#EAE4D7] bg-white px-3 py-1.5 text-xs font-semibold hover:bg-[#FBF5EB]">
                          <Link2 size={14} aria-hidden="true" /> Liên kết tiếp thị
                        </button>}
                        <button
                          type="button"
                          disabled={isCoopLocked}
                          onClick={() => setDealPickerStoreId(selectedStore.id)}
                          title={isCoopLocked ? coopLockTitle : `Đề xuất thỏa thuận độc quyền với ${selectedStore.name}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] text-[#8F682E] text-xs font-semibold cursor-pointer hover:bg-[#F3EFE6] disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <Plus size={13} aria-hidden="true" /> Đề xuất thỏa thuận
                        </button>
                        <button
                          type="button"
                          disabled={isCoopLocked}
                          onClick={() => setCouponProposalStore({ id: selectedStore.id, name: selectedStore.name })}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#EAE4D7] bg-white text-[#1A1612] text-xs font-semibold hover:bg-[#F3EFE6] hover:border-[#C59B58] transition cursor-pointer shrink-0 select-none disabled:opacity-45 disabled:cursor-not-allowed"
                          aria-label={`Xin mã ưu đãi từ ${selectedStore.name}`}
                          title={isCoopLocked ? coopLockTitle : `Đề xuất mã ưu đãi CTV toàn cửa hàng ${selectedStore.name}`}
                        >
                          <Ticket className="w-3.5 h-3.5 text-[#B88E4F]" aria-hidden="true" />
                          <span>Xin mã ưu đãi</span>
                        </button>
                        <button type="button" className="collaboration-search-messages" aria-label="Tìm tin nhắn và tệp trong hội thoại" title="Tìm tin nhắn và tệp" onClick={() => { setActiveTab('messages'); setChatSearchRequest(value => value + 1); }}><Search size={17} /></button>
                      </div>
                    );
                  })()}
                </div>

{/* Sub-Tabs Bar: Cố định 3 Tab (Tin nhắn, Sản phẩm, Hàng mẫu) */}
                <div
                  className="collaboration-compact-tabs px-3 sm:px-4 py-2 bg-white grid grid-cols-3 items-stretch gap-2 border-t border-[#EAE4D7]"
                  role="tablist"
                  aria-label="Nội dung hợp tác với cửa hàng"
                >
                  {[
                    { id: 'messages', label: 'Tin nhắn', icon: MessageSquare },
                    { id: 'products', label: 'Sản phẩm', icon: Package },
                    { id: 'samples', label: 'Hàng mẫu', icon: Truck },
                  ].map((tab) => {
                    const Icon = tab.icon;
                    const isActive = activeTab === tab.id;
                    const count = tabCounts.storeId === selectedStore.id
                        ? tabCounts[tab.id as 'messages' | 'products' | 'samples'] : null;
                    return (
                      <button
                        key={tab.id}
                        id={`subtab-${tab.id}`}
                        type="button"
                        role="tab"
                        title={tab.label}
                        aria-selected={isActive}
                        onClick={() => {
                          setActiveTab(tab.id as any);
                          updateUrl(selectedStoreId || selectedStore?.id, tab.id);
                        }}
                        className={`flex min-w-0 min-h-[40px] items-center justify-center gap-2 px-2 sm:px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer select-none border ${
                          isActive
                            ? 'bg-[#FBF5EB] text-[#1A1612] shadow-2xs border-[#C59B58]'
                            : 'bg-white text-[#7D715E] border-[#EAE4D7] hover:text-[#1A1612] hover:bg-[#FAF8F5] hover:border-[#EEDFC6]'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${isActive ? 'text-[#B88E4F]' : 'text-[#7D715E]'}`} />
                        <span>{tab.label}</span>
                        <span
                          className="inline-flex min-w-[22px] h-5.5 shrink-0 items-center justify-center rounded-full border border-[#EEDFC6] bg-[#FBF5EB] px-1.5 text-[11px] font-bold tabular-nums text-[#795A2D]"
                          aria-label={count === null ? 'Chưa có số liệu' : `${count} ${tab.id === 'messages' ? 'tin nhắn' : tab.id === 'products' ? 'sản phẩm' : 'yêu cầu mẫu'}`}
                        >
                          {count === null ? '—' : count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

          {/* SUB-TAB CONTENTS */}
          <div data-collaboration-content className="flex-1 min-h-0 relative overflow-hidden flex flex-col bg-white">
            {/* 1. CHAT TAB - Mounted persistently to retain conversation state, socket listeners, and scroll */}
            <div className={`h-full w-full overflow-hidden flex flex-col ${activeTab === 'messages' ? 'flex' : 'hidden'}`}>
              <div className="collaboration-chat-section flex-1 min-h-0 min-w-0 overflow-hidden">
                <ChatBoxPage
                  embedded
                  targetStoreId={selectedStore.id}
                  targetStoreName={selectedStore.name}
                  targetStoreLogo={selectedStore.logoUrl}
                  cooperationStatus={selectedStore.cooperationStatus ?? null}
                  hideSidebar
                  hideHeaderInChat
                  searchRequestKey={chatSearchRequest}
                  onConversationRead={handleConversationRead}
                  initialProductContext={initialProductContext}
                  initialConversations={cachedRawConversations}
                  className="h-full w-full border-0 rounded-none shadow-none bg-white"
                />
              </div>
            </div>

            {/* Các Tab còn lại */}
            <div
              ref={tabScrollRef}
              className={`collaboration-tab-scroll h-full w-full overflow-y-auto [overscroll-behavior-y:contain]! [scrollbar-width:thin]! [scrollbar-color:#C59B5880_transparent]! ${
                activeTab === 'messages' ? 'hidden' : activeTab === 'products' ? 'p-4' : 'p-5 space-y-4'
              }`}
            >
              {/* 2. PRODUCTS & SMART REFERRAL LINKS */}
              {activeTab === 'products' && (
                  <div className="collaboration-product-library grid content-start gap-3.5 min-w-0 animate-in fade-in-50 duration-200">
                    {/* Multi-select Action Bar */}
                    {filteredProducts.length > 0 && (
                      <div className="flex items-center justify-between flex-wrap gap-2.5 p-2.5 px-3.5 border border-[#EEDFC6] rounded-xl bg-[#FBF5EB]">
                        <div className="flex items-center gap-3">
                          <label className="flex items-center gap-2 cursor-pointer select-none text-xs font-bold text-[#1A1612]">
                            <input
                              type="checkbox"
                              checked={selectedProductIds.length === filteredProducts.length && filteredProducts.length > 0}
                              onChange={handleSelectAllProducts}
                              className="rounded border-[#DEBE85] text-[#C59B58] focus:ring-[#C59B58] w-4 h-4 cursor-pointer"
                            />
                            <span>Chọn tất cả</span>
                          </label>
                          {selectedProductIds.length > 0 && (
                            <span className="text-xs text-[#8D6936] font-semibold tabular-nums">
                              (Đã chọn <strong className="text-[#B88E4F]">{selectedProductIds.length}</strong> món)
                            </span>
                          )}
                        </div>

                        {selectedProductIds.length > 0 ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedProductIds([])}
                              className="px-2.5 py-1 text-xs text-[#7D715E] hover:text-[#1A1612] font-semibold cursor-pointer"
                            >
                              Bỏ chọn
                            </button>
                            <button
                              type="button"
                              disabled={selectedStore.cooperationStatus !== 'APPROVED'}
                              onClick={() => handleOpenDealModal(undefined, products.filter((p) => selectedProductIds.includes(p.id)))}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#C59B58] hover:bg-[#B88E4F] text-white text-xs font-bold transition shadow-2xs cursor-pointer active:scale-95 disabled:opacity-45 disabled:cursor-not-allowed"
                            >
                              <Handshake size={14} />
                              <span>Đề xuất thỏa thuận · {selectedProductIds.length} sản phẩm</span>
                            </button>
                          </div>
                        ) : null}
                      </div>
                    )}

                    {loadingProducts ? (
                      <div className="grid place-items-center gap-2 min-h-[140px] p-6 border border-dashed border-[#EAE4D7] rounded-xl bg-white text-[#7D715E] text-xs text-center" role="status">
                        <Loader2 className="w-5 h-5 text-[#B88E4F] animate-spin" aria-hidden="true" />
                        <span>Đang tải danh sách sản phẩm...</span>
                      </div>
                    ) : filteredProducts.length === 0 ? (
                      <div className="grid place-items-center gap-2 min-h-[140px] p-6 border border-dashed border-[#EAE4D7] rounded-xl bg-white text-[#7D715E] text-xs text-center">
                        {productsLoadError ? 'Chưa tải được sản phẩm.' : products.length === 0 ? 'Chưa có sản phẩm đang bán đã được duyệt.' : 'Không tìm thấy sản phẩm phù hợp.'}
                        {productsLoadError && <button type="button" onClick={() => void loadStoreProducts(selectedStore.id)} className="underline">Thử lại</button>}
                      </div>
                    ) : (
                      <div className="collaboration-product-grid grid grid-cols-1 sm:grid-cols-2 gap-3 min-w-0">
                        {filteredProducts.map((prod) => {
                            const sampleHistoryReady = samplesStoreId === selectedStore.id;
                            const productSamples = sampleHistoryReady
                              ? samples.filter((sample) => (sample.productId || sample.product?.id) === prod.id)
                              : [];
                            const activeSample = productSamples.find((sample) => [
                              'PENDING', 'APPROVED', 'SHIPPED', 'RECEIVED', 'VIDEO_SUBMITTED',
                              'REVISION_REQUIRED', 'APPEALED', 'OVERDUE', 'DELIVERY_ISSUE',
                            ].includes(sample.status));
                            const sampleStatusLabels: Record<string, string> = {
                              PENDING: 'Đã xin mẫu · Chờ duyệt', APPROVED: 'Đã duyệt mẫu',
                              SHIPPED: 'Mẫu đang giao', RECEIVED: 'Đã nhận mẫu · Chờ đánh giá',
                              VIDEO_SUBMITTED: 'Đã nộp đánh giá', REVISION_REQUIRED: 'Cần sửa đánh giá',
                              APPEALED: 'Đang khiếu nại Trọng tài',
                              OVERDUE: 'Mẫu quá hạn đánh giá', DELIVERY_ISSUE: 'Mẫu có sự cố giao hàng',
                              COMPLETED: 'Đã hoàn thành mẫu', REJECTED: 'Yêu cầu trước bị từ chối',
                              CANCELLED: 'Yêu cầu trước đã hủy',
                            };
                            const displayedSample = activeSample || productSamples[0];
                            const hasCompletedSample = Boolean(productSamples.some((s) => s.status === 'COMPLETED'));
                            const canRequestThisProduct = Boolean(
                              sampleShopApproved && sampleHistoryReady && !activeSample && !hasCompletedSample && canRequestSample && prod.sampleEnabled === true && Number(prod.sampleQuota || 0) > Number(prod.sampleGrantedCount || 0),
                            );
                            const isSelectedForBundle = selectedProductIds.includes(prod.id);
                            const matchedDeal = matchProductDealSummary(exclusiveDeals, prod.id, selectedStore.id);
                            const dealSummary = matchedDeal ? describeProductDeal(matchedDeal) : null;
                            const isLockedDeal = Boolean(matchedDeal?.isLocked);
                            const commRate = matchedDeal && matchedDeal.status === 'APPROVED' && matchedDeal.isLocked
                              ? Number(matchedDeal.approvedRate ?? matchedDeal.effectiveRate)
                              : (prod.commissionRate ? Number(prod.commissionRate) : 10);
                            const commAmount = Math.round((Number(prod.price || 0) * commRate) / 100);

                            const sampleButtonText = !sampleHistoryReady
                              ? (samplesLoadError ? 'Lỗi tải' : 'Kiểm tra…')
                              : activeSample
                              ? 'Đã xin'
                              : hasCompletedSample
                              ? 'Đã nhận'
                              : !sampleShopApproved
                              ? 'Cần duyệt hợp tác'
                              : !canRequestSample
                              ? 'Khóa'
                              : canRequestThisProduct
                              ? `Xin mẫu (${Number(prod.sampleQuota || 0) - Number(prod.sampleGrantedCount || 0)})`
                              : prod.sampleEnabled && Number(prod.sampleQuota || 0) <= Number(prod.sampleGrantedCount || 0)
                              ? 'Hết mẫu'
                              : 'Chưa cấp';

                            return (
                              <div
                                key={prod.id}
                                className={`collaboration-product-card flex flex-col justify-between min-w-0 p-4 border rounded-[14px] bg-white transition ${
                                  !isLockedDeal && isSelectedForBundle ? 'border-[#C59B58] ring-1.5 ring-[#C59B58] bg-[#FBF5EB]/30 shadow-xs' : 'border-[#EAE4D7] hover:border-[#C59B58]/60 hover:shadow-xs'
                                }`}
                              >
                                <div>
                                  <div className="flex items-start gap-3 min-w-0">
                                    <div className="relative shrink-0">
                                      <img
                                        src={prod.imageUrl || '/assets/product-placeholder.svg'} onError={handleProductImageError}
                                        alt={prod.title}
                                        className="w-20 h-20 border border-[#EAE4D7] rounded-xl bg-white object-contain"
                                      />
                                      {!isLockedDeal && (
                                        <label
                                          className="absolute -top-1 -left-1 p-0.5 rounded-md bg-white border border-[#EAE4D7] shadow-xs cursor-pointer hover:border-[#C59B58] transition"
                                          title="Chọn vào gói thỏa thuận"
                                        >
                                          <input
                                            type="checkbox"
                                            checked={isSelectedForBundle}
                                            onChange={() => handleToggleProductSelection(prod.id)}
                                            className="rounded border-[#DEBE85] text-[#C59B58] focus:ring-[#C59B58] w-3.5 h-3.5 block cursor-pointer"
                                          />
                                        </label>
                                      )}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <div className="flex items-center justify-between gap-1.5 min-w-0 mb-1">
                                        <span className="text-[10px] text-[#7D715E] font-mono font-medium truncate max-w-[85px]">
                                          {prod.sku || 'Mã SP'}
                                        </span>
                                      </div>
                                      <h4 className="line-clamp-2 text-[#1A1612] text-sm font-semibold leading-5 min-h-10" title={prod.title}>
                                        {prod.title}
                                      </h4>
                                      <div className="flex items-baseline gap-1.5 mt-1 text-[#1A1612] text-sm font-bold tabular-nums">
                                        <span>
                                          {Number(prod.price).toLocaleString('vi-VN')} ₫
                                        </span>
                                      </div>
                                    </div>
                                  </div>

                                  {displayedSample && (
                                    <div className="mt-3 flex w-full items-center justify-between gap-2">
                                      <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-normal text-[#7D715E]">
                                        {displayedSample.status === 'COMPLETED' && <CheckCircle2 size={14} className="shrink-0 text-[#059669]" aria-hidden="true" />}
                                        <span className="truncate">{sampleStatusLabels[displayedSample.status] || 'Đã xin mẫu'}</span>
                                      </span>
                                      <button
                                      type="button"
                                      onClick={() => { setSampleStatusFilter('ALL'); setTrackingSampleId(displayedSample.id); setActiveTab('samples'); updateUrl(selectedStoreId || selectedStore?.id, 'samples'); }}
                                      className="inline-flex h-[30px] shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#EAE4D7] bg-white px-2.5 text-[11px] font-medium text-[#855F2D] hover:bg-[#FBF5EB] transition cursor-pointer"
                                      title="Xem yêu cầu hàng mẫu"
                                    >
                                      Xem yêu cầu <ExternalLink size={12} aria-hidden="true" />
                                    </button>
                                    </div>
                                  )}
                                  {!displayedSample && <p className="mt-3 text-xs text-[#7D715E]">{!sampleHistoryReady ? (samplesLoadError ? 'Chưa tải được lịch sử mẫu' : 'Đang kiểm tra mẫu…') : prod.sampleEnabled ? `Còn ${Math.max(0, Number(prod.sampleQuota || 0) - Number(prod.sampleGrantedCount || 0))} mẫu` : 'Chưa cấp mẫu'}</p>}

                                  {/* Commission Box: 1 SINGLE LINE, ZERO WRAPPING */}
                                  <div className="collaboration-product-commission">
                                    <div><span>Thù lao áp dụng</span><strong>{commRate}%</strong></div>
                                    <div><span>Ước tính</span><strong>{commAmount.toLocaleString('vi-VN')} ₫</strong></div>
                                  </div>
                                  {dealSummary && (
                                    <p className={`mt-2 text-[11px] font-medium ${isLockedDeal ? 'text-[#895514]' : 'text-[#7D715E]'}`}>
                                      {dealSummary.headline} · {dealSummary.deadline}
                                    </p>
                                  )}
                                </div>

                                {/* Action Buttons */}
                                <div className="collaboration-product-actions mt-4 pt-3 border-t border-[#EAE4D7]">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenLinkModal(prod)}
                                      className="inline-flex items-center justify-center gap-1.5 h-8 px-2 rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] text-[#8C6226] text-xs font-bold hover:bg-[#F3EFE6] hover:border-[#C59B58] transition cursor-pointer whitespace-nowrap"
                                    >
                                      <Link2 className="w-3.5 h-3.5 text-[#B88E4F] shrink-0" />
                                      <span className="whitespace-nowrap">Lấy liên kết</span>
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (selectedStore.cooperationStatus !== 'APPROVED') {
                                          toast.error('Cần kết nối và xác nhận hợp tác trước khi xin hàng mẫu.');
                                          return;
                                        }
                                        if (!canRequestSample) {
                                          toast.error(sampleEligibility?.blockReason || 'Cần hoàn tất xác minh danh tính và liên kết kênh mạng xã hội trước khi xin mẫu.');
                                          return;
                                        }
                                        if (!canRequestThisProduct) {
                                          toast.error('Cửa hàng hiện chưa bật cấp mẫu cho sản phẩm này hoặc đã hết hạn mức.');
                                          return;
                                        }
                                        setSampleTermsAccepted(false);
                                        setSampleRecipientName('');
                                        setSampleRecipientPhone('');
                                        setSampleRecipientPhoneConfirmed(false);
                                        setShippingAddress('');
                                        setRequestSampleModalProduct({ ...prod, sampleStoreId: selectedStore?.id });
                                      }}
                                      disabled={!canRequestThisProduct}
                                      className="inline-flex items-center justify-center gap-1.5 h-8 px-2 rounded-xl border border-[#EAE4D7] bg-white text-[#1A1612] text-xs font-bold hover:bg-[#FAF8F5] hover:border-[#C59B58] transition cursor-pointer disabled:bg-[#FAF8F5] disabled:text-[#9A8E7C] disabled:cursor-not-allowed whitespace-nowrap"
                                      title={!sampleHistoryReady ? 'Cần tải lịch sử mẫu trước khi đăng ký' : activeSample ? 'Bạn đã có yêu cầu đang xử lý. Xem tab Hàng mẫu.' : !sampleShopApproved ? 'Cần được cửa hàng duyệt hợp tác trước khi xin mẫu.' : !canRequestSample ? (sampleEligibility?.blockReason || 'Hoàn tất xác minh danh tính và liên kết kênh mạng xã hội để mở khóa') : !canRequestThisProduct ? 'Cửa hàng chưa bật cấp mẫu hoặc đã hết hạn mức' : 'Xin mẫu dùng thử'}
                                    >
                                      <Package className="w-3.5 h-3.5 text-[#B88E4F] shrink-0" />
                                      <span className="whitespace-nowrap truncate">{sampleButtonText}</span>
                                    </button>

                                  {isLockedDeal && matchedDeal ? (
                                    <DealKpiProgress
                                      id={matchedDeal.id}
                                      product={prod}
                                      storeName={selectedStore.name}
                                      triggerLabel="Chi tiết thỏa thuận"
                                      wrapperClassName="w-full"
                                      triggerClassName="w-full inline-flex items-center justify-center gap-1.5 h-8 px-2 rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] text-[#8C6226] text-xs font-bold hover:border-[#C59B58] hover:bg-[#F5E6CA] transition cursor-pointer shadow-2xs"
                                    />
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={selectedStore.cooperationStatus !== 'APPROVED'}
                                      onClick={() => handleOpenDealModal(prod)}
                                      className="w-full inline-flex items-center justify-center gap-1.5 h-8 px-2 rounded-xl border border-[#EAE4D7] bg-[#FAF8F5] text-[#8C6226] text-xs font-bold hover:bg-[#FBF5EB] hover:border-[#C59B58] hover:text-[#B88E4F] transition cursor-pointer shadow-2xs disabled:opacity-45 disabled:cursor-not-allowed"
                                    >
                                      <Handshake className="w-3.5 h-3.5 text-[#B88E4F] shrink-0" />
                                      <span className="truncate">Đề xuất thỏa thuận</span>
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </div>
                )}

                {/* 3. SAMPLES TAB - 4 BƯỚC */}
                {activeTab === 'samples' && (
                  <div className="collaboration-sample-workspace grid content-start gap-4 min-w-0 rounded-[14px] border border-[#EAE4D7] bg-white p-4 animate-in fade-in-50 duration-200">


                    {/* Banners cảnh báo hạn nộp video / khóa quyền xin mẫu */}
                    {overdueSamplesCount > 0 ? (
                      <div className="p-3.5 rounded-xl border border-[#F1C9C6] bg-[#FEF2F1] text-xs text-[#DC2626] flex items-start gap-2.5">
                        <ShieldAlert className="w-4 h-4 shrink-0 text-[#DC2626] mt-0.5" />
                        <div className="flex-1">
                          <strong className="block font-bold">Khóa quyền xin mẫu mới do có đơn quá hạn 14 ngày</strong>
                          <p className="mt-0.5 text-[11px] text-[#7D715E] leading-relaxed">
                            Bạn có <strong className="text-[#DC2626]">{overdueSamplesCount}</strong> đơn mẫu quá hạn chưa nghiệm thu video. Vui lòng bấm "Nộp liên kết video đánh giá" ở các đơn bên dưới để mở lại quyền nhận mẫu toàn hệ thống.
                          </p>
                        </div>
                      </div>
                    ) : urgentSamplesCount > 0 ? (
                      <div className="p-3 rounded-xl border border-[#F59E0B]/40 bg-[#FFFBEB] text-xs text-[#92400E] flex items-center gap-2.5">
                        <AlertTriangle className="w-4 h-4 shrink-0 text-[#D97706]" />
                        <div className="flex-1 text-[11px]">
                          Nhắc nhở: Bạn có <strong className="text-[#D97706]">{urgentSamplesCount}</strong> đơn mẫu sắp hết hạn nộp video đánh giá (dưới 3 ngày). Vui lòng nộp video sớm để duy trì quyền nhận mẫu.
                        </div>
                      </div>
                    ) : null}

                    {/* Danh sách mẫu & Bộ lọc vòng đời mẫu */}
                    <div className="collaboration-sample-toolbar">
                      <div className="collaboration-sample-filters" role="tablist" aria-label="Lọc trạng thái yêu cầu mẫu">
                        {SAMPLE_FILTER_GROUPS.map((group) => {
                          const isActive = sampleStatusFilter === group.id;
                          const count = groupCounts[group.id] || 0;
                          const hasWarning = group.isWarning && count > 0;

                          return (
                            <button
                              key={group.id}
                              type="button"
                              role="tab"
                              aria-selected={isActive}
                              onClick={() => setSampleStatusFilter(group.id)}
                              className={`inline-flex items-center gap-1.5 shrink-0 px-2.5 py-1.5 rounded-lg text-xs transition-all cursor-pointer ${
                                isActive
                                  ? 'bg-[#C59B58] text-white shadow-2xs font-bold'
                                  : hasWarning
                                  ? 'bg-[#FEF2F1] text-[#DC2626] border border-[#F1C9C6] hover:bg-[#FEE2E2] font-semibold'
                                  : 'bg-[#FBF5EB] text-[#7D715E] border border-[#EEDFC6] hover:bg-[#F3EFE6] hover:text-[#1A1612] font-semibold'
                              }`}
                            >
                              <span>{group.label}</span>
                              <span
                                className={`inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] font-bold rounded-full tabular-nums ${
                                  isActive
                                    ? 'bg-white/25 text-white'
                                    : hasWarning
                                    ? 'bg-[#DC2626] text-white'
                                    : 'bg-black/5 text-[#7D715E]'
                                }`}
                              >
                                {count}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('products');
                          updateUrl(selectedStoreId || selectedStore?.id, 'products');
                        }}
                        className="inline-flex h-10 items-center justify-center gap-1.5 shrink-0 px-4 border border-[#EEDFC6] rounded-xl bg-[#FBF5EB] text-[#855F2D] text-xs font-semibold hover:bg-[#F3EFE6] transition cursor-pointer"
                      >
                        <Plus size={13} aria-hidden="true" />
                        <span>Xin mẫu</span>
                      </button>
                    </div>
                    {loadingSamples ? (
                      <div className="grid place-items-center gap-2 min-h-[120px] text-xs text-[#7D715E] text-center" role="status">
                        <Loader2 className="w-5 h-5 text-[#B88E4F] animate-spin" aria-hidden="true" />
                        <span>Đang tải dữ liệu hàng mẫu...</span>
                      </div>
                    ) : samplesLoadError && samples.length === 0 ? (
                      <div role="alert" className="grid place-items-center content-center gap-3 min-h-[180px] p-6 rounded-xl border border-[#EAE4D7] bg-white text-center">
                        <p className="m-0 text-sm font-semibold text-[#1A1612]">Chưa tải được yêu cầu hàng mẫu</p>
                        <button type="button" onClick={() => void loadStoreSamples(selectedStore.id)} className="rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-4 py-2 text-xs font-semibold text-[#795522]">Thử lại</button>
                      </div>
                    ) : samples.length === 0 ? (
                      <div className="grid place-items-center content-center gap-2 min-h-[180px] p-6 border border-[#EAE4D7] rounded-xl bg-white text-[#7D715E] text-center">
                        <span className="grid place-items-center w-10 h-10 rounded-xl bg-[#FBF5EB] text-[#B88E4F] border border-[#EEDFC6]"><Package size={19} aria-hidden="true" /></span>
                        <h4 className="m-0 text-[#1A1612] text-sm font-bold">Chưa có đơn xin mẫu nào từ {selectedStore.name}</h4>
                        <p className="max-w-sm m-0 text-[#7D715E] text-xs leading-relaxed">
                          Vào tab “Sản phẩm” và chọn “Xin mẫu”. Yêu cầu và tiến trình nhận hàng sẽ hiện tại đây.
                        </p>
                      </div>
                    ) : visibleSamples.length === 0 ? (
                      <div className="grid place-items-center gap-2 min-h-[120px] text-xs text-[#7D715E] text-center">
                        Không có yêu cầu nào ở trạng thái đã chọn.
                      </div>
                    ) : (
                      <div className="collaboration-sample-grid grid gap-3 min-w-0">
                        {visibleSamples.map((samp: any) => {
                          const sandboxShipment = isSandboxShipment(samp);
                          const status = displaySampleStatus(samp) || 'PENDING';
                          const isShipped = !sandboxShipment && status === 'SHIPPED';
                          const awaitingReceipt = isShipped || status === 'DELIVERY_ISSUE';
                          const canSubmitVideo = !sandboxShipment && ['RECEIVED', 'OVERDUE', 'REVISION_REQUIRED'].includes(status);
                          const activeDeadline = ['PENDING', 'APPROVED', 'SHIPPED', 'DELIVERY_ISSUE'].includes(status) ? null : samp.revisionDeadlineAt && ['REVISION_REQUIRED', 'OVERDUE'].includes(status)
                            ? samp.revisionDeadlineAt
                            : samp.deadlineAt;
                          const deadlineInfo = activeDeadline ? formatDeadlineCountdown(activeDeadline) : null;
                          const statusLabel: Record<string, string> = {
                            PENDING: 'Chờ cửa hàng duyệt', APPROVED: 'Cửa hàng đã duyệt', SHIPPED: 'Đang giao',
                            RECEIVED: 'Đã nhận · chờ video', VIDEO_SUBMITTED: 'Chờ cửa hàng nghiệm thu',
                            REVISION_REQUIRED: 'Cửa hàng yêu cầu sửa video', APPEALED: 'Đang chờ Trọng tài phân xử', COMPLETED: 'Đã hoàn tất',
                            OVERDUE: 'Quá hạn video · cần xử lý', REJECTED: 'Cửa hàng từ chối',
                            CANCELLED: 'Đã hủy', DELIVERY_ISSUE: 'Có sự cố giao hàng',
                          };

                          return (
                            <div
                              key={samp.id}
                              className="collaboration-sample-card grid grid-cols-1 items-start gap-3 min-w-0 p-4 border border-[#EAE4D7] rounded-xl bg-white"
                              data-status={status.toLowerCase()}
                            >
                              <div className="flex items-start gap-3 min-w-0">
                                <img
                                  src={samp.product?.imageUrl || '/assets/product-placeholder.svg'} onError={handleProductImageError}
                                  alt={samp.product?.title || 'Sản phẩm'}
                                  className="w-16 h-16 shrink-0 border border-[#EAE4D7] rounded-xl bg-white object-contain"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-start justify-between gap-3"><strong className="block line-clamp-2 text-[#1A1612] text-sm font-semibold leading-5">
                                    {samp.product?.title || 'Sản phẩm mẫu'}
                                  </strong>
                                  <span className="shrink-0 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-2 py-1 text-[11px] text-[#855F2D]" data-status={status.toLowerCase()}>{sandboxShipment ? <SampleSandboxStatus charges={samp.shippingCharges} /> : statusLabel[status] || status}</span></div>
                                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                    {samp.trackingNumber && (
                                      <span className="inline-flex max-w-full items-center gap-2 text-xs text-[#7D715E]"><Truck size={13} className="shrink-0" /><span className="truncate">{samp.carrier || 'Vận đơn'} · {samp.trackingNumber}</span><button type="button" aria-label="Sao chép mã vận đơn" onClick={() => { void navigator.clipboard.writeText(samp.trackingNumber).then(() => toast.success('Đã sao chép mã vận đơn')).catch(() => toast.error('Không sao chép được mã vận đơn.')); }} className="shrink-0 p-1"><Copy size={13}/></button></span>
                                    )}
                                    {deadlineInfo && !['COMPLETED', 'REJECTED', 'CANCELLED'].includes(status) && (
                                      <span
                                        className={`inline-flex items-center gap-1 px-2 py-0.5 border rounded-md text-[10px] font-semibold ${
                                          deadlineInfo.isOverdue
                                            ? 'border-[#F1C9C6] bg-[#FEF2F1] text-[#DC2626]'
                                            : deadlineInfo.isUrgent
                                            ? 'border-[#F59E0B]/50 bg-[#FFFBEB] text-[#D97706]'
                                            : 'border-[#EEDFC6] bg-[#FBF5EB] text-[#8D6936]'
                                        }`}
                                      >
                                        {deadlineInfo.isOverdue ? (
                                          <ShieldAlert size={11} className="text-[#DC2626]" />
                                        ) : deadlineInfo.isUrgent ? (
                                          <AlertTriangle size={11} className="text-[#D97706]" />
                                        ) : null}
                                        <span>{deadlineInfo.text}</span>
                                        <span className="text-[#7D715E] font-normal">· hạn {new Date(activeDeadline).toLocaleDateString('vi-VN')}</span>
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              <div className="collaboration-sample-dates">
                                <div><span>Ngày yêu cầu</span><strong>{samp.createdAt ? new Date(samp.createdAt).toLocaleString('vi-VN', {timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'numeric'}) : 'Chưa cập nhật'}</strong></div>
                                {samp.receivedAt && <div><span>Ngày nhận hàng</span><strong>{new Date(samp.receivedAt).toLocaleString('vi-VN', {timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'numeric'})}</strong></div>}
                                <div>
                                  <span>Hạn nộp video (SLA 14 ngày)</span>
                                  <strong>
                                    {(activeDeadline || samp.deadlineAt) ? new Date(activeDeadline || samp.deadlineAt).toLocaleString('vi-VN', {timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'numeric'}) : 'Tính từ khi nhận hàng'}
                                    {(() => {
                                      const target = activeDeadline || samp.deadlineAt;
                                      if (!target || ['COMPLETED', 'CANCELLED', 'REJECTED'].includes(status)) return null;
                                      const daysLeft = Math.ceil((new Date(target).getTime() - Date.now()) / 86400000);
                                      return <small className={`ml-1.5 font-semibold ${daysLeft < 0 ? 'text-[#DC2626]' : 'text-[#8C6226]'}`}>({daysLeft < 0 ? `Quá hạn ${Math.abs(daysLeft)} ngày` : `Còn ${daysLeft} ngày`})</small>;
                                    })()}
                                  </strong>
                                </div>
                              </div>
                              <div className="collaboration-sample-primary-actions"><button type="button" onClick={() => setTrackingSampleId(samp.id)}><Package size={14}/>Xem yêu cầu</button>{samp.videoAssets?.some((asset: any) => asset.urlOrContent) && <button type="button" onClick={() => { setTrackingSampleId(samp.id); }}><Video size={14}/>Xem video</button>}</div>
                              <div className={`sample-lifecycle-actions ${status === 'PENDING' ? 'sample-lifecycle-actions-pending' : ''} flex min-w-0 flex-wrap items-center justify-end gap-1.5 border-t border-[#EAE4D7] pt-2.5`}>
                                {status === 'APPROVED' && !sandboxShipment && !samp.trackingNumber && (
                                  <div role="status" className="flex w-full items-center gap-2.5 rounded-xl bg-[#FAF8F5] px-3 py-2">
                                    <Truck size={15} className="shrink-0 text-[#B88E4F]" aria-hidden="true" />
                                    <div>
                                      <p className="m-0 text-xs font-semibold text-[#1A1612]">Chờ cửa hàng tạo vận đơn GHN</p>
                                      <p className="mt-0.5 text-[10.5px] leading-relaxed text-[#7D715E]">Mã vận đơn sẽ xuất hiện sau khi cửa hàng bàn giao bưu cục.</p>
                                    </div>
                                  </div>
                                )}
                                {status === 'PENDING' && <button type="button"
                                  onClick={() => handleEditSampleRequest(samp)}
                                  className="inline-flex items-center justify-center min-h-[30px] px-2.5 py-1 border border-[#EEDFC6] rounded-lg bg-[#FBF5EB] text-[#795A2D] text-xs font-semibold hover:bg-[#F3EFE6]">
                                  Sửa thông tin
                                </button>}
                                {status === 'PENDING' && (
                                  <button
                                    type="button"
                                    onClick={() => handleCancelSampleRequest(samp.id)}
                                    className="inline-flex items-center justify-center gap-1.5 min-h-[30px] px-2.5 py-1 border border-[#F1C9C6] rounded-lg bg-white text-[#DC2626] text-xs font-semibold hover:bg-[#FEF2F1] transition cursor-pointer"
                                  >
                                    Hủy yêu cầu
                                  </button>
                                )}
                                {awaitingReceipt && samp.carrier?.toUpperCase().includes('GHN') && (
                                  <span className="basis-full text-[10.5px] text-[#7D715E] italic">Hạn nộp video bắt đầu khi GHN xác nhận giao thành công.</span>
                                )}
                                {isShipped && !samp.receivedAt && samp.carrier && !samp.carrier.toUpperCase().includes('GHN') && (
                                  <button
                                    type="button"
                                    onClick={() => void handleConfirmReceivedSample(samp.id)}
                                    className="inline-flex items-center justify-center gap-1.5 min-h-[30px] px-3 py-1 border border-[#C59B58] rounded-lg bg-gradient-to-r from-[#C59B58] to-[#B88E4F] text-white text-xs font-bold hover:opacity-95 transition cursor-pointer shadow-xs"
                                  >
                                    <CheckCircle2 size={13} aria-hidden="true" />
                                    <span>Đã nhận được hàng</span>
                                  </button>
                                )}
                                {status === 'REVISION_REQUIRED' && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const reason = window.prompt('Nhập giải trình gửi Quản lý vận hành trọng tài (tối thiểu 15 ký tự):')?.trim();
                                      if (!reason) return;
                                      if (reason.length < 15) {
                                        toast.error('Giải trình khiếu nại cần ít nhất 15 ký tự.');
                                        return;
                                      }
                                      api.post(`/sample-requests/${samp.id}/appeal`, { reason })
                                        .then(() => {
                                          toast.success('Đã gửi yêu cầu Trọng tài. Thời hạn đã tạm đóng băng.');
                                          if (selectedStore?.id) void loadStoreSamples(selectedStore.id);
                                        })
                                        .catch((err: any) => toast.error(err?.response?.data?.message || 'Không gửi được khiếu nại.'));
                                    }}
                                    className="inline-flex items-center justify-center gap-1.5 min-h-[30px] px-2.5 py-1 border border-[#EEDFC6] rounded-lg bg-[#FBF5EB] text-[#8C6226] text-xs font-semibold hover:bg-[#F3EFE6] transition cursor-pointer"
                                  >Yêu cầu Trọng tài</button>
                                )}
                                {isShipped && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const reason = window.prompt('Mô tả sự cố giao hàng:');
                                      if (reason?.trim()) {
                                        api.patch(`/sample-requests/${samp.id}/delivery-issue`, { reason: reason.trim() })
                                          .then(() => loadStoreSamples(selectedStore.id))
                                          .catch((err: any) => toast.error(err?.response?.data?.message || 'Không gửi được báo cáo sự cố.'));
                                      }
                                    }}
                                    className="inline-flex items-center justify-center gap-1.5 min-h-[30px] px-2.5 py-1 border border-[#EAE4D7] rounded-lg bg-white text-[#7D715E] text-xs font-semibold hover:border-[#EEDFC6] hover:bg-[#FBF5EB] transition cursor-pointer"
                                  >Báo sự cố</button>
                                )}
                                {canSubmitVideo && (
                                  <button
                                    type="button"
                                    onClick={() => setSubmitVideoSample(samp)}
                                    className="inline-flex items-center justify-center gap-1.5 min-h-[30px] px-3 py-1 border border-[#C59B58] rounded-lg bg-[#C59B58] text-[#231D15] text-xs font-bold hover:bg-[#B88E4F] transition cursor-pointer shadow-xs"
                                  >
                                    <Video size={13} aria-hidden="true" />
                                    <span>Nộp liên kết video đánh giá</span>
                                  </button>
                                )}
                              </div>
                              {trackingSampleId === samp.id && createPortal(<Modal isOpen stickyHeader className="collaboration-sample-details" onClose={() => setTrackingSampleId(null)} title="Chi tiết yêu cầu mẫu" subtitle="Thông tin đăng ký, giao nhận và đánh giá" icon={<Package size={20}/>} maxWidth="4xl" bodyClassName="space-y-5 text-sm" footer={<button type="button" onClick={() => setTrackingSampleId(null)} className="rounded-lg border border-[#EAE4D7] bg-white px-5 py-2 text-xs font-semibold text-[#655846]">Đóng</button>}>
                                <SampleRequestSummary request={samp} storeName={selectedStore.name} statusLabel={statusLabel[status] || status} deadline={activeDeadline} />
                                  {samp.videoRejectionReason && (
                                    <p className="mt-1 text-[11px] text-[#DC2626] leading-normal font-semibold">Lý do cần sửa: {samp.videoRejectionReason}</p>
                                  )}
                                  {samp.rejectedReason && status === 'REJECTED' && (
                                    <p className="mt-1 text-[11px] text-[#DC2626] leading-normal font-semibold">Lý do: {samp.rejectedReason}</p>
                                  )}
                                  {samp.videoAssets?.length > 0 && (
                                    <details open className="mt-1.5 text-[11px] text-[#7D715E]">
                                      <summary className="flex min-h-9 cursor-pointer list-none items-center gap-2 rounded-lg border border-[#EAE4D7] bg-[#FAF8F5] px-3 font-semibold text-[#795A2D] [&::-webkit-details-marker]:hidden"><Video size={14} aria-hidden="true" />Video đánh giá đã nộp <span className="ml-auto text-[10px] text-[#7D715E]">{samp.videoAssets.length}</span><ChevronDown size={14} aria-hidden="true" /></summary>
                                      {samp.videoAssets?.length > 0 && <div className="mt-3 border-t border-[#EAE4D7] pt-2">
                                        <p className="font-semibold text-[#1A1612]">Video đã nộp</p>
                                        <ul className="mt-1 grid gap-2">
                                        {(samp.videoAssets || []).map((asset: any) => (
                                          <li key={asset.id}>
                                            <a href={asset.urlOrContent} target="_blank" rel="noreferrer" className="text-[#8D6936] underline">{asset.title || 'Video đã gửi'}</a>
                                            {' · '}{sampleVideoStatusLabels[asset.status] || 'Đang xử lý'}{asset.rejectionReason ? ` · Lý do: ${asset.rejectionReason}` : ''}
                                          </li>
                                        ))}
                                        </ul>
                                      </div>}
                                    </details>
                                  )}

                                <SampleSandboxWaybills charges={samp.shippingCharges} primary={sandboxShipment} productId={samp.product?.id} productTitle={samp.product?.title} sampleRequestId={samp.id} />
                                {samp.trackingNumber && samp.carrier?.toUpperCase().includes('GHN') && !sandboxShipment && <GhnTrackingTimeline orderCode={samp.trackingNumber} environment="LIVE" sampleRequestId={awaitingReceipt ? samp.id : undefined} onSampleDelivered={() => loadStoreSamples(selectedStore.id)} />}
                                {sampleHistoryHasDateConflict(samp) && <p className="rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] p-3 text-xs text-[#79592C]">Mốc nhận mẫu hoặc nộp video sớm hơn ngày tạo yêu cầu; cần đối chiếu dữ liệu hồ sơ.</p>}<section className="sample-request-history"><header><h3>Lịch sử xử lý</h3><span>{sampleHistoryEvents(samp).length} mốc</span></header><div className="sample-request-history-scroll" role="region" aria-label="Lịch sử xử lý yêu cầu mẫu" tabIndex={0}>{sampleHistoryEvents(samp).map(event => <div key={event.id}><span>{sampleEventLabel(event.action)}</span><time dateTime={event.createdAt}>{new Date(event.createdAt).toLocaleTimeString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit'})} · {new Date(event.createdAt).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</time></div>)}</div></section>
                              </Modal>, document.body)}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

              </div>
            </div>
          </>
        )}
      </div>
    </div>

      {/* MODAL 1: LẤY LINK TIẾP THỊ & MÃ QR */}
      {linkModalProduct && (() => {
        const activeDeal = exclusiveDeals.find(
          (d) => (d.productId === linkModalProduct.id || d.product?.id === linkModalProduct.id) && (d.status === 'APPROVED' || d.isCurrentDeal)
        );
        const effectiveRate = activeDeal
          ? Number(activeDeal.approvedCommissionRate || activeDeal.proposedCommissionRate || 10)
          : (linkModalProduct.commissionRate ? Number(linkModalProduct.commissionRate) : 10);
        const commissionAmount = Math.round(Number(linkModalProduct.price || 0) * (effectiveRate / 100));

        return (
          <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-200">
            <div role="dialog" aria-modal="true" aria-label="Liên kết và mã QR tiếp thị" className="collaboration-share-dialog bg-white border border-[#EAE4D7] rounded-2xl w-full max-w-[660px] max-h-[88dvh] shadow-xl overflow-y-auto text-left">
              <div className="p-4 border-b border-[#EAE4D7] flex items-center justify-between bg-[#FAF8F5]">
                <div className="flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-[#B88E4F]" />
                  <h3 className="text-sm font-bold text-[#1A1612] m-0">
                    Chia sẻ sản phẩm
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => { linkRequest.current++; setLinkLoading(false); setLinkModalProduct(null); }}
                  aria-label="Đóng chia sẻ sản phẩm"
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-[#7D715E] hover:bg-[#F3EFE6] cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="p-5 sm:p-6 flex flex-col gap-5">
                <div className="p-3 bg-[#FAF8F5] border border-[#EAE4D7] rounded-xl flex items-center gap-3">
                  <img
                    src={linkModalProduct.imageUrl} onError={handleProductImageError}
                    alt={linkModalProduct.title}
                    className="w-16 h-16 rounded-xl object-contain border border-[#EAE4D7] bg-white shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <strong className="text-sm font-semibold text-[#1A1612] line-clamp-2 block">
                      {linkModalProduct.title}
                    </strong>
                    <div className="flex items-center gap-1.5 mt-1">
                      <span className={`text-[11px] font-bold px-1.5 py-0.5 rounded-md border ${
                        activeDeal
                          ? 'bg-[#FAF0DD] text-[#9E7332] border-[#E8D4B0]'
                          : 'bg-[#FBF5EB] text-[#B88E4F] border-[#EEDFC6]'
                      }`}>
                        Thù lao {effectiveRate}%
                      </span>
                      <span className="text-[11px] text-[#7D715E] font-medium">
                        (~{commissionAmount.toLocaleString('vi-VN')} ₫)
                      </span>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#1A1612] block mb-1">
                    Liên kết tiếp thị
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      readOnly
                      value={generatedShortlink}
                      placeholder={linkLoading ? 'Đang lấy liên kết tiếp thị…' : 'Chưa có liên kết tiếp thị'}
                      className="min-w-0 h-11 flex-1 bg-white border border-[#EAE4D7] rounded-xl px-3 text-xs text-[#1A1612] outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      disabled={!generatedShortlink || linkLoading}
                      className="h-11 px-4 rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] hover:bg-[#F3EFE6] text-[#855F2D] text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer transition disabled:opacity-50"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Sao chép</span>
                    </button>
                  </div>
                </div>

                {linkLoading && <div role="status" className="flex items-center justify-center gap-2 py-10 text-sm text-[#7D715E]"><Loader2 size={18} className="animate-spin"/>Đang tải liên kết và mã QR…</div>}
                {linkError && <p role="alert" className="text-sm text-[#DC2626]">{linkError} <button type="button" className="underline" onClick={() => void handleOpenLinkModal(linkModalProduct)}>Thử lại</button></p>}
                {generatedQr && (
                  <div className="flex items-center justify-center gap-6 p-5 bg-white rounded-xl border border-[#EAE4D7] max-sm:flex-col">
                    <img src={generatedQr} alt="Mã QR tiếp thị" className="w-40 h-40 rounded-xl bg-white p-2 border border-[#EAE4D7] shrink-0" />
                    <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-[#1A1612]">Mã QR tiếp thị</span>
                      <a
                        href={generatedQr}
                        download={`QR_${linkModalProduct.sku || 'scanms'}.png`}
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-4 text-xs text-[#855F2D] font-semibold hover:bg-[#F3EFE6]"
                      >
                        <Download className="w-3.5 h-3.5" /> Tải PNG
                      </a>
                    </div>
                  </div>
                )}

                <div className="pt-2 border-t border-[#EAE4D7] flex justify-between items-center">
                  <button
                    type="button"
                    onClick={() => navigate('/collaborator/links')}
                    className="text-xs text-[#B88E4F] font-semibold hover:underline"
                  >
                    Quản lý liên kết tiếp thị →
                  </button>
                  <button
                    type="button"
                    onClick={() => { linkRequest.current++; setLinkLoading(false); setLinkModalProduct(null); }}
                    className="px-3.5 py-1.5 rounded-xl border border-[#EAE4D7] bg-white text-xs font-semibold text-[#1A1612] hover:bg-[#FAF8F5] cursor-pointer"
                  >
                    Đóng
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Sample request: review commitment and delivery details */}
      {requestSampleModalProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#231D15]/40 p-3 backdrop-blur-xs sm:p-5">
          <div role="dialog" aria-modal="true" aria-labelledby="sample-request-title" className="sample-application-dialog relative flex max-h-[92dvh] w-full max-w-[720px] flex-col overflow-hidden rounded-3xl border border-[#EAE4D7] bg-white text-left shadow-[0_24px_80px_rgba(35,29,21,0.2)]">
            {/* Modal Header */}
            <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-4 pt-5 sm:px-6">
              <div className="flex items-center gap-2.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#FBF5EB] text-[#B88E4F]">
                  <Package className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3 id="sample-request-title" className="m-0 text-base font-bold tracking-tight text-[#1A1612]">
                    {requestSampleModalProduct._editingRequest ? 'Chỉnh sửa yêu cầu mẫu' : 'Đăng ký nhận mẫu'}
                  </h3>
                  <p className="text-[11px] text-[#7D715E] m-0">
                    Đánh giá sản phẩm · Giao hàng GHN
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRequestSampleModalProduct(null)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FAF8F5] text-[#7D715E] transition hover:bg-[#F3EFE6] hover:text-[#1A1612] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B58]"
                aria-label="Đóng"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Product Mini Bar */}
            <div className="sample-application-product mx-5 mb-1 flex shrink-0 items-center justify-between gap-3 rounded-2xl border border-[#EAE4D7] bg-[#FAF8F5] p-3 sm:mx-6">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={requestSampleModalProduct.imageUrl} onError={handleProductImageError}
                  alt={requestSampleModalProduct.title}
                  className="h-12 w-12 shrink-0 rounded-xl border border-[#EAE4D7] bg-white object-cover"
                />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#1A1612] truncate m-0">
                    {requestSampleModalProduct.title}
                  </p>
                  <p className="text-[11px] text-[#7D715E] m-0 mt-0.5 flex items-center gap-2">
                    <span>{selectedStore?.name || 'Gian hàng đối tác'}</span>
                    <span>•</span>
                    <span>Giá gốc: <strong className="text-[#1A1612] font-semibold">{Number(requestSampleModalProduct.price).toLocaleString('vi-VN')} ₫</strong></span>
                  </p>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-md bg-[#FBF5EB] text-[#8A642C] border border-[#EEDFC6] text-[10px] font-bold whitespace-nowrap shrink-0">
                Mẫu miễn phí
              </span>
            </div>

            {/* Modal Body */}
            <form id="sample-application-form" onSubmit={handleSubmitSampleRequest} className="flex min-h-0 flex-col gap-4 overflow-y-auto overscroll-contain px-5 pt-4 sm:px-6">
              <fieldset className="m-0 min-w-0 space-y-3 border-0 p-0">
                <legend className="mb-3 flex items-center gap-2 text-xs font-bold text-[#1A1612]"><Video size={15} className="text-[#B88E4F]" aria-hidden="true" />Nội dung đánh giá</legend>
              {/* Row 1: Kênh MXH & Định dạng */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-[#1A1612] block mb-1">
                    Kênh mạng xã hội <span className="text-rose-600">*</span>
                  </label>
                  <Select
                    searchable={socialChannels.length > 5}
                    value={sampleSocialChannelId}
                    onChange={(e) => setSampleSocialChannelId(e.target.value)}
                    className="w-full text-xs h-9 py-0 px-2.5"
                    placeholder="Chọn kênh đăng video"
                    required
                    options={[
                      { value: '', label: 'Chọn kênh đăng video', disabled: true },
                      ...socialChannels.map((channel) => ({
                        value: channel.id,
                        label: `${channel.platformName} · ${channel.channelName || channel.channelUrl} (${Number(channel.followerCount || 0).toLocaleString('vi-VN')} fl)`,
                      })),
                    ]}
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-[#1A1612] block mb-1">
                    Định dạng đánh giá <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    value={sampleContentType}
                    onChange={(e) => setSampleContentType(e.target.value)}
                    placeholder="VD: Video đánh giá 60 giây..."
                    className="w-full h-9 px-3 bg-white border border-[#EAE4D7] rounded-xl text-xs text-[#1A1612] outline-none transition placeholder:text-[#A99D8A] focus:border-[#C59B58] focus:ring-1 focus:ring-[#C59B58]"
                    required
                  />
                </div>
              </div>

              </fieldset>
              <fieldset className="m-0 min-w-0 space-y-3 border-0 border-t border-solid border-[#EAE4D7] p-0 pt-4">
                <legend className="flex items-center gap-2 pr-3 text-xs font-bold text-[#1A1612]"><MapPin size={15} className="text-[#B88E4F]" aria-hidden="true" />Thông tin nhận hàng</legend>
              {/* Row 2: Tên & SĐT người nhận */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-[#1A1612] block mb-1">
                    Họ tên người nhận <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    maxLength={150}
                    minLength={2}
                    required
                    value={sampleRecipientName}
                    onChange={(e) => setSampleRecipientName(e.target.value)}
                    placeholder="Nguyễn Văn A"
                    className="w-full h-9 px-3 bg-white border border-[#EAE4D7] rounded-xl text-xs text-[#1A1612] outline-none transition placeholder:text-[#A99D8A] focus:border-[#C59B58] focus:ring-1 focus:ring-[#C59B58]"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-[#1A1612] block mb-1">
                    Số điện thoại nhận hàng <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="tel"
                    maxLength={20}
                    required
                    value={sampleRecipientPhone}
                    aria-invalid={Boolean(sampleRecipientPhone && !isSamplePhoneValid(sampleRecipientPhone))}
                    aria-describedby="sample-recipient-phone-help"
                    onChange={(e) => {
                      setSampleRecipientPhone(e.target.value);
                      setSampleRecipientPhoneConfirmed(false);
                    }}
                    placeholder="09xx xxx xxx"
                    className="w-full h-9 px-3 bg-white border border-[#EAE4D7] rounded-xl text-xs text-[#1A1612] outline-none transition placeholder:text-[#A99D8A] focus:border-[#C59B58] focus:ring-1 focus:ring-[#C59B58]"
                  />
                  <p id="sample-recipient-phone-help" className={`mt-1 text-[11px] ${sampleRecipientPhone && !isSamplePhoneValid(sampleRecipientPhone) ? 'text-[#DC2626]' : 'text-[#7D715E]'}`}>
                    {sampleRecipientPhone && !isSamplePhoneValid(sampleRecipientPhone) ? SAMPLE_PHONE_ERROR : '10 chữ số hoặc +84'}
                  </p>
                </div>
              </div>

              {/* Row 3: 3 Dropdown Tỉnh/Quận/Xã GHN trên 1 hàng (Mở hướng lên trên) */}
              <div id="sample-delivery-address" role="group" aria-labelledby="sample-address-label" aria-describedby={sampleAddressError ? 'sample-address-error' : undefined} aria-invalid={Boolean(sampleAddressError)}>
                <label id="sample-address-label" className="text-[11px] font-bold text-[#1A1612] block mb-1">
                  Địa chỉ nhận hàng GHN <span className="text-rose-600">*</span>
                </label>
                <div className="sample-application-regions grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label><span className="mb-1.5 block text-[11px] font-medium text-[#7D715E]">Tỉnh / Thành phố</span>
                  <Select
                    placement="top"
                    searchable
                    required
                    disabled={sampleProvincesLoading}
                    value={sampleProvinceId}
                    aria-label="Tỉnh/Thành phố nhận hàng"
                    placeholder="Tỉnh / Thành"
                    className={`w-full text-xs h-10 py-0 px-3 ${sampleAddressError && !sampleProvinceId ? 'rounded-xl ring-1 ring-[#DC2626]' : ''}`}
                    options={[
                      { value: '', label: 'Tỉnh / Thành', disabled: true },
                      ...sampleProvinces.map((item) => ({
                        value: String(item.ProvinceID),
                        label: item.ProvinceName,
                      })),
                    ]}
                    onChange={(e) => {
                      setSampleAddressError('');
                      setSampleDistricts([]);
                      setSampleWards([]);
                      setSampleProvinceId(e.target.value);
                      setSampleDistrictId('');
                      setSampleWardCode('');
                    }}
                  />
                  </label>
                  <label><span className="mb-1.5 block text-[11px] font-medium text-[#7D715E]">Quận / Huyện</span>
                  <Select
                    placement="top"
                    searchable
                    required
                    disabled={!sampleProvinceId || sampleDistrictsLoading || !sampleDistricts.length}
                    value={sampleDistrictId}
                    aria-label="Quận/Huyện nhận hàng"
                    placeholder={sampleProvinceId ? 'Quận / Huyện' : 'Quận / Huyện'}
                    className={`w-full text-xs h-9 py-0 px-2 ${sampleAddressError && sampleProvinceId && !sampleDistrictId ? 'rounded-xl ring-1 ring-[#DC2626]' : ''}`}
                    options={[
                      { value: '', label: 'Quận / Huyện', disabled: true },
                      ...sampleDistricts.map((item) => ({
                        value: String(item.DistrictID),
                        label: item.DistrictName,
                      })),
                    ]}
                    onChange={(e) => {
                      setSampleAddressError('');
                      setSampleWards([]);
                      setSampleDistrictId(e.target.value);
                      setSampleWardCode('');
                    }}
                  />
                  </label>
                  <label><span className="mb-1.5 block text-[11px] font-medium text-[#7D715E]">Phường / Xã</span>
                  <Select
                    placement="top"
                    align="right"
                    searchable
                    required
                    disabled={!sampleDistrictId || sampleWardsLoading || !sampleWards.length}
                    value={sampleWardCode}
                    aria-label="Phường/Xã nhận hàng"
                    placeholder={sampleDistrictId ? 'Phường / Xã' : 'Phường / Xã'}
                    className={`w-full text-xs h-9 py-0 px-2 ${sampleAddressError && sampleDistrictId && !sampleWardCode ? 'rounded-xl ring-1 ring-[#DC2626]' : ''}`}
                    options={[
                      { value: '', label: 'Phường / Xã', disabled: true },
                      ...sampleWards.map((item) => ({
                        value: String(item.WardCode),
                        label: item.WardName,
                      })),
                    ]}
                    onChange={(e) => { setSampleWardCode(e.target.value); setSampleAddressError(''); }}
                  />
                  </label>
                </div>
              </div>

              {/* Row 4: Địa chỉ chi tiết */}
              <div>
                <label htmlFor="sample-street-address" className="mb-1.5 block text-[11px] font-medium text-[#7D715E]">Địa chỉ chi tiết <span className="text-[#DC2626]">*</span></label>
                <input
                  id="sample-street-address"
                  type="text"
                  required
                  minLength={5}
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  placeholder="Số nhà, tên đường, tòa nhà, căn hộ..."
                  className="w-full h-9 px-3 bg-white border border-[#EAE4D7] rounded-xl text-xs text-[#1A1612] outline-none transition placeholder:text-[#A99D8A] focus:border-[#C59B58] focus:ring-1 focus:ring-[#C59B58]"
                />
                {sampleAddressError && (
                  <p id="sample-address-error" className="text-[11px] text-[#DC2626] mt-1 m-0" role="alert">
                    {sampleAddressError}
                  </p>
                )}
              </div>

              <div className="sample-application-map relative isolate z-0">
                <AddressLocationPicker nationwide latitude={sampleLocation?.latitude} longitude={sampleLocation?.longitude}
                  addressQuery={[shippingAddress, sampleWards.find(item => item.WardCode === sampleWardCode)?.WardName, sampleDistricts.find(item => String(item.DistrictID) === sampleDistrictId)?.DistrictName, sampleProvinces.find(item => String(item.ProvinceID) === sampleProvinceId)?.ProvinceName, 'Việt Nam'].filter(Boolean).join(', ')}
                  onChange={(location) => {
                    setSampleLocation(location);
                    if (location.detailAddress) setShippingAddress(location.detailAddress);
                    toast.info('Đã chọn vị trí. Kiểm tra lại tỉnh, quận/huyện và phường/xã GHN trước khi gửi.');
                  }} />
                <p className="mt-2 text-[10px] leading-relaxed text-[#7D715E]">Ghim hỗ trợ định vị. GHN giao theo địa chỉ đã nhập ở trên.</p>
              </div>

              </fieldset>
              {/* Row 5: Cam kết gọn gàng */}
              <label className="sample-application-consent flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] p-3 text-xs text-[#7D715E] transition hover:border-[#C59B58]">
                <input
                  type="checkbox"
                  checked={sampleTermsAccepted && sampleRecipientPhoneConfirmed}
                  onChange={(e) => {
                    setSampleTermsAccepted(e.target.checked);
                    setSampleRecipientPhoneConfirmed(e.target.checked);
                  }}
                  className="mt-0.5 accent-[#C59B58] w-4 h-4 cursor-pointer shrink-0"
                  required
                />
                <span className="text-[11.5px] leading-relaxed text-[#1A1612]">
                  Thông tin nhận hàng chính xác. Tôi cam kết nộp video đánh giá trong <strong>14 ngày từ khi nhận hàng</strong>.
                </span>
              </label>

              {/* Modal Footer Actions */}
              <div className="sample-application-footer sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 border-t border-[#EAE4D7] bg-white py-4">
                <span className="text-[11px] text-[#7D715E] flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-[#B88E4F]" /> Miễn phí vận chuyển GHN
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRequestSampleModalProduct(null)}
                    className="h-10 rounded-xl border border-[#EAE4D7] px-4 text-xs font-semibold text-[#7D715E] transition hover:bg-[#FAF8F5] hover:text-[#1A1612]"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    disabled={submittingSample || sampleProvincesLoading || sampleDistrictsLoading || sampleWardsLoading}
                    className="flex h-10 items-center justify-center gap-2 rounded-xl bg-[#C59B58] px-5 text-xs font-bold text-[#231D15] transition hover:bg-[#B88E4F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B58] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {submittingSample && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>{requestSampleModalProduct._editingRequest ? 'Lưu & gửi lại' : 'Gửi yêu cầu mẫu'}</span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: SUBMIT VIDEO REVIEW NGHIỆM THU */}
              {submitVideoSample && (
                <SubmitKolVideoModal
                  isOpen={!!submitVideoSample}
                  initialProductId={submitVideoSample.product?.id}
                  initialProductTitle={submitVideoSample.product?.title || 'Sản phẩm mẫu'}
                  sampleRequestId={submitVideoSample.id}
          onClose={() => setSubmitVideoSample(null)}
          onSuccess={() => {
            setSubmitVideoSample(null);
            if (selectedStore?.id) loadStoreSamples(selectedStore.id);
          }}
        />
      )}

      {/* MODAL 4: KHÁM PHÁ GIAN HÀNG */}
      {showDiscoverModal && (
        <div
          className="fixed inset-0 flex items-center justify-center p-4 z-50 bg-[#231D15]/25 backdrop-blur-[3px]"
          onClick={() => setShowDiscoverModal(false)}
        >
          <div
            className="shop-discovery-dialog bg-white w-full border border-[#EAE4D7] rounded-2xl shadow-[0_20px_70px_rgba(35,29,21,0.12)] flex flex-col overflow-hidden text-left"
            role="dialog"
            aria-modal="true"
            aria-labelledby="shop-directory-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="shop-discovery-header flex shrink-0 items-center justify-between gap-3 border-b border-[#EAE4D7]">
              <div className="flex items-center gap-3">
                <div className="grid place-items-center shrink-0 w-[34px] h-[34px] rounded-xl bg-[#FBF5EB] text-[#B88E4F]">
                  <Store className="w-5 h-5" />
                </div>
                <div>
                  <h3 id="shop-directory-title" className="m-0 text-xl font-bold leading-tight tracking-tight text-[#1A1612]">
                    Khám phá cửa hàng
                  </h3>
                </div>
              </div>
              <button
                type="button"
                aria-label="Đóng danh bạ cửa hàng"
                onClick={() => setShowDiscoverModal(false)}
                className="w-8 h-8 rounded-full flex items-center justify-center text-[#7D715E] hover:bg-[#F3EFE6] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="shop-discovery-search shrink-0 border-b border-[#EAE4D7]">
              <div className="relative">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7D715E]" />
                <input
                  type="text"
                  aria-label="Tìm cửa hàng theo tên hoặc ngành hàng"
                  autoFocus
                  placeholder="Tìm cửa hàng, ngành hàng…"
                  value={discoverSearch}
                  onChange={(e) => setDiscoverSearch(e.target.value)}
                  className="h-11 w-full pl-10 pr-4 bg-white border border-[#EAE4D7] rounded-xl text-sm text-[#1A1612] outline-none focus:border-[#C59B58] transition"
                />
              </div>
            </div>

            <div className="shop-discovery-list flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scrollbar divide-y divide-[#EAE4D7]">
              {loadingMarketplace ? (
                <div className="py-16 text-center text-xs font-bold text-[#7D715E] flex flex-col items-center gap-2">
                  <div className="w-6 h-6 border-2 border-[#C59B58] border-t-transparent rounded-full animate-spin" />
                  <span>Đang tải danh bạ gian hàng chính hãng...</span>
                </div>
              ) : discoveredStores.length === 0 ? (
                <div className="py-16 text-center text-xs text-[#7D715E]">
                  Không tìm thấy gian hàng nào.
                </div>
              ) : (
                discoveredStores.map((ms) => {
                    const coopRel = cooperations.find((c) => c.storeId === ms.id);
                    const coopState = coopRel?.status;
                    const isActiveOrPending = coopState === 'APPROVED' || coopState === 'PENDING' || (!coopState && stores.some((st) => st.id === ms.id));
                    const isClosedRel = coopState === 'CANCELLED' || coopState === 'REJECTED' || coopState === 'TERMINATED';
                    const isBlockedRel = coopState === 'BLOCKED';
                    return (
                      <div
                        key={ms.id}
                        className="shop-discovery-row"
                      >
                        <div className="flex items-start gap-2.5 min-w-0">
                          <StoreAvatar
                            name={ms.name}
                            logoUrl={getShopLogoUrl(ms.logoUrl)}
                            className="w-12 h-12 shrink-0 grid place-items-center border border-[#EAE4D7] rounded-xl bg-[#FBF5EB] text-[#B88E4F] text-sm font-bold overflow-hidden"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <h4 title={ms.name} className="m-0 text-sm font-semibold text-[#1A1612] line-clamp-2">{ms.name}</h4>
                              <span className="inline-flex items-center shrink-0 text-[#B88E4F]" title="Cửa hàng đã xác minh" aria-label="Đã xác minh">
                                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-[#7D715E] line-clamp-1">{typeof ms.category === 'string' ? ms.category : ms.category?.name || 'Cửa hàng trực thuộc SCANMS'}</p>
                            <a href={ms.slug ? `/shop/${encodeURIComponent(ms.slug)}` : `/marketplace?shop=${encodeURIComponent(ms.id)}`} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-[#B88E4F] hover:underline">Xem cửa hàng <ExternalLink size={12} /></a>
                          </div>
                        </div>

                        <div className="shop-discovery-actions">
                          <span className="text-[11px] text-[#7D715E] leading-tight">
                            {coopState === 'APPROVED'
                              ? 'Đang hợp tác'
                              : coopState === 'PENDING'
                                ? (coopRel?.requestedByKol ? 'Chờ cửa hàng duyệt' : 'Cửa hàng đang mời')
                                : coopState === 'REJECTED'
                                  ? 'Đã từ chối'
                                  : coopState === 'TERMINATED'
                                    ? 'Đã chấm dứt'
                                    : coopState === 'BLOCKED'
                                      ? 'Đã bị khóa'
                                      : isActiveOrPending
                                        ? 'Đã kết nối'
                                        : 'Chưa kết nối'}
                          </span>
                          {isBlockedRel ? (
                            <span className="shop-discovery-action border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] opacity-75">Đã khóa</span>
                          ) : isActiveOrPending ? (
                            <button
                              type="button"
                              onClick={() => {
                                setShowDiscoverModal(false);
                                setSelectedStoreId(ms.id);
                                setActiveTab('messages');
                                updateUrl(ms.id, 'messages');
                              }}
                              className="shop-discovery-action border border-[#EAE4D7] bg-white text-[#1A1612] hover:bg-[#FBF5EB]"
                            >
                              <MessageSquare size={13} aria-hidden="true" /> Nhắn tin
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={connectingStoreId === ms.id}
                              onClick={() => handleConnectStore(ms)}
                              className="shop-discovery-action border border-[#EEDFC6] bg-[#FBF5EB] text-[#855F2D] hover:bg-[#F3EFE6] disabled:opacity-60 disabled:cursor-wait"
                            >
                              {connectingStoreId === ms.id ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
                              <span>{connectingStoreId === ms.id ? 'Đang gửi' : isClosedRel ? 'Xin hợp tác lại' : 'Kết nối'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
            <div className="shop-discovery-footer shrink-0 border-t border-[#EAE4D7] text-[#7D715E] text-xs" aria-live="polite">
              {loadingMarketplace ? 'Đang tải…' : `${discoveredStores.length} cửa hàng`}
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: ĐỀ XUẤT DEAL HOA HỒNG RIÊNG (KOL -> SHOP) */}
      {selectedStore && dealPickerStoreId === selectedStore.id && (
        <DealProductPicker key={selectedStore.id} storeId={selectedStore.id} storeName={selectedStore.name}
          onClose={() => setDealPickerStoreId(null)}
          onSelect={(product) => { setDealPickerStoreId(null); handleOpenDealModal(product); }} />
      )}
      {(dealModalProduct || dealModalProducts.length > 0) && (
        <ExclusiveOfferModal
          mode="proposal"
          storeId={selectedStore?.id || dealModalProduct?.storeId || dealModalProduct?.store?.id || dealModalProducts[0]?.storeId}
          productId={dealModalProduct?.id || dealModalProducts[0]?.id}
          initialProductIds={dealModalProducts.map(item => item.id)}
          onClose={() => { setDealModalProduct(null); setDealModalProducts([]); }}
          onSuccess={conversationId => {
            const storeId = selectedStore?.id || dealModalProduct?.storeId || dealModalProduct?.store?.id || dealModalProducts[0]?.storeId;
            setDealModalProduct(null);
            setDealModalProducts([]);
            setActiveTab('messages');
            if (storeId) navigate('/collaborator/collaboration?' + new URLSearchParams({ shop: storeId, tab: 'messages', conversationId }));
            void loadConversationsAndStores();
          }}
        />
      )}
      {selectedStore && terminateOpen && (
        <TerminateCooperationModal
          isOpen={terminateOpen}
          targetId={selectedStore.cooperationId || selectedStore.id}
          storeId={selectedStore.id}
          partnerName={selectedStore.name}
          mode="kol"
          onClose={() => setTerminateOpen(false)}
          onTerminated={() => {
            void reloadCooperations();
            void loadConversationsAndStores();
          }}
        />
      )}
      {couponProposalStore && (
        <ProposeCouponInChatModal
          isOpen={Boolean(couponProposalStore)}
          storeId={couponProposalStore.id}
          storeName={couponProposalStore.name}
          onClose={() => setCouponProposalStore(null)}
          onSuccess={(payload) => {
            setCouponProposalStore(null);
            setActiveTab('messages');
            if (payload?.conversationId) {
              navigate('/collaborator/collaboration?' + new URLSearchParams({ shop: couponProposalStore.id, tab: 'messages', conversationId: payload.conversationId }));
            }
            void loadConversationsAndStores();
          }}
        />
      )}   </div>
  );
}
