import { UserPlus, ArrowLeft, ListFilter, BadgeCheck, Percent } from 'lucide-react';
import { HelpCircle } from 'lucide-react';
import { publicWebsiteUrl } from '@/utils/public-url';
import { handleAvatarImageError, handleProductImageError } from '@/utils/image-fallback.utils';
import { registerPrivateCacheReset } from '@/utils/private-cache-session';
import { useQueryClient } from '@tanstack/react-query';
import { DealDialogFrame, CreateExclusiveDealModal, dealProductQuery } from '../../components/chat/CreateExclusiveDealModal';
import { normalizePartnerTier, tierRemuneration } from '../../utils/partner-tier';
import { isNewCreator, newestCreatorsFirst } from '../../utils/creator-directory';
import { CreatorDirectoryProfileDialog, type DirectoryCreator } from '../../components/affiliate/CreatorDirectoryProfileDialog';
import { useState, useEffect, useLayoutEffect, useMemo, useCallback, useId, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useVisibleRefresh } from '@/hooks/useVisibleRefresh';
import { createPortal } from 'react-dom';
import { StoreCooperationPanel } from '../../components/affiliate/StoreCooperationPanel';
import { WithdrawCooperationButton } from '../../components/affiliate/WithdrawCooperationButton';
import { TerminateCooperationModal } from '../../components/affiliate/TerminateCooperationModal';
import { QuickKolCouponModal } from '../../components/promotions/QuickKolCouponModal';
import { couponService, type CouponItem } from '../../services/coupon.service';
import { isSandboxShipment, sampleDisplayStatus } from '../../components/shipping/SampleGhnEnvironmentPicker';
import { SampleWaybillDialog } from '../../components/shipping/SampleWaybillDialog';
import { PartnerSampleDetails } from '../../components/shipping/PartnerSampleDetails';
import { useSearchParams } from 'react-router-dom';
import {
  Users,
  MessageSquare,
  Package,
  BarChart3,
  UserCheck,
  Search,
  ExternalLink,
  Award,
  Crown,
  Gem,
  Medal,
  Truck,
  CheckCircle2,
  Clock,
  Plus,
  Copy,
  Check,
  Share2,
  ShoppingBag,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Mail,
  X,
  Radar,
  ArrowUpRight,
  RefreshCw,
  Handshake,
  UserMinus,
  Send,
  Ticket,
  MoreHorizontal,
  Eye,
} from 'lucide-react';
import { FinancePeriod, periodRange, type Period } from '../../components/wallet/FinancePeriod';
import api from '../../services/api';
import { analyticsService, type ReferralOrderItem } from '../../services/analytics.service';
import ChatBoxPage from '../chat/ChatBoxPage';
import KolRecommendationPage from './KolRecommendationPage';
import { toast } from '../../utils/toast';
import { Select } from '../../components/ui/Select';
import { format, isToday, isYesterday } from 'date-fns';
import { vi } from 'date-fns/locale';
import SampleViolationAction from '../../components/affiliate/SampleViolationAction';
import SampleDeadlineExtension from '../../components/affiliate/SampleDeadlineExtension';
import ShopActiveDealsTab from '../../components/affiliate/ShopActiveDealsTab';
import { pendingSampleVideo } from '../../utils/sample-video';
import { useSandboxSampleStates } from '../../components/shipping/useSandboxSampleState';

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
      return `🎁 Thư mời chiến dịch VIP: ${parsed.campaignName || parsed.title || 'Chiến dịch'}${bonus}`;
    }
    if (parsed.type === 'CAMPAIGN_ACCEPTED') {
      return `✅ Đã tham gia chiến dịch: ${parsed.campaignName || parsed.title || 'Chiến dịch'}`;
    }
    if (parsed.type === 'CAMPAIGN_REJECTED') {
      return `❌ Đã từ chối chiến dịch: ${parsed.campaignName || parsed.title || 'Chiến dịch'}`;
    }
    if (parsed.type === 'COUPON_PROPOSAL') {
      return `🎟️ Đề xuất mã riêng: ${parsed.code || parsed.couponCode || 'Voucher VIP'}`;
    }
    if (parsed.type === 'COUPON_PROPOSAL_APPROVED') {
      return `✅ Đã kích hoạt mã riêng: ${parsed.code || parsed.couponCode || 'Voucher VIP'}`;
    }
    if (parsed.type === 'EXCLUSIVE_DEAL_PROPOSAL') {
      return `🤝 Đề xuất deal độc quyền: ${parsed.productTitle || 'Sản phẩm'}`;
    }
    if (parsed.type === 'EXCLUSIVE_DEAL_DECISION') {
      return parsed.status === 'APPROVED' ? '✅ Đã duyệt deal độc quyền' : '❌ Đã từ chối deal độc quyền';
    }
    if (parsed.type === 'PRODUCT_INQUIRY') {
      return `🛍️ Hỏi về: ${parsed.productTitle || 'sản phẩm'}`;
    }
    if (parsed.type === 'COUPON_VOUCHER') {
      return `🎟️ Voucher: ${parsed.couponCode || 'ưu đãi'}`;
    }
    return messageText;
  } catch {
    return messageText;
  }
}

export function formatPartnerEngagement(value?: string | number | null): string {
  if (value == null || String(value).trim() === '') return '—';
  const raw = String(value).trim().replace(/%$/, '').trim();
  const numeric = Number(raw.replace(',', '.'));
  return Number.isFinite(numeric) ? `${numeric.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%` : '—';
}

export interface PartnerKol {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  avatarUrl?: string;
  tier?: 'DIAMOND' | 'GOLD' | 'SILVER' | 'BRONZE';
  handle?: string;
  primaryChannel?: {
    platform: 'TIKTOK' | 'INSTAGRAM' | 'YOUTUBE' | 'FACEBOOK';
    url: string;
    followers: number;
    engagementRate?: string | number;
  };
  socialChannels?: Array<{
    platform: 'TIKTOK' | 'INSTAGRAM' | 'YOUTUBE' | 'FACEBOOK';
    url: string;
    handle: string;
    followers: number;
    engagementRate?: string | number;
    isVerified?: boolean;
  }>;
  kycStatus?: 'VERIFIED' | 'PENDING' | 'UNVERIFIED' | 'REJECTED';
  commissionRate?: number; // Custom % for this KOL
  statsAvailable?: boolean;
  stats: {
    totalRevenue: number;
    totalOrders: number;
    sampleRequestsCount: number;
    pendingSamplesCount: number;
    completedVideosCount: number;
  };
  lastMessage?: string;
  lastMessageTime?: string;
  lastMessageTimestamp?: number;
  unreadCount?: number;
  cooperationId?: string;
  cooperationStatus?: 'PENDING' | 'CANCELLED' | 'APPROVED' | 'REJECTED' | 'TERMINATED' | 'BLOCKED';
  requestedByKol?: boolean;
  cooperationNote?: string | null;
  cooperationUpdatedAt?: string;
  hasCooperationHistory?: boolean;
}

const sampleLabels = {
  ALL: 'Tất cả', PENDING: 'Chờ duyệt mẫu', VIDEO_SUBMITTED: 'Chờ duyệt video',
  APPROVED: 'Chờ gửi', SHIPPED: 'Đang giao', RECEIVED: 'Đã nhận mẫu',
  REVISION_REQUIRED: 'Cần sửa video', OVERDUE: 'Quá hạn video', DELIVERY_ISSUE: 'Sự cố giao hàng',
  APPEALED: 'Đang khiếu nại', COMPLETED: 'Đã nghiệm thu', REJECTED: 'Bị từ chối', CANCELLED: 'Đã hủy',
};

function PartnerMore({pending, children}: {pending:boolean; children:React.ReactNode}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  useLayoutEffect(() => {
    const menu = panel.current;
    const button = trigger.current;
    if (!open || !menu || !button) return;
    const position = () => {
      const rect = button.getBoundingClientRect();
      if (!rect.width) { menu.hidePopover(); return; }
      const actions = button.parentElement?.getBoundingClientRect();
      if (actions) menu.style.width = Math.max(160, rect.right - actions.left) + 'px';
      menu.style.left = Math.max(8, rect.right - menu.offsetWidth) + 'px';
      menu.style.top = (rect.bottom + menu.offsetHeight + 12 < innerHeight ? rect.bottom + 6 : Math.max(6, rect.top - menu.offsetHeight - 6)) + 'px';
    };
    position();
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    return () => {
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
    };
  }, [open]);
  return <>
    <button type="button" ref={trigger} popoverTarget={id} aria-expanded={open} aria-label="Thao tác với KOL"
      className="relative grid size-[44px] shrink-0 place-items-center rounded-[6px]! border border-[#EAE4D7] hover:bg-[#FBF5EB]">
      <MoreHorizontal size={18}/>
      {pending && <span className="partner-alert" title="Có yêu cầu cần xử lý"/>}
    </button>
    <div id={id} ref={panel} popover="auto" onToggle={e=>{
      if (e.target === e.currentTarget) setOpen(e.newState === 'open');
    }}
      style={open ? undefined : { opacity: 0, pointerEvents: 'none' }}
      className="partner-more fixed inset-auto m-0 box-border w-[184px] max-w-[calc(100vw-16px)] rounded-[8px]! border border-[#EAE4D7] bg-white p-1.5 shadow-[0_6px_20px_rgba(35,29,21,0.12)]"
      onClick={event=>{
        const button = (event.target as HTMLElement).closest('button');
        if(button && button.parentElement === event.currentTarget && !button.hasAttribute('popovertarget')) panel.current?.hidePopover();
      }}>
      {children}
    </div>
  </>;
}

function KolCooperationDetails({ kol, busy = false, onDecision, onChanged }: { kol: PartnerKol; busy?: boolean; onDecision?: (kol: PartnerKol, accept: boolean) => Promise<void>; onChanged?: () => Promise<void> }) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const status = kol.cooperationStatus;
  const needsDecision = status === 'PENDING' && kol.requestedByKol && Boolean(kol.cooperationId);
  const statusLabel = status === 'APPROVED' ? 'Đang hợp tác'
    : status === 'PENDING' ? (kol.requestedByKol ? 'KOL xin hợp tác' : 'Đã gửi lời mời · Chờ KOL')
    : status === 'REJECTED' ? 'KOL đã từ chối'
    : status === 'CANCELLED' ? (kol.requestedByKol ? 'KOL đã rút yêu cầu' : 'Đã thu hồi lời mời')
    : status === 'TERMINATED' ? 'Đã chấm dứt hợp tác'
    : status === 'BLOCKED' ? 'Đã khóa hợp tác'
    : 'Chưa mời hợp tác';
  const tier = kol.tier ?? 'BRONZE';
  const tierLabel = { BRONZE: 'Đồng', SILVER: 'Bạc', GOLD: 'Vàng', DIAMOND: 'Kim cương' }[tier];
  const rate = kol.commissionRate || tierRemuneration(tier);

  useLayoutEffect(() => {
    const button = trigger.current;
    const popover = panel.current;
    if (!open || !button || !popover) return;

    const position = () => {
      const anchor = button.getBoundingClientRect();
      const { offsetWidth: width, offsetHeight: height } = popover;
      const menu = button.closest('.partner-more')?.getBoundingClientRect() ?? anchor;
      if (menu.left >= width + 16) {
        popover.style.left = `${menu.left - width - 8}px`;
        popover.style.top = `${Math.max(8, Math.min(menu.top, window.innerHeight - height - 8))}px`;
        return;
      }
      popover.style.left = `${Math.max(8, Math.min(anchor.right - width, document.documentElement.clientWidth - width - 8))}px`;
      const below = anchor.bottom + 6;
      popover.style.top = `${below + height <= window.innerHeight - 8 ? below : Math.max(8, anchor.top - height - 6)}px`;
    };

    position();
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    return () => {
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
    };
  }, [open, kol.cooperationStatus, busy]);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        popoverTarget={id}
        aria-expanded={open}
        aria-controls={id}
        title={needsDecision ? 'Có yêu cầu hợp tác cần phản hồi — bấm để xét duyệt' : statusLabel}
        aria-label={needsDecision ? `${statusLabel}: có yêu cầu cần phản hồi, mở để xét duyệt` : statusLabel}
        className="relative cursor-pointer"
      >
        <Handshake size={16} aria-hidden="true" />
        {needsDecision && <span className="partner-alert" aria-hidden="true"/>}
        <span className="min-w-0 truncate">{status === 'PENDING' && !kol.requestedByKol ? 'Chờ KOL phản hồi' : statusLabel}</span>
        <ChevronDown size={13} aria-hidden="true" className={`ml-auto shrink-0 ${open ? 'rotate-180' : ''}`} />
      </button>
      <div
        ref={panel}
        id={id}
        popover="auto"
        onToggle={event => setOpen(event.newState === 'open')}
        style={open ? undefined : { opacity: 0, pointerEvents: 'none' }}
        role="region"
        aria-label="Thông tin hợp tác"
        className="kol-cooperation-status-popover fixed inset-auto m-0 w-[304px] max-w-[calc(100vw-16px)] max-h-[calc(100dvh-16px)] overflow-auto rounded-[8px]! border border-[#EAE4D7] bg-white p-3 text-xs text-[#1A1612] shadow-[0_6px_20px_rgba(35,29,21,0.12)]"
      >
        <div className="flex items-center gap-2.5 border-b border-[#EAE4D7] pb-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-[6px] bg-[#FBF5EB] text-[#996628]"><Handshake size={19}/></span>
          <div className="min-w-0">
            <p className="truncate text-[14px] font-bold" title={kol.fullName}>{kol.fullName}</p>
            <p className="mt-0.5 font-medium text-[#86591F]"><span className="sr-only">Trạng thái </span>{statusLabel}</p>
          </div>
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-y-3">
          <div className="border-r border-[#EAE4D7] pr-2">
            <dt className="flex items-center gap-1.5 text-[#705637]"><Medal size={15} className="text-[#B88E4F]"/>Hạng đối tác</dt>
            <dd className="mt-1 text-base font-bold">{tierLabel}</dd>
          </div>
          <div className="pl-3">
            <dt className="flex items-center gap-1.5 text-[#705637]"><Percent size={15} className="text-[#B88E4F]"/>Mức thù lao</dt>
            <dd className="mt-1 text-base font-bold tabular-nums text-[#895514]">{rate}%{kol.commissionRate ? ' · Deal' : ''}</dd>
          </div>
          {status === 'PENDING' && kol.cooperationUpdatedAt && <div className="col-span-2 flex justify-between gap-2 border-t border-[#EAE4D7] pt-2 text-[#705637]"><dt>Cập nhật</dt><dd>{new Date(kol.cooperationUpdatedAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'numeric'})}</dd></div>}
        </dl>
        {needsDecision && <p className="kol-cooperation-request-hint"><Clock size={13} aria-hidden="true"/>Có yêu cầu hợp tác cần phản hồi</p>}
        {status === 'PENDING' && kol.cooperationNote && <p className="kol-cooperation-request-note">{kol.cooperationNote}</p>}
        {status === 'PENDING' && kol.requestedByKol && kol.cooperationId && onDecision && <div className="kol-cooperation-popover-actions"><button type="button" disabled={busy} onClick={() => void onDecision(kol,false)}><X size={14}/>Từ chối</button><button type="button" disabled={busy} onClick={() => void onDecision(kol,true)}><Check size={14}/>{busy ? 'Đang xử lý…' : 'Duyệt hợp tác'}</button></div>}
        {status === 'PENDING' && !kol.requestedByKol && kol.cooperationId && <div className="kol-cooperation-withdraw"><p>Đang chờ KOL phản hồi lời mời của Shop.</p><WithdrawCooperationButton id={kol.cooperationId} mode="shop" onChanged={onChanged}/></div>}
      </div>
    </>
  );
}

export function SocialBrandIcon({ platform, className = 'w-3.5 h-3.5' }: { platform: string; className?: string }) {
  const p = (platform || '').toUpperCase();
  if (p === 'TIKTOK') {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="currentColor">
        <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.29 0 .58.04.86.12V9.42a6.34 6.34 0 0 0-.86-.06 6.34 6.34 0 0 0-6.34 6.34 6.34 6.34 0 0 0 6.34 6.34 6.34 6.34 0 0 0 6.34-6.34V8.75a8.28 8.28 0 0 0 4.84 1.55V6.85a4.85 4.85 0 0 1-1.07-.16z" fill="#000000" />
      </svg>
    );
  }
  if (p === 'YOUTUBE') {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="currentColor">
        <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.5 12 3.5 12 3.5s-7.505 0-9.377.55a3.016 3.016 0 0 0-2.122 2.136C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.55 9.376.55 9.376.55s7.505 0 9.377-.55a3.016 3.016 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" fill="#FF0000" />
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
  if (p === 'INSTAGRAM') {
    return (
      <svg className={className} viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" fill="#E1306C" />
      </svg>
    );
  }
  return <ExternalLink className={className} />;
}

export const getInitials = (name?: string) => {
  const clean = (name || '').trim().replace(/\s*\([^)]*\)/g, '');
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return (clean || 'KO').slice(0, 2).toUpperCase();
};

// Match the account and leaderboard. Never infer a portrait from a display name.
function partnerAvatar(account?: string | null, profile?: string | null) {
  return [account, profile].map(value => value?.trim()).find(url =>
    url && !/(?:^|\/)(?:null|undefined|(?:avatar[-_])?(?:placeholder|default)(?:[-_]avatar)?(?:[.][^/?#]+)?)(?:[?#]|$)/i.test(url)
  );
}

function isCurrentKolCoupon(c: CouponItem, now: number) {
  const active = c.status === 'ACTIVE' || (c.status === 'PENDING_BLOCK_APPROVAL' &&
    (!c.statusBeforeBlock || c.statusBeforeBlock === 'ACTIVE'));
  return active && !c.deletedAt &&
    (!c.startsAt || Date.parse(c.startsAt) <= now) &&
    (!c.expiresAt || Date.parse(c.expiresAt) > now) &&
    (c.usageLimitTotal == null || (c.usageCount ?? 0) < c.usageLimitTotal) &&
    (c.budgetTotal == null || Number(c.budgetUsed ?? 0) < Number(c.budgetTotal));
}

function KolAvatar({
  id,
  src,
  name,
  className,
}: {
  src?: string;
  name: string;
  id?: string;
  className?: string;
}) {
  const [failedImage, setFailedImage] = useState<string>();
  const initials = getInitials(name);
  const resolved = partnerAvatar(src);
  const imageKey = JSON.stringify([id, resolved]);

  if (!resolved || failedImage === imageKey) {
    return (
      <span
        className={`${className || 'w-10 h-10'} relative inline-flex items-center justify-center rounded-full bg-[#F3EFE6] text-[#B88E4F] font-bold text-xs border border-[#EEDFC6] select-none shrink-0 shadow-2xs`}
        title={name}
      >
        {initials}
      </span>
    );
  }

  return (
    <span className={`${className || 'w-10 h-10'} relative inline-flex items-center justify-center overflow-hidden rounded-full border border-[#EAE4D7] shrink-0`}>
      <img
        key={imageKey}
        src={resolved}
        alt={name}
        className="h-full w-full object-cover"
        onError={() => setFailedImage(imageKey)}
      />
    </span>
  );
}

export interface SampleRequestItem {
  hasUnreadNotification?: boolean;
  sampleRequestsBlockedAt?: string | null;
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
  shippingCharges?: Array<{ amount: string | number | null; trackingNumber: string; status: string; payer: string; codAmount: number; environment?: string }>;
  reviewVideoUrl?: string;
  videoTitle?: string;
  videoSubmittedAt?: string;
  deadlineAt?: string;
  revisionDeadlineAt?: string;
  expectedVideoAt?: string;
  receivedAt?: string;
  shippedAt?: string;
  rejectedReason?: string;
  videoRejectionReason?: string;
  socialChannel?: { platformName: string; channelName?: string; channelUrl: string; followerCount: number } | null;
  collaboratorMetrics?: { kycStatus: string; totalFollowers: number; totalOrdersReferred: number; tierName?: string } | null;
  videoAssets?: Array<{ id: string; title: string; urlOrContent: string; status: string; createdAt?: string; rejectionReason?: string | null }>;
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

export interface AffiliateOrderItem {
  id: string;
  orderCode: string;
  createdAt: string;
  customerName: string;
  productTitle: string;
  orderTotal: number;
  commissionEarned: number;
  status: 'DELIVERED' | 'SHIPPING' | 'PROCESSING' | 'CANCELLED';
}

let lastShopKolHubSnapshot: {
  kols: PartnerKol[];
  rawConversations: any[];
  samplesMap: Record<string, SampleRequestItem[]>;
  sampleProgramStats: any;
  couponsByKolId: Record<string, CouponItem[]>;
} | null = null;
registerPrivateCacheReset(() => { lastShopKolHubSnapshot = null; });

function partnerSearchKey(value: string) {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/@/g, '').trim();
}

function DealPartnerPicker({ partners, hidden, onClose, onSelect }: {
  hidden: boolean;
  partners: PartnerKol[];
  onClose: () => void;
  onSelect: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  if (hidden) return null;
  const search = partnerSearchKey(query);
  const approved = partners.filter(k => k.cooperationStatus === 'APPROVED');
  const matches = approved.filter(k => !search ||
    [k.fullName, k.email, k.handle, ...k.socialChannels?.map(c => c.handle) ?? []]
      .some(value => value && partnerSearchKey(value).includes(search)));

  return (
    <DealDialogFrame onClose={onClose} title="Chọn đối tác để đề xuất Deal"
      subtitle="Chọn một KOL đang hợp tác với cửa hàng">
      <div className="flex shrink-0 items-center gap-3 border-b border-[#EAE4D7] bg-white p-4">
        <label className="flex h-[42px] min-w-0 flex-1 items-center gap-2 border border-[#EAE4D7] px-3 focus-within:border-[#B88E4F]">
          <Search size={18} className="shrink-0 text-[#7D715E]" />
          <input type="search" autoFocus aria-label="Tìm đối tác" placeholder="Tìm theo tên, email hoặc tên kênh"
            value={query} onChange={e => setQuery(e.target.value)}
            className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none !h-full" />
        </label>
        <span aria-live="polite" className="shrink-0 text-sm tabular-nums text-[#7D715E]">{matches.length} KOL</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain divide-y divide-[#EAE4D7] px-4 pb-2">
        {matches.map(k => {
          const channel = k.handle?.replace(/^@+/, '').trim();
          const label = channel && /^[a-z0-9._-]+$/i.test(channel) ? '@' + channel : channel;
          return (
            <button key={k.id} type="button" onClick={() => onSelect(k.id)}
              className="group flex w-full items-center gap-3 px-2 py-3 text-left hover:bg-[#FBF5EB] focus-visible:bg-[#FBF5EB]">
              <KolAvatar src={k.avatarUrl} name={k.fullName} id={k.id} className="size-11 shrink-0 rounded-lg" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-[#1A1612]">{k.fullName}</span>
                <span className="block truncate text-sm text-[#7D715E]">{[label, k.email].filter(Boolean).join(' · ')}</span>
              </span>
              <ChevronRight size={19} className="shrink-0 text-[#B88E4F]" />
            </button>
          );
        })}
        {!matches.length && <p className="py-8 text-center text-sm text-[#7D715E]">
          {approved.length ? 'Không tìm thấy đối tác phù hợp.' : 'Chưa có KOL đang hợp tác.'}
        </p>}
      </div>
    </DealDialogFrame>
  );
}

export default function ShopKolHubPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const kolParam = searchParams.get('kol');
  const tabParam = searchParams.get('tab') || 'messages';
  const modeParam = searchParams.get('mode'); // 'ai-matching' or null

  const [isAiMatchingMode, setIsAiMatchingMode] = useState<boolean>(() =>
    modeParam === 'ai-matching' || tabParam === 'radar' || tabParam === 'ai-matching'
  );
  const [kols, setKols] = useState<PartnerKol[]>(() => lastShopKolHubSnapshot?.kols || []);
  const [allPlatformKols, setAllPlatformKols] = useState<PartnerKol[]>([]);
  const [selectedKolId, setSelectedKolId] = useState<string>(kolParam || '');
  const [viewMode, setViewMode] = useState<'CRM' | 'LEADERBOARD' | 'ALL_DEALS'>(
    tabParam === 'deals' ? 'ALL_DEALS' : tabParam === 'leaderboard' ? 'LEADERBOARD' : 'CRM'
  );
  const [activeTab, setActiveTab] = useState<'messages' | 'samples' | 'performance' | 'profile'>(
    (['messages', 'samples', 'performance', 'profile'].includes(tabParam) ? tabParam : (tabParam === 'collaborators' || tabParam === 'team') ? 'profile' : 'messages') as any
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [filterTag, setFilterTag] = useState<'ALL' | 'PENDING' | 'PENDING_SAMPLE' | 'HANDLED' | 'CLOSED'>('ALL');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [leaderSearch, setLeaderSearch] = useState('');
  const [leaderTier, setLeaderTier] = useState('ALL');
  const [aiHeader, setAiHeader] = useState<HTMLDivElement | null>(null);
  const [choosingPartner, setChoosingPartner] = useState(false);
  const [dealPartnerId, setDealPartnerId] = useState('');
  const [dealReviewCount, setDealReviewCount] = useState(0);
  const [dealRevision, setDealRevision] = useState(0);
  const [leaderSort, setLeaderSort] = useState('REVENUE');
  const [leaderPage, setLeaderPage] = useState(1);

  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;

  // Chat & Realtime Data Cache
  const [rawConversations, setRawConversations] = useState<any[]>(() => lastShopKolHubSnapshot?.rawConversations || []);

  // Samples management
  const [samplesMap, setSamplesMap] = useState<Record<string, SampleRequestItem[]>>(() => lastShopKolHubSnapshot?.samplesMap || {});
  const sampleLoadSequence = useRef(0);
  const sampleLoadPending = useRef(false);
  const [loadingBackendData, setLoadingBackendData] = useState(() => !lastShopKolHubSnapshot);
  const [sampleRequestsUnavailable, setSampleRequestsUnavailable] = useState(false);
  const [sampleFilter, setSampleFilter] = useState<keyof typeof sampleLabels>('ALL');
  const sampleDecisionsRef = useRef(new Set<string>());
  const [processingSampleIds, setProcessingSampleIds] = useState<string[]>([]);
  const [trackingModalItem, setTrackingModalItem] = useState<SampleRequestItem | null>(null);
  const [sampleShippingError, setSampleShippingError] = useState('');
  useEffect(() => { setSampleShippingError(''); }, [trackingModalItem?.id]);
  const [carrierInput] = useState('GHN');
  const [trackingCodeInput, setTrackingCodeInput] = useState('');
  const [updatingSample, setUpdatingSample] = useState(false);

  // Store Sharing & Links
  const [copiedLink, setCopiedLink] = useState(false);
  const [copyingLink, setCopyingLink] = useState(false);
  const [ownedStore, setOwnedStore] = useState<{ id: string; name: string } | null>(null);

  const [performanceRange, setPerformanceRange] = useState<'7d' | '30d' | 'month' | 'all'>('30d');
  const [kolOrders, setKolOrders] = useState<ReferralOrderItem[]>([]);
  const [kolPerformance, setKolPerformance] = useState<{ totalOrders: number; totalRevenue: number; accruedCommission: number } | null>(null);
  const [performanceError, setPerformanceError] = useState('');
  const [performancePage, setPerformancePage] = useState(1);
  const [performancePages, setPerformancePages] = useState(0);
  const [performanceStatus, setPerformanceStatus] = useState('ALL');
  const [performanceRefresh, setPerformanceRefresh] = useState(0);
  const [loadingKolOrders, setLoadingKolOrders] = useState(false);

  // Creator Discovery Directory Modal (Khám phá & Thêm KOL mới)
  const [showDiscoveryModal, setShowDiscoveryModal] = useState(false);
  const [directoryProfile, setDirectoryProfile] = useState<DirectoryCreator | null>(null);
  useEffect(() => { if (!showDiscoveryModal) setDirectoryProfile(null); }, [showDiscoveryModal]);
  const [copiedPartnerId, setCopiedPartnerId] = useState<string | null>(null);
  const copyPartnerId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedPartnerId(id);
    } catch { toast.error('Không sao chép được ID. Vui lòng thử lại.'); }
  };
  const [discoverySearch, setDiscoverySearch] = useState('');
  const [discoveryFilter, setDiscoveryFilter] = useState('ALL');
  const [discoveryTier, setDiscoveryTier] = useState('ALL');
  const [discoveryTab, setDiscoveryTab] = useState<'ALL' | 'NEW'>('ALL');
  const [directoryError, setDirectoryError] = useState('');
  const [directoryCreators, setDirectoryCreators] = useState<any[]>([]);
  const [loadingDirectory, setLoadingDirectory] = useState(false);
  const [connectingKolId, setConnectingKolId] = useState<string | null>(null);
  const [showExclusiveDealModal, setShowExclusiveDealModal] = useState(false);
  const [showQuickCouponModal, setShowQuickCouponModal] = useState(false);
  const [terminateModalKol, setTerminateModalKol] = useState<PartnerKol | null>(null);
  const [couponsByKolId, setCouponsByKolId] = useState<Record<string, CouponItem[]>>(() => lastShopKolHubSnapshot?.couponsByKolId || {});
  const [actingCoopKolId, setActingCoopKolId] = useState<string | null>(null);

  const handleTerminateCollaboration = (kolId: string) => {
    const kolObj = kols.find((k) => k.id === kolId) || allPlatformKols.find((k) => k.id === kolId) || null;
    if (kolObj) {
      setTerminateModalKol(kolObj);
    }
  };

  const handleDecisionCooperation = async (kol: PartnerKol, accept: boolean) => {
    if (!kol.cooperationId || actingCoopKolId) return;
    setActingCoopKolId(kol.id);
    try {
      await api.patch(`/store-collaborators/${kol.cooperationId}/${accept ? 'shop-approve' : 'shop-reject'}`, {});
      window.dispatchEvent(new Event('scanms_cooperation_changed'));
      toast.success(
        accept
          ? `Đã duyệt hợp tác với ${kol.fullName}. Hai bên có thể đề xuất Deal ngay.`
          : `Đã từ chối yêu cầu hợp tác của ${kol.fullName}.`,
      );
      await loadBackendData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Không thể xử lý yêu cầu hợp tác.');
    } finally {
      setActingCoopKolId(null);
    }
  };

  const handleQuickInviteKol = async (kol: PartnerKol) => {
    if (!kol.email || actingCoopKolId) {
      toast.error('Không tìm thấy email của đối tác để gửi lời mời.');
      return;
    }
    setActingCoopKolId(kol.id);
    try {
      await api.post('/store-collaborators/invite', {
        email: kol.email,
        ...(ownedStore?.id ? { storeId: ownedStore.id } : {}),
      });
      window.dispatchEvent(new Event('scanms_cooperation_changed'));
      toast.success(`Đã gửi lời mời hợp tác tới ${kol.fullName}.`);
      await loadBackendData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err?.message || 'Không thể gửi lời mời hợp tác.');
    } finally {
      setActingCoopKolId(null);
    }
  };

  // Sync URL Params
  useEffect(() => {
    const kol = searchParams.get('kol');
    const tab = searchParams.get('tab') || 'messages';
    const mode = searchParams.get('mode');

    if (kol && kol !== selectedKolId) {
      setSelectedKolId(kol);
    }
    if (mode === 'ai-matching' || tab === 'radar' || tab === 'ai-matching') {
      setIsAiMatchingMode(true);
    } else {
      setIsAiMatchingMode(false);
      if (tab === 'deals') {
        setViewMode('ALL_DEALS');
      } else if (tab === 'leaderboard') {
        setViewMode('LEADERBOARD');
      } else if (tab === 'collaborators' || tab === 'team') {
        setViewMode('CRM');
        setActiveTab('profile');
      } else if (['messages', 'samples', 'performance', 'profile'].includes(tab)) {
        setViewMode('CRM');
        setActiveTab(tab as any);
      }
    }
  }, [searchParams, selectedKolId]);

  // Load real data from backend
  // Load real data from backend
  const loadBackendData = useCallback(async (silent = false) => {
    if (silent && sampleLoadPending.current) return;
    sampleLoadPending.current = true;
    const sequence = ++sampleLoadSequence.current;
    if (!silent) setLoadingBackendData(true);
    try {
// 1. Fetch conversations, sample requests, and store members in parallel
      const [sampleRes, statsRes, convsRes, membersRes]: [any, any, any, any] = await Promise.all([
        api.get('/sample-requests/shop', { headers: { 'x-skip-cache': 'true' } }).catch(error => { if (silent) throw error; return null; }),
        api.get('/sample-requests/shop/stats', { headers: { 'x-skip-cache': 'true' } }).catch(error => { if (silent) throw error; return null; }),
        api.get('/chat/conversations', { headers: { 'x-skip-cache': 'true' } }).catch(error => { if (silent) throw error; return []; }),
        api.get('/store-collaborators/shop', { headers: { 'x-skip-cache': 'true' } }).catch(error => { if (silent) throw error; return {}; }),
      ]);

      const parsedConvs = Array.isArray(convsRes) ? convsRes : convsRes?.data || [];
      if (!isMountedRef.current || sequence !== sampleLoadSequence.current) return;
      const sampleResponse = sampleRes?.data ?? sampleRes;
      if (silent && !Array.isArray(sampleResponse)) return;
      setRawConversations(parsedConvs);
      const sampleData = Array.isArray(sampleResponse) ? sampleResponse : [];
      setSampleRequestsUnavailable(!Array.isArray(sampleResponse));
      const sampleStatsByKol: Record<string, { total: number; pending: number; completed: number }> = {};
      const requestKols: PartnerKol[] = [];
      let grouped: Record<string, SampleRequestItem[]> = {};

      if (Array.isArray(sampleData)) {
        grouped = {};
        sampleData.forEach((item: any) => {
          const kolId = item.collaboratorId || item.collaborator?.id || 'kol-unknown';
          const transformed: SampleRequestItem = {
            hasUnreadNotification: item.hasUnreadNotification === true,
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
              avatarUrl: partnerAvatar(item.collaborator?.avatarUrl, item.collaborator?.collaboratorProfile?.avatarUrl),
              tier: item.collaborator?.collaboratorProfile?.tier?.name || 'Mới',
            },
            productVariantName: item.productVariant?.name,
          };
          if (!grouped[kolId]) grouped[kolId] = [];
          if (!grouped[kolId].some((s) => s.id === transformed.id)) {
            // Preserve the endpoint's newest-first creation order.
            grouped[kolId].push(transformed);
          }
          const currentStats = sampleStatsByKol[kolId] || (sampleStatsByKol[kolId] = { total: 0, pending: 0, completed: 0 });
          currentStats.total += 1;
          if (item.status === 'PENDING') currentStats.pending += 1;
          if (item.status === 'COMPLETED') currentStats.completed += 1;
        });
        setSamplesMap(grouped);

        sampleData
          .filter((item: any) => item.collaborator?.id)
          .forEach((item: any) => {
            const creator = item.collaborator;
            const profile = creator.collaboratorProfile || {};
            const channel = item.socialChannel;
            const requestStats = sampleStatsByKol[creator.id] || { total: 0, pending: 0, completed: 0 };
            requestKols.push({
              id: creator.id,
              fullName: creator.fullName || 'Nhà sáng tạo SCANMS',
              email: creator.email || '',
              phone: creator.phoneNumber || undefined,
              avatarUrl: partnerAvatar(creator.avatarUrl, profile.avatarUrl),
              tier: normalizePartnerTier(profile.tier),
              handle: channel?.channelName ? `@${channel.channelName.trim().replace(/^@+/, '')}` : undefined,
              primaryChannel: channel ? {
                platform: (channel.platformName?.toUpperCase() as any) || 'TIKTOK',
                url: channel.channelUrl || '',
                followers: Number(channel.followerCount ?? profile.totalFollowers ?? 0),
              engagementRate: channel.engagementRate,
              } : undefined,
              kycStatus: profile.kycStatus || 'PENDING',
              stats: {
                totalRevenue: 0,
                totalOrders: 0,
                sampleRequestsCount: requestStats.total,
                pendingSamplesCount: requestStats.pending,
                completedVideosCount: requestStats.completed,
              },
            });
          });
      }

      // 2. Load StoreCollaborator buckets (APPROVED + PENDING + REJECTED/TERMINATED/BLOCKED)
      const membersBody = membersRes?.data || membersRes;
      if (membersBody?.store?.id) {
        setOwnedStore(membersBody.store);
        void couponService
          .getStoreCoupons(membersBody.store.id, { limit: 100 })
          .then((res: any) => {
            if (!isMountedRef.current) return;
            const rows: CouponItem[] = res?.data?.data || res?.data?.items || res?.items || res?.data || res || [];
            if (!Array.isArray(rows)) return;
            const groupedCoupons: Record<string, CouponItem[]> = {};
            for (const c of rows) {
              const cid = c.collaboratorId || c.collaborator?.id;
              if (!cid) continue;
              if (!groupedCoupons[cid]) groupedCoupons[cid] = [];
              groupedCoupons[cid].push(c);
            }
            setCouponsByKolId(groupedCoupons);
            if (lastShopKolHubSnapshot) {
              lastShopKolHubSnapshot.couponsByKolId = groupedCoupons;
            }
          })
          .catch(() => undefined);
      }

      const mapStoreRelationToPartner = (
        m: any,
        idx: number,
        forcedStatus?: PartnerKol['cooperationStatus'],
      ): PartnerKol => {
        const c = m.collaborator || {};
        const profile = c.collaboratorProfile || {};
        const channel = c.socialChannels?.[0];
        const cid = c.id || m.collaboratorId || `collab-${idx}`;
        return {
          id: cid,
          fullName: c.fullName || 'Nhà Sáng Tạo SCANMS',
          email: c.email || '',
          phone: c.phoneNumber || undefined,
          avatarUrl: partnerAvatar(c.avatarUrl, profile.avatarUrl),
          tier: normalizePartnerTier(profile.tier),
          handle: channel?.channelName ? `@${channel.channelName.trim().replace(/^@+/, '')}` : undefined,
          primaryChannel: channel ? {
            platform: channel.platformName?.toUpperCase() as any,
            url: channel.channelUrl || '',
            followers: Number(channel.followerCount ?? profile.totalFollowers ?? 0),
            engagementRate: channel.engagementRate,
          } : undefined,
          socialChannels: (c.socialChannels || []).map((sc: any) => ({
            platform: sc.platformName?.toUpperCase() as any,
            url: sc.channelUrl,
            handle: sc.channelName ? `@${sc.channelName.trim().replace(/^@+/, '')}` : undefined,
            followers: Number(sc.followerCount ?? profile.totalFollowers ?? 0),
            isVerified: sc.isVerified,
            engagementRate: sc.engagementRate,
          })),
          kycStatus: profile.kycStatus || undefined,
          commissionRate: undefined,
          statsAvailable: Boolean(m.stats),
          stats: {
            totalRevenue: Number(m.stats?.totalRevenue ?? 0),
            totalOrders: Number(m.stats?.totalOrders ?? 0),
            sampleRequestsCount: sampleStatsByKol[cid]?.total || 0,
            pendingSamplesCount: sampleStatsByKol[cid]?.pending || 0,
            completedVideosCount: Number(m.stats?.completedVideosCount ?? sampleStatsByKol[cid]?.completed ?? 0),
          },
          cooperationId: m.id,
          cooperationStatus: forcedStatus || m.status,
          requestedByKol: Boolean(m.requestedByKol),
          cooperationNote: m.note ?? null,
          cooperationUpdatedAt: m.updatedAt || m.createdAt,
          hasCooperationHistory: Boolean(m.hasHistory),
        };
      };

      const backendKols: PartnerKol[] = Array.isArray(membersBody?.members)
        ? membersBody.members.map((m: any, idx: number) => mapStoreRelationToPartner(m, idx, 'APPROVED'))
        : [];
      const pendingCoopKols: PartnerKol[] = Array.isArray(membersBody?.pendingRequests)
        ? membersBody.pendingRequests.map((m: any, idx: number) => mapStoreRelationToPartner(m, idx, 'PENDING'))
        : [];
      const closedCoopKols: PartnerKol[] = Array.isArray(membersBody?.closedRelations)
        ? membersBody.closedRelations.map((m: any, idx: number) => mapStoreRelationToPartner(m, idx))
        : [];

      const coopByKolId = new Map<string, PartnerKol>(
        [...backendKols, ...pendingCoopKols, ...closedCoopKols].map((k) => [k.id, k]),
      );

      // 3. Load active verified creators from backend database
      let dbKols: PartnerKol[] = [];
      try {
        const creatorsRes: any = await api.get('/chat/search-collaborators', { headers: { 'x-skip-cache': '1' } });
        const creatorsData = creatorsRes?.data || creatorsRes;
        if (Array.isArray(creatorsData) && creatorsData.length > 0) {
          dbKols = creatorsData.map((c: any) => {
            const profile = c.collaboratorProfile || {};
            const channel = c.socialChannels?.[0];
            return {
              id: c.id,
              fullName: c.fullName || 'Nhà Sáng Tạo SCANMS',
              email: c.email || '',
              phone: c.phoneNumber || '',
              avatarUrl: partnerAvatar(c.avatarUrl, profile.avatarUrl),
              tier: normalizePartnerTier(profile.tier),
              handle: channel?.channelName ? `@${channel.channelName.trim().replace(/^@+/, '')}` : undefined,
              primaryChannel: channel
                ? {
                    platform: channel.platformName?.toUpperCase() as any,
                    url: channel.channelUrl || '',
                    followers: Number(channel.followerCount ?? profile.totalFollowers ?? 0),
              engagementRate: channel.engagementRate,
                  }
                : undefined,
              socialChannels: (c.socialChannels || []).map((sc: any) => ({
                platform: sc.platformName?.toUpperCase() as any,
                url: sc.channelUrl,
                handle: sc.channelName ? `@${sc.channelName.trim().replace(/^@+/, '')}` : undefined,
                followers: Number(sc.followerCount ?? profile.totalFollowers ?? 0),
                isVerified: sc.isVerified,
                engagementRate: sc.engagementRate,
              })),
              kycStatus: profile.kycStatus || undefined,
              commissionRate: undefined,
              stats: {
                totalRevenue: Number(c.stats?.totalRevenue ?? 0),
                totalOrders: Number(c.stats?.totalOrders ?? 0),
                sampleRequestsCount: sampleStatsByKol[c.id]?.total || 0,
                pendingSamplesCount: sampleStatsByKol[c.id]?.pending || 0,
                completedVideosCount: sampleStatsByKol[c.id]?.completed || 0,
              },
            };
          });
        }
      } catch {
        dbKols = [];
      }
      if (!isMountedRef.current || sequence !== sampleLoadSequence.current) return;

      // 4. Load active conversations with collaborators (real chat history)
      const convsList = Array.isArray(convsRes) ? convsRes : convsRes?.data || [];
      const convKols: PartnerKol[] = [];

      convsList.forEach((conv: any) => {
        const c = conv.collaborator;
        if (!c || !c.id) return;
        const profile = c.collaboratorProfile || {};
        const channel = c.socialChannels?.[0];
        const lastMsg = conv.chatMessages?.[0];
        const lastText = getChatMessagePreview(lastMsg?.messageText, lastMsg?.mediaName);
        const lastDate = conv.lastMessageAt || lastMsg?.createdAt || conv.updatedAt || conv.createdAt;
        const lastTimestamp = lastDate ? new Date(lastDate).getTime() : 0;
        const unreadCount = Number(conv._count?.chatMessages || (lastMsg && !lastMsg.isRead ? 1 : 0));

        convKols.push({
          id: c.id,
          fullName: c.fullName || 'Nhà Sáng Tạo SCANMS',
          email: c.email || '',
          phone: c.phoneNumber || '',
          avatarUrl: partnerAvatar(c.avatarUrl, profile.avatarUrl),
          tier: normalizePartnerTier(profile.tier),
          handle: channel?.channelName ? `@${channel.channelName.trim().replace(/^@+/, '')}` : undefined,
          primaryChannel: channel ? {
            platform: channel.platformName?.toUpperCase() as any,
            url: channel.channelUrl || '',
            followers: Number(channel.followerCount ?? profile.totalFollowers ?? 0),
              engagementRate: channel.engagementRate,
          } : undefined,
          socialChannels: (c.socialChannels || []).map((sc: any) => ({
            platform: sc.platformName?.toUpperCase() as any,
            url: sc.channelUrl,
            handle: sc.channelName ? `@${sc.channelName.trim().replace(/^@+/, '')}` : undefined,
            followers: Number(sc.followerCount ?? profile.totalFollowers ?? 0),
            isVerified: sc.isVerified,
                engagementRate: sc.engagementRate,
          })),
          kycStatus: profile.kycStatus || undefined,
          commissionRate: undefined,
          stats: {
            totalRevenue: Number(c.stats?.totalRevenue ?? 0),
            totalOrders: Number(c.stats?.totalOrders ?? 0),
            sampleRequestsCount: sampleStatsByKol[c.id]?.total || 0,
            pendingSamplesCount: sampleStatsByKol[c.id]?.pending || 0,
            completedVideosCount: sampleStatsByKol[c.id]?.completed || 0,
          },
          lastMessage: lastText,
          lastMessageTime: formatConvTime(lastDate),
          lastMessageTimestamp: lastTimestamp,
          unreadCount,
        });
      });

      // 4. Merge all active collaborators (Chat Conversations + Sample Requests + Store Relations)
      const mergedMap = new Map<string, PartnerKol>();
      const directoryAvatars = new Map(dbKols.map(k => [k.id, k.avatarUrl]));
      const measuredMembers = new Map(backendKols.map(member => [member.id, member]));
      const upsertPartner = (candidate: PartnerKol) => {
        const existing = mergedMap.get(candidate.id);
        if (!existing) {
          mergedMap.set(candidate.id, candidate);
          return;
        }
        mergedMap.set(candidate.id, {
          ...candidate,
          ...existing,
          email: existing.email || candidate.email,
          phone: existing.phone || candidate.phone,
          avatarUrl: existing.avatarUrl || candidate.avatarUrl,
          tier: existing.tier || candidate.tier,
          handle: existing.handle || candidate.handle,
          primaryChannel: existing.primaryChannel || candidate.primaryChannel,
          socialChannels: existing.socialChannels?.length ? existing.socialChannels : candidate.socialChannels,
          kycStatus: existing.kycStatus || candidate.kycStatus,
          statsAvailable: existing.statsAvailable || candidate.statsAvailable,
          stats: {
            totalRevenue: Math.max(existing.stats.totalRevenue, candidate.stats.totalRevenue),
            totalOrders: Math.max(existing.stats.totalOrders, candidate.stats.totalOrders),
            sampleRequestsCount: Math.max(existing.stats.sampleRequestsCount, candidate.stats.sampleRequestsCount),
            pendingSamplesCount: Math.max(existing.stats.pendingSamplesCount, candidate.stats.pendingSamplesCount),
            completedVideosCount: Math.max(existing.stats.completedVideosCount, candidate.stats.completedVideosCount),
          },
          cooperationId: candidate.cooperationId || existing.cooperationId,
          cooperationStatus: candidate.cooperationStatus || existing.cooperationStatus,
          requestedByKol: candidate.requestedByKol ?? existing.requestedByKol,
          cooperationNote: candidate.cooperationNote ?? existing.cooperationNote,
          cooperationUpdatedAt: candidate.cooperationUpdatedAt || existing.cooperationUpdatedAt,
          hasCooperationHistory: Boolean(existing.hasCooperationHistory || candidate.hasCooperationHistory),
        });
      };

      // Active chats
      convKols.forEach((k) => {
        if ((k.lastMessageTimestamp ?? 0) > 0 || (k.lastMessage && k.lastMessage.trim().length > 0)) {
          upsertPartner({ ...k, hasCooperationHistory: true });
        }
      });

      // Sample requests
      requestKols.forEach((k) => {
        if (k.stats.pendingSamplesCount > 0 || k.stats.sampleRequestsCount > 0) {
          upsertPartner({ ...k, hasCooperationHistory: true });
        }
      });

      // Approved, Pending & Closed StoreCollaborator relations (never lose AI Radar invites or accepted KOLs!)
      [...backendKols, ...pendingCoopKols, ...closedCoopKols].forEach(upsertPartner);

      const currentSearchParams = new URLSearchParams(window.location.search);
      const currentKolParam = currentSearchParams.get('kol');
      const currentTab = currentSearchParams.get('tab') || 'messages';

      if (currentKolParam && !mergedMap.has(currentKolParam)) {
        const found = [...dbKols, ...backendKols, ...pendingCoopKols, ...closedCoopKols].find(
          (k) => k.id === currentKolParam,
        );
        if (found) mergedMap.set(found.id, found);
      }

      // Enrich final list with latest StoreCollaborator state & sort by latest interaction
      const allKols = Array.from(mergedMap.values())
        .map((kol) => {
          const coop = coopByKolId.get(kol.id);
          const measured = measuredMembers.get(kol.id);
          const hasHistory = Boolean(
            kol.hasCooperationHistory ||
              coop?.hasCooperationHistory ||
              (kol.lastMessageTimestamp ?? 0) > 0 ||
              kol.stats.sampleRequestsCount > 0,
          );
          return {
            ...kol,
            avatarUrl: directoryAvatars.get(kol.id) || kol.avatarUrl,
            stats: measured?.stats || kol.stats,
            statsAvailable: measured?.statsAvailable || kol.statsAvailable || false,
            tier: measured?.tier || kol.tier,
            cooperationId: coop?.cooperationId || kol.cooperationId,
            cooperationStatus: coop?.cooperationStatus || kol.cooperationStatus,
            requestedByKol: coop?.requestedByKol ?? kol.requestedByKol,
            cooperationNote: coop?.cooperationNote ?? kol.cooperationNote,
            cooperationUpdatedAt: coop?.cooperationUpdatedAt || kol.cooperationUpdatedAt,
            hasCooperationHistory: hasHistory,
          };
        })
        .sort((a, b) => {
          const timeA = Math.max(a.lastMessageTimestamp || 0, Date.parse(a.cooperationUpdatedAt || '') || 0);
          const timeB = Math.max(b.lastMessageTimestamp || 0, Date.parse(b.cooperationUpdatedAt || '') || 0);
          return timeB - timeA;
        });

      setKols(allKols);
      lastShopKolHubSnapshot = {
        kols: allKols,
        rawConversations: parsedConvs,
        samplesMap: grouped,
        sampleProgramStats: statsRes?.data || statsRes || null,
        couponsByKolId: lastShopKolHubSnapshot?.couponsByKolId || {},
      };
      setAllPlatformKols(Array.from(new Map([...dbKols, ...backendKols].map(kol => [kol.id, kol])).values()).map(kol => {
        const coop = coopByKolId.get(kol.id);
        return {
          ...kol,
          avatarUrl: directoryAvatars.get(kol.id) || kol.avatarUrl,
          stats: measuredMembers.get(kol.id)?.stats || kol.stats,
          statsAvailable: measuredMembers.get(kol.id)?.statsAvailable || false,
          tier: measuredMembers.get(kol.id)?.tier || kol.tier,
          cooperationId: coop?.cooperationId || kol.cooperationId,
          cooperationStatus: coop?.cooperationStatus || kol.cooperationStatus,
          requestedByKol: coop?.requestedByKol ?? kol.requestedByKol,
        };
      }));

      if (!isMountedRef.current || sequence !== sampleLoadSequence.current) return;

      if (allKols.length > 0) {
        const visibleDefault = allKols.find(
          (k) =>
            k.cooperationStatus !== 'REJECTED' &&
            k.cooperationStatus !== 'TERMINATED' &&
            k.cooperationStatus !== 'BLOCKED' ||
            k.hasCooperationHistory,
        );
        const targetKolId =
          currentKolParam && allKols.some((k) => k.id === currentKolParam)
            ? currentKolParam
            : (visibleDefault?.id || allKols[0].id);
        setSelectedKolId(targetKolId);

        const targetObj = allKols.find((k) => k.id === targetKolId);
        if (
          currentKolParam &&
          targetObj &&
          (targetObj.cooperationStatus === 'REJECTED' ||
            targetObj.cooperationStatus === 'TERMINATED' ||
            targetObj.cooperationStatus === 'BLOCKED') &&
          !targetObj.hasCooperationHistory
        ) {
          setFilterTag('CLOSED');
        }

        // Anti Bounce-Back: CHỈ đồng bộ kol vào URL nếu đang ở tab CRM (messages, samples, performance, profile).
        const isCrmTab = ['messages', 'samples', 'performance', 'profile'].includes(currentTab);
        if (isCrmTab && !currentKolParam) {
          setSearchParams((prev) => {
            const next = new URLSearchParams(prev);
            next.set('kol', targetKolId);
            if (!next.get('tab')) next.set('tab', currentTab);
            return next;
          }, { replace: true });
        }
      } else {
        setSelectedKolId('');
      }
    } catch {
      if (!isMountedRef.current || sequence !== sampleLoadSequence.current) return;
      if (silent) return;
      setKols([]);
      setSamplesMap({});
      setSampleRequestsUnavailable(true);
      setTrackingModalItem(null);
      toast.error('Chưa tải được thông tin nhận hàng mới nhất. Vui lòng làm mới danh sách mẫu.');
    } finally {
      if (isMountedRef.current && sequence === sampleLoadSequence.current) {
        sampleLoadPending.current = false;
        setLoadingBackendData(false);
      }
    }
  }, []);

  useEffect(() => {
    loadBackendData();
    const onCoopChanged = () => void loadBackendData();
    window.addEventListener('scanms_cooperation_changed', onCoopChanged);
    return () => window.removeEventListener('scanms_cooperation_changed', onCoopChanged);
  }, [loadBackendData]);

  useVisibleRefresh(() => loadBackendData(true), viewMode === 'CRM'
    && !loadingBackendData && !updatingSample && processingSampleIds.length === 0 && !actingCoopKolId);

  // A DOM event from another account/browser cannot reach this window.
  // Refresh only cooperation state, keeping chat, selection and drafts intact.
  const cooperationRefreshScope = `${localStorage.getItem('token') || ''}:${localStorage.getItem('current_store_id') || ''}`;
  const hasPendingCooperation = kols.some((kol) => kol.cooperationStatus === 'PENDING');
  useEffect(() => {
    let active = true;
    let busy = false;
    const refresh = async () => {
      if (!active || busy || document.hidden || loadingBackendData) return;
      busy = true;
      const dataVersion = sampleLoadSequence.current;
      try {
        const response: any = await api.get('/store-collaborators/shop', { headers: { 'x-skip-cache': 'true' } });
        const body = response?.data ?? response;
        if (!active || dataVersion !== sampleLoadSequence.current || cooperationRefreshScope !== `${localStorage.getItem('token') || ''}:${localStorage.getItem('current_store_id') || ''}`) return;
        if (!Array.isArray(body?.members) || !Array.isArray(body?.pendingRequests)) return;
        const relations = [...body.members, ...body.pendingRequests, ...(body.closedRelations || [])];
        const byId = new Map(relations.map((relation: any) => [relation.collaboratorId || relation.collaborator?.id, relation]));
        const update = (list: PartnerKol[]) => list.map((kol) => {
          const relation: any = byId.get(kol.id);
          if (!relation) return kol;
          return { ...kol, cooperationId: relation.id, cooperationStatus: relation.status,
            requestedByKol: relation.requestedByKol, cooperationNote: relation.note,
            cooperationUpdatedAt: relation.updatedAt || relation.createdAt };
        });
        setKols(update);
        setAllPlatformKols(update);
        if (lastShopKolHubSnapshot) lastShopKolHubSnapshot.kols = update(lastShopKolHubSnapshot.kols);
      } catch {
        // Keep the last confirmed state while offline; retry on the next tick.
      } finally { busy = false; }
    };
    const onVisible = () => { if (!document.hidden) void refresh(); };
    const timer = window.setInterval(() => void refresh(), hasPendingCooperation ? 3000 : 15000);
    window.addEventListener('focus', onVisible);
    window.addEventListener('pageshow', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('focus', onVisible);
      window.removeEventListener('pageshow', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [cooperationRefreshScope, hasPendingCooperation, loadingBackendData]);

  useEffect(() => {
    setTrackingModalItem(current => current ? Object.values(samplesMap).flat().find(item => item.id === current.id) || null : null);
  }, [samplesMap]);

  // Selected Kol Object
  const selectedKol = useMemo(() => {
    return kols.find((k) => k.id === selectedKolId) || kols[0] || null;
  }, [kols, selectedKolId]);


  useEffect(() => {
    const openDealParam = searchParams.get('openDeal');
    if (openDealParam !== '1' || !selectedKol) return;
    const isClosed =
      selectedKol.cooperationStatus === 'CANCELLED' || selectedKol.cooperationStatus === 'REJECTED' ||
      selectedKol.cooperationStatus === 'TERMINATED' ||
      selectedKol.cooperationStatus === 'BLOCKED';
    if (!isClosed) {
      setIsAiMatchingMode(false);
      setViewMode('CRM');
      setShowExclusiveDealModal(true);
    }
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('openDeal');
      return next;
    }, { replace: true });
  }, [searchParams, selectedKol, setSearchParams]);

  const kolOrdersCacheRef = useRef<
    Record<string, { items: any[]; summary: { totalOrders: number; totalRevenue: number; accruedCommission: number } | null; totalPages: number; timestamp: number }>
  >({});

  useEffect(() => {
    let active = true;
    setPerformanceError('');
    if (activeTab === 'performance' && selectedKol?.id) {
      const cacheKey = `${selectedKol.id}:${performanceRange}:${performanceStatus}:${performancePage}:${performanceRefresh}`;
      const cached = kolOrdersCacheRef.current[cacheKey];
      const now = Date.now();
      if (cached && now - cached.timestamp < 180000) {
        setKolOrders(cached.items);
        setKolPerformance(cached.summary);
        setPerformancePages(cached.totalPages);
        setLoadingKolOrders(false);
        return;
      }
      setLoadingKolOrders(true);
      analyticsService
        .getShopKolOrders(selectedKol.id, { limit: 10, page: performancePage, period: performanceRange, status: performanceStatus }, true)
        .then((res) => {
          if (!active) return;
          const items = res?.items || [];
          const summary = res?.summary ?? null;
          const totalPages = res?.totalPages ?? 0;
          kolOrdersCacheRef.current[cacheKey] = { items, summary, totalPages, timestamp: Date.now() };
          setKolOrders(items);
          setKolPerformance(summary);
          setPerformancePages(totalPages);
        })
        .catch((err) => {
          if (!active) return;
          setPerformanceError(err?.message || 'Không tải được hiệu suất KOL.');
          if (!cached) setKolOrders([]);
        })
        .finally(() => {
          if (active) setLoadingKolOrders(false);
        });
    }
    return () => { active = false; };
  }, [activeTab, selectedKol?.id, performancePage, performanceRange, performanceStatus, performanceRefresh]);

  useEffect(() => { setPerformancePage(1); setPerformanceStatus('ALL'); }, [selectedKol?.id]);

  // Multi-channel list for selected KOL
  const allChannels = useMemo(() => {
    if (!selectedKol) return [];
    const list: Array<{ platform: string; url: string; handle: string; followers: number }> = [];
    if (selectedKol.socialChannels && selectedKol.socialChannels.length > 0) {
      selectedKol.socialChannels.forEach((sc) => {
        list.push({
          platform: sc.platform,
          url: sc.url,
          handle: sc.handle || selectedKol.handle || '@kenh',
          followers: sc.followers,
        });
      });
    } else if (selectedKol.primaryChannel) {
      list.push({
        platform: selectedKol.primaryChannel.platform,
        url: selectedKol.primaryChannel.url,
        handle: selectedKol.handle || '@kenh',
        followers: selectedKol.primaryChannel.followers,
      });
    }
    return list;
  }, [selectedKol]);

  const sandboxStates = useSandboxSampleStates(Object.values(samplesMap).flat().flatMap(sample =>
    isSandboxShipment(sample) ? [sample.shippingCharges!.find(charge => charge.environment === 'TEST')!.trackingNumber] : [],
  ));
  const displaySampleStatus = useCallback((sample: SampleRequestItem) => sampleDisplayStatus(sample,
    sandboxStates[sample.shippingCharges?.find(charge => charge.environment === 'TEST')?.trackingNumber || '']?.state,
  ), [sandboxStates]);
  const pendingVideosByKol = useMemo(() => new Map(
    kols.map(({ id }) => [id, (samplesMap[id] || []).filter(sample => displaySampleStatus(sample) === 'VIDEO_SUBMITTED').length]),
  ), [kols, samplesMap, displaySampleStatus]);
  const selectedPendingVideos = pendingVideosByKol.get(selectedKol?.id || '') || 0;
  const selectedSampleActionCount = (samplesMap[selectedKol?.id] || []).filter(sample =>
    ['PENDING', 'VIDEO_SUBMITTED', 'APPEALED'].includes(displaySampleStatus(sample)),
  ).length;

  const hasSampleAlert = selectedSampleActionCount > 0 || (samplesMap[selectedKol?.id] || []).some(
    sample => sample.hasUnreadNotification || ['APPROVED', 'DELIVERY_ISSUE'].includes(displaySampleStatus(sample)),
  );

  const pendingSamplesByKol = useMemo(() => new Map(
    kols.map(({ id }) => [id, (samplesMap[id] || []).filter(sample => sample.status === 'PENDING').length]),
  ), [kols, samplesMap]);

  const activity = useQuery({
    queryKey: ['shop-kol-activity', ownedStore?.id],
    enabled: Boolean(ownedStore?.id),
    refetchInterval: 15000,
    queryFn: async ({ signal }) => {
      const [chatResponse, dealResponse] = await Promise.all([
        api.get('/chat/conversations', { signal, headers: { 'x-skip-cache': '1' } }),
        api.get('/affiliate-deals/shop', { signal, headers: { 'x-skip-cache': '1' } }),
      ]);
      const chats = chatResponse?.data?.data ?? chatResponse?.data ?? chatResponse;
      const deals = dealResponse?.data?.data ?? dealResponse?.data ?? dealResponse;
      const byKol = new Map<string, { unread: number; deals: number; last: number }>();
      const row = (id: string) => {
        const current = byKol.get(id) || { unread: 0, deals: 0, last: 0 };
        byKol.set(id, current);
        return current;
      };
      for (const chat of Array.isArray(chats) ? chats : []) {
        const kolId = chat.collaboratorId || chat.collaborator?.id;
        if (chat.store?.id !== ownedStore?.id || !kolId) continue;
        const item = row(kolId);
        item.unread += Number(chat._count?.chatMessages || 0);
        item.last = Math.max(item.last, Date.parse(chat.lastMessageAt || chat.chatMessages?.[0]?.createdAt || '') || 0);
      }
      for (const deal of Array.isArray(deals) ? deals : []) {
        if (deal.storeId !== ownedStore?.id || !deal.collaboratorId) continue;
        const item = row(deal.collaboratorId);
        if (deal.status === 'PENDING' && !deal.initiatedById) item.deals++;
        item.last = Math.max(item.last, Date.parse(deal.updatedAt || deal.createdAt || '') || 0);
      }
      return byKol;
    },
  });
  const badges = (kol: PartnerKol) => {
    const row = activity.data?.get(kol.id);
    const unread = activity.data ? row?.unread || 0 : kol.unreadCount || 0;
    const pending = [
      pendingVideosByKol.get(kol.id) ? `${pendingVideosByKol.get(kol.id)} video mẫu chờ duyệt` : '',
      kol.cooperationStatus === 'PENDING' ? (kol.requestedByKol ? 'KOL xin hợp tác' : 'Chờ KOL phản hồi') : '',
      unread ? `${unread} tin chưa đọc` : '',
      row?.deals ? `${row.deals} đề xuất VIP` : '',
      samplesMap[kol.id]?.some(sample => ['PENDING', 'APPEALED'].includes(displaySampleStatus(sample))) ? 'Hồ sơ mẫu cần xử lý' : '',
      couponsByKolId[kol.id]?.some(coupon => coupon.status === 'PENDING_APPROVAL') ? 'Đề xuất mã' : '',
    ];
    return pending.filter(Boolean);
  };
  const latestActivity = (kol: PartnerKol) => Math.max(
    activity.data?.get(kol.id)?.last || 0,
    kol.lastMessageTimestamp || 0,
    Date.parse(kol.cooperationUpdatedAt || '') || 0,
    ...(samplesMap[kol.id] || []).map(sample => Date.parse(sample.videoSubmittedAt || sample.createdAt || '') || 0),
    ...(couponsByKolId[kol.id] || []).map(coupon => Date.parse(coupon.createdAt) || 0),
  );

  const searchedKols = useMemo(() => {
    const query = searchQuery.toLowerCase().trim();
    return query ? kols.filter(kol =>
      kol.fullName.toLowerCase().includes(query) ||
      kol.email.toLowerCase().includes(query) ||
      kol.handle?.toLowerCase().includes(query),
    ) : kols;
  }, [kols, searchQuery]);
  const filteredKols = searchedKols.filter((kol) => {

      const isClosed =
        kol.cooperationStatus === 'CANCELLED' || kol.cooperationStatus === 'REJECTED' ||
        kol.cooperationStatus === 'TERMINATED' ||
        kol.cooperationStatus === 'BLOCKED';

      if (filterTag === 'PENDING') {
        return badges(kol).length > 0;
      }
      if (filterTag === 'HANDLED') {
        return badges(kol).length === 0;
      }
      if (filterTag === 'PENDING_SAMPLE') {
        return Boolean(pendingSamplesByKol.get(kol.id));
      }
      if (filterTag === 'CLOSED') {
        return isClosed;
      }
      // ALL: hide unhistoried REJECTED / TERMINATED / BLOCKED from active inbox per A3
      if (isClosed && !kol.hasCooperationHistory) {
        return false;
      }
      return true;
    }).sort((a, b) => latestActivity(b) - latestActivity(a));

  const closedCoopCount = useMemo(
    () =>
      kols.filter(
        (k) =>
          k.cooperationStatus === 'CANCELLED' || k.cooperationStatus === 'REJECTED' ||
          k.cooperationStatus === 'TERMINATED' ||
          k.cooperationStatus === 'BLOCKED',
      ).length,
    [kols],
  );

  const [leaderPeriod, setLeaderPeriod] = useState<Period>('all');
  const { from, to } = periodRange(leaderPeriod);
  const storeKey = ownedStore?.id;
  const periodStats = useQuery({
    queryKey: ['kol-ranking', storeKey, from, to],
    enabled: !!storeKey && !!from && viewMode === 'LEADERBOARD' && !isAiMatchingMode,
    queryFn: async ({ signal }) => {
      const response: any = await api.get('/store-collaborators/shop', {
        params: { storeId: storeKey, from, to }, signal, headers: { 'x-skip-cache': 'true' },
      });
      const { members, period } = response?.data ?? response;
      if (period?.from !== from || period?.to !== to) throw new Error('Khoảng thời gian chưa được áp dụng');
      if (!Array.isArray(members)) throw new Error('Không tải được số liệu KOL');
      return new Map<string, Pick<PartnerKol['stats'], 'totalRevenue' | 'totalOrders' | 'completedVideosCount'>>(
        members.map(m => [m.collaboratorId, m.stats])
      );
    },
    retry: 1,
  });
  const filteredStats = from ? periodStats.data : undefined;
  const sortedLeaderboardKols = useMemo(() => {
    const source = allPlatformKols.length > 0 ? allPlatformKols : kols;
    if (from && !filteredStats) return [];
    const leaders = !filteredStats ? source : source.map(kol => {
      const stats = filteredStats.get(kol.id);
      return { ...kol, statsAvailable: !!stats, stats: { ...kol.stats,
        totalRevenue: stats?.totalRevenue ?? 0, totalOrders: stats?.totalOrders ?? 0,
        completedVideosCount: stats?.completedVideosCount ?? 0 } };
    });
    return leaders.filter(kol => (leaderTier === 'ALL' || normalizePartnerTier(kol.tier) === leaderTier) && `${kol.fullName} ${kol.email} ${kol.handle || ''}`.toLocaleLowerCase('vi').includes(leaderSearch.trim().toLocaleLowerCase('vi'))).sort((a,b) => Number(!!b.statsAvailable)-Number(!!a.statsAvailable) || (leaderSort === 'ORDERS' ? b.stats.totalOrders-a.stats.totalOrders : b.stats.totalRevenue-a.stats.totalRevenue));
  }, [allPlatformKols, kols, leaderSearch, leaderTier, leaderSort, from, filteredStats]);

  const [leaderAscending, setLeaderAscending] = useState(false);
  const leaderPages = Math.ceil(sortedLeaderboardKols.length / 10);
  const firstPageNumber = Math.max(1, Math.min(leaderPage - 2, leaderPages - 4));
  const { maxRevenue, rankedRows } = useMemo(() => {
    const rows = sortedLeaderboardKols.map((kol, index) => ({ kol, rank: index + 1 }));
    const measured = rows.filter(row => row.kol.statsAvailable);
    return {
      maxRevenue: measured.reduce((max, row) => Math.max(max, row.kol.stats.totalRevenue), 0),
      rankedRows: leaderAscending ? [...measured.reverse(), ...rows.slice(measured.length)] : rows,
    };
  }, [sortedLeaderboardKols, leaderAscending]);

  const sortLeaders = (metric: string) => {
    setLeaderAscending(metric === leaderSort && !leaderAscending);
    setLeaderSort(metric);
    setLeaderPage(1);
  };

  useEffect(() => { setLeaderPage(page => Math.min(page, Math.max(1, Math.ceil(sortedLeaderboardKols.length / 10)))); }, [sortedLeaderboardKols.length]);

  // Selected KOL Samples
  const currentKolSamples = useMemo(() => {
    const list = samplesMap[selectedKol?.id] || [];
    if (sampleFilter === 'ALL') return list;
    return list.filter((s) => displaySampleStatus(s) === sampleFilter);
  }, [samplesMap, selectedKol, sampleFilter, displaySampleStatus]);

  const [detailId, setDetailId] = useState<string | null>(null);
  const sampleScroll = useRef<HTMLDivElement>(null);
  const listPosition = useRef<{top:number; id:string} | null>(null);
  const detailSample = detailId ? currentKolSamples.find(item => item.id === detailId) : undefined;
  useLayoutEffect(() => {
    listPosition.current = null;
    setDetailId(null);
  }, [selectedKolId, activeTab, viewMode, isAiMatchingMode]);

  useLayoutEffect(() => {
    const pane = sampleScroll.current;
    const saved = listPosition.current;
    if (!pane || !saved) return;
    if (detailSample) {
      pane.scrollTop = 0;
      pane.querySelector<HTMLButtonElement>('[data-sample-back]')?.focus({preventScroll:true});
    } else {
      pane.scrollTop = saved.top;
      pane.querySelector<HTMLButtonElement>(`[data-sample-request-id="${CSS.escape(saved.id)}"] > button`)?.focus({preventScroll:true});
      listPosition.current = null;
      setDetailId(null);
    }
  }, [detailSample?.id]);

  const pendingCreatorCount = kols.filter(kol => badges(kol).length > 0).length;
  const creatorFilterLabelMap = { ALL: 'Tất cả', PENDING: 'Cần xử lý', PENDING_SAMPLE: 'Mẫu mới', CLOSED: 'Đã kết thúc', HANDLED: 'Đã xử lý' };
  const creatorFilterLabel = filterTag === 'ALL' ? 'Bộ lọc' : creatorFilterLabelMap[filterTag];
  const pendingSampleCount = Array.from(pendingSamplesByKol.values()).reduce((total, count) => total + count, 0);
  // Handler: Select KOL
  const setAiMatchingMode = (enabled: boolean) => {
    setIsAiMatchingMode(enabled);
    const params = new URLSearchParams(searchParams);
    if (enabled) {
      params.set('tab', 'radar');
      params.delete('mode');
    } else {
      setViewMode('CRM');
      if (params.get('tab') === 'radar') {
        params.set('tab', 'messages');
      }
      params.delete('mode');
    }
    setSearchParams(params, { replace: true });
  };

  const handleSelectKol = (kolId: string, showPendingSamples = false) => {
    const tab = showPendingSamples ? 'samples' : activeTab;
    if (showPendingSamples) {
      setActiveTab('samples');
      setSampleFilter('PENDING');
    }
    setSelectedKolId(kolId);
    setSearchParams(
      {
        kol: kolId,
        tab,
      },
      { replace: true }
    );
  };

  const handleShowNewSamples = () => {
    setViewMode('CRM');
    setFilterTag('PENDING_SAMPLE');
    const pendingCreators = searchedKols.filter(kol => pendingSamplesByKol.get(kol.id));
    const target = pendingCreators.find(kol => kol.id === selectedKolId) ?? pendingCreators[0];
    if (target) handleSelectKol(target.id, true);
  };

  const openKolProfile = (kolId: string) => {
    setSelectedKolId(kolId);
    setActiveTab('profile');
    setSearchParams(
      { kol: kolId, tab: 'profile' },
      { replace: true }
    );
  };

  // Handler: Change Tab
  const handleTabChange = (tabId: 'messages' | 'samples' | 'performance' | 'profile' | 'deals') => {
    if (tabId === 'deals') {
      setViewMode('ALL_DEALS');
      setSearchParams(
        {
          tab: 'deals',
        },
        { replace: true }
      );
      return;
    }
    setViewMode('CRM');
    setActiveTab(tabId);
    setSearchParams(
      {
        kol: selectedKolId,
        tab: tabId,
      },
      { replace: true }
    );
  };

  // Handler: Approve Sample Request
  const handleApproveSample = async (sampleId: string) => {
    if (sampleDecisionsRef.current.has(sampleId)) return;
    sampleDecisionsRef.current.add(sampleId);
    setProcessingSampleIds([...sampleDecisionsRef.current]);
    try {
      await api.patch(`/sample-requests/${sampleId}/approve`, {});
      // Ignore a list request started before this successful decision.
      sampleLoadSequence.current++;
      setSamplesMap((previous) => Object.fromEntries(Object.entries(previous).map(([kolId, items]) => [
        kolId, items.map(item => item.id === sampleId ? { ...item, status: 'APPROVED' as const } : item),
      ])));
      toast.success('Đã duyệt đơn gửi hàng mẫu cho KOL!');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Không thể duyệt yêu cầu mẫu.');
    } finally {
      await loadBackendData();
      sampleDecisionsRef.current.delete(sampleId);
      if (isMountedRef.current) setProcessingSampleIds([...sampleDecisionsRef.current]);
    }
  };

  // Handler: Reject Sample Request
  const handleRejectSample = async (sampleId: string) => {
    const rejectedReason = window.prompt('Nhập lý do từ chối yêu cầu mẫu:');
    if (!rejectedReason?.trim()) return;
    try {
      await api.patch(`/sample-requests/${sampleId}/reject`, { rejectedReason: rejectedReason.trim() });
      toast.info('Đã từ chối yêu cầu gửi hàng mẫu');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Không thể từ chối yêu cầu mẫu.');
      return;
    }

    setSamplesMap((prev) => {
      const copy = { ...prev };
      Object.keys(copy).forEach((k) => {
        copy[k] = copy[k].map((item) => (item.id === sampleId ? { ...item, status: 'REJECTED' } : item));
      });
      return copy;
    });
  };

  const handleReviewSampleVideo = async (sample: SampleRequestItem, status: 'APPROVED' | 'REJECTED') => {
    const asset = pendingSampleVideo(sample);
    if (!asset) {
      toast.error('Không tìm thấy video đang chờ kiểm duyệt.');
      return;
    }
    if (sampleDecisionsRef.current.has(sample.id)) return;
    const rejectionReason = status === 'REJECTED'
      ? window.prompt('Nhập lý do cần chỉnh sửa video:')?.trim()
      : undefined;
    if (status === 'REJECTED' && !rejectionReason) return;
    sampleDecisionsRef.current.add(sample.id);
    setProcessingSampleIds([...sampleDecisionsRef.current]);
    try {
      await api.patch(`/media/${asset.id}/review`, { status, rejectionReason });
      sampleLoadSequence.current++;
      toast.success(status === 'APPROVED' ? 'Đã nghiệm thu video và hoàn tất yêu cầu mẫu.' : 'Đã gửi yêu cầu chỉnh sửa video cho KOL.');
      await loadBackendData();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Không thể cập nhật kết quả kiểm duyệt video.');
    } finally {
      sampleDecisionsRef.current.delete(sample.id);
      if (isMountedRef.current) setProcessingSampleIds([...sampleDecisionsRef.current]);
    }
  };

  // Handler: Submit Shipping Tracking
  const handleSaveTracking = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!trackingModalItem || (carrierInput !== 'GHN' && !trackingCodeInput.trim())) return;

    setUpdatingSample(true);
    setSampleShippingError('');
    let savedTrackingCode = trackingCodeInput.trim();
    try {
      if (carrierInput === 'GHN') {
        const response: any = await api.post(`/shipping/ghn/create-sample/${trackingModalItem.id}`, { ...Object.fromEntries(new FormData(e.currentTarget)), environment: 'TEST', allowSimulation: true });
        const result = response?.data?.data || response?.data || response;
        savedTrackingCode = result.trackingNumber;
        toast.success(`${result.reused ? 'Dùng lại mã' : 'Đã tạo mã'} ${result.carrier === 'SCANMS' ? 'mô phỏng nội bộ' : 'GHN sandbox'}: ${savedTrackingCode}.`);
        setTrackingModalItem(null);
        await loadBackendData();
        return;
      } else {
        await api.patch(`/sample-requests/${trackingModalItem.id}/ship`, {
          carrier: carrierInput,
          trackingNumber: savedTrackingCode,
        });
      }
      toast.success('Đã cập nhật mã vận đơn và chuyển sang trạng thái Đang giao hàng!');
    } catch (err: any) {
      setSampleShippingError(String(err?.response?.data?.message || err?.message || 'Không thể cập nhật mã vận đơn.'));
      setUpdatingSample(false);
      return;
    } finally {
      setUpdatingSample(false);
    }

    setSamplesMap((prev) => {
      const copy = { ...prev };
      Object.keys(copy).forEach((k) => {
        copy[k] = copy[k].map((item) =>
          item.id === trackingModalItem.id
            ? {
                ...item,
                status: 'SHIPPED',
                carrier: carrierInput,
                trackingCode: savedTrackingCode,
              }
            : item
        );
      });
      return copy;
    });
    setTrackingModalItem(null);
    setTrackingCodeInput('');
    await loadBackendData();
  };

  // Copy Store Invite Link
  const handleCopyInviteLink = async () => {
    if (copyingLink) return;
    setCopyingLink(true);
    setCopiedLink(false);
    try {
      const response: any = await api.get('/stores/my-store');
      const store = response?.data || response;
      if (!store?.slug) throw new Error('Gian hàng chưa có đường dẫn công khai để chia sẻ.');
      const link = publicWebsiteUrl(`/shop/${encodeURIComponent(store.slug)}`);
      if (!navigator.clipboard?.writeText) throw new Error('Trình duyệt không hỗ trợ sao chép tự động. Hãy chọn và chép liên kết bên dưới.');
      await navigator.clipboard.writeText(link);
      setCopiedLink(true);
      toast.success('Đã sao chép trang gian hàng trên SCANMS.');
      setTimeout(() => setCopiedLink(false), 2500);
    } catch (error) {
      toast.error(error instanceof DOMException ? 'Trình duyệt chưa cho phép sao chép. Hãy chọn và chép liên kết bên dưới.' : error instanceof Error ? error.message : 'Không sao chép được. Bạn có thể chọn và chép liên kết bên dưới.');
    } finally {
      setCopyingLink(false);
    }
  };

  // Load full creators directory from DB
  const loadDirectoryCreators = useCallback(async (_q?: string) => {
    setLoadingDirectory(true);
    setDirectoryError('');
    try {
      const res: any = await api.get('/chat/search-collaborators', { headers: { 'x-skip-cache': 'true' } });
      const data = res?.data || res;
      if (Array.isArray(data)) {
        setDirectoryCreators(data);
      }
    } catch (err) {
      console.error('Lỗi tải danh bạ KOL:', err);
      setDirectoryError('Không tải được danh bạ nhà sáng tạo. Vui lòng thử lại.');
    } finally {
      setLoadingDirectory(false);
    }
  }, []);

  // When opening discovery modal, load creators
  useEffect(() => {
    if (showDiscoveryModal) {
      setDiscoveryTab('ALL');
      loadDirectoryCreators();
    }
  }, [showDiscoveryModal, loadDirectoryCreators]);

  // Connect creator from directory
  const handleConnectCreator = async (creator: any) => {
    setConnectingKolId(creator.id);
    try {
      await api.post('/chat/conversations', {
        collaboratorId: creator.id,
      });

      const profile = creator.collaboratorProfile || {};
      const channel = creator.socialChannels?.[0];
      const newPartner: PartnerKol = {
        id: creator.id,
        fullName: creator.fullName || 'Nhà Sáng Tạo SCANMS',
        email: creator.email || '',
        phone: creator.phoneNumber || '',
        avatarUrl: partnerAvatar(creator.avatarUrl, profile.avatarUrl),
        tier: normalizePartnerTier(profile.tier),
        handle: channel?.channelName ? `@${channel.channelName.trim().replace(/^@+/, '')}` : undefined,
        primaryChannel: channel
          ? {
              platform: channel.platformName?.toUpperCase() as any,
              url: channel.channelUrl || '',
              followers: Number(channel.followerCount ?? profile.totalFollowers ?? 0),
              engagementRate: channel.engagementRate,
            }
          : undefined,
        socialChannels: (creator.socialChannels || []).map((sc: any) => ({
          platform: sc.platformName?.toUpperCase() as any,
          url: sc.channelUrl,
          handle: sc.channelName ? `@${sc.channelName.trim().replace(/^@+/, '')}` : undefined,
          followers: Number(sc.followerCount ?? profile.totalFollowers ?? 0),
          isVerified: sc.isVerified,
                engagementRate: sc.engagementRate,
        })),
        kycStatus: profile.kycStatus || undefined,
        commissionRate: undefined,
        stats: {
          totalRevenue: 0,
          totalOrders: 0,
          sampleRequestsCount: 0,
          pendingSamplesCount: 0,
          completedVideosCount: 0,
        },
      };

      setKols((prev) => {
        const exists = prev.some((k) => k.id === creator.id);
        if (exists) return prev;
        return [newPartner, ...prev];
      });

      setSelectedKolId(creator.id);
      setActiveTab('messages');
      setSearchParams({ kol: creator.id, tab: 'messages' }, { replace: true });
      setShowDiscoveryModal(false);
      toast.success(`Đã kết nối và mở hộp thoại trao đổi với ${creator.fullName}!`);
    } catch (err) {
      console.error('Lỗi khi kết nối với KOL:', err);
      toast.error('Không thể kết nối với nhà sáng tạo lúc này. Vui lòng thử lại!');
    } finally {
      setConnectingKolId(null);
    }
  };

  // Filtered creators in discovery directory
  const matchingDirectoryCreators = useMemo(() => {
    return directoryCreators.filter((creator) => {
      const q = discoverySearch.toLowerCase().trim();
      const matchSearch =
        !q ||
        creator.fullName?.toLowerCase().includes(q) ||
        creator.email?.toLowerCase().includes(q) ||
        creator.phoneNumber?.includes(q) ||
        (creator.socialChannels || []).some((sc: any) =>
          sc.channelName?.toLowerCase().includes(q)
        );

      if (!matchSearch) return false;

      const matchTier = discoveryTier === 'ALL' || normalizePartnerTier(creator.collaboratorProfile?.tier) === discoveryTier;
      const matchPlatform = discoveryFilter === 'ALL' || (creator.socialChannels || []).some(
        (sc: any) => sc.platformName?.toUpperCase() === discoveryFilter
      );
      return matchTier && matchPlatform;
    });
  }, [directoryCreators, discoverySearch, discoveryFilter, discoveryTier]);
  const newDirectoryCreators = newestCreatorsFirst(matchingDirectoryCreators.filter((creator) => isNewCreator(creator)));
  const directoryJoinDatesAvailable = directoryCreators.every((creator) => Object.hasOwn(creator, 'collaboratorJoinedAt'));
  const filteredDirectoryCreators = discoveryTab === 'NEW' ? newDirectoryCreators : matchingDirectoryCreators;

  const discoveryModal = showDiscoveryModal && createPortal(
        <>
        <div
          className="creator-directory-overlay fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 z-[100] animate-in fade-in-50 duration-200"
          onClick={() => setShowDiscoveryModal(false)}
        >
          <div
            className="creator-directory bg-white border border-[#EAE4D7] rounded-2xl w-full max-w-4xl max-h-[84dvh] shadow-2xl flex flex-col overflow-hidden animate-in zoom-in-95 duration-200"
            role="dialog"
            aria-modal="true"
            aria-labelledby="creator-directory-title"
            onKeyDown={event => { if (event.key === 'Escape') setShowDiscoveryModal(false); }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="creator-directory-header shrink-0 px-4 py-4 sm:px-5 border-b border-[#EAE4D7] bg-white flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] text-[#B88E4F]"><Users className="h-5 w-5" /></span>
                <div className="min-w-0">
                <h3 id="creator-directory-title" className="m-0 text-lg font-bold text-[#1A1612]">
                  Khám phá nhà sáng tạo
                </h3>
                <p className="text-xs text-[#7D715E] mt-0.5">
                  Tìm đối tác phù hợp và kết nối hợp tác.
                </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowDiscoveryModal(false)}
                className="w-8 h-8 shrink-0 rounded-lg border border-[#EAE4D7] flex items-center justify-center text-[#7D715E] hover:bg-[#FBF5EB] cursor-pointer transition"
                aria-label="Đóng danh bạ nhà sáng tạo"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Filter & Search Bar */}
            <div className="creator-directory-controls">
              <div className="creator-directory-search relative">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#7D715E]" />
                <input type="text" placeholder="Tìm tên, email, số điện thoại hoặc tên kênh…" aria-label="Tìm nhà sáng tạo" value={discoverySearch}
                  onChange={(event) => setDiscoverySearch(event.target.value)}
                  className="h-10 w-full pl-10 pr-4 text-xs bg-white border border-[#EAE4D7] rounded-xl text-[#1A1612] placeholder:text-[#9A8E7C] outline-none focus:border-[#B88E4F] focus:ring-2 focus:ring-[#C59B58]/10" />
              </div>
              <div className="creator-directory-control-row">
            <div className="creator-directory-tabs" role="tablist" aria-label="Nhóm nhà sáng tạo">
              {([
                { key: 'ALL', label: 'Tất cả KOL', count: matchingDirectoryCreators.length },
                { key: 'NEW', label: 'Mới tham gia', count: directoryJoinDatesAvailable ? newDirectoryCreators.length : '—' },
              ] as const).map((tab) => <button key={tab.key} type="button" role="tab" id={`creator-directory-tab-${tab.key}`} aria-controls="creator-directory-panel" aria-selected={discoveryTab === tab.key}
                onClick={() => setDiscoveryTab(tab.key)}
                onKeyDown={(event) => {
                  if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
                    event.preventDefault();
                    const next = event.key === 'Home' ? 'ALL' : event.key === 'End' ? 'NEW' : discoveryTab === 'ALL' ? 'NEW' : 'ALL';
                    setDiscoveryTab(next);
                    document.getElementById(`creator-directory-tab-${next}`)?.focus();
                  }
                }} tabIndex={discoveryTab === tab.key ? 0 : -1} title={tab.key === 'NEW' ? 'KOL được duyệt trong 30 ngày gần nhất' : 'Toàn bộ nhà sáng tạo'}>
                <span>{tab.label}</span><span className="creator-directory-tab-count">{loadingDirectory ? '…' : tab.count}</span>
              </button>)}
            </div>
              <label className="creator-directory-filter"><span className="sr-only">Nền tảng</span>
                <Select value={discoveryFilter} onChange={(event) => setDiscoveryFilter(event.target.value)} className="h-11 w-full text-xs">
                  <option value="ALL">Tất cả nền tảng</option><option value="TIKTOK">TikTok</option><option value="YOUTUBE">YouTube</option><option value="INSTAGRAM">Instagram</option><option value="FACEBOOK">Facebook</option>
                </Select>
              </label>
              <label className="creator-directory-filter"><span className="sr-only">Hạng</span>
                <Select value={discoveryTier} onChange={(event) => setDiscoveryTier(event.target.value)} className="h-11 w-full text-xs">
                  <option value="ALL">Tất cả hạng</option><option value="DIAMOND">Kim cương</option><option value="GOLD">Vàng</option><option value="SILVER">Bạc</option><option value="BRONZE">Đồng</option>
                </Select>
              </label>
              </div>
            </div>

            {/* Creators Grid */}
            <div id="creator-directory-panel" role="tabpanel" aria-labelledby={`creator-directory-tab-${discoveryTab}`} className="creator-directory-results min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 bg-[#FAF8F5]/50">
              {loadingDirectory ? (
                <div className="py-16 text-center text-xs text-[#7D715E]">
                  <div className="w-6 h-6 border-2 border-[#C59B58] border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
                  Đang tải nhà sáng tạo…
                </div>
              ) : directoryError ? (
                <div className="py-12 text-center text-xs text-[#7D715E]">
                  <p role="alert">{directoryError}</p>
                  <button type="button" onClick={() => loadDirectoryCreators(discoverySearch)} className="mt-3 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-3 py-2 text-[#B88E4F]">Thử lại</button>
                </div>
              ) : filteredDirectoryCreators.length === 0 ? (
                <div className="py-16 text-center text-xs text-[#7D715E]">
                  {discoveryTab === 'NEW' ? !directoryJoinDatesAvailable ? 'Máy chủ chưa cung cấp ngày duyệt KOL. Chưa thể xác định danh sách mới tham gia.' : 'Chưa có KOL mới được duyệt trong 30 ngày gần nhất phù hợp với bộ lọc.' : 'Không tìm thấy nhà sáng tạo nào phù hợp với bộ lọc.'}
                </div>
              ) : (
                <div className="creator-directory-grid grid grid-cols-1 md:grid-cols-2 gap-3 items-stretch">
                  {filteredDirectoryCreators.map((creator) => {
                    const profile = creator.collaboratorProfile || {};
                    const isConnecting = connectingKolId === creator.id;
                    const tier = normalizePartnerTier(profile.tier);
                    const creatorCoop = kols.find((k) => k.id === creator.id)?.cooperationStatus;
                    return (
                      <div
                        key={creator.id}
                        className="creator-directory-card bg-white border border-[#EAE4D7] rounded-2xl p-4 hover:border-[#DCC69F] transition shadow-[0_2px_8px_rgba(35,29,21,0.025)] flex flex-col justify-between gap-2 min-w-0"
                      >
                        <div>
                          {/* Top: Avatar + Name + Tier */}
                          <div className="creator-directory-identity flex items-start gap-3">
                            <div className="relative flex-shrink-0">
                              {creator.avatarUrl ? <img src={creator.avatarUrl} onError={handleAvatarImageError} alt={creator.fullName} className="w-10 h-10 rounded-full object-cover border border-[#EAE4D7]" /> : <span className="grid h-10 w-10 place-items-center rounded-full border border-[#EEDFC6] bg-[#FBF5EB] text-xs font-semibold text-[#B88E4F]">{(creator.fullName || 'KOL').split(' ').filter(Boolean).slice(-2).map((part: string) => part[0]).join('')}</span>}
                              {profile.kycStatus === 'VERIFIED' && (
                                <span
                                  className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-white flex items-center justify-center"
                                  title="Đã xác minh định danh KYC"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5 text-[#059669]" />
                                </span>
                              )}
                            </div>

                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <h4 className="text-sm font-semibold text-[#1A1612] truncate" title={creator.fullName}>
                                  {creator.fullName}
                                </h4>
                                <span className="px-1.5 py-0.5 rounded text-[11px] font-medium bg-[#FBF5EB] text-[#B88E4F] border border-[#EAE4D7]">
                                  {tier === 'DIAMOND' ? 'Kim cương' : tier === 'GOLD' ? 'Vàng' : tier === 'SILVER' ? 'Bạc' : tier === 'BRONZE' ? 'Đồng' : 'Chưa xếp hạng'}
                                </span>
                                {isNewCreator(creator) && <span className="creator-directory-new-badge">Mới</span>}
                                {creatorCoop && (
                                  <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                                    creatorCoop === 'APPROVED'
                                      ? 'border-[#C59B58]/60 bg-[#FBF5EB] text-[#8C6226]'
                                      : creatorCoop === 'PENDING'
                                        ? 'border-[#FCD34D] bg-[#FFFBEB] text-[#B45309]'
                                        : 'border-[#EAE4D7] bg-[#F3EFE6] text-[#7D715E]'
                                  }`}>
                                    {creatorCoop === 'APPROVED' ? 'Đang hợp tác' : creatorCoop === 'PENDING' ? 'Đang chờ phản hồi' : creatorCoop === 'REJECTED' ? 'Đã từ chối' : creatorCoop === 'BLOCKED' ? 'Đã khóa' : 'Đã chấm dứt'}
                                  </span>
                                )}
                              </div>

                            </div>
                          </div>

                          {creator.collaboratorJoinedAt && <p className="mt-2 text-[11px] text-[#7D715E]">Tham gia {new Date(creator.collaboratorJoinedAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</p>}
                        </div>

                        {/* CTA button */}
                        <div className="creator-directory-action pt-3 border-t border-[#EAE4D7]/70 flex items-center justify-between gap-3">
                          <button type="button" className="creator-directory-detail-button" aria-label={`Xem chi tiết ${creator.fullName}`} aria-haspopup="dialog" onClick={() => setDirectoryProfile(creator)}><Eye size={14} /> Chi tiết</button>
                          <button
                            type="button"
                            onClick={() => handleConnectCreator(creator)}
                            disabled={isConnecting}
                            className="h-9 px-3 rounded-lg text-xs font-semibold bg-[#C59B58] text-[#231D15] hover:bg-[#B88E4F] transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            {isConnecting ? 'Đang kết nối…' : 'Nhắn tin'}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="creator-directory-footer px-4 py-3 sm:px-5 border-t border-[#EAE4D7] bg-white flex flex-wrap gap-3 items-center justify-between">
              <span className="text-xs text-[#7D715E]">
                Tìm thấy {filteredDirectoryCreators.length} nhà sáng tạo đối tác. Bấm vào hồ sơ để bắt đầu kết nối & đàm phán.
              </span>
              <button
                type="button"
                onClick={() => setShowDiscoveryModal(false)}
                className="h-9 px-4 rounded-xl text-xs font-bold bg-[#FBF5EB] border border-[#EEDFC6] text-[#8C6226] hover:bg-[#F3EFE6] transition cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
        {directoryProfile && <CreatorDirectoryProfileDialog creator={directoryProfile} onClose={() => setDirectoryProfile(null)} />}
        </>,
        document.body
      );

  const profilePending = Boolean(selectedKol?.cooperationStatus === 'PENDING' && selectedKol.requestedByKol);
  const selectedActivity = selectedKol && activity.data?.get(selectedKol.id);
  const unreadMessages = activity.data ? selectedActivity?.unread || 0 : selectedKol?.unreadCount || 0;
  const dealQueryClient = useQueryClient();
  const previewKolId = viewMode === 'CRM' && !isAiMatchingMode && selectedKol?.cooperationStatus === 'APPROVED'
    ? selectedKol.id : undefined;
  const previewStoreId = ownedStore?.id;
  const preloadDeal = () => {
    if (previewKolId && previewStoreId) {
      void dealQueryClient.prefetchQuery(dealProductQuery(previewKolId, previewStoreId));
    }
  };
  useEffect(() => {
    if (!previewKolId || !previewStoreId) return;
    const timer = window.setTimeout(preloadDeal, 120);
    return () => window.clearTimeout(timer);
  }, [previewKolId, previewStoreId, dealQueryClient]);

  const dealPartner = dealPartnerId ? kols.find(k => k.id === dealPartnerId && k.cooperationStatus === 'APPROVED') : selectedKol;
  const [HeadingIcon, heading] = isAiMatchingMode ? [Radar, 'Tìm KOL phù hợp'] as const
    : viewMode === 'LEADERBOARD' ? [Award, 'Xếp hạng KOL'] as const
    : viewMode === 'ALL_DEALS' ? [Handshake, 'Thỏa thuận độc quyền'] as const
    : [MessageSquare, 'Tin nhắn & Hợp tác'] as const;

  if (kols.length === 0 && !isAiMatchingMode && loadingBackendData) {
    return <div className="min-h-[420px] grid place-items-center text-sm text-[#7D715E]">Đang tải hồ sơ KOL…</div>;
  }

  if (kols.length === 0 && !isAiMatchingMode) {
    return (
      <div className="w-full min-h-[420px] bg-[#FAF8F5] rounded-2xl border border-[#EAE4D7] overflow-hidden flex flex-col">
        <StoreCooperationPanel mode="shop" onChanged={() => void loadBackendData()} />
        <div className="flex-1 p-8 flex flex-col items-center justify-center text-center">
        <Users className="w-9 h-9 text-[#B88E4F] mb-3" />
        <h2 className="text-base font-bold text-[#1A1612]">Chưa có dữ liệu KOL hoặc yêu cầu mẫu</h2>
        <p className="max-w-lg mt-2 text-sm text-[#7D715E]">
          Khi KOL kết nối với Shop, nhận lời mời hợp tác hoặc gửi yêu cầu nhận mẫu, hồ sơ và lịch sử sẽ xuất hiện tại đây.
        </p>
        <button type="button" onClick={() => setShowDiscoveryModal(true)} className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#C59B58] px-4 py-2.5 text-sm font-semibold text-[#231D15] hover:bg-[#B88E4F]">
          <Plus className="h-4 w-4" /> Tìm nhà sáng tạo
        </button>
        <button type="button" onClick={() => setAiMatchingMode(true)} className="mt-3 inline-flex items-center gap-2 rounded-xl border border-[#EEDFC6] bg-white px-4 py-2.5 text-sm font-semibold text-[#B88E4F] hover:bg-[#FBF5EB]">
          <Search className="h-4 w-4" /> Đề xuất KOL bằng AI
        </button>
        </div>
        {discoveryModal}
      </div>
    );
  }

  return (
    <div className={`kol-separated-workspace w-full h-[calc(100dvh-74px)] max-h-[calc(100dvh-74px)]! min-h-0 flex flex-col lg:flex-1 ${viewMode === 'CRM' && !isAiMatchingMode ? 'overflow-clip lg:-mb-4' : 'overflow-y-auto overscroll-y-contain'}`} id="shop-kol-hub-workspace">
      {/* Top Sub-Navigation Tabs */}
      <section className="shrink-0 overflow-hidden rounded-[8px]! border border-[#EAE4D7] bg-white">
        <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
          <h1 className="flex items-center gap-[9px] text-[19px] leading-[26px] font-bold text-[#1A1612]"><HeadingIcon size={22} color="#B88E4F"/>{heading}</h1>
          <div className="hub-tools" data-single="true">
            {isAiMatchingMode ? <div ref={setAiHeader} className="contents"/> : viewMode === 'LEADERBOARD' ? <>
              <FinancePeriod value={leaderPeriod} hint="Theo ngày tạo đơn và ngày nộp video đã nghiệm thu (giờ Việt Nam)"
                onChange={period => { setLeaderPage(1); setLeaderPeriod(period); }} />
            </> : viewMode === 'CRM' ? <>
              <button type="button" data-primary onClick={()=>setShowDiscoveryModal(true)}><UserPlus size={16}/>Mời hợp tác</button>
            </> : <>
              <button type="button" data-primary onClick={()=>setChoosingPartner(true)}><Plus size={16}/>Đề xuất Deal</button>
            </>}
          </div>
        </header>
        <div className="kol-primary-tabs grid w-full min-w-0 grid-cols-2 sm:grid-cols-4" role="group" aria-label="Mục quản lý KOL">
          <button
            type="button"
            onClick={() => {
              setIsAiMatchingMode(false);
              setViewMode('CRM');
              setSearchParams({ tab: 'messages', kol: selectedKolId }, { replace: true });
            }}
            aria-pressed={viewMode === 'CRM' && !isAiMatchingMode}
          >
            <MessageSquare size={16} aria-hidden="true" />
            <span>Tin nhắn &amp; Hợp tác</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsAiMatchingMode(false);
              setViewMode('LEADERBOARD');
              setSearchParams({ tab: 'leaderboard' }, { replace: true });
            }}
            aria-pressed={viewMode === 'LEADERBOARD' && !isAiMatchingMode}
          >
            <Award size={16} aria-hidden="true" />
            <span>Xếp hạng KOL</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setIsAiMatchingMode(false);
              setViewMode('ALL_DEALS');
              setSearchParams({ tab: 'deals' }, { replace: true });
            }}
            aria-pressed={viewMode === 'ALL_DEALS' && !isAiMatchingMode}
          >
            <Handshake size={16} aria-hidden="true" />
            <span>Thỏa thuận độc quyền</span>
            {dealReviewCount > 0 && (
              <span className="inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[#DC2626] px-1 text-xs font-bold text-white"
                aria-label={`${dealReviewCount} Deal cần cửa hàng xét duyệt`}>
                {dealReviewCount > 99 ? '99+' : dealReviewCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setIsAiMatchingMode(true);
              setSearchParams({ tab: 'radar' }, { replace: true });
            }}
            aria-pressed={isAiMatchingMode}
          >
            <Radar size={16} aria-hidden="true" />
            <span>Tìm KOL phù hợp</span>
          </button>
        </div>

      </section>

      {/* Mode 1: AI Recommendation Mode */}
      <div className={`kol-ai-workspace flex-none w-full rounded-2xl border border-[#EAE4D7] bg-white p-5 shadow-xs ${isAiMatchingMode ? 'flex flex-col' : 'hidden'}`}>
        <KolRecommendationPage actions={isAiMatchingMode ? aiHeader : null} onReturn={() => setAiMatchingMode(false)} storeId={ownedStore?.id} />
      </div>

      {/* Mode 2: BẢNG XẾP HẠNG KOL */}
      <div className={`kol-leaderboard flex-none w-full rounded-2xl border border-[#EAE4D7] bg-white shadow-xs ${viewMode === 'LEADERBOARD' && !isAiMatchingMode ? 'block' : 'hidden'}`}>
          <div className="mb-4 grid gap-3 empty:hidden md:grid-cols-3">
            {sortedLeaderboardKols.slice(0,3).filter(k=>k.statsAvailable).map((k,i)=>(
              <div key={k.id} className={`@container flex min-h-[118px] min-w-0 flex-col justify-between gap-3 rounded-[8px]! border p-4 ${
                i === 0 ? 'border-[#C59B58] bg-[#FBF5EB] shadow-[inset_0_3px_0_#C59B58]'
                  : i === 1 ? 'border-[#D6DADE] bg-white shadow-[inset_0_3px_0_#99A2AD]'
                  : 'border-[#EBD8C8] bg-white shadow-[inset_0_3px_0_#BC794A]'
              }`}>
                <div className="flex items-center justify-between gap-2">
                  <strong className="line-clamp-2 text-sm leading-tight font-semibold" title={k.fullName}>{k.fullName}</strong>
                  <span className={`inline-flex h-[34px] min-w-[56px] shrink-0 items-center justify-center gap-1.5 rounded-[6px] px-2 text-base font-bold tabular-nums ${
                    i === 0 ? 'bg-[#C59B58] text-[#231D15]'
                      : i === 1 ? 'bg-[#E8EBEF] text-[#45505E]' : 'bg-[#F8E6D7] text-[#8A451C]'
                  }`} aria-label={`Hạng ${i+1}`}>
                    {i === 0 ? <Crown size={18} aria-hidden="true"/> : <Medal size={18} aria-hidden="true"/>}
                    {i+1}
                  </span>
                </div>
                <strong className="text-[clamp(15px,11.5cqw,28px)] leading-none font-semibold tabular-nums wrap-anywhere">{leaderSort==='ORDERS' ? k.stats.totalOrders.toLocaleString('vi-VN')+' đơn' : k.stats.totalRevenue.toLocaleString('vi-VN')+' ₫'}</strong>
              </div>
            ))}
          </div>
          <section className="rounded-[8px]! border border-[#EAE4D7] bg-white" aria-label="Danh sách nhà sáng tạo">
          <div className="kol-leader-toolbar">
            <h2 className="mr-auto text-[19px] font-bold">Danh sách nhà sáng tạo</h2>
            <label><Search size={15}/><input aria-label="Tìm KOL trong bảng xếp hạng" placeholder="Tìm tên, email, kênh…" value={leaderSearch} onChange={event=>{setLeaderPage(1);setLeaderSearch(event.target.value);}}/></label>
            <select aria-label="Lọc bậc KOL" value={leaderTier} onChange={event=>{setLeaderPage(1);setLeaderTier(event.target.value);}}><option value="ALL">Tất cả bậc</option><option value="BRONZE">Đồng</option><option value="SILVER">Bạc</option><option value="GOLD">Vàng</option><option value="DIAMOND">Kim Cương</option></select>
              <select aria-label="Sắp xếp KOL" value={leaderSort} onChange={event=>{sortLeaders(event.target.value);}}><option value="REVENUE">Doanh số tại Shop</option><option value="ORDERS">Đơn hàng tại Shop</option></select>
          </div>
          <div className="kol-leader-table overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#EAE4D7] bg-[#F3EFE6] text-[13px] font-semibold text-[#231D15]">
                  <th className="py-3 px-4 w-12 text-center">Hạng</th>
                  <th className="py-3 px-4">Nhà sáng tạo</th>
                  <th className="py-3 px-4 text-center">Cấp bậc</th>
                  {(['REVENUE', 'ORDERS'] as const).map(metric => (
                    <th key={metric} className={`py-3 px-2 ${metric === 'REVENUE' ? 'text-right' : 'text-center'}`}
                      aria-sort={leaderSort === metric ? (leaderAscending ? 'ascending' : 'descending') : 'none'}>
                      <button type="button" className="cursor-pointer whitespace-nowrap font-semibold hover:text-[#895514]" onClick={() => sortLeaders(metric)}>
                        {metric === 'REVENUE' ? 'Doanh số tại Shop' : 'Đơn hàng'}
                        {leaderSort === metric && <span aria-hidden="true">{leaderAscending ? ' ↑' : ' ↓'}</span>}
                      </button>
                    </th>
                  ))}
                  <th className="py-3 px-4 text-center">Video đã nghiệm thu</th>
                  <th className="py-3 px-4 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE4D7]">
                {!sortedLeaderboardKols.length && <tr><td colSpan={7} className="p-8 text-center text-[#7D715E]">{from && periodStats.isError ? <button type="button" onClick={() => void periodStats.refetch()}>Không tải được số liệu. Thử lại</button> : from && !filteredStats ? 'Đang tải xếp hạng…' : 'Không có KOL phù hợp bộ lọc.'}</td></tr>}
                {rankedRows.slice((leaderPage - 1) * 10, leaderPage * 10).map(({ kol: rawKol, rank }) => {
                  const share = maxRevenue > 0 ? Math.max(0, rawKol.stats.totalRevenue / maxRevenue * 100) : 0;
                  const effectiveTier = normalizePartnerTier(rawKol.tier);
                  const kol = { ...rawKol, tier: effectiveTier };
                  return (
                    <tr key={kol.id} className="hover:bg-[#FBF5EB]/70 transition-colors">
                      <td className="py-3 px-4 text-center font-bold">
                        {!kol.statsAvailable ? '—' : rank > 3 ? rank : (
                          <span className={`inline-grid size-7 place-items-center rounded-[5px] tabular-nums ${rank === 1 ? 'bg-[#F7D585] text-[#65410B]' : rank === 2 ? 'bg-[#E2E6EB] text-[#414952]' : 'bg-[#F6C3A3] text-[#743719]'}`}>{rank}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-semibold text-[#1A1612]">
                        <div className="flex items-center gap-2.5">
                          <KolAvatar
                            src={kol.avatarUrl}
                            name={kol.fullName}
                            id={kol.id}
                            className="size-11 rounded-[6px]! object-cover border border-[#EAE4D7] shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <button type="button" className="max-w-[190px] cursor-pointer truncate text-left text-[13px] font-semibold text-[#1A1612] hover:text-[#895514] hover:underline"
                                title={kol.fullName} onClick={() => {
                                  setKols(current => current.some(item => item.id === kol.id) ? current : [...current, rawKol]);
                                  setViewMode('CRM');
                                  openKolProfile(kol.id);
                                }}>{kol.fullName}</button>
                              {kol.kycStatus === 'VERIFIED' && (
                                <span className="text-[10px] text-[#059669]" title="Đã xác minh KYC">✓</span>
                              )}
                            </div>
                            <span className="max-w-[190px] text-[11px] text-[#7D715E] block font-normal truncate">
                              {kol.handle || kol.email}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className={`inline-flex whitespace-nowrap items-center gap-1.5 text-xs font-semibold ${
                          kol.tier === 'SILVER' ? 'text-[#596371]' : kol.tier === 'GOLD' ? 'text-[#936208]' : 'text-[#895514]'
                        }`}>
                          {kol.tier === 'DIAMOND' ? <Gem size={14} aria-hidden="true"/> : <Medal size={14} aria-hidden="true"/>}
                          {kol.tier === 'DIAMOND' ? 'Kim Cương' : kol.tier === 'GOLD' ? 'Vàng' : kol.tier === 'SILVER' ? 'Bạc' : kol.tier === 'BRONZE' ? 'Đồng' : 'Chưa xếp hạng'}
                        </span>
                      </td>
                      <td className="py-3 px-2 text-right font-semibold text-[#1A1612] tabular-nums whitespace-nowrap">
                        {kol.statsAvailable ? (
                          <div className="ml-auto w-[155px]" title={maxRevenue > 0 ? `${share.toLocaleString('vi-VN', {maximumFractionDigits: 2})}% so với doanh số cao nhất trong bộ lọc` : 'Chưa phát sinh doanh số'}>
                            {kol.stats.totalRevenue.toLocaleString('vi-VN')} ₫
                            <div aria-hidden="true" className="mt-1.5 h-1 overflow-hidden rounded-sm bg-[#F3EFE6]">
                              <div className="h-full bg-[#C59B58]" style={{ width: `${share}%`, minWidth: share > 0 ? 2 : 0 }} />
                            </div>
                          </div>
                        ) : '—'}
                      </td>
                      <td className="py-3 px-4 text-center font-medium text-[#1A1612] tabular-nums">
                        {kol.statsAvailable ? kol.stats.totalOrders : '—'}
                      </td>
                      <td className="py-3 px-4 text-center font-medium text-[#1A1612] tabular-nums">
                        {kol.stats.completedVideosCount}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              handleSelectKol(kol.id);
                              setViewMode('CRM');
                              handleTabChange('messages');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[5px]! border border-[#EAE4D7] bg-white hover:bg-[#FAF8F5] text-[#1A1612] text-xs font-semibold transition cursor-pointer shadow-2xs"
                          >
                            <MessageSquare size={13} className="text-[#C59B58]" />
                            <span>Chat</span>
                          </button>
                          <button
                            type="button"
                            disabled={kol.cooperationStatus !== 'APPROVED'}
                            onClick={() => {
                              setSelectedKolId(kol.id);
                              setShowExclusiveDealModal(true);
                            }}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[5px]! border border-[#EEDFC6] bg-[#FBF5EB] hover:bg-[#F3EFE6] text-[#79592C] text-xs font-bold transition cursor-pointer shadow-2xs active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
                            title="Thiết lập thỏa thuận thù lao độc quyền"
                          >
                            <Handshake size={13} strokeWidth={2} />
                            <span>Đề xuất Deal</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {sortedLeaderboardKols.length > 10 && <nav className="kol-leader-pagination flex items-center justify-end gap-1 border-t border-[#EAE4D7] px-4 py-3 text-xs text-[#7D715E]" aria-label="Phân trang KOL">
            <button type="button" aria-label="Trang trước" disabled={leaderPage === 1} onClick={() => setLeaderPage(leaderPage - 1)} className="grid size-8 place-items-center disabled:opacity-40"><ChevronLeft size={16}/></button>
            {Array.from({length: Math.min(5, leaderPages)}, (_, i) => firstPageNumber + i).map(page => (
              <button type="button" key={page} aria-current={page === leaderPage ? 'page' : undefined} onClick={() => setLeaderPage(page)}
                className="size-8 cursor-pointer rounded-[5px]! font-semibold hover:bg-[#FBF5EB] aria-[current=page]:bg-[#C59B58] text-[#231D15]">{page}</button>
            ))}
            <button type="button" aria-label="Trang sau" disabled={leaderPage >= leaderPages} onClick={() => setLeaderPage(leaderPage + 1)} className="grid size-8 place-items-center disabled:opacity-40"><ChevronRight size={16}/></button>
          </nav>}
          </section>
        </div>
      {/* Mode 3: THỎA THUẬN ĐỘC QUYỀN TOÀN SHOP */}
      <div className={`kol-deals-workspace flex-none w-full rounded-none! ${viewMode === 'ALL_DEALS' && !isAiMatchingMode ? 'block' : 'hidden'}`}>
          <ShopActiveDealsTab key={dealRevision} onReviewCountChange={setDealReviewCount}
            onSelectKolForChat={(kolId) => {
              handleSelectKol(kolId);
              setViewMode('CRM');
              handleTabChange('messages');
            }}
          />
        </div>
      {/* Mode 4: KHÔNG GIAN 1-1 (CREATOR CRM VIEW) */}
      <div className={`shop-kol-shell bg-white border border-[#EAE4D7] rounded-2xl overflow-hidden flex flex-col sm:flex-row flex-1 min-h-0 w-full h-full ${viewMode === 'CRM' && !isAiMatchingMode ? 'flex' : 'hidden'}`}>
          {/* LEFT COLUMN: KOL List & Filters */}
          <div
            className={`shop-kol-sidebar ${
              isSidebarCollapsed ? 'w-[72px]' : 'w-full sm:w-[285px] lg:w-[305px] xl:w-[clamp(285px,27%,360px)]'
            } flex-shrink-0 overflow-hidden border-r border-[#EAE4D7] bg-[#FAF8F5] flex flex-col h-48 sm:h-full transition-all duration-300 ease-in-out`}
          >
            {isSidebarCollapsed ? (
              /* COLLAPSED VIEW: Only Avatars & Expand Toggle */
              <div className="flex flex-col h-full items-center">
                {/* Header with Expand Button */}
                <div className="h-14 w-full border-b border-[#EAE4D7] bg-[#FAF8F5] flex items-center justify-center">
                  <button
                    type="button"
                    onClick={() => setIsSidebarCollapsed(false)}
                    className="w-9 h-9 rounded-xl bg-white border border-[#EAE4D7] hover:border-[#B88E4F] hover:bg-[#FBF5EB] text-[#7D715E] hover:text-[#B88E4F] flex items-center justify-center transition cursor-pointer shadow-2xs"
                    title="Mở rộng danh sách nhà sáng tạo"
                    aria-label="Mở rộng danh sách nhà sáng tạo"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>

                {/* Collapsed List: Avatars only */}
                <div className="flex-1 w-full overflow-y-auto py-3 px-2 space-y-3 no-scrollbar flex flex-col items-center">
                  {filteredKols.map((kol) => {
                    const isSelected = selectedKol ? kol.id === selectedKol.id : false;
                    const kolSamples = samplesMap[kol.id] || [];
                    const pendingSamples = kolSamples.filter((s) => s.status === 'PENDING').length;
                    const cleanHandle = kol.handle ? kol.handle.replace(/^@+/, '@') : kol.email;

                    return (
                      <div key={kol.id} className="relative group">
                        <button
                          type="button"
                          onClick={() => handleSelectKol(kol.id)}
                          className={`relative p-1 rounded-2xl transition cursor-pointer block ${
                            isSelected
                              ? 'bg-[#FBF5EB] ring-2 ring-[#C59B58] shadow-sm'
                              : 'hover:bg-[#FAF8F5]'
                          }`}
                        >
                          <div className="relative">
                            <KolAvatar
                              src={kol.avatarUrl}
                              name={kol.fullName}
                              className="w-10 h-10 rounded-xl border border-[#EAE4D7] text-xs object-cover"
                            />
                            {kol.kycStatus === 'VERIFIED' && (
                              <span
                                className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#059669] text-white flex items-center justify-center text-[8px] font-bold border-2 border-white shadow-2xs"
                                title="Đã xác minh KYC"
                              >
                                ✓
                              </span>
                            )}
                            {pendingSamples > 0 && (
                              <span
                                className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-500 text-white flex items-center justify-center text-[9px] font-black border-2 border-white animate-pulse"
                                title={`${pendingSamples} mẫu mới cần duyệt`}
                              >
                                {pendingSamples}
                              </span>
                            )}
                          </div>
                        </button>

                        {/* Floating Tooltip Card on Hover */}
                        <div className="absolute left-full ml-2 top-1/2 -translate-y-1/2 hidden group-hover:flex z-50 flex-col min-w-[210px] p-2.5 bg-white border border-[#EAE4D7] rounded-xl shadow-xl pointer-events-none whitespace-nowrap animate-in fade-in duration-150">
                          <div className="flex items-center gap-1.5 justify-between">
                            <span className="text-xs font-bold text-[#1A1612] truncate max-w-[130px]">
                              {kol.fullName}
                            </span>
                            <span className="px-1.5 py-0.2 rounded text-[8px] font-bold uppercase bg-[#FAF8F5] text-[#B88E4F] border border-[#EEDFC6]">
                              {kol.tier === 'DIAMOND' ? 'KC' : kol.tier === 'GOLD' ? 'Vàng' : kol.tier === 'SILVER' ? 'Bạc' : kol.tier === 'BRONZE' ? 'Đồng' : 'Mới'}
                            </span>
                          </div>
                          <span className="text-[10.5px] text-[#7D715E] truncate mt-0.5">
                            {cleanHandle}
                          </span>
                          <div className="mt-1.5 pt-1.5 border-t border-[#EAE4D7] flex items-center justify-between text-[10px] text-[#7D715E]">
                            <span>
                              DS: <strong className="text-[#1A1612] font-bold">{kol.stats.totalRevenue > 0 ? (kol.stats.totalRevenue / 1000000).toFixed(1) + 'M ₫' : '0 ₫'}</strong>
                            </span>
                            {pendingSamples > 0 ? (
                              <span className="text-amber-600 font-bold bg-amber-50 px-1 py-0.2 rounded border border-amber-200">
                                {pendingSamples} mẫu mới
                              </span>
                            ) : kol.commissionRate != null ? (
                              <span className="text-[#B88E4F] font-semibold">
                                HH: {kol.commissionRate}%
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Collapsed Footer: Copy Link Icon */}
                <div className="p-2 border-t border-[#EAE4D7] bg-[#FAF8F5] w-full flex justify-center">
                  <button
                    type="button"
                    onClick={handleCopyInviteLink}
                    className="w-10 h-10 rounded-xl bg-white border border-[#EAE4D7] hover:border-[#B88E4F] text-[#B88E4F] hover:bg-[#FBF5EB] flex items-center justify-center transition cursor-pointer shadow-2xs"
                    title={copiedLink ? "Đã chép trang gian hàng!" : "Sao chép trang gian hàng"}
                  >
                    {copiedLink ? <Check className="w-4 h-4 text-[#059669]" /> : <Share2 className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            ) : (
              /* EXPANDED VIEW: Full list, search, filter tags, cleaner formatting */
              <>
                <div className="flex shrink-0 items-center justify-between h-[52px] mx-1 mt-1 mb-1.5 gap-1 rounded-[6px]! border border-[#EAE4D7] bg-white py-1 pl-2 pr-1">
                  <h2 className="flex min-w-0 items-center gap-1 text-[16px] font-bold text-[#1A1612]">
                    <Users size={20} className="shrink-0 text-[#B88E4F]" />
                    <span className="truncate">Nhà sáng tạo</span>
                    <span className="rounded-[4px]! bg-[#FBF5EB] px-1 text-xs font-semibold tabular-nums text-[#90682F]">{filteredKols.length}</span>
                  </h2>
                  <div className="flex shrink-0 items-center divide-x divide-[#EAE4D7]">
                    <button
                      type="button"
                      id="btn-ai-discover-creators"
                      onClick={() => setAiMatchingMode(true)}
                      className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-none! text-[#90682F] hover:bg-[#FBF5EB] focus-visible:outline-[#B88E4F]"
                      title="Tìm KOL bằng AI"
                      aria-label="Tìm KOL bằng AI"
                    >
                      <Radar size={20} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      id="btn-discover-creators"
                      onClick={() => setShowDiscoveryModal(true)}
                      className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-none! text-[#90682F] hover:bg-[#FBF5EB] focus-visible:outline-[#B88E4F]"
                      title="Khám phá và kết nối nhà sáng tạo mới trên hệ thống"
                      aria-label="Tìm nhà sáng tạo KOL"
                      aria-haspopup="dialog"
                      aria-expanded={showDiscoveryModal}
                    >
                      <Plus className="size-[20px]" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsSidebarCollapsed(true)}
                      className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-none! text-[#90682F] hover:bg-[#FBF5EB] focus-visible:outline-[#B88E4F]"
                      title="Thu gọn danh sách"
                      aria-label="Thu gọn danh sách"
                    >
                      <ChevronLeft className="size-[20px]" />
                    </button>
                  </div>
                </div>

                {/* Search Bar */}
                <div className="flex shrink-0 items-center gap-1.5 border-b border-[#EAE4D7] bg-white px-1 pb-1">
                  <div className="relative min-w-0 flex-1">
                    <Search className="size-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#7D715E]" />
                    <input
                      id="input-search-kol-list"
                      aria-label="Tìm nhà sáng tạo theo tên hoặc kênh"
                      type="text"
                      className="w-full border border-[#EAE4D7] bg-white py-2 pl-8 pr-5 text-xs font-medium text-[#1A1612] shadow-2xs transition placeholder:text-[#7D715E]/60 focus:border-[#C59B58] focus:outline-none focus:ring-2 focus:ring-[#C59B58]/15"
                      placeholder="Tìm tên, TikTok…"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                        aria-label="Xóa tìm kiếm nhà sáng tạo"
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[#7D715E] hover:text-[#1A1612] text-xs font-bold cursor-pointer"
                      >
                        ✕
                      </button>
                    )}
                  </div>

                  <div className="relative shrink-0">
                    {(pendingCreatorCount > 0 || pendingSampleCount > 0) && (
                      <span role="status" className="pointer-events-none absolute -right-0.5 -top-0.5 z-10 size-2 rounded-full bg-[#DC2626] ring-2 ring-white">
                        <span className="sr-only">Có thông báo cần xử lý</span>
                      </span>
                    )}
                    <Select aria-label="Lọc nhà sáng tạo" matchTriggerWidth portal align="right" searchable={false}
                      value={filterTag}
                      className={`h-[44px]! min-h-[44px]! w-[96px]! gap-0.5! rounded-[6px]! px-1.5! py-0 text-[13px]! shadow-none [&>svg]:hidden ${filterTag !== 'ALL' ? 'border-[#C59B58] bg-[#FBF5EB]' : ''}`}
                      menuClassName="min-w-[112px] rounded-[6px]! border-[#EAE4D7] py-1 [&_button]:min-h-9! [&_button]:px-2! [&_button]:gap-1! [&_button]:text-xs! [&_button[aria-selected=false]]:pr-7!"
                      triggerContent={<span className="inline-flex w-full justify-center items-center gap-1 whitespace-nowrap">
                        {filterTag === 'ALL' && <ListFilter size={16} className="text-[#90682F]" />}{creatorFilterLabel}
                      </span>}
                      onChange={({target})=>{
                        const next = target.value as typeof filterTag;
                        if (next === 'PENDING_SAMPLE') return handleShowNewSamples();
                        setViewMode('CRM');
                        setFilterTag(next);
                      }}
                      options={Object.entries(creatorFilterLabelMap)
                        .filter(([key])=> (key !== 'CLOSED' || closedCoopCount > 0 || filterTag === 'CLOSED') && (key !== 'HANDLED' || filterTag === 'HANDLED'))
                        .map(([value,label])=>{
                          const count = value === 'PENDING' ? pendingCreatorCount : value === 'CLOSED' ? closedCoopCount
                            : value === 'PENDING_SAMPLE' && !loadingBackendData && !sampleRequestsUnavailable ? pendingSampleCount : null;
                          return {value, label, content: <span className="flex flex-1 items-center justify-between gap-1 whitespace-nowrap">
                            {label}
                            {count !== null && <span className={`min-w-5 rounded px-1 text-center text-xs font-semibold tabular-nums ${count ? 'bg-[#FBF5EB] text-[#995509]' : 'bg-[#FAF8F5] text-[#7D715E]'}`}>{count}</span>}
                          </span>};
                        })}
                    />
                  </div>
                </div>

                {/* KOL items list - Exact ChatBoxPage Card Style */}
                <div className="kol-contact-list overscroll-y-contain min-h-0 flex-1 space-y-1.5 overflow-y-auto px-2.5 py-2.5 no-scrollbar" role="list">
                  {filteredKols.length === 0 ? (
                    <div className="py-12 text-center text-[#7D715E] text-xs space-y-2">
                      <Users className="w-7 h-7 mx-auto text-[#C59B58]/40 stroke-1" />
                      {filterTag === 'PENDING_SAMPLE' ? (
                        <div className="space-y-2" role="status">
                          <p className="font-medium">
                            {loadingBackendData ? 'Đang tải yêu cầu hàng mẫu…'
                              : sampleRequestsUnavailable ? 'Chưa tải được yêu cầu hàng mẫu.'
                              : pendingSampleCount === 0 ? 'Chưa có yêu cầu hàng mẫu chờ duyệt.'
                              : 'Không tìm thấy yêu cầu mẫu theo từ khóa.'}
                          </p>
                          {!loadingBackendData && sampleRequestsUnavailable && (
                            <button type="button" className="cursor-pointer font-semibold text-[#79592C] underline" onClick={() => void loadBackendData()}>
                              Thử lại
                            </button>
                          )}
                          {!loadingBackendData && !sampleRequestsUnavailable && (
                            <button type="button" className="min-h-8 cursor-pointer rounded-lg border border-[#EEDFC6] bg-white px-2.5 font-semibold text-[#79592C] hover:bg-[#FBF5EB] focus-visible:outline-2 focus-visible:outline-[#B88E4F]" onClick={() => { setSearchQuery(''); setFilterTag('ALL'); }}>
                              Xem tất cả nhà sáng tạo
                            </button>
                          )}
                        </div>
                      ) : <p className="font-medium">Không tìm thấy nhà sáng tạo nào phù hợp.</p>}
                    </div>
                  ) : (
                    filteredKols.map((kol) => {
                      const isSelected = selectedKol ? kol.id === selectedKol.id : false;
                      const kolSamples = samplesMap[kol.id] || [];
                      const pendingSamples = kolSamples.filter((s) => s.status === 'PENDING').length;

                      // 1. Sanitize & clean displayName (remove parenthesis suffixes, newlines, duplicate spaces)
                      const displayName = kol.fullName
                        .replace(/\s*\([^)]*\)/g, '')
                        .replace(/[\r\n]+/g, ' ')
                        .replace(/\s+/g, ' ')
                        .trim() || kol.fullName;

                      // 2. Parse & beautify Subtitle (Handle vs Email vs Message)
                      let subText = '';
                      let isEmail = false;

                      if (badges(kol).length > 0) {
                        subText = badges(kol).join(' · ');
                      } else if (kol.lastMessage) {
                        subText = kol.lastMessage;
                      } else if (kol.cooperationStatus === 'PENDING') {
                        subText = kol.requestedByKol
                          ? (kol.cooperationNote ? `Xin hợp tác: ${kol.cooperationNote}` : 'KOL gửi yêu cầu hợp tác')
                          : 'Đã gửi lời mời · Chờ KOL';
                      } else if (kol.cooperationStatus === 'APPROVED') {
                        subText = 'Đã liên kết hợp tác';
                      } else if (kol.cooperationStatus === 'CANCELLED') {
                        subText = kol.requestedByKol ? 'KOL đã rút yêu cầu hợp tác' : 'Đã thu hồi lời mời hợp tác';
                      } else if (kol.cooperationStatus === 'REJECTED') {
                        subText = 'KOL đã từ chối hợp tác';
                      } else if (kol.cooperationStatus === 'TERMINATED') {
                        subText = 'Đã chấm dứt hợp tác';
                      } else if (kol.cooperationStatus === 'BLOCKED') {
                        subText = 'Đã khóa hợp tác';
                      } else if (pendingSamples > 0) {
                        subText = `${pendingSamples} yêu cầu mượn mẫu mới`;
                      } else if (kol.handle) {
                        const match = kol.handle.match(/\(@?([a-zA-Z0-9_.]+)\)/);
                        if (match && match[1]) {
                          subText = `@${match[1]}`;
                        } else {
                          subText = kol.handle.replace(/^@+/, '@').trim();
                        }
                      } else if (kol.email) {
                        isEmail = true;
                        subText = kol.email;
                      } else {
                        subText = 'Đối tác liên kết';
                      }

                      return (
                        <div
                          key={kol.id}
                          onClick={() => handleSelectKol(kol.id, filterTag === 'PENDING_SAMPLE')}
                          data-selected={isSelected}
                          role="button"
                          tabIndex={0}
                          aria-pressed={isSelected}
                          onKeyDown={event => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault();
                              handleSelectKol(kol.id, filterTag === 'PENDING_SAMPLE');
                            }
                          }}
                          className={`shop-kol-person group relative flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 transition-all duration-150 ${
                            isSelected
                              ? 'border-[#EEDFC6] bg-[#FBF5EB] shadow-xs'
                              : 'hover:bg-white border-transparent'
                          }`}
                        >
                          {/* Active gold left indicator bar */}
                          {isSelected && (
                            <div className="absolute left-0 top-2 bottom-2 w-1 bg-[#C59B58] rounded-r-full" />
                          )}

                          {/* Avatar */}
                          <div className="relative flex-shrink-0">
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                openKolProfile(kol.id);
                              }}
                              title={`Xem hồ sơ ${kol.fullName}`}
                              aria-label={`Xem hồ sơ ${kol.fullName}`}
                              className="rounded-full border-0 bg-transparent p-0 cursor-pointer block"
                            >
                              <KolAvatar
                                src={kol.avatarUrl}
                                name={kol.fullName}
                                id={kol.id}
                                className={`h-10 w-10 rounded-full text-xs shadow-2xs object-cover transition-transform group-hover:scale-105 ${
                                  isSelected ? 'border border-[#C59B58] ring-2 ring-[#C59B58]/20' : 'border border-[#EAE4D7]'
                                }`}
                              />
                            </button>
                            {kol.kycStatus === 'VERIFIED' && (
                              <span
                                className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#059669] text-white flex items-center justify-center text-[7px] font-black border-2 border-white shadow-2xs"
                                title="Đã xác minh KYC"
                              >
                                ✓
                              </span>
                            )}
                          </div>

                          {/* Info Column */}
                          <div className="shop-kol-contact-info flex-1 min-w-0">
                            {/* Row 1: Name + Tier Badge */}
                            <div className="flex items-center justify-between gap-1 mb-0.5">
                              <span
                                className={`truncate text-[13px] font-bold transition-colors ${
                                  'text-[#1A1612]'
                                }`}
                                title={kol.fullName}
                              >
                                {displayName}
                              </span>

                              <span className="shop-kol-contact-meta">
                                <span className="shop-kol-contact-time">{kol.lastMessageTime || (kol.cooperationUpdatedAt ? formatConvTime(kol.cooperationUpdatedAt) : '')}</span>
                                <span className="shop-kol-contact-tier" data-tier={kol.tier || 'UNKNOWN'}>{kol.tier === 'DIAMOND' ? 'Kim cương' : kol.tier === 'GOLD' ? 'Vàng' : kol.tier === 'SILVER' ? 'Bạc' : kol.tier === 'BRONZE' ? 'Đồng' : 'Chưa xếp hạng'}</span>
                              </span>
                            </div>

                            {kol.cooperationStatus && kol.cooperationStatus !== 'APPROVED' && (
                              <div className="kol-contact-cooperation-status mb-1 flex flex-wrap items-center gap-1">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.2 text-[9.5px] font-bold ${
                                    kol.cooperationStatus === 'PENDING'
                                        ? 'border-[#FCD34D] bg-[#FFFBEB] text-[#B45309]'
                                        : kol.cooperationStatus === 'CANCELLED' || kol.cooperationStatus === 'REJECTED' || kol.cooperationStatus === 'BLOCKED'
                                          ? 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'
                                          : 'border-[#EAE4D7] bg-[#F3EFE6] text-[#7D715E]'
                                  }`}
                                >
                                  {kol.cooperationStatus === 'PENDING'
                                      ? (kol.requestedByKol ? 'KOL xin hợp tác' : 'Chờ KOL duyệt')
                                      : kol.cooperationStatus === 'CANCELLED'
                                        ? (kol.requestedByKol ? 'KOL đã rút yêu cầu' : 'Đã thu hồi lời mời')
                                      : kol.cooperationStatus === 'REJECTED'
                                        ? 'Đã từ chối'
                                        : kol.cooperationStatus === 'BLOCKED'
                                          ? 'Đã khóa'
                                          : 'Đã chấm dứt'}
                                </span>
                                {kol.cooperationStatus === 'PENDING' && kol.requestedByKol && kol.cooperationId && (
                                  <span className="kol-cooperation-pending-dot" role="img" aria-label="Có yêu cầu hợp tác cần phản hồi" title="Chọn KOL, mở trạng thái bên phải để duyệt hợp tác"/>
                                )}
                                {(kol.cooperationStatus === 'CANCELLED' || kol.cooperationStatus === 'REJECTED' || kol.cooperationStatus === 'TERMINATED') && filterTag === 'CLOSED' && kol.email && (
                                  <button
                                    type="button"
                                    disabled={actingCoopKolId === kol.id}
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      void handleQuickInviteKol(kol);
                                    }}
                                    className="ml-auto rounded border border-[#C59B58] bg-white px-1.5 py-0.5 text-[9.5px] font-bold text-[#8C6226] hover:bg-[#FBF5EB] cursor-pointer disabled:opacity-50"
                                  >
                                    Mời lại
                                  </button>
                                )}
                              </div>
                            )}

                            {/* Row 2: Subtitle (Handle or Gmail) + Revenue / Samples / Commission */}
                            <div className={`flex items-center justify-between gap-1 ${kol.cooperationStatus === 'PENDING' && kol.requestedByKol && !kol.lastMessage && pendingSamples === 0 ? 'kol-contact-redundant-preview' : ''}`}>
                              <div className="flex items-center gap-1 min-w-0 flex-1">
                                {isEmail ? (
                                  <Mail className="w-3 h-3 text-[#B88E4F] shrink-0" />
                                ) : !kol.cooperationStatus && !kol.lastMessage && pendingSamples === 0 && Boolean(kol.handle) ? (
                                  <span className="text-[11px] font-bold text-[#B88E4F] leading-none shrink-0">@</span>
                                ) : null}
                                <span
                                  className="truncate text-[11px] font-medium text-[#7D715E] group-hover:text-[#1A1612] transition-colors"
                                  title={isEmail ? kol.email : subText}
                                >
                                  {isEmail ? subText : subText.replace(/^@/, '')}
                                </span>
                              </div>

                              {pendingSamples > 0 ? (
                                <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-amber-50 text-amber-700 border border-amber-200 shrink-0 flex items-center gap-1 shadow-2xs">
                                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>
                                  {pendingSamples} mẫu
                                </span>
                              ) : kol.commissionRate != null ? (
                                <span className="text-[9px] font-bold text-[#B88E4F] shrink-0 bg-[#FBF5EB] px-1.5 py-0.5 rounded-md border border-[#EEDFC6]/70">
                                  HH {kol.commissionRate}%
                                </span>
                              ) : kol.stats.totalRevenue > 0 ? (
                                <span className="text-[10px] font-bold text-[#1A1612] shrink-0">
                                  {(kol.stats.totalRevenue / 1000000).toFixed(1)}M ₫
                                </span>
                              ) : (
                                null
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Quick footer invite CTA */}
              </>
            )}
          </div>

          {/* RIGHT COLUMN: Dedicated KOL Workspace */}
          <div className="shop-kol-detail flex-1 flex flex-col min-w-0 min-h-0 bg-white">
            {!selectedKol ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#FAF8F5]">
                <div className="w-14 h-14 rounded-2xl bg-[#FBF5EB] border border-[#EEDFC6] text-[#B88E4F] flex items-center justify-center mb-3 shadow-2xs">
                  <Users className="w-7 h-7" />
                </div>
                <h3 className="text-base font-extrabold text-[#1A1612] m-0">Chưa có kết nối nào với KOL</h3>
                <p className="text-xs text-[#7D715E] max-w-sm mt-1.5 mb-4 leading-relaxed">
                  Chưa có nhà sáng tạo nào gửi tin nhắn hay yêu cầu mẫu thử. Hãy dùng tính năng Khám phá KOL để tìm kiếm và mời các nhà sáng tạo hợp tác đẩy số.
                </p>
                <button
                  type="button"
                  onClick={() => setShowDiscoveryModal(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#C59B58] hover:bg-[#B88E4F] text-white text-xs font-bold transition shadow-sm cursor-pointer"
                >
                  <Users className="w-4 h-4" />
                  <span>Khám phá danh bạ KOL</span>
                </button>
              </div>
            ) : (
              <>
                <div className="partner-strip">
                  <div className="group relative flex min-w-0 self-stretch">
                    <button type="button" aria-label={`Xem hồ sơ ${selectedKol.fullName}`} onClick={()=>openKolProfile(selectedKol.id)}
                      className="flex w-full items-center gap-2 text-left">
                      <KolAvatar src={selectedKol.avatarUrl} name={selectedKol.fullName} id={selectedKol.id}
                        className="size-9 shrink-0 rounded-full! object-cover text-xs font-bold text-[#90682F]"/>
                      <span className="truncate text-sm font-bold">{selectedKol.fullName.replace(/\s*\([^)]*\)/g, '').trim() || selectedKol.fullName}</span>
                      {selectedKol.kycStatus === 'VERIFIED' && <BadgeCheck size={16} className="shrink-0 fill-[#059669] text-white" aria-label="Đã xác thực"/>}
                    </button>
                    <div className="absolute -left-3 right-0 top-full z-30 hidden pt-[10px] group-hover:block group-focus-within:block @max-[766px]/kol-detail:-left-2">
                      <div className="overflow-hidden rounded-[9px]! border border-[#EAE4D7] bg-white text-xs shadow-[0_6px_20px_rgba(35,29,21,0.11)]">
                        <div className="flex items-center gap-1.5 border-b border-[#EAE4D7] bg-[#FBF5EB] px-3 py-2">
                          <strong className="min-w-0 [overflow-wrap:anywhere] text-sm">{selectedKol.fullName}</strong>
                          {selectedKol.kycStatus === 'VERIFIED' && <BadgeCheck size={16} className="shrink-0 fill-[#059669] text-white" aria-label="Đã xác thực"/>}
                        </div>
                        <div className="max-h-[35vh] divide-y divide-[#EAE4D7] overflow-y-auto">
                      {allChannels.length ? allChannels.map((channel, index) => (
                        <a key={index} href={channel.url} target="_blank" rel="noreferrer"
                          className="flex items-center gap-1.5 px-2 py-2 hover:bg-[#FAF8F5] focus-visible:bg-[#FAF8F5]">
                          <span className="grid size-8 shrink-0 place-items-center rounded-[6px] border border-[#EAE4D7]" aria-label={channel.platform}>
                            <SocialBrandIcon platform={channel.platform} className="size-4" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block font-semibold [overflow-wrap:anywhere]">{channel.handle || channel.platform}</span>
                            <span className="block text-[11px] text-[#7D715E] tabular-nums">{channel.followers.toLocaleString('vi-VN')} người theo dõi</span>
                          </span>
                          <ArrowUpRight size={16} className="shrink-0 text-[#895514]" />
                        </a>
                      )) : <span className="block px-3 py-2 text-[#7D715E]">Chưa liên kết kênh</span>}
                        </div>
                      </div>
                    </div>
                  </div>
                  <nav aria-label="Nội dung đối tác" data-chat-open={activeTab === 'messages'}>
                    {([
                      ['messages','Tin nhắn',MessageSquare],
                      ['samples','Hàng mẫu',Package],
                    ] as const).filter(([tab]) => tab !== 'messages' || activeTab !== 'messages').map(([tab,label,Icon])=>(
                      <button key={tab} id={`tab-btn-${tab}`} type="button" aria-pressed={activeTab===tab}
                        onClick={()=>{
                          setViewMode('CRM');
                          if(tab==='samples') setSampleFilter(selectedPendingVideos > 0 && selectedPendingVideos === selectedSampleActionCount ? 'VIDEO_SUBMITTED' : 'ALL');
                          handleTabChange(tab);
                        }}>
                        <Icon size={15} aria-hidden="true"/>{label}
                        {tab==='samples' && hasSampleAlert && <span className="partner-alert" data-sample-action-count={selectedSampleActionCount} title="Có thông báo hàng mẫu"><span className="sr-only">Có thông báo hàng mẫu</span></span>}
                        {tab==='messages' && unreadMessages>0 && <span className="partner-alert" title={`${unreadMessages} tin chưa đọc`}/>}
                      </button>
                    ))}
                    {(() => {
                      const kolCoupons = couponsByKolId[selectedKol.id] || [];
                      const now = Date.now();
                      const activeKolCoupon = kolCoupons.find(c => isCurrentKolCoupon(c, now));
                      const pendingKolCoupon = kolCoupons.find((c) => c.status === 'PENDING_APPROVAL');
                      return (
                        <button
                          type="button"
                          id="btn-header-kol-coupon"
                          onClick={() => setShowQuickCouponModal(true)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-2.5 text-xs font-semibold text-[#8C6226] hover:bg-[#F3EFE6] cursor-pointer whitespace-nowrap"
                          title={pendingKolCoupon ? `Chờ duyệt · ${pendingKolCoupon.displayCode}` : activeKolCoupon ? `Đang sử dụng · ${activeKolCoupon.displayCode}` : 'Quản lý mã ưu đãi KOL'}
                        >
                          <Ticket className="h-3.5 w-3.5 text-[#B88E4F]" />
                          <span className="hidden md:inline">
                            {pendingKolCoupon
                              ? 'Duyệt mã'
                              : 'Mã ưu đãi'}
                          </span>
                          <span className="md:hidden">Mã KOL</span>
                          {pendingKolCoupon ? <span className="partner-alert" title="Có mã ưu đãi chờ duyệt" /> :
                            activeKolCoupon && <span className="partner-alert coupon-active"><span className="sr-only">Có mã đang sử dụng</span></span>}
                        </button>
                      );
                    })()}
                  </nav>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      id="btn-header-exclusive-deal"
                      disabled={selectedKol.cooperationStatus !== 'APPROVED'}
                      onClick={() => setShowExclusiveDealModal(true)}
                      onPointerEnter={preloadDeal} onFocus={preloadDeal}
                      className="kol-chat-deal disabled:cursor-not-allowed disabled:opacity-45"
                      title={
                        selectedKol.cooperationStatus === 'APPROVED'
                          ? 'Đề xuất thỏa thuận thù lao độc quyền cho đối tác'
                          : selectedKol.cooperationStatus === 'PENDING'
                            ? 'Cần xác nhận hợp tác từ hai bên trước khi tạo Deal độc quyền.'
                            : !selectedKol.cooperationStatus
                              ? 'Cần mời hợp tác và được KOL chấp nhận trước khi tạo Deal mới.'
                              : 'Hợp tác đang ở trạng thái Đã từ chối / Đã chấm dứt. Cần mời lại hợp tác trước khi tạo Deal mới.'
                      }
                    >
                      {!!selectedActivity?.deals && <span className="partner-alert" title="Có đề xuất Deal chờ xử lý"/>}
                      <Handshake className="h-4 w-4" />
                      <span className="hidden sm:inline">Đề xuất Deal</span><span className="sm:hidden">Đề xuất</span>
                    </button>
                    <PartnerMore key={selectedKol.id} pending={profilePending}>
                      <KolCooperationDetails key={selectedKol.id} kol={selectedKol} busy={Boolean(actingCoopKolId)} onDecision={handleDecisionCooperation} onChanged={loadBackendData} />
                      <button id="tab-btn-performance" type="button" aria-pressed={activeTab==='performance'} onClick={()=>handleTabChange('performance')}>
                        <BarChart3 size={16}/>Hiệu suất
                      </button>
                      <button id="tab-btn-profile" type="button" aria-pressed={activeTab==='profile'} onClick={()=>handleTabChange('profile')}>
                        <UserCheck size={16}/>Hồ sơ
                        {profilePending && <span className="kol-cooperation-badge ml-auto size-2 rounded-full bg-[#DC2626]" title="Yêu cầu hợp tác chờ duyệt"><span className="sr-only">1</span></span>}
                      </button>
                    {(!selectedKol.cooperationStatus || selectedKol.cooperationStatus === 'CANCELLED' || selectedKol.cooperationStatus === 'REJECTED' || selectedKol.cooperationStatus === 'TERMINATED') && selectedKol.email && (
                      <button
                        type="button"
                        disabled={actingCoopKolId === selectedKol.id}
                        onClick={() => void handleQuickInviteKol(selectedKol)}
                        className="inline-flex h-8 items-center gap-1 rounded-xl border border-[#C59B58] bg-[#FBF5EB] px-2.5 text-xs font-bold text-[#8C6226] hover:bg-[#F3EFE6] cursor-pointer disabled:opacity-50 whitespace-nowrap"
                        title={selectedKol.cooperationStatus ? 'Gửi lời mời kết nối hợp tác trở lại' : 'Gửi lời mời hợp tác chính thức tới KOL'}
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>{actingCoopKolId === selectedKol.id ? 'Đang gửi…' : selectedKol.cooperationStatus ? 'Mời lại hợp tác' : 'Mời hợp tác'}</span>
                      </button>
                    )}
                    {selectedKol.cooperationStatus === 'APPROVED' && (
                      <>
                      <hr className="mx-2 my-1 border-[#EAE4D7]"/>
                      <button
                        type="button"
                        id="btn-header-terminate-collab"
                        onClick={() => handleTerminateCollaboration(selectedKol.id)}
                        className="inline-flex h-9 items-center gap-1 rounded-lg border border-[#EAE4D7] bg-white px-2.5 text-xs font-semibold text-[#7D715E] hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#DC2626] transition cursor-pointer whitespace-nowrap"
                        title="Kiểm tra ràng buộc & chấm dứt hợp tác với KOL"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                        <span>Chấm dứt</span>
                      </button>
                      </>
                    )}
                    </PartnerMore>
                  </div>
                </div>

            {/* 3. Sub-Tab Content Areas */}
            <div className="flex-1 min-h-0 relative overflow-hidden flex flex-col bg-white">
              {/* TAB 1: MESSAGES (Full height seamless embedded ChatBox with persistent DOM cache) */}
                  <div className={`h-full min-h-0 w-full overflow-hidden [&_.chat-message-list]:overscroll-y-contain ${activeTab === 'messages' ? 'block' : 'hidden'}`}>
                    <div className="h-full min-h-0 overflow-hidden">
                      <ChatBoxPage
                        embedded
                        targetCollaboratorId={selectedKol.id}
                        targetCollaboratorName={selectedKol.fullName}
                        targetCollaboratorAvatar={selectedKol.avatarUrl}
                        cooperationStatus={selectedKol.cooperationStatus ?? null}
                        hideSidebar
                        hideHeaderInChat
                        className="h-full w-full border-0 rounded-none shadow-none bg-white"
                        initialConversations={rawConversations}
                      />
                    </div>
                  </div>

                  {/* Các Tab còn lại: Có vùng cuộn độc lập bên trong */}
                  <div ref={sampleScroll} className={`h-full w-full overflow-y-auto px-3 pb-4 pt-1.5 sm:px-4 space-y-3 ${activeTab !== 'messages' ? 'block' : 'hidden'}`}>

                  {/* TAB 2: SAMPLE REQUESTS MANAGEMENT */}
                  {activeTab === 'samples' && (
                  <section className="@container mt-1.5 min-w-0 rounded-[9px]! border border-[#EAE4D7] bg-white px-3 @lg/kol-detail:px-4">
                    {!detailSample && <div className="flex min-h-13 flex-wrap items-center justify-between gap-2 border-b border-[#EAE4D7] py-2">
                      <h3 className="text-sm font-bold text-[#1A1612] @lg:text-base">
                        Danh sách hàng mẫu <span className="ml-1 text-sm font-medium tabular-nums text-[#7D715E]">{currentKolSamples.length}</span>
                      </h3>
                      <Select aria-label="Lọc yêu cầu hàng mẫu" matchTriggerWidth portal align="right" searchable={false}
                        value={sampleFilter}
                        onChange={e=>setSampleFilter(e.target.value as typeof sampleFilter)}
                        className="relative h-8! min-h-8! w-[168px]! justify-center! [&>svg]:absolute [&>svg]:right-2 [&>svg]:size-3 rounded-[6px]! border-[#EAE4D7] px-3! py-0! text-xs! aria-expanded:border-[#C59B58]! shadow-none"
                        menuClassName="sample-status-menu"
                        triggerContent={<span className="relative text-center">
                          {sampleFilter === 'ALL' ? 'Trạng thái' : sampleLabels[sampleFilter]}
                          {hasSampleAlert && <span role="status" aria-label="Có thông báo hàng mẫu" title="Có thông báo hàng mẫu" className="absolute left-full top-1/2 ml-1 -translate-y-1/2 size-1.5 rounded-full bg-[#DC2626]"/>}
                        </span>}
                        options={Object.entries(sampleLabels).flatMap(([value,label])=>{
                          const count=(samplesMap[selectedKol.id] || []).filter(item=>value==='ALL'||displaySampleStatus(item)===value).length;
                          if (!count && value !== 'ALL' && value !== sampleFilter) return [];
                          return {value,label,content:<span data-sample-filter={value} className="flex-1 text-center">{label}<span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-right font-medium tabular-nums text-[#7D715E]">{count}</span></span>};
                        })}
                      />
                    </div>}
                  {/* Samples list */}
                  {currentKolSamples.length === 0 ? (
                    <div className="kol-samples-empty bg-white border border-[#EAE4D7] rounded-xl py-8 px-4 text-center">
                      <Package className="w-7 h-7 text-[#C59B58] mx-auto mb-3" />
                      <h4 className="text-sm font-semibold text-[#1A1612]">{sampleFilter === 'ALL' ? 'Chưa có yêu cầu hàng mẫu' : 'Không có mẫu ở trạng thái này'}</h4>

                    </div>
                  ) : (
                    <div className="divide-y divide-[#EAE4D7] pb-1">
                      {(detailSample ? [detailSample] : currentKolSamples).map((item) => {
                        const status = displaySampleStatus(item);
                        const dot = ['SHIPPED','RECEIVED','COMPLETED'].includes(status) ? 'bg-[#059669]'
                          : ['REJECTED','CANCELLED','OVERDUE','DELIVERY_ISSUE'].includes(status) ? 'bg-[#DC2626]' : 'bg-[#D97706]';
                        const date = new Date(item.createdAt).toLocaleDateString('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric'});
                        const statusLabel = <span className="inline-flex items-center gap-2 text-xs @lg:text-[13px]">
                          <span className={`size-2 shrink-0 rounded-full ${dot}`}/>{sampleLabels[status as keyof typeof sampleLabels] ?? status}
                        </span>;
                        if (!detailSample) return (
                        <div key={item.id} data-sample-request-id={item.id}>
                          <button type="button" onClick={()=>{
                            listPosition.current = {top:sampleScroll.current?.scrollTop ?? 0, id:item.id};
                            setDetailId(item.id);
                          }} className="grid w-full cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 py-2 text-left hover:bg-[#FAF8F5] @lg:grid-cols-[58px_minmax(0,1.15fr)_minmax(0,1fr)_auto] @lg:gap-x-3.5">
                            <img src={item.product.thumbnail || '/assets/product-placeholder.svg'} alt="" onError={handleProductImageError}
                              className="row-span-2 h-12 w-12 rounded-[6px]! bg-[#FAF8F5] object-contain @lg:row-span-1 @lg:h-[52px] @lg:w-full"/>
                            <span className="min-w-0 text-[13px]">
                              <strong className="block truncate font-semibold text-[#1A1612]" title={item.product.title}>{item.product.title}</strong>
                              <span className="text-xs tabular-nums text-[#7D715E]">{date}</span>
                            </span>
                            <span className="col-start-2 @lg:col-start-auto">{statusLabel}</span>
                            <span className="col-start-3 row-span-2 row-start-1 flex items-center gap-1 text-xs font-semibold text-[#90682F] @lg:col-start-4 @lg:row-span-1 @lg:text-[13px]">
                              Chi tiết <ChevronRight size={15}/>
                            </span>
                          </button>
                        </div>
                        );
                        return (
                        <article key={item.id} data-sample-request-id={item.id} className="partner-sample-card pb-3 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200">
                          <header className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 border-b border-[#EAE4D7] bg-white py-2.5">
                            <div className="flex items-center gap-2.5">
                              <button type="button" data-sample-back aria-label="Quay lại danh sách hàng mẫu" onClick={()=>setDetailId(null)}
                                className="grid size-8 cursor-pointer place-items-center rounded-[5px]! border border-[#C59B58] text-[#90682F] hover:bg-[#FBF5EB]">
                                <ArrowLeft size={17}/>
                              </button>
                              <h3 className="text-sm font-bold @lg:text-base">Chi tiết hàng mẫu</h3>
                            </div>
                            {statusLabel}
                          </header>
                          <div className="flex flex-col gap-3">
                            <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 pt-3 @lg:grid-cols-[auto_minmax(0,1fr)_auto]">
                              <img src={item.product.thumbnail || '/assets/product-placeholder.svg'} alt="" onError={handleProductImageError} className="size-16 rounded-[6px]! bg-[#FAF8F5] object-contain"/>
                              <div className="min-w-0">
                                <h4 className="break-words text-sm font-bold">{item.product.title}</h4>
                                <p className="mt-1 text-xs text-[#7D715E]">Ngày yêu cầu · {date}</p>
                              </div>
                              <dl className="col-span-2 flex divide-x divide-[#EAE4D7] text-xs text-[#7D715E] @lg:col-span-1 @lg:border-l @lg:border-[#EAE4D7]">
                                <div className="px-4"><dt>Giá mẫu</dt><dd className="mt-1 text-sm font-bold text-[#1A1612]">{Number(item.product.price || 0).toLocaleString('vi-VN')} ₫</dd></div>
                                <div className="pl-4"><dt>Thù lao</dt><dd className="mt-1 text-sm font-bold text-[#1A1612]">{item.product.commissionRate != null ? item.product.commissionRate + '%' : '—'}</dd></div>
                              </dl>
                            </div>
                            <div className="flex flex-wrap gap-x-5 gap-y-1 rounded-[5px]! bg-[#FBF5EB] px-3 py-2 text-xs text-[#655846] empty:hidden">
                              {item.expectedVideoAt && !['PENDING', 'APPROVED', 'SHIPPED', 'DELIVERY_ISSUE'].includes(item.status) && (
                                <div>Ngày KOL dự kiến đăng: {new Date(item.expectedVideoAt).toLocaleDateString('vi-VN')}</div>
                              )}
                              {item.deadlineAt && !['PENDING', 'APPROVED', 'SHIPPED', 'DELIVERY_ISSUE', 'COMPLETED', 'REJECTED', 'CANCELLED'].includes(item.status) && (
                                <div className={item.status === 'OVERDUE' ? 'font-bold text-rose-700' : 'font-semibold text-[#8C6226]'}>
                                  Hạn nộp video: {new Date(item.deadlineAt).toLocaleString('vi-VN')}
                                </div>
                              )}
                              {item.revisionDeadlineAt && ['REVISION_REQUIRED', 'OVERDUE'].includes(item.status) && (
                                <div className="font-semibold text-[#8C6226]">Hạn sửa video: {new Date(item.revisionDeadlineAt).toLocaleString('vi-VN')}</div>
                              )}
                              {item.videoRejectionReason && (
                                <div className="text-rose-700">Lý do yêu cầu sửa: {item.videoRejectionReason}</div>
                              )}
                              {item.rejectedReason && (
                                <div className="text-rose-700">Ghi chú xử lý: {item.rejectedReason}</div>
                              )}
                            </div>

                            <PartnerSampleDetails item={item} />

                            {/* Actions by status */}
                            <div className="partner-sample-footer flex w-full flex-wrap items-center justify-end gap-2 border-t border-[#EAE4D7] pt-2.5">
                              <div className="sample-deadline-actions grid! grid-cols-[repeat(2,_minmax(0,_1fr))]! [align-items:start]! gap-[6px_10px]! w-[min(100%,_370px)]! [&:empty]:hidden! [&_.sample-violation-button]:w-full! [&_.sample-violation-button]:min-h-[38px]! [&_.sample-violation-button]:justify-center! [&_.sample-violation-button]:p-[9px_12px]! [&_.sample-violation-button]:font-[500]! [&_.sample-violation-button]:leading-[18px]! [&_.sample-violation-button]:whitespace-nowrap! [&_.sample-violation-button_svg]:shrink-0! [&_.sample-violation-unavailable]:contents! [&_.sample-violation-unavailable_small]:col-[1_/_-1]! [&_.sample-violation-unavailable_small]:text-right! [&_.sample-violation-unavailable_small]:text-[length:10px]! [&_.sample-violation-unavailable_small]:leading-[16px]! [&_.sample-violation-state]:col-[1_/_-1]! [@media(max-width:400px)]:[&&]:gap-[6px]! [@media(max-width:400px)]:[&&]:[&_.sample-violation-button]:p-[8px_6px]! [@media(max-width:400px)]:[&&]:[&_.sample-violation-button]:text-[length:11px]! ">
                                <SampleDeadlineExtension request={item} onSuccess={() => void loadBackendData()} />
                                <SampleViolationAction request={item} blocked={Boolean(item.sampleRequestsBlockedAt)} onSuccess={() => void loadBackendData()} />
                              </div>
                              {item.status === 'PENDING' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={processingSampleIds.includes(item.id) || loadingBackendData}
                                    onClick={() => handleRejectSample(item.id)}
                                    className="px-3 py-2 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition cursor-pointer"
                                  >
                                    Từ chối
                                  </button>
                                  <button
                                    type="button"
                                    disabled={processingSampleIds.includes(item.id) || loadingBackendData}
                                    onClick={() => handleApproveSample(item.id)}
                                    className="px-4 py-2 rounded-xl text-xs font-bold text-[#231D15] bg-[#C59B58] hover:bg-[#B88E4F] transition shadow-xs cursor-pointer"
                                  >
                                    {processingSampleIds.includes(item.id) ? 'Đang duyệt…' : 'Duyệt mẫu'}
                                  </button>
                                </>
                              )}

                              {(!isSandboxShipment(item) && (item.status === 'APPROVED' || item.status === 'DELIVERY_ISSUE')) && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTrackingModalItem(item);
                                    setTrackingCodeInput('');
                                  }}
                                  className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-3 py-2 text-[11px] font-semibold text-[#795A2D] transition hover:bg-[#F3EFE6]"
                                >
                                  <Truck className="w-3.5 h-3.5" />
                                  {item.status === 'DELIVERY_ISSUE' ? 'Tạo lại vận đơn GHN' : 'Tạo vận đơn GHN'}
                                </button>
                              )}

                              {item.status === 'SHIPPED' && (
                                <span className="text-xs text-[#7D715E] font-semibold flex items-center gap-1">
                                  <Clock className="w-3.5 h-3.5" /> Chờ KOL nhận mẫu
                                </span>
                              )}

                              {item.status === 'VIDEO_SUBMITTED' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleReviewSampleVideo(item, 'REJECTED')}
                                    disabled={loadingBackendData || processingSampleIds.includes(item.id) || !pendingSampleVideo(item)}
                                    className="px-3 py-2 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                                  >Yêu cầu sửa</button>
                                  <button
                                    type="button"
                                    onClick={() => handleReviewSampleVideo(item, 'APPROVED')}
                                    disabled={loadingBackendData || processingSampleIds.includes(item.id) || !pendingSampleVideo(item)}
                                    className="px-3 py-2 rounded-xl text-xs font-bold text-[#231D15] bg-[#C59B58] hover:bg-[#B88E4F] transition cursor-pointer disabled:cursor-not-allowed disabled:opacity-50"
                                  >{processingSampleIds.includes(item.id) ? 'Đang xử lý...' : 'Nghiệm thu video'}</button>
                                </>
                              )}
                            </div>
                          </div>
                        </article>
                        );
                      })}
                    </div>
                  )}
                  </section>
              )}

              {/* TAB 3: PERFORMANCE & AFFILIATE ORDERS (Tone Sáng, Sang Trọng, Chuẩn SCANMS) */}
              {activeTab === 'performance' && (() => {
                const displayRevenue = kolPerformance?.totalRevenue || 0;
                const displayOrders = kolPerformance?.totalOrders || 0;
                const displayCommission = kolPerformance?.accruedCommission || 0;

                const ordersList = kolOrders.map((ord: any) => ({
                  id: ord.id,
                  orderCode: ord.orderCode || ord.externalOrderSn || `#${ord.id?.slice(0, 8)}`,
                  createdAt: ord.createdAt ? new Date(ord.createdAt).toLocaleDateString('vi-VN', {
                    hour: '2-digit',
                    minute: '2-digit',
                    day: '2-digit',
                    month: '2-digit',
                  }) : '—',
                  customerName: ord.customerName || ord.customerPhoneMasked || 'Khách mua qua link',
                  productTitle: ord.productTitle || (Array.isArray(ord.products) ? ord.products.map((p: any) => `${p.title} (x${p.quantity})`).join(', ') : 'Sản phẩm tiếp thị'),
                  productImage: ord.productImage || ord.products?.[0]?.imageUrl || '',
                  orderTotal: Number(ord.finalAmount || ord.orderTotal || 0),
                  commissionEarned: Number(ord.commissionAmount || ord.commissionEarned || 0),
                  status: ord.status,
                }));

                return (
                  <div className="kol-performance @container overflow-hidden rounded-[8px]! border border-[#EAE4D7] bg-white">
                    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] items-center gap-2.5 px-4 py-3 @[560px]:grid-cols-[1fr_125px_165px]">
                      <h3 className="col-span-2 text-base font-bold text-[#1A1612] @[560px]:col-span-1">Đơn hàng qua tiếp thị</h3>
                        <select aria-label="Kỳ báo cáo" value={performanceRange}
                          onChange={event => { setPerformancePage(1); setPerformanceRange(event.target.value as typeof performanceRange); }}
                          className="flex h-[34px]! w-full min-w-0 cursor-pointer items-center gap-1 rounded-[5px]! border px-2 py-0 text-xs font-semibold tabular-nums transition-colors hover:border-[#C59B58]! @[720px]:w-full [&::picker-icon]:self-center [&::picker-icon]:text-[10px]">
                          <option value="7d">7 ngày</option>
                          <option value="30d">30 ngày</option>
                          <option value="month">Tháng này</option>
                          <option value="all">Toàn thời gian</option>
                        </select>
                        <Select aria-label="Lọc đơn hàng theo trạng thái" value={performanceStatus} searchable={false} portal className="w-full! h-[34px]! min-h-[34px]! rounded-[5px]! border border-[#EAE4D7] bg-white px-3! py-0! text-xs! shadow-none!" onChange={event=>{setPerformancePage(1);setPerformanceStatus(event.target.value);}} options={[
                          {value:'ALL',label:'Tất cả trạng thái'}, {value:'PENDING',label:'Đang xử lý'}, {value:'SHIPPING',label:'Đang giao'}, {value:'DELIVERED_GROUP',label:'Đã giao'}, {value:'CANCELLED',label:'Đã hủy'}, {value:'RETURNS_GROUP',label:'Đổi trả / Khiếu nại'},
                        ]}/>
                    </div>
                    <div className="kol-performance-toolbar border-t border-[#EAE4D7] bg-[#FFFCF7]">
                    <div className="kol-performance-metrics grid min-w-0 grid-cols-3" aria-label="Tổng số liệu trong kỳ báo cáo">
                      {[
                        {label:'Doanh số đã giao',value:kolPerformance?`${displayRevenue.toLocaleString('vi-VN')} ₫`:'—',help:'Giá trị đơn đã giao hoặc hoàn tất trong kỳ, trừ số tiền đã hoàn.'},
                        {label:'Thù lao ghi nhận',value:kolPerformance?`${displayCommission.toLocaleString('vi-VN')} ₫`:'—',help:'Gồm thù lao đang chờ, được duyệt và đã thanh toán; không đồng nghĩa đã rút tiền.'},
                        {label:'Đơn đã giao',value:kolPerformance?displayOrders.toLocaleString('vi-VN'):'—',help:'Đơn đã giao hoặc hoàn tất trên toàn bộ các trang trong kỳ.'},
                      ].map(metric => <div key={metric.label} className="flex min-h-[66px] min-w-0 flex-col justify-center px-2 py-2 @[560px]:px-[18px] [&:not(:first-child)]:border-l border-[#EAE4D7]">
                        <div className="flex items-center gap-1.5 text-xs text-[#7D715E]"><span>{metric.label}</span><span title={metric.help} aria-label={metric.help} tabIndex={0} className="shrink-0"><HelpCircle size={12}/></span></div>
                        <strong title={metric.value} className={`mt-0.5 block overflow-x-auto text-[clamp(13px,2.6cqw,19px)] leading-6 font-bold whitespace-nowrap tabular-nums [scrollbar-width:thin] ${metric.label === 'Thù lao ghi nhận' ? 'text-[#90682F]' : 'text-[#1A1612]'}`}>{metric.value}</strong>
                      </div>)}
                    </div>
                    </div>
                    {performanceError && <div role="alert" className="flex items-center justify-between gap-3 border-t border-[#EAE4D7] px-4 py-3 text-xs text-[#DC2626]"><span>{performanceError}</span><button type="button" onClick={()=>setPerformanceRefresh(value=>value+1)} className="shrink-0 rounded-lg border border-[#EAE4D7] px-3 py-2 text-[#79592C]">Thử lại</button></div>}
                    <div className="kol-performance-orders border-t border-[#EAE4D7]">
                      {loadingKolOrders ? (
                        <p role="status" className="flex items-center justify-center gap-2 border-t border-[#EAE4D7] py-10 text-xs text-[#7D715E]">
                          <RefreshCw size={15} className="animate-spin" />Đang tải đơn hàng…
                        </p>
                      ) : performanceError ? null : !ordersList.length ? (
                        <div className="kol-orders-empty min-h-[108px]!">
                          <ShoppingBag size={26} />
                          <strong>{performanceStatus === 'ALL' ? 'Chưa có đơn hàng trong kỳ này' : 'Không có đơn ở trạng thái này'}</strong>
                        </div>
                      ) : (
                        <div className="overflow-x-auto border-t border-[#EAE4D7]">
                          <table aria-label="Đơn hàng của đối tác" className="w-full min-w-[560px] table-fixed text-xs">
                            <colgroup>
                              <col className="w-[44%]" />
                              <col span={3} />
                            </colgroup>
                            <thead className="bg-[#F3EFE6] text-[#51422E]">
                              <tr className="divide-x divide-[#EAE4D7]">
                                <th scope="col" className="py-2 pr-4 pl-[62px] text-left font-semibold">Mã đơn · Sản phẩm</th>
                                <th scope="col" className="px-3 py-2 text-center font-semibold">Giá trị</th>
                                <th scope="col" className="px-3 py-2 text-center font-semibold">Thù lao</th>
                                <th scope="col" className="px-3 py-2 text-center font-semibold">Trạng thái</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-[#EAE4D7]">
                              {ordersList.map(order => {
                                const status = ({
                                  PENDING: 'Đang xử lý', CONFIRMED: 'Đã xác nhận', PROCESSING: 'Đang xử lý',
                                  SHIPPING: 'Đang giao', DELIVERED: 'Đã giao', COMPLETED: 'Hoàn tất',
                                  CANCELLED: 'Đã hủy', RETURN_REQUESTED: 'Yêu cầu đổi trả', RETURNED: 'Đã trả hàng',
                                  DISPUTED: 'Đang khiếu nại',
                                } as Record<string, string>)[order.status] || order.status;

                                return (
                                  <tr key={order.id} className="h-[68px] hover:bg-[#FAF8F5]">
                                    <th scope="row" className="px-4 py-2.5 text-left font-normal">
                                      <span className="flex min-w-0 items-center gap-2.5">
                                        <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-[#EAE4D7] bg-[#FAF8F5]">
                                          {order.productImage ? (
                                            <img src={order.productImage} alt="" onError={handleProductImageError} className="size-6 rounded object-contain" />
                                          ) : <Package size={15} className="text-[#B88E4F]" aria-hidden="true" />}
                                        </span>
                                        <span className="grid min-w-0 flex-1 gap-0.5">
                                          <strong className="truncate leading-4 font-semibold tabular-nums text-[#1A1612]" title={order.orderCode}>{order.orderCode}</strong>
                                          <span className="line-clamp-2 leading-4 wrap-anywhere text-[#554D41]" title={order.productTitle}>{order.productTitle}</span>
                                          <span className="truncate text-[11px] leading-4 text-[#7D715E]" title={`${order.customerName} · ${order.createdAt}`}>{order.customerName} · {order.createdAt}</span>
                                        </span>
                                      </span>
                                    </th>
                                    <td className="px-3 py-3 text-center font-semibold tabular-nums text-[#1A1612]">{order.orderTotal.toLocaleString('vi-VN')} ₫</td>
                                    <td className="px-3 py-3 text-center font-semibold tabular-nums text-[#90682F]">{order.commissionEarned.toLocaleString('vi-VN')} ₫</td>
                                    <td className="px-3 py-3 text-center">
                                      <span className="inline-block max-w-full rounded-[5px]! border border-[#EEDFC6] bg-[#FBF5EB] px-2.5 py-1 text-[11px] leading-tight font-medium wrap-anywhere text-[#79592C]">{status}</span>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                      {!loadingKolOrders&&!performanceError&&ordersList.length>0&&performancePages>1&&<div className="kol-performance-pagination flex items-center justify-end gap-2 border-t border-[#EAE4D7] px-4 py-3 text-xs text-[#7D715E]"><button type="button" disabled={performancePage<=1} onClick={()=>setPerformancePage(page=>page-1)} className="h-8 rounded-lg border border-[#EAE4D7] px-3 disabled:opacity-40">Trước</button><span className="tabular-nums">{performancePage}/{Math.max(1,performancePages)}</span><button type="button" disabled={performancePage>=performancePages} onClick={()=>setPerformancePage(page=>page+1)} className="h-8 rounded-lg border border-[#EAE4D7] px-3 disabled:opacity-40">Sau</button></div>}
                    </div>
                  </div>
                );
              })()}

              {/* TAB 4: PROFILE & SOCIAL CHANNELS */}
              {activeTab === 'profile' && (() => {
                return (
                <div className="kol-channel-profile">
                  {selectedKol.cooperationStatus === 'PENDING' && selectedKol.requestedByKol && selectedKol.cooperationId && (
                    <section className="kol-cooperation-request mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] p-3 text-sm">
                      <div className="min-w-0 flex-1">
                        <strong>{selectedKol.fullName} muốn hợp tác</strong>
                        {selectedKol.cooperationNote && <p className="break-words">{selectedKol.cooperationNote}</p>}
                      </div>
                      <button type="button" disabled={!!actingCoopKolId} className="rounded border border-[#EAE4D7] bg-white px-3 py-2" onClick={()=>void handleDecisionCooperation(selectedKol,false)}>Từ chối</button>
                      <button type="button" disabled={!!actingCoopKolId} className="rounded bg-[#C59B58] px-3 py-2 font-semibold" onClick={()=>void handleDecisionCooperation(selectedKol,true)}>Chấp nhận</button>
                    </section>
                  )}
                  <div className="kol-channel-panel rounded-xl border border-[#EAE4D7] bg-white p-4 text-[#1A1612] sm:p-5">
                    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAE4D7] pb-3">
                      <h3 className="text-sm font-semibold">Thông tin đối tác</h3>
                      <div className="flex min-w-0 items-center gap-1.5 text-xs text-[#7D715E]">
                        <span title={selectedKol.id}>ID: <span className="font-mono">{selectedKol.id.slice(0,8)}</span></span>
                        <button type="button" onClick={()=>void copyPartnerId(selectedKol.id)} aria-label="Sao chép mã đối tác" title={copiedPartnerId===selectedKol.id?'Đã sao chép':'Sao chép đầy đủ ID'} className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-[#FBF5EB] focus-visible:outline-2 focus-visible:outline-[#C59B58]">{copiedPartnerId===selectedKol.id?<Check size={14}/>:<Copy size={14}/>}</button>
                      </div>
                    </header>
                    <div className="kol-profile-columns py-4">
                      <section><h4>Liên hệ</h4><dl>
                        <div><dt>Email</dt><dd>{selectedKol.email||'Chưa cập nhật'}</dd></div>
                        <div><dt>Điện thoại</dt><dd>{selectedKol.phone||'Chưa cập nhật'}</dd></div>
                      </dl></section>
                      <section><h4>Thù lao & định danh</h4><dl>
                        <div><dt>Bậc KOL</dt><dd>{({DIAMOND:'Kim Cương',GOLD:'Vàng',SILVER:'Bạc',BRONZE:'Đồng'} as Record<string,string>)[selectedKol.tier||'']||'Chưa xếp hạng'}</dd></div>
                        <div><dt>Thù lao chuẩn</dt><dd title="Thù lao tiêu chuẩn theo bậc KOL; không cộng dồn với mức Deal độc quyền.">{selectedKol.tier==='DIAMOND'?13:selectedKol.tier==='GOLD'?12:selectedKol.tier==='SILVER'?11:10}%</dd></div>
                        <div><dt>eKYC</dt><dd className={selectedKol.kycStatus==='REJECTED'?'text-[#DC2626]':selectedKol.kycStatus==='PENDING'?'text-[#D97706]':undefined}>{({VERIFIED:'Đã xác minh',PENDING:'Đang xác minh',REJECTED:'Bị từ chối',UNVERIFIED:'Chưa xác minh'} as Record<string,string>)[selectedKol.kycStatus||'']||'Chưa xác minh'}</dd></div>
                      </dl></section>
                    </div>
                    <section className="border-t border-[#EAE4D7] pt-3">
                      <div className="mb-1 flex flex-wrap items-center justify-between gap-2"><h4 className="text-xs font-semibold">Kênh liên kết</h4><button type="button" onClick={handleCopyInviteLink} disabled={copyingLink} className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-xs text-[#79592C] hover:bg-[#FBF5EB] disabled:opacity-40"><Copy size={13}/>{copiedLink?'Đã sao chép':'Sao chép link Shop'}</button></div>
                      <div className="kol-profile-channel-list divide-y divide-[#EAE4D7]">
                        {(selectedKol.socialChannels?.length?selectedKol.socialChannels:selectedKol.primaryChannel?[{...selectedKol.primaryChannel,handle:selectedKol.handle||'',isVerified:false}]:[]).map((channel,index)=><div key={`${channel.platform}-${index}`} className="flex min-w-0 items-center justify-between gap-3 py-3">
                          <div className="flex min-w-0 items-center gap-2.5"><span className="grid size-9 shrink-0 place-items-center rounded-lg border border-[#EAE4D7] bg-white text-[#1A1612]"><SocialBrandIcon platform={channel.platform} className="size-[18px]"/></span><div className="min-w-0"><div className="flex min-w-0 items-center gap-1.5 text-xs font-semibold"><span className="truncate">{({TIKTOK:'TikTok',YOUTUBE:'YouTube',INSTAGRAM:'Instagram',FACEBOOK:'Facebook'} as Record<string,string>)[channel.platform]||channel.platform}: {channel.handle?`@${channel.handle.replace(/^@+/,'')}`:'Chưa cập nhật'}</span>{channel.isVerified&&<CheckCircle2 size={13} className="shrink-0 text-[#059669]" aria-label="Kênh đã xác minh"/>}</div><p className="mt-1 text-[11px] leading-4 text-[#7D715E]">{Number.isFinite(channel.followers)?channel.followers.toLocaleString('vi-VN'):'—'} người theo dõi · Tương tác: {formatPartnerEngagement(channel.engagementRate)}</p></div></div>
                          {channel.url&&<a href={channel.url} target="_blank" rel="noreferrer" className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg border border-[#EAE4D7] px-2.5 text-xs text-[#79592C] hover:bg-[#FBF5EB]">Mở kênh <ExternalLink size={12}/></a>}
                        </div>)}
                        {!selectedKol.socialChannels?.length&&!selectedKol.primaryChannel&&<p className="py-3 text-xs text-[#7D715E]">Chưa liên kết kênh mạng xã hội.</p>}
                      </div>
                    </section>
                  </div>
                </div>
                );
              })()}
            </div>
          </div>
  </>
)}
</div>
</div>

      {trackingModalItem && (
        <SampleWaybillDialog
          sample={trackingModalItem}
          manualTracking={carrierInput === 'GHN' ? undefined : { value: trackingCodeInput, onChange: setTrackingCodeInput }}
          busy={updatingSample}
          key={trackingModalItem.id}
          onAddressChange={() => setSampleShippingError('')}
          error={sampleShippingError}
          onClose={() => {
            setTrackingModalItem(null);
            setSampleShippingError('');
          }}
          onSubmit={handleSaveTracking}
        />
      )}

      {/* MODAL 4: Danh Bạ & Khám Phá Nhà Sáng Tạo (KOL) SCANMS */}
      {discoveryModal}

      {choosingPartner && (
        <DealPartnerPicker partners={kols} hidden={showExclusiveDealModal} onClose={() => setChoosingPartner(false)}
          onSelect={id => {
            setDealPartnerId(id);
            setShowExclusiveDealModal(true);
          }}
        />
      )}
      {showExclusiveDealModal && dealPartner && (
        <CreateExclusiveDealModal
          key={JSON.stringify([ownedStore?.id, dealPartner.id])}
          collaboratorId={dealPartner.id}
          collaboratorName={dealPartner.fullName}
          storeId={ownedStore?.id}
          onBack={choosingPartner ? () => {
            setShowExclusiveDealModal(false);
            setDealPartnerId('');
          } : undefined}
          onClose={() => {
            setChoosingPartner(false);
            setShowExclusiveDealModal(false);
            setDealPartnerId('');
          }}
          onSuccess={() => {
            setChoosingPartner(false);
            setDealPartnerId('');
            setDealRevision(v=>v+1);
            setShowExclusiveDealModal(false);
            toast.success('Đã gửi đề xuất Thỏa thuận Độc quyền thành công!');
            setActiveTab('messages');
          }}
        />
      )}

      {showQuickCouponModal && selectedKol && ownedStore?.id && (
        <QuickKolCouponModal
          isOpen={showQuickCouponModal}
          storeId={ownedStore.id}
          kol={selectedKol}
          onClose={() => setShowQuickCouponModal(false)}
          onUpdated={() => void loadBackendData()}
        />
      )}

      {terminateModalKol && (
        <TerminateCooperationModal
          isOpen={Boolean(terminateModalKol)}
          targetId={terminateModalKol.cooperationId || terminateModalKol.id}
          storeId={ownedStore?.id}
          partnerName={terminateModalKol.fullName}
          mode="shop"
          onClose={() => setTerminateModalKol(null)}
          onTerminated={() => {
            const terminatedId = terminateModalKol.id;
            setKols((prev) =>
              prev.map((k) =>
                k.id === terminatedId ? { ...k, cooperationStatus: 'TERMINATED', hasCooperationHistory: true } : k,
              ),
            );
            setAllPlatformKols((prev) =>
              prev.map((k) =>
                k.id === terminatedId ? { ...k, cooperationStatus: 'TERMINATED', hasCooperationHistory: true } : k,
              ),
            );
            if (lastShopKolHubSnapshot) {
              lastShopKolHubSnapshot.kols = lastShopKolHubSnapshot.kols.map((k) =>
                k.id === terminatedId ? { ...k, cooperationStatus: 'TERMINATED', hasCooperationHistory: true } : k,
              );
            }
          }}
        />
      )}
    </div>
  );
}
