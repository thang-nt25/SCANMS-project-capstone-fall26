import { PartnerDossier } from '../../components/admin/PartnerDossier';
import { useState, useEffect, useRef } from 'react';
import { KycReviewHistoryDetail } from '../../components/admin/KycReviewHistoryDetail';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Download,
  Search,
  CheckCircle2,
  Eye,
  ShieldCheck,
  Clock,
  AlertCircle,
  FileText,
  ClipboardCheck,
  History,
} from 'lucide-react';
import { kycService, type KycReviewEvent } from '../../services/kyc.service';
import { DirectoryPager, DirectoryAvatar } from '../../components/admin/DirectoryControls';
import { ReviewPolicy } from '../../components/admin/ReviewPolicy';
import { authService } from '../../services/auth.service';
import { Settings, CalendarDays, ListFilter, Medal, CircleX, ArrowRight } from 'lucide-react';
import './kyc-workspace.css';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/Input';

import { CustomSelect } from '../../components/ui/CustomSelect';
import { useControlledTab } from '../../hooks/useControlledTab';

const kycSections = {
  review: {label:'Thẩm định hồ sơ', icon:ClipboardCheck},
  verified: {label:'Đối tác đã xác minh', icon:ShieldCheck},
  history: {label:'Lịch sử thẩm định', icon:History},
};
const kycTabs = ['review', 'verified', 'history'] as const;
type KycTab = (typeof kycTabs)[number];
type ReviewFilter = 'OPEN' | 'ALL' | 'PENDING_APPROVAL' | 'NEEDS_INFO' | 'REJECTED' | 'FOLLOW_UP';
const reviewHistoryKey = ['kyc-review-history'];

function readKycMetadata(value: unknown): Record<string, any> {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, any>;
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }
  return {};
}

function formatKycDate(value?: string | Date | null): string {
  if (!value) return 'Chưa có thông tin';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Chưa có thông tin'
    : date.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
}

function normalizeVietnameseName(str: string): string {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .trim()
    .toUpperCase();
}

const reviewResultLabels = {
  VERIFIED: 'Đã xác minh',
  NEEDS_INFO: 'Yêu cầu bổ sung',
  REJECTED: 'Đã từ chối',
};

function useReviewHistory(enabled: boolean) {
  const [search, setSearch] = useState('');
  const [resultFilter, setResultFilter] = useState('');
  const {
    data = [],
    isPending,
    isError,
    refetch,
  } = useQuery({
    enabled,
    queryKey: reviewHistoryKey,
    queryFn: kycService.getKolReviewHistory,
  });
  const searchTerm = normalizeVietnameseName(search);
  const results = data
    .filter(
      (event) =>
        (!resultFilter || event.status === resultFilter) &&
        [
          event.applicantName,
          event.reviewerName ?? '',
          reviewResultLabels[event.status],
          event.note ?? '',
        ].some((value) => normalizeVietnameseName(value).includes(searchTerm)),
    )
    .sort((a, b) => Date.parse(b.reviewedAt) - Date.parse(a.reviewedAt));
  return { search, setSearch, resultFilter, setResultFilter, results, isPending, isError, refetch };
}

function KycReviewHistory({ search, setSearch, resultFilter, setResultFilter, results, isPending, isError, refetch }: ReturnType<typeof useReviewHistory>) {
  const [selectedEvent, setSelectedEvent] = useState<KycReviewEvent | null>(null);
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(results.length / pageSize));
  const currentPage = Math.min(page, pageCount);

  return (
    <>
      <Card className="kyc-filter-toolbar kyc-history-toolbar grid grid-cols-1 items-center gap-3 rounded-xl border-[#EAE4D7] bg-white p-2.5 shadow-none sm:grid-cols-[minmax(0,1fr)_240px]">
        <div className="min-w-0">
          <Input
            aria-label="Tìm trong lịch sử thẩm định"
            placeholder="Tìm hồ sơ, người xử lý…"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            clearable
            onClear={() => {
              setSearch('');
              setPage(1);
            }}
            icon={<Search aria-hidden="true" className="size-4 text-[#7D715E]" />}
            className="h-11 rounded-lg border-[#EAE4D7] bg-white focus-within:border-[#C59B58] focus-within:ring-[#C59B58]/15 [&>button]:size-10"
          />
        </div>
        <div className="min-w-0">
          <label htmlFor="kyc-history-result-filter" className="sr-only">
            Kết quả thẩm định
          </label>
          <CustomSelect
            id="kyc-history-result-filter"
            value={resultFilter}
            onChange={(value) => {
              setResultFilter(value);
              setPage(1);
            }}
            placeholder="Tất cả kết quả"
            compact
            placement="bottom"
            options={Object.entries(reviewResultLabels).map(([value, label]) => ({ value, label }))}
          />
        </div>
      </Card>

      <Card className="kyc-history-panel overflow-hidden rounded-2xl border-[#EAE4D7] bg-white p-0 shadow-none">
        {isPending || isError || !results.length ? (
          <div
            className="flex flex-wrap items-center justify-center gap-2 px-4 py-10 text-center text-sm text-[#7D715E]"
            role={isError ? 'alert' : 'status'}
          >
            {isPending
              ? 'Đang tải lịch sử…'
              : isError
                ? 'Chưa tải được lịch sử thẩm định.'
                : 'Không có lượt thẩm định phù hợp.'}
            {isError && (
              <Button variant="outline" size="sm" onClick={() => void refetch()}>
                Thử lại
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto" role="region" aria-label="Lịch sử xử lý hồ sơ" tabIndex={0}>
            <table className="kyc-history-table w-full min-w-[880px] border-collapse text-left text-xs">
              <colgroup>
                {['22%', '16%', '18%', '17%', '19%', '8%'].map((width) => (
                  <col key={width} style={{ width }} />
                ))}
              </colgroup>
              <thead className="border-b border-[#EAE4D7] bg-[#FAF8F5] text-[#655A49]">
                <tr>
                  {[
                    'Hồ sơ đối tác',
                    'Kết quả',
                    'Người xử lý',
                    'Thời điểm',
                    'Lý do / ghi chú',
                    'Chi tiết',
                  ].map((label) => (
                    <th key={label} scope="col" className="px-4 py-3 font-semibold">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE4D7]">
                {results.slice((currentPage - 1) * pageSize, currentPage * pageSize).map((event) => (
                  <tr key={event.id}>
                    <td className="px-4 py-3">
                      <div className="kyc-history-person">
                        <span aria-hidden="true">
                          {event.applicantName
                            .trim()
                            .split(/\s+/)
                            .slice(-2)
                            .map((part) => part[0])
                            .join('')}
                        </span>
                        <strong>{event.applicantName}</strong>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="kyc-history-result" data-result={event.status}>
                        {event.status === 'VERIFIED' ? <CheckCircle2 size={13} /> : <AlertCircle size={13} />}{' '}
                        {reviewResultLabels[event.status]}
                      </span>
                    </td>
                    <td className="px-4 py-3">{event.reviewerName ?? 'Chưa ghi nhận'}</td>
                    <td className="px-4 py-3 tabular-nums">
                      <time className="kyc-history-time" dateTime={event.reviewedAt}>
                        <span>
                          {new Date(event.reviewedAt).toLocaleDateString('vi-VN', {
                            timeZone: 'Asia/Ho_Chi_Minh',
                          })}
                        </span>
                        <small>
                          {new Date(event.reviewedAt).toLocaleTimeString('vi-VN', {
                            timeZone: 'Asia/Ho_Chi_Minh',
                          })}
                        </small>
                      </time>
                    </td>
                    <td className="px-4 py-3">
                      <span className="kyc-history-note" title={event.note || undefined}>
                        {event.note?.trim() || 'Không có ghi chú'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        className="kyc-history-open"
                        aria-label={`Xem lượt thẩm định của ${event.applicantName}`}
                        onClick={() => setSelectedEvent(event)}
                      >
                        <Eye size={16} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!isError && !isPending && (
          <div className="kyc-history-pagination flex flex-wrap items-center justify-end gap-3 border-t border-[#EAE4D7] px-4 py-3 text-xs">
            <span>
              {results.length
                ? `${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, results.length)}`
                : '0'}{' '}
              / {results.length} lượt thẩm định
            </span>
            <span>
              Trang {currentPage} / {pageCount}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage === 1}
              onClick={() => setPage(currentPage - 1)}
            >
              Trang trước
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={currentPage === pageCount}
              onClick={() => setPage(currentPage + 1)}
            >
              Trang sau
            </Button>
          </div>
        )}
        {selectedEvent && (
          <KycReviewHistoryDetail
            key={selectedEvent.id}
            event={selectedEvent}
            onClose={() => setSelectedEvent(null)}
          />
        )}
      </Card>
    </>
  );
}

export default function KycApprovalPage() {
  const [searchParams] = useSearchParams();
  const requestedUser = searchParams.get('userId');
  const requestedSection = searchParams.get('section');
  const openedTarget = useRef('');
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const { activeTab, setActiveTab } = useControlledTab({
    defaultTab: 'review' as KycTab,
    validTabs: kycTabs,
  });
  const TitleIcon = kycSections[activeTab].icon;
  const [filterStatus, setFilterStatus] = useState<ReviewFilter>('PENDING_APPROVAL');
  const [policyOpen, setPolicyOpen] = useState(false);
  const [month, setMonth] = useState('');
  const [page, setPage] = useState(1);
  const admin = authService.getCurrentUser()?.role === 'SYSTEM_ADMIN';
  useEffect(() => setPage(1), [month, search, activeTab, filterStatus]);
  const metrics = [
    ['PENDING_APPROVAL', 'Chờ thẩm định', 'Hồ sơ cần duyệt', ClipboardCheck],
    ['VERIFIED', 'Đã xác minh', 'Đối tác đã xác minh', ShieldCheck],
    ['REJECTED', 'Đã từ chối', 'Hồ sơ bị từ chối', CircleX],
    ['NEEDS_INFO', 'Cần bổ sung', 'Hồ sơ thiếu thông tin', FileText],
  ] as const;
  const selectTab = (tab: KycTab, filter: ReviewFilter = 'PENDING_APPROVAL') => {
    setActiveTab(tab);
    setFilterStatus(filter);
    setSearch('');
  };

  // Inspect modal
  const [inspectProfile, setInspectProfile] = useState<any | null>(null);
  const [toastMsg, setToastMsg] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // TanStack Query: Caching danh sách hồ sơ nâng cấp
  const {
    data: applicationsData,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['upgrade-applications'],
    queryFn: async () => {
      const res = await kycService.getUpgradeApplications();
      return res || { kolApplications: [], shopApplications: [] };
    },
    refetchInterval: 30000,
  });

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    setToastMsg({ text, type });
    setTimeout(() => setToastMsg(null), 3500);
  };

  // Mutation: Duyệt/Bổ sung/Từ chối KOL
  const reviewKolMutation = useMutation({
    mutationFn: async ({
      profileId,
      status,
      reason,
      items,
      channelRubric,
    }: {
      profileId: string;
      status: 'VERIFIED' | 'NEEDS_INFO' | 'REJECTED';
      reason?: string;
      items?: string[];
      channelRubric?: {
        ownerAndFollowerMatched: boolean;
        avgViews?: number;
        engagementTier: 'HIGH' | 'HEALTHY' | 'LOW' | 'UNKNOWN';
        growthClean: boolean;
      };
    }) => {
      return kycService.reviewKolApplication(profileId, status, reason, items, channelRubric);
    },
    onSuccess: (_, { status }) => {
      queryClient.invalidateQueries({ queryKey: ['upgrade-applications'] });
      queryClient.invalidateQueries({ queryKey: reviewHistoryKey });
      showToast(
        status === 'VERIFIED'
          ? 'Đã phê duyệt hồ sơ đối tác.'
          : status === 'NEEDS_INFO'
            ? 'Đã gửi yêu cầu bổ sung thông tin và mở khóa hồ sơ cho đối tác cập nhật.'
            : 'Đã từ chối hồ sơ đối tác.',
      );
      setInspectProfile(null);
    },
    onError: (err: any) => {
      showToast(err.message || 'Thao tác phê duyệt thất bại', 'error');
    },
  });

  // Chuẩn hóa danh sách KOL
  const rawKols = applicationsData?.kolApplications || [];
  const displayKols = rawKols.map((p: any) => {
    const rawKyc = p.kycStatus || 'UNVERIFIED';
    const socialLinks = readKycMetadata(p.socialLinksJson);
    const isVerified = rawKyc === 'VERIFIED';
    const isRejected = rawKyc === 'REJECTED';
    const isNeedsInfo =
      !isVerified &&
      !isRejected &&
      (socialLinks.needsInfo === true || socialLinks.reviewStatus === 'NEEDS_INFO');
    const fullName = p.fullName || p.user?.fullName || 'Đối tác Tiếp thị';
    const socialChannels = p.user?.socialChannels || [];
    const primaryChannel = socialChannels.find((channel: any) => channel.isPrimary) || socialChannels[0];
    const frontCardUrl = socialLinks.frontCardUrl || null;
    const backCardUrl = socialLinks.backCardUrl || null;
    const channelUrl = socialLinks.channelUrl || primaryChannel?.channelUrl || null;
    const channelName = socialLinks.channelName || primaryChannel?.channelName;
    const reportedFollowers = socialLinks.followerCount ?? primaryChannel?.followerCount;

    const idCard = p.idCardNumber?.trim() || '';
    const idCardPattern = p.user?.role === 'CUSTOMER' ? /^\d{12}$/ : /^\d{9,12}$/;
    const idCardCheck = !idCard ? 'missing' : idCardPattern.test(idCard) ? 'valid' : 'invalid';
    const bankName = p.bankName?.trim() || '';
    const accountNumber = p.bankAccountNumber?.trim() || '';
    const accountHolder = (p.bankAccountName || '').trim();
    const profileName = normalizeVietnameseName(p.fullName?.trim() || p.user?.fullName || '');
    const holderName = normalizeVietnameseName(accountHolder);
    const bankCheck =
      !bankName || !accountNumber || !holderName
        ? 'missing'
        : !profileName
          ? 'unchecked'
          : profileName === holderName
            ? 'matched'
            : 'mismatch';
    const bankCheckLabel = {
      missing: 'Thiếu thông tin ngân hàng',
      unchecked: 'Chưa đối chiếu tên',
      matched: 'Khớp tên chủ tài khoản',
      mismatch: 'Tên chủ tài khoản lệch',
    }[bankCheck];
    const bankCheckTone =
      bankCheck === 'mismatch'
        ? 'border-rose-200 bg-rose-50 text-[#B91C1C]'
        : bankCheck === 'matched'
          ? 'border-[#EEDFC6] bg-[#FBF5EB] text-[#795A2D]'
          : 'border-[#EAE4D7] bg-[#FAF8F5] text-[#655A49]';

    const missingRequiredFields = [
      !idCard && 'Số CCCD',
      !frontCardUrl && 'Ảnh CCCD mặt trước',
      !backCardUrl && 'Ảnh CCCD mặt sau',
      !bankName && 'Ngân hàng thụ hưởng',
      !accountNumber && 'Số tài khoản',
      !accountHolder && 'Tên chủ tài khoản',
      !channelUrl && 'Đường dẫn kênh nội dung',
    ].filter(Boolean);
    const suggestedReviewItems = [
      idCardCheck !== 'valid' && 'Số CCCD',
      !frontCardUrl && 'Ảnh CCCD mặt trước',
      !backCardUrl && 'Ảnh CCCD mặt sau',
      !channelName && 'Tên kênh chính',
      !channelUrl && 'Liên kết kênh chính',
      (reportedFollowers == null ||
        (!socialLinks.reviewPolicy?.age && p.user?.role === 'CUSTOMER' && Number(reportedFollowers) <= 0)) &&
        'Số người theo dõi',
      (!socialLinks.reviewPolicy?.age || socialLinks.reviewPolicy.proof) &&
        !socialLinks.channelProofUrl &&
        'Ảnh quản trị kênh',
    ].filter(Boolean);

    return {
      id: p.id,
      rules: socialLinks.reviewPolicy,
      birthDate: socialLinks.birthDate,
      submitted: socialLinks.submittedAt || p.createdAt,
      deadline:
        isVerified || isRejected
          ? null
          : isNeedsInfo
            ? socialLinks.reviewPolicy?.supplementDays &&
              Date.parse(socialLinks.reviewedAt) + socialLinks.reviewPolicy.supplementDays * 86400000
            : socialLinks.reviewPolicy?.hours &&
              Date.parse(socialLinks.submittedAt) + socialLinks.reviewPolicy.hours * 3600000,
      userId: p.userId,
      fullName,
      avatarUrl: p.user?.avatarUrl || p.avatarUrl || null,
      email: p.user?.email || 'Chưa cung cấp',
      phone: p.user?.phoneNumber?.trim() || '',
      role: p.user?.role || 'CUSTOMER',
      kycStatus: rawKyc,
      reviewStatus: isVerified
        ? 'VERIFIED'
        : isRejected
          ? 'REJECTED'
          : isNeedsInfo
            ? 'NEEDS_INFO'
            : 'PENDING_APPROVAL',
      isNeedsInfo,
      rejectionReason: socialLinks.rejectionReason || null,
      kycLabel: isVerified
        ? 'Đã xác minh'
        : isRejected
          ? 'Đã từ chối'
          : isNeedsInfo
            ? 'Cần bổ sung'
            : 'Chờ thẩm định',
      tierName: p.tier?.name || 'Hạng Đồng (Bronze)',

      createdAt: formatKycDate(socialLinks.submittedAt || p.updatedAt || p.createdAt),
      status: isVerified ? 'active' : isRejected ? 'rejected' : isNeedsInfo ? 'needs_info' : 'pending',
      avatar: fullName[0]?.toUpperCase() || 'K',
      avatarBg: isVerified
        ? 'bg-[#FBF5EB] text-[#B88E4F] border border-[#EEDFC6]'
        : isRejected
          ? 'bg-rose-100 text-rose-800'
          : 'bg-[#F3EFE6] text-[#7D715E]',
      idCardNumber: idCard || 'Chưa cung cấp',
      idCardCheck,
      taxCode: p.taxCode || 'Chưa khai báo',
      bankName: bankName || 'Chưa cung cấp',
      accountNumber: accountNumber || 'Chưa cung cấp',
      accountHolder: accountHolder || 'Chưa cung cấp',
      bankCheck,
      bankCheckLabel,
      reviewedAt: socialLinks.reviewedAt || socialLinks.verifiedAt,
      tierBonus: p.tier?.extraBonusPercentage,
      bankCheckTone,
      bio: p.bio || '',
      frontCardUrl,
      backCardUrl,
      channelProofUrl: socialLinks.channelProofUrl || null,
      channelPlatform: socialLinks.platform || primaryChannel?.platformName || 'TIKTOK',
      channelName: socialLinks.channelName || primaryChannel?.channelName || 'Kênh đối tác',
      channelUrl,
      followerCount: socialLinks.followerCount ?? primaryChannel?.followerCount ?? p.totalFollowers ?? 0,
      socialChannels,
      missingRequiredFields,
      suggestedReviewItems,
      channelsList:
        socialLinks.channels && socialLinks.channels.length > 0
          ? socialLinks.channels
          : socialChannels.length > 0
            ? socialChannels.map((c: any) => ({
                platform: c.platformName || c.platform,
                channelName: c.channelName,
                channelUrl: c.channelUrl,
                followerCount: c.followerCount,
                channelProofUrl: c === primaryChannel ? socialLinks.channelProofUrl : undefined,
                isPrimary: c.isPrimary,
                isVerified: c.isVerified,
              }))
            : channelUrl
              ? [
                  {
                    platform: socialLinks.platform || 'TIKTOK',
                    channelName: socialLinks.channelName || '',
                    channelUrl,
                    followerCount: socialLinks.followerCount || p.totalFollowers || 0,
                    channelProofUrl: socialLinks.channelProofUrl,
                    isPrimary: true,
                    isVerified: isVerified,
                  },
                ]
              : [],
      specialtyCategories: socialLinks.specialtyCategories || [],
      contentStyles: socialLinks.contentStyles || [],
    };
  });

  const dossierSearch = normalizeVietnameseName(search);
  const monthKey = (u: any) =>
    u.submitted
      ? new Date(u.submitted).toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).slice(0, 7)
      : '';
  const months = Array.from(new Set<string>(displayKols.map(monthKey)))
    .filter(Boolean)
    .sort()
    .reverse();
  const inPeriod = displayKols.filter((u: any) => !month || monthKey(u) === month);
  const filteredKols = inPeriod.filter((u: any) => {
    const matchSearch = [u.fullName, u.email, u.phone, u.idCardNumber, u.channelName].some((value) =>
      normalizeVietnameseName(value || '').includes(dossierSearch),
    );
    const matchStatus =
      activeTab === 'verified'
        ? u.reviewStatus === 'VERIFIED'
        : filterStatus === 'OPEN'
          ? u.kycStatus === 'UNVERIFIED'
          : filterStatus === 'FOLLOW_UP'
            ? u.isNeedsInfo || u.reviewStatus === 'REJECTED'
            : filterStatus === 'ALL' || u.reviewStatus === filterStatus;
    return matchSearch && matchStatus;
  });

  const pages = Math.ceil(filteredKols.length / 10);
  const current = Math.min(page, Math.max(1, pages));
  const pendingCount = displayKols.filter((u: any) => u.reviewStatus === 'PENDING_APPROVAL').length;
  const verifiedCount = displayKols.filter((u: any) => u.kycStatus === 'VERIFIED').length;
  useEffect(() => {
    const targetKey = `${requestedUser}:${requestedSection}`;
    if (!requestedUser || !applicationsData || openedTarget.current === targetKey) return;
    const target = displayKols.find((profile: any) => profile.userId === requestedUser);
    if (!target) return;
    openedTarget.current = targetKey;
    setFilterStatus('ALL');
    setInspectProfile(target);
  }, [applicationsData, requestedUser, requestedSection]);
  const history = useReviewHistory(activeTab === 'history');
  const [exporting, setExporting] = useState(false);
  const isHistory = activeTab === 'history';
  const canExport = isHistory
    ? !history.isError && history.results.length > 0
    : !isError && filteredKols.length > 0;

  const handleExport = async () => {
    if (!canExport || exporting) return;
    setExporting(true);
    try {
      const { exportKyc } = await import('./kyc-export');
      if (isHistory) {
        await exportKyc({ type: 'history', rows: history.results, labels: reviewResultLabels });
      } else {
        await exportKyc({ type: 'verified', rows: filteredKols });
      }
      showToast('Đã tạo báo cáo Excel.');
    } catch {
      showToast('Không thể xuất báo cáo. Vui lòng thử lại.', 'error');
    } finally {
      setExporting(false);
    }
  };


  return (
    <div className="w-full min-w-0 pb-8 flex flex-col gap-3 text-left">
      {/* Toast thông báo */}
      {toastMsg && (
        <div
          className={`fixed top-5 right-5 z-[120] px-4 py-3 rounded-xl shadow-xl text-xs font-semibold flex items-center gap-2 border transition-all ${
            toastMsg.type === 'error'
              ? 'bg-rose-50 text-rose-700 border-rose-200'
              : 'bg-[#FBF5EB] text-[#8F682E] border-[#EEDFC6]'
          }`}
        >
          {toastMsg.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-[#B88E4F] shrink-0" />
          )}
          <span>{toastMsg.text}</span>
        </div>
      )}

      <section className="kr-panel">
        <div className="kr-bar">
          <h1>
            <TitleIcon size={22} />
            {kycSections[activeTab].label}
          </h1>
          <div className="kr-actions">
            <button onClick={() => setPolicyOpen(true)}>
              <Settings size={16} />
              {admin ? 'Cấu hình xét duyệt' : 'Tiêu chí xét duyệt'}
            </button>
            {activeTab !== 'review' && (
              <button className="kr-primary" disabled={!canExport || exporting} onClick={handleExport}>
                <Download size={16} />
                {exporting ? 'Đang xuất…' : 'Xuất báo cáo'}
              </button>
            )}
          </div>
        </div>
        <div role="tablist" aria-label="Hồ sơ đối tác" className="kr-tabs">
          {kycTabs.map((tab, i) => {
            const Icon = kycSections[tab].icon;
            return (
              <button role="tab" key={tab} aria-selected={activeTab === tab} onClick={() => selectTab(tab)}>
                <Icon size={17} />
                {kycSections[tab].label}
                {i < 2 && <small>{applicationsData ? [pendingCount, verifiedCount][i] : '—'}</small>}
              </button>
            );
          })}
        </div>
      </section>
      {policyOpen && <ReviewPolicy admin={admin} close={() => setPolicyOpen(false)} />}
      {activeTab === 'history' ? (
        <KycReviewHistory {...history} />
      ) : (
        <>
          <div className="kr-grid">
            {metrics.map(([key, title, caption, Icon]) => (
              <button
                key={key}
                aria-pressed={activeTab === 'verified' ? key === 'VERIFIED' : filterStatus === key}
                onClick={() => (key === 'VERIFIED' ? selectTab('verified') : selectTab('review', key))}
              >
                <Icon size={20} />
                {title}
                <strong>
                  {applicationsData ? inPeriod.filter((u: any) => u.reviewStatus === key).length : '—'}
                </strong>
                <small>{caption}</small>
              </button>
            ))}
          </div>
          <section className="kr-panel">
            <div className="kr-bar kr-search">
              <h2>Danh sách hồ sơ</h2>
              <label>
                <Search size={17} />
                <input
                  aria-label="Tìm hồ sơ"
                  placeholder="Tìm tên, email, điện thoại…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>
              <label>
                <CalendarDays size={16} />
                <select aria-label="Tháng nộp" value={month} onChange={(e) => setMonth(e.target.value)}>
                  <option value="">Tất cả thời gian</option>
                  {months.map((m) => (
                    <option key={m} value={m}>
                      Tháng {m.slice(5)}/{m.slice(0, 4)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <ListFilter size={16} />
                <select
                  aria-label="Trạng thái"
                  value={activeTab === 'verified' ? 'VERIFIED' : filterStatus}
                  onChange={(e) => {
                    const value = e.target.value;
                    setActiveTab(value === 'VERIFIED' ? 'verified' : 'review');
                    setFilterStatus(value === 'VERIFIED' ? 'ALL' : (value as ReviewFilter));
                  }}
                >
                  <option value="ALL">Tất cả trạng thái</option>
                  {metrics.map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="overflow-x-auto">
              <table className="kr-table">
                <thead>
                  <tr>
                    {[
                      'Đối tác',
                      'Thông tin liên hệ',
                      'Kênh truyền thông',
                      'Hạng dự kiến',
                      'Trạng thái',
                      'Thao tác',
                    ].map((label, i) => (
                      <th key={label} style={{ width: [20, 23, 17, 13, 14, 13][i] + '%' }}>
                        {i === 3 && activeTab === 'verified' ? 'Hạng hiện tại' : label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {!filteredKols.length && (
                    <tr>
                      <td colSpan={6}>
                        {isError ? (
                          <button onClick={() => refetch()}>Không tải được hồ sơ · Thử lại</button>
                        ) : !applicationsData ? (
                          'Đang tải…'
                        ) : (
                          'Không có hồ sơ phù hợp.'
                        )}
                      </td>
                    </tr>
                  )}
                  {filteredKols.slice((current - 1) * 10, current * 10).map((u: any) => {
                    const Icon =
                      u.status === 'active'
                        ? CheckCircle2
                        : u.status === 'rejected'
                          ? CircleX
                          : u.isNeedsInfo
                            ? FileText
                            : Clock;
                    return (
                      <tr key={u.id}>
                        <td>
                          <div className="flex items-center gap-2.5">
                            <DirectoryAvatar name={u.fullName} url={u.avatarUrl} />
                            <div className="min-w-0">
                              <b title={u.fullName}>{u.fullName}</b>
                              <small>
                                {u.submitted
                                  ? new Date(u.submitted).toLocaleDateString('vi-VN', {
                                      timeZone: 'Asia/Ho_Chi_Minh',
                                    })
                                  : '—'}
                              </small>
                            </div>
                          </div>
                        </td>
                        <td>
                          <p title={u.email}>{u.email}</p>
                          <small>{u.phone || 'Chưa có số điện thoại'}</small>
                        </td>
                        <td>
                          <b>{u.channelUrl ? u.channelPlatform : 'Chưa có kênh'}</b>
                          <small>{Number(u.followerCount).toLocaleString('vi-VN')} người theo dõi</small>
                        </td>
                        <td>
                          <span>
                            <Medal size={15} />
                            {u.tierName.split(' (')[0].replace('Hạng ', '')}
                          </span>
                        </td>
                        <td>
                          <span data-state={u.status}>
                            <Icon size={14} />
                            {u.kycLabel}
                          </span>
                          {u.deadline && (
                            <small className={u.deadline < Date.now() ? 'text-red-600!' : ''}>
                              {u.deadline < Date.now() ? 'Quá hạn' : 'Hạn'} ·{' '}
                              {new Date(u.deadline).toLocaleDateString('vi-VN', {
                                timeZone: 'Asia/Ho_Chi_Minh',
                              })}
                            </small>
                          )}
                        </td>
                        <td>
                          <button
                            onClick={() => {
                              setInspectProfile(u);
                            }}
                          >
                            {u.status === 'pending'
                              ? 'Thẩm định'
                              : u.status === 'rejected'
                                ? 'Xem lý do'
                                : 'Xem hồ sơ'}
                            <ArrowRight size={14} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <DirectoryPager page={current} pages={pages} onChange={setPage} />
          </section>
        </>
      )}

      {inspectProfile && (
        <PartnerDossier
          key={inspectProfile.id}
          profile={displayKols.find((item: any) => item.id === inspectProfile.id) ?? inspectProfile}
          initialSection={requestedUser === inspectProfile.userId ? requestedSection : null}
          busy={reviewKolMutation.isPending}
          onClose={() => setInspectProfile(null)}
          onReview={(status, reason, items, channelRubric) =>
            reviewKolMutation.mutate({ profileId: inspectProfile.id, status, reason, items, channelRubric })
          }
        />
      )}
    </div>
  );
}
