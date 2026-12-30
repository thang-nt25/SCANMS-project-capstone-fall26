import { OrderDeskPager } from './OrderDeskPager';
import { createPortal } from 'react-dom';
import { Download, MoreHorizontal, Users } from 'lucide-react';
import { FinancePeriod, periodRange, type Period } from '@/components/wallet/FinancePeriod';
import { StatCard } from '../../components/ui/StatCard';
import { downloadReport } from '../../utils/report-export';
import { handleProductImageError } from '@/utils/image-fallback.utils';
import { SampleRequestDetails } from '../../components/orders/SampleRequestDetails';
import { useId, type ReactNode, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Package,
  Clock,
  Video,
  AlertTriangle,
  Search,
  Truck,
  CheckCircle2,
  Check,
  X,
  Copy,
  BellRing,
  MessageSquare,
  Eye,
} from 'lucide-react';
import api from '../../services/api';
import SampleDeadlineExtension from '../../components/affiliate/SampleDeadlineExtension';
import SampleViolationAction from '../../components/affiliate/SampleViolationAction';
import { useSandboxSampleStates } from '../../components/shipping/useSandboxSampleState';
import { SampleSandboxWaybills, SampleSandboxStatus, isSandboxShipment, sampleDisplayStatus } from '../../components/shipping/SampleGhnEnvironmentPicker';
import { SampleWaybillDialog } from '../../components/shipping/SampleWaybillDialog';
import { toast } from '../../utils/toast';
import { Link, useNavigate } from 'react-router-dom';
import { getSafeProductImageUrl } from '../../utils/marketplace.utils';
import { Select } from '../../components/ui/Select';
import { sampleFreightSummary, sampleFreightLabel } from '../../utils/sample-freight';

const sampleStatuses = [
  { value: 'PENDING', label: 'Chờ duyệt mẫu' },
  { value: 'APPROVED', label: 'Chờ tạo vận đơn' },
  { value: 'WAITING_PICKUP', label: 'Chờ lấy hàng' },
  { value: 'SHIPPED', label: 'Đang giao' },
  { value: 'RECEIVED', label: 'Đã nhận' },
  { value: 'VIDEO_SUBMITTED', label: 'Chờ nghiệm thu' },
  { value: 'REVISION_REQUIRED', label: 'Cần sửa video' },
  { value: 'OVERDUE', label: 'Quá hạn' },
  { value: 'COMPLETED', label: 'Đã nghiệm thu' },
  { value: 'DELIVERY_ISSUE', label: 'Sự cố giao hàng' },
  { value: 'APPEALED', label: 'Đang khiếu nại' },
  { value: 'REJECTED', label: 'Đã từ chối' },
  { value: 'CANCELLED', label: 'Đã hủy' },
] as const;
type SampleStatusFilter = 'ALL' | typeof sampleStatuses[number]['value'];

function matchesSampleStatus(sample: SampleRequestItem, status: SampleStatusFilter, now: number, stage: string) {
  if (status === 'ALL') return true;
  if (status === 'OVERDUE' && stage === 'RECEIVED' && sample.deadlineAt) return Date.parse(sample.deadlineAt) <= now;
  return stage === status;
}


export interface SampleRequestItem {
  id: string;
  status: string;
  createdAt: string;
  shippingAddress: string;
  recipientName?: string;
  recipientPhone?: string;
  socialPlatformSnapshot?: string;
  socialChannelNameSnapshot?: string;
  socialChannelUrlSnapshot?: string;
  socialFollowerSnapshot?: number;
  note?: string;
  carrier?: string;
  trackingCode?: string;
  shippingCharges?: Array<{ amount: string | number | null; trackingNumber: string; status: string; payer: string; codAmount?: number | null; environment?: string }>;
  reviewVideoUrl?: string;
  videoTitle?: string;
  videoSubmittedAt?: string;
  sampleRequestsBlockedAt?: string | null;
  deadlineAt?: string;
  revisionDeadlineAt?: string;
  expectedVideoAt?: string;
  receivedAt?: string;
  shippedAt?: string;
  rejectedReason?: string;
  videoRejectionReason?: string;
  socialChannel?: { platformName: string; channelName?: string; channelUrl: string; followerCount: number } | null;
  collaboratorMetrics?: { kycStatus: string; totalFollowers: number; totalOrdersReferred: number; tierName?: string } | null;
  videoAssets?: Array<{ id: string; title: string; urlOrContent: string; status: string; rejectionReason?: string | null }>;
  events?: Array<{ id: string; action: string; createdAt: string; details?: any }>;
  product: {
    id: string;
    title: string;
    thumbnail?: string;
    price: number;
    commissionRate?: number;
  };
  collaboratorId: string;
  collaboratorInfo?: {
    id: string;
    fullName: string;
    email: string;
    avatarUrl?: string;
    tier?: string;
  };
  productVariantName?: string;
}

function SampleActions({ sample, onDetails, children }: {
  sample: SampleRequestItem;
  onDetails: () => void;
  children: ReactNode;
}) {
  const product = sample.product.title;
  const alert = sampleDisplayStatus(sample) === 'APPROVED' ? 'Chờ tạo vận đơn GHN'
    : sample.status === 'DELIVERY_ISSUE' ? 'Sự cố giao hàng'
    : sample.status === 'APPEALED' ? 'Đang khiếu nại' : undefined;
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const close = () => panel.current?.hidePopover();
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [open]);

  return (
    <div className="sample-action-picker">
      <button type="button" className="sample-details-button" onClick={onDetails} title="Chi tiết hàng mẫu">
        <Eye size={15} aria-hidden="true" /> Chi tiết
      </button>
      <button type="button" className="sample-more-button" title={alert ?? 'Thao tác khác'}
        aria-description={alert} ref={trigger} popoverTarget={id} aria-label={`Thao tác với ${product}`}>
        <MoreHorizontal size={16} aria-hidden="true" />
        {alert && <span className="order-return-dot" aria-hidden="true" />}
      </button>
      <div id={id} ref={panel} popover="auto" className="sample-action-panel"
        onBeforeToggle={event => {
          if (event.newState !== 'open' || !trigger.current?.parentElement) return;
          const rect = trigger.current.parentElement.getBoundingClientRect();
          const above = innerHeight - rect.bottom < 155 && rect.top > innerHeight - rect.bottom;
          Object.assign(event.currentTarget.style, {
            left: rect.left + 'px',
            width: rect.width + 'px',
            top: above ? 'auto' : rect.bottom + 5 + 'px',
            bottom: above ? innerHeight - rect.top + 5 + 'px' : 'auto',
          });
        }}
        onToggle={event => setOpen(event.newState === 'open')}
        onClick={event => {
          if ((event.target as Element).closest('button')) event.currentTarget.hidePopover();
        }}>
        {children}
      </div>
    </div>
  );
}

function KolAvatar({
  src,
  name,
  className = 'w-9 h-9',
}: {
  src?: string;
  name: string;
  id?: string;
  className?: string;
}) {
  const [failed,setFailed] = useState(false);
  return <span className={`${className} inline-flex items-center justify-center overflow-hidden rounded-xl bg-[#F3EFE6] text-[#79592C] font-semibold border border-[#EAE4D7] shrink-0`}>
    {src && !failed ? <img src={src} alt={name} className="w-full h-full object-cover" loading="lazy" onError={() => setFailed(true)} /> : name.trim().charAt(0).toUpperCase()}
  </span>;
}

export default function ShopSampleManagementTab({ actionSlot, refreshKey = 0, onLoadingChange }: {
  actionSlot?: HTMLDivElement|null;
  refreshKey?: number;
  onLoadingChange?: (loading: boolean) => void;
} = {}) {
  const navigate = useNavigate();
  const [detailSampleId, setDetailSampleId] = useState<string | null>(null);
  const closeSampleDetails = useCallback(() => setDetailSampleId(null), []);
  const [loading, setLoading] = useState(true);
  useEffect(() => { onLoadingChange?.(loading); }, [loading, onLoadingChange]);
  const [samples, setSamples] = useState<SampleRequestItem[]>([]);
  const [sampleLoadError,setSampleLoadError] = useState('');
  const [sampleRefreshError, setSampleRefreshError] = useState('');
  const sampleLoadSequence = useRef(0);
  const sampleHasLoaded = useRef(false);
  const sampleFetchPending = useRef(false);
  const sampleLastFetch = useRef(0);
  const [selectedSampleIds, setSelectedSampleIds] = useState<string[]>([]);
  const [bulkApproving, setBulkApproving] = useState(false);
  const [period,setPeriod]=useState<Period>('all');
  const {from,to}=periodRange(period);
  const sandboxCode = (sample: SampleRequestItem) =>
    sample.shippingCharges?.find(charge => charge.environment === 'TEST')?.trackingNumber;
  const sandboxStates = useSandboxSampleStates(samples.flatMap(sample => {
    const code = sandboxCode(sample);
    return code && isSandboxShipment(sample) ? [code] : [];
  }));
  const stageOf = useCallback((sample: SampleRequestItem) => {
    if (!isSandboxShipment(sample)) return sample.status;
    const snapshot = sandboxStates[sandboxCode(sample) ?? ''];
    if (!snapshot?.state || snapshot.error) return 'UNKNOWN';
    const state = snapshot.state;
    if (state.status === 'COMPLETED' || state.status === 'REVISION_REQUIRED') return state.status;
    if (state.videoUrl || state.status === 'VIDEO_SUBMITTED') return 'VIDEO_SUBMITTED';
    if (state.status === 'OVERDUE') return 'OVERDUE';
    if (state.receivedAt || state.deliveryStatus === 'DELIVERED') return 'RECEIVED';
    return state.deliveryStatus === 'IN_TRANSIT' ? 'SHIPPED' : 'WAITING_PICKUP';
  }, [sandboxStates]);
  const datedSamples=useMemo(()=>samples.filter(s=>{
    if(!from&&!to) return true;
    const day=new Date(Date.parse(s.createdAt)+7*3600000).toISOString().slice(0,10);
    return (!from||day>=from)&&(!to||day<=to);
  }),[samples,from,to]);
  const [statusFilter, setStatusFilter] = useState<SampleStatusFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [samplePage, setSamplePage] = useState(1);
  useEffect(() => { setSamplePage(1); setSelectedSampleIds([]); }, [statusFilter, searchQuery, period]);
  const [remindedSamples, setRemindedSamples] = useState<Record<string, boolean>>({});
  const [copiedTracking, setCopiedTracking] = useState<string | null>(null);

  // Tracking modal state
  const [trackingModalItem, setTrackingModalItem] = useState<SampleRequestItem | null>(null);
  const [deadlineNow, setDeadlineNow] = useState(() => Date.now());
  useEffect(() => {
    const update = () => setDeadlineNow(Date.now());
    const timer = window.setInterval(update, 60_000);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  const [sampleShippingError, setSampleShippingError] = useState('');
  useEffect(() => { setSampleShippingError(''); }, [trackingModalItem?.id]);
  const [carrierInput, setCarrierInput] = useState('GHN');
  const [trackingCodeInput, setTrackingCodeInput] = useState('');
  const [isSubmittingTracking, setIsSubmittingTracking] = useState(false);

  // Load data from Backend
  const loadData = useCallback(async () => {
    const sequence = ++sampleLoadSequence.current;
    sampleFetchPending.current = true;
    sampleLastFetch.current = Date.now();
    if (!sampleHasLoaded.current) setLoading(true);
    setSampleLoadError('');
    setSampleRefreshError('');
    try {
      const res: any = await api.get('/sample-requests/shop', { headers: { 'x-skip-cache': 'true' } });
      const data = res?.data || res;
      if (sequence !== sampleLoadSequence.current) return;
      if (!Array.isArray(data)) throw new Error('Không đọc được danh sách hàng mẫu.');
      if (Array.isArray(data)) {
        const transformed: SampleRequestItem[] = data.map((item: any) => {
          const kolId = item.collaboratorId || item.collaborator?.id || 'kol-unknown';
          return {
            id: item.id,
            collaboratorId: kolId,
            status: item.status,
            createdAt: item.createdAt,
            shippingAddress: item.shippingAddress,
            recipientName: item.recipientName,
            recipientPhone: item.recipientPhone,
            socialPlatformSnapshot: item.socialPlatformSnapshot,
            socialChannelNameSnapshot: item.socialChannelNameSnapshot,
            socialChannelUrlSnapshot: item.socialChannelUrlSnapshot,
            socialFollowerSnapshot: item.socialFollowerSnapshot,
            note: item.contentType,
            carrier: item.carrier,
            trackingCode: item.trackingNumber,
            shippingCharges: item.shippingCharges || [],
            reviewVideoUrl: item.videoUrl,
            videoTitle: item.videoTitle,
            videoSubmittedAt: item.videoSubmittedAt,
            sampleRequestsBlockedAt: item.collaborator?.collaboratorProfile?.sampleRequestsBlockedAt,
            deadlineAt: item.deadlineAt,
            revisionDeadlineAt: item.revisionDeadlineAt,
            expectedVideoAt: item.expectedVideoAt,
            receivedAt: item.receivedAt,
            shippedAt: item.shippedAt,
            rejectedReason: item.rejectedReason,
            videoRejectionReason: item.videoRejectionReason,
            socialChannel: item.socialChannel,
            collaboratorMetrics: item.collaborator?.collaboratorProfile
              ? {
                  kycStatus: item.collaborator.collaboratorProfile.kycStatus,
                  totalFollowers: item.collaborator.collaboratorProfile.totalFollowers || 0,
                  totalOrdersReferred: item.collaborator.collaboratorProfile.totalOrdersReferred || 0,
                  tierName: item.collaborator.collaboratorProfile.tier?.name,
                }
              : null,
            videoAssets: item.videoAssets || [],
            events: item.events || [],
            product: {
              id: item.product?.id || 'prod',
              title: item.product?.title || 'Sản phẩm mẫu',
              thumbnail: item.product?.imageUrl || item.product?.thumbnail || item.product?.images?.[0],
              price: item.product?.price || 0,
              commissionRate: item.product?.customCommissionRate != null || item.product?.store?.defaultCommissionRate != null
                ? Number(item.product.customCommissionRate ?? item.product.store.defaultCommissionRate)
                : undefined,
            },
            collaboratorInfo: {
              id: kolId,
              fullName: item.collaborator?.fullName || item.recipientName || 'Nhà Sáng Tạo SCANMS',
              email: item.collaborator?.email || '',
              avatarUrl: item.collaborator?.avatarUrl || item.collaborator?.collaboratorProfile?.avatarUrl,
              tier: item.collaborator?.collaboratorProfile?.tier?.name || 'Mới',
            },
            productVariantName: item.productVariant?.name,
          };
        });
        setSamples(transformed.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
        sampleHasLoaded.current = true;
      }
    } catch (err: any) {
      if (sequence !== sampleLoadSequence.current) return;
      if (sampleHasLoaded.current) {
        setSampleRefreshError('Chưa cập nhật được dữ liệu mới. Đang hiển thị dữ liệu đã tải.');
      } else {
        setSampleLoadError(err instanceof Error ? err.message : 'Không tải được danh sách hàng mẫu.');
      }
    } finally {
      if (sequence === sampleLoadSequence.current) {
        sampleFetchPending.current = false;
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadData();
    const refresh = () => {
      if (!document.hidden && !sampleFetchPending.current && Date.now() - sampleLastFetch.current >= 5000) void loadData();
    };
    const timer = window.setInterval(refresh, 5000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [loadData, refreshKey]);

  useEffect(() => {
    setTrackingModalItem(current => current ? samples.find(item => item.id === current.id) || null : null);
  }, [samples]);

  const dateLabel=(value?:string)=>value?new Date(value).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}):'—';
  const counts = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const sample of datedSamples) {
      const stage = stageOf(sample);
      totals[stage] = (totals[stage] ?? 0) + 1;
      if (stage === 'RECEIVED' && matchesSampleStatus(sample, 'OVERDUE', deadlineNow, stage)) {
        totals.OVERDUE = (totals.OVERDUE ?? 0) + 1;
      }
    }
    return totals;
  }, [datedSamples, stageOf, deadlineNow]);
  const statusOptions = [
    { value: 'ALL', label: 'Tất cả trạng thái' },
    ...sampleStatuses.map(option => ({ value: option.value, label: `${option.label} (${counts[option.value] ?? 0})` })),
  ];

  // Filtered samples
  const filteredSamples = useMemo(() => {
    return datedSamples.filter((s) => {
      if (!matchesSampleStatus(s, statusFilter, deadlineNow, stageOf(s))) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchCreator = (s.collaboratorInfo?.fullName || '').toLowerCase().includes(q);
        const matchProduct = s.product.title.toLowerCase().includes(q);
        const matchTracking = s.trackingCode?.toLowerCase().includes(q)
          || s.shippingCharges?.some(charge => charge.trackingNumber?.toLowerCase().includes(q));
        if (!s.id.toLowerCase().includes(q) && !matchCreator && !matchProduct && !matchTracking) return false;
      }

      return true;
    });
  }, [datedSamples, statusFilter, searchQuery, deadlineNow, stageOf]);

  function exportSamples(){
    downloadReport('SCANMS_HangMauKOL.csv',[
      ['Mã yêu cầu','Ngày yêu cầu','KOL','Sản phẩm','Hạn video','Trạng thái','Mã vận đơn'],
      ...filteredSamples.map(s=>[s.id,dateLabel(s.createdAt),s.collaboratorInfo?.fullName,s.product.title,dateLabel(s.deadlineAt),
        sampleStatuses.find(row=>row.value===stageOf(s))?.label ?? 'Chưa cập nhật',s.trackingCode])
    ]);
  }
  const samplePageCount = Math.max(1, Math.ceil(filteredSamples.length / 20));
  const currentSamplePage = Math.min(samplePage, samplePageCount);
  const pageSamples = filteredSamples.slice((currentSamplePage - 1) * 20, currentSamplePage * 20);
  const withTestFee = (charge: NonNullable<SampleRequestItem['shippingCharges']>[number]) =>
    charge.environment === 'TEST' && charge.trackingNumber?.startsWith('SIM-')
      ? { ...charge, amount: sandboxStates[charge.trackingNumber]?.state?.simulatedFee ?? null }
      : charge;
  const freightCharges = samples.flatMap(sample => (sample.shippingCharges || []).map(withTestFee));
  const testFreight = sampleFreightSummary(freightCharges,'TEST');

  // Handlers

  const handleToggleSelectSample = (id: string, checked: boolean) => {
    setSelectedSampleIds((prev) => (checked ? [...prev, id] : prev.filter((i) => i !== id)));
  };

  const handleBulkApproveSamples = async () => {
    if (selectedSampleIds.length === 0) return;
    setBulkApproving(true);
    let successCount = 0;
    try {
      await Promise.all(
        selectedSampleIds.map(async (id) => {
          try {
            await api.patch(`/sample-requests/${id}/approve`, {});
            successCount++;
          } catch (e) {
            console.error('Failed to approve sample:', id, e);
          }
        })
      );
      toast.success(`Đã duyệt thành công ${successCount}/${selectedSampleIds.length} yêu cầu mẫu 0đ!`);
      setSamples((prev) => prev.map((s) => (selectedSampleIds.includes(s.id) ? { ...s, status: 'APPROVED' } : s)));
      setSelectedSampleIds([]);
    } catch (err: any) {
      toast.error('Có lỗi xảy ra khi duyệt hàng loạt.');
    } finally {
      setBulkApproving(false);
    }
  };

  const handleApproveSample = async (sampleId: string) => {
    try {
      await api.patch(`/sample-requests/${sampleId}/approve`, {});
      toast.success('Đã duyệt đơn gửi hàng mẫu cho CTV!');
      closeSampleDetails();
      setSelectedSampleIds(ids=>ids.filter(id=>id!==sampleId));
      setSamples((prev) => prev.map((s) => (s.id === sampleId ? { ...s, status: 'APPROVED' } : s)));
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Không thể duyệt yêu cầu mẫu.');
    }
  };

  const handleRejectSample = async (sampleId: string) => {
    const rejectedReason = window.prompt('Nhập lý do từ chối yêu cầu mẫu:');
    if (!rejectedReason?.trim()) return;
    try {
      await api.patch(`/sample-requests/${sampleId}/reject`, { rejectedReason: rejectedReason.trim() });
      toast.info('Đã từ chối yêu cầu gửi hàng mẫu');
      closeSampleDetails();
      setSelectedSampleIds(ids=>ids.filter(id=>id!==sampleId));
      setSamples((prev) => prev.map((s) => (s.id === sampleId ? { ...s, status: 'REJECTED' } : s)));
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Không thể từ chối yêu cầu mẫu.');
    }
  };

  const handleRemindVideo = (sampleId: string) => {
    setRemindedSamples((prev) => ({ ...prev, [sampleId]: true }));
    toast.success('Đã gửi thông báo nhắc CTV đăng tải video đánh giá theo cam kết 14 ngày!');
  };

  const handleCopyTracking = async (tracking: string) => {
    try {
      await navigator.clipboard.writeText(tracking);
    } catch {
      toast.error('Không sao chép được mã vận đơn.');
      return;
    }
    setCopiedTracking(tracking);
    toast.success('Đã sao chép mã vận đơn!');
    setTimeout(() => setCopiedTracking(null), 2000);
  };

  const handleReviewSampleVideo = async (sample: SampleRequestItem, status: 'APPROVED' | 'REJECTED') => {
    const rejectionReason = status === 'REJECTED'
      ? window.prompt('Nhập lý do cần chỉnh sửa video (tối thiểu 15 ký tự):')?.trim()
      : undefined;
    if (status === 'REJECTED') {
      if (!rejectionReason) return;
      if (rejectionReason.length < 15) {
        toast.error('Lý do yêu cầu chỉnh sửa phải có ít nhất 15 ký tự.');
        return;
      }
    }

    try {
      await api.patch(`/sample-requests/${sample.id}/review-video`, {
        approve: status === 'APPROVED',
        ...(rejectionReason ? { rejectionReason } : {}),
      });
      closeSampleDetails();
      toast.success(status === 'APPROVED' ? 'Đã nghiệm thu video và hoàn tất yêu cầu mẫu.' : 'Đã gửi yêu cầu chỉnh sửa video cho CTV.');
      await loadData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Không thể cập nhật kết quả kiểm duyệt video.');
    }
  };

  const handleSubmitTracking = async (address: Record<string, FormDataEntryValue> = {}) => {
    if (isSubmittingTracking || !trackingModalItem || (carrierInput !== 'GHN' && !trackingCodeInput.trim())) return;
    setIsSubmittingTracking(true);
    setSampleShippingError('');
    let reusedSandbox = false;
    let simulatedCode = '';
    try {
      if (carrierInput === 'GHN') {
        const response: any = await api.post(`/shipping/ghn/create-sample/${trackingModalItem.id}`, { ...address, environment: 'TEST', allowSimulation: true });
        const result = response?.data?.data || response?.data || response;
        reusedSandbox = Boolean(result.reused);
        if (result.carrier === 'SCANMS') simulatedCode = result.trackingNumber;
      } else {
        await api.patch(`/sample-requests/${trackingModalItem.id}/ship`, {
          trackingNumber: trackingCodeInput.trim(), carrier: carrierInput,
        });
      }
      toast.success(simulatedCode ? (reusedSandbox ? 'Dùng lại mã mô phỏng ' : 'GHN từ chối địa chỉ. Đã tạo mã mô phỏng ') + simulatedCode : carrierInput === 'GHN' ? reusedSandbox ? 'Dùng lại mã thử nghiệm hiện có, không tạo thêm vận đơn.' : 'Đã tạo mã thử nghiệm. Giữ nguyên đơn thật và hạn video.' : 'Đã lưu mã vận đơn hàng mẫu.');
      await loadData();
      setTrackingModalItem(null);
    } catch (err: any) {
      setSampleShippingError(String(err?.response?.data?.message || err?.message || 'Không thể tạo vận đơn hàng mẫu.'));
    } finally {
      setIsSubmittingTracking(false);
    }
  };

  const openTrackingModal = (s: SampleRequestItem) => {
    setTrackingModalItem(s);
    setCarrierInput('GHN');
    setTrackingCodeInput(s.trackingCode || '');
  };

  return (
    <div className="shop-samples-page w-full flex flex-col space-y-4">
      {/* STORE TABS CONTAINER */}
      <div className="sample-data-container sample-workspace-layout">
        {actionSlot && createPortal(
          <>
            <button type="button" onClick={() => navigate('/merchant/kol-hub')}><Users size={16}/>Quản lý CTV</button>
            <button className="desk-primary" type="button" disabled={loading||!!sampleLoadError||!filteredSamples.length} onClick={exportSamples}><Download size={16}/>Xuất danh sách</button>
          </>,
          actionSlot,
        )}
          <>
          <div className="merchant-orders-metrics sample-metrics grid grid-cols-2 sm:grid-cols-4 gap-3">
            {([
              ['ALL', 'Tổng yêu cầu', Package],
              ['APPROVED', 'Chờ tạo vận đơn', Clock],
              ['SHIPPED', 'Đang giao', Truck],
              ['COMPLETED', 'Đã nghiệm thu', CheckCircle2],
            ] as const).map(([key, title, Icon]) => (
              <button key={key} type="button" aria-pressed={statusFilter === key}
                onClick={() => {
                  setStatusFilter(key);
                  setSearchQuery('');
                  setSamplePage(1);
                }}>
                <StatCard title={title} value={key === 'ALL' ? datedSamples.length : (counts[key] ?? 0)}
                  icon={<Icon size={18} />} />
              </button>
            ))}
          </div>
          <div className="sample-queue-content">
            <div data-sample-toolbar className="sample-queue-toolbar" role="group" aria-label="Công cụ hàng mẫu">
              <h2>Yêu cầu hàng mẫu</h2>
              <label className="sample-queue-search">
                <Search aria-hidden="true" size={17} />
                <input type="search" placeholder="Tìm CTV, sản phẩm, mã yêu cầu…" aria-label="Tìm hàng mẫu theo CTV, sản phẩm hoặc mã vận đơn"
                  value={searchQuery} onChange={event => setSearchQuery(event.target.value)} />
              </label>
              <FinancePeriod value={period} onChange={setPeriod} hint="Theo ngày yêu cầu"/>
              <Select aria-label="Lọc trạng thái hàng mẫu" portal searchable={false}
                value={statusFilter} options={statusOptions}
                onChange={event => setStatusFilter(event.target.value as SampleStatusFilter)}
                className="sample-queue-status w-full" menuClassName="sample-queue-status-menu" />
            </div>

            {sampleRefreshError && <p role="status" className="flex flex-wrap items-center gap-2 text-[11px] text-[#7D715E]">{sampleRefreshError}<button type="button" onClick={() => void loadData()} className="font-medium text-[#90682F] underline">Thử lại</button></p>}

            {counts.OVERDUE > 0 && <button type="button" onClick={() => setStatusFilter('OVERDUE')}
              aria-pressed={statusFilter === 'OVERDUE'}
              className="inline-flex h-7 items-center gap-1.5 rounded-md px-2 text-xs font-semibold text-[#DC2626] hover:bg-red-50 aria-pressed:bg-red-50">
              <AlertTriangle size={14} aria-hidden="true" /> Quá hạn <span className="tabular-nums">{counts.OVERDUE}</span>
            </button>}

            {/* Central Sample Queue Table */}
            {selectedSampleIds.length > 0 && (
              <div className="flex items-center justify-between p-3 mb-3 bg-[#FBF5EB] border border-[#EEDFC6] rounded-xl animate-in fade-in">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-[#C59B58] text-[#1A1612] font-bold text-xs">
                    Đã chọn {selectedSampleIds.length} yêu cầu
                  </span>
                  <span className="text-xs text-[#7D715E]">Thao tác hàng loạt:</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={bulkApproving}
                    onClick={handleBulkApproveSamples}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C59B58] hover:bg-[#B88E4F] text-[#1A1612] text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{bulkApproving ? 'Đang duyệt...' : `Duyệt nhanh hàng loạt (${selectedSampleIds.length})`}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSampleIds([])}
                    className="p-1.5 text-xs text-[#7D715E] hover:text-[#1A1612] cursor-pointer"
                    title="Bỏ chọn"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
            <div className="sample-queue-list overflow-x-auto rounded-[4px] border border-[#EAE4D7] bg-white">
              <table className="sample-queue-table w-full table-fixed border-collapse text-left text-xs">
                <colgroup><col style={{width:36}}/><col style={{width:"11%"}}/><col style={{width:"16%"}}/><col/><col style={{width:"19%"}}/><col style={{width:"16%"}}/><col style={{width:"17%"}}/></colgroup>
                <thead>
                  <tr className="border-b border-[#EAE4D7] bg-[#FBF5EB]/40 font-bold text-[#7D715E]">
                    <th className="w-10" aria-label="Chọn yêu cầu" />
                    <th className="py-3 px-3 font-medium">Mã yêu cầu</th><th>CTV</th>
                    <th className="py-3 px-3 font-medium">Sản phẩm mẫu</th>
                    <th className="py-3 px-3 font-medium">Vận chuyển</th>
                    <th className="py-3 px-3 font-medium">Trạng thái</th>
                    <th className="py-3 px-3 text-right font-medium">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAE4D7]">
                  {loading && !samples.length ? <tr><td colSpan={7} className="sample-list-message" role="status">Đang tải yêu cầu hàng mẫu…</td></tr> : sampleLoadError ? <tr><td colSpan={7} className="sample-list-message"><div role="alert">Không tải được danh sách hàng mẫu. <button type="button" onClick={() => void loadData()}>Thử lại</button></div></td></tr> : filteredSamples.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-[#7D715E]">
                        <Package className="w-8 h-8 mx-auto mb-2 text-[#C59B58]/40" />
                        <p className="font-semibold text-xs text-[#1A1612]">{samples.length ? 'Không có yêu cầu phù hợp bộ lọc' : 'Chưa có yêu cầu hàng mẫu'}</p>
                      </td>
                    </tr>
                  ) : (
                    pageSamples.map((s) => {
                      const now = Math.max(deadlineNow, Date.now());
                      const deadlineTime = s.deadlineAt ? new Date(s.deadlineAt).getTime() : Number.POSITIVE_INFINITY;
                      const msLeft = deadlineTime - now;
                      const daysLeft = Math.floor(msLeft / 86400000);
                      const hoursLeft = Math.floor((msLeft % 86400000) / 3600000);
                      const videoDeadline = s.status === 'REVISION_REQUIRED' ? s.revisionDeadlineAt
                        : ['RECEIVED', 'OVERDUE'].includes(s.status) ? s.deadlineAt : undefined;
                      const isOverdue = s.status === 'OVERDUE' || (s.status === 'RECEIVED' && msLeft <= 0);
                      const isDueSoon = s.status === 'RECEIVED' && msLeft > 0 && msLeft <= 2 * 86400000;

                      const testCharge = s.shippingCharges?.find(charge => charge.environment === 'TEST' && charge.trackingNumber);
                      const tracking = s.trackingCode || testCharge?.trackingNumber;
                      const isTestTracking = Boolean(tracking && s.shippingCharges?.some(charge => charge.trackingNumber === tracking && charge.environment === 'TEST'));
                      const liveCharges = s.shippingCharges?.filter(charge => charge.trackingNumber === tracking) || [];
                      const freight = sampleFreightSummary(liveCharges.map(withTestFee),isTestTracking ? 'TEST' : 'LIVE');
                      const cod = liveCharges.filter(charge => (charge.environment === 'TEST') === isTestTracking).map(charge=>charge.codAmount == null ? NaN : Number(charge.codAmount)).filter(value=>Number.isFinite(value) && value>=0);
                      return (
                        <tr key={s.id} data-sample-row={s.id} className="bg-white align-middle transition-colors hover:bg-[#FBF5EB]/30 [&>td]:px-3 [&>td]:py-3.5">
                          {/* Column 0: Checkbox */}
                          <td className="py-3.5 px-3 align-middle w-10">
                            {s.status === 'PENDING' ? (
                              <input
                                type="checkbox"
                                aria-label={`Chọn yêu cầu của ${s.collaboratorInfo?.fullName || 'CTV'}`}
                                checked={selectedSampleIds.includes(s.id)}
                                onChange={(e) => handleToggleSelectSample(s.id, e.target.checked)}
                                className="rounded border-[#EAE4D7] text-[#C59B58] focus:ring-[#C59B58] cursor-pointer"
                              />
                            ) : null}
                          </td>
                          <td><strong title={s.id}>{s.id.slice(0,8).toUpperCase()}</strong><time>{dateLabel(s.createdAt)}</time></td>
                          <td className="py-3.5 px-4">
                            <Link to={`/merchant/kol-hub?kol=${encodeURIComponent(s.collaboratorId)}&tab=profile`} aria-label={`Xem hồ sơ ${s.collaboratorInfo?.fullName || 'CTV'}`} className="flex items-center gap-2.5 rounded-lg hover:text-[#B88E4F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C59B58]">
                              <KolAvatar
                                src={s.collaboratorInfo?.avatarUrl}
                                name={s.collaboratorInfo?.fullName || 'CTV'}
                                id={s.collaboratorId}
                                className="w-9 h-9 rounded-xl border border-[#EAE4D7] shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="font-bold text-[#1A1612] truncate max-w-[160px] flex items-center gap-1">
                                  <span className="truncate" title={s.collaboratorInfo?.fullName}>{s.collaboratorInfo?.fullName || 'Cộng tác viên'}</span>
                                  {s.collaboratorMetrics?.kycStatus === 'VERIFIED' && (
                                    <span className="text-[#059669] text-[10px]" title="Đã xác minh danh tính">✓</span>
                                  )}
                                </div>

                              </div>
                            </Link>
                          </td>

                          {/* Sản phẩm và vận chuyển */}
                          <td className="py-3.5 px-4">
                            <Link to={`/products/${encodeURIComponent(s.product.id)}`} aria-label={`Xem sản phẩm ${s.product.title}`} className="flex items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C59B58]">
                              <img
                                src={getSafeProductImageUrl(s.product.thumbnail, s.product.title)} onError={handleProductImageError}
                                alt={s.product.title}
                                className="w-10 h-10 rounded-lg object-cover border border-[#EAE4D7] shrink-0 bg-[#FAF8F5]"
                              />
                              <div className="min-w-0 max-w-[220px]">
                                <p title={s.product.title} className="line-clamp-2 text-xs font-semibold leading-relaxed text-[#1A1612] hover:text-[#B88E4F]">{s.product.title}</p>
                                {s.productVariantName && <p className="mt-0.5 text-[11px] text-[#7D715E]">{s.productVariantName}</p>}

                              </div>
                            </Link>
                            </td>
                          <td>
                            {tracking ? <div className="sample-shipping-cell">
                              <div className="flex min-h-7 w-full min-w-0 flex-nowrap items-center gap-1.5" data-sample-tracking>
                                <span className="shrink-0 whitespace-nowrap text-xs text-[#7D715E]">
                                  {tracking.startsWith('SIM-') ? 'Mô phỏng' : isTestTracking ? 'GHN thử nghiệm' : s.carrier || 'GHN'}
                                </span>

                                <code title={tracking} className="min-w-0 truncate whitespace-nowrap text-xs font-semibold text-[#231D15]">{tracking.startsWith('SIM-') ? tracking.slice(0, 12) : tracking}</code>
                                <button type="button" onClick={() => void handleCopyTracking(tracking)}
                                  className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-lg text-[#7D715E] hover:bg-[#F3EFE6]"
                                  title="Sao chép mã" aria-label={`Sao chép mã vận đơn ${tracking}`}>
                                  {copiedTracking === tracking ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                                </button>
                              </div>
                              <dl className="sample-shipping-facts">
                                <div><dt>{isTestTracking ? 'Cước thử' : 'Cước cửa hàng'}</dt><dd>{freight.total == null ? <span title="Chưa ghi nhận cước vận chuyển" aria-label="Chưa ghi nhận cước vận chuyển">—</span> : sampleFreightLabel(freight)}</dd></div>
                                <div><dt>Thu hộ</dt><dd>{cod.length ? `${Math.max(...cod).toLocaleString('vi-VN')} ₫` : <span title="Chưa ghi nhận tiền thu hộ" aria-label="Chưa ghi nhận tiền thu hộ">—</span>}</dd></div>
                              </dl>
                            </div> : <span className="text-[11px] text-[#7D715E]">Chưa có vận đơn</span>}


                          </td>

                          <td className="py-3.5 px-4 align-middle">
                            <div className="space-y-1" data-sample-stage={sampleDisplayStatus(s)}>
                              {s.status === 'PENDING' && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                                  <Clock className="w-3 h-3 text-amber-600" /> Chờ cửa hàng duyệt
                                </span>
                              )}
                              {s.status === 'APPROVED' && !isSandboxShipment(s) && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FBF5EB] border border-[#EEDFC6] text-[#8C6B32] text-[11px] font-bold">
                                  <Package className="w-3 h-3 text-[#B88E4F]" /> Chờ tạo vận đơn
                                </span>
                              )}
                              {(s.status === 'SHIPPED' || isSandboxShipment(s)) && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FBF5EB] border border-[#EEDFC6] text-[#8C6B32] text-[11px] font-bold">
                                  {isSandboxShipment(s) ? <SampleSandboxStatus charges={s.shippingCharges} withIcon /> : <><Truck size={12} aria-hidden="true" /> Đang vận chuyển</>}
                                </span>
                              )}
                              {s.status === 'RECEIVED' && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FBF5EB] border border-[#EEDFC6] text-[#8C6B32] text-[11px] font-bold">
                                  <CheckCircle2 className="w-3 h-3 text-[#B88E4F]" /> Chờ nộp video
                                </span>
                              )}
                              {s.status === 'VIDEO_SUBMITTED' && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FBF5EB] border border-[#EEDFC6] text-[#8C6B32] text-[11px] font-bold">
                                  <Video className="w-3 h-3 text-[#B88E4F]" /> Chờ nghiệm thu
                                </span>
                              )}
                              {isOverdue && (
                                <span data-overdue className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-[#DC2626] text-[11px] font-bold">
                                  <AlertTriangle className="w-3 h-3 text-[#DC2626]" /> Quá hạn nộp video
                                </span>
                              )}
                              {s.status === 'COMPLETED' && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#F3EFE6] border border-[#EAE4D7] text-[#1A1612] text-[11px] font-bold">
                                  <Check size={12} aria-hidden="true" /> Đã nghiệm thu
                                </span>
                              )}
                              {['REVISION_REQUIRED', 'DELIVERY_ISSUE', 'APPEALED', 'CANCELLED'].includes(s.status) && (
                                <span className="inline-flex items-center px-2.5 py-1 bg-[#FBF5EB] border border-[#EEDFC6] text-[#8C6B32] text-[11px] font-semibold">
                                  {sampleStatuses.find(row => row.value === s.status)?.label ?? s.status}
                                </span>
                              )}
                              {s.status === 'REJECTED' && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-gray-100 border border-gray-200 text-gray-700 text-[11px] font-semibold">
                                  <X className="w-3 h-3" /> Đã từ chối
                                </span>
                              )}

                              {s.receivedAt && <div className="text-[11px] text-[#7D715E] tabular-nums">Ngày nhận · {dateLabel(s.receivedAt)}</div>}
                              {s.deadlineAt && !['RECEIVED', 'REVISION_REQUIRED'].includes(s.status) && (
                                <div className={`text-[11px] tabular-nums ${s.status === 'OVERDUE' ? 'font-semibold text-[#DC2626]' : 'text-[#7D715E]'}`}>
                                  Hạn nộp (14 ngày) · {dateLabel(s.deadlineAt)}
                                </div>
                              )}
                              {videoDeadline && <div className="text-[11px] text-muted">{s.status === 'REVISION_REQUIRED' ? 'Hạn sửa video' : 'Hạn video (14 ngày)'} · {dateLabel(videoDeadline)}</div>}
                              {s.status === 'RECEIVED' && s.deadlineAt && (
                                <div data-video-deadline={isOverdue ? 'overdue' : isDueSoon ? 'soon' : 'normal'} className={`mt-2 flex items-start gap-1 text-[11px] ${isOverdue || isDueSoon ? 'font-semibold text-[#DC2626]' : 'font-medium text-[#7D715E]'}`}><Clock size={12} className="mt-0.5 shrink-0" />
                                  {isOverdue ? (
                                    <span>Đã quá hạn nộp video</span>
                                  ) : isDueSoon ? (
                                    <span>Sắp hết hạn: {daysLeft > 0 ? `Còn ${daysLeft} ngày ${hoursLeft} giờ` : msLeft < 3600000 ? 'Còn dưới 1 giờ' : `Còn ${hoursLeft} giờ`}</span>
                                  ) : (
                                    <span>Còn {daysLeft} ngày</span>
                                  )}
                                </div>
                              )}
                            </div>
                          </td>



                          {/* Column 5: Thao tác */}
                          <td className="py-3.5 px-4 text-right">
                            <SampleActions sample={s} onDetails={() => setDetailSampleId(s.id)}>

                              {/* Chờ gửi -> Tạo vận đơn GHN */}
                              {['APPROVED', 'DELIVERY_ISSUE'].includes(s.status) && !isSandboxShipment(s) && (
                                <button
                                  type="button"
                                  onClick={() => openTrackingModal(s)}
                                  title={s.status === 'DELIVERY_ISSUE' ? 'Tạo lại vận đơn GHN' : 'Tạo vận đơn GHN'}
                                  className="flex cursor-pointer items-center gap-1 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-2.5 py-1.5 text-[11px] font-semibold text-[#8C6B32] transition hover:border-[#C59B58] hover:bg-[#F3EFE6]"
                                >
                                  <Truck className="w-3 h-3 text-[#C59B58]" />
                                  <span>{s.status === 'DELIVERY_ISSUE' ? 'Tạo lại vận đơn GHN' : 'Tạo vận đơn GHN'}</span>
                                </button>
                              )}

                              {/* Chỉ nhắc nộp video sau khi đã nhận hàng */}
                              {s.status === 'RECEIVED' && s.deadlineAt && (
                                <button
                                  type="button"
                                  onClick={() => handleRemindVideo(s.id)}
                                  disabled={Boolean(remindedSamples[s.id])}
                                  className="px-2.5 py-1.5 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] hover:bg-[#F3EFE6] text-[#B88E4F] font-bold text-[11px] flex items-center gap-1 transition cursor-pointer disabled:opacity-50"
                                >
                                  <BellRing className="w-3 h-3" />
                                  <span>{remindedSamples[s.id] ? 'Đã nhắc' : 'Nhắc nộp video'}</span>
                                </button>
                              )}

                              {['PENDING', 'VIDEO_SUBMITTED', 'APPEALED'].includes(s.status) && (
                                <button type="button" onClick={() => setDetailSampleId(s.id)}>
                                  <Eye size={15} aria-hidden="true" />
                                  {s.status === 'PENDING' ? 'Xét duyệt' : s.status === 'APPEALED' ? 'Xem khiếu nại' : 'Nghiệm thu'}
                                </button>
                              )}
                              {/* Nút Chat 1-1 */}
                              <button
                                type="button"
                                onClick={() => navigate(`/merchant/kol-hub?kol=${s.collaboratorId}`)}
                                aria-label="Nhắn tin với CTV"
                                title="Nhắn tin với CTV"
                              >
                                <MessageSquare size={14} aria-hidden="true" /><span>Nhắn tin</span>
                              </button>
                            </SampleActions>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <footer className="sample-table-footer">
              <div className="sample-freight-totals" aria-label="Cước thử nghiệm"><div><span>Cước thử nghiệm</span><strong>{loading ? 'Đang tải…' : sampleLoadError ? 'Chưa tải được' : sampleFreightLabel(testFreight)}</strong></div></div>
              <OrderDeskPager hideRange page={currentSamplePage} pages={samplePageCount} size={20} total={filteredSamples.length} label="yêu cầu" disabled={loading||!!sampleLoadError} onChange={setSamplePage}/>
            </footer>
          </div></>
      </div>

      {trackingModalItem && (
        <SampleWaybillDialog
          sample={trackingModalItem}
          manualTracking={carrierInput === 'GHN' ? undefined : { value: trackingCodeInput, onChange: setTrackingCodeInput }}
          busy={isSubmittingTracking}
          key={trackingModalItem.id}
          onAddressChange={() => setSampleShippingError('')}
          error={sampleShippingError}
          onClose={() => {
            setTrackingModalItem(null);
            setSampleShippingError('');
          }}
          onSubmit={event => { event.preventDefault(); void handleSubmitTracking(Object.fromEntries(new FormData(event.currentTarget))); }}
        />
      )}

      {detailSampleId && (() => {
        const selected = samples.find(sample => sample.id === detailSampleId);
        return selected ? <SampleRequestDetails sample={selected} onClose={closeSampleDetails}>
          <div className="sample-decisions">{/* Chờ duyệt */}
            {selected.status === 'PENDING' && (
            <>
            <button
            type="button"
            onClick={() => handleApproveSample(selected.id)}
            className="px-2.5 py-1.5 rounded-lg bg-[#C59B58] hover:bg-[#B88E4F] text-white font-bold text-[11px] transition cursor-pointer shadow-2xs"
            >
            Duyệt gửi
            </button>
            <button
            type="button"
            onClick={() => handleRejectSample(selected.id)}
            className="px-2.5 py-1.5 rounded-lg border border-[#EAE4D7] bg-white hover:bg-rose-50 hover:text-[#DC2626] font-semibold text-[11px] text-[#7D715E] transition cursor-pointer"
            >
            Từ chối
            </button>
            </>
            )}

            {/* Đã nộp video -> Nghiệm thu */}
            {selected.status === 'VIDEO_SUBMITTED' && (
            <div className="flex items-center gap-1">
            {selected.reviewVideoUrl && (
            <a
            href={selected.reviewVideoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="p-1.5 rounded-lg border border-[#EAE4D7] bg-white hover:bg-[#FAF8F5] text-[#1A1612]"
            title="Xem video"
            >
            <Video className="w-3.5 h-3.5 text-[#C59B58]" />
            </a>
            )}
            <button
            type="button"
            onClick={() => handleReviewSampleVideo(selected, 'APPROVED')}
            className="rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-2.5 py-1.5 text-[11px] font-semibold text-[#8C6B32] transition hover:bg-[#F3EFE6] cursor-pointer"
            >
            Nghiệm thu
            </button>
            <button
            type="button"
            onClick={() => handleReviewSampleVideo(selected, 'REJECTED')}
            className="px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-[#DC2626] font-bold text-[11px] hover:bg-rose-100 transition cursor-pointer"
            >
            Sửa
            </button>
            </div>
            )}

            </div>
          {(selected.status === 'SHIPPED' || isSandboxShipment(selected)) && <button type="button"
            onClick={() => { closeSampleDetails(); openTrackingModal(selected); }}
            className="mt-3 inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-3 text-xs font-semibold text-[#79592C]">
            <Truck size={15} aria-hidden="true" />{isSandboxShipment(selected) ? 'Đổi môi trường GHN' : 'Tạo mã GHN thử nghiệm'}
          </button>}
          <SampleSandboxWaybills charges={selected.shippingCharges} primary={isSandboxShipment(selected)} role="shop" />
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#EAE4D7] pt-3"><SampleDeadlineExtension request={selected} onSuccess={() => void loadData()} /><SampleViolationAction request={selected} blocked={Boolean(selected.sampleRequestsBlockedAt)} onSuccess={() => void loadData()} /></div>
        </SampleRequestDetails> : null;
      })()}
    </div>
  );
}
