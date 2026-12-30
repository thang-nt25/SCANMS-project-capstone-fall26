import { variantGalleryImages, VARIANT_GALLERY_KEY } from '../../utils/variant-gallery';
import { handleProductImageError } from '@/utils/image-fallback.utils';
import { publicWebsiteUrl, publicShareUrl } from '@/utils/public-url';
import { CustomerReviews } from '../../components/product/CustomerReviews';
import { ProductReportDialog } from '../../components/product/ProductReportDialog';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import {
  ShoppingBag,
  ShieldCheck,
  Truck,
  ArrowRight,
  Star,
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize2,
  Tag,
  X,
  BadgeCheck,
  AlertCircle,
  Subtitles,
  Gauge,
  Heart,
  ShoppingCart,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  Store,
  MessageSquare,
  Package,
  Handshake,
  FileText,
  Flag,
} from 'lucide-react';
import api from '@/services/api';
import { GuestCheckoutModal } from '@/components/checkout/GuestCheckoutModal';
import { PublicHeader } from '@/components/layout/PublicHeader';
import { authService } from '@/services/auth.service';
import { customerService } from '@/services/customer.service';
import { toast } from '@/utils/toast';
import { useCart } from '@/context/CartContext';
import { useScanmsChat } from '@/context/ScanmsChatContext';
import { useStoreCooperations } from '@/hooks/useStoreCooperations';
import { StoreActivityStatus } from '@/components/store/StoreActivityStatus';
import { ProductBreadcrumbs } from '@/components/product/ProductBreadcrumbs';
import { ProductPurchaseSummary } from '@/components/product/ProductPurchaseSummary';
import { ProductShoppingPolicies } from '@/components/product/ProductShoppingPolicies';


function getSmartFallbackImage(title?: string, categoryName?: string): string {
  void title;
  void categoryName;
  return '/assets/product-placeholder.svg';
}

interface ParsedVideoSource {
  type: 'youtube' | 'tiktok' | 'direct' | 'social_link' | 'none';
  videoId?: string;
  embedUrl?: string;
  directUrl?: string;
  videoUrl?: string;
}

function parseVideoSource(url?: string | null): ParsedVideoSource {
  if (!url) return { type: 'none' };
  const trimmed = url.trim();

  // YouTube / Shorts
  const ytMatch = trimmed.match(
    /(?:youtube\.com\/(?:shorts\/|watch\?v=)|youtu\.be\/)([a-zA-Z0-9_-]{11})/,
  );
  if (ytMatch) {
    return {
      type: 'youtube',
      videoId: ytMatch[1],
      embedUrl: `https://www.youtube-nocookie.com/embed/${ytMatch[1]}?autoplay=0&rel=0&modestbranding=1`,
      directUrl: trimmed,
    };
  }

  // TikTok
  const ttMatch = trimmed.match(/tiktok\.com\/(?:@[^/]+\/video\/|v\/)?(\d+)/);
  if (ttMatch) {
    return {
      type: 'tiktok',
      videoId: ttMatch[1],
      embedUrl: `https://www.tiktok.com/embed/v2/${ttMatch[1]}`,
      directUrl: trimmed,
    };
  }

  // Direct MP4 / WebM / M3U8
  if (
    /\.(mp4|webm|m3u8)(\?|$)/i.test(trimmed) ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('/reference/')
  ) {
    return {
      type: 'direct',
      videoUrl: trimmed,
    };
  }

  return {
    type: 'social_link',
    directUrl: trimmed,
  };
}

const SCANMS_PLACEHOLDER = '/assets/product-placeholder.svg';

const META_APP_ID = String(import.meta.env.VITE_META_APP_ID || '').trim();
interface ProductVariantItem {
  id: string;
  sku: string;
  name: string;
  barcode?: string;
  weight?: number;
  attributes?: Record<string, string>;
  price: number;
  stockQuantity: number;
  isActive?: boolean;
  imageUrl?: string;
  sampleEnabled?: boolean;
  sampleAvailable?: boolean;
  sampleQuotaRemaining?: number;
}

interface LandingProduct {
  id: string;
  sku: string;
  title: string;
  categoryName: string;
  description: string;
  price: number;
  originalPrice?: number | null;
  imageUrl?: string | null;
  isActive: boolean;
  canPurchase: boolean;
  status?: string;
  stockQuantity?: number;
  soldCount?: number;
  sampleEnabled?: boolean;
  sampleAvailable?: boolean;
  sampleQuotaRemaining?: number;
  variants?: ProductVariantItem[];
}

interface LandingStore {
  id: string;
  name: string;
  slug: string;
  logoUrl?: string | null;
  isVerified: boolean;
}

interface LandingVideo {
  id: string;
  title: string;
  videoUrl: string;
  posterUrl: string | null;
  caption?: string | null;
  kol: {
    id: string | null;
    name: string;
    avatarUrl: string | null;
    isVerified: boolean;
    badgeLabel: string;
    disclosure: string;
  };
  isFeatured?: boolean;
  isReferredKol?: boolean;
  createdAt?: string;
}

interface LandingReviewItem {
  id: string;
  customerName: string;
  rating: number;
  comment: string;
  reviewImageUrl?: string | null;
  images?: string[];
  reply?: { comment: string; createdAt: string } | null;
  isVerifiedBuyer: boolean;
  createdAt: string;
}

interface LandingReviews {
  averageRating: number | null;
  totalReviews: number;
  photoReviewCount?: number;
  starDistribution: Record<number, number>;
  items: LandingReviewItem[];
}

interface LandingData {
  product: LandingProduct;
  store: LandingStore;
  images: string[];
  videos: LandingVideo[];
  reviews: LandingReviews;
  availability: {
    inStock: boolean;
    stockQuantity: number;
  };
  policies: {
    returnPolicy: string;
    warranty: string;
    shipping: string;
    genuineCommitment: string;
  };
}

function getEstimatedDeliveryWindow() {
  const start = new Date();
  start.setHours(12, 0, 0, 0);
  const end = new Date(start);
  const latest = new Date(start);
  end.setDate(end.getDate() + 2);
  latest.setDate(latest.getDate() + 5);

  const sameYear = end.getFullYear() === latest.getFullYear();
  const format = (date: Date) =>
    new Intl.DateTimeFormat('en-GB', {
      day: '2-digit',
      month: '2-digit',
      ...(sameYear ? {} : { year: 'numeric' as const }),
    }).format(date);

  return `${format(end)} – ${format(latest)}`;
}

function resolveProductVariants(product: LandingProduct, productImages: string[] = []): ProductVariantItem[] {
  const productImage = [product.imageUrl, ...productImages]
    .find((image) => image?.trim() && image.trim() !== SCANMS_PLACEHOLDER);
  return (product.variants || [])
    .filter((variant) => variant.isActive !== false)
    .map((variant) => ({
      ...variant,
      imageUrl: variant.imageUrl?.trim() || productImage?.trim() || SCANMS_PLACEHOLDER,
    }));
}

function trackAnalytics(eventName: 'page_view' | 'video_start' | 'video_progress' | 'video_complete' | 'cta_click' | 'add_to_cart' | 'checkout_start' | 'order_complete', payload?: Record<string, any>) {
  if (typeof window === 'undefined') return;
  if (window.localStorage.getItem('scanms_analytics_consent') !== 'granted') return;
  const eventId =
    typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
          const value = crypto.getRandomValues(new Uint8Array(1))[0] & 15;
          return (char === 'x' ? value : (value & 3) | 8).toString(16);
        });
  const eventData = {
    event: eventName,
    timestamp: new Date().toISOString(),
    ...payload,
  };
  window.dispatchEvent(
    new CustomEvent('scanms_analytics', { detail: eventData }),
  );
  if (import.meta.env.DEV) {
    console.debug('[SCANMS Analytics Event]:', eventName, eventData);
  }

  api
    .post('/public/products/analytics/events', {
      eventId,
      event: eventName,
      productId: payload?.productId,
      storeId: payload?.storeId,
      metadata: payload,
    })
    .catch(() => {

    });
}

export default function ProductDetailPage() {
  const navigate = useNavigate();
  const { openChat } = useScanmsChat();
  const currentUser = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || 'null');
    } catch {
      return null;
    }
  })();
  const isKolUser = currentUser?.role === 'COLLABORATOR';
  const sampleCooperations = useStoreCooperations(currentUser?.id, isKolUser);
  const [sampleEligibility, setSampleEligibility] = useState<any>(null);
  const [sampleRequestStatus, setSampleRequestStatus] = useState<any>(null);
  const [loadingSampleStatus, setLoadingSampleStatus] = useState(false);

  // ────── REALTIME STOCK STATE ──────
  const [stockSnapshot, setStockSnapshot] = useState<{
    stockQuantity: number;
    variants: Array<{ id: string; stockQuantity: number; isActive: boolean }>;
  } | null>(null);

  const handleOpenChat = () => {
    if (!data?.store?.id || !data.product) {
      toast.error('Chưa tải được thông tin gian hàng. Vui lòng thử lại.');
      return;
    }

    const storeObj = {
      id: data.store.id,
      name: data.store.name,
      logoUrl: data.store.logoUrl || undefined,
      isVerified: Boolean(data.store.isVerified),
    };
    const productPrice = Number(selectedVariant?.price ?? data.product.price ?? 0);
    const productObj = {
      id: data.product.id,
      title: data.product.title,
      price: productPrice,
      originalPrice: data.product.originalPrice ? Number(data.product.originalPrice) : undefined,
      imageUrl: selectedVariant?.imageUrl || data.images?.[0] || data.product.imageUrl || undefined,
      soldCount: data.product.soldCount ?? 0,
    };

    openChat(storeObj, productObj);
  };

  const handleRequestSample = () => {
    if (!currentUser) {
      toast.info('Đăng nhập bằng tài khoản CTV để đăng ký nhận sản phẩm mẫu.');
      navigate(`/login?redirect=${encodeURIComponent(`${location.pathname}${location.search}${location.hash}`)}`);
      return;
    }
    if (!isKolUser) {
      toast.info('Chức năng nhận sản phẩm mẫu dành cho cộng tác viên (CTV).');
      return;
    }
    if (!data?.product || !data.store?.id) {
      toast.error('Không tìm thấy thông tin sản phẩm hoặc cửa hàng.');
      return;
    }
    if (!sampleFeatureEnabled || !sampleQuotaAvailable) {
      toast.info('Cửa hàng hiện chưa nhận đăng ký mẫu hoặc đã cấp hết hạn mức cho sản phẩm này.');
      return;
    }
    if (sampleEligibility && !sampleEligibility.canRequest) {
      toast.info(sampleEligibility.blockReason || 'Hãy hoàn tất điều kiện CTV trước khi xin mẫu.');
      navigate('/collaborator/profile?tab=kyc');
      return;
    }
    if (sampleRequestStatus?.status === 'COMPLETED') {
      toast.info('Bạn đã từng nhận sản phẩm mẫu này và hoàn tất video đánh giá. Mỗi CTV chỉ được tài trợ 1 suất mẫu cho mỗi dòng sản phẩm.');
      return;
    }
    if (sampleRequestStatus && !['REJECTED', 'CANCELLED'].includes(sampleRequestStatus.status)) {
      toast.info(`Yêu cầu mẫu này đang ở trạng thái: ${sampleRequestStatus.statusLabel || sampleRequestStatus.status}.`);
      navigate('/collaborator/collaboration?tab=samples');
      return;
    }
    if (!samplePartnerApproved) {
      toast.info(sampleCooperationHint);
      return;
    }
    const query = new URLSearchParams({
      tab: 'products',
      storeId: data.store.id,
      sampleRequest: '1',
      productId: data.product.id,
      productTitle: data.product.title,
      productImage: data.images?.[0] || data.product.imageUrl || '',
      productPrice: String(data.product.price || 0),
      productSku: data.product.sku || '',
      productVariantId:
        selectedVariantIsReal && selectedVariant ? selectedVariant.id : '',
    });
    navigate(`/collaborator/collaboration?${query.toString()}`);
  };

  const handleProposeCollaboration = () => {
    if (!currentUser) {
      toast.info('Vui lòng đăng nhập tài khoản CTV để gửi đề xuất hợp tác.');
      navigate(`/login?redirect=${encodeURIComponent(`${location.pathname}${location.search}${location.hash}`)}`);
      return;
    }
    if (!isKolUser) {
      toast.info('Chức năng đề xuất hợp tác dành cho cộng tác viên (CTV).');
      return;
    }
    if (!data?.store?.id) {
      toast.error('Không tìm thấy thông tin nhãn hàng.');
      return;
    }
    navigate(`/collaborator/collaboration?storeId=${data.store.id}&tab=messages`);
  };

  const { slug } = useParams<{ slug: string }>();
  const { addItem } = useCart();
  const [analyticsConsent, setAnalyticsConsent] = useState<string | null>(() =>
    typeof window === 'undefined'
      ? null
      : window.localStorage.getItem('scanms_analytics_consent'),
  );


  const [data, setData] = useState<LandingData | null>(null);
  const samplePartnerApproved = sampleCooperations.data.some(
    (relation) => relation.storeId === data?.store?.id && relation.status === 'APPROVED',
  );
  const sampleCooperationHint = sampleCooperations.isPending
    ? 'Đang kiểm tra trạng thái hợp tác…'
    : sampleCooperations.isError
      ? 'Chưa kiểm tra được trạng thái hợp tác. Vui lòng tải lại.'
      : 'Cần được cửa hàng duyệt hợp tác trước khi xin mẫu.';
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);


  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [hoveredImage, setHoveredImage] = useState<string | null>(null);
  const [reportProductId, setReportProductId] = useState<string | null>(null);

  const [selectedVariant, setSelectedVariant] = useState<ProductVariantItem | null>(null);
  const [selectedTier1, setSelectedTier1] = useState<string | null>(null);
  const [selectedTier2, setSelectedTier2] = useState<string | null>(null);
  const [variantSelectionRequired, setVariantSelectionRequired] = useState(false);
  const variantOptionsRef = useRef<HTMLDivElement | null>(null);

  const [quantity, setQuantity] = useState<number>(1);


  const [activeVideoIndex, setActiveVideoIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [showCaptions, setShowCaptions] = useState<boolean>(true);
  const [videoStarted, setVideoStarted] = useState<boolean>(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);


  const [couponCode, setCouponCode] = useState('');
  const [couponLoading, setCouponLoading] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState<{
    contextKey: string;
    code: string;
    discountAmount: number;
    description?: string;
  } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [showCreatorInput, setShowCreatorInput] = useState(false);
  const couponRequest = useRef(0);
  const couponContextKey = `${data?.product?.id ?? ''}|${selectedVariant?.id ?? ''}|${quantity}|${selectedVariant?.price ?? data?.product?.price ?? 0}`;
  const couponContextRef = useRef(couponContextKey);
  couponContextRef.current = couponContextKey;
  useEffect(() => { setAppliedCoupon(null); setCouponError(null); }, [couponContextKey]);

  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const targetReviewParam = searchParams.get('review') || undefined;
  const isCheckoutParam = searchParams.get('checkout') === '1' || searchParams.get('checkout') === 'true';
  const isCheckoutOpen = isCheckoutParam;
  const [isWishlisted, setIsWishlisted] = useState(false);
  const estimatedDeliveryWindow = getEstimatedDeliveryWindow();

  useEffect(() => {
    if (isCheckoutParam && data?.product && resolveProductVariants(data.product).length > 0 && !selectedVariant) {
      setVariantSelectionRequired(true);
      setSearchParams(prev => { const next = new URLSearchParams(prev); next.delete('checkout'); return next; }, { replace: true });
      variantOptionsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      variantOptionsRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true });
      return;
    }
  }, [isCheckoutParam, data?.product, selectedVariant, setSearchParams]);

  const handleBuyNow = (source?: string) => {
    if (requestVariantSelection()) return;
    if (data?.product) {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('checkout', '1');
          return next;
        },
        { replace: true },
      );
      trackAnalytics('cta_click', {
        productId: data.product.id,
        variantId: selectedVariant?.id,
        source: source || 'buy_now_btn',
      });
    }
  };

  const handleCloseCheckout = () => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('checkout');
        return next;
      },
      { replace: true },
    );
  };

  useEffect(() => {
    if (data?.product?.id) {
      const u = authService.getCurrentUser();
      if (u?.role === 'CUSTOMER') {
        customerService
          .getWishlist()
          .then((items) => {
            if (Array.isArray(items)) {
              setIsWishlisted(items.some((it) => it.product?.id === data.product.id));
            }
          })
          .catch(() => {});
      }
    }
  }, [data?.product?.id]);

  const handleToggleWishlist = async () => {
    const u = authService.getCurrentUser();
    if (!u) {
      toast.error('Vui lòng đăng nhập tài khoản Khách hàng để lưu sản phẩm yêu thích!');
      navigate(`/login?role=CUSTOMER&redirect=${encodeURIComponent(`${location.pathname}${location.search}${location.hash}`)}`);
      return;
    }
    if (u.role !== 'CUSTOMER') {
      toast.error('Chức năng Yêu thích sản phẩm chỉ áp dụng cho tài khoản Khách mua hàng.');
      return;
    }
    if (!data?.product?.id) return;
    try {
      const res = await customerService.toggleWishlist(data.product.id);
      setIsWishlisted(res.wishlisted);
      if (res.wishlisted) {
        toast.success('Đã lưu sản phẩm vào danh sách yêu thích!');
      } else {
        toast.info('Đã bỏ lưu sản phẩm');
      }
    } catch {
      toast.error('Không thể cập nhật danh sách yêu thích. Vui lòng thử lại sau.');
    }
  };

  const getShareUrls = () => {
    const identifier = data?.product?.sku || data?.product?.id || slug || '';
    const productUrl = publicWebsiteUrl(window.location.pathname);
    const apiBase = String(api.defaults.baseURL || '/api').replace(/\/+$/, '');
    const previewUrl = new URL(
      `${apiBase}/public/products/${encodeURIComponent(identifier)}/seo`,
      window.location.origin,
    ).toString();
    return { productUrl, previewUrl: publicShareUrl(previewUrl) };
  };

  const copyShareUrl = async (url: string) => {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      return;
    }

    const input = document.createElement('textarea');
    input.value = url;
    input.setAttribute('readonly', '');
    input.style.position = 'fixed';
    input.style.opacity = '0';
    document.body.appendChild(input);
    input.select();
    const copied = document.execCommand('copy');
    input.remove();
    if (!copied) throw new Error('Trình duyệt không cho phép sao chép liên kết.');
  };

  const openShareWindow = (url: string, name: string) => {
    const popup = window.open(url, name, 'popup,width=640,height=720');
    popup?.focus();
    return Boolean(popup);
  };

  const handleFacebookShare = async () => {
    const { previewUrl } = getShareUrls();
    const dialogUrl = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(previewUrl)}`;
    if (openShareWindow(dialogUrl, 'scanms-facebook-share')) {
      toast.info('Đã mở hộp thoại chia sẻ Facebook.');
      return;
    }
    try {
      await copyShareUrl(previewUrl);
      toast.info('Trình duyệt đã chặn cửa sổ chia sẻ. Liên kết sản phẩm đã được sao chép.');
    } catch {
      toast.error('Không mở được Facebook và không thể sao chép liên kết.');
    }
  };

  const handleMessengerShare = async () => {
    const { productUrl, previewUrl } = getShareUrls();
    if (META_APP_ID) {
      const dialog = new URL('https://www.facebook.com/dialog/send');
      dialog.search = new URLSearchParams({
        app_id: META_APP_ID,
        link: previewUrl,
        redirect_uri: productUrl,
      }).toString();
      if (openShareWindow(dialog.toString(), 'scanms-messenger-share')) {
        toast.info('Đã mở hộp thoại Messenger.');
        return;
      }
    }

    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: data?.product?.title || 'Sản phẩm SCANMS',
          text: `Xem sản phẩm ${data?.product?.title || 'này'} trên SCANMS`,
          url: previewUrl,
        });
        toast.info('Đã mở bảng chia sẻ của thiết bị. Hãy chọn Messenger.');
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }

    if (!META_APP_ID) window.open('https://www.facebook.com/messages/', '_blank', 'noopener,noreferrer');
    try {
      await copyShareUrl(previewUrl);
      toast.info(
        META_APP_ID
          ? 'Liên kết đã sao chép. Cửa sổ Messenger bị chặn; hãy dán liên kết vào cuộc trò chuyện.'
          : 'Liên kết đã sao chép. Hãy dán vào Messenger; cấu hình Meta App ID để mở hộp thoại gửi trực tiếp.',
      );
    } catch {
      toast.error('Không thể sao chép liên kết sản phẩm.');
    }
  };

  useEffect(() => {
    async function loadLanding() {
      if (!slug) {
        setError('Không tìm thấy đường dẫn sản phẩm hợp lệ');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const res = await api.get(
          `/public/products/${encodeURIComponent(slug)}/landing`,
          { params: { review: targetReviewParam } },
        );

        const landingPayload = res?.data?.product
          ? res.data
          : res?.data?.data || res?.data;

        if (
          landingPayload &&
          landingPayload.product &&
          landingPayload.product.id
        ) {



          let localApprovedVideos: LandingVideo[] = [];
          try {
            const parsed = JSON.parse(
              window.localStorage.getItem('scanms_kol_video_submissions') || '[]',
            );
            const aliases = new Set([
              landingPayload.product.id,
              landingPayload.product.sku,
              slug,
              ...(landingPayload.product.sku === 'SR-VTC-15' ? ['SKIN-C15'] : []),
            ]);
            localApprovedVideos = (Array.isArray(parsed) ? parsed : [])
              .filter(
                (video: any) =>
                  aliases.has(video.productId) &&
                  (video.status === 'APPROVED' || video.isApproved === true),
              )
              .map((video: any) => ({
                id: video.id,
                title: video.title || 'Video đánh giá từ CTV',
                videoUrl: video.videoUrl?.startsWith('./assets/')
                  ? `/reference/${video.videoUrl.slice(2)}`
                  : video.videoUrl,
                posterUrl: video.image?.startsWith('./assets/')
                  ? `/reference/${video.image.slice(2)}`
                  : video.image || null,
                caption: video.caption || null,
                kol: {
                  id: null,
                  name: video.collaborator?.fullName || 'Trần Văn Nhật',
                  avatarUrl: null,
                  isVerified: true,
                  badgeLabel: 'CTV đã xác minh',
                  disclosure: 'Nội dung có liên kết tiếp thị',
                },
                isFeatured: Boolean(video.isFeatured),
                isReferredKol: false,
                createdAt: video.createdAt || new Date().toISOString(),
              }));
          } catch {
            localApprovedVideos = [];
          }

          const mergedVideos = [...localApprovedVideos];
          (landingPayload.videos || []).forEach((video: LandingVideo) => {
            if (!mergedVideos.some((item) => item.id === video.id)) mergedVideos.push(video);
          });
          mergedVideos.sort((a, b) => Number(Boolean(b.isFeatured)) - Number(Boolean(a.isFeatured)));

          setSelectedVariant(null);
          setSelectedTier1(null);
          setSelectedTier2(null);
          setVariantSelectionRequired(false);
          setQuantity(1);
          setSelectedImageIndex(0);
          setHoveredImage(null);
          setSelectedImage('');

          setData({ ...landingPayload, videos: mergedVideos });
          return;
        }


        throw new Error(
          'Dữ liệu sản phẩm trả về từ máy chủ không hợp lệ hoặc thiếu trường bắt buộc.',
        );
      } catch (err: any) {
        console.error('Lỗi khi tải Landing Page:', err);
        const errMsg =
          err?.response?.data?.message ||
          'Sản phẩm không tồn tại, đã tạm ngừng hoặc cửa hàng đối tác đang bảo trì.';
        setError(Array.isArray(errMsg) ? errMsg.join(', ') : errMsg);
      } finally {
        setLoading(false);
      }
    }

    loadLanding();
  }, [slug,targetReviewParam]);

  useEffect(() => {
    let active = true;
    if (!isKolUser || !data?.product?.id) {
      setSampleEligibility(null);
      setSampleRequestStatus(null);
      setLoadingSampleStatus(false);
      return;
    }
    setLoadingSampleStatus(true);
    Promise.all([
      api.get('/sample-requests/my/eligibility', { headers: { 'x-skip-cache': 'true' } }).catch(() => null),
      api.get('/sample-requests/my', { headers: { 'x-skip-cache': 'true' } }).catch(() => []),
    ]).then(([eligibility, requests]: [any, any]) => {
      if (!active) return;
      setSampleEligibility(eligibility?.data || eligibility);
      const requestList = Array.isArray(requests) ? requests : requests?.data || [];
      const currentRequest = requestList.find((request: any) =>
        request.productId === data.product.id &&
        !['REJECTED', 'CANCELLED', 'COMPLETED'].includes(request.status),
      );
      setSampleRequestStatus(currentRequest || null);
    }).finally(() => {
      if (active) setLoadingSampleStatus(false);
    });
    return () => { active = false; };
  }, [data?.product?.id, isKolUser]);

  // ────── REALTIME STOCK POLLING (mỗi 30 giây) ──────
  useEffect(() => {
    if (!data?.product?.id) return;
    setStockSnapshot(null);
    let disposed = false;
    let fetching = false;
    const productIdOrSku = data.product.id;

    const fetchStock = async () => {
      if (document.hidden || fetching) return;
      fetching = true;
      try {
        const res = await api.get(`/public/products/${encodeURIComponent(productIdOrSku)}/stock`, { headers: { 'x-skip-cache': 'true' } });
        const d = res?.data ?? res;
        if (!disposed && typeof d?.stockQuantity === 'number' && Array.isArray(d.variants)) {
          setStockSnapshot({ stockQuantity: d.stockQuantity, variants: d.variants });
        }
      } catch {
        // bỏ qua lỗi polling — không ảnh hưởng UX
      } finally {
        fetching = false;
      }
    };

    const interval = setInterval(fetchStock, 30_000);
    return () => { disposed = true; clearInterval(interval); };
  }, [data?.product?.id, data?.product?.sku]);

  useEffect(() => {
    if (!data) return;

    trackAnalytics('page_view', {
      productId: data.product.id,
      sku: data.product.sku,
      storeId: data.store.id,
      storeName: data.store.name,
    });

    const prevTitle = document.title;
    document.title = `${data.product.title} - ${data.store.name} | Hệ thống SCANMS`;


    let canonicalLink = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.setAttribute('rel', 'canonical');
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.setAttribute('href', publicWebsiteUrl(window.location.pathname));

    let metaDesc = document.querySelector('meta[name="description"]');
    if (!metaDesc) {
      metaDesc = document.createElement('meta');
      metaDesc.setAttribute('name', 'description');
      document.head.appendChild(metaDesc);
    }
    metaDesc.setAttribute(
      'content',
      data.product.description || data.product.title,
    );

    const setOg = (property: string, content: string) => {
      let el = document.querySelector(`meta[property="${property}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute('property', property);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    setOg('og:title', `${data.product.title} - ${data.store.name}`);
    setOg('og:description', data.product.description || data.product.title);
    setOg('og:image', data.product.imageUrl || '');
    setOg('og:type', 'product');
    setOg('og:url', publicShareUrl(window.location.href));


    const setTwitter = (name: string, content: string) => {
      let el = document.querySelector(`meta[name="${name}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute('name', name);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    setTwitter('twitter:card', 'summary_large_image');
    setTwitter('twitter:title', `${data.product.title} - ${data.store.name}`);
    setTwitter('twitter:description', data.product.description || data.product.title);
    setTwitter('twitter:image', data.product.imageUrl || '');


    const scriptId = 'scanms-product-jsonld';
    let script = document.getElementById(scriptId) as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement('script');
      script.id = scriptId;
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }

    const jsonLd = {
      '@context': 'https://schema.org/',
      '@type': 'Product',
      name: data.product.title,
      image:
        data.images && data.images.length > 0
          ? data.images
          : [data.product.imageUrl || ''],
      description: data.product.description,
      sku: data.product.sku,
      brand: {
        '@type': 'Brand',
        name: data.store.name,
      },
      offers: {
        '@type': 'Offer',
        url: publicShareUrl(window.location.href),
        priceCurrency: 'VND',
        price: data.product.price,
        availability: data.availability.inStock
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
        seller: {
          '@type': 'Organization',
          name: data.store.name,
        },
      },
      ...(data.reviews.totalReviews > 0 && data.reviews.averageRating
        ? {
            aggregateRating: {
              '@type': 'AggregateRating',
              ratingValue: data.reviews.averageRating,
              reviewCount: data.reviews.totalReviews,
            },
          }
        : {}),
    };
    script.textContent = JSON.stringify(jsonLd);

    return () => {
      document.title = prevTitle;
      const el = document.getElementById(scriptId);
      if (el) el.remove();
    };
  }, [data, analyticsConsent]);


  const togglePlay = () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
      setIsPlaying(false);
    } else {
      videoRef.current
        .play()
        .then(() => {
          setIsPlaying(true);
          if (!videoStarted && data?.videos[activeVideoIndex]) {
            setVideoStarted(true);
            trackAnalytics('video_start', {
              videoId: data.videos[activeVideoIndex].id,
              kolName: data.videos[activeVideoIndex].kol.name,
            });
          }
        })
        .catch(() => setIsPlaying(false));
    }
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    videoRef.current.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const handleFullscreen = () => {
    if (!videoRef.current) return;
    if (videoRef.current.requestFullscreen) {
      videoRef.current.requestFullscreen();
    }
  };

  const cycleSpeed = () => {
    const speeds = [0.75, 1, 1.25, 1.5, 2];
    const nextIdx = (speeds.indexOf(playbackSpeed) + 1) % speeds.length;
    const nextSpeed = speeds[nextIdx];
    setPlaybackSpeed(nextSpeed);
    if (videoRef.current) {
      videoRef.current.playbackRate = nextSpeed;
    }
  };


  const applyCouponCode = async (rawCode: string): Promise<boolean> => {
    if (!rawCode.trim() || !data) return false;
    if (requestVariantSelection()) {
      setCouponError('Vui lòng chọn phân loại trước khi áp dụng mã ưu đãi.');
      return false;
    }
    const requestId = ++couponRequest.current;
    const requestContext = couponContextRef.current;
    setCouponLoading(true);
    setCouponError(null);

    try {
      const codeUpper = rawCode.trim().toUpperCase();
      setCouponCode(codeUpper);
      const res: any = await api.post('/coupons/validate', {
        code: codeUpper,
        storeId: data.store.id,
        items: [
          {
            productId: data.product.id,
            variantId: selectedVariantIsReal ? selectedVariant?.id : undefined,
            quantity: quantity,
          },
        ],
      });

      const couponRes = res?.data?.data || res?.data || {};
      if (couponContextRef.current !== requestContext || requestId !== couponRequest.current) return false;
      const discount = Number(
        couponRes.discountAmount || couponRes.totalDiscount || 0,
      );

      if (discount > 0) {
        setAppliedCoupon({
          contextKey: requestContext,
          code: codeUpper,
          discountAmount: discount,
          description:
            couponRes.description ||
            `Mã ${codeUpper} đã được áp dụng thành công!`,
        });
        setCouponError(null);
        return true;
      } else {

        setCouponError(
          'Mã ưu đãi hợp lệ nhưng mức giảm giá bằng 0 hoặc không đủ điều kiện áp dụng.',
        );
        setAppliedCoupon(null);
        return false;
      }
    } catch (err: any) {
      if (couponContextRef.current !== requestContext || requestId !== couponRequest.current) return false;
      const msg =
        err?.response?.data?.message ||
        'Mã giảm giá không tồn tại, đã hết hạn hoặc chưa đạt giá trị đơn tối thiểu.';
      setCouponError(Array.isArray(msg) ? msg.join(', ') : msg);
      setAppliedCoupon(null);
      return false;
    } finally {
      if (requestId === couponRequest.current) setCouponLoading(false);
    }
  };

  // Never retain a discount calculated for another product, variant or quantity.
  useEffect(() => {
    couponRequest.current++;
    setAppliedCoupon(null);
    setCouponLoading(false);
    setCouponError(null);
  }, [data?.product?.id, selectedVariant?.id, quantity]);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    await applyCouponCode(couponCode);
  };


  const activeVariants = data?.product ? resolveProductVariants(data.product, data.images || []).map(variant => {
    if (!stockSnapshot) return variant;
    const live = stockSnapshot.variants.find(item => item.id === variant.id);
    return { ...variant, stockQuantity: live?.isActive ? Math.max(0, live.stockQuantity) : 0 };
  }) : [];

  const isTwoTier = useMemo(() => {
    if (activeVariants.length <= 1) return false;
    return activeVariants.some(
      (v) => v.name.includes(',') || Boolean((v.attributes as any)?.color && (v.attributes as any)?.size)
    );
  }, [activeVariants]);

  const twoTierData = useMemo(() => {
    if (!isTwoTier || activeVariants.length === 0) return null;

    const tier1Map = new Map<string, { label: string; imageUrl?: string }>();
    const tier2Set = new Set<string>();

    activeVariants.forEach((v) => {
      let t1 = (v.attributes as any)?.color || (v.attributes as any)?.tier1;
      let t2 = (v.attributes as any)?.size || (v.attributes as any)?.tier2;

      if (!t1 || !t2) {
        if (v.name.includes(',')) {
          const parts = v.name.split(',').map((s) => s.trim());
          t1 = t1 || parts[0];
          t2 = t2 || parts[1];
        }
      }

      if (t1) {
        if (!tier1Map.has(t1)) {
          tier1Map.set(t1, { label: t1, imageUrl: v.imageUrl || undefined });
        } else if (v.imageUrl && !tier1Map.get(t1)?.imageUrl) {
          tier1Map.set(t1, { label: t1, imageUrl: v.imageUrl });
        }
      }
      if (t2) {
        tier2Set.add(t2);
      }
    });

    const tier1List = Array.from(tier1Map.values());
    const tier2List = Array.from(tier2Set);
    if (tier1List.length === 0 || tier2List.length === 0) return null;

    const cat = (data?.product?.categoryName || '').toLowerCase();
    let g1Title = 'Màu sắc';
    let g2Title = 'Kích cỡ (Size)';
    if (cat.includes('mỹ phẩm') || cat.includes('skincare')) {
      g1Title = 'Mùi hương / Dòng';
      g2Title = 'Dung tích';
    } else if (cat.includes('thực phẩm') || cat.includes('dinh dưỡng') || cat.includes('sức khỏe')) {
      g1Title = 'Hương vị';
      g2Title = 'Quy cách';
    } else if (cat.includes('thiết bị') || cat.includes('gia dụng') || cat.includes('điện tử')) {
      g1Title = 'Phiên bản / Màu sắc';
      g2Title = 'Dung tích / Công suất';
    }

    return {
      g1Title,
      g2Title,
      tier1List,
      tier2List,
    };
  }, [isTwoTier, activeVariants, data?.product?.categoryName]);

  const handleSelectTier1 = (t1Val: string) => {
    setSelectedTier1(t1Val);
    const matchedWithImage = activeVariants.find((v) => {
      const vT1 = (v.attributes as any)?.color || (v.name.includes(',') ? v.name.split(',')[0].trim() : v.name);
      return vT1 === t1Val && v.imageUrl;
    });
    let preview = matchedWithImage;
    if (selectedTier2) {
      const match = activeVariants.find((v) => {
        const vT1 = (v.attributes as any)?.color || (v.name.includes(',') ? v.name.split(',')[0].trim() : v.name);
        const vT2 = (v.attributes as any)?.size || (v.name.includes(',') ? v.name.split(',')[1].trim() : '');
        return vT1 === t1Val && vT2 === selectedTier2;
      });
      if (match) {
        setSelectedVariant(match);
        setVariantSelectionRequired(false);
        preview = match;
      } else {
        setSelectedVariant(null);
      }
    }
    if (preview?.imageUrl) {
      setHoveredImage(null);
      setSelectedImage(preview.imageUrl);
      const gIdx = (data?.images || []).indexOf(preview.imageUrl);
      if (gIdx >= 0) setSelectedImageIndex(gIdx);
    }
  };

  const tier1ForSize = selectedTier1 ?? (twoTierData?.tier1List.length === 1 ? twoTierData.tier1List[0].label : null);
  const findAvailableSizeVariant = (size: string) => activeVariants.find((variant) => {
    const attributes = variant.attributes as Record<string, string> | undefined;
    const [nameTier1, nameTier2] = variant.name.split(',').map(part => part.trim());
    const variantTier1 = attributes?.color || attributes?.tier1 || nameTier1;
    const variantTier2 = attributes?.size || attributes?.tier2 || nameTier2;
    return variantTier2 === size && (!tier1ForSize || variantTier1 === tier1ForSize) && variant.stockQuantity > 0;
  });

  const handleSelectTier2 = (t2Val: string) => {
    setSelectedTier2(t2Val);

    if (tier1ForSize) {
      const match = findAvailableSizeVariant(t2Val);
      if (match) {
        setSelectedTier1(tier1ForSize);
        setSelectedVariant(match);
        setVariantSelectionRequired(false);
        if (match.imageUrl) {
          setHoveredImage(null);
          setSelectedImage(match.imageUrl);
          const gIdx = (data?.images || []).indexOf(match.imageUrl);
          if (gIdx >= 0) setSelectedImageIndex(gIdx);
        }
      } else {
        setSelectedVariant(null);
      }
    }
  };

  useEffect(() => {
    if (selectedVariant && isTwoTier) {
      const vT1 = (selectedVariant.attributes as any)?.color || (selectedVariant.name.includes(',') ? selectedVariant.name.split(',')[0].trim() : '');
      const vT2 = (selectedVariant.attributes as any)?.size || (selectedVariant.name.includes(',') ? selectedVariant.name.split(',')[1].trim() : '');
      if (vT1 && vT1 !== selectedTier1) setSelectedTier1(vT1);
      if (vT2 && vT2 !== selectedTier2) setSelectedTier2(vT2);
    }
  }, [selectedVariant, isTwoTier]);
  const currentPrice =
    selectedVariant?.price !== undefined && selectedVariant?.price !== null
      ? Number(selectedVariant.price)
      : data?.product?.price || 0;
  const currentStock =
    selectedVariant
      ? activeVariants.find(variant => variant.id === selectedVariant.id)?.stockQuantity ?? 0
      : stockSnapshot?.stockQuantity ?? data?.availability?.stockQuantity ?? 0;
  const needsVariantChoice = activeVariants.length > 0 && !selectedVariant;
  const purchaseInStock = needsVariantChoice
    ? activeVariants.some(variant => variant.stockQuantity > 0)
    : currentStock > 0;
  const availableVariantPrices = activeVariants.filter(variant => variant.stockQuantity > 0)
    .map(variant => Number(variant.price ?? currentPrice)).filter(price => Number.isFinite(price) && price >= 0);
  const summaryPrice = needsVariantChoice && availableVariantPrices.length ? Math.min(...availableVariantPrices) : currentPrice;
  useEffect(() => {
    setQuantity(value => currentStock > 0 ? Math.min(value, currentStock) : 1);
  }, [currentStock]);
  const currentSku = selectedVariant?.sku || data?.product?.sku || '';
  const packageWeight = Number((selectedVariant?.attributes as any)?.packageWeight ?? (selectedVariant as any)?.packageWeight ?? selectedVariant?.weight ?? (data?.product as any)?.packageWeight);
  const hasPackageWeight = Number.isFinite(packageWeight) && packageWeight > 0;
  const selectedVariantIsReal = Boolean(
    selectedVariant && data?.product?.variants?.some((variant) => variant.id === selectedVariant.id),
  );
  const sampleFeatureEnabled = selectedVariantIsReal
    ? selectedVariant?.sampleEnabled === true
    : data?.product?.sampleEnabled === true;
  const sampleQuotaAvailable = selectedVariantIsReal
    ? selectedVariant?.sampleAvailable === true
    : data?.product?.sampleAvailable === true;

  const unitPrice = currentPrice;
  const safeQuantity = Number(quantity) || 1;
  const subtotal = unitPrice * safeQuantity;
  const verifiedCoupon = appliedCoupon?.contextKey === couponContextKey ? appliedCoupon : null;
  const discountAmount = verifiedCoupon ? Math.min(subtotal, verifiedCoupon.discountAmount) : 0;
  const finalTotal = Math.max(0, subtotal - discountAmount);
  const requestVariantSelection = () => {
    if (activeVariants.length === 0 || selectedVariant) {
      setVariantSelectionRequired(false);
      return false;
    }
    setVariantSelectionRequired(true);
    variantOptionsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    variantOptionsRef.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true });
    return true;
  };
  const handleAddProductToCart = () => {
    if (requestVariantSelection()) return;
    if (!data?.product || !data.store) return;
    addItem({
      product: {
        id: data.product.id,
        title: data.product.title,
        sku: currentSku || data.product.sku,
        price: unitPrice,
        originalPrice: data.product.originalPrice ?? undefined,
        imageUrl: selectedVariant
          ? data.product.imageUrl || gallery[0] || undefined
          : displayImage || gallery[0] || data.product.imageUrl || undefined,
        stockQuantity: currentStock,
        variants: activeVariants,
        isActive: data.product.isActive,
      },
      store: {
        id: data.store.id,
        name: data.store.name,
        slug: data.store.slug,
        policyReturn: policies?.returnPolicy,
        policyWarranty: policies?.warranty,
        policyShipping: policies?.shipping,
      },
      variantId: selectedVariant?.id,
      quantity: safeQuantity,
      openCartAfterAdd: false,
    });
    toast.success('Đã thêm sản phẩm vào giỏ hàng thành công!');
    trackAnalytics('add_to_cart', { productId: data.product.id, variantId: selectedVariant?.id, quantity });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-12 h-12 border-4 border-[#C59B58] border-t-transparent rounded-full animate-spin mb-4" />
        <h2 className="text-lg font-bold text-[#1A1612]">
          Đang tải sản phẩm & video đánh giá...
        </h2>
        <p className="text-sm text-[#7D715E] mt-1">
          Kết nối hệ thống tiếp thị liên kết SCANMS
        </p>
      </div>
    );
  }


  if (error || !data) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex flex-col items-center justify-center p-6 text-center">
        <div className="w-16 h-16 rounded-full bg-[#F3EFE6] border border-[#EAE4D7] flex items-center justify-center text-[#DC2626] mb-4">
          <AlertCircle className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-bold text-[#1A1612] mb-2">
          Không tìm thấy sản phẩm
        </h1>
        <p className="text-sm text-[#7D715E] max-w-md mb-6 leading-relaxed">
          {error ||
            'Sản phẩm này có thể đã bị gỡ, hết hạn hoặc gian hàng tạm đóng. Tuyệt đối không hiển thị sai sản phẩm theo quy chuẩn hệ thống SCANMS.'}
        </p>
        <div className="flex gap-3">
          <button
            onClick={() => window.location.reload()}
            className="px-5 py-2.5 rounded-xl border border-[#EAE4D7] bg-white text-sm font-semibold text-[#1A1612] hover:bg-[#F3EFE6] transition-colors"
          >
            Thử lại
          </button>
          <Link
            to="/marketplace"
            className="px-5 py-2.5 rounded-xl bg-[#C59B58] text-[#231D15] text-sm font-bold hover:bg-[#B88E4F] transition shadow-xs cursor-pointer"
          >
            Về Chợ Tiếp Thị
          </Link>
        </div>
      </div>
    );
  }

  const { product, store, images, videos, reviews, policies } =
    data;
  const description = product.description
    ?.replace(/<\/(p|div|h[1-6]|li|tr)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const batteryCapacity = description?.match(/\bpin\b[^.\n\d]{0,36}(\d[\d.,]*\s*mAh)\b/i)?.[1];
  const highlights = [
    description?.match(/\b\d+\s+chế độ kết nối/iu)?.[0],
    batteryCapacity && `Pin ${batteryCapacity}`,
    /\bhotswap\b/i.test(`${product.title} ${description ?? ''}`) ? 'Hỗ trợ hotswap' : null,
  ].filter((highlight): highlight is string => Boolean(highlight));
  const activeVideo =
    videos && videos.length > 0 ? videos[activeVideoIndex] : null;
  const fallbackImg = getSmartFallbackImage(product.title, product.categoryName);
  const candidateImages = [
    ...(images || []),
    product.imageUrl,
    ...activeVariants.flatMap((v) => variantGalleryImages(v)),
  ].filter((img): img is string => Boolean(img && img.trim() && !img.includes('data:image/svg+xml')));

  const gallery = Array.from(new Set(candidateImages.filter((image) => image !== SCANMS_PLACEHOLDER)));
  if (gallery.length === 0) {
    gallery.push(fallbackImg);
  }

  const displayImage = hoveredImage || selectedImage || (gallery[selectedImageIndex] || fallbackImg);
  const hasTwoVariants = activeVariants.length === 2;

  return (
    <div className="min-h-screen bg-[#FAF8F5] text-[#1A1612] font-sans pb-28 selection:bg-[#EAE4D7]">
      <PublicHeader />

      <main className="max-w-6xl mx-auto px-4 pt-2.5 sm:pt-3">

        <ProductBreadcrumbs title={product.title} category={product.categoryName} />

        <div className="bg-white rounded-2xl border border-[#EAE4D7] shadow-xs overflow-hidden grid grid-cols-1 lg:grid-cols-12 gap-0 p-3.5 sm:p-4">

          <div className="lg:col-span-5 space-y-3 pr-0 lg:pr-4 border-b lg:border-b-0 lg:border-r border-[#EAE4D7] pb-4 lg:pb-0">

            <div className="aspect-square w-full lg:max-w-[460px] lg:mx-auto bg-[#F3EFE6] rounded-xl overflow-hidden border border-[#EAE4D7] relative group">
              <img
                src={displayImage}
                alt={product.title}
                onError={(e) => {
                  const target = e.currentTarget as HTMLImageElement;
                  if (!target.dataset.hasFallback) {
                    target.dataset.hasFallback = 'true';
                    target.src = fallbackImg;
                  }
                }}
                key={displayImage}
                className="w-full h-full object-contain group-hover:scale-103 transition-transform duration-300"
              />

              {currentStock <= 0 && (
                <div className="absolute inset-0 bg-[#1A1612]/60 backdrop-blur-xs flex items-center justify-center">
                  <span className="bg-[#DC2626] text-white text-sm font-extrabold px-4 py-1.5 rounded-full shadow-md">
                    Hết Hàng
                  </span>
                </div>
              )}
            </div>


            {/* Gallery Thumbnail Row with Carousel navigation (SCANMS UI Reference) */}
            {gallery.length > 1 && (
              <div className="w-full lg:max-w-[460px] lg:mx-auto relative flex items-center py-2 px-1">
                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = selectedImageIndex === 0 ? gallery.length - 1 : selectedImageIndex - 1;
                    setSelectedImageIndex(nextIdx);
                    setSelectedImage(gallery[nextIdx]);
                    setHoveredImage(null);
                  }}
                  className="w-6 h-10 bg-black/20 hover:bg-black/50 text-white rounded-r flex items-center justify-center cursor-pointer transition shrink-0 z-10 -ml-1"
                  title="Ảnh trước"
                  aria-label="Ảnh trước"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                <div className="flex-1 flex items-center gap-2 overflow-x-auto overflow-y-hidden py-1 px-2 scrollbar-none no-scrollbar [scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                  {gallery.map((img, idx) => {
                    const isImgActive = displayImage === img;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onMouseEnter={() => {
                          setSelectedImageIndex(idx);
                          setHoveredImage(img);
                        }}
                        onMouseLeave={() => setHoveredImage(null)}
                        onClick={() => {
                          setSelectedImageIndex(idx);
                          setSelectedImage(img);
                          setHoveredImage(null);
                        }}
                        className={`w-14 h-14 aspect-square rounded-lg overflow-hidden border-2 shrink-0 transition-all cursor-pointer ${
                          isImgActive
                            ? 'border-[#B88E4F] ring-2 ring-[#B88E4F]/30 scale-102'
                            : 'border-[#EAE4D7] opacity-75 hover:opacity-100 hover:border-[#B88E4F]/60'
                        }`}
                      >
                        <img
                          src={img}
                          alt=""
                          onError={(e) => {
                            const target = e.currentTarget as HTMLImageElement;
                            if (!target.dataset.hasFallback) {
                              target.dataset.hasFallback = 'true';
                              target.src = fallbackImg;
                            }
                          }}
                          className="w-full h-full object-cover"
                        />
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const nextIdx = selectedImageIndex === gallery.length - 1 ? 0 : selectedImageIndex + 1;
                    setSelectedImageIndex(nextIdx);
                    setSelectedImage(gallery[nextIdx]);
                    setHoveredImage(null);
                  }}
                  className="w-6 h-10 bg-black/20 hover:bg-black/50 text-white rounded-l flex items-center justify-center cursor-pointer transition shrink-0 z-10 -mr-1"
                  title="Ảnh kế tiếp"
                  aria-label="Ảnh kế tiếp"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}

{/* SCANMS UI Reference Social Share & Wishlist Row */}
            <div className="w-full lg:max-w-[460px] lg:mx-auto flex items-center justify-between py-2 px-1 text-sm text-[#7D715E] border-t border-[#EAE4D7]/60">
              <div className="flex items-center gap-2 text-xs sm:text-sm">
                <span>Chia sẻ:</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleMessengerShare}
                    className="w-6 h-6 rounded-full bg-[#0084FF] text-white flex items-center justify-center hover:scale-110 transition cursor-pointer shadow-xs"
                    title="Messenger"
                    aria-label="Chia sẻ qua Messenger"
                  >
                    <svg viewBox="0 0 16 16" fill="currentColor" className="size-3.5" aria-hidden="true">
                      <path d="M0 7.76C0 3.301 3.493 0 8 0s8 3.301 8 7.76-3.493 7.76-8 7.76c-.81 0-1.586-.107-2.316-.307a.64.64 0 0 0-.427.03l-1.588.702a.64.64 0 0 1-.898-.566l-.044-1.423a.64.64 0 0 0-.215-.456C.956 12.108 0 10.092 0 7.76m5.546-1.459-2.35 3.728c-.225.358.214.761.551.506l2.525-1.916a.48.48 0 0 1 .578-.002l1.869 1.402a1.2 1.2 0 0 0 1.735-.32l2.35-3.728c.226-.358-.214-.761-.551-.506L9.728 7.381a.48.48 0 0 1-.578.002L7.281 5.98a1.2 1.2 0 0 0-1.735.32z" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    onClick={handleFacebookShare}
                    className="w-6 h-6 rounded-full bg-[#1877F2] text-white flex items-center justify-center hover:scale-110 transition cursor-pointer shadow-xs"
                    title="Facebook"
                    aria-label="Chia sẻ lên Facebook"
                  >
                    <span className="text-[10px] font-bold">f</span>
                  </button>
                </div>
              </div>

              <div className="flex items-center">
                <span className="h-4 w-px bg-[#EAE4D7] mr-4 hidden sm:inline-block" />
                <button
                  type="button"
                  onClick={handleToggleWishlist}
                  className="flex items-center gap-2 text-sm text-[#1A1612] hover:opacity-80 transition cursor-pointer select-none"
                  title={isWishlisted ? 'Đã thích' : 'Thêm vào yêu thích'}
                >
                  <Heart
                    className={`w-5 h-5 transition-transform active:scale-125 ${
                      isWishlisted
                        ? 'fill-[#FF424F] text-[#FF424F] stroke-[#FF424F]'
                        : 'fill-none text-[#FF424F] stroke-[#FF424F]'
                    }`}
                    strokeWidth={1.65}
                  />
                  <span className="font-normal text-[#1A1612]">
                    Đã thích ({(product as any)?.likesCount ?? (isWishlisted ? 155 : 154)})
                  </span>
                </button>
              </div>
            </div>


            {/* SCANMS UI Reference: Shop Info Component */}
            <div data-product-shop-card className="lg:max-w-[460px] lg:mx-auto p-3.5 sm:p-4 rounded-xl bg-white border border-[#EAE4D7] shadow-xs grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3.5 gap-y-3.5 sm:gap-x-4 min-w-0">
              {/* Left Column: Original Shop Avatar */}
              <Link
                to={`/shop/${store.slug || store.id}`}
                className="shrink-0 no-underline group block"
                title={`Xem gian hàng ${store.name}`}
              >
{store.logoUrl && !store.logoUrl.includes('unsplash.com') ? (
                  <img
                    src={store.logoUrl}
                    alt={store.name}
                    className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl object-cover border border-[#EAE4D7] shadow-xs group-hover:opacity-90 transition-opacity"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                ) : (
                  <div className="w-11 h-11 sm:w-12 sm:h-12 shrink-0 rounded-xl bg-[#EEDFC6] text-[#B88E4F] flex items-center justify-center font-black text-lg sm:text-xl border border-[#EAE4D7] shadow-xs group-hover:bg-[#E2CEAC] transition-colors">
                    {store.name.charAt(0)}
                  </div>
                )}
              </Link>

              {/* Right Column: Name + Online Status + Action Buttons */}
              <div className="min-w-0 flex-1">
                <Link
                  to={`/shop/${store.slug || store.id}`}
                  className="no-underline block group"
                  title={`Xem gian hàng ${store.name}`}
                >
                  <div className="flex items-center gap-1.5">
                    <h3 className="m-0 text-sm sm:text-base font-semibold text-[#1A1612] group-hover:text-[#B88E4F] leading-tight truncate uppercase transition-colors">
                      {store.name}
                    </h3>
                    {store.isVerified && (
                      <BadgeCheck className="w-4 h-4 text-[#B88E4F] shrink-0" />
                    )}
                  </div>
                </Link>
                <StoreActivityStatus storeId={store.id} className="mt-1" />
              </div>
                <div className="col-span-2 grid grid-cols-2 gap-2">
                  <Link
                    to={`/shop/${store.slug || store.id}`}
                    className="h-10 min-w-0 px-2.5 border border-[#EAE4D7] bg-white hover:bg-[#FAF8F5] text-[#1A1612] rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer select-none no-underline focus-visible:outline-[#C59B58]"
                    title="Xem tất cả sản phẩm của gian hàng"
                  >
                    <Store className="w-3.5 h-3.5 text-[#B88E4F] shrink-0" />
                    <span>Xem cửa hàng</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleOpenChat}
                    className="h-10 min-w-0 px-2.5 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] hover:bg-[#F3EFE6] text-[#8C6226] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors focus-visible:outline-[#C59B58]"
                    title={`Nhắn tin với cửa hàng ${store.name}`}
                  >
                    <MessageSquare className="w-3.5 h-3.5 shrink-0" />
                    <span>Nhắn cửa hàng</span>
                  </button>
                </div>
            </div>
          </div>


          <div className="min-w-0 lg:col-span-7 pl-0 lg:pl-5 pt-4 lg:pt-0 flex flex-col justify-between">
            <div>
              {/* Product Title */}
              <h1 className="mb-2 text-[clamp(1.25rem,2.5vw,1.75rem)] leading-[1.18] font-bold tracking-tight text-balance wrap-anywhere text-[#1A1612]">
                {product.title}
              </h1>

              {/* SCANMS UI Reference: Rating, Review Count, Sold Count & Report */}
              <div className="mb-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#7D715E]">
                {reviews.totalReviews > 0 && reviews.averageRating != null && (
                  <span className="inline-flex items-center gap-1 border-r border-[#EAE4D7] pr-2.5 font-semibold text-[#715126]">
                    <Star size={13} className="fill-[#C59B58] text-[#B88E4F]" aria-hidden="true" />
                    {reviews.averageRating.toFixed(1)}<span className="sr-only"> trên 5 sao</span>
                  </span>
                )}
                <a href="#product-customer-reviews-title" className="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-[#B88E4F]">
                  <strong className="font-semibold text-[#1A1612]">{reviews.totalReviews.toLocaleString('vi-VN')}</strong> đánh giá
                </a>
                <span className="border-l border-[#EAE4D7] pl-2.5">
                  <strong className="font-semibold text-[#1A1612]">{Number(product.soldCount ?? 0).toLocaleString('vi-VN')}</strong> đã bán
                </span>

                <button
                  type="button"
                  onClick={() => {
                    if (!currentUser) {
                      navigate(`/login?redirect=${encodeURIComponent(location.pathname + location.search)}`);
                      return;
                    }
                    if (!['CUSTOMER', 'COLLABORATOR'].includes(currentUser.role)) {
                      toast.info('Vui lòng dùng tài khoản mua sắm hoặc đối tác để báo cáo.');
                      return;
                    }
                    setReportProductId(product.id);
                  }}
                  className="ml-auto inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-lg border border-[#EAE4D7] bg-white px-2.5 text-xs font-medium text-[#715126] transition-colors hover:border-[#C59B58] hover:bg-[#FBF5EB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B88E4F]"
                >
                  <Flag size={13} aria-hidden="true" />
                  Tố cáo
                </button>
              </div>

              <ProductPurchaseSummary
                price={summaryPrice}
                stock={currentStock}
                inStock={purchaseInStock}
                needsVariantChoice={needsVariantChoice}
                inactive={!product.isActive || product.status === 'INACTIVE'}
                quantity={quantity}
                voucher={verifiedCoupon && discountAmount > 0 ? { code: verifiedCoupon.code, discount: discountAmount, total: finalTotal } : undefined}
              />

              {/* Ưu Đãi Độc Quyền KOL */}
              <div className="space-y-2">
              <section aria-label="Ưu đãi CTV" className="space-y-2 rounded-xl border border-[#EAE4D7] bg-white px-3 py-2.5 sm:px-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#1A1612]">
                      <Tag size={15} className="shrink-0 text-[#B88E4F]" aria-hidden="true" />
                      Ưu đãi CTV
                    </span>

                    {/* Nút toggle nhập mã Creator */}
                    {!showCreatorInput && !appliedCoupon && (
                      <button
                        type="button"
                        onClick={() => setShowCreatorInput(true)}
                        className="min-h-8 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-2.5 text-xs font-semibold text-[#715126] transition-colors hover:border-[#C59B58] focus-visible:outline-2 focus-visible:outline-[#B88E4F]"
                      >
                        Nhập mã
                      </button>
                    )}
                    {appliedCoupon && (
                      <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-2.5 py-1 text-xs text-[#715126]" title={appliedCoupon.description}>
                        <strong className="wrap-anywhere font-semibold">{appliedCoupon.code}</strong>
                        {verifiedCoupon && <span className="font-semibold tabular-nums">−{discountAmount.toLocaleString('vi-VN')} ₫</span>}
                        <button
                          type="button"
                          onClick={() => {
                            couponRequest.current++;
                            setAppliedCoupon(null);
                            setCouponCode('');
                            setCouponLoading(false);
                            const params = new URLSearchParams(searchParams);
                            params.delete('voucher');
                            setSearchParams(params, { replace: true });
                          }}
                          className="grid size-7 shrink-0 place-items-center rounded-md text-[#7D715E] hover:text-[#DC2626] focus-visible:outline-2 focus-visible:outline-[#B88E4F]"
                          aria-label="Hủy mã ưu đãi"
                          title="Hủy mã ưu đãi"
                        >
                          <X size={14} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>

                  {showCreatorInput && !appliedCoupon && (
                    <form onSubmit={handleApplyCoupon} className="flex max-w-sm items-center gap-1.5 sm:gap-2">
                      <div className="relative min-w-0 flex-1">
                        <Tag className="w-3.5 h-3.5 text-[#7D715E] absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          aria-label="Mã ưu đãi CTV"
                          placeholder="Mã CTV"
                          value={couponCode}
                          onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                          className="min-h-9 w-full rounded-lg border border-[#EAE4D7] bg-white pr-2 pl-8 font-mono text-xs text-[#1A1612] uppercase placeholder:text-[#7D715E] focus-visible:outline-2 focus-visible:outline-[#B88E4F]"
                          autoFocus
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={couponLoading || !couponCode.trim()}
                        className="min-h-9 shrink-0 rounded-lg bg-[#C59B58] px-2.5 text-xs font-semibold text-[#231D15] hover:bg-[#B88E4F] focus-visible:outline-2 focus-visible:outline-[#B88E4F] disabled:opacity-50"
                      >
                        {couponLoading ? 'Đang áp…' : 'Áp dụng'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowCreatorInput(false)}
                        className="min-h-9 rounded-md px-1.5 text-xs text-[#7D715E] hover:text-[#1A1612] focus-visible:outline-2 focus-visible:outline-[#B88E4F]"
                        title="Đóng"
                      >
                        Hủy
                      </button>
                    </form>
                  )}

                  {couponError && (
                    <div role="alert" className="flex items-center gap-1 text-xs text-[#DC2626]">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{couponError}</span>
                    </div>
                  )}
              </section>

                <div className="divide-y divide-[#EAE4D7] overflow-hidden rounded-xl border border-[#EAE4D7] bg-white">
                  <section aria-label="Vận chuyển" className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2.5 px-3 py-2.5 sm:px-3.5">
                    <span className="grid size-8 place-items-center rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] text-[#8C6226]">
                      <Truck size={16} aria-hidden="true" />
                    </span>
                    <div className="grid min-w-0 gap-x-3 gap-y-2 text-xs min-[480px]:grid-cols-[minmax(0,1fr)_auto]">
                      <div className="min-w-0 space-y-0.5">
                        <h2 className="font-bold text-[#1A1612]">Vận chuyển</h2>
                        <p className="text-[#7D715E]">Dự kiến nhận <strong className="font-semibold whitespace-nowrap tabular-nums text-[#715126]">{estimatedDeliveryWindow}</strong></p>
                        <p className="text-[11px] wrap-anywhere text-[#7D715E]">GHN · Kho {store.name}</p>
                      </div>
                      <div className="min-w-0 self-center border-t border-[#EAE4D7] pt-1.5 min-[480px]:border-t-0 min-[480px]:border-l min-[480px]:pt-0 min-[480px]:pl-3">
                        <p className="text-[11px] text-[#7D715E]">Phí dự kiến</p>
                        <p className="font-semibold tabular-nums text-[#1A1612]">16.500–22.000 ₫</p>
                        <p className="text-[11px] text-[#7D715E]">Tính theo địa chỉ khi thanh toán</p>
                      </div>
                    </div>
                  </section>

                  <section aria-label="Đổi trả" className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-2.5 px-3 py-2.5 sm:px-3.5">
                    <span className="grid size-8 place-items-center rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] text-[#8C6226]">
                      <ShieldCheck size={16} aria-hidden="true" />
                    </span>
                    <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 text-xs leading-relaxed">
                      <div className="min-w-0 basis-48 grow space-y-0.5">
                        <h2 className="font-bold text-[#1A1612]">Đổi trả miễn phí 14 ngày</h2>
                        <p className="wrap-anywhere whitespace-pre-line text-[11px] text-[#7D715E]">{policies?.returnPolicy || 'Trong 14 ngày từ khi nhận hàng, kèm ảnh và video mở hộp.'}</p>
                      </div>
                      <Link to="/customer/orders" className="inline-flex min-h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-2.5 py-1 font-semibold text-[#715126] transition-colors hover:border-[#C59B58] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B88E4F]">
                        Gửi yêu cầu <ArrowRight size={13} aria-hidden="true" />
                      </Link>
                    </div>
                  </section>
                </div>
              </div>

              {/* SCANMS UI Reference: Phân Loại (2-Tier Cascading Selector or 1-Tier List) */}
              {activeVariants.length > 0 && (
                <div ref={variantOptionsRef} className="mt-3 border-t border-[#EAE4D7]/80 py-3.5 scroll-mt-24" data-required={variantSelectionRequired}>
                  {twoTierData ? (
                    <div className="space-y-4">
                      {/* HÀNG 1: THUỘC TÍNH 1 (MÀU SẮC / DÒNG) */}
                      <div className="flex items-start gap-4">
                        <span className="w-24 sm:w-28 shrink-0 text-xs text-[#7D715E] font-medium pt-2">
                          {twoTierData.g1Title}
                        </span>
                        <div className="flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {twoTierData.tier1List.map((item: { label: string; imageUrl?: string }) => {
                              const isSelected = selectedTier1 === item.label;
                              const hasStock = activeVariants.some((v) => {
                                const vT1 = (v.attributes as any)?.color || (v.name.includes(',') ? v.name.split(',')[0].trim() : v.name);
                                return vT1 === item.label && v.stockQuantity > 0;
                              });
                              const isOutOfStock = !hasStock;

                              return (
                                <button
                                  key={item.label}
                                  type="button"
                                  disabled={isOutOfStock}
                                  aria-pressed={isSelected}
                                  onMouseEnter={() => {
                                    if (hasStock && item.imageUrl) setHoveredImage(item.imageUrl);
                                  }}
                                  onMouseLeave={() => setHoveredImage(null)}
                                  onClick={() => handleSelectTier1(item.label)}
                                  className={`min-h-[40px] inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all relative cursor-pointer select-none ${
                                    isSelected
                                      ? 'border-[#B88E4F] bg-[#FAF8F5] text-[#8C6226] font-bold shadow-xs ring-1.5 ring-[#B88E4F]'
                                      : isOutOfStock
                                      ? 'border-[#EAE4D7] bg-[#F3EFE6]/60 text-[#7D715E]/50 line-through cursor-not-allowed opacity-60'
                                      : 'border-[#EAE4D7] bg-white text-[#1A1612] hover:border-[#B88E4F] hover:text-[#8C6226]'
                                  }`}
                                >
                                  {item.imageUrl && (
                                    <img
                                      src={item.imageUrl}
                                      alt={item.label}
                                      className="w-6 h-6 object-cover rounded-md border border-[#EAE4D7]"
                                    />
                                  )}
                                  <span>{item.label}</span>
                                  {isSelected && (
                                    <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-[#B88E4F] [clip-path:polygon(100%_0,0_100%,100%_100%)] rounded-br-xl" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {/* HÀNG 2: THUỘC TÍNH 2 (KÍCH CỠ / QUY CÁCH) */}
                      <div className="flex items-start gap-4">
                        <span className="w-24 sm:w-28 shrink-0 text-xs text-[#7D715E] font-medium pt-2">
                          {twoTierData.g2Title}
                        </span>
                        <div className="flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {twoTierData.tier2List.map((item2: string) => {
                              const isSelected = selectedTier2 === item2;
                              const availableVariant = findAvailableSizeVariant(item2);
                              const isOutOfStock = !availableVariant;

                              return (
                                <button
                                  key={item2}
                                  type="button"
                                  disabled={isOutOfStock}
                                  aria-pressed={isSelected}
                                  onMouseEnter={() => {
                                    if (tier1ForSize && availableVariant?.imageUrl) setHoveredImage(availableVariant.imageUrl);
                                  }}
                                  onMouseLeave={() => setHoveredImage(null)}
                                  onClick={() => handleSelectTier2(item2)}
                                  className={`min-h-[40px] min-w-[56px] justify-center inline-flex items-center px-3.5 py-1.5 rounded-xl border text-xs font-semibold transition-all relative cursor-pointer select-none ${
                                    isSelected
                                      ? 'border-[#B88E4F] bg-[#FAF8F5] text-[#8C6226] font-bold shadow-xs ring-1.5 ring-[#B88E4F]'
                                      : isOutOfStock
                                      ? 'border-[#EAE4D7] bg-[#F3EFE6]/60 text-[#7D715E]/50 line-through cursor-not-allowed opacity-60'
                                      : 'border-[#EAE4D7] bg-white text-[#1A1612] hover:border-[#B88E4F] hover:text-[#8C6226]'
                                  }`}
                                >
                                  <span>{item2}</span>
                                  {isSelected && (
                                    <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-[#B88E4F] [clip-path:polygon(100%_0,0_100%,100%_100%)] rounded-br-xl" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>

                      {variantSelectionRequired && (
                        <p className="mt-1 flex items-center gap-1.5 text-xs font-medium text-[#DC2626]" role="alert">
                          <AlertCircle size={14} aria-hidden="true" />
                          Vui lòng chọn đầy đủ {twoTierData.g1Title} và {twoTierData.g2Title} để tiếp tục.
                        </p>
                      )}

                      {/* Chi tiết phân loại 2 cấp đã chọn */}
                      {selectedVariant && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-[#7D715E] bg-[#FAF8F5] px-3.5 py-2 rounded-xl border border-[#EAE4D7] animate-in fade-in duration-150">
                          <Package className="w-3.5 h-3.5 text-[#B88E4F] shrink-0" />
                          <span>
                            Đã chọn: <strong className="text-[#1A1612] font-semibold">{selectedVariant.name}</strong> · Tồn kho: <strong className="text-[#8C6226] font-bold">{selectedVariant.stockQuantity}</strong> chiếc
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    /* 1-TIER FALLBACK */
                    <div className="flex items-start gap-4">
                      <span className="w-24 sm:w-28 shrink-0 text-xs text-[#7D715E] font-medium pt-1.5">
                        Phân Loại
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className={`grid grid-cols-2 gap-2 ${hasTwoVariants ? '' : 'sm:flex sm:flex-wrap'}`}>
                          {activeVariants.map((v) => {
                            const isSelected = selectedVariant?.id === v.id;
                            const isOutOfStock = v.stockQuantity <= 0;
                            const variantImg = v.imageUrl || product.imageUrl || SCANMS_PLACEHOLDER;
                            const normalizedVariantName = v.name.toLocaleLowerCase('vi-VN').replace(/\s+/g, '');
                            const attributeText = [...new Set(Object.entries(v.attributes || {})
                              .filter(([key, value]) => {
                                const normalizedKey = key.toLocaleLowerCase('vi-VN').replace(/[\s_-]/g, '');
                                const text = String(value ?? '').trim();
                                return key !== VARIANT_GALLERY_KEY && text && !/barcode|sku|gtin|ean|upc|mã|package|weight|length|width|height/.test(normalizedKey)
                                  && !/^\d{8,}$/.test(text)
                                  && !normalizedVariantName.includes(text.toLocaleLowerCase('vi-VN').replace(/\s+/g, ''));
                              })
                              .map(([, value]) => String(value).trim()))].join(' · ');
                            const isHovered = hoveredImage === variantImg;
                            return (
                              <button
                                key={v.id}
                                title={attributeText && attributeText !== v.name ? `${v.name} · ${attributeText}` : v.name}
                                type="button"
                                disabled={isOutOfStock}
                                aria-pressed={isSelected}
                                onMouseEnter={() => {
                                  if (!isOutOfStock) {
                                    setHoveredImage(variantImg);
                                  }
                                }}
                                onMouseLeave={() => {
                                  setHoveredImage(null);
                                }}
                                onClick={() => {
                                  setSelectedVariant(v);
                                  setVariantSelectionRequired(false);
                                  setSelectedImage(variantImg);
                                  setHoveredImage(null);
                                  setQuantity(1);
                                  const gIdx = gallery.indexOf(variantImg);
                                  if (gIdx >= 0) setSelectedImageIndex(gIdx);
                                }}
                                className={`min-h-[46px] min-w-0 w-full ${hasTwoVariants ? '' : 'sm:w-auto'} inline-flex items-center gap-2.5 px-3 py-2 rounded-xl border text-xs transition-all relative cursor-pointer select-none text-left ${
                                  isSelected
                                    ? 'border-[#B88E4F] bg-[#FAF8F5] text-[#8C6226] font-bold shadow-xs ring-1.5 ring-[#B88E4F]'
                                    : isOutOfStock
                                    ? 'border-[#EAE4D7] bg-[#F3EFE6]/60 text-[#7D715E]/50 line-through cursor-not-allowed'
                                    : isHovered
                                    ? 'border-[#B88E4F] text-[#8C6226] bg-white ring-1 ring-[#B88E4F]/40'
                                    : 'border-[#EAE4D7] bg-white text-[#1A1612] hover:border-[#B88E4F] hover:text-[#8C6226]'
                                }`}
                              >
                                <img
                                  src={variantImg} onError={handleProductImageError}
                                  alt={v.name}
                                  className="w-7 h-7 object-cover rounded-lg border border-[#EAE4D7] shrink-0"
                                />
                                <div className="min-w-0 flex-1 leading-snug">
                                  <span className={`block font-semibold ${hasTwoVariants ? 'wrap-anywhere' : 'truncate'}`}>{v.name}</span>
                                  {attributeText && attributeText !== v.name && (
                                    <span className="block text-[10px] text-[#7D715E] font-normal truncate mt-0.5">
                                      {attributeText}
                                    </span>
                                  )}
                                </div>
                                {isSelected && (
                                  <span className="absolute bottom-0 right-0 w-3 h-3 bg-[#B88E4F] [clip-path:polygon(100%_0,0_100%,100%_100%)] rounded-br-xl" />
                                )}
                              </button>
                            );
                          })}
                        </div>
                        {variantSelectionRequired && (
                          <p className="mt-2 flex items-center gap-1.5 text-xs font-medium text-[#DC2626]" role="alert">
                            <AlertCircle size={14} aria-hidden="true" />
                            Vui lòng chọn phân loại hàng để tiếp tục.
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                  {needsVariantChoice && purchaseInStock && product.isActive && product.status !== 'INACTIVE' && !variantSelectionRequired && (
                    <p className="mt-2.5 text-xs text-[#7D715E] sm:pl-32" data-variant-stock-hint>
                      Chọn phân loại để xem số lượng còn hàng.
                    </p>
                  )}
                </div>
              )}

              {/* SCANMS UI Reference: Số Lượng Stepper */}
              <div className="flex items-center gap-4 py-3.5 border-t border-[#EAE4D7]/80">
                <span className="w-24 sm:w-28 shrink-0 text-sm text-[#757575] font-normal">
                  Số Lượng
                </span>
                <div className="flex items-center gap-4">
                  <div className="flex items-center border border-black/10 rounded-[2px] bg-white overflow-hidden shadow-none">
                    <button
                      type="button"
                      disabled={needsVariantChoice || Number(quantity) <= 1 || currentStock <= 0}
                      onClick={() => setQuantity(Math.max(1, (Number(quantity) || 1) - 1))}
                      className="w-8 h-8 flex items-center justify-center text-[#555555] hover:bg-black/[0.02] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition border-r border-black/10 select-none"
                      aria-label="Giảm số lượng"
                    >
                      <Minus className="w-3 h-3 stroke-[1.5]" />
                    </button>
                    <input
                      type="text"
                      role="spinbutton"
                      aria-label="Số lượng sản phẩm"
                      disabled={needsVariantChoice || currentStock <= 0}
                      aria-valuenow={typeof quantity === 'number' ? quantity : 1}
                      value={quantity === 0 ? '' : quantity}
                      onChange={(e) => {
                        const raw = e.target.value.replace(/\D/g, '');
                        if (raw === '') {
                          setQuantity(0);
                          return;
                        }
                        const val = parseInt(raw, 10);
                        if (!isNaN(val) && val >= 1) {
                          setQuantity(Math.min(currentStock > 0 ? currentStock : 1, val));
                        }
                      }}
                      onBlur={() => {
                        if (!quantity || quantity < 1) setQuantity(1);
                      }}
                      className="w-[50px] h-8 text-center text-sm font-normal text-[#1A1612] bg-transparent outline-none border-0"
                    />
                    <button
                      type="button"
                      disabled={needsVariantChoice || (Number(quantity) || 1) >= currentStock || currentStock <= 0}
                      onClick={() => setQuantity(Math.min(currentStock, (Number(quantity) || 1) + 1))}
                      className="w-8 h-8 flex items-center justify-center text-[#555555] hover:bg-black/[0.02] disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer transition border-l border-black/10 select-none"
                      aria-label="Tăng số lượng"
                    >
                      <Plus className="w-3 h-3 stroke-[1.5]" />
                    </button>
                  </div>

                  {(!needsVariantChoice || !purchaseInStock) && <span className="text-sm text-[#757575] font-normal">
                    {purchaseInStock ? (
                      `${currentStock} sản phẩm có sẵn`
                    ) : (
                      <span className="text-[#DC2626]">Hết hàng</span>
                    )}
                  </span>}
                </div>
              </div>
            </div>

            {/* SCANMS UI Reference: Dual Action Buttons Section */}
            <div>
              {(!product.isActive || product.status === 'INACTIVE') && (
                <div className="mb-3 p-2.5 bg-[#FBF5EB] border border-[#EAE4D7] rounded-xl flex items-center gap-2 text-xs text-[#B88E4F] font-bold">
                  <AlertCircle className="w-4 h-4 text-[#B88E4F] shrink-0" />
                  <span>Sản phẩm hiện đang tạm ngừng kinh doanh. Nút đặt hàng tạm thời bị khóa!</span>
                </div>
              )}

              <div className="grid w-full grid-cols-2 items-stretch gap-2.5 pt-3 border-t border-[#EAE4D7]">
                {(!currentUser || isKolUser) && (
                  <button
                    type="button"
                    onClick={handleRequestSample}
                    disabled={Boolean(isKolUser && (
                      loadingSampleStatus ||
                      (sampleRequestStatus && !['REJECTED', 'CANCELLED'].includes(sampleRequestStatus.status)) ||
                      !sampleFeatureEnabled ||
                      !sampleQuotaAvailable ||
                      !samplePartnerApproved ||
                      (sampleEligibility && !sampleEligibility.canRequest)
                    ))}
                    className="col-span-2 h-12 px-5 rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] hover:bg-[#F3EFE6] disabled:opacity-60 disabled:cursor-not-allowed text-[#8C6226] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition"
                    title="Đăng ký nhận mẫu và cam kết nộp liên kết video trong 14 ngày sau khi nhận hàng"
                  >
                    <Package className="w-4 h-4" />
                    <span>
                      {sampleRequestStatus?.status === 'COMPLETED'
                        ? 'Đã nhận & hoàn tất mẫu'
                        : sampleRequestStatus && !['REJECTED', 'CANCELLED'].includes(sampleRequestStatus.status)
                        ? 'Yêu cầu mẫu đang được xử lý'
                        : !sampleFeatureEnabled
                        ? 'Chưa bật cấp mẫu'
                        : !sampleQuotaAvailable
                        ? 'Đã hết suất mẫu'
                        : `Đăng ký nhận mẫu ${(selectedVariantIsReal ? selectedVariant?.sampleQuotaRemaining : data?.product?.sampleQuotaRemaining) != null ? `(Còn ${selectedVariantIsReal ? selectedVariant?.sampleQuotaRemaining : data?.product?.sampleQuotaRemaining} suất)` : ''}`}
                    </span>
                  </button>
                )}
                {isKolUser && (
                  <>
                    <button
                      type="button"
                      onClick={handleProposeCollaboration}
                      className="col-span-2 h-11 px-4 rounded-xl border border-[#C59B58] bg-white hover:bg-[#FBF5EB] text-[#8C6226] font-bold text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer transition shadow-2xs"
                      title="Đề xuất hợp tác tiếp thị / đàm phán thù lao trực tiếp với Brand Manager"
                    >
                      <Handshake className="w-4 h-4 text-[#B88E4F]" />
                      <span>Đề xuất hợp tác tiếp thị</span>
                    </button>
                    <p className="col-span-2 m-0 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-3 py-2 text-[11px] leading-snug text-[#715126]">
                      <strong>Lưu ý chống tự mua:</strong> Tài khoản CTV tự đặt hàng qua liên kết hoặc mã của chính mình sẽ không được ghi nhận hoa hồng (0 ₫) và có thể kích hoạt cảnh báo an ninh.
                    </p>
                  </>
                )}

                {/* Button 1: Thêm Vào Giỏ Hàng (SCANMS UI Reference Outline Soft Style) */}
                <button
                  type="button"
                  disabled={currentStock <= 0 || !product.canPurchase || !product.isActive || product.status === 'INACTIVE'}
                  onClick={handleAddProductToCart}
                  className="h-12 min-w-0 w-full px-2 sm:px-4 rounded-xl border border-[#C59B58] bg-[#FBF5EB] hover:bg-[#F3EFE6] text-[#8C6226] font-bold text-xs sm:text-sm shadow-xs flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer transition active:scale-98 disabled:opacity-40 disabled:cursor-not-allowed"
                  title="Thêm sản phẩm và phân loại đã chọn vào giỏ hàng"
                >
                  <ShoppingCart className="w-4 h-4 shrink-0 text-[#B88E4F]" />
                  <span>Thêm Vào Giỏ Hàng</span>
                </button>

                {/* Button 2: Mua Với Voucher (SCANMS UI Reference Solid CTA Style) */}
                <button
                  type="button"
                  data-testid="desktop-buy-now-btn"
                  disabled={currentStock <= 0 || !product.canPurchase || !product.isActive || product.status === 'INACTIVE'}
                  onClick={() => handleBuyNow('main_cta')}
                  className="h-12 min-w-0 w-full px-2 sm:px-4 rounded-xl bg-[#C59B58] hover:bg-[#B88E4F] disabled:bg-[#EAE4D7] disabled:text-[#7D715E] disabled:cursor-not-allowed text-[#1A1612] font-bold text-xs sm:text-sm shadow-sm shadow-[#C59B58]/20 flex flex-col items-center justify-center cursor-pointer active:scale-98 transition"
                >
                  <span className="leading-tight">
                    {(!product.isActive || product.status === 'INACTIVE')
                      ? 'TẠM NGỪNG KINH DOANH'
                      : currentStock > 0
                      ? 'Mua sản phẩm này'
                      : 'TẠM HẾT HÀNG'}
                  </span>
                  {currentStock > 0 && product.isActive && product.status !== 'INACTIVE' && (
                    <span className="text-[10px] font-semibold opacity-90 leading-tight">
                      Tạm tính: {finalTotal.toLocaleString('vi-VN')} ₫
                    </span>
                  )}
                </button>
              </div>

              {isKolUser && (
                <div className="mt-2 text-[11px] text-[#7D715E]" aria-live="polite">
                  {loadingSampleStatus ? (
                    'Đang kiểm tra điều kiện và trạng thái yêu cầu mẫu…'
                  ) : sampleRequestStatus?.status === 'COMPLETED' ? (
                    <span className="text-[#059669] font-medium">Bạn đã nhận mẫu sản phẩm này và hoàn tất video đánh giá (Mỗi CTV nhận tối đa 1 suất).</span>
                  ) : sampleRequestStatus && !['REJECTED', 'CANCELLED'].includes(sampleRequestStatus.status) ? (
                    <>Yêu cầu mẫu của bạn: <strong className="text-[#8C6226]">{sampleRequestStatus.status}</strong>. <Link to="/collaborator/collaboration?tab=samples" className="underline text-[#8C6226]">Xem tiến độ</Link></>
                  ) : !sampleFeatureEnabled ? (
                    'Cửa hàng hiện chưa bật cấp mẫu cho sản phẩm này.'
                  ) : !sampleQuotaAvailable ? (
                    'Sản phẩm đã hết suất mẫu được cửa hàng cấp.'
                  ) : !samplePartnerApproved ? (
                    sampleCooperationHint
                  ) : sampleEligibility && !sampleEligibility.canRequest ? (
                    sampleEligibility.blockReason || 'Hoàn tất xác minh danh tính và liên kết kênh mạng xã hội để xin mẫu.'
                  ) : (
                    `Cửa hàng mở cấp mẫu dùng thử (Còn ${(selectedVariantIsReal ? selectedVariant?.sampleQuotaRemaining : data?.product?.sampleQuotaRemaining) ?? 0} suất). Cam kết trả video đánh giá trong 14 ngày sau khi nhận.`
                  )}
                </div>
              )}

              <ProductShoppingPolicies storeName={store.name} policies={policies} />
            </div>
          </div>
        </div>

        {/* ===================== KHỐI THÔNG SỐ KỸ THUẬT & MÔ TẢ CHI TIẾT SẢN PHẨM ===================== */}
        <div id="product-details-specs" className="mt-5 overflow-hidden rounded-2xl border border-[#EAE4D7] bg-white shadow-xs">
          <div className="grid divide-y divide-[#EAE4D7] lg:grid-cols-[5fr_7fr] lg:grid-rows-[auto_1fr] lg:gap-y-3 lg:divide-y-0">

            {/* CỘT TRÁI (45%): BẢNG THÔNG SỐ KỸ THUẬT & QUY CÁCH VẬT LÝ (REACTIVE THEO PHÂN LOẠI) */}
            <section aria-labelledby="product-specs-title" className="grid min-w-0 gap-3 p-4 sm:p-5 lg:row-span-2 lg:grid-rows-subgrid">
              <div className="space-y-3">
              <header className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] text-[#B88E4F]">
                    <Tag size={16} aria-hidden="true" />
                  </span>
                  <div>
                    <h2 id="product-specs-title" className="text-base font-semibold text-[#1A1612]">Thông số kỹ thuật</h2>
                  </div>
                </div>
              </header>

              {/* Thông báo phân loại đang chọn */}
              {selectedVariant && (
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-3 py-2">
                  <strong className="min-w-0 text-xs font-semibold text-[#715126]">{selectedVariant.name}</strong>
                  <span className="min-w-0 wrap-anywhere font-mono text-[11px] text-[#7D715E]">
                    Mã hàng {selectedVariant.sku}
                  </span>
                </div>
              )}
              </div>

              {/* Bảng Key-Value Specifications */}
              <div className="overflow-hidden rounded-xl border border-[#EAE4D7] text-xs">
                <div className="divide-y divide-[#EAE4D7] [&>div]:gap-x-3 [&>div]:px-3 [&>div]:py-2.5 [&>div>span:last-child]:min-w-0 [&>div>span:last-child]:wrap-anywhere">
                  <div className="grid grid-cols-3 p-3 bg-[#FAF8F5]">
                    <span className="text-[#7D715E] font-medium">Ngành hàng:</span>
                    <span className="col-span-2 font-bold text-[#1A1612]">{product.categoryName || 'Sản phẩm chính hãng'}</span>
                  </div>

                  <div className="grid grid-cols-3 p-3 bg-white">
                    <span className="text-[#7D715E] font-medium">Thương hiệu / Cửa hàng:</span>
                    <span className="col-span-2 font-bold text-[#8C6226]">{store.name}</span>
                  </div>

                  <div className="grid grid-cols-3 p-3 bg-[#FAF8F5]">
                    <span className="text-[#7D715E] font-medium">Xuất xứ:</span>
                    <span className="col-span-2 font-bold text-[#1A1612]">{(product as any).origin || 'Việt Nam'}</span>
                  </div>

                  {/* Phù hợp loại da / đối tượng */}
                  <div className="grid grid-cols-3 p-3 bg-white">
                    <span className="text-[#7D715E] font-medium">Đặc tính / Phù hợp:</span>
                    <span className="col-span-2 font-bold text-[#8C6226]">
                      {(selectedVariant?.attributes as any)?.suitableFor ||
                        (selectedVariant?.attributes as any)?.['Loại da'] ||
                        (selectedVariant?.attributes as any)?.['Phân loại da'] ||
                        'Phù hợp tiêu chuẩn / đa dạng nhu cầu'}
                    </span>
                  </div>

                  {/* Thành phần chính / Chất liệu */}
                  <div className="grid grid-cols-3 p-3 bg-[#FAF8F5]">
                    <span className="text-[#7D715E] font-medium">Thành phần / Chất liệu:</span>
                    <span className="col-span-2 text-[#1A1612] font-semibold leading-relaxed">
                      {(selectedVariant?.attributes as any)?.ingredients ||
                        (product as any).ingredients ||
                        'Thông tin chi tiết thể hiện trên bao bì sản phẩm'}
                    </span>
                  </div>

                  {/* Trọng lượng kiện hàng GHN */}
                  <div className="grid grid-cols-3 p-3 bg-white">
                    <span className="text-[#7D715E] font-medium">Khối lượng kiện:</span>
                    <span className="col-span-2 font-bold text-[#1A1612]">
                      {hasPackageWeight ? `${packageWeight.toLocaleString('vi-VN')} g / đơn vị` : 'Chưa cập nhật'}
                    </span>
                  </div>

                  {/* Kích thước đóng gói */}
                  <div className="grid grid-cols-3 p-3 bg-[#FAF8F5]">
                    <span className="text-[#7D715E] font-medium">Kích thước hộp:</span>
                    <span className="col-span-2 font-mono font-bold text-[#1A1612]">
                      {((selectedVariant?.attributes as any)?.packageLength || (product as any).packageLength || 15)} × {((selectedVariant?.attributes as any)?.packageWidth || (product as any).packageWidth || 10)} × {((selectedVariant?.attributes as any)?.packageHeight || (product as any).packageHeight || 5)} cm
                    </span>
                  </div>

                  {/* Nhãn phụ & Bảo quản */}
                  {(product as any).labelInfo && (
                    <div className="grid grid-cols-3 p-3 bg-[#FAF8F5]">
                      <span className="text-[#7D715E] font-medium">Hướng dẫn bảo quản:</span>
                      <span className="col-span-2 text-[#1A1612]">
                        {(product as any).labelInfo}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* Mô tả chi tiết sản phẩm */}
            <section aria-labelledby="product-description-title" className="grid min-w-0 gap-3 p-4 sm:p-5 lg:row-span-2 lg:grid-rows-subgrid lg:border-l lg:border-[#EAE4D7]">
              <header className="flex items-center gap-2.5 self-start">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] text-[#B88E4F]">
                  <FileText size={16} aria-hidden="true" />
                </span>
                <div>
                  <h2 id="product-description-title" className="text-base font-semibold text-[#1A1612]">Mô tả sản phẩm</h2>
                </div>
              </header>

              <div className="flex min-w-0 flex-col gap-3">
              {/* Nội dung mô tả */}
              <div className="rounded-xl border border-[#EAE4D7] bg-[#FAF8F5] p-3.5 sm:p-4 lg:flex-1">
                {highlights.length > 0 && (
                  <ul className="mb-3 flex flex-wrap gap-1.5">
                    {highlights.map(highlight => <li key={highlight} className="rounded-md border border-[#EEDFC6] bg-white px-2.5 py-1 text-[11px] font-medium text-[#715126]">{highlight}</li>)}
                  </ul>
                )}
                <p id="product-description-text" className="whitespace-pre-line wrap-anywhere text-[13px] leading-relaxed text-[#1A1612]">
                  {description || 'Chưa có mô tả sản phẩm.'}
                </p>
              </div>
              {/* Cam kết thương hiệu SCANMS */}
              <div className="grid divide-y divide-[#EEDFC6] rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] sm:grid-cols-2 sm:divide-x sm:divide-y-0">
                <div className="flex items-start gap-2.5 p-3">
                  <ShieldCheck className="h-5 w-5 text-[#B88E4F] shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-xs font-bold text-[#1A1612]">Đổi trả miễn phí 14 ngày</h4>
                    <p className="text-[11px] text-[#7D715E] mt-0.5">
                      Đổi 1-1 khi có lỗi sản xuất hoặc vận chuyển.
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-2.5 p-3">
                  <Truck className="h-5 w-5 text-[#B88E4F] shrink-0 mt-0.5" />
                  <div>
                    <h4 className="text-xs font-bold text-[#1A1612]">Vận chuyển GHN an toàn</h4>
                    <p className="text-[11px] text-[#7D715E] mt-0.5">
                      Đóng gói theo tiêu chuẩn, theo dõi hành trình trực tuyến.
                    </p>
                  </div>
                </div>
              </div>
              </div>
            </section>
          </div>
        </div>


        <div className="mt-4 grid items-start gap-4 text-[#1A1612] lg:grid-cols-2">
        <section className="@container min-w-0 rounded-2xl border border-[#EAE4D7] bg-white p-4 sm:p-5" aria-labelledby="product-creator-reviews-title">
          <header className="flex items-center justify-between gap-2 border-b border-[#EAE4D7] pb-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid size-8 shrink-0 place-items-center rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] text-[#B88E4F]"><Play size={16} aria-hidden="true" /></span>
              <h2 id="product-creator-reviews-title" className="text-base font-semibold leading-snug text-[#1A1612]">Video từ nhà sáng tạo</h2>
            </div>
            <span className="shrink-0 whitespace-nowrap rounded-md border border-[#EAE4D7] bg-[#FAF8F5] px-2 py-1 text-[11px] tabular-nums text-[#7D715E]">{videos.length} video</span>
          </header>
            {videos && videos.length > 1 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {videos.map((vid, vIdx) => (
                  <button
                    key={vid.id || vIdx}
                    type="button"
                    aria-pressed={activeVideoIndex === vIdx}
                    onClick={() => {
                      setActiveVideoIndex(vIdx);
                      setIsPlaying(false);
                      setVideoStarted(false);
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                      activeVideoIndex === vIdx
                        ? 'bg-[#FBF5EB] text-[#1A1612] border border-[#EEDFC6]'
                        : 'bg-white text-[#7D715E] border border-[#EAE4D7] hover:bg-[#FAF8F5]'
                    }`}
                  >
                    <span>Video #{vIdx + 1}</span>
                    {vid.isReferredKol && (
                      <span className="w-2 h-2 rounded-full bg-white" title="CTV bạn đang theo dõi" />
                    )}
                  </button>
                ))}
              </div>
            )}

          {activeVideo ? (() => {
            const parsedVideo = parseVideoSource(activeVideo.videoUrl);
            return (
              <div className="sf-video-body mt-3 grid grid-cols-1 items-center gap-3 @min-[760px]:grid-cols-12">
                {/* Cột Trái: Trình phát Video (Hỗ trợ TikTok / YouTube / MP4 File) */}
                <div className="@min-[760px]:col-span-7 bg-[#1A1612] rounded-2xl overflow-hidden aspect-video relative group shadow-lg border border-[#EAE4D7] flex items-center justify-center">
                  {parsedVideo.type === 'youtube' ? (
                    <iframe
                      src={parsedVideo.embedUrl}
                      title={activeVideo.title || 'Video đánh giá sản phẩm từ CTV'}
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                      className="w-full h-full border-0"
                    />
                  ) : parsedVideo.type === 'tiktok' ? (
                    <iframe
                      src={parsedVideo.embedUrl}
                      title={activeVideo.title || 'Video đánh giá TikTok'}
                      allow="encrypted-media;"
                      allowFullScreen
                      className="w-full h-full border-0 bg-black"
                    />
                  ) : parsedVideo.type === 'direct' ? (
                    <>
                      <video
                        ref={videoRef}
                        src={parsedVideo.videoUrl}
                        poster={activeVideo.posterUrl || undefined}
                        playsInline
                        muted={isMuted}
                        onEnded={() => {
                          setIsPlaying(false);
                          trackAnalytics('video_complete', {
                            videoId: activeVideo.id,
                          });
                        }}
                        className="w-full h-full object-contain"
                      />

                      {activeVideo.caption && showCaptions && (
                        <div className="absolute bottom-16 left-4 right-4 text-center pointer-events-none z-10">
                          <span className="bg-[#1A1612]/85 text-[#FAF8F5] text-xs px-3.5 py-1.5 rounded-xl backdrop-blur-xs font-medium inline-block shadow-md border border-[#C59B58]/30">
                            {activeVideo.caption}
                          </span>
                        </div>
                      )}

                      <div className="sf-player-controls absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/30 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity flex flex-col justify-between p-4 z-20">
                        <div className="flex items-center justify-between text-white text-xs font-semibold">
                          <span className="bg-black/60 backdrop-blur-xs px-2.5 py-1 rounded-md line-clamp-1 max-w-[70%]">
                            {activeVideo.title}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {activeVideo.isReferredKol && (
                              <span className="bg-[#C59B58] text-[#1A1612] px-2 py-0.5 rounded text-[10px] font-bold shadow-xs">
                                CTV giới thiệu
                              </span>
                            )}
                            <span className="bg-[#B88E4F] text-white px-2 py-0.5 rounded text-[10px] font-bold">
                              Cửa hàng đã duyệt
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between text-white">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={togglePlay}
                              aria-label={isPlaying ? 'Tạm dừng video' : 'Phát video'}
                              className="w-10 h-10 rounded-full bg-[#C59B58] hover:bg-[#B88E4F] flex items-center justify-center text-[#1A1612] transition-all shadow-md active:scale-95 cursor-pointer"
                            >
                              {isPlaying ? (
                                <Pause className="w-5 h-5 fill-current" />
                              ) : (
                                <Play className="w-5 h-5 fill-current ml-0.5" />
                              )}
                            </button>

                            <button
                              onClick={cycleSpeed}
                              className="h-8 px-2.5 rounded-xl bg-black/60 hover:bg-black/80 flex items-center gap-1 text-[11px] font-bold text-white transition-colors cursor-pointer"
                              title="Tốc độ phát"
                            >
                              <Gauge className="w-3.5 h-3.5" />
                              <span>{playbackSpeed}x</span>
                            </button>
                          </div>

                          <div className="flex items-center gap-2.5">
                            {activeVideo.caption && (
                              <button
                                onClick={() => setShowCaptions(!showCaptions)}
                                className={`w-8 h-8 rounded-full flex items-center justify-center text-white transition-colors cursor-pointer ${
                                  showCaptions ? 'bg-[#C59B58] text-[#1A1612]' : 'bg-black/60 hover:bg-black/80'
                                }`}
                                title={showCaptions ? 'Tắt phụ đề' : 'Bật phụ đề'}
                              >
                                <Subtitles className="w-4 h-4" />
                              </button>
                            )}

                            <button
                              onClick={toggleMute}
                              className="w-8 h-8 rounded-full bg-black/60 hover:bg-black/80 flex items-center justify-center text-white transition-colors cursor-pointer"
                              title={isMuted ? 'Bật âm thanh' : 'Tắt tiếng'}
                            >
                              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                            </button>

                            <button
                              onClick={handleFullscreen}
                              className="w-8 h-8 rounded-full bg-black/60 hover:bg-black/80 flex items-center justify-center text-white transition-colors cursor-pointer"
                              title="Toàn màn hình"
                            >
                              <Maximize2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>

                      {!isPlaying && (
                        <button
                          onClick={togglePlay}
                          aria-label="Phát video"
                          className="absolute inset-0 m-auto w-16 h-16 rounded-full bg-[#C59B58]/90 hover:bg-[#B88E4F] text-[#1A1612] flex items-center justify-center shadow-xl transition-all transform hover:scale-105 z-10 cursor-pointer"
                        >
                          <Play className="w-8 h-8 fill-current ml-1" />
                        </button>
                      )}
                    </>
                  ) : (
                    /* Social Video Link Fallback */
                    <div className="p-6 text-center text-white flex flex-col items-center justify-center gap-3">
                      <div className="w-14 h-14 rounded-2xl bg-[#C59B58]/20 border border-[#C59B58]/40 flex items-center justify-center text-[#C59B58]">
                        <Play className="w-7 h-7 fill-current ml-1" />
                      </div>
                      <div className="max-w-sm">
                        <div className="font-bold text-sm text-[#FAF8F5]">{activeVideo.title || 'Video trải nghiệm thực tế'}</div>
                        <p className="text-xs text-[#EAE4D7]/70 mt-1">Được đăng tải bởi Nhà sáng tạo đối tác đã hoàn thành thử nghiệm sản phẩm mẫu.</p>
                      </div>
                      {parsedVideo.directUrl && (
                        <a
                          href={parsedVideo.directUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-2 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#C59B58] hover:bg-[#B88E4F] text-[#1A1612] text-xs font-bold transition shadow-md"
                        >
                          <span>Mở xem video trên kênh CTV</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  )}
                </div>

                {/* Cột Phải: Thẻ Nhà Sáng Tạo & CTA Đặt Mua */}
                <div className="sf-creator-card @min-[760px]:col-span-5 bg-white rounded-xl p-4 border border-[#EAE4D7] space-y-4">
                  <div className="flex items-center gap-3">
                    {activeVideo.kol.avatarUrl ? (
                      <img
                        src={activeVideo.kol.avatarUrl}
                        alt={activeVideo.kol.name}
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).src = SCANMS_PLACEHOLDER;
                        }}
                        className="w-12 h-12 rounded-full border-2 border-[#C59B58] object-cover"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-[#F3EFE6] border-2 border-[#C59B58] flex items-center justify-center font-bold text-[#B88E4F]">
                        {activeVideo.kol.name.charAt(0)}
                      </div>
                    )}
                    <div>
                      <div className="font-bold text-sm text-[#1A1612] flex items-center gap-1">
                        {activeVideo.kol.name}
                        {activeVideo.kol.isVerified && <BadgeCheck className="w-4 h-4 text-[#B88E4F]" />}
                      </div>
                      <div className="text-xs text-[#7D715E]">{activeVideo.kol.badgeLabel}</div>
                    </div>
                  </div>

                  <div className="p-3 bg-[#FBF5EB] rounded-[8px] border border-[#EAE4D7] text-xs text-[#7D715E] leading-relaxed">
                    <div className="font-bold text-[#8C6226] mb-1 flex items-center gap-1.5">
                      <ShieldCheck className="w-3.5 h-3.5 text-[#B88E4F]" strokeWidth={2} />
                      Minh bạch tiếp thị
                    </div>
                    {activeVideo.kol.disclosure}. Video đánh giá trải nghiệm thực tế sau khi sử dụng mẫu thử từ gian hàng đối tác.
                  </div>

                  <div className="pt-2">
                    <div className="text-xs text-[#7D715E] mb-2 font-medium">Bạn thích video đánh giá này?</div>
                    <button
                      type="button"
                      onClick={() => handleBuyNow('video_card')}
                      className="w-full p-3 bg-[#FBF5EB] hover:bg-[#F3EFE6] border border-[#EEDFC6] hover:border-[#C59B58] rounded-xl flex items-center justify-between gap-3 transition-colors group cursor-pointer text-left"
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div className="w-9 h-9 rounded-xl bg-white border border-[#DEBE85] flex items-center justify-center text-[#B88E4F] shadow-xs shrink-0 group-hover:scale-105 group-hover:bg-[#FAF8F5] group-hover:border-[#B88E4F] transition-all">
                          <ShoppingBag className="w-4.5 h-4.5 text-[#B88E4F]" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-extrabold text-xs sm:text-sm text-[#1A1612] group-hover:text-[#B88E4F] transition-colors leading-snug">
                            Mua sản phẩm giới thiệu trong video
                          </div>
                          <div className="text-[11px] text-[#7D715E] font-medium mt-0.5 truncate">
                            Chính hãng từ {store?.name || 'Gian hàng đối tác'}
                          </div>
                        </div>
                      </div>

                      <div className="w-8 h-8 rounded-xl bg-white border border-[#EAE4D7] flex items-center justify-center text-[#B88E4F] shadow-2xs group-hover:border-[#C59B58] group-hover:bg-[#FBF5EB] transition-all shrink-0">
                        <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                      </div>
                    </button>
                  </div>
                </div>
              </div>
            );
          })() : (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#FAF8F5] px-3 py-2.5">
              <p className="text-xs text-[#7D715E]">Chưa có video từ nhà sáng tạo.</p>
              {(!currentUser || isKolUser) && sampleFeatureEnabled && sampleQuotaAvailable && (
                <button
                  type="button"
                  onClick={handleRequestSample}
                  disabled={isKolUser && !samplePartnerApproved}
                  title={isKolUser && !samplePartnerApproved ? sampleCooperationHint : undefined}
                  className="shrink-0 px-4 py-2.5 rounded-xl bg-[#C59B58] hover:bg-[#B88E4F] text-[#231D15] text-xs font-bold transition shadow-xs cursor-pointer flex items-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <Package className="w-4 h-4" />
                  <span>Đăng ký nhận mẫu</span>
                </button>
              )}
            </div>
          )}
        </section>


        <CustomerReviews reviews={reviews} />
        </div>
      </main>

      {reportProductId === product.id && (
        <ProductReportDialog
          productId={product.id}
          title={product.title}
          variant={selectedVariantIsReal ? selectedVariant ?? undefined : undefined}
          onClose={() => setReportProductId(null)}
        />
      )}

      {analyticsConsent === null && (
        <aside
          role="dialog"
          aria-label="Lựa chọn quyền riêng tư"
          className="fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-2xl rounded-2xl border border-[#EAE4D7] bg-white p-4 shadow-xl sm:flex sm:items-center sm:justify-between sm:gap-5"
        >
          <p className="text-sm leading-6 text-[#7D715E]">
            SCANMS chỉ gửi thống kê sử dụng không chứa thông tin định danh khi bạn đồng ý.
            Bạn vẫn xem và mua hàng bình thường nếu từ chối.
          </p>
          <div className="mt-3 flex shrink-0 gap-2 sm:mt-0">
            <button
              type="button"
              onClick={() => {
                window.localStorage.setItem('scanms_analytics_consent', 'denied');
                setAnalyticsConsent('denied');
              }}
              className="rounded-xl border border-[#EAE4D7] px-4 py-2 text-xs font-bold text-[#7D715E] hover:bg-[#F3EFE6]"
            >
              Chỉ cần thiết
            </button>
            <button
              type="button"
              onClick={() => {
                window.localStorage.setItem('scanms_analytics_consent', 'granted');
                setAnalyticsConsent('granted');
              }}
              className="rounded-xl bg-[#EBD08C] px-4 py-2 text-xs font-bold text-white hover:bg-[#DEC07A]"
            >
              Cho phép thống kê
            </button>
          </div>
        </aside>
      )}


      <div className="lg:hidden fixed bottom-0 left-0 right-0 z-20 grid grid-cols-[minmax(96px,1fr)_40px_40px_minmax(96px,1.2fr)] items-center gap-1 border-t border-[#EAE4D7] bg-white/95 px-2 py-2 shadow-[0_-5px_18px_rgba(35,29,21,0.08)] backdrop-blur-md">
        <div className="min-w-0 pl-1">
          <div className="truncate text-[10px] text-[#7D715E]">
            {selectedVariant ? `Phân loại: ${selectedVariant.name}` : 'Tạm tính tiền hàng'}
          </div>
          <div className="truncate text-sm font-extrabold text-[#8C6226]">
            {finalTotal.toLocaleString('vi-VN')} ₫
          </div>
        </div>
        <button
          type="button"
          onClick={handleOpenChat}
          aria-label="Nhắn với cửa hàng"
          title="Nhắn với cửa hàng"
          className="grid h-10 w-10 place-items-center rounded-xl border border-[#EAE4D7] bg-white text-[#8C6226] hover:bg-[#FBF5EB]"
        >
          <MessageSquare className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={currentStock <= 0 || !product.canPurchase || !product.isActive || product.status === 'INACTIVE'}
          onClick={handleAddProductToCart}
          aria-label="Thêm vào giỏ hàng"
          title="Thêm vào giỏ hàng"
          className="grid h-10 w-10 place-items-center rounded-xl border border-[#C59B58] bg-[#FBF5EB] text-[#8C6226] hover:bg-[#F3EFE6] disabled:border-[#EAE4D7] disabled:text-[#7D715E]"
        >
          <ShoppingCart className="h-4 w-4" />
        </button>
        <button
          type="button"
          disabled={currentStock <= 0 || !product.canPurchase || !product.isActive || product.status === 'INACTIVE'}
          onClick={() => handleBuyNow('mobile_sticky')}
          className="flex h-10 min-w-0 items-center justify-center gap-1 rounded-xl bg-[#C59B58] px-2 text-[11px] font-bold text-[#231D15] hover:bg-[#B88E4F] disabled:bg-[#EAE4D7] disabled:text-[#7D715E]"
        >
          <ShoppingBag className="h-4 w-4 shrink-0" />
          <span className="truncate">{currentStock > 0 ? 'Mua ngay' : 'Hết hàng'}</span>
        </button>
      </div>


      {isCheckoutOpen && product && store && (
        <GuestCheckoutModal
          isOpen={isCheckoutOpen && (activeVariants.length === 0 || selectedVariantIsReal)}
          onClose={handleCloseCheckout}
          product={{
            id: product.id,
            title: product.title,
            sku: currentSku,
            price: currentPrice,
            originalPrice: product.originalPrice || undefined,
            imageUrl: selectedVariant?.imageUrl || displayImage || gallery[0] || product.imageUrl || undefined,
            stockQuantity: currentStock,
            variants: activeVariants,
          }}
          store={{
            id: store.id,
            name: store.name,
            slug: store.slug,
            policyReturn: policies?.returnPolicy,
            policyWarranty: policies?.warranty,
            policyShipping: policies?.shipping,
          }}
          initialVariantId={selectedVariant?.id}
          initialQuantity={quantity}
          onOrderPlaced={(order) => {
            if (order.paymentMethod === 'PAYOS') return;
            trackAnalytics('order_complete', {
              orderId: order.orderId,
              orderCode: order.publicOrderCode,
              total: order.totalAmount,
            });
          }}
          onPaymentConfirmed={(order) => {
            trackAnalytics('order_complete', {
              orderId: order.orderId,
              orderCode: order.publicOrderCode,
              total: order.totalAmount,
            });
          }}
        />
      )}
    </div>
  );
}
