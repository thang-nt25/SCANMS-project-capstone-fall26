import { useDialogFocus } from '../../hooks/useDialogFocus';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Package,
  RefreshCw,
  ShieldCheck,
  Truck,
  Video,
  ExternalLink,
  Copy,
  Search,
  Store,
  X,
  History,
  Ban,
  ShieldAlert,
  Mail,
  Phone,
} from 'lucide-react';
import api from '../../services/api';
import { toast } from '../../utils/toast';
import { getSafeProductImageUrl, handleProductImageError } from '@/utils/marketplace.utils';
import { Fragment } from 'react';
import { ArrowRight } from 'lucide-react';
import { FilterMenu } from '../../components/common/FilterMenu';
import { QueueMetrics } from '../../components/product/QueueMetrics';
import { FinancePeriod, periodRange, type Period } from '../../components/wallet/FinancePeriod';
import { ArbitrationControls } from './ArbitrationControls';
import DateTimePicker from '../../components/common/DateTimePicker';
import { getPendingSampleReport, hasSampleDeadlineViolation } from '../../utils/sampleModeration';
import { Modal } from '../../components/ui/Modal';
import { SampleHistoryDialog, sampleEventLabel, sampleHistoryEvents } from '../../components/returns/SampleHistoryDialog';

interface StatusConfig {
  label: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  icon: typeof Clock3;
}

const STATUS_CONFIGS: Record<string, StatusConfig> = {
  PENDING: {
    label: 'Chờ cửa hàng duyệt',
    badgeBg: 'bg-[#FFFBEB]',
    badgeText: 'text-[#D97706]',
    badgeBorder: 'border-[#FDE68A]',
    icon: Clock3,
  },
  APPROVED: {
    label: 'Cửa hàng đã duyệt',
    badgeBg: 'bg-[#FBF5EB]',
    badgeText: 'text-[#8C6226]',
    badgeBorder: 'border-[#EEDFC6]',
    icon: CheckCircle2,
  },
  SHIPPED: {
    label: 'Đang giao mẫu',
    badgeBg: 'bg-[#FBF5EB]',
    badgeText: 'text-[#8C6226]',
    badgeBorder: 'border-[#EEDFC6]',
    icon: Truck,
  },
  RECEIVED: {
    label: 'Đã nhận mẫu',
    badgeBg: 'bg-[#FBF5EB]',
    badgeText: 'text-[#8C6226]',
    badgeBorder: 'border-[#EEDFC6]',
    icon: Package,
  },
  VIDEO_SUBMITTED: {
    label: 'Chờ nghiệm thu video',
    badgeBg: 'bg-[#FBF5EB]',
    badgeText: 'text-[#B88E4F]',
    badgeBorder: 'border-[#EEDFC6]',
    icon: Video,
  },
  REVISION_REQUIRED: {
    label: 'Yêu cầu sửa video',
    badgeBg: 'bg-[#FFF7ED]',
    badgeText: 'text-[#EA580C]',
    badgeBorder: 'border-[#FED7AA]',
    icon: AlertTriangle,
  },
  APPEALED: {
    label: 'Chờ Trọng tài',
    badgeBg: 'bg-[#FBF5EB]',
    badgeText: 'text-[#8C6226]',
    badgeBorder: 'border-[#C59B58]',
    icon: AlertTriangle,
  },
  OVERDUE: {
    label: 'Quá hạn nộp video',
    badgeBg: 'bg-[#FEF2F2]',
    badgeText: 'text-[#DC2626]',
    badgeBorder: 'border-[#FECACA]',
    icon: AlertTriangle,
  },
  DELIVERY_ISSUE: {
    label: 'Sự cố bưu cục',
    badgeBg: 'bg-[#FEF2F2]',
    badgeText: 'text-[#DC2626]',
    badgeBorder: 'border-[#FECACA]',
    icon: AlertTriangle,
  },
  COMPLETED: {
    label: 'Đã hoàn tất',
    badgeBg: 'bg-[#FBF5EB]',
    badgeText: 'text-[#8C6226]',
    badgeBorder: 'border-[#EEDFC6]',
    icon: CheckCircle2,
  },
  REJECTED: {
    label: 'Cửa hàng từ chối',
    badgeBg: 'bg-[#FBF5EB]',
    badgeText: 'text-[#8C6226]',
    badgeBorder: 'border-[#EEDFC6]',
    icon: X,
  },
  CANCELLED: {
    label: 'Đã hủy bỏ',
    badgeBg: 'bg-[#FBF5EB]',
    badgeText: 'text-[#8C6226]',
    badgeBorder: 'border-[#EEDFC6]',
    icon: X,
  },
};

type ResolutionAction = 'EXTEND_DEADLINE' | 'CANCEL_OBLIGATION' | 'RESOLVE_DELIVERY_ISSUE' | 'BLOCK_SAMPLE_REQUESTS' | 'DISMISS_REPORT' | 'FORCE_COMPLETE' | 'UPHOLD_REVISION' | 'CONFIRM_VIOLATION';

function localDateAfter(days: number) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

function formatMoney(amount?: number | string | null): string {
  const num = Number(amount || 0);
  return num.toLocaleString('vi-VN') + ' ₫';
}

function getPlatformBadge(platform?: string) {
  const p = (platform || '').toUpperCase();
  if (p.includes('TIKTOK')) {
    return { name: 'TikTok', bg: 'bg-[#000000] text-white', icon: 'TikTok' };
  }
  if (p.includes('YOUTUBE')) {
    return { name: 'YouTube', bg: 'bg-[#FF0000] text-white', icon: '▶' };
  }
  if (p.includes('FACEBOOK')) {
    return { name: 'Facebook', bg: 'bg-[#1877F2] text-white', icon: 'f' };
  }
  if (p.includes('INSTAGRAM')) {
    return { name: 'Instagram', bg: 'bg-gradient-to-r from-[#833AB4] via-[#FD1D1D] to-[#FCB045] text-white', icon: '📷' };
  }
  return { name: platform || 'Mạng xã hội', bg: 'bg-[#231D15] text-white', icon: 'Web' };
}

const decisions = new Set(['SAMPLE_REQUESTS_BLOCKED','SAMPLE_VIOLATION_DISMISSED','SAMPLE_ADMIN_DEADLINE_EXTENDED','SAMPLE_ADMIN_OBLIGATION_CANCELLED','SAMPLE_ADMIN_DELIVERY_ISSUE_RESOLVED','SAMPLE_APPEAL_FORCE_COMPLETE','SAMPLE_APPEAL_UPHOLD_REVISION','SAMPLE_VIOLATION_CONFIRMED']);
export default function AdminSampleRequestsPage({actions}:{actions?:HTMLDivElement|null}) {
  const [period,setPeriod]=useState<Period>('all');
  const [store,setStore]=useState('');
  const [expanded,setExpanded]=useState('');
  const [page,setPage]=useState(1);
  const [previous,setPrevious]=useState('WAIT');

  const [requests, setRequests] = useState<any[]>([]);
  const [blockedCreators, setBlockedCreators] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('WAIT');
  const [searchQuery, setSearchQuery] = useState('');
  const blocked=statusFilter==='BLOCKED';
  const [loadFailed,setLoadFailed]=useState(false);
  const [loading, setLoading] = useState(true);
  const loadSequence = useRef(0);

  // Resolution modal state
  const [resolution, setResolution] = useState<{ request: any; action: ResolutionAction } | null>(null);
  const [reason, setReason] = useState('');
  const [deadlineDate, setDeadlineDate] = useState(localDateAfter(7));
  const deadlineCalendarRef = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);

  // Unblock creator modal state
  const [unblockingCreator, setUnblockingCreator] = useState<any | null>(null);
  const [unblockReason, setUnblockReason] = useState('');
  const [unblockSubmitting, setUnblockSubmitting] = useState(false);

  // History timeline modal
  const unblockDialog = useDialogFocus(Boolean(unblockingCreator), () => {
    if (!unblockSubmitting) setUnblockingCreator(null);
  });

  const [deliveryRequest, setDeliveryRequest] = useState<any | null>(null);
  const [blockedEntry,setBlockedEntry] = useState<any | null>(null);
  const [selectedHistoryRequest, setSelectedHistoryRequest] = useState<any | null>(null);

  const loadData = useCallback(async () => {
    const sequence = ++loadSequence.current;
    setLoading(true);
    setLoadFailed(false);
    try {
      const [requestResponse, blockedResponse] = await Promise.all([
        api.get('/sample-requests/admin', { headers: { 'x-skip-cache': 'true' } }),
        api.get('/sample-requests/admin/blocked', { headers: { 'x-skip-cache': 'true' } }),
      ]);
      const requestData = requestResponse?.data || requestResponse;
      const blockedData = blockedResponse?.data || blockedResponse;
      if (sequence !== loadSequence.current) return;
      setRequests(Array.isArray(requestData) ? requestData : []);
      setBlockedCreators(Array.isArray(blockedData) ? blockedData : []);
    } catch (error: any) {
      if (sequence !== loadSequence.current) return;
      setLoadFailed(true);
      toast.error(error?.response?.data?.message || error?.message || 'Không tải được dữ liệu yêu cầu mẫu.');
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const stores = useMemo(()=>Array.from(new Map<string,string>(requests.filter(r=>r.product?.store?.name).map(r=>[r.product.store.id||r.product.store.name,r.product.store.name]))).sort((a,b)=>a[1].localeCompare(b[1],'vi')), [requests]);
  function choose(value:string) {
    if ((value==='HISTORY' || value==='BLOCKED') && !blocked && statusFilter!=='HISTORY') setPrevious(statusFilter);
    setStatusFilter(value);
    setPage(1);
    setExpanded('');
  }
  const matches = useMemo(() => {
    const {from,to}=periodRange(period);
    let list = requests.filter(r=>{
      if(store && store!==(r.product?.store?.id||r.product?.store?.name)) return false;
      if(!from && !to) return true;
      const time=Date.parse(r.createdAt);
      if(!Number.isFinite(time)) return false;
      const day=new Date(time+7*3600000).toISOString().slice(0,10);
      return (!from||day>=from)&&(!to||day<=to);
    });
    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((r) => {
        const prodTitle = (r.product?.title || '').toLowerCase();
        const prodSku = (r.product?.sku || '').toLowerCase();
        const shopName = (r.product?.store?.name || '').toLowerCase();
        const kolName = (r.collaborator?.fullName || '').toLowerCase();
        const kolEmail = (r.collaborator?.email || '').toLowerCase();
        const recipientName = (r.recipientName || '').toLowerCase();
        const recipientPhone = (r.recipientPhone || '').toLowerCase();
        const tracking = (r.trackingNumber || '').toLowerCase();
        const channel = (r.socialChannelNameSnapshot || r.socialChannel?.channelName || '').toLowerCase();

        return (
          prodTitle.includes(q) ||
          prodSku.includes(q) ||
          shopName.includes(q) ||
          kolName.includes(q) ||
          kolEmail.includes(q) ||
          recipientName.includes(q) ||
          recipientPhone.includes(q) ||
          tracking.includes(q) ||
          channel.includes(q)
        );
      });
    }

    return list;
  }, [requests,period,store,searchQuery]);
  const buckets=useMemo(()=>{
    const groups:Record<string,any[]>={ALL:matches,WAIT:[],REVIEW:[],LATE:[],RESOLVED:[],HISTORY:[],REPORTS:[]};
    for(const r of matches){
      const report=getPendingSampleReport(r);
      const late=hasSampleDeadlineViolation(r);
      const handled=r.events?.find((event:{action:string})=>decisions.has(event.action));
      const latestIssue=r.events?.find((event:{action:string})=>['SAMPLE_REQUEST_OVERDUE','SAMPLE_REVISION_OVERDUE','SAMPLE_VIOLATION_REPORTED','SAMPLE_REVISION_APPEALED'].includes(event.action));
      const closed=handled && (!latestIssue || Date.parse(handled.createdAt)>=Date.parse(latestIssue.createdAt));
      const review=!closed && ['APPEALED','REVISION_REQUIRED'].includes(r.status);
      const waiting=report || r.status==='DELIVERY_ISSUE' || r.status==='APPEALED' || (late&&!closed&&!r.collaborator?.collaboratorProfile?.sampleRequestsBlockedAt);
      if(waiting) groups.WAIT.push(r);
      if(review) groups.REVIEW.push(r);
      if(late) groups.LATE.push(r);
      if(handled) groups.HISTORY.push(r);
      if(handled && !waiting && !review) groups.RESOLVED.push(r);
      if(report) groups.REPORTS.push(r);
    }
    return groups;
  },[matches]);
  const filteredRequests=buckets[statusFilter]??[];
  const pages=Math.max(1,Math.ceil(filteredRequests.length/10));
  const currentPage=Math.min(page,pages);
  const history=statusFilter==='HISTORY';
  const options:[string,string][]=[
    ['ALL','Tất cả yêu cầu mẫu'],['WAIT','Chờ xử lý'],['REVIEW','Đang xác minh'],
    ['LATE','Quá hạn'],['REPORTS','Chờ xét báo cáo'],['RESOLVED','Đã xử lý'],
  ];

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    toast.success(`Đã sao chép ${label}!`, { description: text });
  };

  const openResolution = (request: any, action: ResolutionAction) => {
    setResolution({ request, action });
    setReason('');
    setDeadlineDate(localDateAfter(7));
  };

  const submitResolution = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!resolution || saving || !reason.trim()) return;
    if (resolution.action === 'EXTEND_DEADLINE' && !deadlineDate) return;
    setSaving(true);
    try {
      await api.patch(`/sample-requests/admin/${resolution.request.id}/resolve`, {
        action: resolution.action,
        reason: reason.trim(),
        ...(resolution.action === 'EXTEND_DEADLINE'
          ? { deadlineAt: new Date(`${deadlineDate}T23:59:00`).toISOString() }
          : {}),
      });
      toast.success('Đã lưu quyết định xử lý và cập nhật hồ sơ yêu cầu.');
      setResolution(null);
      await loadData();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error?.message || 'Không thể xử lý yêu cầu mẫu.');
    } finally {
      setSaving(false);
    }
  };

  const submitUnblock = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!unblockingCreator || !unblockReason.trim()) return;
    setUnblockSubmitting(true);
    try {
      await api.patch(`/sample-requests/admin/${unblockingCreator.id}/unblock`, {
        reason: unblockReason.trim(),
      });
      toast.success(`Đã mở khóa quyền nhận mẫu cho CTV ${unblockingCreator.fullName || ''}!`);
      setUnblockingCreator(null);
      setUnblockReason('');
      await loadData();
    } catch (error: any) {
      toast.error(error?.response?.data?.message || error?.message || 'Không thể mở khóa CTV.');
    } finally {
      setUnblockSubmitting(false);
    }
  };

  const resolutionTitle =
    resolution?.action === 'EXTEND_DEADLINE'
      ? 'Gia hạn nộp video'
      : resolution?.action === 'CANCEL_OBLIGATION'
      ? 'Miễn nộp video cho yêu cầu mẫu'
      : resolution?.action === 'BLOCK_SAMPLE_REQUESTS'
      ? 'Khóa quyền nhận mẫu của CTV'
      : resolution?.action === 'DISMISS_REPORT'
      ? 'Không chấp nhận đề nghị khóa'
      : resolution?.action === 'FORCE_COMPLETE'
      ? 'Trọng tài: Chấp nhận video (Bảo vệ CTV)'
      : resolution?.action === 'UPHOLD_REVISION'
      ? 'Trọng tài: Giữ nguyên yêu cầu chỉnh sửa'
      : resolution?.action === 'CONFIRM_VIOLATION'
      ? 'Trọng tài: Xác nhận vi phạm quá hạn'
      : 'Mở gửi bù hàng mẫu';

  return (
    <div id="admin-sample-oversight" className="w-full min-w-0 pb-6 text-[#1A1612]">
      <div className="mx-0 w-full min-w-0 space-y-3">
        <ArbitrationControls samples actions={actions} blocked={blocked}
          toggleBlocked={()=>choose(blocked?previous:'BLOCKED')}
          history={history} showHistory={()=>choose(history?previous:'HISTORY')}/>
        <QueueMetrics value={statusFilter} toggle={false} choose={choose} items={[
          ['WAIT','Chờ xử lý',loading||loadFailed?undefined:buckets.WAIT.length,'Cần xem xét'],
          ['REVIEW','Đang xác minh',loading||loadFailed?undefined:buckets.REVIEW.length,'Khiếu nại hoặc sửa video'],
          ['LATE','Quá hạn',loading||loadFailed?undefined:buckets.LATE.length,'Trễ hạn nộp video'],
          ['RESOLVED','Đã xử lý',loading||loadFailed?undefined:buckets.RESOLVED.length,'Đã có quyết định']
        ]}/>
        <section className="arb-samples">
        <div className={blocked?"arb-tools arb-blocked-tools":"arb-tools arb-sample-tools"}>
          <h2>{blocked?'Hạn chế nhận mẫu':history?'Lịch sử xử lý':statusFilter==='ALL'?'Yêu cầu hàng mẫu':'Danh sách vi phạm'}</h2>
          {blocked ? <div className="flex items-center gap-3"><span className="text-xs text-[#7D715E]">Danh sách hạn chế nhận mẫu</span><button type="button" className="pm-secondary whitespace-nowrap" onClick={()=>choose(previous)}>Quay lại danh sách</button></div> : <>
            <label><Search size={16}/><input aria-label="Tìm yêu cầu mẫu" placeholder="Tìm CTV, sản phẩm, mã hàng…" value={searchQuery} onChange={e=>{setSearchQuery(e.target.value);setPage(1)}}/></label>
            <FinancePeriod hint="Theo ngày yêu cầu mẫu" value={period} onChange={value=>{setPeriod(value);setPage(1)}}/>
            <FilterMenu searchable label="Cửa hàng" value={store} options={[['','Tất cả cửa hàng'],...stores]} onChange={value=>{setStore(value);setPage(1)}}/>
            {history ? <span className="text-xs text-[#7D715E]">Hiển thị theo bộ lọc</span>
              : <FilterMenu label="Nhóm hàng mẫu" value={statusFilter} options={options} onChange={choose}/>}
          </>}
        </div>

        {loadFailed ? <div role="alert" className="p-8 text-center">Không tải được dữ liệu hàng mẫu. <button type="button" className="underline" onClick={()=>void loadData()}>Thử lại</button></div> : loading ? (
          <div className="rounded-2xl border border-[#EAE4D7] bg-white p-16 text-center text-sm text-[#7D715E] flex flex-col items-center justify-center gap-3">
            <RefreshCw className="w-8 h-8 text-[#C59B58] animate-spin" />
            <span className="font-semibold">Đang tổng hợp dữ liệu hàng mẫu và cam kết CTV...</span>
          </div>
        ) : blocked ? (
          /* BLOCKED CREATORS VIEW */
          <div className="sample-blocked-list">
            {blockedCreators.length === 0 ? (
              <div className="sample-blocked-empty">
                <ShieldCheck size={28}/>
                <h3>Không có CTV nào bị hạn chế nhận mẫu</h3>
              </div>
            ) : (
              blockedCreators.map((entry) => {
                const creator = entry.user;
                return (
                  <article
                    key={creator.id}
                    className="sample-blocked-card rounded-xl border border-[#EAE4D7] bg-white p-4"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                      <div className="flex items-start gap-3.5">
                        <div className="sample-blocked-avatar">
                          {(creator.fullName || 'K')[0].toUpperCase()}
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h2 className="text-sm font-semibold text-[#1A1612]">
                              {creator.fullName || 'Nhà sáng tạo'}
                            </h2>
                            <span className="text-[11px] font-bold text-[#DC2626] bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                              <Ban className="w-3 h-3" />
                              Bị khóa nhận mẫu
                            </span>
                          </div>
                          <div className="text-xs text-[#7D715E] mt-0.5 flex items-center gap-2 flex-wrap">
                            <span className="inline-flex min-w-0 items-center gap-1.5 break-all"><Mail className="h-3.5 w-3.5 shrink-0" />{creator.email}</span>
                            {creator.phoneNumber && <span className="inline-flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" />{creator.phoneNumber}</span>}
                          </div>
                          <div className="sample-blocked-reason">
                            <strong>Lý do khóa quyền nhận mẫu:</strong> {entry.sampleRequestsBlockReason || 'Chưa có lý do được ghi nhận.'}
                          </div>
                          <p className="mt-1.5 text-[11px] text-[#7D715E]">
                            Thời điểm khóa: {entry.sampleRequestsBlockedAt ? new Date(entry.sampleRequestsBlockedAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}) : '—'} • {creator.sampleProductRequests?.length || 0} yêu cầu mẫu bị quá hạn liên quan
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setUnblockingCreator(creator);
                          setUnblockReason('');
                        }}
                        className="sample-unblock-button"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        <span>Mở khóa</span>
                      </button>
                    </div>

                    <button type="button" className="sample-blocked-related" onClick={()=>setBlockedEntry(entry)}>{"Xem hồ sơ liên quan"} ({creator.sampleProductRequests?.length || 0}) <ExternalLink size={13}/></button>
                  </article>
                );
              })
            )}
          </div>
        ) : filteredRequests.length === 0 ? (
          /* EMPTY STATE */
          <div className="rounded-2xl border border-[#EAE4D7] bg-white p-14 text-center">
            <Package className="w-12 h-12 text-[#C59B58] mx-auto mb-2 opacity-60" />
            <h3 className="text-sm font-semibold text-[#1A1612]">Không tìm thấy yêu cầu phù hợp</h3>
            <p className="text-xs text-[#7D715E] mt-1 max-w-md mx-auto">
              Không có yêu cầu hàng mẫu nào khớp với bộ lọc trạng thái hoặc từ khóa tìm kiếm của bạn.
            </p>
          </div>
        ) : (
          <>
          <div className="arb-scroll"><table className="arb-table">
            <thead><tr><th>CTV / Sản phẩm</th><th>Cửa hàng</th><th>{history?'Quyết định':'Vấn đề'}</th><th>Thời hạn</th><th>Trạng thái</th><th>Thao tác</th></tr></thead>
            <tbody>
            {filteredRequests.slice((currentPage-1)*10,currentPage*10).map((request) => {
              const statusCfg = STATUS_CONFIGS[request.status] || {
                label: request.status,
                badgeBg: 'bg-[#FBF5EB]',
                badgeText: 'text-[#8C6226]',
                badgeBorder: 'border-[#EEDFC6]',
                icon: Clock3,
              };
              const StatusIcon = statusCfg.icon;

              const revisionStage =
                Boolean(request.revisionDeadlineAt) && ['REVISION_REQUIRED', 'OVERDUE'].includes(request.status);
              const activeDeadline = revisionStage ? request.revisionDeadlineAt : request.deadlineAt;
              const canExtend = ['RECEIVED', 'REVISION_REQUIRED', 'OVERDUE'].includes(request.status);
              const pendingReport = getPendingSampleReport(request);

              const prodImage = getSafeProductImageUrl(
                request.product?.imageUrl,
                request.product?.title || 'Sản phẩm mẫu'
              );



              const kolProfile = request.collaborator?.collaboratorProfile;
              const tierName = kolProfile?.tier?.name || 'CTV Tiếp thị';

              const late=hasSampleDeadlineViolation(request);
              const open=expanded===request.id;
              const issue=pendingReport?'Báo cáo từ cửa hàng':late?'Trễ hạn video':request.status==='APPEALED'?'Khiếu nại':request.status==='REVISION_REQUIRED'?'Cần sửa video':request.status==='DELIVERY_ISSUE'?'Sự cố giao nhận':'—';
              return (
                <Fragment key={request.id}>
                <tr>
                  <td><div className="arb-product"><img src={prodImage} alt="" onError={handleProductImageError}/><div><strong>{request.collaborator?.fullName||request.recipientName||'Chưa có tên'}</strong><p title={request.product?.title}>{request.product?.title}</p></div></div></td>
                  <td data-label="Cửa hàng">{request.product?.store?.name||'—'}</td>
                  <td data-label={history?'Quyết định':'Vấn đề'}>{history?sampleEventLabel(request.events.find((event:{action:string})=>decisions.has(event.action)).action):issue}</td>
                  <td data-label="Thời hạn">{activeDeadline?new Date(activeDeadline).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}):'—'}{late&&<small className="block text-red-600">{request.status==='VIDEO_SUBMITTED'?'Đã nộp trễ':activeDeadline&&Date.parse(activeDeadline)<Date.now()-86400000?'Trễ '+Math.floor((Date.now()-Date.parse(activeDeadline))/86400000)+' ngày':'Trễ hạn'}</small>}</td>
                  <td data-label="Trạng thái"><span className="arb-status"><StatusIcon size={15}/>{pendingReport?'Chờ xét báo cáo':statusCfg.label}</span></td>
                  <td className="arb-last"><button type="button" className="arb-action" aria-expanded={history?undefined:open} onClick={()=>history?setSelectedHistoryRequest(request):setExpanded(open?'':request.id)}>{history?'Lịch sử':open?'Thu gọn':buckets.WAIT.includes(request)?'Xử lý':'Chi tiết'}<ArrowRight size={14}/></button></td>
                </tr>
                {open&&!history&&<tr><td colSpan={6}>
                <article key={request.id} data-status={request.status} className="sample-request-card min-w-0 rounded-xl border border-[#EAE4D7] bg-white p-4 text-left">
                  <div className="sample-card-heading flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={'sample-status-badge inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ' + statusCfg.badgeBg + ' ' + statusCfg.badgeText + ' ' + statusCfg.badgeBorder}><StatusIcon className="h-3 w-3" />{statusCfg.label}</span>
                      <span className="text-[11px] text-[#7D715E]">{new Date(request.createdAt).toLocaleDateString('vi-VN')}</span>
                      <code className="text-[10px] text-[#7D715E]" title={request.id}>#{request.id.slice(0,8).toUpperCase()}</code>
                    </div>
                  </div>
                  {pendingReport && <div className="sample-report-summary"><ShieldAlert size={15} /><div><strong>Cửa hàng đề nghị xử lý · Chờ Quản trị xét duyệt</strong><p>{pendingReport.details?.reason || 'Chưa có lý do'}</p><small>{new Date(pendingReport.createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</small></div></div>}
                  <div className="sample-card-body mt-3 grid min-w-0 grid-cols-1 gap-4 border-t border-[#EAE4D7] pt-3 md:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
                    <div className="sample-product flex min-w-0 items-start gap-3">
                      <div className="sample-product-image relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-[#EAE4D7] bg-white"><img src={prodImage} alt={request.product?.title || 'Sản phẩm mẫu'} className="relative h-full w-full object-contain" onError={handleProductImageError} /></div>
                      <div className="min-w-0"><h2 className="text-sm font-semibold leading-5 text-[#1A1612] line-clamp-2" title={request.product?.title}>{request.product?.title || 'Sản phẩm mẫu'}</h2>{request.productVariant?.name && <p className="mt-1 text-[11px] text-[#8C6226]">{request.productVariant.name}</p>}<p className="mt-1 flex items-center gap-1 text-[11px] text-[#7D715E]"><Store className="h-3 w-3 shrink-0" /><span className="truncate" title={request.product?.store?.name}>{request.product?.store?.name || 'Gian hàng SCANMS'}</span></p></div>
                    </div>
                    <div className="sample-creator min-w-0">
                      <p className="sample-field-label">Nhà sáng tạo</p>
                      <div className="sample-creator-identity">
                        <span className="sample-creator-avatar" aria-hidden="true">{(request.collaborator?.fullName || 'K')[0].toUpperCase()}{(kolProfile?.avatarUrl || request.collaborator?.avatarUrl) && <img src={kolProfile?.avatarUrl || request.collaborator.avatarUrl} alt="" onError={event=>{event.currentTarget.style.display='none';}}/>}</span>
                        <div className="min-w-0">
                          <p className="sample-creator-name">{request.collaborator?.fullName || 'CTV tiếp thị'}</p>
                          <p className="sample-creator-email" title={request.collaborator?.email}>{request.collaborator?.email || 'Chưa có email'}</p><span className="sample-creator-tier">{tierName}</span>
                        </div>
                      </div>
                    </div>
                    <div className="sample-deadlines min-w-0 md:col-span-2 lg:col-span-1">
                      <dl>
                        <div><dt>Giá mẫu</dt><dd className="sample-price-value">{formatMoney(request.productVariant?.price ?? request.product?.price)}</dd></div>
                        <div><dt>Dự kiến đăng</dt><dd>{request.expectedVideoAt ? new Date(request.expectedVideoAt).toLocaleDateString('vi-VN') : 'Chưa thiết lập'}</dd></div>
                        <div><dt>{revisionStage ? 'Hạn sửa video' : 'Hạn nộp video'}</dt><dd className={request.status === 'OVERDUE' ? 'font-semibold text-[#DC2626]' : undefined}>{activeDeadline ? new Date(activeDeadline).toLocaleDateString('vi-VN') : 'Chưa xác lập'}</dd></div>
                      </dl>
                      {request.videoSubmittedAt && <p className="sample-video-date">Nộp video: {new Date(request.videoSubmittedAt).toLocaleDateString('vi-VN', {timeZone:'Asia/Ho_Chi_Minh'})}</p>}
                      {request.status === 'COMPLETED' && <p className="sample-video-result">Đã hoàn tất nghĩa vụ video</p>}
                      {request.status === 'OVERDUE' && buckets.WAIT.includes(request) && <p className="mt-2 text-[11px] text-[#DC2626]">Quá hạn nộp video · Cần xử lý</p>}
                    </div>
                  </div>
                  {(request.rejectedReason || request.videoRejectionReason) && <div className="mt-3 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-3 py-2 text-xs leading-5 text-[#7D715E]">{request.rejectedReason && <p>Ghi chú xử lý: {request.rejectedReason}</p>}{request.videoRejectionReason && <p>Yêu cầu sửa video: {request.videoRejectionReason}</p>}</div>}
                  <div className="sample-card-footer">
                  <button type="button" className="sample-delivery-trigger" onClick={() => setDeliveryRequest(request)}><Truck size={14}/>Giao nhận</button>
                      {/* Admin Resolution Action Buttons */}
                      <div className="sample-card-actions flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedHistoryRequest(request)}
                          className="inline-flex items-center gap-1 text-[11px] font-bold text-[#8C6226] hover:underline cursor-pointer"
                        >
                          <History className="w-3.5 h-3.5" />
                          <span>Lịch sử ({sampleHistoryEvents(request).length})</span>
                        </button>
                        {request.videoUrl && <a className="sample-video-link" href={request.videoUrl} target="_blank" rel="noreferrer"><Video size={14}/>Xem video<ExternalLink size={12}/></a>}

                        <div className="flex items-center gap-1.5 flex-wrap justify-end">
                          {hasSampleDeadlineViolation(request) && !kolProfile?.sampleRequestsBlockedAt && <button type="button" className="sample-admin-block-button" onClick={() => openResolution(request, 'BLOCK_SAMPLE_REQUESTS')}><Ban size={14} />Khóa quyền nhận mẫu</button>}
                          {kolProfile?.sampleRequestsBlockedAt && <span className="text-xs text-[#7D715E]">Đã khóa quyền nhận mẫu</span>}
                          {pendingReport && <button type="button" className="sample-admin-dismiss-button" onClick={() => openResolution(request, 'DISMISS_REPORT')}>Không chấp nhận báo cáo</button>}
                          {canExtend && (
                            <button
                              type="button"
                              onClick={() => openResolution(request, 'EXTEND_DEADLINE')}
                              className="px-2.5 py-1.5 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] hover:bg-[#F3EFE6] text-xs font-bold text-[#8C6226] flex items-center gap-1 transition active:scale-95 cursor-pointer shadow-2xs"
                              title="Gia hạn thời hạn nộp video cho CTV"
                            >
                              <CalendarClock className="w-3.5 h-3.5" />
                              <span>Gia hạn</span>
                            </button>
                          )}

                          {request.status === 'APPEALED' && (
                            <>
                              <button
                                type="button"
                                onClick={() => openResolution(request, 'FORCE_COMPLETE')}
                                className="px-2.5 py-1.5 rounded-lg bg-[#C59B58] hover:bg-[#B88E4F] text-[#231D15] text-xs font-bold flex items-center gap-1 transition cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Nghiệm thu (Bảo vệ CTV)</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openResolution(request, 'UPHOLD_REVISION')}
                                className="px-2.5 py-1.5 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] hover:bg-[#F3EFE6] text-xs font-bold text-[#8C6226] transition cursor-pointer"
                              >
                                Giữ yêu cầu sửa
                              </button>
                              <button
                                type="button"
                                onClick={() => openResolution(request, 'CONFIRM_VIOLATION')}
                                className="px-2.5 py-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] hover:bg-[#FEE2E2] text-xs font-bold text-[#DC2626] transition cursor-pointer"
                              >
                                Chốt vi phạm
                              </button>
                            </>
                          )}
                          {request.status === 'DELIVERY_ISSUE' && (
                            <button
                              type="button"
                              onClick={() => openResolution(request, 'RESOLVE_DELIVERY_ISSUE')}
                              className="px-2.5 py-1.5 rounded-lg bg-[#C59B58] hover:bg-[#B88E4F] text-[#231D15] text-xs font-bold flex items-center gap-1 transition active:scale-95 cursor-pointer shadow-2xs"
                              title="Giải quyết sự cố giao hàng và mở lại cho cửa hàng gửi bù"
                            >
                              <Truck className="w-3.5 h-3.5" />
                              <span>Mở gửi bù</span>
                            </button>
                          )}

                          {['APPROVED', 'SHIPPED', 'RECEIVED', 'REVISION_REQUIRED', 'OVERDUE', 'DELIVERY_ISSUE'].includes(
                            request.status
                          ) && (
                            <button
                              type="button"
                              onClick={() => openResolution(request, 'CANCEL_OBLIGATION')}
                              className="px-2.5 py-1.5 rounded-lg border border-[#EAE4D7] bg-white hover:bg-[#FAF8F5] text-xs font-bold text-[#7D715E] hover:text-[#DC2626] transition active:scale-95 cursor-pointer"
                              title="Miễn nộp video cho yêu cầu mẫu này, cần ghi lý do và căn cứ xử lý"
                            >
                              <span>Miễn nộp video</span>
                            </button>
                          )}

                        </div>
                      </div>
                  </div>
                </article>
                </td></tr>}
                </Fragment>
              );
            })}
            </tbody></table></div>
            {pages>1&&<nav className="arb-pages" aria-label="Phân trang hàng mẫu">
              <button disabled={currentPage===1} onClick={()=>setPage(currentPage-1)}>Trước</button>
              {currentPage} / {pages}
              <button disabled={currentPage===pages} onClick={()=>setPage(currentPage+1)}>Sau</button>
            </nav>}
          </>
        )}
        </section>
      </div>

      {blockedEntry && <Modal isOpen onClose={()=>setBlockedEntry(null)} title="Hồ sơ khóa nhận mẫu" subtitle={blockedEntry.user.fullName} maxWidth="2xl" stickyHeader className="sample-blocked-detail">
        <section><h3>{"Lý do khóa"}</h3><p>{blockedEntry.sampleRequestsBlockReason || 'Chưa có lý do'}</p><time>{blockedEntry.sampleRequestsBlockedAt ? new Date(blockedEntry.sampleRequestsBlockedAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}) : 'Chưa ghi nhận thời gian'}</time></section>
        <div className="sample-blocked-products">{blockedEntry.user.sampleProductRequests?.length ? blockedEntry.user.sampleProductRequests.map((item:any)=>{const full=requests.find(request=>request.id===item.id);return <article key={item.id}><img src={getSafeProductImageUrl(full?.product?.imageUrl || item.product?.imageUrl)} onError={handleProductImageError} alt={item.product?.title || 'Sản phẩm'}/><div><strong>{item.product?.title || 'Sản phẩm mẫu'}</strong><span>#{item.id.slice(0,8).toUpperCase()} · {item.product?.store?.name || full?.product?.store?.name}</span><p>{"Hạn nộp"}: {item.deadlineAt ? new Date(item.deadlineAt).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}) : 'Chưa xác lập'}</p></div>{full && <button type="button" onClick={()=>{setBlockedEntry(null);setSelectedHistoryRequest(full);}}>{"Lịch sử"}</button>}</article>;}) : <p>{"Chưa có đơn mẫu liên kết"}</p>}</div>
      </Modal>}
      {deliveryRequest && <Modal isOpen onClose={() => setDeliveryRequest(null)} title="Giao nhận & cam kết" subtitle={deliveryRequest.product?.title || 'Hàng mẫu'} maxWidth="2xl" stickyHeader className="sample-delivery-modal">
        <section className="sample-delivery-recipient"><h3>Người nhận</h3><dl><dt>Họ tên</dt><dd>{deliveryRequest.recipientName || 'Chưa có thông tin'}</dd><dt>Điện thoại</dt><dd>{deliveryRequest.recipientPhone || 'Chưa có thông tin'}</dd><dt>Địa chỉ</dt><dd>{deliveryRequest.shippingAddress || 'Chưa cung cấp địa chỉ'}</dd></dl></section>
        <section className="sample-delivery-tracking"><h3>Vận đơn {deliveryRequest.carrier || ''}</h3><div><span>{deliveryRequest.trackingNumber || 'Chưa có vận đơn'}</span>{deliveryRequest.trackingNumber && <button type="button" onClick={() => copyToClipboard(deliveryRequest.trackingNumber,'mã vận đơn')}><Copy size={14}/>Sao chép</button>}</div></section>
        <section className="sample-delivery-channel"><h3>Kênh cam kết</h3>{deliveryRequest.socialChannelNameSnapshot || deliveryRequest.socialChannel?.channelName ? <><strong>{getPlatformBadge(deliveryRequest.socialPlatformSnapshot || deliveryRequest.socialChannel?.platformName).name} · {deliveryRequest.socialChannelNameSnapshot || deliveryRequest.socialChannel?.channelName}</strong><p>{Number(deliveryRequest.socialFollowerSnapshot ?? deliveryRequest.socialChannel?.followerCount ?? 0).toLocaleString('vi-VN')} người theo dõi</p></> : <p>Chưa có thông tin kênh</p>}</section>
        <div className="sample-delivery-dates">{[{label:'Ngày tạo',value:deliveryRequest.createdAt},{label:'Hạn nộp video',value:deliveryRequest.revisionDeadlineAt && ['REVISION_REQUIRED','OVERDUE'].includes(deliveryRequest.status) ? deliveryRequest.revisionDeadlineAt : deliveryRequest.deadlineAt}].map(({label,value})=><section key={label}><h3>{label}</h3>{value ? <><strong>{new Date(value).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})}</strong><p>{new Date(value).toLocaleTimeString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit'})}</p></> : <p>Chưa xác lập</p>}</section>)}</div>
      </Modal>}

      {/* RESOLUTION MODAL (GIA HẠN / MIỄN NGHĨA VỤ / GỬI BÙ) */}
      {resolution && (
        <div
          className="fixed inset-0 z-[100] grid place-items-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={submitResolution}
            className="sample-resolution-modal w-full max-w-lg space-y-4 rounded-2xl border border-[#EAE4D7] bg-white p-6 shadow-2xl text-left animate-in zoom-in-95 duration-150"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#EAE4D7]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FBF5EB] border border-[#EEDFC6] flex items-center justify-center shrink-0 text-[#B88E4F]">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[#1A1612] m-0">{resolutionTitle}</h2>
                  <p className="text-xs text-[#7D715E] mt-0.5 m-0">
                    {resolution.action === 'CANCEL_OBLIGATION' ? 'Quyết định được lưu vào nhật ký và thông báo cho CTV.' : 'Quyết định can thiệp sẽ được lưu vết kiểm toán.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResolution(null)}
                disabled={saving}
                aria-label="Đóng cửa sổ xử lý yêu cầu"
                className="p-1 rounded-lg text-[#7D715E] hover:bg-[#FAF8F5]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <dl className="sample-resolution-context">
              <div><dt>Sản phẩm</dt><dd>{resolution.request.product?.title || 'Chưa có thông tin'}</dd></div>
              <div><dt>CTV tiếp thị</dt><dd>{resolution.request.collaborator?.fullName}<small>{resolution.request.collaborator?.email}</small></dd></div>
              <div><dt>Cửa hàng</dt><dd>{resolution.request.product?.store?.name || 'Chưa có thông tin'}</dd></div>
            </dl>
            {(resolution.action === 'BLOCK_SAMPLE_REQUESTS' || resolution.action === 'DISMISS_REPORT') && <div className="sample-waiver-summary">
              <div><span>Yêu cầu mẫu</span><strong>#{resolution.request.id.slice(0, 8).toUpperCase()}</strong></div>
              <div><span>Trạng thái</span><strong>{STATUS_CONFIGS[resolution.request.status]?.label || resolution.request.status}</strong></div>
              {(resolution.request.revisionDeadlineAt || resolution.request.deadlineAt) && <div><span>Hạn video</span><strong>{new Date(resolution.request.revisionDeadlineAt || resolution.request.deadlineAt).toLocaleString('vi-VN', { timeZone:'Asia/Ho_Chi_Minh' })}</strong></div>}
              {getPendingSampleReport(resolution.request) && <p><span><strong>Báo cáo từ cửa hàng:</strong> {getPendingSampleReport(resolution.request)?.details?.reason}</span></p>}
              <p><ShieldAlert size={15} /><span>{resolution.action === 'BLOCK_SAMPLE_REQUESTS' ? 'CTV sẽ không thể xin hoặc được cấp mẫu mới trên toàn hệ thống. CTV vẫn được nộp video cho các yêu cầu hiện có. Chỉ Quản trị được mở khóa.' : 'Báo cáo được đóng và quyền nhận mẫu của CTV giữ nguyên. Lý do quyết định được gửi cho cửa hàng và CTV.'}</span></p>
            </div>}
            {resolution.action === 'CANCEL_OBLIGATION' && (
              <div className="sample-waiver-summary">
                <div><span>Yêu cầu mẫu</span><strong title={resolution.request.id}>#{resolution.request.id.slice(0, 8).toUpperCase()}</strong></div>
                <div><span>Trạng thái hiện tại</span><strong>{STATUS_CONFIGS[resolution.request.status]?.label || resolution.request.status}</strong></div>
                {(resolution.request.revisionDeadlineAt || resolution.request.deadlineAt) && <div><span>Hạn nộp hiện tại</span><strong>{new Date(resolution.request.status === 'REVISION_REQUIRED' ? resolution.request.revisionDeadlineAt || resolution.request.deadlineAt : resolution.request.deadlineAt || resolution.request.revisionDeadlineAt).toLocaleDateString('vi-VN', { timeZone:'Asia/Ho_Chi_Minh' })}</strong></div>}
                <p><ShieldCheck size={15} aria-hidden="true" /><span>Sau khi lưu, yêu cầu chuyển sang <strong>Đã hủy</strong> và CTV được miễn nộp video cho yêu cầu này.</span></p>
              </div>
            )}

            {resolution.action === 'EXTEND_DEADLINE' && (
              <div>
                <label className="block text-xs font-bold text-[#1A1612] mb-1">
                  Thời hạn nộp video mới <span className="text-[#DC2626]">*</span>
                </label>
                <DateTimePicker
                  compact
                  mode="date"
                  minDateTime={localDateAfter(1)}
                  value={deadlineDate}
                  onChange={setDeadlineDate}
                  required
                  popoverTitle="Chọn hạn nộp video"
                  inlinePopoverRef={deadlineCalendarRef}
                  className="sample-deadline-picker"
                />
                <div ref={deadlineCalendarRef} className="sample-deadline-calendar" />
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[#1A1612] mb-1">
                Căn cứ / Lý do can thiệp của Quản trị viên <span className="text-[#DC2626]">*</span>
              </label>
              <textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={500}
                required
                rows={3}
                className="w-full rounded-xl border border-[#EAE4D7] bg-[#FAF8F5] p-3 text-xs text-[#1A1612] outline-none focus:border-[#C59B58] transition resize-none font-medium"
                placeholder="Ghi nhận khiếu nại, thỏa thuận giữa hai bên hoặc bằng chứng bất khả kháng..."
              />
              <span className="sample-resolution-counter">{reason.length}/500 ký tự</span>
            </div>

            <div className="flex justify-end gap-2.5 pt-2 border-t border-[#EAE4D7]">
              <button
                type="button"
                onClick={() => setResolution(null)}
                disabled={saving}
                className="rounded-xl border border-[#EAE4D7] bg-white px-4 py-2 text-xs font-bold text-[#7D715E] hover:bg-[#FAF8F5] transition"
              >
                Hủy bỏ
              </button>
              <button
                type="submit"
                disabled={saving || !reason.trim()}
                className="rounded-xl bg-[#C59B58] hover:bg-[#B88E4F] px-5 py-2 text-xs font-bold text-[#231D15] disabled:opacity-50 transition shadow-xs flex items-center gap-1.5"
              >
                {saving ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang lưu...</span>
                  </>
                ) : (
                  <span>{resolution.action === 'BLOCK_SAMPLE_REQUESTS' ? 'Xác nhận khóa quyền nhận mẫu' : resolution.action === 'CANCEL_OBLIGATION' ? 'Xác nhận miễn nộp video' : 'Lưu quyết định'}</span>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* UNBLOCK CREATOR MODAL */}
      {unblockingCreator && (
        <div
          ref={unblockDialog.dialog}
          tabIndex={-1}
          aria-labelledby={unblockDialog.dialogId}
          className="fixed inset-0 z-[100] grid place-items-center bg-black/40 backdrop-blur-xs p-4 animate-in fade-in duration-150"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={submitUnblock}
            className="w-full max-w-md space-y-4 rounded-2xl border border-[#EAE4D7] bg-white p-6 shadow-2xl text-left animate-in zoom-in-95 duration-150"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#EAE4D7]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FBF5EB] border border-[#EEDFC6] flex items-center justify-center shrink-0 text-[#059669]">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 id={unblockDialog.dialogId} className="text-sm font-semibold text-[#1A1612] m-0">Mở khóa quyền nhận mẫu</h2>
                  <p className="text-xs text-[#7D715E] mt-0.5 m-0">KOL: {unblockingCreator.fullName}</p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setUnblockingCreator(null)}
                className="p-1 rounded-lg text-[#7D715E] hover:bg-[#FAF8F5]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-[#7D715E] leading-relaxed">
              Sau khi mở khóa, CTV sẽ được khôi phục quyền gửi yêu cầu xin sản phẩm mẫu tới các cửa hàng trực thuộc hệ thống SCANMS.
            </p>

            <div>
              <label className="block text-xs font-bold text-[#1A1612] mb-1">
                Lý do phê duyệt mở khóa <span className="text-[#DC2626]">*</span>
              </label>
              <textarea
                value={unblockReason}
                onChange={(e) => setUnblockReason(e.target.value)}
                maxLength={400}
                required
                rows={3}
                className="w-full rounded-xl border border-[#EAE4D7] bg-[#FAF8F5] p-3 text-xs text-[#1A1612] outline-none focus:border-[#C59B58] transition resize-none font-medium"
                placeholder="VD: CTV đã bổ sung video giải trình hợp lệ / Đã thanh toán bồi hoàn chi phí mẫu..."
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2 border-t border-[#EAE4D7]">
              <button
                type="button"
                onClick={() => setUnblockingCreator(null)}
                className="rounded-xl border border-[#EAE4D7] bg-white px-4 py-2 text-xs font-bold text-[#7D715E] hover:bg-[#FAF8F5] transition"
              >
                Hủy bỏ
              </button>
              <button
                type="submit"
                disabled={unblockSubmitting || !unblockReason.trim()}
                className="rounded-xl bg-[#C59B58] hover:bg-[#B88E4F] px-5 py-2 text-xs font-bold text-[#231D15] disabled:opacity-50 transition shadow-xs flex items-center gap-1.5"
              >
                {unblockSubmitting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Đang mở khóa...</span>
                  </>
                ) : (
                  <span>Xác nhận mở khóa</span>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {selectedHistoryRequest && <SampleHistoryDialog request={selectedHistoryRequest} onClose={() => setSelectedHistoryRequest(null)}/>}
    </div>
  );
}
