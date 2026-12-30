import { useStoreEntryPolicy } from '../../services/product-entry-policy.service';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CalendarClock,
  ChevronUp,
  Check,
  CheckCircle2,
  Copy,
  Handshake,
  Loader2,
  Plus,
  Tag,
  Ticket,
  X,
} from 'lucide-react';
import { couponService, type CouponItem } from '../../services/coupon.service';
import { DateTimePicker } from '../common/DateTimePicker';
import VndAmountInput from '../wallet/TopUpAmountInput';
import { parseVietnamDateTime, toVietnamDateTime, vietnamPickerNow } from '../../utils/date-time.utils';
import { toast } from '../../utils/toast';
import { ShopCouponPauseButton } from './ShopCouponPauseButton';

interface QuickKolCouponModalProps {
  isOpen: boolean;
  storeId: string;
  kol: {
    id: string;
    fullName: string;
    email?: string;
    cooperationStatus?: string;
  };
  onClose: () => void;
  onUpdated?: () => void;
}

const money = (value?: string | number | null) => `${Number(value).toLocaleString('vi-VN')} ₫`;
const couponTime = (value: string | null | undefined, fallback: string) =>
  value ? <time dateTime={value}>{new Date(value).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  })}</time> : fallback;

const defaultExpiryInput = (days = 14) => toVietnamDateTime(new Date(Date.now() + days * 86_400_000));
const issueFieldClass = 'mt-1.5 flex h-[42px] items-center gap-2 rounded-[10px] border border-[#EAE4D7] bg-white px-3 focus-within:border-[#B88E4F] focus-within:ring-2 focus-within:ring-[#C59B58]/20 [&>input]:min-w-0 [&>input]:flex-1 [&>input]:bg-transparent [&>input]:text-xs [&>input]:font-semibold [&>input]:outline-none';

const suggestCodeForKol = (fullName: string, pct: number) => {
  const clean = (fullName || 'KOL')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 10);
  return `${clean || 'KOL'}${pct}`;
};

export function QuickKolCouponModal({
  isOpen,
  storeId,
  kol,
  onClose,
  onUpdated,
}: QuickKolCouponModalProps) {
  const {data:policy}=useStoreEntryPolicy(storeId,isOpen);
  const industryPolicy = Number.isFinite(policy?.pricing?.voucherPercent) ? policy : undefined;
  const voucherMax=industryPolicy?.pricing.voucherPercent??0;
  const calendarPortalRef = useRef<HTMLDivElement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Renew / Extend
  const [extendExpiresAt, setExtendExpiresAt] = useState(() => defaultExpiryInput(14));
  const [extending, setExtending] = useState(false);

  // Quick Approve proposal
  const [approveDiscount, setApproveDiscount] = useState(10);
  const [approveMaxDiscount, setApproveMaxDiscount] = useState(50000);
  const [approveMinimum, setApproveMinimum] = useState(0);
  const [approveExpiresAt, setApproveExpiresAt] = useState(() => defaultExpiryInput(14));
  const [approvingId, setApprovingId] = useState<string | null>(null);

  // Issue / Replace code
  const [issueFormOverride, setIssueFormOverride] = useState<boolean | null>(null);
  const [newCode, setNewCode] = useState('');
  const [newDiscount, setNewDiscount] = useState(10);
  const [newMaxDiscount, setNewMaxDiscount] = useState('50000');
  const [newMinimum, setNewMinimum] = useState(0);
  const [newExpiresAt, setNewExpiresAt] = useState(() => defaultExpiryInput(14));
  const [issuing, setIssuing] = useState(false);
  useEffect(()=>{if(industryPolicy){setNewDiscount(value=>Math.min(voucherMax,value));setApproveDiscount(value=>Math.min(voucherMax,value));}},[industryPolicy?.version,voucherMax]);

  const loadState = async () => {
    if (!storeId || !kol?.id) return;
    setLoading(true);
    setError('');
    try {
      const couponsRes = await couponService.getStoreCoupons(storeId, { collaboratorId: kol.id, limit: 50 });
      const raw = (couponsRes as any)?.data?.data || (couponsRes as any)?.data?.items || (couponsRes as any)?.items || (couponsRes as any)?.data || couponsRes || [];
      const list: CouponItem[] = Array.isArray(raw) ? raw : [];
      setCoupons(list);

      const currentActive = list.find((c) => ['ACTIVE', 'PAUSED', 'PENDING_BLOCK_APPROVAL', 'PENDING_ADMIN_APPROVAL'].includes(c.status));
      if (currentActive) {
        const expiry = Date.parse(currentActive.expiresAt || '');
        setExtendExpiresAt(expiry > Date.now() ? toVietnamDateTime(new Date(expiry)) : defaultExpiryInput());
      }
      const pending = list.find((c) => c.status === 'PENDING_APPROVAL');
      if (pending) {
        const val = Number(pending.discountValue || 10);
        setApproveDiscount(val >= 3 && val <= voucherMax ? val : 10);
      }
      setNewCode(suggestCodeForKol(kol.fullName, 10));
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Không tải được dữ liệu mã ưu đãi của CTV.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setIssueFormOverride(null);
    void loadState();
  }, [isOpen, storeId, kol.id]);

  if (!isOpen) return null;

  const activeCoupon = coupons.find((c) =>
    ['ACTIVE', 'PAUSED', 'PENDING_BLOCK_APPROVAL', 'PENDING_ADMIN_APPROVAL'].includes(c.status),
  );
  const pendingProposal = coupons.find((c) => c.status === 'PENDING_APPROVAL');
  const isApprovedCoop = kol.cooperationStatus === 'APPROVED';
  const expired = Boolean(activeCoupon?.expiresAt && Date.parse(activeCoupon.expiresAt) <= Date.now());
  const canIssue = isApprovedCoop && !pendingProposal && (!activeCoupon || expired);
  const canSwitch = activeCoupon && canIssue && !loading && !error;
  const showIssueForm = canIssue && (issueFormOverride ?? true);
  const showExtension = !loading && !error && !showIssueForm && activeCoupon &&
    ['ACTIVE', 'PAUSED'].includes(activeCoupon.status);
  const expiryPickerProps = {
    compact: true,
    smallCalendar: true,
    required: true,
    popoverTitle: 'Giờ Việt Nam (UTC+7)',
    getCurrentDate: vietnamPickerNow,
    popoverPortalRef: calendarPortalRef,
    popoverAlign: 'end',
  } as const;

  const handleCopy = (code: string) => {
    void navigator.clipboard?.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 1800);
  };

  const handleSaveExtend = async () => {
    if (!activeCoupon || !extendExpiresAt) return;
    const expiresAt = parseVietnamDateTime(extendExpiresAt);
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      toast.error('Ngày hết hạn mới phải ở tương lai.');
      return;
    }
    setExtending(true);
    try {
      await couponService.updatePolicy(storeId, activeCoupon.id, {
        expiresAt: new Date(expiresAt).toISOString(),
      });
      toast.success('Đã gửi hạn dùng mới để Quản lý vận hành duyệt.');
      await loadState();
      onUpdated?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Không thể gia hạn mã.');
    } finally {
      setExtending(false);
    }
  };

  const handleQuickApprove = async (proposal: CouponItem) => {
    if (approveMaxDiscount < 10000 || approveMaxDiscount % 10000 !== 0) {
      toast.error('Giảm tối đa phải từ 10.000 ₫ và là bội số của 10.000 ₫.');
      return;
    }
    const expiresAt = parseVietnamDateTime(approveExpiresAt);
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      toast.error('Chọn ngày hết hạn hợp lệ ở tương lai.');
      return;
    }
    setApprovingId(proposal.id);
    try {
      await couponService.approveCoupon(storeId, proposal.id, {
        discountType: 'PERCENTAGE',
        discountValue: approveDiscount,
        maximumDiscountAmount: approveMaxDiscount,
        minimumOrderAmount: approveMinimum,
        expiresAt: new Date(expiresAt).toISOString(),
      });
      toast.success('Đã gửi điều kiện mã để Quản lý vận hành duyệt.');
      await loadState();
      onUpdated?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Không thể duyệt mã.');
    } finally {
      setApprovingId(null);
    }
  };

  const handleQuickReject = async (proposal: CouponItem) => {
    setApprovingId(proposal.id);
    try {
      await couponService.rejectCoupon(storeId, proposal.id, 'Cửa hàng chưa phù hợp điều kiện mã này trong giai đoạn hiện tại.');
      toast.success(`Đã từ chối đề xuất "${proposal.displayCode}".`);
      await loadState();
      onUpdated?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Không thể từ chối mã.');
    } finally {
      setApprovingId(null);
    }
  };

  const handleIssueOrReplace = async (e: React.FormEvent) => {
    e.preventDefault();
    if(!industryPolicy){toast.error('Chờ tải chính sách ngành trước khi phát hành mã ưu đãi.');return;}
    if(newDiscount<3||newDiscount>voucherMax){toast.error(`Mã ưu đãi cần từ 3% đến ${voucherMax}% theo ngành.`);return;}
    const clean = newCode.trim().toUpperCase();
    if (!clean || clean.length < 4) {
      toast.error('Mã ưu đãi phải từ 4–20 ký tự chữ/số và có ít nhất 1 chữ cái.');
      return;
    }
    const maximumDiscountAmount = Number(newMaxDiscount);
    if (!Number.isSafeInteger(maximumDiscountAmount) || maximumDiscountAmount < 10000 || maximumDiscountAmount % 10000 !== 0) {
      toast.error('Giảm tối đa phải từ 10.000 ₫ và là bội số của 10.000 ₫.');
      return;
    }
    const expiresAt = parseVietnamDateTime(newExpiresAt);
    if (!Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
      toast.error('Chọn ngày hết hạn hợp lệ ở tương lai.');
      return;
    }
    setIssuing(true);
    try {
      await couponService.createStoreCoupon(storeId, {
        collaboratorId: kol.id,
        code: clean,
        discountType: 'PERCENTAGE',
        discountValue: newDiscount,
        maximumDiscountAmount,
        minimumOrderAmount: newMinimum,
        expiresAt: new Date(expiresAt).toISOString(),
        scopeType: 'STORE_WIDE',
        benefitType: 'GOODS',
      } as any);
      toast.success(`Mã "${clean}" đang chờ Quản lý vận hành duyệt.`);
      setIssueFormOverride(null);
      await loadState();
      onUpdated?.();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Không thể phát hành mã ưu đãi.');
    } finally {
      setIssuing(false);
    }
  };


  return createPortal(
    <div
      ref={calendarPortalRef}
      className="fixed inset-0 z-[125] flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-kol-coupon-title"
      onClick={onClose}
    >
      <div
        className={`kol-cooperation-dialog kol-voucher-panel coupon-compact ${canSwitch ? "coupon-dual-view" : ""} ${showIssueForm ? 'kol-coupon-issue-dialog' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[#EAE4D7] px-4 py-3.5 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] text-[#B88E4F]">
              <Ticket size={19} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h3 id="quick-kol-coupon-title" className="m-0 text-base font-bold leading-tight text-[#1A1612]">
                {showIssueForm && !canSwitch ? 'Đề xuất mã ưu đãi CTV' : 'Mã ưu đãi CTV'}
              </h3>
              <p className="m-0 mt-0.5 text-xs text-[#7D715E] wrap-anywhere">{kol.fullName}
                {activeCoupon && isApprovedCoop && <span className="ml-2 inline-flex items-center gap-1 border-l border-[#EAE4D7] pl-2 text-[#79592C]"><Handshake size={13}/>Đang hợp tác</span>}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ"
            className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg text-[#7D715E] hover:bg-[#F3EFE6] hover:text-[#1A1612] focus-visible:outline-2 focus-visible:outline-[#B88E4F]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {canSwitch && <div className="coupon-view-switch" role="group" aria-label="Quản lý mã ưu đãi">
          <button type="button" disabled={issuing || extending} aria-pressed={!showIssueForm} onClick={() => setIssueFormOverride(false)}>
            <CalendarClock size={15}/> Mã đã hết hạn
          </button>
          <button type="button" disabled={issuing || extending} aria-pressed={showIssueForm} onClick={() => setIssueFormOverride(true)}>
            <Plus size={15}/> Đề xuất mã mới
          </button>
        </div>}
        <div className="kol-cooperation-dialog-body space-y-3 p-4 sm:p-5">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs font-medium text-[#7D715E]">
              <Loader2 className="h-4 w-4 animate-spin text-[#B88E4F]" />
              <span>Đang tải mã ưu đãi…</span>
            </div>
          ) : error ? (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3.5 text-xs text-[#DC2626]">
              <p className="m-0 font-semibold">{error}</p>
              <button type="button" onClick={() => void loadState()} className="mt-2 font-bold underline cursor-pointer">
                Thử lại
              </button>
            </div>
          ) : (
            <>
              {!isApprovedCoop ? (
                <div className="rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] p-4">
                  <h4 className="m-0 text-sm font-semibold text-[#1A1612]">Chưa xác nhận hợp tác</h4>
                  <p className="m-0 mt-1 text-sm text-[#7D715E]">Xác nhận hợp tác để đề xuất mã CTV.</p>
                </div>
              ) : (
                !activeCoupon && <div className={`coupon-cooperation-summary flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EEDFC6] bg-[#FBF5EB]/65 p-3 ${showIssueForm ? 'hidden' : ''}`}>
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-[#EEDFC6] bg-white text-[#8C6226]">
                      <Handshake size={16} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h4 className="m-0 text-xs font-bold text-[#1A1612]">Đang hợp tác</h4>
                      <p className="m-0 mt-0.5 flex items-center gap-1 text-[11px] text-[#7D715E]">
                        <CheckCircle2 size={12} className="shrink-0 text-[#059669]" aria-hidden="true" />
                        {canIssue ? 'Đủ điều kiện đề xuất' : pendingProposal ? 'Có đề xuất chờ xử lý' : 'Đã có mã ưu đãi'}
                      </p>
                    </div>
                  </div>
                  {canIssue && <button
                    type="button"
                    aria-expanded={showIssueForm}
                    aria-controls="kol-coupon-issue-form"
                    aria-label={showIssueForm ? 'Thu gọn phần đề xuất mã' : 'Đề xuất mã'}
                    onClick={() => setIssueFormOverride(!showIssueForm)}
                    className={`col-span-2 inline-flex h-8 min-w-[100px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold text-[#79592C] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B88E4F] sm:col-span-1 ${showIssueForm ? 'border-[#EAE4D7] bg-[#FAF8F5] hover:bg-[#F3EFE6]' : 'border-[#EEDFC6] bg-white hover:bg-[#FBF5EB]'}`}
                  >
                    {showIssueForm ? <ChevronUp size={14} aria-hidden="true" /> : <Plus size={14} aria-hidden="true" />}
                    <span>{showIssueForm ? 'Thu gọn' : 'Đề xuất mã'}</span>
                  </button>}
                </div>
              )}

              {/* Pending proposal section */}
              {pendingProposal && (
                <section className="coupon-proposal-review" aria-label="Thiết lập đề xuất mã">
                  <header className="coupon-proposal-review__header">
                    <span className="coupon-proposal-review__icon"><Ticket size={20} aria-hidden="true" /></span>
                    <div className="min-w-0 flex-1">
                      <span className="coupon-proposal-review__eyebrow">Đề xuất từ CTV</span>
                      <h4>{pendingProposal.displayCode}</h4>
                    </div>
                    <span className="coupon-proposal-review__status">Chờ Cửa hàng thiết lập</span>
                  </header>
                  <div className="coupon-proposal-review__scope">
                    <span>{pendingProposal.scopeType === 'PRODUCTS' ? 'Sản phẩm chỉ định' : 'Toàn gian hàng'}</span>
                    <span>Cửa hàng thiết lập → Quản lý duyệt</span>
                  </div>
                  {pendingProposal.scopeType === 'PRODUCTS' && <p className="m-0 text-xs text-[#7D715E] break-words">
                    {pendingProposal.couponProducts?.map(row => row.product.title).join(', ')}
                  </p>}
                  <div className="coupon-proposal-review__fields">
                    <label>
                      <span>Mức giảm <small>3–{voucherMax}% theo ngành</small></span>
                      <div className="coupon-proposal-review__input">
                        <input aria-label="Mức giảm" type="number" min={3} max={voucherMax} value={approveDiscount}
                          disabled={Boolean(approvingId)}
                          onChange={event => setApproveDiscount(Math.min(voucherMax, Math.max(3, Number(event.target.value) || 3)))} />
                        <span>%</span>
                      </div>
                    </label>
                    <label>
                      <span>Giảm tối đa / đơn</span>
                      <div className="coupon-proposal-review__input">
                        <VndAmountInput aria-label="Giảm tối đa mỗi đơn" value={String(approveMaxDiscount)} disabled={Boolean(approvingId)}
                          onAmountChange={value => setApproveMaxDiscount(Number(value))} />
                        <span>₫</span>
                      </div>
                    </label>
                    <label>
                      <span>Đơn tối thiểu</span>
                      <div className="coupon-proposal-review__input">
                        <VndAmountInput aria-label="Đơn tối thiểu" value={String(approveMinimum)} disabled={Boolean(approvingId)}
                          onAmountChange={value => setApproveMinimum(Number(value))} />
                        <span>₫</span>
                      </div>
                    </label>
                    <div className="coupon-proposal-review__expiry">
                      <span>Hạn sử dụng</span>
                      <DateTimePicker {...expiryPickerProps} compact aria-label="Hạn sử dụng mã" value={approveExpiresAt} onChange={setApproveExpiresAt} disabled={Boolean(approvingId)} />
                    </div>
                  </div>
                  <footer className="coupon-proposal-review__actions">
                    <button type="button" disabled={Boolean(approvingId)} onClick={() => void handleQuickReject(pendingProposal)}
                      className="coupon-proposal-review__reject">Từ chối</button>
                    <button type="button" disabled={Boolean(approvingId)} onClick={() => void handleQuickApprove(pendingProposal)}
                      className="coupon-proposal-review__submit">
                      {approvingId === pendingProposal.id ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                      <span>{approvingId === pendingProposal.id ? 'Đang gửi…' : 'Gửi Quản lý duyệt'}</span>
                    </button>
                  </footer>
                </section>
              )}

              {/* Active coupon section */}
              {activeCoupon && !showIssueForm && (
                <div className="coupon-record">
                  <div className="coupon-record-heading">
                      <div className="flex min-w-0 items-center gap-2">
                        <Ticket size={18} className="shrink-0 text-[#B88E4F]"/><span className="wrap-anywhere font-mono text-xl font-bold tracking-wide text-[#79592C]">
                          {activeCoupon.displayCode}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(activeCoupon.displayCode)}
                          className="grid size-7 shrink-0 cursor-pointer place-items-center rounded-md border border-[#EAE4D7] bg-[#FAF8F5] text-[#7D715E] hover:bg-[#FBF5EB] hover:text-[#1A1612]"
                          aria-label={copiedCode === activeCoupon.displayCode ? 'Đã sao chép mã' : 'Sao chép mã'}
                          title="Sao chép mã"
                        >
                          {copiedCode === activeCoupon.displayCode ? <Check className="h-3 w-3 text-[#059669]" /> : <Copy className="h-3 w-3" />}
                        </button>
                      </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <ShopCouponPauseButton storeId={storeId} coupon={activeCoupon} disabled={extending} onUpdated={updated => {
                        setCoupons(current => current.map(item => item.id === updated.id ? { ...item, ...updated } : item));
                        onUpdated?.();
                      }} />
                    <span className="order-first inline-flex items-center gap-1.5 text-xs font-semibold text-[#79592C]">
                      <span className={`size-2 rounded-full ${!expired && activeCoupon.status === 'ACTIVE' ? 'bg-[#059669]' : 'bg-[#D97706]'}`}/>
                      {expired ? 'Đã hết hạn' : activeCoupon.status === 'ACTIVE'
                        ? 'Đang hoạt động'
                        : activeCoupon.status === 'PENDING_ADMIN_APPROVAL'
                          ? 'Chờ Quản lý vận hành duyệt'
                          : activeCoupon.status === 'PENDING_BLOCK_APPROVAL'
                            ? 'Chờ duyệt ngừng'
                            : 'Tạm dừng'}
                    </span>
                    </div>
                  </div>
                  <dl className="coupon-record-stats">
                    <div><dt>Mức giảm</dt><dd>{activeCoupon.discountType === 'FIXED_AMOUNT' ? money(activeCoupon.discountValue) : `${Number(activeCoupon.discountValue)}%`}</dd></div>
                    <div><dt>Giảm tối đa</dt><dd>{Number(activeCoupon.maximumDiscountAmount) > 0 ? money(activeCoupon.maximumDiscountAmount) : 'Không giới hạn'}</dd></div>
                    <div><dt>Đơn tối thiểu</dt><dd>{Number(activeCoupon.minimumOrderAmount) > 0 ? money(activeCoupon.minimumOrderAmount) : 'Không yêu cầu'}</dd></div>
                    <div><dt>Phạm vi</dt><dd>{{STORE_WIDE:'Toàn cửa hàng', PRODUCTS:'Sản phẩm đã chọn', CATEGORIES:'Danh mục đã chọn', CAMPAIGN:'Theo chiến dịch'}[activeCoupon.scopeType] ?? 'Chưa xác định'}</dd></div>
                    <div><dt>Đã sử dụng</dt><dd>{activeCoupon.usageCount ?? 0}{activeCoupon.usageLimitTotal ? ` / ${activeCoupon.usageLimitTotal}` : ''} lượt</dd></div>
                    <div><dt>Mỗi khách</dt><dd>{activeCoupon.usageLimitPerCustomer ? `${activeCoupon.usageLimitPerCustomer} lượt` : 'Chưa xác định'}</dd></div>
                  </dl>
                  <dl className="coupon-record-dates">
                    <div><dt>Bắt đầu</dt><dd>{couponTime(activeCoupon.startsAt, 'Chưa xác định')}</dd></div>
                    <div><dt>Kết thúc</dt><dd>{couponTime(activeCoupon.expiresAt, 'Không giới hạn')}</dd></div>
                  </dl>

                  {showExtension && (
                    <div className="coupon-record-update">
                      <span>Hạn dùng mới</span>
                        <DateTimePicker
                          {...expiryPickerProps}
                          aria-label="Hạn dùng mới"
                          popoverClassName="kol-expiry-picker"
                          popoverWidth={238}
                          popoverOffsetX={-40}
                          placeholder="Chọn hạn mới"
                          disabled={extending}
                          value={extendExpiresAt}
                          onChange={setExtendExpiresAt}
                        />
                    </div>
                  )}
                </div>
              )}

              {/* Quick issue or replace form */}
              {showIssueForm && (
                <form id="kol-coupon-issue-form" onSubmit={(e) => void handleIssueOrReplace(e)} className="coupon-issue-form space-y-3 rounded-2xl border border-[#EAE4D7] bg-white p-3.5 sm:p-4" aria-labelledby="kol-coupon-issue-title">
                  <div className="coupon-issue-inner-heading flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-[#EAE4D7] pb-3">
                    <h4 id="kol-coupon-issue-title" className="m-0 inline-flex items-center gap-2 text-sm font-bold text-[#1A1612]">
                      <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] text-[#8C6226]">
                        <Tag size={15} aria-hidden="true" />
                      </span>
                      Đề xuất mã ưu đãi
                    </h4>
                    {activeCoupon && (
                      <span className="max-w-full rounded-md bg-[#FAF8F5] px-2 py-1 text-[11px] text-[#7D715E]">
                        Mã hiện tại <strong className="ml-1 font-mono wrap-anywhere text-[#79592C]">{activeCoupon.displayCode}</strong>
                      </span>
                    )}
                  </div>
                  <div className="coupon-issue-fields grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="min-w-0 text-xs font-bold text-[#1A1612]">
                      <span className="flex items-baseline justify-between gap-2">Mã mới <small className="text-[11px] font-normal text-[#7D715E]">4–20 ký tự</small></span>
                      <span className={issueFieldClass}>
                        <input
                          required
                          value={newCode}
                          onChange={(e) => setNewCode(e.target.value.toUpperCase().replace(/\s/g, ''))}
                          placeholder="VD: THAONHI10"
                          className="uppercase"
                        />
                      </span>
                    </label>
                    <label className="min-w-0 text-xs font-bold text-[#1A1612]">
                      <span className="flex items-baseline justify-between gap-2">Mức giảm <small className="text-[11px] font-normal text-[#7D715E]">{!industryPolicy ? 'Chờ chính sách ngành' : voucherMax < 3 ? 'Chưa khả dụng' : `3%–${voucherMax}% theo ngành`}</small></span>
                      <span className={issueFieldClass}>
                        <input
                          type="number"
                          min={3}
                          max={voucherMax}
                          required
                          value={newDiscount}
                          onChange={(e) => setNewDiscount(Math.min(voucherMax, Math.max(3, Number(e.target.value) || 3)))}
                          className="tabular-nums"
                        />
                        <span aria-hidden="true" className="text-[#7D715E]">%</span>
                      </span>
                    </label>
                    <label className="min-w-0 text-xs font-bold text-[#1A1612]">
                      Giảm tối đa / đơn <span className="sr-only">(đồng)</span>
                      <span className={issueFieldClass}>
                        <VndAmountInput
                          required
                          value={newMaxDiscount}
                          onAmountChange={setNewMaxDiscount}
                          className="tabular-nums"
                        />
                        <span aria-hidden="true" className="text-[#7D715E]">₫</span>
                      </span>
                    </label>
                    <label className="text-xs">Đơn tối thiểu (₫)<VndAmountInput value={String(newMinimum)} onAmountChange={digits => setNewMinimum(Number(digits))} className="block h-9 w-full rounded-lg border border-[#EAE4D7] px-2" /></label>
                    <DateTimePicker {...expiryPickerProps} label="Hết hạn" value={newExpiresAt} onChange={setNewExpiresAt} disabled={issuing} />
                  </div>
                  <p className="m-0 text-xs text-[#7D715E]">Áp dụng toàn cửa hàng sau khi được duyệt.</p>
                  <div className="coupon-issue-inline-actions flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-[#EAE4D7] pt-3">
                    <p className="m-0 text-[11px] text-[#7D715E]">1 mã hoạt động / CTV / cửa hàng</p>
                    <button
                      type="submit"
                      disabled={issuing || !canIssue}
                      className="inline-flex min-h-9 cursor-pointer items-center justify-center gap-1.5 rounded-[10px] bg-[#C59B58] px-3.5 text-xs font-bold text-[#231D15] hover:bg-[#B88E4F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B88E4F] disabled:opacity-45"
                    >
                      {issuing ? <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                        : <Check size={14} aria-hidden="true" />}
                      <span>{issuing ? 'Đang xử lý…' : 'Gửi duyệt'}</span>
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </div>

        <div className="coupon-dialog-footer flex shrink-0 items-center border-t border-[#EAE4D7] bg-[#FAF8F5] px-4 py-3 sm:px-5">
          {showIssueForm ? <>
            <button type="button" className="coupon-dialog-cancel" disabled={issuing} onClick={onClose}>Hủy</button>
            <button type="submit" form="kol-coupon-issue-form" className="coupon-dialog-submit" disabled={loading || Boolean(error) || issuing || !canIssue}>{issuing ? <><Loader2 size={15} className="animate-spin" /> Đang gửi…</> : 'Gửi duyệt'}</button>
          </> : (<>
          <button type="button" className="coupon-dialog-cancel" disabled={extending} onClick={onClose}>
            {showExtension ? 'Hủy' : 'Đóng'}
          </button>
          {showExtension && <button type="button" className="coupon-save-expiry"
            disabled={extending || !extendExpiresAt} onClick={() => void handleSaveExtend()}>
            {extending ? <Loader2 size={15} className="animate-spin"/> : <CalendarClock size={15}/>}
            Cập nhật hạn dùng
          </button>}
          </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
