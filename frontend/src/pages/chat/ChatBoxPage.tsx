import { ChatAvatar } from '../../components/chat/ChatAvatar';
import { customerOrderStatuses, OrderDraft, OrderShare, readOrderShare, type DraftOrder } from '../../components/chat/OrderShare';
import { MerchantOrderDetailModal } from "../../components/orders/MerchantOrderDetailModal";
import { Eye, Pencil, Truck, ArrowUpRight, ChevronDown, Paperclip, MoreHorizontal } from 'lucide-react';
import {Bookmark as Saved, Mail as MailIcon, Layers as LayersIcon, Plus as AddChat} from 'lucide-react';
import { PinnedDealsBar } from '../../components/chat/PinnedDealsBar';
import { handleProductImageError } from '@/utils/image-fallback.utils';
import { replyActionClass, replyHighlightClass } from '../../components/chat/chat-reply.styles';
import { CouponVoucherCardBubble, type CouponVoucherCardData } from '../../components/chat/CouponVoucherCardBubble';
import type { PublicStoreCoupon } from '../../services/coupon.service';
import { chatVoucherDiscount } from '../../utils/chat-voucher';
import { getSafeProductImageUrl } from '../../utils/marketplace.utils';
import { useEffect, useLayoutEffect, useRef, useState, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { chatCustomerOrderQuery, chatOrderSummary } from '@/utils/chat-customer-orders';
import { useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { format, isToday, isYesterday } from 'date-fns';
import { vi } from 'date-fns/locale';
import { toast } from 'sonner';
import {
  MessageSquare,
  Plus,
  Search,
  X,
  Send,
  CheckCheck,
  Check,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  AlertTriangle,
  Handshake,
  Tag,
  ShoppingBag,
  FileText,
  Ticket,
  ChevronLeft,
  ChevronRight,
  Loader2,
  MoreVertical,
  Package,
  Copy,
  CornerUpLeft,
  Lightbulb,
} from 'lucide-react';
import { ChatAttachmentButton } from '@/components/chat/ChatAttachmentButton';
import { ConversationExplorer } from '@/components/chat/ConversationExplorer';
import { useConversationDraft } from '@/hooks/useConversationDraft';
import { useChatDialog } from '@/hooks/useChatDialog';
import { useChatReply } from '@/hooks/useChatReply';
import { useChatCapabilities } from '@/hooks/useChatCapabilities';
import { ChatReplyQuote } from '@/components/chat/ChatReplyQuote';
import { ChatOriginalMessage } from '@/components/chat/ChatOriginalMessage';
import { getChatSocket } from '../../services/chat-socket.service';
import api from '../../services/api';
import type { ChatMessage, ChatReply, Conversation } from '@/types/chat.types';
import { CreateExclusiveDealModal } from '../../components/chat/CreateExclusiveDealModal';
import { ExclusiveOfferModal } from '../../components/chat/ExclusiveOfferModal';
import { PartnerRemunerationSummary } from '../../components/chat/PartnerRemunerationSummary';
import { CampaignCardBubble } from '../../components/chat/CampaignCardBubble';
import { parseCampaignCard, parseCouponProposalCard } from '@/utils/chat-explorer';
import { ExclusiveDealCardBubble } from '../../components/chat/ExclusiveDealCardBubble';
import { ProductInquiryCardBubble, type ProductInquiryCardData } from '../../components/chat/ProductInquiryCardBubble';
import { CouponProposalCardBubble } from '../../components/chat/CouponProposalCardBubble';
import { ProposeCouponInChatModal } from '../../components/chat/ProposeCouponInChatModal';
import { productService, type Product } from '../../services/product.service';
import { orderService, type StoreOrderRecord } from '../../services/order.service';

function removeAccents(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd');
}



const ACCENTED_STRICT_PATTERNS = [
  'đụ', 'chó', 'lồn', 'cặc', 'buồi', 'sủa', 'đĩ', 'phò', 'dái', 'đéo', 'đell', 'cút', 'địt', 'chịch', 'xoạc'
];

const BAD_WORDS: string[] = [
  // Viết tắt / Acronyms / Teencode chửi thề
  'dm', 'dcm', 'dkm', 'cmm', 'clm', 'vcl', 'vcc', 'vkl', 'vl', 'ccl', 'clgt', 'dmm', 'đmm', 'đcm', 'đm', 'đkm', 'cl', 'cđmm', 'cdmm', 'vc', 'vch', 'vclol', 'vck', 'vca', 'vlon', 'vclz', 'vloz', 'vklz',

  // Các biến thể của Vãi ...
  'vai lon', 'vai loz', 'vai lozz', 'vai l', 'vai lz', 'vai cut', 'vai ca lon', 'vai ca loz', 'vai buoi', 'vai dai', 'vai lol', 'vai chuong', 'vai ca chuong', 'vai hang', 'vai ca hang',

  // Đéo / Dell
  'deo', 'dell', 'deoo', 'delll',

  // Lol / Lz / Loz / Lồn ghép
  'lol', 'lolz', 'lozl', 'loll', 'loz', 'lz', 'cái lồn', 'con lồn', 'đồ lồn', 'hãm lồn', 'lồn mẹ', 'lồn má', 'thằng lồn', 'mặt lồn',
  'cai lon', 'con lon', 'do lon', 'ham lon', 'lon me', 'lon ma', 'thang lon', 'mat lon',

  // Buồi / Cặc / Chim / Cu / Dái ghép
  'cak', 'cack', 'dau buoi', 'đầu buồi', 'dau cac', 'đầu cặc', 'củ cặc', 'cu cac', 'dam tac', 'cu to', 'chim to', 'cuc cut', 'cục cứt', 'hòn dái', 'hon dai', 'bú cu', 'bu cu',

  // Cụm từ chửi thề: Đụ / Địt / Chịch / Xoạc
  'đụ má', 'đụ mẹ', 'đụ cha', 'đụ bà', 'đụ con mẹ', 'đụ mẹ mày', 'đụ mẹ m',
  'dume', 'duma', 'du me', 'du ma', 'du cha', 'du ba', 'du con me', 'du me may', 'du me m', 'du me no',
  'địt mẹ', 'địt má', 'địt cụ', 'địt con mẹ', 'địt mẹ mày', 'địt mẹ m', 'địt nhau', 'địt bà mày',
  'dit', 'ditme', 'dit me', 'dit ma', 'dit ba', 'dit con me', 'dit cu', 'dit me may', 'dit me m', 'dit nhau', 'dit ba may',
  'phang', 'dam dang',

  // Súc sinh / Súc vật / Sủa / Chó
  'suc sinh', 'súc sinh', 'suc vat', 'súc vật', 'sua bay', 'sủa bậy', 'sua can', 'sủa càn',
  'con chó', 'thằng chó', 'đồ chó', 'chó đẻ', 'chó chết', 'chó điên', 'chó ngu', 'chó má',
  'cho de', 'cho chet', 'cho ngu', 'cho dien', 'cho ma', 'con cho', 'thang cho', 'do cho',
  'oc cho', 'óc chó', 'oc bo', 'óc bò', 'do ngu', 'đồ ngu', 'ngu si', 'ngu dan', 'ngu đần', 'ngu hoc', 'ngu học', 'ngu nhu cho', 'ngu như chó', 'ngu nhu bo', 'ngu như bò', 'ngu nhu heo', 'ngu như heo',
  'do lon', 'đồ lợn', 'do heo', 'đồ heo', 'do bo', 'đồ bò',

  // Khùng / Điên / Hãm
  'thang khung', 'thằng khùng', 'con khung', 'con khùng', 'do khung', 'đồ khùng',
  'thang dien', 'thằng điên', 'con dien', 'con điên', 'do dien', 'đồ điên',
  'do ham', 'đồ hãm',

  // Gái mại dâm / Sỉ nhục phụ nữ
  'con di', 'con đĩ', 'di tho', 'đĩ thõa', 'di diem', 'đĩ điếm', 'cave', 'gai goi', 'gái gọi', 'gai bao', 'gái bao', 'lam di', 'làm đĩ', 'con pho', 'con phò',

  // Cụm từ xúc phạm: Mẹ / Bố / Con mẹ / Tiên sư / Cút / Biến
  'con me m', 'con me may', 'con me no', 'con me', 'me may', 'me m', 'me no', 'me cha', 'me kiep',
  'mẹ mày', 'mẹ m', 'mẹ nó', 'mẹ kiếp', 'mẹ cha',
  'bo may', 'bo m', 'bố mày', 'bố m', 'to cha', 'tổ cha', 'to su', 'tổ sư', 'tien su', 'tiên sư', 'to me', 'tổ mẹ', 'tien me', 'tiên mẹ',
  'mat day', 'mất dạy', 'mat net', 'mất nết', 'chet me', 'chết mẹ', 'chet tiet', 'chết tiệt', 'chet cha', 'chết cha', 'chet ba', 'chết bà',
  'cut di', 'cút đi', 'cut me di', 'cút mẹ đi', 'bien di', 'biến đi', 'bien me di', 'biến mẹ đi',
  'khon nan', 'khốn nạn', 'do khon', 'đồ khốn', 'vo hoc', 'vô học', 'do hen', 'đồ hèn', 'do ban', 'đồ bẩn', 'hen ha', 'hèn hạ',

  // Tiếng Anh
  'fuck', 'fucking', 'fucker', 'fck', 'shit', 'bullshit', 'bitch', 'btch', 'asshole', 'bastard', 'dick', 'pussy', 'cunt', 'slut', 'whore', 'motherfucker'
];

const BANK_FRAUD_KEYWORDS = [
  'stk', 'so tai khoan', 'sotaikhoan', 'so tk', 'sotk', 'tk ngan hang', 'tai khoan ngan hang',
  'chuyen khoan', 'chuyen tien', 'chuyen vao tk', 'ck vao', 'bank qua', 'bank cho', 'chuyen qua stk',
  'vietcombank', 'vcb', 'mbbank', 'mb bank', 'techcombank', 'tcb', 'vietinbank', 'bidv', 'tpbank',
  'vpbank', 'agribank', 'acb', 'sacombank', 'shb', 'hdbank', 'vib', 'ocb', 'msb', 'seabank', 'momo', 'zalopay'
];

function isBankAccountOrFraudText(text: string): boolean {
  if (!text) return false;
  if (text.startsWith('{') && (text.includes('CAMPAIGN_') || text.includes('PRODUCT_INQUIRY') || text.includes('COUPON_VOUCHER') || text.includes('COUPON_PROPOSAL'))) return false;

  const raw = text.toLowerCase().trim();
  const unaccented = removeAccents(raw).replace(/\s+/g, ' ').trim();

  const bankNumberRegex = /\b\d{8,18}\b/;
  const separatedBankNumberRegex = /\b\d{3,6}[\s.-]\d{3,6}[\s.-]\d{3,6}([\s.-]\d{3,6})?\b/;

  if (bankNumberRegex.test(raw) || separatedBankNumberRegex.test(raw)) {
    return true;
  }

  const hasBankKeywords = BANK_FRAUD_KEYWORDS.some((kw) => {
    const escaped = kw.replace(/\s+/g, '\\s+');
    const regex = new RegExp('(^|\\s|[.,:!?])' + escaped + '($|\\s|[.,:!?])', 'i');
    return regex.test(unaccented) || regex.test(raw);
  });

  return hasBankKeywords && /\d{4,}/.test(raw);
}

function isProfaneText(text: string): boolean {
  if (!text) return false;
  if (text.startsWith('{') && (text.includes('CAMPAIGN_') || text.includes('PRODUCT_INQUIRY') || text.includes('COUPON_VOUCHER'))) return false;

  const raw = text.toLowerCase().trim();
  const unaccented = removeAccents(raw)
    .replace(/[@]/g, 'a')
    .replace(/[0]/g, 'o')
    .replace(/[1!|]/g, 'i')
    .replace(/[3]/g, 'e')
    .replace(/[$]/g, 's')
    .replace(/[7]/g, 't')
    .replace(/[._\-*~`+=/\\;,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // 1. Kiểm tra từ ngữ đặc biệt: "cc" (Ngoại trừ dung tích: 50 cc, 100cc)
  const ccRegex = /(^|[\s.,!?:;()_\-"'`~@#$%^&*+=[\]{}|\\/<>])cc($|[\s.,!?:;()_\-"'`~@#$%^&*+=[\]{}|\\/<>])/i;
  if (ccRegex.test(unaccented) || ccRegex.test(raw)) {
    const isCapacityUnit = /\b\d+\s*cc\b/i.test(raw) || /\b\d+\s*cc\b/i.test(unaccented);
    if (!isCapacityUnit) {
      return true;
    }
  }

  // 2. Kiểm tra các từ ngữ có dấu bắt buộc (ACCENTED_STRICT_PATTERNS) trực tiếp trên chuỗi gốc
  for (const aw of ACCENTED_STRICT_PATTERNS) {
    const escaped = aw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
    const regex = new RegExp(`(^|[\\s.,!?:;()_\\-"'\`~@#$%^&*+=\\[\\]{}|\\\\/<>])` + escaped + `($|[\\s.,!?:;()_\\-"'\`~@#$%^&*+=\\[\\]{}|\\\\/<>])`, 'i');
    if (regex.test(raw)) {
      return true;
    }
  }

  // 3. Kiểm tra danh sách BAD_WORDS
  for (const bw of BAD_WORDS) {
    const cleanBw = bw.trim().toLowerCase();
    const cleanBwUnaccented = removeAccents(cleanBw);

    if (raw === cleanBw || unaccented === cleanBwUnaccented) {
      return true;
    }

    const escaped = cleanBwUnaccented.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
    const regex = new RegExp(`(^|[\\s.,!?:;()_\\-"'\`~@#$%^&*+=\\[\\]{}|\\\\/<>])` + escaped + `($|[\\s.,!?:;()_\\-"'\`~@#$%^&*+=\\[\\]{}|\\\\/<>])`, 'i');

    if (regex.test(unaccented) || regex.test(raw)) {
      return true;
    }
  }
  return false;
}




function tryParseExclusiveDealCard(text: string) {
  try {
    const obj = JSON.parse(text);
    if (['EXCLUSIVE_DEAL_PROPOSAL', 'EXCLUSIVE_DEAL_DECISION'].includes(obj.type)) return obj;
  } catch {
    return null;
  }
  return null;
}

function tryParseProductInquiryCard(text: string): ProductInquiryCardData | null {
  if (!text || !text.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(text);
    if (parsed && parsed.type === 'PRODUCT_INQUIRY') {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

function tryParseCouponVoucherCard(text: string): CouponVoucherCardData | null {
  if (!text || !text.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(text);
    if (parsed?.type === 'COUPON_VOUCHER' && parsed.couponId) {
      return {
        type: 'COUPON_VOUCHER',
        couponId: parsed.couponId,
        couponCode: parsed.couponCode || parsed.code || 'VOUCHER',
        discountType: parsed.discountType || 'PERCENTAGE',
        discountValue: Number(parsed.discountValue || 0),
        minimumOrderAmount: parsed.minimumOrderAmount,
        maximumDiscountAmount: parsed.maximumDiscountAmount,
        remainingUses: parsed.remainingUses,
        expiresAt: parsed.expiresAt,
        scopeType: parsed.scopeType,
        products: parsed.products,
        categories: parsed.categories,
        storeName: parsed.storeName,
      };
    }
  } catch {}
  return null;
}


function NewConversationModal({
  onClose,
  onCreated,
  isShop,
  asCustomer,
  customerMode = false,
}: {
  onClose: () => void;
  onCreated: (conv: Conversation) => void;
  isShop: boolean;
  asCustomer: boolean;
  customerMode?: boolean;
}) {
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const listRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [creating, setCreating] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const searchRequest = useRef<AbortController | null>(null);
  const creatingRef = useRef(false);
  const dialog = useRef<HTMLDivElement>(null);
  useChatDialog(dialog, onClose, creating !== null);

  useEffect(() => {
    return () => {
      searchRequest.current?.abort();
    };
  }, []);

  const search = useCallback(
    async (q: string) => {
      searchRequest.current?.abort();
      const controller = new AbortController();
      searchRequest.current = controller;
      setLoading(true);
      setError('');
      try {
        const endpoint = customerMode
          ? `/chat/search-customers?q=${encodeURIComponent(q.trim())}&filter=${filter}&page=${page}`
          : isShop
          ? `/chat/search-collaborators?q=${encodeURIComponent(q.trim())}`
          : `/chat/search-stores?q=${encodeURIComponent(q.trim())}`;
        const res: any = await api.get(endpoint, { signal: controller.signal, headers: { 'x-skip-cache': '1' } });
        if (controller.signal.aborted) return;
        const data = res?.data ?? res;
        const list = Array.isArray(data) ? data : data?.items ?? [];
        setTotal(data?.total ?? list.length);
        setPages(data?.pages ?? 1);
        if (listRef.current) listRef.current.scrollTop = 0;
        setResults(list);
      } catch {
        if (!controller.signal.aborted) { setResults([]); setError('Không tải được danh sách. Vui lòng thử lại.'); }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    },
    [isShop, customerMode, filter, page]
  );

  useEffect(() => {
    const t = setTimeout(() => search(query), query ? 200 : 0);
    return () => { clearTimeout(t); searchRequest.current?.abort(); };
  }, [query, search, attempt]);

  const startChat = async (item: any) => {
    if (creatingRef.current) return;
    creatingRef.current = true;
    const id = item.id;
    setCreating(id);
    try {
      const body = customerMode ? { customerId: id } : isShop
        ? { collaboratorId: id }
        : { storeId: id, ...(asCustomer ? { asCustomer: true } : {}) };
      const res: any = await api.post('/chat/conversations', body);
      const conv = res && res.id ? res : res?.data || res;
      if (conv && conv.id) {
        onCreated(conv);
        onClose();
      } else throw new Error('Không mở được hội thoại. Vui lòng thử lại.');
    } catch (err: any) {
      setError(err.message || 'Không mở được hội thoại. Vui lòng thử lại.');
    } finally {
      creatingRef.current = false;
      setCreating(null);
    }
  };

  return createPortal((
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-[#231D15]/35 backdrop-blur-xs overflow-hidden"
      onClick={onClose}
    >
      <div
        ref={dialog}
        data-customer-picker={customerMode || undefined}
        className="relative grid grid-rows-[auto_auto_minmax(0,1fr)_auto] min-h-0 w-full max-w-[520px] overflow-hidden bg-white text-[#1A1612] border border-[#EAE4D7] rounded-2xl sm:rounded-[20px] shadow-[0_24px_80px_rgba(35,29,21,0.16)] outline-none"
        style={{ height: 'min(640px, calc(100dvh - 40px))', maxHeight: 'calc(100dvh - 40px)' }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-chat-title"
        onClick={e => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between gap-3 p-4 sm:p-5 pb-3 sm:pb-4 border-b border-[#F3EFE6]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="grid place-items-center shrink-0 w-9 sm:w-10 h-9 sm:h-10 border border-[#EEDFC6] rounded-xl bg-[#FBF5EB] text-[#B88E4F]">
              <MessageSquare className="w-4 h-4" />
            </div>
            <div>
              <h3 id="new-chat-title" className="m-0 text-base sm:text-[19px] font-bold leading-snug tracking-tight text-[#1A1612]">{customerMode ? 'Hội thoại mới' : 'Cuộc trò chuyện mới'}</h3>
              <p className="m-0 mt-1 text-xs leading-relaxed text-[#7D715E]">
                {customerMode ? 'Chọn khách đã mua hàng hoặc đã liên hệ gian hàng.' : isShop ? 'Chọn KOL / CTV để trao đổi hợp tác.' : 'Chọn gian hàng để bắt đầu trao đổi.'}
              </p>
            </div>
          </div>
          <button
            className="grid place-items-center shrink-0 w-8 h-8 rounded-lg text-[#7D715E] hover:bg-[#F3EFE6] hover:text-[#1A1612] transition-colors cursor-pointer"
            onClick={onClose}
            title="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="shrink-0 px-4 sm:px-5 py-3">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[#7D715E] pointer-events-none" />
            <input
              id="new-chat-search"
              aria-label={customerMode ? 'Tìm khách hàng' : isShop ? 'Tìm KOL / CTV' : 'Tìm gian hàng'}
              autoFocus
              placeholder={
                customerMode ? 'Tìm tên, số điện thoại, email hoặc mã đơn hàng...'
                : isShop
                  ? 'Tìm theo tên, email, sđt KOL...'
                  : 'Tìm theo tên shop, email chủ shop...'
              }
              value={query}
              onChange={e => { searchRequest.current?.abort(); setPage(1); setQuery(e.target.value); }}
              className="block w-full h-11 pl-10 pr-10 border border-[#EAE4D7] rounded-[11px] bg-[#FAF8F5] text-[#1A1612] text-xs sm:text-[13px] outline-none focus:bg-white focus:border-[#C59B58] focus:ring-2 focus:ring-[#C59B58]/10 transition-all placeholder:text-[#7D715E]"
            />
            {query && (
              <button
                className="grid place-items-center shrink-0 w-8 h-8 text-[#7D715E] hover:text-[#1A1612] absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                aria-label="Xóa tìm kiếm"
                onClick={() => { setPage(1); setQuery(''); }}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {customerMode && <div className="recipient-tabs" role="group" aria-label="Lọc khách hàng">
            {[['all','Tất cả'], ['orders','Đã mua hàng'], ['contact','Đã liên hệ']].map(([value,label]) =>
              <button key={value} aria-pressed={filter === value} onClick={() => {setPage(1); setFilter(value);}}>{label}</button>
            )}
          </div>}
        </div>

        <div ref={listRef} className="min-h-0 overflow-y-auto overscroll-contain px-2 sm:px-3 pb-3 [scrollbar-width:thin]">
          {error && <div role="alert" className="p-3 text-xs text-[#DC2626]">{error}<button type="button" className="ml-2 underline" onClick={() => setAttempt(value => value + 1)}>Thử lại</button></div>}
          {loading && (
            <div className="flex flex-col items-center gap-2.5 py-12 px-4 text-xs text-[#7D715E]">
              <Loader2 className="w-5 h-5 animate-spin text-[#B88E4F]" />
              <span>Đang tìm kiếm...</span>
            </div>
          )}

          {!loading && !error && results.length === 0 && (
            <div className="flex flex-col items-center gap-2.5 py-12 px-4 text-xs text-[#7D715E]">
              <Search className="w-8 h-8 text-stone-300 stroke-1" />
              <p className="m-0">Không tìm thấy {customerMode ? 'khách hàng phù hợp' : isShop ? 'KOL / CTV nào' : 'Cửa hàng nào'}</p>
            </div>
          )}

          {!loading &&
            results.map((item: any) => (
              <div
                key={item.id}
                id={`new-chat-${item.id}`}
                className="flex items-center justify-between gap-2 sm:gap-3 p-2.5 sm:p-3 rounded-[11px] hover:bg-[#FAF8F5] transition-colors border-t border-[#F3EFE6] first:border-t-0"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <ChatAvatar
                    className="w-9 sm:w-[38px] h-9 sm:h-[38px] shrink-0 grid place-items-center bg-[#F3EFE6] border border-[#EAE4D7] rounded-xl text-[#B88E4F] text-sm font-bold"
                    src={isShop
                      ? item.avatarUrl || item.collaboratorProfile?.avatarUrl
                      : item.logoUrl || item.owner?.avatarUrl}
                    name={(isShop ? item.fullName : item.name) || '?'}
                  />
                  <div className="min-w-0">
                    <div className="overflow-hidden text-ellipsis whitespace-nowrap text-[13px] font-semibold leading-snug text-[#1A1612]">
                      {isShop ? item.fullName : item.name}
                    </div>
                    <div className="overflow-hidden text-ellipsis whitespace-nowrap mt-0.5 text-[#7D715E] text-[11px] leading-snug">
                      {customerMode ? (item.orderCount
                        ? <>{item.orderCount} đơn{item.lastOrderAt && ' · Gần nhất ' + new Date(item.lastOrderAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day:'2-digit', month:'2-digit', year:'numeric' })}</>
                        : item.hasConversation ? 'Đã liên hệ' : 'Khách hàng') : isShop
                        ? item.email
                        : item.owner?.fullName
                          ? `Chủ: ${item.owner.fullName}`
                          : item.owner?.email || 'N/A'}
                    </div>
                  </div>
                </div>

                <button
                  className="inline-flex items-center justify-center gap-1.5 shrink-0 min-w-[80px] sm:min-w-[94px] min-h-[34px] px-2.5 py-1.5 border border-[#EEDFC6] rounded-[9px] bg-[#FBF5EB] text-[#1A1612] text-[11px] sm:text-xs font-semibold hover:bg-[#F3EFE6] hover:border-[#C59B58] transition-colors cursor-pointer disabled:opacity-55"
                  disabled={creating !== null}
                  onClick={() => startChat(item)}
                >
                  <MessageSquare className="w-3.5 h-3.5 text-[#B88E4F]" aria-hidden="true" />
                  {creating === item.id ? 'Đang mở...' : customerMode && item.hasConversation ? 'Mở hội thoại' : 'Nhắn tin'}
                </button>
              </div>
            ))}
        </div>
        <div className="px-4 sm:px-5 py-3 border-t border-[#EAE4D7] bg-[#FAF8F5] text-[#7D715E] text-[11px] select-none">
          {customerMode ? <div className="recipient-footer">
            <span aria-live="polite">{loading ? 'Đang tìm…' : error && !results.length ? 'Chưa tải được danh sách' : total + ' khách hàng'}</span>
            {pages > 1 && <div>
              <button disabled={loading || page === 1} onClick={() => setPage(page-1)}>Trước</button>
              {page}/{pages}
              <button disabled={loading || page >= pages} onClick={() => setPage(page+1)}>Sau</button>
            </div>}
          </div> : <>
          <div className="flex items-center justify-between gap-3 font-semibold">
            <span>{customerMode ? 'Khách hàng' : isShop ? 'KOL / CTV' : 'Gian hàng'}</span>
            <span aria-live="polite" className="font-normal">{loading ? 'Đang tìm…' : `${results.length} kết quả`}</span>
          </div>
          <p className="m-0 mt-1">Chọn người nhận để mở cuộc trò chuyện.</p>
          </>}
        </div>
      </div>
    </div>
  ), document.body);
}

const inboxTabs = ['Hội thoại','Chưa đọc','Đã đánh dấu','Tin nhắn mẫu'];
const inboxIcons = [MessageSquare, MailIcon, Saved, LayersIcon];
const CSKH_QUICK_REPLY_GROUPS = [
  {
    title: 'Chào hỏi',
    replies: [
      { title: 'Chào khách', text: 'Dạ chào bạn! Shop có thể hỗ trợ bạn về sản phẩm hoặc đơn hàng nào ạ?' },
      { title: 'Kết thúc hỗ trợ', text: 'Cảm ơn bạn đã liên hệ Shop. Nếu cần hỗ trợ thêm, bạn cứ nhắn tại đây nhé!' },
    ],
  },
  {
    title: 'Sản phẩm',
    replies: [
      { title: 'Hỏi sản phẩm và phân loại', text: 'Bạn cho Shop xin tên sản phẩm và phân loại đang quan tâm để Shop kiểm tra giúp bạn nhé.' },
      { title: 'Kiểm tra giá và tồn kho', text: 'Bạn gửi tên sản phẩm và phân loại muốn mua nhé. Shop sẽ kiểm tra giá, tồn kho và ưu đãi hiện tại.' },
      { title: 'Kiểm tra nguồn gốc', text: 'Bạn gửi tên và phân loại sản phẩm đang hỏi nhé. Shop sẽ đối chiếu thông tin nguồn gốc và giấy tờ hiện có.' },
      { title: 'Thành phần, cách dùng và bảo quản', text: 'Bạn gửi tên và phiên bản sản phẩm nhé. Shop sẽ kiểm tra thành phần, cách dùng hoặc bảo quản theo hướng dẫn tương ứng.' },
      { title: 'Hỏi hạn sử dụng', text: 'Bạn gửi tên và phân loại sản phẩm nhé. Shop sẽ kiểm tra hạn sử dụng của lô hàng hiện có.' },
    ],
  },
  {
    title: 'Đơn hàng',
    replies: [
      { title: 'Kiểm tra đơn và vận đơn', text: 'Bạn cho Shop xin mã đơn nhé. Shop sẽ kiểm tra trạng thái mới nhất và mã vận đơn nếu đã có.' },
      { title: 'Đơn giao chậm', text: 'Dạ, Shop xin lỗi vì đơn giao chậm. Bạn gửi giúp Shop mã đơn để kiểm tra với đơn vị vận chuyển và cập nhật tại đây nhé.' },
      { title: 'Thay đổi thông tin đơn', text: 'Bạn mở Chi tiết đơn trên SCANMS để xem các thao tác còn khả dụng. Nếu chưa thấy mục cần dùng, bạn gửi mã đơn để Shop kiểm tra bước tiếp theo nhé.' },
    ],
  },
  {
    title: 'Đổi trả',
    replies: [
      { title: 'Tiếp nhận vấn đề về kiện hàng', text: 'Shop xin lỗi vì trải nghiệm chưa tốt. Bạn gửi giúp Shop mã đơn và ảnh hoặc video thể hiện tình trạng kiện hàng hay sản phẩm để Shop kiểm tra nhé.' },
      { title: 'Hướng dẫn đổi trả hoặc hoàn tiền', text: 'Bạn mở Chi tiết đơn trên SCANMS, chọn Trả hàng/Hoàn tiền và điền thông tin yêu cầu. Shop sẽ kiểm tra hồ sơ và phản hồi tại đây.' },
      { title: 'Kiểm tra bảo hành hoặc hóa đơn', text: 'Bạn gửi mã đơn hoặc tên sản phẩm nhé. Shop sẽ kiểm tra điều kiện bảo hành hoặc thông tin hóa đơn của đơn đó.' },
      { title: 'Đã tiếp nhận phản ánh', text: 'Shop đã ghi nhận phản ánh của bạn và sẽ chuyển bộ phận phụ trách kiểm tra. Shop sẽ cập nhật tại cuộc trò chuyện này khi có thông tin.' },
    ],
  },
];

const customerDrawerClass = "absolute inset-x-0 bottom-0 z-40 flex h-[min(75dvh,calc(100%-2rem))] min-h-0 flex-col overflow-hidden rounded-t-xl border border-[#EAE4D7] bg-white text-[#1A1612] shadow-[0_-8px_30px_#231D1526] sm:inset-y-0 sm:left-auto sm:h-auto sm:w-[min(380px,55%)] sm:rounded-none sm:border-y-0 sm:border-r-0 sm:shadow-[-8px_0_24px_#231D151a] xl:static xl:w-[360px] xl:shrink-0 xl:shadow-none";

type ShareableCoupon = PublicStoreCoupon & {
  displayCode?: string;
  couponType?: string;
  kolName?: string;
  kolAvatar?: string | null;
};

function useCustomerChatPicker(
  anchor: HTMLButtonElement,
  onClose: () => void,
  locked: { readonly current: boolean },
  maxWidth: number,
  composer?: HTMLDivElement | null,
  drawer = false,
) {
  const [docked, setDocked] = useState(() => drawer && window.innerWidth >= 640);
  useLayoutEffect(() => {
    if (!drawer) return;
    const change = () => setDocked(window.innerWidth >= 640);
    window.addEventListener('resize',change);
    return () => window.removeEventListener('resize',change);
  }, [drawer]);
  const [position, setPosition] = useState({ left: 0, width: 0, maxHeight: 0, edge: 0, above: false });
  const panelRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const close = useCallback((restoreFocus = true) => {
    if (locked.current) return;
    onClose();
    if (restoreFocus && anchor.isConnected) anchor.focus({ preventScroll: true });
  }, [anchor, locked, onClose]);

  useLayoutEffect(() => {
    if (docked) return;
    const viewport = window.visualViewport;
    const update = () => {
      const narrow = Boolean(composer) && (viewport?.width ?? window.innerWidth) < 640;
      const rect = (composer ?? anchor).getBoundingClientRect();
      const viewportTop = viewport?.offsetTop ?? 0;
      const viewportLeft = viewport?.offsetLeft ?? 0;
      const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight);
      const viewportRight = viewportLeft + (viewport?.width ?? window.innerWidth);
      const width = Math.min(maxWidth, viewportRight - viewportLeft - 24, composer ? rect.width : Infinity);
      const aboveEdge = Math.min(rect.top - 8, viewportBottom - 12);
      const belowEdge = Math.max(rect.bottom + 8, viewportTop + 12);
      const spaceAbove = aboveEdge - viewportTop - 12;
      const spaceBelow = viewportBottom - belowEdge - 12;
      const heightLimit = narrow ? Math.min(340, Math.floor((viewport?.height ?? window.innerHeight) * 0.52)) : composer ? 380 : 340;
      const above = spaceAbove >= heightLimit || spaceAbove >= spaceBelow;
      setPosition({
        left: Math.max(viewportLeft + 12, Math.min(composer ? rect.left : rect.right - width, viewportRight - width - 12)),
        width,
        maxHeight: Math.max(0, Math.min(heightLimit, above ? spaceAbove : spaceBelow)),
        edge: above ? window.innerHeight - aboveEdge : belowEdge,
        above,
      });
    };
    update();
    const handleScroll = (event: Event) => {
      if (event.target instanceof Node && panelRef.current?.contains(event.target)) return;
      update();
    };
    const observer = new ResizeObserver(update);
    observer.observe(anchor);
    if (composer) observer.observe(composer);
    window.addEventListener('resize', update);
    window.addEventListener('scroll', handleScroll, true);
    viewport?.addEventListener('resize', update);
    viewport?.addEventListener('scroll', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', handleScroll, true);
      viewport?.removeEventListener('resize', update);
      viewport?.removeEventListener('scroll', update);
    };
  }, [anchor, composer, maxWidth, docked]);

  useEffect(() => {
    if (window.matchMedia('(pointer: fine)').matches) {
      searchRef.current?.focus({ preventScroll: true });
    } else {
      panelRef.current?.focus({ preventScroll: true });
    }
  }, []);

  useEffect(() => {
    const handlePointer = (event: PointerEvent) => {
      const target = event.target;
      if (!docked && target instanceof Node && !panelRef.current?.contains(target) && !anchor.contains(target)) close(false);
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      close();
    };
    document.addEventListener('pointerdown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('pointerdown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [anchor, close, docked]);

  const style = {
    left: position.left,
    width: position.width,
    maxHeight: position.maxHeight,
    ...(position.above ? { bottom: position.edge } : { top: position.edge }),
  };
  return { panelRef, searchRef, close, style, docked };
}

function couponAvailable(coupon: ShareableCoupon) {
  return (coupon.remainingUses == null || coupon.remainingUses > 0) &&
    (!coupon.expiresAt || Date.parse(coupon.expiresAt) > Date.now());
}

function CustomerCouponPicker({ storeId, anchor, onClose, onSelectCoupon }: {
  storeId: string;
  anchor: HTMLButtonElement;
  onClose(): void;
  onSelectCoupon(coupon: ShareableCoupon): void;
}) {
  const [coupons, setCoupons] = useState<ShareableCoupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [details, setDetails] = useState('');
  const unlocked = useRef(false);
  const { panelRef, searchRef, close, style, docked } = useCustomerChatPicker(anchor, onClose, unlocked, 460, undefined, true);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => { list.current?.scrollTo({top:0}); setDetails(''); }, [page,query]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    setCoupons([]);
    if (!storeId) { setLoading(false); setLoadError('Chưa chọn gian hàng.'); return; }
    api.get('/stores/' + storeId + '/coupons/shareable').then(response => {
      if (!active) return;
      const rows = response?.data?.data ?? response?.data ?? response;
      if (!Array.isArray(rows)) throw new Error('Invalid coupon list');
      setCoupons(rows.filter((row: ShareableCoupon) =>
        couponAvailable(row) && row.couponType === 'KOL_EXCLUSIVE' && row.benefitType === 'GOODS' && row.fundingSource === 'SHOP_FUNDED'));
    }).catch(() => { if (active) setLoadError('Không tải được mã ưu đãi.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempt, storeId]);

  const term = removeAccents(query.trim().toLowerCase());
  const visibleCoupons = coupons.filter(c => removeAccents([c.displayCode || c.code, c.kolName].join(' ').toLowerCase()).includes(term));
  const pages = Math.max(1,Math.ceil(visibleCoupons.length / 5));
  const selected = coupons.find(c => c.id === details);
  const scrollPosition = useRef(0);
  const backButton = useRef<HTMLButtonElement>(null);
  const detailTrigger = useRef<HTMLButtonElement | null>(null);
  useLayoutEffect(() => {
    if (selected) backButton.current?.focus({preventScroll:true});
    else if (detailTrigger.current) {
      if (list.current) list.current.scrollTop = scrollPosition.current;
      detailTrigger.current.focus({preventScroll:true});
      detailTrigger.current = null;
    }
  }, [selected]);
  const panel = (
    <section
      id="customer-coupon-picker"
      ref={panelRef}
      role="dialog"
      aria-labelledby="customer-coupon-title"
      tabIndex={-1}
      className={docked ? customerDrawerClass : 'fixed z-[120] flex flex-col overflow-hidden border border-[#EAE4D7] bg-white shadow-lg'}
      style={docked ? undefined : style}
    >
      <header className="flex shrink-0 items-center justify-between gap-2">
        <h3 id="customer-coupon-title" className="flex items-center gap-2">
          <Ticket size={17} color="#B88E4F"/>{selected ? 'Chi tiết mã ưu đãi' : 'Mã ưu đãi KOL'}
          {!selected && !loading && !loadError && <small>{visibleCoupons.length}</small>}
        </h3>
        <button type="button" aria-label="Đóng bảng chọn mã" onClick={()=>close()} className="grid size-8 place-items-center hover:bg-[#FBF5EB]"><X size={16}/></button>
      </header>
      {selected && <>
        <div className="min-h-0 flex-1 overflow-y-auto border-t border-[#EAE4D7] px-3.5 py-3 text-sm">
          <div className="flex items-center gap-2 bg-[#FBF5EB] p-3">
            <ChatAvatar src={selected.kolAvatar} name={selected.kolName || selected.code} className="size-10 shrink-0 object-cover"/>
            <div className="min-w-0"><strong className="block break-all">{selected.displayCode || selected.code}</strong>
            <p className="text-xs text-[#765629]">{selected.kolName || 'Mã độc quyền KOL'}</p></div>
          </div>
          <dl className="divide-y divide-[#EAE4D7]">
            {[
              ['Ưu đãi',chatVoucherDiscount(selected)],
              ['Giảm tối đa',selected.maximumDiscountAmount ? Number(selected.maximumDiscountAmount).toLocaleString('vi-VN')+' ₫' : 'Không giới hạn'],
              ['Đơn tối thiểu',selected.minimumOrderAmount ? Number(selected.minimumOrderAmount).toLocaleString('vi-VN')+' ₫' : 'Không yêu cầu'],
              ['Lượt còn lại',selected.remainingUses ?? 'Không giới hạn'],
              ['Hết hạn (giờ Việt Nam)',selected.expiresAt ? new Date(selected.expiresAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',hour:'2-digit',minute:'2-digit',day:'2-digit',month:'2-digit',year:'numeric'}) : 'Không giới hạn'],
            ].map(([label,value])=><div key={label} className="flex justify-between gap-3 py-3 text-[13px]"><dt className="text-[#7D715E]">{label}</dt><dd className="text-right font-semibold">{value}</dd></div>)}
          </dl>
          <h4 className="border-t border-[#EAE4D7] py-2">Phạm vi áp dụng</h4>
          <ul className="space-y-1 text-[13px]">
            {(selected.scopeType === 'PRODUCTS' ? selected.products?.map(p=>p.title) || ['Theo sản phẩm'] :
              selected.scopeType === 'CATEGORIES' ? selected.categories || ['Theo danh mục'] :
              [selected.scopeType === 'STORE_WIDE' ? 'Toàn cửa hàng' : 'Theo điều kiện của mã']).map((name,i)=><li key={i}>{name}</li>)}
          </ul>
        </div>
        <footer className="shrink-0 gap-2 border-t border-[#EAE4D7]">
          <button ref={backButton} type="button" onClick={()=>setDetails('')}><ArrowLeft size={16}/>Quay lại</button>
          <button type="button" className="border border-[#EEDFC6] bg-[#FBF5EB] px-4" disabled={!couponAvailable(selected)} onClick={()=>{onSelectCoupon(selected);onClose()}}><Send size={15}/>Chọn gửi</button>
        </footer>
      </>}
      <label hidden={!!selected} className="flex shrink-0 items-center gap-2 border border-[#EAE4D7] px-2.5 focus-within:border-[#C59B58]">
        <Search size={16} color="#7D715E"/>
        <input ref={searchRef} aria-label="Tìm mã ưu đãi" placeholder="Tìm mã ưu đãi hoặc tên KOL…" value={query} onChange={e=>{setQuery(e.target.value); setPage(1)}} className="min-w-0 flex-1 outline-none"/>
      </label>
      <div ref={list} hidden={!!selected} aria-busy={loading} className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-[#EAE4D7]">
        {loading && <p role="status" className="px-3 py-4 text-sm text-[#7D715E]">Đang tải mã ưu đãi…</p>}
        {loadError && <p role="alert" className="flex items-center justify-between gap-2 px-3 py-3 text-sm text-[#DC2626]">
          {loadError}
          {storeId && <button type="button" onClick={() => setAttempt(value => value + 1)} className="shrink-0 rounded-md px-2 py-1 text-[#765629] hover:bg-[#FBF5EB]">Thử lại</button>}
        </p>}
        {!loading && !loadError && visibleCoupons.length === 0 && (
          <p className="px-3 py-4 text-sm text-[#7D715E]">{coupons.length ? 'Không tìm thấy mã phù hợp.' : 'Chưa có mã ưu đãi đang hoạt động.'}</p>
        )}
        {visibleCoupons.length > 0 && (
          <ul className="m-0 list-none divide-y divide-[#EAE4D7] p-0">
            {visibleCoupons.slice((page-1)*5,page*5).map(coupon => {
              const code = coupon.displayCode || coupon.code;
              const scope = coupon.scopeType === 'PRODUCTS' ? 'Theo sản phẩm' : coupon.scopeType === 'CATEGORIES' ? 'Theo danh mục' : coupon.scopeType === 'STORE_WIDE' ? 'Toàn cửa hàng' : 'Theo điều kiện của mã';
              const expiry = coupon.expiresAt ? new Date(coupon.expiresAt).toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}) : 'Không giới hạn';

              return <li key={coupon.id} className="space-y-2 py-3 text-xs">
                <div className="flex items-center gap-2">
                  <ChatAvatar src={coupon.kolAvatar} name={coupon.kolName || code} className="size-9 shrink-0 object-cover"/>
                  <div className="min-w-0 flex-1">
                    {coupon.kolName && <p className="truncate text-[13px] font-semibold">{coupon.kolName}</p>}
                    <strong className="break-all text-[#805923]">{code}</strong>
                  </div>
                  <span className="shrink-0 bg-[#FBF5EB] px-2 py-1 font-semibold text-[#805923]">{chatVoucherDiscount(coupon)}</span>
                </div>
                <p className="text-[#625744]">{scope}{coupon.maximumDiscountAmount ? ' · Tối đa '+Number(coupon.maximumDiscountAmount).toLocaleString('vi-VN')+' ₫' : ''}</p>
                <div className="flex justify-between text-[#7D715E]"><span>Hạn sử dụng</span><span>{expiry}</span></div>
                <div className="grid grid-cols-2 gap-2 font-semibold">
                  <button type="button" onClick={event=>{
                    scrollPosition.current = list.current?.scrollTop || 0;
                    detailTrigger.current = event.currentTarget;
                    setDetails(coupon.id);
                  }} className="flex h-9 items-center justify-center gap-2 border border-[#EAE4D7] hover:bg-[#FAF8F5]"><Eye size={15}/>Xem chi tiết</button>
                  <button type="button" onClick={()=>{onSelectCoupon(coupon);onClose()}} className="flex h-9 items-center justify-center gap-2 border border-[#EEDFC6] bg-[#FBF5EB] text-[#765629] hover:bg-[#F3EFE6]"><Send size={15}/>Chọn gửi</button>
                </div>
              </li>;
            })}
          </ul>
        )}
      </div>
      {!selected && pages>1 && <footer className="flex shrink-0 items-center justify-between border-t border-[#EAE4D7] p-3 text-xs">
        <button disabled={page===1} onClick={()=>setPage(page-1)}>Trang trước</button>
        <span>Trang {page}/{pages}</span>
        <button disabled={page===pages} onClick={()=>setPage(page+1)}>Trang sau</button>
      </footer>}
    </section>
  );
  return docked ? panel : createPortal(panel,document.body);
}

type ChatShareProduct = Product & {
  salePrice?: number | null;
  thumbnailUrl?: string;
  images?: Array<string | { url?: string }>;
};

function chatShareProductImage(product: ChatShareProduct) {
  const firstImage = product.images?.[0];
  return getSafeProductImageUrl(
    product.imageUrl || product.thumbnailUrl ||
      (typeof firstImage === 'string' ? firstImage : firstImage?.url) ||
      product.mediaAssets?.[0]?.urlOrContent,
    product.title,
  );
}

function CustomerProductPicker({
  storeId,
  anchor,
  composer,
  onClose,
  onSelectProduct,
}: {
  storeId: string;
  anchor: HTMLButtonElement;
  composer: HTMLDivElement | null;
  onClose: () => void;
  onSelectProduct: (product: ChatShareProduct) => Promise<boolean>;
}) {
  const [products, setProducts] = useState<ChatShareProduct[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [failedId, setFailedId] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const pending = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);
  const { panelRef, searchRef, close, style, docked } = useCustomerChatPicker(anchor, onClose, pending, 480, composer, true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);
    setFailedId(null);
    listRef.current?.scrollTo({ top: 0 });
    if (!storeId) {
      setProducts([]);
      setTotalPages(1);
      setLoadError(true);
      setLoading(false);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const result = await productService.getProducts({ storeId, scope: 'chat-share', search: search.trim() || undefined, page, limit: 20 }, true);
        if (!Array.isArray(result?.items)) throw new Error('Invalid product list');
        if (!active) return;
        setProducts(result.items);
        setTotalPages(result.pagination?.totalPages || 1);
      } catch {
        if (active) {
          setProducts([]);
          setLoadError(true);
        }
      } finally {
        if (active) setLoading(false);
      }
    }, 200);
    return () => { active = false; clearTimeout(timer); };
  }, [storeId, search, page, attempt]);

  const sendProduct = async (product: ChatShareProduct) => {
    if (pending.current) return;
    pending.current = true;
    setSendingId(product.id);
    setFailedId(null);
    try {
      if (await onSelectProduct(product)) {
        if (panelRef.current && anchor.isConnected) anchor.focus({ preventScroll: true });
        onClose();
      } else {
        setFailedId(product.id);
      }
    } catch {
      setFailedId(product.id);
    } finally {
      pending.current = false;
      setSendingId(null);
    }
  };

  const panel = (
    <section
      ref={panelRef}
      id="customer-product-picker"
      role="dialog"
      aria-labelledby="customer-product-title"
      tabIndex={-1}
      className={docked ? customerDrawerClass : "fixed z-[120] flex flex-col overflow-hidden rounded-xl border border-[#EAE4D7] bg-white text-[#1A1612] shadow-[0_8px_28px_#231D1526] outline-none"}
      style={docked ? undefined : style}
    >
      <header className="flex shrink-0 items-center justify-between gap-2 px-3 pt-1.5">
        <h3 id="customer-product-title" className="flex items-center gap-2 text-sm font-semibold">
          <ShoppingBag size={16} aria-hidden="true" className="text-[#B88E4F]" />
          Gợi ý sản phẩm
        </h3>
        <button type="button" aria-label="Đóng danh sách sản phẩm" disabled={sendingId !== null} onClick={() => close()} className="grid size-8 place-items-center rounded-lg text-[#7D715E] hover:bg-[#F3EFE6] disabled:opacity-50">
          <X size={16} />
        </button>
      </header>
      <label className="mx-3 mb-2 flex h-9 shrink-0 items-center gap-2 rounded-lg border border-[#EAE4D7] px-2.5 focus-within:border-[#B88E4F]">
        <Search size={15} aria-hidden="true" className="shrink-0 text-[#7D715E]" />
        <input
          ref={searchRef}
          aria-label="Tìm tên sản phẩm hoặc SKU"
          placeholder="Tìm tên sản phẩm hoặc SKU…"
          value={search}
          disabled={sendingId !== null}
          onChange={event => { setSearch(event.target.value); setPage(1); }}
          className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#7D715E]"
        />
      </label>

      <div ref={listRef} aria-busy={loading} className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-[#EAE4D7]">
        {loading ? (
          <p role="status" className="px-3 py-4 text-sm text-[#7D715E]">Đang tải sản phẩm…</p>
        ) : loadError ? (
          <div role="alert" className="flex items-center justify-between gap-2 px-3 py-3 text-sm text-[#DC2626]">
            {storeId ? 'Không tải được sản phẩm.' : 'Chưa chọn gian hàng.'}
            {storeId && <button type="button" onClick={() => setAttempt(value => value + 1)} className="shrink-0 rounded-md px-2 py-1 text-[#765629] hover:bg-[#FBF5EB]">Thử lại</button>}
          </div>
        ) : products.length === 0 ? (
          <p className="px-3 py-4 text-sm text-[#7D715E]">{search.trim() ? 'Không tìm thấy sản phẩm phù hợp.' : 'Chưa có sản phẩm để gửi.'}</p>
        ) : (
          <ul className="m-0 list-none divide-y divide-[#EAE4D7] p-0">
            {products.map(product => (
              <li key={product.id} className="flex min-h-14 items-center gap-2.5 px-3 py-2 hover:bg-[#FAF8F5]">
                <img
                  src={chatShareProductImage(product)}
                  alt=""
                  className="size-10 shrink-0 rounded-lg border border-[#EAE4D7] bg-white object-cover"
                  onError={handleProductImageError}
                />
                <div className="min-w-0 flex-1">
                  <h4 title={product.title} className="line-clamp-2 break-words text-[13px] font-semibold leading-tight">{product.title}</h4>
                  <p className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-xs">
                    <strong className="tabular-nums text-[#765629]">{Number(product.salePrice ?? product.price).toLocaleString('vi-VN')} ₫</strong>
                    {product.sku && <span className="break-all text-[11px] text-[#7D715E]">{product.sku}</span>}
                  </p>
                  {failedId === product.id && <p role="alert" className="mt-1 text-[11px] text-[#DC2626]">Chưa gửi được thẻ.</p>}
                </div>
                <button
                  type="button"
                  title={'Gửi thẻ ' + product.title}
                  disabled={sendingId !== null}
                  onClick={() => void sendProduct(product)}
                  className="h-8 w-[76px] shrink-0 whitespace-nowrap rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] text-xs font-semibold text-[#231D15] hover:border-[#C59B58] hover:bg-[#F3EFE6] disabled:opacity-60"
                >
                  {sendingId === product.id ? 'Đang gửi…' : failedId === product.id ? 'Thử lại' : 'Gửi thẻ'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      {totalPages > 1 && (
        <footer className="flex shrink-0 items-center justify-between border-t border-[#EAE4D7] px-3 py-1.5 text-xs text-[#7D715E]">
          <button type="button" disabled={page <= 1 || loading || sendingId !== null} onClick={() => setPage(value => value - 1)} className="rounded-md px-2 py-1.5 hover:bg-[#FBF5EB] disabled:opacity-50">Trang trước</button>
          <span className="tabular-nums">Trang {page}/{totalPages}</span>
          <button type="button" disabled={page >= totalPages || loading || sendingId !== null} onClick={() => setPage(value => value + 1)} className="rounded-md px-2 py-1.5 hover:bg-[#FBF5EB] disabled:opacity-50">Trang sau</button>
        </footer>
      )}
    </section>
  );
  return docked ? panel : createPortal(panel,document.body);
}

function customerOrderState(order: StoreOrderRecord) {
  const refunded = order.returnRequest?.refund?.status === 'SUCCEEDED' || order.returnRequest?.status === 'REFUNDED' || order.paymentStatus === 'REFUNDED';
  return refunded ? 'REFUNDED' : order.status;
}

function toDraftOrder(order: StoreOrderRecord): DraftOrder {
    const item = order.items?.[0];
    return { id: order.id, code: chatOrderSummary(order).orderCode, status: customerOrderState(order),
      title: item?.title || 'Đơn hàng', image: item?.variantImageUrl || item?.imageUrl };
}

function CustomerOrderRow({ order, onDraft }: {
  order: StoreOrderRecord;
  onDraft: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [copyStatus, setCopyStatus] = useState('');
  const { orderCode, totalAmount, shippingCode } = chatOrderSummary(order);
  const items = order.items ?? [];
  const [details, setDetails] = useState(false);
  const status = customerOrderState(order);
  const date = new Date(order.createdAt);
  const isAttention = order.status === 'CANCELLED' || order.status === 'DISPUTED';

  const copyTrackingCode = async () => {
    try {
      await navigator.clipboard.writeText(shippingCode);
      setCopyStatus('Đã sao chép mã vận đơn');
    } catch {
      setCopyStatus('Không sao chép được mã vận đơn');
    }
  };

  return (
    <article className="buyer-order">
      <header className="flex flex-wrap items-start justify-between gap-x-2 gap-y-1">
        <div className="min-w-0">
          <h4 className="break-words text-[13px] font-semibold">#{orderCode}</h4>
          <time dateTime={order.createdAt} className="text-[11px] text-[#7D715E]">{date.toLocaleTimeString('vi-VN', { hour:'2-digit', minute:'2-digit', timeZone:'Asia/Ho_Chi_Minh' })} · {date.toLocaleDateString('vi-VN', {day:'2-digit', month:'2-digit', year:'numeric', timeZone:'Asia/Ho_Chi_Minh'})}</time>
        </div>
        <span data-state={status} className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${isAttention ? 'border-red-200 bg-red-50 text-red-700' : 'border-[#EEDFC6] bg-[#FBF5EB] text-[#765629]'}`}>
          {customerOrderStatuses[status] || status}
        </span>
      </header>

      {items.length > 0 && (
        <div className="mt-2.5">
          <ul id={`chat-order-items-${order.id}`} className="m-0 list-none space-y-2 p-0">
            {(expanded ? items : items.slice(0, 1)).map((item, index) => (
              <li key={item.id || `${item.productId}-${index}`} className="flex items-center gap-2">
                <img
                  src={getSafeProductImageUrl(item.variantImageUrl || item.imageUrl, item.title)}
                  alt=""
                  className="size-10 shrink-0 rounded-lg border border-[#EAE4D7] bg-[#FAF8F5] object-cover"
                  onError={event => {
                    const image = event.currentTarget;
                    const baseImage = new URL(getSafeProductImageUrl(item.imageUrl, item.title), image.ownerDocument.baseURI).href;
                    const variantImage = new URL(getSafeProductImageUrl(item.variantImageUrl || item.imageUrl, item.title), image.ownerDocument.baseURI).href;
                    if (image.src === variantImage && image.src !== baseImage) image.src = baseImage;
                    else handleProductImageError(event);
                  }}
                />
                <div className="min-w-0">
                  <p className="line-clamp-2 break-words text-[13px] font-semibold leading-4" title={item.title}>{item.title}</p>
                  <p className="mt-0.5 break-words text-[11px] leading-4 text-[#7D715E]">
                    {[item.variantName || item.variantSku || item.sku, `SL: ${item.quantity}`].filter(Boolean).join(' · ')}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          {items.length > 1 && (
            <button type="button" onClick={() => setExpanded(value => !value)} aria-expanded={expanded} aria-controls={`chat-order-items-${order.id}`} className="mt-1 ml-12 rounded px-1 py-1 text-xs font-semibold text-[#765629] hover:bg-[#FBF5EB]">
              {expanded ? 'Thu gọn sản phẩm' : `+${items.length - 1} sản phẩm`}
            </button>
          )}
        </div>
      )}

      <div className="buyer-delivery">
        <Truck size={16} aria-hidden="true"/>
        {shippingCode ? <>
          <span className="truncate" title={shippingCode}>{order.carrierName || 'Vận đơn'} · <b>{shippingCode}</b></span>
          <button type="button" aria-label="Sao chép mã vận đơn" onClick={() => void copyTrackingCode()}>
            {copyStatus.startsWith('Đã') ? <Check size={15}/> : <Copy size={15}/>}
          </button>
        </> : <span>Chưa có vận đơn</span>}
        <strong><span className="sr-only">Tổng đơn </span>{Number(totalAmount).toLocaleString('vi-VN')} ₫</strong>
      </div>
      {copyStatus && <span role="status" className="text-xs text-[#7D715E]">{copyStatus}</span>}
      <div className="buyer-order-actions">
        <button type="button" onClick={() => setDetails(true)}>Chi tiết</button>
        <button type="button" onClick={onDraft}><Pencil size={15}/>Soạn tin trạng thái</button>
      </div>
      {details && <MerchantOrderDetailModal chatView statusLabel={customerOrderStatuses[status]} order={order} onClose={() => setDetails(false)}
        getItemThumbnail={item => item.variantImageUrl || item.imageUrl || null}/>}
    </article>
  );
}

function CustomerOrdersDrawer({
  storeId,
  customerName,
  customerId,
  onClose,
  onShareOrderUpdate,
}: {
  storeId: string;
  customerName?: string;
  customerId?: string | null;
  onClose: () => void;
  onShareOrderUpdate: (order: StoreOrderRecord) => void;
}) {
  const [orders, setOrders] = useState<StoreOrderRecord[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState<number>();
  const [totalPages, setTotalPages] = useState(1);
  const listRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const queryText = search.trim().replace(/^#\s*/, '');

  useEffect(() => {
    if (window.matchMedia('(pointer: fine)').matches && window.innerWidth >= 640) {
      searchRef.current?.focus({ preventScroll: true });
    }
  }, []);

  useEffect(() => {
    let active = true;
    setOrders([]);
    setLoadError('');
    listRef.current?.scrollTo({ top: 0 });
    const query = chatCustomerOrderQuery(storeId, customerId ?? undefined);
    if (!query) {
      setLoading(false);
      setLoadError('Chưa xác định được khách hoặc gian hàng.');
      return;
    }
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const result = await orderService.getMyStoreOrders({ ...query, search: queryText || undefined, page }, true);
        if (!active) return;
        const items = result?.items ?? (result as { orders?: StoreOrderRecord[] } | undefined)?.orders;
        if (!Array.isArray(items)) throw new Error('Invalid order list');
        setOrders(items);
        setTotal(result.pagination?.total);
        setTotalPages(Math.max(1, result.pagination?.totalPages ?? 1));
      } catch {
        if (active) setLoadError('Chưa tải được đơn hàng.');
      } finally {
        if (active) setLoading(false);
      }
    }, queryText ? 200 : 0);
    return () => { active = false; window.clearTimeout(timer); };
  }, [storeId, customerId, queryText, reloadKey, page]);

  return (
    <section
      id="chat-customer-orders"
      aria-labelledby="customer-orders-title"
      onKeyDown={event => {
        if (event.key === 'Escape' && event.currentTarget.contains(event.target as Node)) {
          event.stopPropagation();
          onClose();
        }
      }}
      className={customerDrawerClass}
    >
      <header className="flex shrink-0 items-center justify-between gap-2 px-3.5 pt-2">
        <h3 id="customer-orders-title" className="flex min-w-0 items-center gap-2 text-sm font-semibold">
          <Package size={16} aria-hidden="true" className="shrink-0 text-[#B88E4F]" />
          <span className="truncate">Đơn hàng của {customerName || 'khách'}</span>
          {!loading && !loadError && total != null && <small>{total}</small>}
        </h3>
        <button type="button" aria-label="Đóng tra cứu đơn hàng" onClick={onClose} className="grid size-8 shrink-0 place-items-center rounded-md text-[#7D715E] hover:bg-[#F3EFE6]">
          <X size={16} />
        </button>
      </header>
      <label className="mx-3.5 mb-2.5 flex h-9 shrink-0 items-center gap-2 rounded-lg border border-[#EAE4D7] px-2.5 focus-within:border-[#B88E4F]">
        <Search size={15} aria-hidden="true" className="shrink-0 text-[#7D715E]" />
        <input ref={searchRef} aria-label="Tìm mã đơn hoặc mã vận đơn" placeholder="Tìm mã đơn hoặc mã vận đơn…" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }} className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#7D715E]" />
      </label>
      <div ref={listRef} aria-busy={loading} className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-[#EAE4D7]">
        {loading ? (
          <p role="status" className="px-3.5 py-4 text-sm text-[#7D715E]">Đang tải đơn hàng…</p>
        ) : loadError ? (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-4 text-sm text-[#DC2626]">
            <p>{loadError}</p>
            {customerId && storeId && <button type="button" onClick={() => setReloadKey(value => value + 1)} className="rounded-md px-2 py-1 text-[#765629] hover:bg-[#FBF5EB]">Thử tải lại</button>}
          </div>
        ) : orders.length === 0 ? (
          <p className="px-3.5 py-4 text-sm text-[#7D715E]">{queryText ? 'Không tìm thấy đơn hàng phù hợp.' : 'Khách chưa có đơn tại gian hàng này.'}</p>
        ) : (
          <div className="divide-y divide-[#EAE4D7]">
            {orders.map(order => <CustomerOrderRow key={order.id} order={order} onDraft={() => onShareOrderUpdate(order)} />)}
          </div>
        )}
      </div>
      {!loadError && totalPages > 1 && (
        <footer className="flex shrink-0 items-center justify-between border-t border-[#EAE4D7] px-3.5 py-1.5 text-xs text-[#7D715E]">
          <button type="button" disabled={loading || page <= 1} onClick={() => setPage(value => value - 1)} className="rounded-md px-2 py-1.5 hover:bg-[#FBF5EB] disabled:opacity-50" aria-label="Trang trước"><ChevronLeft size={16}/>Trước</button>
          <span className="tabular-nums">Trang {page}/{totalPages}</span>
          <button type="button" disabled={loading || page >= totalPages} onClick={() => setPage(value => value + 1)} className="rounded-md px-2 py-1.5 hover:bg-[#FBF5EB] disabled:opacity-50" aria-label="Trang sau">Sau<ChevronRight size={16}/></button>
        </footer>
      )}
    </section>
  );
}

function CustomerQuickRepliesPicker({
  anchor,
  composer,
  onClose,
  onInsert,
}: {
  anchor: HTMLButtonElement;
  composer: HTMLDivElement | null;
  onClose: () => void;
  onInsert: (text: string) => boolean;
}) {
  const [groupIndex, setGroupIndex] = useState(0);
  const [search, setSearch] = useState('');
  const [insertError, setInsertError] = useState(false);
  const unlocked = useRef(false);
  const listRef = useRef<HTMLDivElement>(null);
  const { panelRef, searchRef, close, style, docked } = useCustomerChatPicker(anchor, onClose, unlocked, 480, composer, true);
  const query = removeAccents(search.trim().toLowerCase());
  const replies = query
    ? CSKH_QUICK_REPLY_GROUPS.flatMap(group => group.replies.filter(reply => {
        const searchable = removeAccents(`${group.title} ${reply.title} ${reply.text}`.toLowerCase());
        return query.split(/\s+/).every(word => searchable.includes(word));
      }))
    : CSKH_QUICK_REPLY_GROUPS[groupIndex].replies;

  useLayoutEffect(() => {
    listRef.current?.scrollTo({ top: 0 });
  }, [groupIndex, query]);

  const panel = (
    <section
      id="customer-quick-replies-picker"
      ref={panelRef}
      role="dialog"
      aria-labelledby="customer-quick-replies-title"
      tabIndex={-1}
      className={docked ? customerDrawerClass : 'fixed z-[120] flex flex-col overflow-hidden border border-[#EAE4D7] bg-white shadow-lg'}
      style={docked ? undefined : { ...style, height: style.maxHeight }}
    >
      <header className="flex shrink-0 items-center justify-between gap-2 px-3 py-1.5">
        <h3 id="customer-quick-replies-title" className="flex items-center gap-2 text-sm font-semibold">
          <MessageSquare size={16} aria-hidden="true" className="text-[#B88E4F]" />
          Tin nhắn mẫu
        </h3>
        <button type="button" aria-label="Đóng tin nhắn mẫu" onClick={() => close()} className="grid size-8 place-items-center text-[#7D715E] hover:bg-[#F3EFE6]">
          <X size={16} />
        </button>
      </header>
      <label className="mx-3 mb-2 flex h-9 shrink-0 items-center gap-2 border border-[#EAE4D7] px-2.5 focus-within:border-[#B88E4F]">
        <Search size={15} aria-hidden="true" className="shrink-0 text-[#7D715E]" />
        <input
          ref={searchRef}
          aria-label="Tìm tin nhắn mẫu"
          placeholder="Tìm tin nhắn mẫu…"
          value={search}
          onChange={event => {
            setSearch(event.target.value);
            setInsertError(false);
          }}
          className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[#7D715E]"
        />
      </label>
      <div role="group" aria-label="Nhóm tin nhắn mẫu" className="mx-3 grid shrink-0 grid-cols-4 gap-1">
        {CSKH_QUICK_REPLY_GROUPS.map((group, index) => (
          <button
            key={group.title}
            type="button"
            aria-pressed={!query && groupIndex === index}
            onClick={() => {
              setGroupIndex(index);
              setSearch('');
              setInsertError(false);
            }}
            className="min-h-9 border-b-2 border-transparent px-1 text-xs font-semibold text-[#665948] hover:bg-[#FAF8F5] aria-pressed:border-[#B88E4F] aria-pressed:bg-[#FBF5EB] aria-pressed:text-[#765629]"
          >
            {group.title}
          </button>
        ))}
      </div>
      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto overscroll-contain border-t border-[#EAE4D7]">
        {replies.length ? (
          <ul className="m-0 list-none divide-y divide-[#EAE4D7] p-0">
            {replies.map(reply => (
              <li key={reply.title} className="group flex items-center gap-3 px-3 py-2.5 hover:bg-[#FBF5EB] focus-within:bg-[#FBF5EB]">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold">{reply.title}</p>
                  <p className="mt-0.5 text-xs leading-5 text-[#665948]">{reply.text}</p>
                </div>
                <button
                  type="button"
                  aria-label={`Chèn mẫu ${reply.title}`}
                  onClick={() => {
                    if (onInsert(reply.text)) close(false);
                    else setInsertError(true);
                  }}
                  className="inline-flex h-8 shrink-0 items-center gap-1 border border-[#EEDFC6] px-2.5 text-xs font-semibold text-[#765629] group-hover:bg-[#C59B58] group-hover:text-[#231D15] focus-visible:bg-[#C59B58] focus-visible:text-[#231D15]"
                >
                  <Plus size={14} aria-hidden="true" /> Chèn
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-3 py-4 text-sm text-[#7D715E]">Không tìm thấy mẫu phù hợp.</p>
        )}
      </div>
      {insertError && <p role="alert" className="shrink-0 px-3 py-2 text-xs text-[#DC2626]">Tin nhắn sẽ vượt 5.000 ký tự.</p>}
    </section>
  );
  return docked ? panel : createPortal(panel, document.body);

}

function formatMsgTime(dateStr: string) {
  const d = new Date(dateStr);
  if (isToday(d)) return format(d, 'HH:mm');
  if (isYesterday(d)) return `Hôm qua ${format(d, 'HH:mm')}`;
  return format(d, 'dd/MM HH:mm', { locale: vi });
}

function customerPreview(message: Conversation['chatMessages'][number], userId?: string) {
  const mine = message.senderId === userId;
  const sender = mine ? 'Bạn' : 'Khách';
  const text = message.messageText?.trim() || '';
  if (message.mediaType) {
    const kind = message.mediaType === 'IMAGE' ? 'ảnh' : message.mediaType === 'VIDEO' ? 'video' : 'tệp đính kèm';
    return sender + ' đã gửi ' + kind;
  }
  if (/^https?:\/\/\S+$/i.test(text)) return sender + ' đã gửi một liên kết';
  if (text.startsWith('{')) {
    if (readOrderShare(text)) return sender + ' đã chia sẻ đơn hàng';
    if (text.includes('PRODUCT_INQUIRY')) return sender + ' đã chia sẻ sản phẩm';
    if (text.includes('COUPON_VOUCHER')) return sender + ' đã gửi mã giảm giá';
    return sender + ' đã gửi nội dung đính kèm';
  }
  return (mine ? 'Bạn: ' : '') + text;
}

function formatConvTime(dateStr: string) {
  const d = new Date(dateStr);
  if (isToday(d)) return format(d, 'HH:mm');
  if (isYesterday(d)) return 'Hôm qua';
  return format(d, 'dd/MM/yy', { locale: vi });
}




export interface ProductContextData {
  id: string;
  title: string;
  image?: string;
  price?: number;
  sku?: string;
  commissionRate?: number;
}

interface ChatBoxPageProps {
  embedded?: boolean;
  targetStoreId?: string;
  targetStoreName?: string;
  targetStoreLogo?: string;
  targetCollaboratorId?: string;
  targetCollaboratorName?: string;
  targetCollaboratorAvatar?: string;
  hideSidebar?: boolean;
  hideHeaderInChat?: boolean;
  searchRequestKey?: number;
  onConversationRead?: (conversationId: string) => void;
  className?: string;
  initialProductContext?: ProductContextData;
  initialConversations?: Conversation[];
  cooperationStatus?: string | null;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const LEGACY_ID_MAP: Record<string, string> = {
  'sora-skin-001': 'a7e7bd20-bebc-44c9-a98b-004de44cf773',
  'aura-bio-002': '461bdfe3-2260-4ac7-b93b-6a6da5c45535',
  'greenbio-003': 'c4444444-4444-4444-8444-444444444444',
  'green-bio-003': 'c4444444-4444-4444-8444-444444444444',
  'lumiere-004': 'd5555555-5555-4555-8555-555555555555',
  'kol-001': '33333333-3333-4333-8333-333333333333',
  'kol-002': '44444444-4444-4444-8444-444444444444',
  'kol-003': '237a7208-1c74-4322-96b2-51d810660723',
};

// Global in-memory chat session cache: Giữ lại hội thoại và tin nhắn khi chuyển trang
interface GlobalChatSessionCache {
  userId: string | null;
  conversations: Conversation[];
  messagesByConvId: Map<string, ChatMessage[]>;
  fetchedMessagesAt: Map<string, number>;
  dealStatesById: Record<string, any>;
  lastListFetchedAt: number;
  activeConvId: string | null;
}

const chatSessionCache: GlobalChatSessionCache = {
  userId: null,
  conversations: [],
  messagesByConvId: new Map(),
  fetchedMessagesAt: new Map(),
  dealStatesById: {},
  lastListFetchedAt: 0,
  activeConvId: null,
};

export default function ChatBoxPage({
  embedded = false,
  targetStoreId,
  targetStoreName: _targetStoreName,
  targetStoreLogo: _targetStoreLogo,
  targetCollaboratorId,
  targetCollaboratorName: _targetCollaboratorName,
  targetCollaboratorAvatar: _targetCollaboratorAvatar,
  hideSidebar = false,
  hideHeaderInChat = false,
  searchRequestKey = 0,
  onConversationRead,
  className = '',
  initialProductContext,
  initialConversations,
  cooperationStatus,
}: ChatBoxPageProps = {}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const currentUser = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || 'null');
    } catch {
      return null;
    }
  })();

  if (chatSessionCache.userId !== (currentUser?.id || null)) {
    chatSessionCache.userId = currentUser?.id || null;
    chatSessionCache.conversations = [];
    chatSessionCache.messagesByConvId.clear();
    chatSessionCache.fetchedMessagesAt.clear();
    chatSessionCache.dealStatesById = {};
    chatSessionCache.lastListFetchedAt = 0;
    chatSessionCache.activeConvId = null;
  }
  const isShop = currentUser?.role === 'SHOP_MANAGER';
  const onlyCustomerChats = isShop && location.pathname.includes('/customer-messages');

  const effectiveTargetStoreId = targetStoreId || searchParams.get('storeId') || searchParams.get('shop') || undefined;
  const targetStoreName = searchParams.get('storeName') || _targetStoreName || undefined;
  const targetStoreLogo = searchParams.get('storeLogo') || _targetStoreLogo || undefined;
  const targetCollaboratorName = searchParams.get('collaboratorName') || _targetCollaboratorName || undefined;
  const requestedConversationId = searchParams.get('conversationId');
  const isCustomerConversation =
    currentUser?.role === 'CUSTOMER' || searchParams.get('asCustomer') === '1';
  const queryProductId = searchParams.get('productId');
  const queryProductContext: ProductContextData | undefined = queryProductId
    ? {
        id: queryProductId,
        title: searchParams.get('productTitle') || 'Sản phẩm đang quan tâm',
        image: searchParams.get('productImage') || undefined,
        price: Number(searchParams.get('productPrice')) || undefined,
        sku: searchParams.get('productSku') || undefined,
      }
    : undefined;
  const effectiveProductContext = initialProductContext || queryProductContext;

  const [conversations, setConversations] = useState<Conversation[]>(() => {
    const base = initialConversations && initialConversations.length > 0 ? initialConversations : chatSessionCache.conversations;
    return onlyCustomerChats ? base.filter(item => Boolean(item.customerId)) : base;
  });
  const conversationsRef = useRef<Conversation[]>(
    initialConversations && initialConversations.length > 0 ? initialConversations : chatSessionCache.conversations
  );
  conversationsRef.current = conversations;
  const [activeConvId, setActiveConvId] = useState<string | null>(() => onlyCustomerChats && !chatSessionCache.conversations.some(item => item.id === chatSessionCache.activeConvId && item.customerId) ? null : chatSessionCache.activeConvId);
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    if (activeConvId && chatSessionCache.messagesByConvId.has(activeConvId)) {
      return chatSessionCache.messagesByConvId.get(activeConvId) || [];
    }
    return [];
  });
  const [orderDrafts,setOrderDrafts] = useState<Record<string,DraftOrder[]>>({});
  const draftKey = currentUser?.id + ':' + activeConvId;
  const draftOrders = orderDrafts[draftKey] || [];
  const [inputText, setInputText] = useConversationDraft(currentUser?.id, activeConvId);
  const [replyTarget, setReplyTarget] = useChatReply(currentUser?.id, activeConvId);
  const { messageReplies } = useChatCapabilities();
  const [originalMessage, setOriginalMessage] = useState<ChatReply | null>(null);
  const [highlightedMessage, setHighlightedMessage] = useState<string | null>(null);
  const messageInputRef = useRef<HTMLTextAreaElement>(null);
  const resizeMessageInput = useCallback((textarea = messageInputRef.current) => {
    if (!textarea) return;

    const maxHeight = embedded && hideHeaderInChat ? 100 : Math.max(120, Math.min(window.innerHeight * 0.4, 320));
    textarea.style.height = 'auto';
    const contentHeight = textarea.scrollHeight;
    textarea.style.height = `${Math.min(contentHeight, maxHeight)}px`;
    textarea.style.overflowY = contentHeight > maxHeight ? 'auto' : 'hidden';
  }, [embedded, hideHeaderInChat]);

  useLayoutEffect(() => {
    resizeMessageInput();
  }, [inputText, resizeMessageInput]);

  useEffect(() => {
    const handleWindowResize = () => resizeMessageInput();
    window.addEventListener('resize', handleWindowResize);
    return () => window.removeEventListener('resize', handleWindowResize);
  }, [resizeMessageInput]);
  const [pinnedProduct, setPinnedProduct] = useState<ProductContextData | null>(
    effectiveProductContext || null
  );

  useEffect(() => {
    setPinnedProduct(effectiveProductContext || null);
  }, [initialProductContext, queryProductId, effectiveTargetStoreId, targetCollaboratorId]);
  const [isConnected, setIsConnected] = useState(false);
  const [typingUser, setTypingUser] = useState<string | null>(null);
  const [isLoadingMsgs, setIsLoadingMsgs] = useState(false);
  const [conversationError, setConversationError] = useState('');
  const [listAttempt, setListAttempt] = useState(0);
  const [messageError, setMessageError] = useState('');
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [oldestMsgId, setOldestMsgId] = useState<string | undefined>(undefined);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [showNewChat, setShowNewChat] = useState(false);
  const [showExclusiveDealModal, setShowExclusiveDealModal] = useState(false);
  const [showExclusiveOffer, setShowExclusiveOffer] = useState(false);
  const [showKocDealModal, setShowKocDealModal] = useState(false);
  const [voucherDrafts,setVoucherDrafts] = useState<Record<string, ShareableCoupon | undefined>>({});
  const voucherDraft = voucherDrafts[draftKey];
  const [sendingVoucher,setSendingVoucher] = useState(false);
  const [customerPicker, setCustomerPicker] = useState<{ kind: 'coupon' | 'product' | 'quick-reply'; anchor: HTMLButtonElement } | null>(null);
  const [showProposeCouponModal, setShowProposeCouponModal] = useState(false);
  const chatComposerRef = useRef<HTMLDivElement>(null);
  const [showCustomerOrdersDrawer, setShowCustomerOrdersDrawer] = useState(false);
  const [explorerConversationId, setExplorerConversationId] = useState<string | null>(null);
  const [filesOnly, setFilesOnly] = useState(false);
  const consumedSearchRequest = useRef(0);
  useEffect(() => {
    if (searchRequestKey && searchRequestKey !== consumedSearchRequest.current && activeConvId) {
      consumedSearchRequest.current = searchRequestKey;
      setShowCustomerOrdersDrawer(false);
      setCustomerPicker(null);setExplorerConversationId(activeConvId);
    }
  }, [searchRequestKey, activeConvId]);
  const [dealStates, setDealStates] = useState<Record<string, any>>(() => chatSessionCache.dealStatesById);
  const onDealStateChange = useCallback((id: string, state: any) => {
    chatSessionCache.dealStatesById[id] = state;
    setDealStates(previous => ({ ...previous, [id]: state }));
  }, []);
  const [showCustomerToolsMenu, setShowCustomerToolsMenu] = useState(false);
  const customerToolsDropdownRef = useRef<HTMLDivElement>(null);
  const canSeeAffiliateDeals = isShop || currentUser?.role === 'COLLABORATOR';
  const visibleMessages = canSeeAffiliateDeals
    ? messages
    : messages.filter((message) => !tryParseExclusiveDealCard(message.messageText) && !parseCouponProposalCard(message.messageText));

  const pinnedDeals = useMemo(() => {
    if (!canSeeAffiliateDeals || !messages || messages.length === 0) return [];
    const candidates: Array<{ messageId: string; card: any; rate: any; isForMe: boolean; isWaitingAdmin: boolean; waitingFor: string }> = [];
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i];
      const dealCard = tryParseExclusiveDealCard(msg.messageText);
      const resolved = dealCard?.proposalId ? dealStates[dealCard.proposalId] : null;
      if (dealCard?.proposalId && !resolved) continue;
      const effectiveCard = resolved ? { ...dealCard, ...resolved, status: resolved.closedAt ? 'CLOSED' : resolved.status } : dealCard;
      if (
        effectiveCard &&
        (dealCard.type === 'EXCLUSIVE_DEAL_PROPOSAL' || dealCard.type === 'EXCLUSIVE_DEAL_DECISION')
      ) {
        const isShopOffer =
          effectiveCard.initiatorRole === 'SHOP_MANAGER' || effectiveCard.offeredBy === 'SHOP';
        const isForMe = isShopOffer ? !isShop : isShop;
        const duplicate = effectiveCard.proposalId ? candidates.find(candidate => candidate.card.proposalId === effectiveCard.proposalId) : null;
        if (duplicate) {
          if (dealCard.type === 'EXCLUSIVE_DEAL_PROPOSAL') duplicate.messageId = msg.id;
          continue;
        }
        candidates.push({
          messageId: msg.id,
          card: effectiveCard,
          rate: effectiveCard.approvedCommissionRate ?? effectiveCard.proposedCommissionRate,
          isForMe,
          isWaitingAdmin: effectiveCard.status === 'PENDING_ADMIN_APPROVAL',
          waitingFor: isShopOffer ? 'KOL' : 'Shop',
        });
      }
    }
    return embedded && hideHeaderInChat
      ? candidates.filter(({ card }) => ['PENDING', 'PENDING_ADMIN_APPROVAL'].includes(card.status))
      : candidates;
  }, [canSeeAffiliateDeals, messages, isShop, dealStates, embedded, hideHeaderInChat]);

  const jumpToDealMessage = useCallback((messageId: string) => {
    const el = document.getElementById(`chat-message-${messageId}`);
    if (el) {
      const container = messagesContainerRef.current;
      if (container) container.scrollTo({ top: container.scrollTop + el.getBoundingClientRect().top - container.getBoundingClientRect().top - Math.max(16, (container.clientHeight - Math.min(el.clientHeight, container.clientHeight)) / 2), behavior: 'smooth' });
      setHighlightedMessage(messageId);
      setTimeout(() => setHighlightedMessage((id) => (id === messageId ? null : id)), 2000);
    }
  }, []);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const nearBottomRef = useRef(true);
  const lastMessageScrollTopRef = useRef(0);
  const [newMessageCount, setNewMessageCount] = useState(0);
  useEffect(() => { nearBottomRef.current = true; lastMessageScrollTopRef.current = 0; setNewMessageCount(0); }, [activeConvId]);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const openConversationRef = useRef<(conv: Conversation) => Promise<void>>(() => Promise.resolve());
  const activeConvIdRef = useRef<string | null>(null);
  const sendingRef = useRef(false);
  const pendingMessageIds = useRef(new Map<string, string>());
  const outgoingId = useCallback((key: string) => {
    const existing = pendingMessageIds.current.get(key);
    if (existing) return existing;
    const id = crypto.randomUUID();
    pendingMessageIds.current.set(key, id);
    return id;
  }, []);
  const olderRequest = useRef(false);
  const incomingTypingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const seenMessages = useRef(new Set<string>());

  const scrollToBottom = useCallback((smooth = false) => {
    const container = messagesContainerRef.current;
    if (container) container.scrollTo({ top: container.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
    nearBottomRef.current = true;
    setNewMessageCount(0);
  }, []);

  const lastReadPatchAtRef = useRef<Map<string, number>>(new Map());
  const markConversationRead = useCallback(async (conversationId: string, force = false) => {
    const conv = conversationsRef.current.find(item => item.id === conversationId);
    const cachedMsgs = chatSessionCache.messagesByConvId.get(conversationId) || [];
    const hasUnreadInList =
      (conv?._count?.chatMessages ?? 0) > 0 ||
      Boolean(conv?.chatMessages?.some(m => !m.isRead && m.senderId !== currentUser?.id)) ||
      cachedMsgs.some(m => !m.isRead && m.senderId !== currentUser?.id);
    if (!force && !hasUnreadInList) return;
    const now = Date.now();
    const lastSent = lastReadPatchAtRef.current.get(conversationId) || 0;
    if (now - lastSent < (force ? 800 : 3000)) return;
    lastReadPatchAtRef.current.set(conversationId, now);
    try {
      await api.patch(`/chat/conversations/${conversationId}/read`);
      window.dispatchEvent(new Event('scanms_chat_read'));
      setConversations(previous => {
        const updated = previous.map(item => item.id === conversationId
          ? { ...item, _count: { chatMessages: 0 }, chatMessages: item.chatMessages?.map(message => ({ ...message, isRead: true })) }
          : item);
        chatSessionCache.conversations = updated;
        return updated;
      });
      onConversationRead?.(conversationId);
    } catch { /* Keep unread state when the receipt could not be saved. */ }
  }, [onConversationRead, currentUser?.id]);


  const initialConversationsRef = useRef<Conversation[] | undefined>(initialConversations);
  initialConversationsRef.current = initialConversations;
  const prefetchedConvIdsRef = useRef<Set<string>>(new Set());

  const prefetchConversations = useCallback((list: Conversation[]) => {
    const candidates = list
      .filter((c) => UUID_REGEX.test(c.id) && !chatSessionCache.messagesByConvId.has(c.id) && !prefetchedConvIdsRef.current.has(c.id))
      .slice(0, 8);
    if (!candidates.length) return;
    candidates.forEach((c) => prefetchedConvIdsRef.current.add(c.id));
    void Promise.all(
      candidates.map(async (c) => {
        try {
          const res: any = await api.get(`/chat/conversations/${c.id}/messages?take=50`);
          const msgs: ChatMessage[] = Array.isArray(res) ? res : res?.data || [];
          if (!chatSessionCache.messagesByConvId.has(c.id)) {
            chatSessionCache.messagesByConvId.set(c.id, msgs);
            chatSessionCache.fetchedMessagesAt.set(c.id, Date.now());
          }
        } catch {
          prefetchedConvIdsRef.current.delete(c.id);
        }
      }),
    );
  }, []);

  useEffect(() => {
    if (!initialConversations || initialConversations.length === 0) return;
    setConversations((prev) => {
      const mergedMap = new Map(prev.map((c) => [c.id, c]));
      for (const conv of initialConversations) {
        if (!conv?.id) continue;
        if (onlyCustomerChats && !conv.customerId) continue;
        const existing = mergedMap.get(conv.id);
        mergedMap.set(conv.id, existing ? { ...existing, ...conv } : conv);
      }
      const next = [...mergedMap.values()];
      chatSessionCache.conversations = next;
      return next;
    });
    prefetchConversations(initialConversations);
  }, [initialConversations, onlyCustomerChats, prefetchConversations]);

  useEffect(() => {
    let isMounted = true;
    setConversationError('');

    const setupContext = async (list: Conversation[]): Promise<boolean> => {
      if (!isMounted) return false;
      if (requestedConversationId) {
        const selected = list.find((conversation) => conversation.id === requestedConversationId);
        if (selected) { await openConversationRef.current(selected); return true; }
      }
      if (effectiveTargetStoreId) {
        const effectiveStoreId = LEGACY_ID_MAP[effectiveTargetStoreId] || effectiveTargetStoreId;
        const matching = list.find(
          (c) => c.storeId === effectiveStoreId || c.store?.id === effectiveStoreId
        );
        if (matching) {
          await openConversationRef.current(matching);
          return true;
        }
        if (UUID_REGEX.test(effectiveStoreId)) {
          try {
            const res: any = await api.post('/chat/conversations', {
              storeId: effectiveStoreId,
              ...(isCustomerConversation ? { asCustomer: true } : {}),
            });
            const realConv = res?.data || res;
            if (isMounted && realConv && realConv.id) {
              setConversations((prev) => {
                const filtered = prev.filter((c) => c.id !== realConv.id);
                const next = [realConv, ...filtered];
                chatSessionCache.conversations = next;
                return next;
              });
              await openConversationRef.current(realConv);
              return true;
            }
          } catch {
            const draftConv: any = {
              id: `draft-${effectiveStoreId}`,
              storeId: effectiveStoreId,
              store: { id: effectiveStoreId, name: targetStoreName || 'Gian hàng đối tác', logoUrl: targetStoreLogo },
              chatMessages: [],
            };
            if (isMounted) {
              await openConversationRef.current(draftConv);
              return true;
            }
          }
        }
      } else if (targetCollaboratorId) {
        const effectiveCollabId = LEGACY_ID_MAP[targetCollaboratorId] || targetCollaboratorId;
        const matching = list.find(
          (c) => c.collaboratorId === effectiveCollabId || c.collaborator?.id === effectiveCollabId
        );
        if (matching) {
          await openConversationRef.current(matching);
          return true;
        }
        if (UUID_REGEX.test(effectiveCollabId)) {
          try {
            const res: any = await api.post('/chat/conversations', { collaboratorId: effectiveCollabId });
            const realConv = res?.data || res;
            if (isMounted && realConv && realConv.id) {
              setConversations((prev) => {
                const filtered = prev.filter((c) => c.id !== realConv.id);
                const next = [realConv, ...filtered];
                chatSessionCache.conversations = next;
                return next;
              });
              await openConversationRef.current(realConv);
              return true;
            }
          } catch (err) {
            if (isMounted) setConversationError('Không mở được hội thoại với nhà sáng tạo này. Vui lòng thử lại.');
            console.warn('Không thể khởi tạo hội thoại thật với KOL:', err);
          }
        } else {
          const draftConv: any = {
            id: `draft-collab-${effectiveCollabId}`,
            collaboratorId: effectiveCollabId,
            collaborator: {
              id: effectiveCollabId,
              fullName: _targetCollaboratorName || 'Nhà sáng tạo',
              avatarUrl: _targetCollaboratorAvatar,
              role: 'COLLABORATOR',
            },
            chatMessages: [],
            lastMessageAt: new Date().toISOString(),
          };
          if (isMounted) {
            await openConversationRef.current(draftConv);
            return true;
          }
        }
      } else if (activeConvIdRef.current) {
        const currentActive = list.find((c) => c.id === activeConvIdRef.current);
        if (currentActive) {
          await openConversationRef.current(currentActive);
          return true;
        } else if (list.length > 0) {
          await openConversationRef.current(list[0]);
          return true;
        }
      } else if (list.length > 0) {
        await openConversationRef.current(list[0]);
        return true;
      }
      return false;
    };

    // 1. Setup ngay lập tức nếu đã có danh sách hội thoại từ props hoặc cache (0ms!)
    const immediateList = (initialConversationsRef.current && initialConversationsRef.current.length > 0)
      ? initialConversationsRef.current
      : conversationsRef.current.length > 0
      ? conversationsRef.current
      : chatSessionCache.conversations.length > 0
      ? chatSessionCache.conversations
      : null;

    let resolvedFromImmediate = false;
    if (immediateList && immediateList.length > 0) {
      const filtered = immediateList.filter((conversation) => {
        if (onlyCustomerChats && !conversation.customerId) return false;
        return true;
      });
      if (filtered.length > 0) {
        prefetchConversations(filtered);
        const targetId = targetCollaboratorId
          ? (LEGACY_ID_MAP[targetCollaboratorId] || targetCollaboratorId)
          : effectiveTargetStoreId
            ? (LEGACY_ID_MAP[effectiveTargetStoreId] || effectiveTargetStoreId)
            : null;
        const alreadyHasMatch = !targetId || filtered.some((c) =>
          targetCollaboratorId
            ? (c.collaboratorId === targetId || c.collaborator?.id === targetId)
            : (c.storeId === targetId || c.store?.id === targetId),
        );
        if (alreadyHasMatch) {
          resolvedFromImmediate = true;
          void setupContext(filtered);
        }
      }
    }

    // Tránh gọi lại /chat/conversations liên tục nếu vừa đồng bộ trong 15 giây gần nhất và đã mở được hội thoại từ cache
    const listFresh = Date.now() - chatSessionCache.lastListFetchedAt < 15_000 && chatSessionCache.conversations.length > 0;
    if (resolvedFromImmediate && listFresh && listAttempt === 0) {
      return () => {
        isMounted = false;
      };
    }

    // 2. Đồng bộ ngầm với server (không chặn hoặc xóa hội thoại đang mở)
    api
      .get('/chat/conversations')
      .then((res: any) => {
        if (!isMounted) return;
        const all: Conversation[] = Array.isArray(res) ? res : res?.data || [];
        const normalized = all.map(conversation => !conversation.customerId && conversation.collaborator?.role === 'CUSTOMER'
          ? { ...conversation, customerId: conversation.collaboratorId, customer: conversation.collaborator, collaboratorId: null, collaborator: null }
          : conversation);
        const list = normalized.filter((conversation) => {
          if (onlyCustomerChats && !conversation.customerId) return false;
          return true;
        });
        setConversations((previous) => {
          const draft = previous.find((conversation) => conversation.id === activeConvIdRef.current && conversation.id.startsWith('draft-'));
          return draft ? [draft, ...list] : list;
        });
        chatSessionCache.conversations = list;
        chatSessionCache.lastListFetchedAt = Date.now();
        prefetchConversations(list);
        if (!resolvedFromImmediate || !activeConvIdRef.current || activeConvIdRef.current.startsWith('draft-')) {
          void setupContext(list);
        }
      })
      .catch((err) => {
        if (isMounted) setConversationError('Không tải được danh sách hội thoại. Vui lòng thử lại.');
        console.warn('Lỗi tải danh sách hội thoại:', err);
      });

    return () => {
      isMounted = false;
    };
  }, [effectiveTargetStoreId, targetCollaboratorId, isCustomerConversation, requestedConversationId, onlyCustomerChats, listAttempt, prefetchConversations]);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const showErrorToast = (msg: string) => {
    setErrorMessage(msg);
    setTimeout(() => setErrorMessage(null), 4000);
  };

  const showSuccessToast = (msg: string) => {
    setErrorMessage(null);
    toast.success(msg);
  };


  useEffect(() => {
    const socket = getChatSocket();
    setIsConnected(socket.connected);

    const onConnect = () => {
      setIsConnected(true);
      const active = conversationsRef.current.find((conversation) => conversation.id === activeConvIdRef.current);
      if (active) void openConversationRef.current(active);
    };
    const onDisconnect = () => setIsConnected(false);
    const onNewMessage = (msg: ChatMessage) => {
      if (!canSeeAffiliateDeals && tryParseExclusiveDealCard(msg.messageText)) return;
      if (seenMessages.current.has(msg.id)) return;
      seenMessages.current.add(msg.id);
      if (seenMessages.current.size > 500) seenMessages.current.delete(seenMessages.current.values().next().value!);
      if (!conversationsRef.current.some((conversation) => conversation.id === msg.conversationId)) {
        api.get('/chat/conversations', { headers: { 'x-skip-cache': '1' } }).then((response: any) => {
          const all: Conversation[] = Array.isArray(response) ? response : response?.data || [];
          const list = all.filter((conversation) => {
            if (onlyCustomerChats && !conversation.customerId) return false;
            const hasMessages =
              (conversation.chatMessages && conversation.chatMessages.length > 0) ||
              ((conversation as any).messageCount && (conversation as any).messageCount > 0);
            return hasMessages;
          });
          setConversations(list);
        }).catch(() => undefined);
      }
      if (msg.conversationId === activeConvIdRef.current) {
        setMessages(prev => {
          const updated = prev.some((item) => item.id === msg.id) ? prev : [...prev, msg];
          chatSessionCache.messagesByConvId.set(msg.conversationId, updated);
          return updated;
        });
        if (msg.senderId !== currentUser?.id && document.visibilityState === 'visible') {
          void markConversationRead(msg.conversationId, true);
        }
        if (nearBottomRef.current || msg.senderId === currentUser?.id) setTimeout(() => {
          if (activeConvIdRef.current === msg.conversationId && (nearBottomRef.current || msg.senderId === currentUser?.id)) scrollToBottom(true);
        }, 50);
        else setNewMessageCount(count => count + 1);
      } else {
        const existing = chatSessionCache.messagesByConvId.get(msg.conversationId);
        if (existing && !existing.some((item) => item.id === msg.id)) {
          chatSessionCache.messagesByConvId.set(msg.conversationId, [...existing, msg]);
        }
      }
      setConversations(prev => {
        const updated = prev
          .map(c =>
            c.id === msg.conversationId
              ? {
                ...c,
                lastMessageAt: msg.createdAt,
                _count: { chatMessages: msg.senderId === currentUser?.id || msg.conversationId === activeConvIdRef.current
                  ? (c._count?.chatMessages || 0) : (c._count?.chatMessages || 0) + 1 },
                chatMessages: [
                  {
                    messageText: msg.messageText,
                    mediaType: msg.mediaType,
                    mediaName: msg.mediaName,
                    createdAt: msg.createdAt,
                    senderId: msg.senderId,
                    isRead: msg.isRead,
                  },
                ],
              }
              : c
          )
          .sort(
            (a, b) =>
              new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
          );
        chatSessionCache.conversations = updated;
        return updated;
      });
    };
    const onRead = ({ conversationId, readerId }: { conversationId: string; readerId: string }) => {
      if (readerId === currentUser?.id) onConversationRead?.(conversationId);
      if (conversationId === activeConvIdRef.current && readerId !== currentUser?.id) {
        setMessages(prev => prev.map(msg => msg.senderId === currentUser?.id ? { ...msg, isRead: true } : msg));
      }
    };
    const onVisible = () => {
      const conversationId = activeConvIdRef.current;
      if (document.visibilityState === 'visible' && conversationId && UUID_REGEX.test(conversationId)) {
        void markConversationRead(conversationId);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('new_message', onNewMessage);
    socket.on('messages_read', onRead);

    const onTyping = ({ fullName, isTyping, conversationId }: { fullName: string; isTyping: boolean; conversationId?: string }) => {
        if (conversationId && conversationId !== activeConvIdRef.current) return;
        setTypingUser(isTyping ? fullName : null);
        if (isTyping) {
          if (incomingTypingTimer.current) clearTimeout(incomingTypingTimer.current);
          incomingTypingTimer.current = setTimeout(() => setTypingUser(null), 3000);
        }
      };
    socket.on('user_typing', onTyping);

    const onError = (err: { message: string }) => {
      console.error('Socket error:', err.message);
      showErrorToast(err.message || 'Lỗi gửi tin nhắn');
    };
    socket.on('error', onError);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('new_message', onNewMessage);
      socket.off('messages_read', onRead);
      document.removeEventListener('visibilitychange', onVisible);
      socket.off('user_typing', onTyping);
      socket.off('error', onError);
      if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
      if (incomingTypingTimer.current) clearTimeout(incomingTypingTimer.current);
    };
  }, [scrollToBottom, onlyCustomerChats, currentUser?.id, canSeeAffiliateDeals, markConversationRead, onConversationRead]);


  const openConversation = async (conv: Conversation) => {
    if (!conv || !conv.id) return;
    if (embedded && effectiveTargetStoreId) {
      const target = LEGACY_ID_MAP[effectiveTargetStoreId] || effectiveTargetStoreId;
      if ((conv.storeId || conv.store?.id) !== target) return;
    }
    const switchingConversation = activeConvIdRef.current !== conv.id;
    const socket = getChatSocket();

    if (activeConvId && UUID_REGEX.test(activeConvId)) {
      socket.emit('leave_conversation', { conversationId: activeConvId });
    }

    setTypingUser(null);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    if (incomingTypingTimer.current) clearTimeout(incomingTypingTimer.current);
    setShowCustomerToolsMenu(false);
    setCustomerPicker(null);
    setShowCustomerOrdersDrawer(false);
    setOriginalMessage(null);
    setExplorerConversationId(null);
    setFilesOnly(false);
    setShowCustomerToolsMenu(false);
    setMessageError('');
    setActiveConvId(conv.id);
    activeConvIdRef.current = conv.id;
    chatSessionCache.activeConvId = conv.id;

    setConversations((prev) => {
      if (!prev.some((c) => c.id === conv.id)) {
        const next = [conv, ...prev];
        chatSessionCache.conversations = next;
        return next;
      }
      return prev;
    });

    // Hiển thị ngay lập tức nếu đã từng tải hội thoại này trong phiên (kể cả hội thoại 0 tin nhắn -> 0ms delay!)
    const hasCachedEntry = chatSessionCache.messagesByConvId.has(conv.id);
    const cached = chatSessionCache.messagesByConvId.get(conv.id);
    if (hasCachedEntry && cached) {
      setMessages(cached);
      setIsLoadingMsgs(false);
      if (switchingConversation) requestAnimationFrame(() => {
        if (activeConvIdRef.current === conv.id && nearBottomRef.current) scrollToBottom();
      });
    } else {
      setMessages([]);
      setIsLoadingMsgs(true);
    }
    if (switchingConversation) {
      setHasMore(false);
      setOldestMsgId(undefined);
    }

    if (UUID_REGEX.test(conv.id)) {
      socket.emit('join_conversation', { conversationId: conv.id });

      const lastFetched = chatSessionCache.fetchedMessagesAt.get(conv.id) || 0;
      const isFresh = hasCachedEntry && Date.now() - lastFetched < 12_000;
      if (isFresh) {
        if (document.visibilityState === 'visible') void markConversationRead(conv.id);
        return;
      }

      try {
        const res: any = await api.get(`/chat/conversations/${conv.id}/messages?take=50`);
        const msgs: ChatMessage[] = Array.isArray(res) ? res : res?.data || [];
        if (activeConvIdRef.current !== conv.id) return;
        const hadPrev = hasCachedEntry;
        const wasNearBottom = nearBottomRef.current;
        setMessages(previous => {
          const merged = [...new Map([...msgs, ...previous.filter(message => message.conversationId === conv.id && !msgs.some(item => item.id === message.id))].map(message => [message.id, message])).values()]
            .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
          chatSessionCache.messagesByConvId.set(conv.id, merged);
          chatSessionCache.fetchedMessagesAt.set(conv.id, Date.now());
          return merged;
        });
        setHasMore(msgs.length === 50);
        setOldestMsgId(msgs[0]?.id);
        if (document.visibilityState === 'visible') await markConversationRead(conv.id);
        if (!hadPrev || (wasNearBottom && msgs.some(message => !cached?.some(previous => previous.id === message.id)))) {
          requestAnimationFrame(() => {
            if (activeConvIdRef.current === conv.id && nearBottomRef.current) scrollToBottom();
          });
        }
      } catch (err) {
        if (activeConvIdRef.current === conv.id && !hasCachedEntry) {
          setMessageError('Không tải được tin nhắn. Vui lòng thử lại.');
        }
        console.error(err);
      } finally {
        if (activeConvIdRef.current === conv.id) {
          setIsLoadingMsgs(false);
        }
      }
    } else {
      chatSessionCache.messagesByConvId.set(conv.id, []);
      setIsLoadingMsgs(false);
    }
  };
  openConversationRef.current = openConversation;

  useEffect(() => {
    if (!embedded || (!targetCollaboratorId && !effectiveTargetStoreId)) return;
    let active = true;
    let busy = false;
    const refresh = async () => {
      if (!active || busy || document.hidden) return;
      busy = true;
      const conversationId = activeConvIdRef.current;
      try {
        if (!conversationId || !UUID_REGEX.test(conversationId)) {
          const response: any = await api.get('/chat/conversations', { headers: { 'x-skip-cache': 'true' } });
          const list: Conversation[] = Array.isArray(response) ? response : response?.data || [];
          if (!active || activeConvIdRef.current !== conversationId) return;
          const match = list.find(conversation => targetCollaboratorId
            ? (conversation.collaboratorId || conversation.collaborator?.id) === targetCollaboratorId
            : (conversation.storeId || conversation.store?.id) === effectiveTargetStoreId);
          if (match) await openConversationRef.current(match);
          return;
        }
        const response: any = await api.get(`/chat/conversations/${conversationId}/messages?take=50`, { headers: { 'x-skip-cache': 'true' } });
        const incoming: ChatMessage[] = Array.isArray(response) ? response : response?.data || [];
        if (!active || activeConvIdRef.current !== conversationId || !Array.isArray(incoming)) return;
        const permitted = incoming.filter(message => canSeeAffiliateDeals || !tryParseExclusiveDealCard(message.messageText));
        const cachedMessages = chatSessionCache.messagesByConvId.get(conversationId) || [];
        const hasNewMessages = permitted.some(message => !cachedMessages.some(previous => previous.id === message.id));
        setMessages(previous => {
          const merged = [...new Map([...previous.filter(message => message.conversationId === conversationId), ...permitted].map(message => [message.id, message])).values()]
            .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
          chatSessionCache.messagesByConvId.set(conversationId, merged);
          chatSessionCache.fetchedMessagesAt.set(conversationId, Date.now());
          return merged;
        });
        if (hasNewMessages && nearBottomRef.current) requestAnimationFrame(() => {
          if (active && activeConvIdRef.current === conversationId && nearBottomRef.current) scrollToBottom();
        });
      } catch { /* Socket reconnect or the next refresh recovers missed messages. */ }
      finally { busy = false; }
    };
    const onVisible = () => { if (!document.hidden) void refresh(); };
    const timer = window.setInterval(() => void refresh(), 3000);
    window.addEventListener('focus', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('focus', onVisible); document.removeEventListener('visibilitychange', onVisible); };
  }, [embedded, targetCollaboratorId, effectiveTargetStoreId, canSeeAffiliateDeals, scrollToBottom]);


  const loadMore = async () => {
    if (!activeConvId || !oldestMsgId || !hasMore || olderRequest.current) return;
    olderRequest.current = true;
    setLoadingOlder(true);
    setMessageError('');
    const container = messagesContainerRef.current;
    const prevScrollHeight = container?.scrollHeight || 0;
    const conversationId = activeConvId;

    try {
      const res: any = await api.get(
        `/chat/conversations/${activeConvId}/messages?take=50&cursor=${oldestMsgId}`, { headers: { 'x-skip-cache': '1' } }
      );
      const older: ChatMessage[] = Array.isArray(res) ? res : res?.data || [];
      if (activeConvIdRef.current !== conversationId) return;
      setMessages(prev => {
        const existing = new Set(prev.map(message => message.id));
        const merged = [...older.filter(message => !existing.has(message.id)), ...prev];
        chatSessionCache.messagesByConvId.set(conversationId, merged);
        return merged;
      });
      setHasMore(older.length === 50);
      setOldestMsgId(older[0]?.id);

      setTimeout(() => {
        if (container) {
          container.scrollTop = container.scrollHeight - prevScrollHeight;
        }
      }, 0);
    } catch (err) {
      if (activeConvIdRef.current === conversationId) setMessageError('Không tải được tin nhắn cũ. Vui lòng thử lại.');
      console.error(err);
    } finally {
      olderRequest.current = false;
      setLoadingOlder(false);
    }
  };


  // Older versions saved status lines in the text draft. Resolve only exact, owned orders.
  const draftConversation = conversations.find(c => c.id === activeConvId);
  const draftStore = draftConversation?.storeId || draftConversation?.store?.id;
  const draftCustomer = draftConversation?.customerId || draftConversation?.customer?.id;
  useEffect(() => {
    if (!isShop || !inputText.includes('Đơn hàng #DH-')) return;
    const query = chatCustomerOrderQuery(draftStore, draftCustomer);
    if (!query) return;
    const lines = inputText.split('\n');
    const codes = lines.map(line => {
      const match = /^Đơn hàng #(DH-\d{4}-[A-Z0-9]{8}) · ([^.]+)\.(?: Mã vận đơn [-A-Za-z0-9_]+\.)?$/.exec(line.trim());
      return match && Object.values(customerOrderStatuses).includes(match[2]) ? match[1] : '';
    });
    const unique = [...new Set(codes.filter(Boolean))];
    if (!unique.length || unique.length > 5) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const resolved = await Promise.all(unique.map(async code => {
          const result = await orderService.getMyStoreOrders({...query, searchField:'ORDER_SN', search:code}, true);
          const order = result.items?.find(o => chatOrderSummary(o).orderCode === code);
          return order && toDraftOrder(order);
        }));
        if (cancelled || resolved.some(o => !o)) return;
        const next = [...(orderDrafts[draftKey] || [])];
        for (const order of resolved) if (order && !next.some(o=>o.id===order.id)) next.push(order);
        if (next.length > 5) return;
        setOrderDrafts(prev => ({...prev, [draftKey]:next}));
        setInputText(current => current === inputText ? lines.filter((_, i)=>!codes[i]).join('\n') : current);
      } catch { /* Keep the original draft when lookup is unavailable. */ }
    }, 180);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [draftStore, draftCustomer, draftKey, isShop, inputText, orderDrafts, setInputText]);

  const sendMessage = useCallback(() => {
    if (isBlockedCoop) {
      showErrorToast('Quan hệ hợp tác giữa hai bên đang bị khóa. Không thể gửi tin nhắn mới.');
      return;
    }
    const trimmed = inputText.trim();
    if ((!trimmed && !draftOrders.length) || !activeConvId || sendingRef.current) return;

    if (isBankAccountOrFraudText(trimmed)) {
      showErrorToast(
        'Tin nhắn bị chặn: Không được phép gửi số tài khoản ngân hàng (STK) hoặc yêu cầu chuyển tiền ngoài hệ thống nhằm phòng chống lừa đảo!'
      );
      return;
    }

    if (isProfaneText(trimmed)) {
      showErrorToast(
        'Tin nhắn bị chặn: Vui lòng không sử dụng từ ngữ thô tục, chửi thề hoặc vi phạm chuẩn mực văn minh!'
      );
      return;
    }

    let messageToSend = trimmed;
    if (draftOrders.length) {
      messageToSend = JSON.stringify({type:'ORDER_SHARE', orderIds:draftOrders.map(o=>o.id), message:trimmed});
      if (messageToSend.length > 5000) return showErrorToast('Vui lòng rút ngắn lời nhắn.');
    } else if (pinnedProduct) {
      messageToSend = JSON.stringify({
        type: 'PRODUCT_INQUIRY',
        productId: pinnedProduct.id,
        productTitle: pinnedProduct.title,
        productImage: pinnedProduct.image,
        productPrice: pinnedProduct.price,
        productSku: pinnedProduct.sku,
        commissionRate: pinnedProduct.commissionRate,
        message: trimmed,
      });
    }

    const socket = getChatSocket();
    if (!socket.connected) { showErrorToast('Mất kết nối chat, vui lòng thử lại.'); return; }
    sendingRef.current = true;
    setIsSending(true);
    const proceedSend = (convId: string) => {
      const retryKey = `${convId}:${replyTarget?.id || ''}:${messageToSend}`;
      socket.timeout(8000).emit('send_message', {
        conversationId: convId,
        messageText: messageToSend,
        messageId: outgoingId(retryKey),
        replyToId: replyTarget?.id,
      }, (timeoutError: Error | null, result?: { ok: boolean; error?: string }) => {
        sendingRef.current = false;
        setIsSending(false);
        if (timeoutError || !result?.ok) {
          showErrorToast(result?.error || 'Không gửi được tin nhắn, vui lòng thử lại.');
          return;
        }
        pendingMessageIds.current.delete(retryKey);
        if (draftOrders.length) setOrderDrafts(prev => ({
          ...prev, [draftKey]: (prev[draftKey] || []).filter(order => !draftOrders.includes(order)),
        }));
        setReplyTarget(null);
        setInputText((current) => current.trim() === trimmed ? '' : current);
        if (activeConvIdRef.current !== convId) return;
        setPinnedProduct(null);
        if (pinnedProduct && queryProductId) {
          const nextParams = new URLSearchParams(searchParams);
          ['productId', 'productTitle', 'productImage', 'productPrice', 'productSku', 'commissionRate'].forEach(key => nextParams.delete(key));
          setSearchParams(nextParams, { replace: true });
        }
      });
      socket.emit('typing', { conversationId: convId, isTyping: false });
    };

    if (activeConvId.startsWith('draft-')) {
      (async () => {
        try {
          let res: any;
          if (effectiveTargetStoreId) {
            const sId = LEGACY_ID_MAP[effectiveTargetStoreId] || effectiveTargetStoreId;
            res = await api.post('/chat/conversations', {
              storeId: sId,
              ...(isCustomerConversation ? { asCustomer: true } : {}),
            });
          } else if (targetCollaboratorId) {
            const cId = LEGACY_ID_MAP[targetCollaboratorId] || targetCollaboratorId;
            res = await api.post('/chat/conversations', { collaboratorId: cId });
          }
          const realConv = res?.data || res;
          if (realConv?.id) {
            setActiveConvId(realConv.id);
            activeConvIdRef.current = realConv.id;
            setConversations((prev) => [realConv, ...prev.filter((c) => c.id !== activeConvId)]);
            socket.emit('join_conversation', { conversationId: realConv.id });
            proceedSend(realConv.id);
          } else {
            throw new Error('Không tạo được hội thoại');
          }
        } catch {
          sendingRef.current = false;
          setIsSending(false);
          showErrorToast('Không thể kết nối trò chuyện với gian hàng.');
        }
      })();
      return;
    }

    proceedSend(activeConvId);
  }, [draftKey, draftOrders, inputText, activeConvId, pinnedProduct, queryProductId, searchParams, setSearchParams, setInputText, outgoingId, replyTarget, setReplyTarget, effectiveTargetStoreId, targetCollaboratorId, isCustomerConversation]);


  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInputText(e.target.value);
    resizeMessageInput(e.target);
    if (!activeConvId) return;
    const socket = getChatSocket();
    socket.emit('typing', { conversationId: activeConvId, isTyping: true });
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => {
      socket.emit('typing', { conversationId: activeConvId, isTyping: false });
    }, 2000);
  };


  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      sendMessage();
    }
  };

  let activeConv = conversations.find((c) => c.id === activeConvId);
  if (embedded && effectiveTargetStoreId && activeConv
    && (activeConv.storeId || activeConv.store?.id) !== (LEGACY_ID_MAP[effectiveTargetStoreId] || effectiveTargetStoreId)) {
    activeConv = undefined;
  }
  if (!activeConv && targetCollaboratorId) {
    const effectiveCollabId = LEGACY_ID_MAP[targetCollaboratorId] || targetCollaboratorId;
    activeConv = conversations.find(
      (c) => c.collaboratorId === effectiveCollabId || c.collaborator?.id === effectiveCollabId
    );
    if (!activeConv) {
      activeConv = {
        id: `draft-collab-${effectiveCollabId}`,
        collaboratorId: effectiveCollabId,
        collaborator: {
          id: effectiveCollabId,
          fullName: _targetCollaboratorName || 'Nhà sáng tạo',
          avatarUrl: _targetCollaboratorAvatar,
          role: 'COLLABORATOR',
        },
        chatMessages: [],
        lastMessageAt: new Date().toISOString(),
      } as any;
    }
  }

  useEffect(() => {
    if (!targetCollaboratorId) return;
    const effectiveCollabId = LEGACY_ID_MAP[targetCollaboratorId] || targetCollaboratorId;
    const matching = conversationsRef.current.find(
      (c) => c.collaboratorId === effectiveCollabId || c.collaborator?.id === effectiveCollabId
    );
    if (matching) {
      void openConversationRef.current(matching);
    } else {
      const draftConv: any = {
        id: `draft-collab-${effectiveCollabId}`,
        collaboratorId: effectiveCollabId,
        collaborator: {
          id: effectiveCollabId,
          fullName: _targetCollaboratorName || 'Nhà sáng tạo',
          avatarUrl: _targetCollaboratorAvatar,
          role: 'COLLABORATOR',
        },
        chatMessages: [],
        lastMessageAt: new Date().toISOString(),
      };
      void openConversationRef.current(draftConv);
    }
  }, [targetCollaboratorId, _targetCollaboratorName, _targetCollaboratorAvatar]);

  const standalonePartnerConversation = requestedConversationId
    ? conversations.find(conversation => conversation.id === requestedConversationId)
    : activeConv;
  const standalonePartnerStoreId = standalonePartnerConversation?.storeId || standalonePartnerConversation?.store?.id;
  useEffect(() => {
    if (embedded || currentUser?.role !== 'COLLABORATOR' || isCustomerConversation
      || standalonePartnerConversation?.customerId || !standalonePartnerStoreId) return;
    const params = new URLSearchParams(location.search);
    params.set('shop', standalonePartnerStoreId);
    params.set('tab', 'messages');
    if (standalonePartnerConversation?.id) params.set('conversationId', standalonePartnerConversation.id);
    navigate('/collaborator/collaboration?' + params.toString(), { replace: true });
  }, [embedded, currentUser?.role, isCustomerConversation, standalonePartnerConversation?.customerId,
    standalonePartnerConversation?.id, standalonePartnerStoreId, location.search, navigate]);

  const chooseReply = (message: ChatMessage) => {
    if (sendingRef.current || !messageReplies) return;
    const safeMessage: ChatMessage = {
      ...message,
      sender: message.sender || {
        id: message.senderId,
        fullName: message.senderId === currentUser?.id ? (currentUser?.fullName || 'Bạn') : (activeConv ? getOtherParty(activeConv) : 'Người gửi'),
        role: message.senderId === currentUser?.id ? (currentUser?.role || 'USER') : 'USER'
      }
    };
    setReplyTarget(safeMessage);
    messageInputRef.current?.focus();
  };
  const locateReply = async (message: ChatReply) => {
    const element = document.getElementById(`chat-message-${message.id}`);
    if (element) {
      const container = messagesContainerRef.current;
      if (container) {
        container.scrollTo({
          top: container.scrollTop + element.getBoundingClientRect().top - container.getBoundingClientRect().top - container.clientHeight / 3,
          behavior: 'smooth',
        });
      }
      setHighlightedMessage(message.id);
      setTimeout(() => setHighlightedMessage(id => id === message.id ? null : id), 2200);
      return;
    }
    const conversationId = activeConvId;
    try {
      const response: any = await api.get(`/chat/conversations/${conversationId}/messages/${message.id}`, { headers: { 'x-skip-cache': '1' } });
      if (activeConvIdRef.current === conversationId) setOriginalMessage(response.data ?? response);
    } catch { showErrorToast('Không mở được tin nhắn gốc. Tin nhắn có thể đã bị xóa.'); }
  };
  const isCustomerChat = Boolean(activeConv?.customerId) || onlyCustomerChats;
  const isCollaboratorChat = Boolean(activeConv?.collaboratorId) && !isCustomerChat;

  const [fetchedCoopStatus, setFetchedCoopStatus] = useState<string | null>(null);
  useEffect(() => {
    if (cooperationStatus !== undefined) return;
    const partnerStoreId = activeConv?.storeId || activeConv?.store?.id || effectiveTargetStoreId;
    const partnerCollabId = activeConv?.collaboratorId || targetCollaboratorId;
    if (!isCollaboratorChat || (!partnerStoreId && !partnerCollabId)) {
      setFetchedCoopStatus(null);
      return;
    }
    let active = true;
    const loadCoop = async () => {
      try {
        if (isShop) {
          const res: any = await api.get('/store-collaborators/shop', { headers: { 'x-skip-cache': '1' } });
          const body = res?.data || res;
          const all = [
            ...(body?.members || []),
            ...(body?.pendingRequests || []),
            ...(body?.closedRelations || []),
          ];
          const found = all.find((r: any) => (r.collaboratorId || r.collaborator?.id) === partnerCollabId);
          if (active) setFetchedCoopStatus(found?.status || null);
        } else if (currentUser?.role === 'COLLABORATOR' && partnerStoreId) {
          const res: any = await api.get('/store-collaborators/my-invitations', { headers: { 'x-skip-cache': '1' } });
          const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
          const found = list.find((r: any) => r.storeId === partnerStoreId);
          if (active) setFetchedCoopStatus(found?.status || null);
        }
      } catch {
        if (active) setFetchedCoopStatus(null);
      }
    };
    void loadCoop();
    window.addEventListener('scanms_cooperation_changed', loadCoop);
    return () => {
      active = false;
      window.removeEventListener('scanms_cooperation_changed', loadCoop);
    };
  }, [cooperationStatus, isCollaboratorChat, isShop, currentUser?.role, activeConv?.storeId, activeConv?.store?.id, activeConv?.collaboratorId, effectiveTargetStoreId, targetCollaboratorId]);

  const effectiveCoopStatus = cooperationStatus !== undefined ? cooperationStatus : fetchedCoopStatus;
  const canProposeCoupon = effectiveCoopStatus === 'APPROVED';
  const isClosedCoop =
    isCollaboratorChat &&
    effectiveCoopStatus !== undefined &&
    effectiveCoopStatus !== 'APPROVED';
  const isBlockedCoop = isCollaboratorChat && effectiveCoopStatus === 'BLOCKED';
  const closedCoopReason = isBlockedCoop
    ? 'Quan hệ hợp tác giữa hai bên đang bị khóa. Không thể gửi tin nhắn hoặc đề xuất mới.'
    : effectiveCoopStatus === 'TERMINATED'
      ? 'Quan hệ hợp tác đã chấm dứt — đã khóa Đề xuất Deal / Mã ưu đãi mới; hai bên vẫn có thể nhắn tin trao đổi để kết nối lại.'
      : effectiveCoopStatus === 'REJECTED'
        ? 'Hợp tác đang ở trạng thái Đã từ chối — đã khóa Đề xuất Deal / Mã ưu đãi mới; hai bên vẫn có thể nhắn tin trao đổi để kết nối lại.'
        : effectiveCoopStatus === 'PENDING'
          ? 'Đang chờ xác nhận hợp tác — hai bên vẫn có thể nhắn tin trao đổi, nhưng cần chấp nhận hợp tác trước khi tạo Deal / Mã ưu đãi mới.'
          : isClosedCoop
            ? 'Chưa liên kết hợp tác — hãy gửi hoặc chấp nhận lời mời hợp tác trước khi tạo Deal / Mã ưu đãi mới.'
            : '';

  useEffect(() => {
    setShowExclusiveOffer(false);
  }, [activeConvId]);

  useEffect(() => {
    if (!isShop || !isCollaboratorChat || searchParams.get('inviteVip') !== '1') return;
    setShowExclusiveOffer(true);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('inviteVip');
    setSearchParams(nextParams, { replace: true });
  }, [isShop, isCollaboratorChat, activeConv?.id, searchParams, setSearchParams]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (customerToolsDropdownRef.current && !customerToolsDropdownRef.current.contains(e.target as Node)) {
        setShowCustomerToolsMenu(false);
      }
    };
    if (showCustomerToolsMenu) {
      document.addEventListener('mousedown', handleOutsideClick);
      return () => document.removeEventListener('mousedown', handleOutsideClick);
    }
  }, [showCustomerToolsMenu]);


  const sendCouponVoucher = (coupon: ShareableCoupon): Promise<boolean> => new Promise(async (resolve) => {
    let targetConvId = activeConvId;
    if (!targetConvId) { resolve(false); return; }

    if (targetConvId.startsWith('draft-')) {
      try {
        let res: any;
        if (effectiveTargetStoreId) {
          const sId = LEGACY_ID_MAP[effectiveTargetStoreId] || effectiveTargetStoreId;
          res = await api.post('/chat/conversations', {
            storeId: sId,
            ...(isCustomerConversation ? { asCustomer: true } : {}),
          });
        } else if (targetCollaboratorId) {
          const cId = LEGACY_ID_MAP[targetCollaboratorId] || targetCollaboratorId;
          res = await api.post('/chat/conversations', { collaboratorId: cId });
        }
        const realConv = res?.data || res;
        if (realConv?.id) {
          targetConvId = realConv.id;
          setActiveConvId(realConv.id);
          activeConvIdRef.current = realConv.id;
          setConversations((prev) => [realConv, ...prev.filter((c) => c.id !== activeConvId)]);
          getChatSocket().emit('join_conversation', { conversationId: realConv.id });
        } else {
          showErrorToast('Không thể tạo hội thoại để gửi voucher.');
          resolve(false);
          return;
        }
      } catch {
        showErrorToast('Không thể tạo hội thoại để gửi voucher.');
        resolve(false);
        return;
      }
    }

    const socket = getChatSocket();
    if (!socket?.connected) {
      showErrorToast('Đang kết nối lại chat, vui lòng thử lại sau giây lát.');
      resolve(false);
      return;
    }
    const voucherPayload = {
      type: 'COUPON_VOUCHER',
      couponId: coupon.id,
      couponCode: coupon.displayCode || coupon.code || 'VOUCHER',
      discountType: coupon.discountType || 'PERCENTAGE',
      discountValue: Number(coupon.discountValue || 0),
      minimumOrderAmount: coupon.minimumOrderAmount ? Number(coupon.minimumOrderAmount) : null,
      maximumDiscountAmount: coupon.maximumDiscountAmount ? Number(coupon.maximumDiscountAmount) : null,
      remainingUses: coupon.remainingUses ?? null,
      expiresAt: coupon.expiresAt || null,
      scopeType: coupon.scopeType || 'STORE_WIDE',
      storeName: activeConv?.store?.name || currentUser?.stores?.[0]?.name || 'Gian hàng',
    };

    const retryKey = `${targetConvId}:${replyTarget?.id || ''}:coupon:${coupon.id}`;
    socket.timeout(8000).emit('send_message', {
      conversationId: targetConvId,
      messageText: JSON.stringify(voucherPayload),
      replyToId: replyTarget?.id,
      messageId: outgoingId(retryKey),
    }, (timeoutError: Error | null, result?: { ok: boolean; error?: string }) => {
      if (timeoutError || !result?.ok) {
        showErrorToast(result?.error || 'Không gửi được mã giảm giá, vui lòng thử lại.');
        resolve(false);
        return;
      }
      pendingMessageIds.current.delete(retryKey);
      showSuccessToast(`Đã chia sẻ mã giảm giá ${coupon.displayCode || coupon.code}.`);
      setReplyTarget(null);
      resolve(true);
    });
  });

  const sendProductCard = (product: ChatShareProduct): Promise<boolean> => new Promise(resolve => {
    if (!activeConvId) { resolve(false); return; }
    const socket = getChatSocket();
    if (!socket.connected) {
      showErrorToast('Mất kết nối chat, vui lòng thử lại.');
      resolve(false);
      return;
    }
    const retryKey = `${activeConvId}:${replyTarget?.id || ''}:product:${product.id}`;
    socket.timeout(8000).emit('send_message', {
      conversationId: activeConvId,
      replyToId: replyTarget?.id,
      messageText: JSON.stringify({
        type: 'PRODUCT_INQUIRY',
        productId: product.id,
        productTitle: product.title,
        productImage: chatShareProductImage(product),
        productPrice: product.salePrice ?? product.price,
        productSku: product.sku,
        message: 'Shop gợi ý bạn tham khảo sản phẩm này nhé!',
      }),
      messageId: outgoingId(retryKey),
    }, (err: Error | null, res?: { ok: boolean; error?: string }) => {
      if (err || !res?.ok) {
        showErrorToast(res?.error || 'Không gửi được thẻ sản phẩm.');
        resolve(false);
      } else {
        pendingMessageIds.current.delete(retryKey);
        showSuccessToast(`Đã gửi gợi ý sản phẩm ${product.title} thành công!`);
        setReplyTarget(null);
        resolve(true);
      }
    });
  });

  const shareOrderUpdate = (order: StoreOrderRecord) => {
    if (draftOrders.some(o=>o.id===order.id)) return;
    if (draftOrders.length >= 5) return showErrorToast('Mỗi tin nhắn đính kèm tối đa 5 đơn hàng.');
    const entry = toDraftOrder(order);
    setOrderDrafts(prev=>({...prev,[draftKey]:[...draftOrders,entry]}));
  };

  const insertQuickReply = (text: string) => {
    const textarea = messageInputRef.current;
    if (!textarea) return false;
    const cursor = textarea.selectionStart;
    const before = inputText.slice(0, cursor);
    const after = inputText.slice(cursor);
    const insertion = (before && !/\s$/.test(before) ? ' ' : '') + text;
    const nextDraft = before + insertion + (after && !/^\s/.test(after) ? ' ' : '') + after;
    if (nextDraft.length > textarea.maxLength) return false;

    setInputText(nextDraft);
    textarea.focus({ preventScroll: true });
    window.requestAnimationFrame(() => {
      if (messageInputRef.current === textarea && activeConvIdRef.current === activeConvId &&
          textarea.value === nextDraft && document.activeElement === textarea) {
        const nextCursor = before.length + insertion.length;
        textarea.setSelectionRange(nextCursor, nextCursor);
      }
    });
    return true;
  };

  function backToInbox() {
    if (activeConvIdRef.current) getChatSocket().emit('leave_conversation', { conversationId: activeConvIdRef.current });
    setActiveConvId(null);
    activeConvIdRef.current = null;
    chatSessionCache.activeConvId = null;
  }
  const inbox = onlyCustomerChats && !embedded;
  const [tab,setTab] = useState(0);
  const [chatSort, setChatSort] = useState('newest');
  const infoRef = useRef<HTMLDivElement>(null);
  useEffect(() => { setInfo(null); }, [activeConvId]);
  const [info,setInfo] = useState<string|null>(null);
  useEffect(() => {
    if (!info) return;
    const outside = (e: PointerEvent) => {
      if (!infoRef.current?.contains(e.target as Node)) setInfo(null);
    };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setInfo(null); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [info]);
  const keySaved = 'scanms:chat:saved:' + currentUser?.id;
  const [saved, setSaved] = useState<string[]>([]);
  useEffect(() => {
    if (!inbox) return;
    const refresh = () => {
      try {
        const ids = JSON.parse(localStorage.getItem(keySaved) || '[]');
        setSaved(Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : []);
      } catch { setSaved([]); }
    };
    refresh();
    const sync = (event: StorageEvent) => {
      if (event.key === keySaved || event.key === null) refresh();
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, [inbox, keySaved]);

  const savedCount = conversations.filter(c => saved.includes(c.id)).length;
  function bookmark(id: string) {
    const removing = saved.includes(id);
    const ids = removing ? saved.filter(x => x !== id) : [...saved, id];
    try {
      localStorage.setItem(keySaved, JSON.stringify(ids));
    } catch {
      toast.error('Không lưu được đánh dấu. Hãy kiểm tra quyền lưu dữ liệu của trình duyệt.');
      return;
    }
    setSaved(ids);
    showSuccessToast(removing ? 'Đã bỏ đánh dấu hội thoại.' : 'Đã đánh dấu hội thoại.');
    if (tab === 2 && removing && activeConvId === id) {
      const next = filteredConversations.find(c => c.id !== id);
      if (next && window.innerWidth >= 640) void openConversation(next);
      else backToInbox();
    }
  }
  function countUnread(c:Conversation) {
    const m=c.chatMessages?.[0];
    return c._count?.chatMessages || (m && !m.isRead && m.senderId!==currentUser?.id ? 1 : 0);
  }
  const TabIcon=inboxIcons[tab];
  const templates=CSKH_QUICK_REPLY_GROUPS.flatMap(g=>g.replies).filter(r=>removeAccents((r.title+' '+r.text).toLowerCase()).includes(removeAccents(searchQuery.trim().toLowerCase())));
  const filteredConversations = conversations.filter(c => {
    if(inbox && ((tab===1 && !countUnread(c)) || (tab===2 && !saved.includes(c.id)))) return false;
    const name = isShop ? c.customer?.fullName || c.collaborator?.fullName || '' : c.store?.name || '';
    return removeAccents(name.toLowerCase()).includes(removeAccents(searchQuery.trim().toLowerCase()));
  });

  if (inbox) {
    const time = (c: Conversation) => Date.parse(c.chatMessages?.[0]?.createdAt || c.lastMessageAt || c.createdAt) || 0;
    filteredConversations.sort((a, b) => {
      return chatSort === 'oldest' ? time(a) - time(b) : time(b) - time(a);
    });
  }
  const getOtherParty = (conv: Conversation) => {
    if (!currentUser) return conv.store?.name || 'Cửa hàng';
    return currentUser.role === 'COLLABORATOR' || currentUser.role === 'CUSTOMER'
      ? conv.store?.name || 'Cửa hàng'
      : conv.customer?.fullName || conv.collaborator?.fullName || 'Khách hàng / Đối tác';
  };

  const getOtherAvatarUrl = (conv: Conversation) => {
    if (currentUser?.role === 'COLLABORATOR') {
      return conv.store?.logoUrl || conv.store?.owner?.avatarUrl || undefined;
    }
    if (conv.customerId) return conv.customer?.avatarUrl ||
      (activeConvId === conv.id ? messages.find(m => m.senderId === conv.customerId && m.sender?.avatarUrl)?.sender?.avatarUrl : undefined);
    return (
      conv.collaborator?.avatarUrl ||
      conv.collaborator?.collaboratorProfile?.avatarUrl ||
      undefined
    );
  };

  // getOtherAvatar replaced by ChatAvatar with getOtherAvatarUrl

  const openOtherProfile = (conv: Conversation) => {
    if (currentUser?.role === 'COLLABORATOR') {
      const store = conv.store;
      if (!store?.id) return;
      navigate(
        store.slug
          ? `/shop/${encodeURIComponent(store.slug)}`
          : `/marketplace?shop=${encodeURIComponent(store.id)}`
      );
      return;
    }

    if (currentUser?.role === 'SHOP_MANAGER' && conv.collaborator?.id) {
      navigate(
        `/merchant/kol-hub?kol=${encodeURIComponent(conv.collaborator.id)}&tab=profile`
      );
    }
  };

  const canOpenOtherProfile = (conv: Conversation) =>
    (currentUser?.role === 'COLLABORATOR' && Boolean(conv.store?.id)) ||
    (currentUser?.role === 'SHOP_MANAGER' && Boolean(conv.collaborator?.id));

  const collaboratorChatActions = (
    <div className="flex items-center gap-1.5 sm:gap-2">
      <button
        id="btn-chat-exclusive-deal"
        type="button"
        disabled={isClosedCoop}
        className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[#B88E4F] bg-[#231D15] px-3 py-2 text-xs font-bold text-[#FAF8F5] transition hover:bg-[#322A1E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B58]/40 shadow-xs disabled:cursor-not-allowed disabled:opacity-45"
        onClick={() => setShowExclusiveDealModal(true)}
        title={isClosedCoop ? closedCoopReason : 'Ký kết thỏa thuận hợp tác phân phối độc quyền 1-1 với nhà sáng tạo'}
      >
        <Handshake className="w-3.5 h-3.5 text-[#C59B58]" />
        <span className="hidden sm:inline">Đề xuất Thỏa thuận Độc quyền</span>
        <span className="sm:hidden">Thỏa thuận</span>
      </button>
    </div>

  );

  return (
    <div className={`${currentUser?.role === 'COLLABORATOR' && !embedded ? 'kol-standalone-chat ' : ''}${onlyCustomerChats && !embedded ? 'merchant-customer-chat ' : ''}${embedded ? 'h-full w-full' : 'flex w-full min-w-0 flex-col pb-4'}`}>
      {inbox && <section className="inbox-top">
        <div><h1><TabIcon size={22}/>{inboxTabs[tab]}</h1>
          <button id="btn-new-conversation" onClick={()=>{setTab(0);setSearchQuery('');setShowNewChat(true);}}><AddChat size={16}/>Hội thoại mới</button>
        </div>
        <nav aria-label="Chăm sóc khách hàng">
          {inboxTabs.map((label,i)=>{
            const Icon=inboxIcons[i];
            return <button key={label} aria-pressed={tab===i} onClick={()=>{
              setTab(i);setSearchQuery('');setIsSidebarCollapsed(false);
              setShowCustomerToolsMenu(false);
              if (i !== 3 && window.innerWidth < 640) backToInbox();
              else if (i === 2 && (!activeConvId || !saved.includes(activeConvId))) {
                setCustomerPicker(null);
                setExplorerConversationId(null);
                setShowCustomerOrdersDrawer(false);
                backToInbox();
              }
            }}><Icon size={16}/>{label}{i===2 && savedCount>0 && <small className="saved-count">{savedCount}</small>}{i===1 && conversations.some(countUnread) && <i aria-label="Có tin chưa đọc"/>}</button>
          })}
        </nav>
      </section>}
      <div
        className={`relative flex min-h-0 min-w-0 ${embedded ? 'h-full w-full' : 'h-[calc(100dvh-130px)] min-h-[460px] sm:min-h-[560px]'} overflow-hidden rounded-3xl border border-[#EAE4D7] bg-white shadow-[0_12px_36px_rgba(35,29,21,0.08)] ${className}`}
        id="chat-page"
      >
      {!hideSidebar && (
      <aside
        data-collapsed={isSidebarCollapsed}
        className={`${activeConvId && !(inbox && tab===3) ? 'hidden sm:flex' : 'flex'} ${
          isSidebarCollapsed ? 'w-[72px]' : 'w-full sm:w-[300px] lg:w-[320px] xl:w-[350px]'
        } min-h-0 flex-shrink-0 flex-col border-r border-[#EAE4D7] bg-[#FAF8F5] transition-[width] duration-300 ease-in-out`}
        aria-label="Danh sách hội thoại"
      >

        {isSidebarCollapsed ? (
          /* COLLAPSED VIEW: Only Avatars & Expand Toggle */
          <div className="flex flex-col h-full items-center">
            {/* Header with Expand Button */}
            <div className="h-12 w-full border-b border-[#EAE4D7] bg-white flex items-center justify-center">
              <button
                type="button"
                onClick={() => setIsSidebarCollapsed(false)}
                className="w-8 h-8 rounded-xl bg-[#FAF8F5] border border-[#EAE4D7] hover:border-[#B88E4F] hover:bg-[#FBF5EB] text-[#7D715E] hover:text-[#B88E4F] flex items-center justify-center transition cursor-pointer shadow-2xs"
                title="Mở rộng danh sách hội thoại"
                aria-label="Mở rộng danh sách hội thoại"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            {/* Collapsed List: Avatars only */}
            <div className="flex-1 w-full overflow-y-auto py-2.5 px-2 space-y-2.5 no-scrollbar flex flex-col items-center">
              {filteredConversations.map((conv, idx) => {
                const lastMsg = conv.chatMessages?.[0];
                const isActive = conv.id === activeConvId;
                const unread = (conv._count?.chatMessages || 0) > 0 || (lastMsg && !lastMsg.isRead && lastMsg.senderId !== currentUser?.id);
                const otherParty = getOtherParty(conv);

                return (
                  <div key={`${conv.id}-${idx}`} className="relative group">
                    <button
                      type="button"
                      onClick={() => openConversation(conv)}
                      className={`relative p-1 rounded-2xl transition cursor-pointer block ${
                        isActive
                          ? 'bg-[#FBF5EB] ring-2 ring-[#C59B58] shadow-sm'
                          : 'hover:bg-[#FAF8F5]'
                      }`}
                    >
                      <div className="relative">
                        <ChatAvatar
                          src={getOtherAvatarUrl(conv)}
                          name={otherParty}
                          className="w-9 h-9 rounded-xl border border-[#EAE4D7] text-xs shadow-2xs"
                        />
                        {unread && (
                          <span
                            className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#DC2626] text-white flex items-center justify-center text-[8px] font-black border-2 border-white shadow-2xs animate-pulse"
                            title="Tin nhắn mới"
                          />
                        )}
                      </div>
                    </button>

                    {/* Floating Tooltip Card on Hover */}
                    <div className="absolute left-full ml-2 top-1/2 -translate-y-1/2 hidden group-hover:flex z-50 flex-col min-w-[200px] max-w-[260px] p-2.5 bg-white border border-[#EAE4D7] rounded-xl shadow-xl pointer-events-none whitespace-nowrap animate-in fade-in duration-150 text-left">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#1A1612] truncate">
                          {otherParty}
                        </span>
                        {lastMsg && (
                          <span className="text-[9.5px] text-[#7D715E]/70 shrink-0 font-medium">
                            {formatConvTime(lastMsg.createdAt)}
                          </span>
                        )}
                      </div>
                      <span className="text-[10.5px] text-[#7D715E] truncate mt-1">
                        {lastMsg?.messageText || 'Bắt đầu cuộc trò chuyện...'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          /* EXPANDED VIEW: Clean, Compact, Warm Sand & Gold */
          <>
            {/* Header */}
            <div className="chat-list-heading flex items-center justify-between gap-2 border-b border-[#EAE4D7] bg-white px-4 py-3">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-[#FBF5EB] border border-[#EEDFC6] text-[#B88E4F] flex items-center justify-center shadow-2xs shrink-0">
                  <MessageSquare className="w-3.5 h-3.5" />
                </div>
                <div className="flex items-center gap-1.5 min-w-0">
                  <h1 className="truncate text-sm font-extrabold tracking-tight text-[#1A1612]">
                    {inbox ? (tab===3 ? 'Tin nhắn mẫu' : tab===2 ? 'Đã đánh dấu' : 'Khách hàng') : onlyCustomerChats ? 'Hội thoại' : 'Tin nhắn'} {inbox && <small>{tab===3 ? templates.length : filteredConversations.length}</small>}
                  </h1>
                  <div
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      isConnected ? 'bg-emerald-500 ring-2 ring-emerald-200' : 'bg-rose-500'
                    }`}
                    title={isConnected ? 'Đang kết nối Realtime' : 'Mất kết nối'}
                  />
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                {!inbox && <button
                  type="button"
                  id="btn-new-conversation"
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-[#EAE4D7] bg-[#FAF8F5] text-[#B88E4F] shadow-2xs transition hover:border-[#B88E4F] hover:bg-[#FBF5EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B58]/40"
                  title="Tạo cuộc trò chuyện mới"
                  aria-label="Tạo cuộc trò chuyện mới"
                  onClick={() => setShowNewChat(true)}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="sr-only">Cuộc trò chuyện mới</span>
                </button>}

                {/* Button to collapse sidebar */}
                <button
                  type="button"
                  onClick={() => setIsSidebarCollapsed(true)}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-[#EAE4D7] bg-[#FAF8F5] text-[#7D715E] shadow-2xs transition hover:border-[#B88E4F] hover:bg-[#FBF5EB] hover:text-[#B88E4F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B58]/40"
                  title="Thu gọn danh sách (chỉ hiện icon)"
                  aria-label="Thu gọn danh sách"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span className="sr-only">Thu gọn danh sách</span>
                </button>
              </div>
            </div>

            {/* Search Bar */}
            <div className="chat-list-search border-b border-[#EAE4D7] bg-[#FAF8F5] p-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[#7D715E]" />
                <input
                  id="chat-search-input"
                  type="text"
                  className="w-full rounded-xl border border-[#EAE4D7] bg-white py-2.5 pl-9 pr-8 text-sm font-medium text-[#1A1612] shadow-2xs transition placeholder:text-[#7D715E]/60 focus:border-[#C59B58] focus:outline-none focus:ring-2 focus:ring-[#C59B58]/15"
                placeholder={inbox ? (tab === 3 ? "Tìm mẫu…" : "Tìm khách…") : "Tìm kiếm hội thoại..."}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-[#7D715E] hover:text-[#1A1612] text-xs font-bold cursor-pointer"
                  >
                    ✕
                  </button>
                )}
              </div>
              {inbox && tab !== 3 && <div className="inbox-sort">
                <select className="sort-chat" aria-label="Sắp xếp hội thoại" value={chatSort} onChange={e => setChatSort(e.target.value)}>
                  <option value="newest">Mới nhất</option>
                  <option value="oldest">Cũ nhất</option>
                </select>
                <ChevronDown size={15} aria-hidden="true"/>
              </div>}
            </div>

            {/* Conversation List */}
            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-2.5 py-2 no-scrollbar" role="list">
              {inbox && tab===3 ? <>
                {!activeConvId && <p className="p-3 text-sm">Chọn hội thoại trước khi dùng mẫu.</p>}
                {!templates.length && <p className="p-3">Không tìm thấy mẫu.</p>}
                {templates.map(r=><button className="reply-template" key={r.title} disabled={!activeConvId} onClick={()=>{
                  if(insertQuickReply(r.text)){setTab(0);setSearchQuery('');}
                  else window.alert('Không thể thêm mẫu. Hãy kiểm tra độ dài tin nhắn.');
                }}><strong>{r.title}</strong>{r.text}</button>)}
              </> : <>
              {conversationError && <div role="alert" className="p-3 text-xs text-[#DC2626]">{conversationError}<button type="button" onClick={() => setListAttempt(value => value + 1)} className="ml-2 underline">Thử lại</button></div>}
              {!conversationError && filteredConversations.length === 0 && (
                <div className="py-12 text-center text-[#7D715E] text-xs space-y-2">
                  <MessageSquare className="w-7 h-7 mx-auto text-[#C59B58]/40 stroke-1" />
                  {inbox && tab === 2 ? <>
                    <p className="font-semibold">{searchQuery.trim() ? 'Không tìm thấy hội thoại đã đánh dấu' : 'Chưa có hội thoại nào được đánh dấu'}</p>
                    <button type="button" className="text-[#805923]" onClick={()=>{setTab(0);setSearchQuery('')}}>Xem tất cả hội thoại</button>
                  </> : <>
                  <p className="font-medium">Chưa có cuộc trò chuyện nào</p>
                  <button
                    className="text-[#B88E4F] hover:underline font-bold text-xs"
                    onClick={() => setShowNewChat(true)}
                  >
                    + Bắt đầu chat ngay
                  </button></>}
                </div>
              )}

              {filteredConversations.map((conv, idx) => {
                const lastMsg = conv.chatMessages?.[0];
                const isActive = conv.id === activeConvId;
                const unread = (conv._count?.chatMessages || 0) > 0 || (lastMsg && !lastMsg.isRead && lastMsg.senderId !== currentUser?.id);
                const otherParty = getOtherParty(conv);

                return (
                  <div
                    key={`${conv.id}-${idx}`}
                    id={`conv-item-${conv.id}`}
                    data-active={isActive}
                    className={`group relative flex cursor-pointer items-center gap-3 rounded-2xl border px-3 py-3 transition-all duration-150 ${
                      isActive
                        ? 'border-[#EEDFC6] bg-[#FBF5EB] shadow-xs'
                        : 'hover:bg-[#FAF8F5] border border-transparent'
                    }`}
                    role="listitem"
                    onClick={() => openConversation(conv)}
                    tabIndex={0}
                    onKeyDown={event => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); void openConversation(conv); } }}
                  >
                    {/* Active gold left indicator bar */}
                    {isActive && (
                      <div className="absolute left-0 top-2 bottom-2 w-1 bg-[#C59B58] rounded-r-full" />
                    )}

                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        openOtherProfile(conv);
                      }}
                      disabled={!canOpenOtherProfile(conv)}
                      title={`Xem hồ sơ ${otherParty}`}
                      aria-label={`Xem hồ sơ ${otherParty}`}
                      className="rounded-full border-0 bg-transparent p-0 flex-shrink-0 cursor-pointer disabled:cursor-default"
                    >
                      <ChatAvatar
                        src={getOtherAvatarUrl(conv)}
                        name={otherParty}
                        className={`h-10 w-10 rounded-full text-xs shadow-2xs transition-transform group-hover:scale-105 ${
                          isActive ? 'border border-[#C59B58] ring-2 ring-[#C59B58]/20' : 'border border-[#EAE4D7]'
                        }`}
                      />
                    </button>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <span
                          className={`chat-contact-name truncate text-[13px] font-bold transition-colors ${
                            isActive ? 'text-[#B88E4F]' : 'text-[#1A1612] group-hover:text-[#B88E4F]'
                          }`}
                          title={otherParty}
                        >
                          {otherParty}
                        </span>
                        {inbox && <button aria-label={saved.includes(conv.id)?'Bỏ đánh dấu':'Đánh dấu'} aria-pressed={saved.includes(conv.id)} type="button" className="ml-auto grid size-6 shrink-0 place-items-center text-[#B88E4F] aria-pressed:bg-[#F3EFE6]" onClick={e=>{e.stopPropagation();bookmark(conv.id);}}><Saved size={16} fill={saved.includes(conv.id)?'currentColor':'none'}/></button>}
                        {lastMsg && (
                          <span className="chat-contact-time shrink-0 text-[10px] font-medium text-[#7D715E]/80">
                            {formatConvTime(lastMsg.createdAt)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`truncate text-[11px] leading-snug ${
                            unread ? 'font-bold text-[#1A1612]' : 'text-[#7D715E]'
                          }`}
                        >
                          {inbox && lastMsg && customerPreview(lastMsg, currentUser?.id)}
                          {!inbox && (lastMsg
                            ? lastMsg.mediaType
                              ? `[Tệp đính kèm: ${lastMsg.mediaName || 'File'}]`
                              : lastMsg.messageText.startsWith('{')
                              ? lastMsg.messageText.includes('EXCLUSIVE_DEAL_')
                                ? canSeeAffiliateDeals
                                  ? '[Đề xuất Deal VIP]'
                                  : 'Shop đã gửi tin nhắn.'
                                : readOrderShare(lastMsg.messageText) ? 'Đã chia sẻ đơn hàng' : lastMsg.messageText.includes('PRODUCT_INQUIRY')
                                ? '[Trao đổi sản phẩm]'
                                : lastMsg.messageText.includes('COUPON_VOUCHER')
                                  ? '[Mã giảm giá]'
                                  : lastMsg.messageText.includes('CAMPAIGN_')
                                    ? '[Chiến dịch VIP]'
                                    : '💬 [Tin nhắn đính kèm]'
                              : lastMsg.messageText
                            : 'Bắt đầu cuộc trò chuyện...')}
                          {inbox && !lastMsg && 'Chưa có tin nhắn'}
                        </span>
                        {unread && (
                          inbox ? <b className="unread-number">{countUnread(conv)}</b> : <span className="w-2 h-2 rounded-full bg-[#C59B58] flex-shrink-0 animate-pulse" />
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              </>}
            </div>
          </>
        )}
      </aside>
      )}


      <main className={`${activeConvId ? 'flex' : 'hidden sm:flex'} relative min-w-0 flex-1 flex-col bg-[#FAF8F5]/60`} aria-label="Khung chat">
        {!activeConv ? (
          <div className="flex flex-1 flex-col items-center justify-center space-y-3 p-6 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-[#EEDFC6] bg-[#FBF5EB] text-[#B88E4F] shadow-xs">
              <MessageSquare className="h-7 w-7" />
            </div>
            <h2 className="text-lg font-bold text-[#1A1612]">
              {conversationError

                ? 'Chưa mở được hội thoại'
                : targetCollaboratorId
                ? `Hội thoại với ${_targetCollaboratorName || 'Đối tác'}`
                : 'Chọn một hội thoại'}
            </h2>
            {conversationError && (
              <div role="alert" className="text-xs text-[#DC2626]">
                {conversationError} <button type="button" className="underline" onClick={() => setListAttempt(value => value + 1)}>Thử lại</button>
              </div>
            )}
            <p className="max-w-sm text-sm text-[#7D715E]">
              {inbox && tab === 2
                ? savedCount ? 'Chọn một hội thoại đã đánh dấu ở bên trái.' : 'Bấm biểu tượng đánh dấu cạnh tên khách hàng để lưu hội thoại tại đây.'
                : targetCollaboratorId
                ? 'Nhập tin nhắn bên dưới để bắt đầu trao đổi, mời tham gia chiến dịch hoặc gửi ưu đãi.'
                : hideSidebar
                ? 'Chọn đối tác từ danh sách để xem cuộc trò chuyện.'
                : (
                  <>
                    Chọn cuộc trò chuyện ở cột bên trái hoặc bấm dấu <strong>+</strong> để bắt đầu trao đổi trực tiếp
                  </>
                )}
            </p>
          </div>
        ) : (
          <>

            {!hideHeaderInChat && (
            <header className="chat-conversation-header flex items-center justify-between gap-3 border-b border-[#EAE4D7] bg-white px-4 py-3 shadow-xs sm:px-6">
              <div className="flex min-w-0 items-center gap-3">
                <button type="button" className="rounded-xl p-2 text-[#7D715E] transition hover:bg-[#F3EFE6] hover:text-[#1A1612] sm:hidden" onClick={backToInbox} aria-label="Về danh sách hội thoại"><ArrowLeft size={20} /></button>
                {inbox ? <div ref={infoRef} className="buyer-profile"
                  onPointerEnter={e => { if (e.pointerType === 'mouse') setInfo(activeConv.id); }}
                  onPointerLeave={e => { if (e.pointerType === 'mouse') setInfo(null); }}
                  onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setInfo(null); }}>
                  <button type="button" aria-expanded={info === activeConv.id} onFocus={e => { if (e.currentTarget.matches(':focus-visible')) setInfo(activeConv.id); }}
                    onClick={() => setInfo(activeConv.id)}>
                    <ChatAvatar src={getOtherAvatarUrl(activeConv)} name={getOtherParty(activeConv)} className="size-9 shrink-0 rounded-full text-xs"/>
                    <span className="min-w-0 text-left">
                      <span className="chat-person-name block truncate text-sm font-bold">{getOtherParty(activeConv)}</span>
                      <span className={isConnected && !typingUser ? 'chat-person-status sr-only' : 'chat-person-status block truncate text-xs text-[#7D715E]'}>{!isConnected ? 'Chat đang mất kết nối' : typingUser ? 'Đang nhập…' : 'Khách hàng'}</span>
                    </span>
                  </button>
                  {info === activeConv.id && <div className="buyer-card">
                    <strong>{getOtherParty(activeConv)}</strong>
                    <button onClick={() => {setInfo(null);setExplorerConversationId(null);setCustomerPicker(null);setShowCustomerOrdersDrawer(true);}}>
                      <span className="grid size-8 shrink-0 place-items-center rounded-[6px] border border-[#EAE4D7]"><Package size={16}/></span>
                      <span className="min-w-0 flex-1">Đơn hàng của khách<small className="tabular-nums">Liên hệ gần nhất · {formatConvTime(activeConv.lastMessageAt)}</small></span>
                      <ArrowUpRight size={16} className="ml-auto shrink-0 text-[#895514]" aria-hidden="true"/>
                    </button>
                  </div>}
                </div> : <>
                <button
                  type="button"
                  onClick={() => openOtherProfile(activeConv)}
                  disabled={!canOpenOtherProfile(activeConv)}
                  title={`Xem hồ sơ ${getOtherParty(activeConv)}`}
                  aria-label={`Xem hồ sơ ${getOtherParty(activeConv)}`}
                  className="rounded-full border-0 bg-transparent p-0 cursor-pointer disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B58]"
                >
                  <ChatAvatar
                    src={getOtherAvatarUrl(activeConv)}
                    name={getOtherParty(activeConv)}
                    className="h-11 w-11 rounded-full border border-[#EEDFC6] text-sm shadow-xs"
                  />
                </button>
                <div className="min-w-0">
                  <div className="chat-person-name truncate text-sm font-bold text-[#1A1612] sm:text-base">{getOtherParty(activeConv)}</div>
                  {isCollaboratorChat && (isShop || currentUser?.role === 'COLLABORATOR') && <PartnerRemunerationSummary
                    role={isShop ? 'SHOP_MANAGER' : 'COLLABORATOR'}
                    storeId={activeConv.storeId || activeConv.store?.id}
                    collaboratorId={activeConv.collaboratorId || undefined}
                    tier={activeConv.collaborator?.collaboratorProfile?.tier}
                    productId={pinnedProduct?.id}
                  />}
                  <div className="chat-person-status mt-0.5 flex items-center gap-1.5 text-xs text-[#7D715E]">
                    {typingUser ? (
                      <span className="flex items-center gap-1 font-medium text-[#B88E4F]">
                        <span className="inline-block h-1.5 w-1.5 animate-bounce rounded-full bg-[#C59B58]" />
                        {typingUser} đang nhập...
                      </span>
                    ) : (
                  <span className="flex items-center gap-1.5">
                        {!inbox && <span
                          className={`h-2 w-2 rounded-full ${isConnected ? 'bg-emerald-500' : 'bg-rose-500'
                            }`}
                        />}
                        {isConnected ? (onlyCustomerChats ? 'Khách hàng' : 'Chat đã kết nối') : 'Chat đang mất kết nối'}
                      </span>
                    )}
                  </div>
                </div>
                </>}
              </div>


              {isShop && (
                isCollaboratorChat ? (
                  collaboratorChatActions

                ) : isCustomerChat ? (
                  <div className={inbox ? 'buyer-actions' : 'flex items-center gap-1.5 sm:gap-2'}>
                    <div className={inbox ? 'buyer-pair' : 'contents'}>
                    {inbox && <button id="buyer-orders" aria-expanded={showCustomerOrdersDrawer} aria-label="Đơn hàng" onClick={() => {setExplorerConversationId(null);setCustomerPicker(null);setShowCustomerOrdersDrawer(value => !value);}}><Package size={16}/><span>Đơn hàng</span></button>}
                    {/* Tặng Voucher */}
                    <button
                      type="button"
                      id="btn-customer-send-voucher"
                      onClick={event => {
                        setShowCustomerOrdersDrawer(false); setExplorerConversationId(null); setCustomerPicker(customerPicker?.kind === 'coupon' ? null : { kind: 'coupon', anchor: event.currentTarget });
                      }}
                      aria-haspopup="dialog"
                      aria-expanded={customerPicker?.anchor.id === 'btn-customer-send-voucher'}
                      aria-controls={customerPicker?.anchor.id === 'btn-customer-send-voucher' ? 'customer-coupon-picker' : undefined}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] px-2.5 py-1.5 text-xs font-bold text-[#B88E4F] transition hover:border-[#C59B58] hover:bg-[#F3EFE6] hover:text-[#1A1612] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B58]/40 shadow-2xs"
                      title="Chia sẻ mã giảm giá đang có của Shop"
                    >
                      <Ticket className="w-3.5 h-3.5 text-[#B88E4F]" />
                      <span className="hidden sm:inline">{inbox ? 'Mã ưu đãi' : 'Chia sẻ mã giảm giá'}</span>
                    </button>
                    </div>

                    {/* Gợi ý SP */}
                    <div className={inbox ? 'buyer-product-tools' : 'contents'}>
                    <button
                      type="button"
                      id="btn-customer-send-product"
                      onClick={event => {
                        setShowCustomerOrdersDrawer(false); setExplorerConversationId(null); setCustomerPicker(customerPicker?.kind === 'product' ? null : { kind: 'product', anchor: event.currentTarget });
                      }}
                      aria-haspopup="dialog"
                      aria-expanded={customerPicker?.anchor.id === 'btn-customer-send-product'}
                      aria-controls={customerPicker?.anchor.id === 'btn-customer-send-product' ? 'customer-product-picker' : undefined}
                      className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[#EAE4D7] bg-[#FAF8F5] px-2.5 py-1.5 text-xs font-bold text-[#7D715E] transition hover:border-[#B88E4F] hover:bg-[#FBF5EB] hover:text-[#B88E4F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B58]/40 shadow-2xs"
                      title="Gợi ý sản phẩm phù hợp cho khách hàng"
                    >
                      <ShoppingBag className="w-3.5 h-3.5 text-[#B88E4F]" />
                      <span className="hidden sm:inline">Gợi ý sản phẩm</span>
                    </button>

                    {/* Menu CSKH khác */}
                    <div className="relative" ref={customerToolsDropdownRef}>
                      <button
                        type="button"
                        id="btn-cskh-tools-menu"
                        onClick={() => setShowCustomerToolsMenu((prev) => !prev)}
                        onKeyDown={event => { if (event.key === 'Escape') setShowCustomerToolsMenu(false); }}
                        aria-expanded={showCustomerToolsMenu}
                        aria-haspopup="menu"
                        className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl border border-[#EAE4D7] bg-white text-[#7D715E] shadow-2xs transition hover:border-[#B88E4F] hover:bg-[#FBF5EB] hover:text-[#B88E4F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B58]/40"
                        title="Công cụ CSKH khác"
                        aria-label="Công cụ CSKH khác"
                      >
                        {inbox ? <MoreHorizontal size={18}/> : <MoreVertical size={16}/>}
                      </button>

                      {showCustomerToolsMenu && (
                        <div role="menu" aria-label="Công cụ chăm sóc khách hàng" onKeyDown={event => { if (event.key === 'Escape') { setShowCustomerToolsMenu(false); document.getElementById('btn-cskh-tools-menu')?.focus(); } }} className="absolute right-0 top-full mt-2 w-56 rounded-2xl border border-[#EAE4D7] bg-white p-1.5 shadow-xl z-50 animate-in fade-in zoom-in-95">
                          {inbox ? <>
                            <button role="menuitem" onClick={() => {setShowCustomerToolsMenu(false);setFilesOnly(false);setCustomerPicker(null);setShowCustomerOrdersDrawer(false);setExplorerConversationId(activeConv.id);}}><Search size={16}/>Tìm tin nhắn</button>
                            <button role="menuitem" onClick={() => {bookmark(activeConv.id);setShowCustomerToolsMenu(false);}}><Saved size={16} fill={saved.includes(activeConv.id) ? 'currentColor' : 'none'}/>{saved.includes(activeConv.id) ? 'Bỏ đánh dấu' : 'Đánh dấu'}</button>
                            <button role="menuitem" onClick={() => {setShowCustomerToolsMenu(false);setFilesOnly(true);setCustomerPicker(null);setShowCustomerOrdersDrawer(false);setExplorerConversationId(activeConv.id);}}><Paperclip size={16}/>Tệp đã chia sẻ</button>
                          </> : (
                          <button
                            type="button"
                            role="menuitem"
                            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[#1A1612] hover:bg-[#FAF8F5] hover:text-[#B88E4F] transition cursor-pointer"
                            onClick={() => {
                              setShowCustomerToolsMenu(false);
                              setExplorerConversationId(null);
                              setCustomerPicker(null);setShowCustomerOrdersDrawer(value => !value);
                            }}
                          >
                            <FileText className="w-4 h-4 text-[#B88E4F]" />
                            <span>Tra cứu đơn của khách</span>
                          </button>
                          )}
                        </div>
                      )}
                    </div>
                    </div>
                  </div>
                ) : null
              )}
              {!isShop && currentUser?.role === 'COLLABORATOR' && (
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <button
                    type="button"
                    id="btn-collab-propose-coupon"
                    disabled={!canProposeCoupon}
                    onClick={() => setShowProposeCouponModal(true)}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] px-2.5 py-1.5 text-xs font-bold text-[#B88E4F] transition hover:border-[#C59B58] hover:bg-[#F3EFE6] hover:text-[#1A1612] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B58]/40 shadow-2xs disabled:cursor-not-allowed disabled:opacity-45"
                    title={effectiveCoopStatus === "APPROVED" ? "Đề xuất mã ưu đãi với Shop" : "Shop và KOL cần xác nhận hợp tác trước khi đề xuất mã."}
                  >
                    <Tag className="w-3.5 h-3.5 text-[#B88E4F]" />
                    <span className="hidden sm:inline">Đề xuất mã ưu đãi</span>
                  </button>
                  <button
                    type="button"
                    id="btn-collab-propose-deal"
                    disabled={isClosedCoop}
                    onClick={() => setShowKocDealModal(true)}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[#B88E4F] bg-[#231D15] px-2.5 py-1.5 text-xs font-bold text-[#FAF8F5] transition hover:bg-[#322A1E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B58]/40 shadow-xs disabled:cursor-not-allowed disabled:opacity-45"
                    title={isClosedCoop ? closedCoopReason : 'Đề xuất Thỏa thuận Thù lao VIP với Nhãn hàng'}
                  >
                    <Handshake className="w-3.5 h-3.5 text-[#C59B58]" />
                    <span className="hidden sm:inline">Đề xuất Deal VIP</span>
                    <span className="sm:hidden">Xin Deal</span>
                  </button>
                </div>
              )}
              {!inbox && <button
                id="btn-chat-content-explorer"
                type="button"
                onClick={() => {
                  setShowCustomerOrdersDrawer(false);
                  setCustomerPicker(null);
                  setExplorerConversationId(previous => previous === activeConv.id ? null : activeConv.id);
                }}
                aria-label="Tìm tin nhắn và tệp"
                aria-expanded={explorerConversationId === activeConv.id}
                aria-controls={explorerConversationId === activeConv.id ? 'chat-content-explorer' : undefined}
                title="Tìm tin nhắn và tệp"
                className="shrink-0 rounded-xl p-2 text-[#B88E4F] hover:bg-[#FBF5EB] aria-expanded:bg-[#FBF5EB]"
              ><Search size={20} /></button>}
            </header>
            )}


            {pinnedDeals.length > 0 && <PinnedDealsBar key={activeConvId || 'none'} items={pinnedDeals} onJump={jumpToDealMessage} />}

            {!embedded && !inbox && visibleMessages.length > 0 && (
              <div className="chat-history-toolbar flex shrink-0 items-center justify-between gap-2 border-b border-[#EAE4D7] bg-[#FAF8F5] px-4 py-2 text-xs text-[#7D715E]">
                <span>Đã tải {visibleMessages.length} tin nhắn</span>
                <button
                  type="button"
                  onClick={() => { if (messagesContainerRef.current) messagesContainerRef.current.scrollTop = 0; }}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-[#B88E4F] hover:bg-[#FBF5EB]"
                  title="Cuộn lên đầu lịch sử đã tải"
                >
                  <ArrowUp className="h-3.5 w-3.5" /> Xem tin nhắn cũ
                </button>
              </div>
            )}
            <div
              className={`chat-message-list min-h-0 flex-1 overflow-y-auto ${embedded ? 'space-y-3 p-3 sm:p-4' : 'space-y-5 p-4 sm:p-7 lg:p-8'}`}
              ref={messagesContainerRef}
              onWheel={event => { if (event.deltaY < 0) nearBottomRef.current = false; }}
              onScroll={e => {
                const container = e.currentTarget;
                const scrollingUp = container.scrollTop < lastMessageScrollTopRef.current - 1;
                lastMessageScrollTopRef.current = container.scrollTop;
                if (scrollingUp) nearBottomRef.current = false;
                else if (container.scrollHeight - container.scrollTop - container.clientHeight <= 8) nearBottomRef.current = true;
                if (nearBottomRef.current) setNewMessageCount(0);
                if ((e.target as HTMLElement).scrollTop < 60 && hasMore && !messageError) {
                  loadMore();
                }
              }}
            >
              {messageError && <div role="alert" className="rounded-xl border border-[#EAE4D7] bg-white p-3 text-xs text-[#DC2626]">{messageError}<button type="button" className="ml-2 underline" onClick={() => { if (hasMore && messages.length) void loadMore(); else void openConversation(activeConv); }}>Thử lại</button></div>}
              {hasMore && (
                <div className="text-center">
                  <button
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#EAE4D7] bg-white px-3 py-1.5 text-xs font-semibold text-[#7D715E] transition hover:border-[#C59B58] hover:bg-[#FBF5EB]"
                    onClick={loadMore}
                    disabled={loadingOlder}
                  >
                    <ArrowUp className="w-3 h-3" /> {loadingOlder ? 'Đang tải…' : 'Tải thêm tin nhắn cũ hơn'}
                  </button>
                </div>
              )}

              {isLoadingMsgs && (
                  <div className="flex flex-col items-center gap-2 py-12 text-xs text-[#7D715E]">
                  <div className="h-5 w-5 animate-spin rounded-full border-2 border-[#C59B58] border-t-transparent" />
                  <span>Đang tải tin nhắn...</span>
                </div>
              )}

              {visibleMessages.map((msg, idx) => {
                const orderShare = readOrderShare(msg.messageText);
                const isMine = msg.senderId === currentUser?.id;
                const exclusiveDealCard = tryParseExclusiveDealCard(msg.messageText);
                const inquiryCard = tryParseProductInquiryCard(msg.messageText);
                const couponProposalCard = parseCouponProposalCard(msg.messageText);
                const hasSenderHeader = !!exclusiveDealCard || !!inquiryCard;
                const showDate =
                  idx === 0 ||
                  new Date(visibleMessages[idx - 1].createdAt).toDateString() !==
                  new Date(msg.createdAt).toDateString();

                return (
                  <div key={msg.id ? `${msg.id}-${idx}` : `msg-${idx}`} className="chat-message-entry space-y-2">
                    {showDate && (
                      <div className="chat-date-divider my-4 flex items-center justify-center">
                        <span className="rounded-full border border-[#EAE4D7] bg-white px-3 py-1 text-[11px] font-semibold text-[#7D715E] shadow-2xs">
                          {isToday(new Date(msg.createdAt))
                            ? 'Hôm nay'
                            : isYesterday(new Date(msg.createdAt))
                              ? 'Hôm qua'
                              : format(new Date(msg.createdAt), 'dd/MM/yyyy', { locale: vi })}
                        </span>
                      </div>
                    )}

                    <div className={`flex items-end gap-2 ${isMine ? 'justify-end' : 'justify-start'}`}>
                      {!isMine && !hasSenderHeader && !orderShare && (
                        <button
                          type="button"
                          onClick={() => openOtherProfile(activeConv)}
                          disabled={!canOpenOtherProfile(activeConv)}
                          title={`Xem hồ sơ ${getOtherParty(activeConv)}`}
                          aria-label={`Xem hồ sơ ${getOtherParty(activeConv)}`}
                          className="rounded-full border-0 bg-transparent p-0 flex-shrink-0 mb-1 cursor-pointer disabled:cursor-default hover:ring-2 hover:ring-[#C59B58] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B58]"
                        >
                          <ChatAvatar
                            src={
                              msg.sender?.avatarUrl ||
                              msg.sender?.collaboratorProfile?.avatarUrl ||
                              getOtherAvatarUrl(activeConv)
                            }
                            name={msg.sender?.fullName || getOtherParty(activeConv)}
                            className="w-7 h-7 rounded-full text-[10px]"
                          />
                        </button>
                      )}

                      <div id={`chat-message-${msg.id}`} onClick={event => {
                        if ((event.target as HTMLElement).closest('a, button, video, input, select, [role="button"]') || window.getSelection()?.toString()) return;
                        chooseReply(msg);
                      }} className={`chat-message-content flex flex-col w-fit min-w-0 max-w-[88%] space-y-1 sm:max-w-[82%] lg:max-w-[760px] ${highlightedMessage === msg.id ? replyHighlightClass : ''} ${hasSenderHeader ? `chat-deal-message-content ${!isMine ? 'chat-card-received' : ''}` : ''} ${isMine ? 'items-end' : 'items-start'}`}>
                        {!isMine && hasSenderHeader && <div className="chat-deal-sender flex w-full min-w-0 items-center gap-2 text-xs leading-5 text-[#7D715E]">
                          <button type="button" className="shrink-0" onClick={() => openOtherProfile(activeConv)} disabled={!canOpenOtherProfile(activeConv)} title={`Xem hồ sơ ${getOtherParty(activeConv)}`} aria-label={`Xem hồ sơ ${getOtherParty(activeConv)}`}>
                            <ChatAvatar src={msg.sender?.avatarUrl || msg.sender?.collaboratorProfile?.avatarUrl || getOtherAvatarUrl(activeConv)} name={msg.sender?.fullName || getOtherParty(activeConv)} className="w-6 h-6 rounded-full text-[9px]" />
                          </button>
                          <span className="min-w-0 truncate font-medium">{msg.sender?.fullName || getOtherParty(activeConv)}</span>
                          {embedded && hideHeaderInChat && <time className="chat-sender-time ml-auto shrink-0 pl-2 text-[10px] tabular-nums whitespace-nowrap" dateTime={msg.createdAt}>{formatMsgTime(msg.createdAt)}</time>}
                        </div>}
                        {!isMine && !hasSenderHeader && !orderShare && (
                          <div className="pl-1 text-xs font-medium text-[#7D715E]">
                            {msg.sender?.fullName || getOtherParty(activeConv)}
                          </div>
                        )}

                        {msg.replyTo && <ChatReplyQuote message={msg.replyTo} currentUserId={currentUser?.id} onLocate={() => void locateReply(msg.replyTo!)} />}
                        {(() => {
                          if (exclusiveDealCard) {
                            if (!canSeeAffiliateDeals) return null;
                            return <ExclusiveDealCardBubble card={exclusiveDealCard} isMine={isMine} isShop={isShop} compact={embedded && hideHeaderInChat} onStateChange={onDealStateChange} />;
                          }

                          if (orderShare) return <OrderShare data={orderShare} buyer={!isShop} avatar/>;
                          if (inquiryCard) {
                            return <ProductInquiryCardBubble card={inquiryCard} isMine={isMine} suggested={isMine ? isShop : msg.sender?.role === 'SHOP_MANAGER' || isCustomerConversation} />;
                          }

                          if (couponProposalCard) {
                            return (
                              <CouponProposalCardBubble
                                card={couponProposalCard}
                                isShop={isShop}
                                storeName={activeConv?.store?.name}
                              />
                            );
                          }

                          const couponCard = tryParseCouponVoucherCard(msg.messageText);
                          if (couponCard) {
                            return <CouponVoucherCardBubble card={couponCard} />;
                          }

                          const card = parseCampaignCard(msg.messageText);
                          if (card) {
                            return <CampaignCardBubble card={card} isMine={isMine} canRespond={!isMine && currentUser?.role === 'COLLABORATOR'} />;
                          }

                          return (
                            <div
                              className={`chat-message-bubble w-fit max-w-full rounded-2xl p-3.5 text-sm leading-relaxed ${isMine ? 'chat-message-own' : ''} ${isMine
                                  ? 'rounded-tr-md border border-[#EEDFC6] bg-[#FBF5EB] text-[#1A1612]'
                                  : 'rounded-tl-md border border-[#EAE4D7] bg-white text-[#1A1612]'
                                }`}
                            >
                              {msg.mediaUrl && msg.mediaType === 'IMAGE' && (
                                <a href={msg.mediaUrl} target="_blank" rel="noreferrer">
                                  <img
                                    src={msg.mediaUrl}
                                    alt={msg.mediaName || 'Ảnh đính kèm'}
                                    className="max-w-full sm:max-w-xs max-h-72 object-contain rounded-lg mb-2 cursor-pointer hover:opacity-95"
                                  />
                                </a>
                              )}
                              {msg.mediaUrl && msg.mediaType === 'VIDEO' && (
                                <video
                                  src={msg.mediaUrl}
                                  controls
                                  preload="metadata"
                                  className="max-w-full sm:max-w-xs max-h-72 rounded-lg mb-2"
                                />
                              )}
                              {msg.mediaUrl && msg.mediaType === 'DOCUMENT' && (
                                <a
                                  href={msg.mediaUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  download={msg.mediaName || true}
                                  className="mb-2 flex items-center gap-2.5 rounded-xl border border-stone-200 bg-white/80 px-3 py-2.5 text-stone-800 hover:bg-white"
                                >
                                  <FileText className="h-5 w-5 shrink-0 text-amber-700" />
                                  <span className="break-all">{msg.mediaName || 'Tải tài liệu đính kèm'}</span>
                                </a>
                              )}
                              {msg.mediaUrl && !msg.mediaType && (
                                <a href={msg.mediaUrl} target="_blank" rel="noreferrer" className="mb-2 inline-flex items-center gap-2 text-amber-800 underline">
                                  <FileText className="h-4 w-4" /> Tải tệp đính kèm
                                </a>
                              )}
                              {msg.messageText && <p className="m-0 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{msg.messageText}</p>}
                            </div>
                          );
                        })()}
                        <div className={inquiryCard || exclusiveDealCard || couponProposalCard ? 'flex flex-row-reverse items-center gap-2' : 'contents'}>
                        {messageReplies && <button type="button" className={replyActionClass} disabled={isSending} onClick={() => chooseReply(msg)} aria-label={`Trả lời tin nhắn của ${msg.senderId === currentUser?.id ? 'bạn' : (msg.sender?.fullName || (activeConv ? getOtherParty(activeConv) : 'đối phương'))}`}><CornerUpLeft size={13} aria-hidden="true" />Trả lời</button>}

                        {!(embedded && hideHeaderInChat && !isMine && hasSenderHeader) && <div
                          className={`flex items-center gap-1 px-1 text-[10px] text-[#7D715E]/80 ${isMine ? 'justify-end' : 'justify-start'
                            }`}
                        >
                          <span>{formatMsgTime(msg.createdAt)}</span>
                          {isMine && (
                            <span>
                              {msg.isRead ? (
                                <CheckCheck className="w-3 h-3 text-amber-600 inline" />
                              ) : (
                                <Check className="w-3 h-3 inline" />
                              )}
                            </span>
                          )}
                        </div>}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}

              {typingUser && (
                <div className="flex items-center gap-2">
                  <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full border border-[#EAE4D7] bg-[#F3EFE6] text-xs font-bold text-[#7D715E]">
                    {typingUser[0]?.toUpperCase()}
                  </div>
                  <div className="flex items-center gap-1 rounded-2xl rounded-tl-md border border-[#EAE4D7] bg-white px-3.5 py-2 shadow-xs">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#C59B58] [animation-delay:-0.3s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#C59B58] [animation-delay:-0.15s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-[#C59B58]" />
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
            {newMessageCount > 0 && <button type="button" className="chat-new-messages" onClick={() => scrollToBottom(true)}><ArrowDown size={14} />{newMessageCount} tin nhắn mới</button>}


            <div className="border-t border-[#EAE4D7] bg-white">
              {voucherDraft && <div className="voucher-draft mx-3 mt-2 flex flex-wrap items-center gap-2 border border-[#EEDFC6] bg-[#FBF5EB] p-2 text-sm">
                <Ticket size={18} color="#B88E4F"/>
                <div className="min-w-0 flex-1"><strong className="break-all">{voucherDraft.displayCode || voucherDraft.code}</strong>
                  <p className="text-xs text-[#765629]">{[voucherDraft.kolName,chatVoucherDiscount(voucherDraft)].filter(Boolean).join(' · ')}</p>
                </div>
                <button type="button" disabled={sendingVoucher} className="bg-[#C59B58] px-3 py-2 font-semibold disabled:opacity-60" onClick={async ()=>{
                  if (!couponAvailable(voucherDraft)) return showErrorToast('Mã đã hết hạn hoặc hết lượt. Vui lòng chọn mã khác.');
                  setSendingVoucher(true);
                  try {
                    if (await sendCouponVoucher(voucherDraft)) setVoucherDrafts(prev=>({...prev,[draftKey]:undefined}));
                  } finally { setSendingVoucher(false); }
                }}>{sendingVoucher?'Đang gửi…':'Gửi mã'}</button>
                <button type="button" aria-label="Bỏ mã ưu đãi" disabled={sendingVoucher} onClick={()=>setVoucherDrafts(prev=>({...prev,[draftKey]:undefined}))} className="p-2"><X size={16}/></button>
              </div>}
              {!!draftOrders.length && <OrderDraft key={draftKey} orders={draftOrders} remove={id=>setOrderDrafts(prev=>({...prev,[draftKey]:prev[draftKey].filter(o=>o.id!==id)}))}/>}
              {/* PINNED PRODUCT INQUIRY BANNER */}
              {pinnedProduct && (
                <div className="mx-4 mt-3 p-3 bg-gradient-to-r from-[#FBF5EB] to-[#FAF8F5] border border-[#EAE4D7] rounded-2xl shadow-2xs">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {pinnedProduct.image ? (
                        <img
                          src={pinnedProduct.image} onError={handleProductImageError}
                          alt={pinnedProduct.title}
                          className="w-12 h-12 rounded-xl object-cover border border-[#EAE4D7] shrink-0 bg-white"
                        />
                      ) : (
                        <div className="w-12 h-12 rounded-xl bg-[#F3EFE6] border border-[#EAE4D7] flex items-center justify-center text-[#B88E4F] font-bold text-xs shrink-0">
                          <ShoppingBag className="w-5 h-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold text-[#B88E4F] bg-[#FAF8F5] px-2 py-0.5 rounded-full border border-[#EAE4D7]">
                            Đang đính kèm sản phẩm
                          </span>
                          {pinnedProduct.commissionRate && (
                            <span className="text-[10.5px] font-extrabold text-[#B88E4F]">
                              Hoa hồng: {pinnedProduct.commissionRate}%
                            </span>
                          )}
                        </div>
                        <h4 className="font-bold text-xs text-[#1A1612] truncate mt-0.5">
                          {pinnedProduct.title}
                        </h4>
                        {typeof pinnedProduct.price === 'number' && (
                          <div className="text-xs font-black text-[#B88E4F]">
                            {pinnedProduct.price.toLocaleString('vi-VN')} ₫
                          </div>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setPinnedProduct(null)}
                      className="p-1 text-[#7D715E] hover:text-[#1A1612] hover:bg-[#F3EFE6] rounded-lg transition-colors cursor-pointer"
                      title="Bỏ đính kèm sản phẩm này"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Quick question chips */}
                  <div className="mt-2.5 pt-2 border-t border-[#EAE4D7]/60 flex flex-wrap gap-1.5 items-center">
                    <span className="text-[10.5px] font-bold text-[#7D715E] flex items-center gap-1 mr-1">
                      <Lightbulb className="w-3 h-3 text-[#B88E4F]" /> Gợi ý:
                    </span>
                    {[
                      {
                        label: 'Xin mẫu thử trải nghiệm',
                        text: 'Chào Shop, mình quan tâm đến sản phẩm này và muốn đăng ký xin hàng mẫu trải nghiệm để quay video review.',
                      },
                      {
                        label: 'Thỏa thuận thù lao Deal VIP',
                        text: 'Chào Shop, mình muốn trao đổi thêm về chính sách hoa hồng thưởng thêm cho dòng sản phẩm này nếu đạt KPI doanh số.',
                      },
                      {
                        label: 'Kiểm tra tồn kho mở bán',
                        text: 'Chào Shop, sản phẩm này hiện tại kho còn sẵn số lượng bao nhiêu để mình lên kế hoạch gắn link video ạ?',
                      },
                    ].map((chip, i) => (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setInputText(chip.text)}
                        className="px-2.5 py-1 rounded-full bg-white hover:bg-[#F3EFE6] border border-[#EAE4D7] hover:border-[#C59B58] text-[#1A1612] text-[11px] font-medium transition-all shadow-2xs cursor-pointer active:scale-95"
                      >
                        {chip.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {isClosedCoop && (
                <div
                  role="status"
                  className={`mx-2.5 mt-2 flex items-center gap-2 rounded-xl border px-3 py-2 text-[11px] leading-snug ${
                    isBlockedCoop
                      ? 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'
                      : 'border-[#EEDFC6] bg-[#FAF8F5] text-[#7D715E]'
                  }`}
                >
                  <AlertTriangle className={`h-3.5 w-3.5 shrink-0 ${isBlockedCoop ? 'text-[#DC2626]' : 'text-[#D97706]'}`} />
                  <span>{closedCoopReason}</span>
                </div>
              )}

              <div ref={chatComposerRef} className={`chat-composer ${embedded ? 'p-2.5 sm:p-3' : 'px-4 py-3 sm:px-6 sm:py-4'}`}>
                {replyTarget && <ChatReplyQuote message={replyTarget} currentUserId={currentUser?.id} onCancel={() => setReplyTarget(null)} />}
                <div className="flex items-end gap-2 sm:gap-2.5">
                <ChatAttachmentButton key={activeConvId} conversationId={activeConvId!} connected={isConnected && !isBlockedCoop} replyToId={replyTarget?.id} onSent={() => setReplyTarget(null)} />
                {isShop ? (
                  isCollaboratorChat ? (
                    <>
                      <button
                        type="button"
                        id="btn-composer-exclusive-deal"
                        disabled={isClosedCoop}
                        className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#B88E4F] transition hover:bg-[#FBF5EB] hover:text-[#1A1612] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B58]/40 active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-40"
                        title={isClosedCoop ? closedCoopReason : 'Đề xuất Thỏa thuận Độc quyền 1-1 với đối tác'}
                        onClick={() => setShowExclusiveDealModal(true)}

                      >
                        <Handshake className="w-5 h-5 stroke-[1.75]" />
                      </button>
                    </>
                  ) : isCustomerChat && (!onlyCustomerChats || hideHeaderInChat) ? (
                    <>
                      <button
                        type="button"
                        id="btn-composer-voucher"
                        className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#B88E4F] transition hover:bg-[#FBF5EB] hover:text-[#1A1612] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B58]/40"
                        title="Tặng Voucher ưu đãi cho khách"
                        onClick={event => {
                          setShowCustomerOrdersDrawer(false); setExplorerConversationId(null); setCustomerPicker(customerPicker?.kind === 'coupon' ? null : { kind: 'coupon', anchor: event.currentTarget });
                        }}
                        aria-haspopup="dialog"
                        aria-expanded={customerPicker?.anchor.id === 'btn-composer-voucher'}
                        aria-controls={customerPicker?.anchor.id === 'btn-composer-voucher' ? 'customer-coupon-picker' : undefined}
                      >
                        <Ticket className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        id="btn-composer-product"
                        className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#7D715E] transition hover:bg-[#FBF5EB] hover:text-[#B88E4F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B58]/40"
                        title="Gợi ý sản phẩm cho khách"
                        onClick={event => {
                          setShowCustomerOrdersDrawer(false); setExplorerConversationId(null); setCustomerPicker(customerPicker?.kind === 'product' ? null : { kind: 'product', anchor: event.currentTarget });
                        }}
                        aria-haspopup="dialog"
                        aria-expanded={customerPicker?.anchor.id === 'btn-composer-product'}
                        aria-controls={customerPicker?.anchor.id === 'btn-composer-product' ? 'customer-product-picker' : undefined}
                      >
                        <ShoppingBag className="w-5 h-5" />
                      </button>
                    </>
                  ) : null
                ) : currentUser?.role === 'COLLABORATOR' ? (
                  <>
                  <button
                    type="button"
                    id="btn-composer-propose-coupon"
                    disabled={!canProposeCoupon}
                    className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#B88E4F] transition hover:bg-[#FBF5EB] hover:text-[#1A1612] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B58]/40 disabled:cursor-not-allowed disabled:opacity-40"
                    title={effectiveCoopStatus === "APPROVED" ? "Đề xuất mã ưu đãi với Shop" : "Shop và KOL cần xác nhận hợp tác trước khi đề xuất mã."}
                    onClick={() => setShowProposeCouponModal(true)}
                  >
                    <Tag className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    id="btn-composer-koc-deal"
                    disabled={isClosedCoop}
                    className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[#B88E4F] transition hover:bg-[#FBF5EB] hover:text-[#1A1612] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B58]/40 disabled:cursor-not-allowed disabled:opacity-40"
                    title={isClosedCoop ? closedCoopReason : 'Đề xuất Thỏa thuận Thù lao VIP với Nhãn hàng'}
                    onClick={() => setShowKocDealModal(true)}
                  >
                    <Handshake className="w-5 h-5 stroke-[1.75]" />
                  </button>
                  </>
                ) : null}
                {isShop && isCustomerChat && !isCollaboratorChat && (
                  <button
                    type="button"
                    id="btn-composer-quick-replies"
                    title="Tin nhắn mẫu"
                    aria-label="Tin nhắn mẫu"
                    aria-haspopup="dialog"
                    aria-expanded={customerPicker?.kind === 'quick-reply'}
                    aria-controls={customerPicker?.kind === 'quick-reply' ? 'customer-quick-replies-picker' : undefined}
                    onClick={event => {
                      setShowCustomerOrdersDrawer(false);
                      setExplorerConversationId(null);
                      if (customerPicker?.kind === 'quick-reply') setCustomerPicker(null);
                      else setCustomerPicker({ kind: 'quick-reply', anchor: event.currentTarget });
                    }}
                    className="inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl px-1.5 text-xs font-semibold text-[#765629] hover:bg-[#FBF5EB] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C59B58]/40 aria-expanded:bg-[#FBF5EB] sm:px-2.5"
                  >
                    <MessageSquare size={16} aria-hidden="true" />
                    <span className="hidden sm:inline">Mẫu</span>
                  </button>
                )}
                <textarea
                  ref={messageInputRef}
                  id="chat-message-input"
                  disabled={isBlockedCoop}
                  className="min-h-10 min-w-0 flex-1 resize-none rounded-xl border border-[#EAE4D7] bg-[#FAF8F5] px-4 py-2.5 text-sm leading-5 text-[#1A1612] transition-[height,border-color,background-color,box-shadow] placeholder:text-[#7D715E]/70 focus:border-[#C59B58] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#C59B58]/15 disabled:cursor-not-allowed disabled:opacity-60"
                  style={{ overflowY: 'hidden' }}
                  placeholder={isBlockedCoop ? 'Quan hệ hợp tác đang bị khóa…' : 'Nhập tin nhắn...'}
                  aria-label="Nhập tin nhắn"
                  value={inputText}
                  onChange={handleInputChange}
                  onKeyDown={handleKeyDown}
                  maxLength={5000}
                  rows={1}
                />
                <button
                  id="chat-send-btn"
                  type="button"
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-all ${(inputText.trim() || draftOrders.length) && !isSending && !isBlockedCoop
                      ? 'cursor-pointer bg-[#C59B58] text-[#231D15] shadow-xs hover:bg-[#B88E4F]'
                      : 'cursor-not-allowed bg-[#F3EFE6] text-[#B8AE9D]'
                    }`}
                  onClick={sendMessage}
                  disabled={(!inputText.trim() && !draftOrders.length) || isSending || !isConnected || isBlockedCoop}
                  title="Gửi tin nhắn"
                >
                  <Send className="w-4 h-4" />
                </button>
                </div>
                {!embedded && !inbox && currentUser?.role !== 'COLLABORATOR' && (
                  <p className="mt-2 pl-1 text-[11px] text-[#7D715E]">
                    Enter để gửi <span className="px-1 text-[#C8BDAA]">·</span> Shift + Enter để xuống dòng
                  </p>
                )}
              </div>
            </div>
          </>
        )}
      </main>

      {explorerConversationId === activeConvId && activeConv && (
        <ConversationExplorer
            key={activeConv.id + String(filesOnly)} filesOnly={inbox && filesOnly}
          conversationId={UUID_REGEX.test(activeConv.id) ? activeConv.id : undefined}
          partnerName={getOtherParty(activeConv)}
          onClose={() => {
            setExplorerConversationId(null);
            document.getElementById(inbox ? 'btn-cskh-tools-menu' : 'btn-chat-content-explorer')?.focus({ preventScroll: true });
          }}
          onJump={message => {
            setExplorerConversationId(null);
            void locateReply(message);
          }}
        />
      )}

      {customerPicker?.kind === 'coupon' && activeConv && (
        <CustomerCouponPicker
          storeId={activeConv.storeId || activeConv.store?.id || currentUser?.stores?.[0]?.id || ''}
          anchor={customerPicker.anchor}
          key={activeConv.id}
          onClose={() => setCustomerPicker(current => current === customerPicker ? null : current)}
          onSelectCoupon={coupon => { setVoucherDrafts(prev=>({...prev,[draftKey]:coupon})); messageInputRef.current?.focus(); }}
        />
      )}

      {customerPicker?.kind === 'quick-reply' && activeConv && (
        <CustomerQuickRepliesPicker
          key={activeConv.id}
          anchor={customerPicker.anchor}
          composer={chatComposerRef.current}
          onClose={() => setCustomerPicker(current => current === customerPicker ? null : current)}
          onInsert={insertQuickReply}
        />
      )}

      {customerPicker?.kind === 'product' && activeConv && (
        <CustomerProductPicker
          storeId={activeConv.storeId || activeConv.store?.id || ''}
          anchor={customerPicker.anchor}
          composer={chatComposerRef.current}
          key={activeConv.id}
          onClose={() => setCustomerPicker(current => current === customerPicker ? null : current)}
          onSelectProduct={sendProductCard}
        />
      )}

      {showCustomerOrdersDrawer && activeConv && (
        <CustomerOrdersDrawer
          storeId={activeConv.storeId || activeConv.store?.id || ''}
          customerName={activeConv.customer?.fullName}
          customerId={activeConv.customerId || activeConv.customer?.id}
          key={activeConv.id}
          onClose={() => {
            setShowCustomerOrdersDrawer(false);
            const menuButton = document.getElementById('buyer-orders');
            menuButton?.focus({ preventScroll: true });
          }}
          onShareOrderUpdate={order => {
            shareOrderUpdate(order);
            setShowCustomerOrdersDrawer(false);
            messageInputRef.current?.focus({ preventScroll: true });
          }}
        />
      )}



      {errorMessage && (
        <div className="chat-feedback fixed bottom-6 right-6 z-50 max-w-md bg-white text-[#1A1612] border border-rose-200 px-4 py-3 rounded-2xl shadow-xl flex items-center gap-3 animate-in fade-in slide-in-from-bottom-4 duration-200">
          <AlertTriangle className="w-5 h-5 text-rose-600 flex-shrink-0" />
          <p className="text-xs font-semibold flex-1 leading-snug">{errorMessage}</p>
          <button
            className="text-[#7D715E] hover:text-[#1A1612] p-1"
            onClick={() => setErrorMessage(null)}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}


      {showExclusiveOffer && isShop && isCollaboratorChat && activeConv?.collaboratorId && (
        <ExclusiveOfferModal
          key={activeConv.id}
          collaborator={{ id: activeConv.collaboratorId, fullName: getOtherParty(activeConv) }}
          storeId={activeConv.storeId || activeConv.store?.id || effectiveTargetStoreId}
          productId={pinnedProduct?.id}
          onClose={() => setShowExclusiveOffer(false)}
          onSuccess={async (conversationId: any) => {
            setShowExclusiveOffer(false);
            showSuccessToast('Đã gửi đề nghị VIP, chờ KOL xác nhận.');
            // Recover the committed card even if Socket.IO is temporarily offline.
            try {
              const response: any = await api.get('/chat/conversations', { headers: { 'x-skip-cache': '1' } });
              const body = response?.data?.data || response?.data || response;
              const conversation = Array.isArray(body) ? body.find((item: Conversation) => item.id === conversationId) : undefined;
              if (conversation) { setConversations(body); await openConversationRef.current(conversation); }
            } catch { showErrorToast('Đề nghị đã được gửi. Chưa đồng bộ được chat; vui lòng mở lại hội thoại.'); }
          }}
        />
      )}

      {showExclusiveDealModal && activeConv && (
        <CreateExclusiveDealModal
          collaboratorId={activeConv.collaboratorId || targetCollaboratorId || ''}
          collaboratorName={activeConv.collaborator?.fullName || targetCollaboratorName || 'Đối tác'}
          storeId={activeConv.storeId || activeConv.store?.id || effectiveTargetStoreId || currentUser?.stores?.[0]?.id || ''}
          onClose={() => setShowExclusiveDealModal(false)}
          onSuccess={() => {
            setShowExclusiveDealModal(false);
            showSuccessToast('Đã gửi đề xuất Thỏa thuận Độc quyền tới đối tác thành công!');
            if (activeConvId) {
              void openConversation(activeConv);
            }

          }}
        />
      )}

      {showKocDealModal && activeConv && (
        <ExclusiveOfferModal
          key={activeConv.id + '_koc'}
          mode="proposal"
          storeId={activeConv.storeId || activeConv.store?.id || effectiveTargetStoreId || ''}
          productId={pinnedProduct?.id}
          onClose={() => setShowKocDealModal(false)}
          onSuccess={async (conversationId: any) => {
            setShowKocDealModal(false);
            showSuccessToast('Đã gửi đề xuất thỏa thuận VIP tới Nhãn hàng.');
            try {
              const response: any = await api.get('/chat/conversations', { headers: { 'x-skip-cache': '1' } });
              const body = response?.data?.data || response?.data || response;
              const conversation = Array.isArray(body) ? body.find((item: Conversation) => item.id === conversationId) : undefined;
              if (conversation) { setConversations(body); await openConversationRef.current(conversation); }
            } catch { showErrorToast('Đề xuất đã được gửi; vui lòng mở lại hội thoại.'); }
          }}
        />
      )}

      {showProposeCouponModal && canProposeCoupon && activeConv && (
        <ProposeCouponInChatModal
          isOpen={showProposeCouponModal}
          storeId={activeConv.storeId || activeConv.store?.id || ''}
          storeName={activeConv.store?.name || 'Shop'}
          onClose={() => setShowProposeCouponModal(false)}
          onSuccess={(newMsg) => {
            if (newMsg?.conversationId === activeConvId) {
              setMessages((prev) => {
                if (prev.some((m) => m.id === newMsg.id)) return prev;
                return [...prev, newMsg];
              });
              setTimeout(() => scrollToBottom(true), 100);
            }
          }}
        />
      )}

      {originalMessage && <ChatOriginalMessage message={originalMessage} onClose={() => setOriginalMessage(null)} />}
      {showNewChat && (
        <NewConversationModal
          isShop={isShop}
          customerMode={onlyCustomerChats}
          asCustomer={currentUser?.role === 'CUSTOMER'}
          onClose={() => setShowNewChat(false)}
          onCreated={conv => {
            if (!conv || !conv.id) return;
            setConversations(prev => {
              const exists = prev.find(c => c.id === conv.id);
              if (exists) {
                setTimeout(() => openConversation(exists), 50);
                return prev;
              }
              const updated = [conv, ...prev];
              setTimeout(() => openConversation(conv), 50);
              return updated;
            });
          }}
        />
      )}
      </div>
    </div>
  );
}
