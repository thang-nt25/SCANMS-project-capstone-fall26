import { menuReads } from './customer-menu-reads';
import {ApplicantPolicy,useApplicantPolicy} from '../../components/admin/ApplicantPolicy';
import { PartnerSubmitConfirmation } from './PartnerSubmitConfirmation';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Clock3,
  CheckCircle2,
  CircleAlert,
} from 'lucide-react';
import {
  kycService,
  type UpgradeStatusResponse,
  type ApplyKolData,
} from '../../services/kyc.service';
import { authService } from '../../services/auth.service';
import { kolUpgradeDraftKey } from '../../utils/kol-upgrade-draft';
import { toast } from '../../utils/toast';
import { KolUpgradeForm } from './PartnerUpgradeForms';

const createEmptyKolForm = (): ApplyKolData => ({
  platform: 'TIKTOK',
  channelName: '',
  channelUrl: '',
  followerCount: '' as unknown as number,
  channelProofUrl: '',
  idCardNumber: '',
  taxCode: '',
  bankName: '',
  bankAccountNumber: '',
  bankAccountName: '',
  bio: '',
  frontCardUrl: '',
  backCardUrl: '',
  channels: [
    {
      platform: 'TIKTOK',
      channelName: '',
      channelUrl: '',
      followerCount: '' as unknown as number,
      channelProofUrl: '',
      isPrimary: true,
    },
  ],
  specialtyCategories: [],
});

export function ApplicationBadge({ status }: { status?: string | null }) {
  const verified = status === 'VERIFIED';
  const rejected = status === 'REJECTED';
  const needsInfo = status === 'NEEDS_INFO';
  const empty = !status || status === 'DRAFT';
  const Icon = verified ? CheckCircle2 : rejected || needsInfo ? CircleAlert : Clock3;
  const label = verified
    ? 'Đã xác minh'
    : rejected
      ? 'Bị từ chối'
      : needsInfo
        ? 'Cần bổ sung'
        : status === 'DRAFT'
          ? 'Bản nháp'
          : status
            ? 'Chờ xét duyệt'
            : 'Chưa đăng ký';
  return (
    <span
      className={`inline-flex items-center gap-1.5 border rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${
        empty
          ? 'bg-[#FAF8F5] border-[#EAE4D7] text-[#7D715E]'
          : rejected
            ? 'bg-white border-[#F5D8D4] text-[#DC2626]'
            : needsInfo
              ? 'bg-[#FBF5EB] border-[#F5D09B] text-[#D97706]'
              : verified
                ? 'bg-[#FBF5EB] border-[#EEDFC6] text-[#059669]'
                : 'bg-[#FBF5EB] border-[#EEDFC6] text-[#8F682E]'
      }`}
    >
      <Icon size={13} />
      {label}
    </span>
  );
}

export const PartnerUpgradeTab: React.FC = () => {
  const navigate = useNavigate();
  const [statusData, setStatusData] = useState<UpgradeStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const policy=useApplicantPolicy();
  const [birthDate,setBirthDate]=useState('');
  const [kolForm, setKolForm] = useState(createEmptyKolForm);
  const mounted = useRef(false);
  const statusRequest = useRef(false);
  const previousStatus = useRef<string | null>(null);

  const loadStatus = useCallback(async (background = false) => {
    if (statusRequest.current) return;
    statusRequest.current = true;
    if (!background) { setLoading(true); setLoadError(false); }
    try {
      const data = await (background ? kycService.getMyUpgradeStatus(true) : menuReads.upgrade());
      if (!mounted.current) return;
      const nextStatus = data?.kolApplication?.status === 'VERIFIED'
        ? 'VERIFIED' : data?.kolApplication?.reviewStatus || data?.kolApplication?.status || '';
      if (background && previousStatus.current === nextStatus) return;
      previousStatus.current = nextStatus;
      setStatusData(data);
      if (nextStatus === 'VERIFIED') {
        void authService.getMe().catch(() => undefined);
      }
      const app = data?.kolApplication;
      if (app) {
        const meta =
          app.socialLinksJson && typeof app.socialLinksJson === 'object'
            ? app.socialLinksJson
            : {};
        const channelsFromMeta = Array.isArray(meta.channels) && meta.channels.length > 0
          ? meta.channels
          : Array.isArray(app.channels) && app.channels.length > 0
            ? app.channels.map((ch: any) => ({
                platform: ch.platformName || ch.platform || 'TIKTOK',
                channelName: ch.channelName || '',
                channelUrl: ch.channelUrl || '',
                followerCount: Number(ch.followerCount) || 0,
                channelProofUrl: meta.channelProofUrl || '',
                isPrimary: Boolean(ch.isPrimary),
              }))
            : null;
        if(meta.birthDate)setBirthDate(prev=>prev||meta.birthDate);
        const primaryCh = channelsFromMeta?.[0];
        setKolForm((prev) => ({
          ...prev,
          platform: (primaryCh?.platform || meta.platform || prev.platform) as any,
          channelName: primaryCh?.channelName || meta.channelName || prev.channelName,
          channelUrl: primaryCh?.channelUrl || meta.channelUrl || prev.channelUrl,
          followerCount:
            primaryCh?.followerCount ??
            meta.followerCount ??
            (app.totalFollowers > 0 ? app.totalFollowers : prev.followerCount),
          channelProofUrl: primaryCh?.channelProofUrl || meta.channelProofUrl || prev.channelProofUrl,
          channels: channelsFromMeta || prev.channels,
          specialtyCategories: Array.isArray(meta.specialtyCategories)
            ? meta.specialtyCategories
            : prev.specialtyCategories,
          bio: app.bio ?? prev.bio,
          idCardNumber: app.idCardNumber ?? prev.idCardNumber,
          taxCode: app.taxCode ?? prev.taxCode,
          frontCardUrl: meta.frontCardUrl ?? prev.frontCardUrl,
          backCardUrl: meta.backCardUrl ?? prev.backCardUrl,
          bankName: app.bankName ?? prev.bankName,
          bankAccountNumber: app.bankAccountNumber ?? prev.bankAccountNumber,
          bankAccountName: app.bankAccountName ?? prev.bankAccountName,
        }));
      }
    } catch (err: any) {
      console.error('Failed to load upgrade status:', err);
      if (mounted.current && !background) setLoadError(true);
    } finally {
      statusRequest.current = false;
      if (mounted.current && !background) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void loadStatus();
    return () => { mounted.current = false; };
  }, [loadStatus]);

  const application = statusData?.kolApplication;
  const awaitingReview = Boolean(application && application.status !== 'VERIFIED');
  useEffect(() => {
    if (!awaitingReview) return;
    const refresh = () => { if (document.visibilityState !== 'hidden') void loadStatus(true); };
    const timer = window.setInterval(refresh, 3000);
    refresh();
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('scanms_notification_received', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', refresh);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('scanms_notification_received', refresh);
    };
  }, [awaitingReview, loadStatus]);

  const handleKolSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const primaryChannel = kolForm.channels?.[0];
    const platform = primaryChannel?.platform || kolForm.platform;
    const channelName = primaryChannel?.channelName || kolForm.channelName;
    const channelUrl = primaryChannel?.channelUrl || kolForm.channelUrl;

    const rules=policy.data;
    if(rules?.age && (!birthDate || (kolForm.channels?.length??0)<rules.channels ||
      (kolForm.channels??[]).reduce((sum,c)=>sum+Number(c.followerCount||0),0)<rules.followers)){
      toast.error('Kiểm tra ngày sinh, số kênh và tổng lượt theo dõi theo điều kiện đăng ký.');
      return;
    }
    if(rules?.bank&&!kolForm.bankName?.trim()){toast.error('Vui lòng cung cấp tài khoản ngân hàng.');return;}
    if (!platform) {
      toast.error('Vui lòng chọn nền tảng mạng xã hội chính');
      return;
    }
    if (!channelName?.trim()) {
      toast.error('Vui lòng nhập tên kênh mạng xã hội chính');
      return;
    }
    if (!channelUrl?.trim()) {
      toast.error('Vui lòng nhập liên kết kênh mạng xã hội');
      return;
    }
    if (!kolForm.idCardNumber?.trim() || kolForm.idCardNumber.length < 9) {
      toast.error('Vui lòng nhập số CCCD/CMND hợp lệ (9 - 12 chữ số)');
      return;
    }
    if (!kolForm.frontCardUrl?.trim() || !kolForm.backCardUrl?.trim()) {
      toast.error('Vui lòng tải lên ảnh CCCD mặt trước và mặt sau');
      return;
    }

    // Tài khoản ngân hàng là tùy chọn lúc đăng ký (có thể bổ sung khi rút tiền)
    const hasAnyBank = Boolean(
      kolForm.bankName?.trim() ||
      kolForm.bankAccountNumber?.trim() ||
      kolForm.bankAccountName?.trim()
    );
    if (hasAnyBank) {
      if (!kolForm.bankName?.trim()) {
        toast.error('Vui lòng chọn tên ngân hàng thụ hưởng');
        return;
      }
      if (!kolForm.bankAccountNumber?.trim() || !kolForm.bankAccountName?.trim()) {
        toast.error('Vui lòng nhập đầy đủ số tài khoản và tên chủ tài khoản ngân hàng');
        return;
      }
    }

    setShowConfirmModal(true);
  };

  const executeKolSubmit = async () => {
    const primaryChannel = kolForm.channels?.[0];
    const platform = primaryChannel?.platform || kolForm.platform;
    const channelUrl = primaryChannel?.channelUrl || kolForm.channelUrl;
    const channelName = primaryChannel?.channelName || kolForm.channelName;
    const followerCount = primaryChannel?.followerCount !== undefined ? primaryChannel.followerCount : kolForm.followerCount;
    const channelProofUrl = primaryChannel?.channelProofUrl || kolForm.channelProofUrl;

    setSubmitting(true);
    try {
      const payload: ApplyKolData = {
        ...kolForm,
        ...(policy.data?.age?{birthDate}:{}),
        platform,
        channelUrl,
        channelName,
        followerCount: Number(followerCount) || 0,
        channelProofUrl,
        channels: (kolForm.channels && kolForm.channels.length > 0)
          ? kolForm.channels.map((ch, idx) => ({
              platform: (ch.platform as any) || 'TIKTOK',
              channelName: (ch.channelName || channelName || '').trim(),
              channelUrl: (ch.channelUrl || '').trim(),
              followerCount: Number(ch.followerCount) || 0,
              ...(ch.channelProofUrl ? { channelProofUrl: ch.channelProofUrl } : {}),
              isPrimary: ch.isPrimary ?? idx === 0,
            }))
          : [
              {
                platform: (platform as any) || 'TIKTOK',
                channelName: (channelName || '').trim(),
                channelUrl: (channelUrl || '').trim(),
                followerCount: Number(followerCount) || 0,
                channelProofUrl: channelProofUrl || undefined,
                isPrimary: true,
              },
            ],
        specialtyCategories: kolForm.specialtyCategories?.length ? kolForm.specialtyCategories : undefined,
      };

      const res = await kycService.applyKolUpgrade(payload);
      const draftKey = kolUpgradeDraftKey(authService.getCurrentUser()?.id);
      if (draftKey) localStorage.removeItem(draftKey);
      setShowConfirmModal(false);
      toast.success(res.message || 'Đã nộp hồ sơ đăng ký thành công! Vui lòng chờ xét duyệt.');
      await loadStatus();
    } catch (err: any) {
      toast.error(err.response?.data?.message || err.message || 'Không thể gửi hồ sơ');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[300px]">
        <div className="flex items-center gap-2 text-xs text-[#7D715E]">
          <span className="w-4 h-4 border-2 border-[#C59B58] border-t-transparent rounded-full animate-spin" />
          <span>Đang tải thông tin hồ sơ đối tác…</span>
        </div>
      </div>
    );
  }

  if (loadError) {
    return <div role="alert" className="rounded-2xl border border-[#EEDFC6] bg-white p-5 text-sm text-[#1A1612]">
      <p>Không tải được trạng thái hồ sơ đối tác. Vui lòng kiểm tra kết nối trước khi gửi hồ sơ mới.</p>
      <button type="button" onClick={() => void loadStatus()}
        className="mt-3 min-h-11 rounded-xl border border-[#C59B58] bg-[#FBF5EB] px-4 font-semibold text-[#795A2D]">
        Tải lại trạng thái
      </button>
    </div>;
  }

  const kolApp = statusData?.kolApplication;
  const reviewStatus =
    (kolApp?.status === 'VERIFIED' ? 'VERIFIED' : kolApp?.reviewStatus) ||
    (kolApp?.status === 'VERIFIED'
      ? 'VERIFIED'
      : kolApp?.status === 'REJECTED'
        ? 'REJECTED'
        : kolApp?.status === 'UNVERIFIED'
          ? 'PENDING_APPROVAL'
          : 'DRAFT');
  const isVerified = reviewStatus === 'VERIFIED';
  const isPendingLocked = reviewStatus === 'PENDING_APPROVAL';
  const isNeedsInfo = reviewStatus === 'NEEDS_INFO';
  const retryAfter=policy.data?.retryAfter??0;
  const blocked=reviewStatus==='REJECTED' && (policy.data?.retryAllowed===false||retryAfter>Date.now());
  const isRejected = reviewStatus === 'REJECTED';

  const primaryChannel = kolForm.channels?.[0];
  const summaryPlatform = primaryChannel?.platform || kolForm.platform || 'TIKTOK';
  const summaryChannelName = primaryChannel?.channelName || kolForm.channelName || 'Chưa đặt tên';
  const summaryFollowers = Number(primaryChannel?.followerCount ?? kolForm.followerCount ?? 0);

  return (
    <div className="w-full max-w-[1200px] space-y-5 pb-12 text-[#1A1612]">
      {/* Header hiển thị trạng thái hồ sơ khi đã nộp */}
      {!isPendingLocked && (isNeedsInfo || isRejected) && (
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1">
          <div className="flex items-center gap-2.5">
            <ApplicationBadge status={reviewStatus} />

          </div>
        </header>
      )}

      {/* Trạng thái tài khoản đã duyệt */}
      {isVerified ? (
        <section className="partner-activated" aria-labelledby="partner-activated-title">
          <div className="partner-activated-main">
            <div className="partner-activated-icon">
              <CheckCircle2 size={24} />
            </div>
            <div className="partner-activated-content">
              <h3 id="partner-activated-title">
                Tài khoản đã kích hoạt
              </h3>
              <p>
                Hồ sơ đã được xác minh. Bạn có thể bắt đầu tiếp thị liên kết.
              </p>
              <div className="partner-activated-details">
                <span>Hạng khởi điểm <strong>Đồng</strong></span>
                <span>Thù lao tiêu chuẩn <strong>10%</strong></span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => authService.switchWorkspace('kol', navigate)}
            className="partner-activated-action"
          >
            Vào Không gian Tiếp thị
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </section>
      ) : (
        /* Form nộp hồ sơ 2 cột đối xứng (tự động khóa readOnly khi đang PENDING_APPROVAL) */
        <>
        {blocked&&<p className="kp-info">{policy.data?.retryAllowed===false?'Hồ sơ này không được gửi lại.':'Được gửi lại từ '+new Date(retryAfter).toLocaleString('vi-VN')}</p>}
        {!blocked&&!isPendingLocked&&<ApplicantPolicy rules={policy.data && { ...policy.data, phone: false }} value={birthDate} onChange={setBirthDate}/>}
        <KolUpgradeForm rules={policy.data}
          form={kolForm}
          setForm={setKolForm}
          onSubmit={handleKolSubmit}
          submitting={submitting}
          readOnly={isPendingLocked||blocked}
          rejectionReason={
            isNeedsInfo || isRejected
              ? kolApp?.rejectionReason || kolApp?.socialLinksJson?.rejectionReason || 'Vui lòng kiểm tra lại thông tin'
              : undefined
          }
          requestedItems={isNeedsInfo || isRejected ? kolApp?.socialLinksJson?.requestedItems : undefined}
          status={reviewStatus}
        /></>
      )}

      {/* Pop-up Xác nhận trước khi gửi duyệt (Cảnh báo khóa hồ sơ) */}
      <PartnerSubmitConfirmation isOpen={showConfirmModal} busy={submitting}
        onClose={() => { if (!submitting) setShowConfirmModal(false); }} onConfirm={executeKolSubmit}
        platform={summaryPlatform} channelName={summaryChannelName} followers={summaryFollowers}
        form={kolForm} />
    </div>
  );
};

export default PartnerUpgradeTab;
