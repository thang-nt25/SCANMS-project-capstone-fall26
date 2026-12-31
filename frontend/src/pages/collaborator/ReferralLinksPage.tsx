import { referralChannels } from './referralChannels';
import { linkShareWarning } from '@/services/referral-links.service';
import { ToolkitMenu } from './ToolkitMenu';
import { ToolkitMetrics } from './ToolkitLayout';
import { ChevronsUpDown, ChevronUp, ChevronLeft, History, Filter, Share2, Clock3, CircleCheck, CircleX } from 'lucide-react';
import { ExclusiveOfferModal, preloadDealStore } from '../../components/chat/ExclusiveOfferModal';
import { useImperativeHandle, type Ref, useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { DealKpiProgress } from '@/components/affiliate/DealKpiProgress';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import api from '../../services/api';
import {
  Link2, Tag,
  Eye, SlidersHorizontal,
  Copy,
  Check,
  ExternalLink,
  Info, Plus,
  PauseCircle,
  Trash2,
  Search,
  AlertCircle,
  CheckCircle2,
  TrendingUp,

  MousePointerClick,
  ShoppingBag,
  Layers,
  Handshake,
  X,
  Loader2,
  Store,
  Download,
  ShieldAlert,
  ChevronDown,
  ChevronRight,
  Clock,
  ArrowRight, LayoutGrid,
  PackageSearch,
} from 'lucide-react';
import { referralLinksService } from '../../services/referral-links.service';
import type {
  ReferralLinkItem,
  EligibleProduct,
} from '../../services/referral-links.service';
import '../../components/media/link-dialogs.css';
import { SubmitKolVideoModal } from '../../components/media/SubmitKolVideoModal';
import { ConfirmModal } from '../../components/ui/ConfirmModal';
import { Select } from '../../components/ui/Select';
import { toast } from '../../utils/toast';
import { ReferralLinkActions } from './ReferralLinkActions';
import { Modal } from '../../components/ui/Modal';
import { ReferralShareDialog } from './ReferralShareDialog';
import { ReferralAnalyticsDialog, getChannelLabel } from './ReferralAnalyticsDialog';
import { ReferralLinkSetup } from './ReferralLinkSetup';
import { getSafeProductImageUrl, handleProductImageError } from '@/utils/marketplace.utils';

import QRCode from 'qrcode';

function useQrDataUrl(value?: string | null) {
  const [dataUrl, setDataUrl] = useState('');
  const [qrLoading, setQrLoading] = useState(false);
  const [qrError, setQrError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);

  const retry = useCallback(() => {
    setRetryCount((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let active = true;
    setDataUrl('');
    setQrError(false);

    if (!value) {
      setQrLoading(false);
      return () => {
        active = false;
      };
    }

    setQrLoading(true);
    QRCode.toDataURL(value, {
      margin: 4,
      width: 512,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#1A1612',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) {
          setDataUrl(url);
          setQrLoading(false);
        }
      })
      .catch((err) => {
        console.error('Lỗi sinh ảnh QR nội bộ:', err);
        if (active) {
          setDataUrl('');
          setQrLoading(false);
          setQrError(true);
        }
      });

    return () => {
      active = false;
    };
  }, [value, retryCount]);

  return { dataUrl, qrLoading, qrError, retry };
}

export default function ReferralLinksPage({
  view = 'all',
  dealAction,
}: {
  dealAction?: Ref<() => void>;
  view?: 'all' | 'links' | 'deals';
} = {}) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedLinkStore, setLinkStoreFilter] = useState(searchParams.get('storeId') || '');
  const requestedLinkStore = searchParams.get('storeId');
  useEffect(() => {
    setLinkStoreFilter(requestedLinkStore || '');
    setPage(1);
  }, [requestedLinkStore]);
  const [linkStores, setLinkStores] = useState<Array<{ id: string; name: string }>>([]);
  const linkStoreFilter = selectedLinkStore;
  const selectLinkStore = (storeId: string) => {
    setLinkStoreFilter(storeId);
    setPage(1);
    setSearchParams(current => {
      const next = new URLSearchParams(current);
      if (storeId) next.set('storeId', storeId);
      else next.delete('storeId');
      return next;
    });
  };
  const fetchingLinks = useRef(false);
  const [syncRevision, setSyncRevision] = useState(0);
  const [links, setLinks] = useState<ReferralLinkItem[]>([]);
  const [totalLinks, setTotalLinks] = useState(0);
  const [linkSummary, setLinkSummary] = useState<{ totalClicks: number; uniqueClicks: number; totalOrders: number } | null>(null);
  const [linkDetails, setLinkDetails] = useState<ReferralLinkItem | null>(null);
  const requestVersion = useRef(0);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);


  const [searchQuery, setSearchQuery] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<string>('');
  const [selectedChannel, setSelectedChannel] = useState<string>('');

  const [columnSort, setColumnSort] = useState<{index:number; desc:boolean} | null>(null);
  const [page, setPage] = useState(1);
  const limit = 10;
  const batchSize = 50;
  const batch = Math.floor((page - 1) * limit / batchSize) + 1;
  const [loadedBatch, setLoadedBatch] = useState(1);
  const pageCount = Math.ceil(totalLinks / limit);
  const pageNumbers = Array.from({ length: Math.min(5, pageCount) }, (_, i) =>
    Math.max(1, Math.min(page - 2, pageCount - 4)) + i);
  const offset = ((page - 1) * limit) % batchSize;
  const displayLinks = links.filter(link => !selectedStatus || link.status === selectedStatus)
    .slice(offset, offset + limit);
  if (columnSort) {
    const { index, desc } = columnSort;
    const value = (l: ReferralLinkItem) => [l.product?.title, l.shortCode, l.channel, l.destinationLabel || l.status][index] || '';
    displayLinks.sort((a,b) => (desc ? -1 : 1) * (index === 4 ? a.totalClicks - b.totalClicks
      : index === 5 ? a.totalOrders - b.totalOrders
      : value(a).localeCompare(value(b), 'vi', { numeric: true })));
  }
  const confirmedStatuses = useRef(new Map<string, Pick<ReferralLinkItem, 'status' | 'updatedAt'>>());

  const linksTable = useRef<HTMLDivElement>(null);
  const [reservedHeight, setReservedHeight] = useState<number>();
  useEffect(() => {
    const timer = window.setTimeout(() => { setAppliedSearch(searchQuery.trim()); setPage(1); }, 300);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);


  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const closeCreateModal = () => {
    setIsCreateModalOpen(false);
  };
  const [createLinkStep, setCreateLinkStep] = useState<1 | 2>(1);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isAnalyticsModalOpen, setIsAnalyticsModalOpen] = useState(false);
  const [selectedLinkForAnalytics, setSelectedLinkForAnalytics] = useState<ReferralLinkItem | null>(null);

  const [selectedLinkForQr, setSelectedLinkForQr] = useState<ReferralLinkItem | null>(null);
  const [selectedLinkForDelete, setSelectedLinkForDelete] = useState<ReferralLinkItem | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [isSubmitVideoModalOpen, setIsSubmitVideoModalOpen] = useState(false);



  const [eligibleProducts, setEligibleProducts] = useState<EligibleProduct[]>([]);
  const [approvedDealStoreIds, setApprovedDealStoreIds] = useState<Set<string>>(new Set());
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [loadingMoreProducts, setLoadingMoreProducts] = useState(false);
  const [eligibleProductsPage, setEligibleProductsPage] = useState(1);
  const [hasMoreEligibleProducts, setHasMoreEligibleProducts] = useState(false);
  const [loadProductsError, setLoadProductsError] = useState<string | null>(null);
  const [modalProductSearch, setModalProductSearch] = useState('');
  const [modalShopFilter, setModalShopFilter] = useState('ALL');
  const [modalCategoryFilter, setModalCategoryFilter] = useState('ALL');
  const [selectedProduct, setSelectedProduct] = useState<EligibleProduct | null>(null);
  const [createFromDealId, setCreateFromDealId] = useState<string | null>(null);
  const [dealProposals, setDealProposals] = useState<any[]>([]);
  const [dealFilter, setDealFilter] = useState<'ALL' | 'ACTIVE' | 'PENDING' | 'ENDED'>('ALL');
  const [dealSearch, setDealSearch] = useState('');
  const [dealProposalProduct, setDealProposalProduct] = useState<EligibleProduct | null>(null);
  const [dealPickerOpen, setDealPickerOpen] = useState(false);
  const [dealProductSearch, setDealProductSearch] = useState('');
  const [loadingDealProposals, setLoadingDealProposals] = useState(false);
  const [deletingDealId, setDeletingDealId] = useState<string | null>(null);
  const [dealToDelete, setDealToDelete] = useState<any | null>(null);

  const [dealStoreFilter, setDealStoreFilter] = useState<string>('ALL');
  const dealStoreOptions = useMemo(() => {
    const map = new Map<string, { id: string; name: string }>();
    for (const deal of dealProposals) {
      const sid = deal.storeId || deal.store?.id || 'unknown';
      if (!map.has(sid)) {
        map.set(sid, { id: sid, name: deal.store?.name || 'Cửa hàng đối tác' });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }, [dealProposals]);

  const dealStats = useMemo(() => {
    const total = dealProposals.length;
    const approved = dealProposals.filter((d) => d.status === 'APPROVED' && d.isCurrentDeal && !d.closedAt).length;
    const pending = dealProposals.filter((d) => d.status === 'PENDING' || d.status === 'PENDING_ADMIN_APPROVAL').length;
    const ended = dealProposals.filter(d => Boolean(d.closedAt)).length;
    return { total, approved, pending, ended };
  }, [dealProposals]);
  const visibleDeals = useMemo(() => {
    const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
    const search = normalize(dealSearch.trim());
    return dealProposals.filter(deal => {
      const matchesGroup = dealFilter === 'ALL'
        || dealFilter === 'ENDED' && Boolean(deal.closedAt)
        || dealFilter === 'ACTIVE' && deal.status === 'APPROVED' && deal.isCurrentDeal && !deal.closedAt
        || dealFilter === 'PENDING' && (deal.status === 'PENDING' || deal.status === 'PENDING_ADMIN_APPROVAL');
      const sid = deal.storeId || deal.store?.id || 'unknown';
      const matchesStore = dealStoreFilter === 'ALL' || sid === dealStoreFilter;
      return matchesGroup && matchesStore && normalize(`${deal.product?.title ?? ''} ${deal.store?.name ?? ''}`).includes(search);
    });
  }, [dealProposals, dealFilter, dealSearch, dealStoreFilter]);

  const [dealPage, setDealPage] = useState(1);
  useEffect(() => setDealPage(1), [dealSearch, dealStoreFilter, dealFilter]);
  const dealsPerPage = 10;
  const dealPages = Math.max(1, Math.ceil(visibleDeals.length / dealsPerPage));
  const currentDealPage = Math.min(dealPage, dealPages);
  const pendingProductIds = useMemo(() => new Set(
    dealProposals.filter(d => d.status === 'PENDING').map(d => d.productId)
  ), [dealProposals]);

  // Warm only the next page, after rapid filter changes have settled.
  useEffect(() => {
    if (view === 'links' || currentDealPage >= dealPages) return;
    const timer = window.setTimeout(() => {
      const start = currentDealPage * dealsPerPage;
      const urls = new Set(visibleDeals.slice(start, start + dealsPerPage)
        .map(d => getSafeProductImageUrl(d.product?.imageUrl)));
      for (const url of urls) {
        if (!url) continue;
        const image = new Image();
        image.fetchPriority = 'low';
        image.decoding = 'async';
        image.src = url;
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [view, visibleDeals, currentDealPage, dealPages]);
  const [customExpiresAt, setCustomExpiresAt] = useState<string>('');
  const [formChannel, setFormChannel] = useState<string>('');
  const [formLabel, setFormLabel] = useState('');
  const [formTouched, setFormTouched] = useState<{ product?: boolean; label?: boolean }>({});

  const [utmCampaign, setUtmCampaign] = useState('');
  const [utmContent, setUtmContent] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [createdSuccessLink, setCreatedSuccessLink] = useState<ReferralLinkItem | null>(null);
  const createdQrTargetUrl = useMemo(() => {
    if (!createdSuccessLink?.shortUrl) return '';
    return createdSuccessLink.shortUrl.includes('?')
      ? `${createdSuccessLink.shortUrl}&via=qr`
      : `${createdSuccessLink.shortUrl}?via=qr`;
  }, [createdSuccessLink?.shortUrl]);

  const selectedQrTargetUrl = useMemo(() => {
    if (!selectedLinkForQr?.shortUrl) return '';
    return selectedLinkForQr.shortUrl.includes('?')
      ? `${selectedLinkForQr.shortUrl}&via=qr`
      : `${selectedLinkForQr.shortUrl}?via=qr`;
  }, [selectedLinkForQr?.shortUrl]);

  const {
    dataUrl: createdQrDataUrl,
    qrLoading: createdQrLoading,
    qrError: createdQrError,
    retry: retryCreatedQr,
  } = useQrDataUrl(createdQrTargetUrl);

  const {
    dataUrl: selectedQrDataUrl,
    qrLoading: selectedQrLoading,
    qrError: selectedQrError,
    retry: retrySelectedQr,
  } = useQrDataUrl(selectedQrTargetUrl);

  const [qrPngSize, setQrPngSize] = useState<512 | 1024 | 2048>(1024);
  const [isDownloadingQr, setIsDownloadingQr] = useState<boolean>(false);
  const [qrDownloadError, setQrDownloadError] = useState<string | null>(null);
  const [isDownloadingSuccessQr, setIsDownloadingSuccessQr] = useState<boolean>(false);
  const [successQrDownloadError, setSuccessQrDownloadError] = useState<string | null>(null);


  const handleDownloadQr = async (format: 'png' | 'svg') => {
    if (!selectedLinkForQr) return;
    try {
      setIsDownloadingQr(true);
      setQrDownloadError(null);
      await referralLinksService.downloadQrCode(
        selectedLinkForQr.id,
        selectedLinkForQr.shortCode,
        format,
        qrPngSize,
      );

      setSelectedLinkForQr((prev) =>
        prev ? { ...prev, qrDownloadCount: (prev.qrDownloadCount || 0) + 1 } : null
      );
      setLinks((prev) =>
        prev.map((l) =>
          l.id === selectedLinkForQr.id
            ? { ...l, qrDownloadCount: (l.qrDownloadCount || 0) + 1 }
            : l
        )
      );
    } catch (err: any) {
      console.error('Lỗi khi tải mã QR từ máy chủ:', err);
      const msg =
        err?.response?.data?.message ||
        (err?.response?.status === 429
          ? 'Vượt quá giới hạn tải mã QR (tối đa 20 lượt tải/phút). Vui lòng thử lại sau.'
          : 'Không thể tải mã QR từ máy chủ. Vui lòng kiểm tra quyền và trạng thái liên kết.');
      setQrDownloadError(msg);
    } finally {
      setIsDownloadingQr(false);
    }
  };


  const handleDownloadSuccessQr = async (linkItem: ReferralLinkItem) => {
    try {
      setIsDownloadingSuccessQr(true);
      setSuccessQrDownloadError(null);
      await referralLinksService.downloadQrCode(
        linkItem.id,
        linkItem.shortCode,
        'png',
        1024,
      );
      setLinks((prev) =>
        prev.map((l) =>
          l.id === linkItem.id
            ? { ...l, qrDownloadCount: (l.qrDownloadCount || 0) + 1 }
            : l
        )
      );
    } catch (err: any) {
      console.error('Lỗi khi tải mã QR sau khi tạo:', err);
      const msg =
        err?.response?.data?.message ||
        (err?.response?.status === 429
          ? 'Vượt quá giới hạn tải mã QR (tối đa 20 lượt tải/phút). Vui lòng thử lại sau.'
          : 'Không thể tải mã QR chuẩn 1024×1024 từ máy chủ. Vui lòng thử lại.');
      setSuccessQrDownloadError(msg);
    } finally {
      setIsDownloadingSuccessQr(false);
    }
  };


  const hasOpenModal = isCreateModalOpen || isQrModalOpen || isAnalyticsModalOpen;


  const handleOpenAnalytics = (link: ReferralLinkItem) => {
    setSelectedLinkForAnalytics(link);
    setIsAnalyticsModalOpen(true);
  };

  const availableShops = useMemo(() => {
    const shopMap = new Map<string, { id: string; name: string }>();
    eligibleProducts.forEach((p) => {
      if (p.store?.id) {
        shopMap.set(p.store.id, { id: p.store.id, name: p.store.name });
      }
    });
    return Array.from(shopMap.values());
  }, [eligibleProducts]);


  const availableCategories = useMemo(() => {
    const cats = new Set<string>();
    eligibleProducts.forEach((p) => {
      if (p.categoryName && p.categoryName.trim()) {
        cats.add(p.categoryName.trim());
      }
    });
    return Array.from(cats);
  }, [eligibleProducts]);


  const filteredEligibleProducts = useMemo(() => {
    return eligibleProducts.filter((p) => {
      if (modalShopFilter !== 'ALL' && p.store?.id !== modalShopFilter) {
        return false;
      }
      if (modalCategoryFilter !== 'ALL' && p.categoryName !== modalCategoryFilter) {
        return false;
      }
      if (modalProductSearch.trim()) {
        const q = modalProductSearch.trim().toLowerCase();
        const matchTitle = p.title?.toLowerCase().includes(q);
        const matchSku = p.sku?.toLowerCase().includes(q);
        const matchCat = p.categoryName?.toLowerCase().includes(q);
        const matchStore = p.store?.name?.toLowerCase().includes(q);
        if (!matchTitle && !matchSku && !matchCat && !matchStore) {
          return false;
        }
      }
      return true;
    });
  }, [eligibleProducts, modalShopFilter, modalCategoryFilter, modalProductSearch]);


  const productLinksCount = useMemo(() => {
    if (!selectedProduct) return 0;
    return links.filter(
      (l) => l.productId === selectedProduct.id && l.status !== 'BLOCKED'
    ).length;
  }, [selectedProduct, links]);


  const productRemainingQuota = Math.max(0, 20 - productLinksCount);


  const formValidationErrors = useMemo(() => {
    const errors: { product?: string; label?: string } = {};
    if (formTouched.product && !selectedProduct) {
      errors.product = 'Vui lòng chọn một sản phẩm tiếp thị.';
    }
    return errors;
  }, [formTouched, selectedProduct, formLabel]);


  const isSubmitDisabled = useMemo(() => {
    if (!selectedProduct) return true;
    if (!formChannel || !formLabel.trim()) return true;
    if (productRemainingQuota <= 0) return true;
    if (isSubmitting) return true;
    return false;
  }, [selectedProduct, formLabel, productRemainingQuota, isSubmitting, formChannel]);

  useEffect(() => {
    if (window.self === window.top) return;

    window.parent.postMessage(
      { type: 'SCANMS_REFERRAL_MODAL_STATE', open: hasOpenModal },
      window.location.origin,
    );

    return () => {
      if (hasOpenModal) {
        window.parent.postMessage(
          { type: 'SCANMS_REFERRAL_MODAL_STATE', open: false },
          window.location.origin,
        );
      }
    };
  }, [hasOpenModal]);


  const fetchLinks = useCallback(async (silent = false) => {
    fetchingLinks.current = true;
    const version = ++requestVersion.current;
    if (!silent) setErrorMsg(null);
    try {
      const res = await referralLinksService.getMyLinks({
        storeId: linkStoreFilter || undefined,
        page: batch,
        limit: batchSize,
        status: selectedStatus || undefined,
        channel: selectedChannel || undefined,
        search: appliedSearch || undefined,
      });
      if (version !== requestVersion.current) return;
      // A cached list can predate the PATCH, even when requested after it.
      const freshRows = res.data.map(row => {
        const confirmed = confirmedStatuses.current.get(row.id);
        if (!confirmed) return row;
        if (row.status !== 'BLOCKED' && row.status !== 'EXPIRED' &&
            Date.parse(row.updatedAt ?? '') < Date.parse(confirmed.updatedAt ?? '')) {
          return { ...row, ...confirmed };
        }
        confirmedStatuses.current.delete(row.id);
        return row;
      });
      setReservedHeight(undefined);
      setLoadedBatch(batch);
      setLinks(freshRows);
      setTotalLinks(res.meta.total);
      setPage(current => Math.min(current, Math.max(1, Math.ceil(res.meta.total / limit))));
      setLinkSummary(res.summary || null);
      setErrorMsg(null);
    } catch (err: any) {
      if (!silent && version === requestVersion.current) setErrorMsg(err.message || 'Không thể tải danh sách liên kết tiếp thị');
    } finally {
      if (version === requestVersion.current) { fetchingLinks.current = false; setLoading(false); }
    }
  }, [batch, limit, batchSize, selectedStatus, selectedChannel, appliedSearch, linkStoreFilter, view]);

  // Provisioning and store options must never block the list or its totals.
  useEffect(() => {
    if (view === 'deals') return;
    let disposed = false;
    let busy = false;
    const sync = async () => {
      if (disposed || busy || document.hidden) return;
      busy = true;
      void api.get('/store-collaborators/my-invitations').then(response => {
        const stores = response?.data?.data ?? response?.data ?? response;
        if (!disposed && Array.isArray(stores)) {
          setLinkStores(stores.filter(item => item.status === 'APPROVED').map(item => ({
            id: item.storeId, name: item.store?.name || 'Cửa hàng đối tác',
          })));
        }
      }).catch(error => console.warn('Không thể tải cửa hàng', error));
      try {
        const created = await referralLinksService.syncCooperationLinks();
        if (!disposed && created > 0) setSyncRevision(n => n + 1);
      } catch (error) {
        console.warn('Không thể đồng bộ liên kết', error);
      } finally { busy = false; }
    };
    const start = window.setTimeout(() => {
      void sync();
    }, 0);
    const timer = window.setInterval(sync, 60_000);
    return () => { disposed = true; clearTimeout(start); clearInterval(timer); };
  }, [view]);

  useEffect(() => {
    let disposed = false;
    queueMicrotask(() => { if (!disposed) void fetchLinks(); });
    return () => { disposed = true; requestVersion.current++; };
  }, [fetchLinks, syncRevision]);

  useEffect(() => {
    const refresh = () => {
      if (!document.hidden && !fetchingLinks.current) void fetchLinks(true);
    };
    // A click may still be queued when the user switches back to this tab.
    let followUp: number;
    const resume = () => {
      clearTimeout(followUp);
      if (document.hidden) return;
      refresh();
      followUp = window.setTimeout(refresh, 1800);
    };
    const timer = window.setInterval(refresh, 5000);
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('focus', resume);
    return () => {
      clearTimeout(followUp);
      clearInterval(timer);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('focus', resume);
    };
  }, [fetchLinks]);

  const fetchingDeals = useRef(false);
  const fetchDealProposals = useCallback(async () => {
    if (fetchingDeals.current) return;
    fetchingDeals.current = true;
    setLoadingDealProposals(true);
    try {
      setDealProposals(await referralLinksService.getMyExclusiveDeals());
    } catch (err) {
      console.error('Không thể tải trạng thái Exclusive Deal:', err);
    } finally {
      fetchingDeals.current = false;
      setLoadingDealProposals(false);
    }
  }, []);

  useEffect(() => {
    fetchDealProposals();
  }, [fetchDealProposals]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setAppliedSearch(searchQuery.trim());
  };


  const catalogPending = useRef(false);
  const catalogReadyAt = useRef(0);
  const loadEligibleProductsAndCampaigns = useCallback(async () => {
    if (catalogPending.current) return;
    catalogPending.current = true;
    catalogReadyAt.current = 0;
    setLoadingProducts(true);
    setLoadingMoreProducts(false);
    setEligibleProductsPage(1);
    setHasMoreEligibleProducts(false);
    setLoadProductsError(null);
    try {
      const [prodsRes, cooperationsRes] = await Promise.allSettled([
        referralLinksService.getEligibleProducts({ page: 1, limit: 100 }),
        api.get('/store-collaborators/my-invitations', { headers: { 'x-skip-cache': '1' } }),
      ]);

      if (cooperationsRes.status === 'fulfilled') {
        const body: any = cooperationsRes.value?.data ?? cooperationsRes.value;
        setApprovedDealStoreIds(new Set(
          (Array.isArray(body) ? body : [])
            .filter((relation: any) => relation.status === 'APPROVED')
            .map((relation: any) => relation.storeId),
        ));
      } else {
        setApprovedDealStoreIds(new Set());
        setLoadProductsError('Không thể kiểm tra trạng thái hợp tác. Vui lòng thử lại.');
      }

      if (prodsRes.status === 'fulfilled') {
        if (cooperationsRes.status === 'fulfilled') catalogReadyAt.current = Date.now();
        setEligibleProducts(prodsRes.value || []);
        setHasMoreEligibleProducts(prodsRes.value.length === 100);
      } else {
        const err = prodsRes.reason;
        setLoadProductsError(
          err?.response?.data?.message || err?.message || 'Không thể tải danh mục sản phẩm từ Cửa hàng'
        );
      }

    } catch (err: any) {
      setLoadProductsError(err?.message || 'Lỗi không xác định khi tải dữ liệu tiếp thị');
    } finally {
      catalogPending.current = false;
      setLoadingProducts(false);
    }
  }, []);

  const prepareDealCatalog = useCallback(() => {
    if (Date.now() - catalogReadyAt.current >= 15000) void loadEligibleProductsAndCampaigns();
  }, [loadEligibleProductsAndCampaigns]);

  useEffect(() => {
    if (view === 'deals') prepareDealCatalog();
  }, [view, prepareDealCatalog]);


  useEffect(() => {
    const handleOpenSubmitVideoEvent = () => {
      setIsSubmitVideoModalOpen(true);
    };

    window.addEventListener('scanms_open_submit_video', handleOpenSubmitVideoEvent);

    return () => {
      window.removeEventListener('scanms_open_submit_video', handleOpenSubmitVideoEvent);
    };
  }, []);

  useEffect(() => {
    const campId = searchParams.get('campaignId');
    const storeId = searchParams.get('storeId');
    const shouldCreate = Boolean(campId) || searchParams.get('openCreate') === '1';

    if (shouldCreate) {
      const openWithContext = async () => {
        setCreateFromDealId(null);
        setCreateLinkStep(1);
        setIsCreateModalOpen(true);
        setCreatedSuccessLink(null);
        setSelectedProduct(null);

        setCustomExpiresAt('');
        setModalProductSearch('');
        setModalCategoryFilter('ALL');
        setFormChannel('');
        setFormLabel('');
        setUtmCampaign('');
        setUtmContent('');
        setFormTouched({});
        if (storeId) {
          setModalShopFilter(storeId);
        }
        await loadEligibleProductsAndCampaigns();
      };
      openWithContext();
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.delete('openCreate');
        next.delete('storeId');
        next.delete('productId');
        next.delete('campaignId');
        return next;
      }, { replace: true });
    }
  }, [searchParams, setSearchParams]);


  const handleSelectProduct = (prod: EligibleProduct) => {
    setCreateFromDealId(null);
    setSelectedProduct(prod);

    setCustomExpiresAt('');
    if (selectedProduct?.id !== prod.id) {
      setUtmCampaign('');
      setUtmContent('');
    }
    setFormTouched((prev) => ({ ...prev, product: true }));
    if (selectedProduct?.id !== prod.id || !formLabel.trim()) {
      setFormLabel(prod.title.slice(0, 150));
    }
  };

  const loadMoreEligibleProducts = async () => {
    if (loadingMoreProducts || !hasMoreEligibleProducts) return;
    const nextPage = eligibleProductsPage + 1;
    setLoadingMoreProducts(true);
    setLoadProductsError(null);
    try {
      const nextProducts = await referralLinksService.getEligibleProducts({ page: nextPage, limit: 100 });
      setEligibleProducts((current) => {
        const seen = new Set(current.map((product) => product.id));
        return [...current, ...nextProducts.filter((product) => !seen.has(product.id))];
      });
      setEligibleProductsPage(nextPage);
      setHasMoreEligibleProducts(nextProducts.length === 100);
    } catch (err: any) {
      setLoadProductsError(
        err?.response?.data?.message || err?.message || 'Không thể tải thêm sản phẩm',
      );
    } finally {
      setLoadingMoreProducts(false);
    }
  };

  const openExclusiveDealDialog = (product: EligibleProduct) => { setDealProposalProduct(product); };

  const openDealRevision = (deal: any) => {
    const existingProduct = eligibleProducts.find((product) => product.id === deal.productId);
    const product: EligibleProduct = existingProduct ?? {
      id: deal.productId,
      title: deal.product?.title || 'Sản phẩm',
      sku: '',
      categoryName: null,
      imageUrl: deal.product?.imageUrl || null,
      originalPrice: null,
      price: deal.product?.price ?? 0,
      customCommissionRate: deal.publicCommissionRate ?? null,
      stockQuantity: 0,
      store: {
        id: deal.storeId,
        name: deal.store?.name || 'Shop',
        slug: '',
        defaultCommissionRate: deal.publicCommissionRate ?? 0,
      },
      estimatedCommissionRate: Number(deal.publicCommissionRate ?? 0),
      estimatedCommissionAmount: 0,
    };
    openExclusiveDealDialog(product);
  };

  const handleDeleteDeal = (deal: any) => {
    if (deal.status === 'APPROVED' || deal.closedAt) {
      toast.error('Deal đã duyệt được giữ làm lịch sử đối soát. Hãy trao đổi với Shop để xem xét KPI thay vì xoá.');
      return;
    }
    setDealToDelete(deal);
  };

  const handleConfirmDeleteDeal = async () => {
    if (!dealToDelete) return;
    setDeletingDealId(dealToDelete.id);
    try {
      await referralLinksService.deleteExclusiveDeal(dealToDelete.id);
      setDealProposals((prev) => prev.filter((d) => d.id !== dealToDelete.id));
      toast.success(dealToDelete.status === 'REJECTED' ? 'Đã xóa đề xuất.' : 'Đã thu hồi đề xuất deal.');
      setDealToDelete(null);
      void fetchLinks(true);
    } catch (err: any) {
      console.error('Lỗi khi xóa đề xuất deal:', err);
      toast.error(err?.response?.data?.message || err?.message || 'Không thể xóa đề xuất deal lúc này.');
    } finally {
      setDeletingDealId(null);
    }
  };


  const handleCreateSubmit = async () => {
    if (createLinkStep !== 2 || isSubmitDisabled) return;

    setFormTouched({ product: true, label: true });

    if (!selectedProduct) {
      console.log('[ReferralLinksPage] Rejected: No selectedProduct');
      return;
    }
    if (!formLabel.trim()) {
      console.log('[ReferralLinksPage] Rejected: No formLabel');
      return;
    }
    if (productRemainingQuota <= 0) {
      toast.warning('Bạn đã đạt giới hạn tối đa 20 liên kết cho sản phẩm này.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      console.log('[ReferralLinksPage] Calling referralLinksService.createLink...');
      const newLink = await referralLinksService.createLink({
        productId: selectedProduct.id,
        exclusiveDealId: createFromDealId || undefined,
        channel: formChannel,
        label: formLabel.trim(),
        expiresAt: customExpiresAt ? new Date(customExpiresAt).toISOString() : undefined,
        utmSource: formChannel.toLowerCase(),
        utmMedium: 'creator',
        utmCampaign: utmCampaign.trim() || undefined,
        utmContent: utmContent.trim() || undefined,
      });

      console.log('[ReferralLinksPage] createLink success! newLink:', newLink);
      setCreatedSuccessLink(newLink);
      if (!selectedStatus && !selectedChannel && !linkStoreFilter && !appliedSearch &&
          !links.some(row => row.id === newLink.id)) setTotalLinks(count => count + 1);
      toast.success('Tạo liên kết tiếp thị thành công!');
      fetchLinks();
    } catch (err: any) {
      console.error('[ReferralLinksPage] createLink failed:', err);
      toast.error(err.response?.data?.message || err.message || 'Lỗi khi tạo liên kết tiếp thị');
    } finally {
      setIsSubmitting(false);
    }
  };

  const canShare = (link: ReferralLinkItem) => {
    const warning = linkShareWarning(link);
    if (warning) toast.warning(warning);
    return !warning;
  };

  const handleCopyLink = (url: string, code: string) => {
    navigator.clipboard.writeText(url);
    setCopiedCode(code);
    toast.success('Đã sao chép liên kết vào bộ nhớ tạm!');
    setTimeout(() => {
      setCopiedCode(null);
    }, 2500);
  };

  const [pendingStatuses, setPendingStatuses] = useState<Record<string, ReferralLinkItem['status']>>({});
  const handleToggleStatus = async (link: ReferralLinkItem) => {
    if (link.status === 'BLOCKED') {
      toast.error(`Liên kết này đã bị Cửa hàng khóa với lý do: "${link.disabledReason || 'Vi phạm chính sách'}". Bạn không thể tự mở lại.`);
      return;
    }
    if (pendingStatuses[link.id]) return;
    if (link.status !== 'ACTIVE' && link.destinationWarning) {
      toast.warning(link.destinationWarning);
      return;
    }
    const target = link.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    setPendingStatuses(prev => ({ ...prev, [link.id]: target }));
    try {
      const updated = await referralLinksService.toggleStatus(link.id);
      if (updated.status !== 'ACTIVE' && updated.status !== 'PAUSED') throw new Error('Không xác nhận được trạng thái liên kết.');
      const confirmed = { status: updated.status, updatedAt: updated.updatedAt };
      confirmedStatuses.current.set(link.id, confirmed);
      setLinks(rows => rows.map(row => row.id === link.id ? { ...row, ...confirmed } : row));
      toast.success(updated.status === 'ACTIVE' ? 'Đã kích hoạt lại liên kết' : 'Đã tạm dừng liên kết');
      if (selectedStatus) void fetchLinks(true);
    } catch (err: any) {
      toast.error(err.response?.data?.message || err.message || 'Lỗi khi thay đổi trạng thái');
    } finally {
      setPendingStatuses(prev => {
        const next = { ...prev };
        delete next[link.id];
        return next;
      });
    }
  };

  const [deletingLink, setDeletingLink] = useState(false);
  const handleConfirmDelete = async () => {
    if (!selectedLinkForDelete || deletingLink) return;
    setDeletingLink(true);
    try {
      const { id } = selectedLinkForDelete;
      await referralLinksService.deleteLink(id);
      // Invalidate in-flight polls before removing the confirmed row.
      requestVersion.current++;
      confirmedStatuses.current.delete(id);
      // Keep the scroll range stable until the next page fills the vacant row.
      if (totalLinks > page * limit && links.length <= offset + limit) {
        setReservedHeight(linksTable.current?.getBoundingClientRect().height);
      }
      setLinks(rows => rows.filter(row => row.id !== id));
      const remaining = Math.max(0, totalLinks - 1);
      setTotalLinks(remaining);
      const removed = links.find(row => row.id === id) ?? selectedLinkForDelete;
      setLinkSummary(old => old && ({
        totalClicks: Math.max(0, old.totalClicks - (removed.totalClicks ?? 0)),
        uniqueClicks: Math.max(0, old.uniqueClicks - (removed.uniqueClicks ?? 0)),
        totalOrders: Math.max(0, old.totalOrders - (removed.totalOrders ?? 0)),
      }));
      setIsDeleteModalOpen(false);
      setSelectedLinkForDelete(null);
      toast.success('Đã xóa liên kết tiếp thị');
      if (page > 1 && remaining <= (page - 1) * limit) {
        setPage(page - 1);
      }
      if (remaining > (batch - 1) * batchSize || batch === 1) void fetchLinks(true);
    } catch (err: any) {
      toast.error(err.message || 'Lỗi khi xóa liên kết');
    } finally {
      setDeletingLink(false);
    }
  };


  const totalClicks = linkSummary?.totalClicks;
  const totalUniqueClicks = linkSummary?.uniqueClicks;
  const totalOrders = linkSummary?.totalOrders;


  const renderStatusBadge = (link: ReferralLinkItem) => {
    if (link.destinationWarning && (link.status === 'ACTIVE' || link.status === 'PAUSED')) {
      // Older API responses include availability flags but no destinationLabel.
      const { product, store } = link;
      const reason = product?.isDeleted || product?.deletedAt ? 'Sản phẩm đã xóa'
        : store?.isDeleted || store?.deletedAt ? 'Cửa hàng đã xóa'
        : link.destinationLabel ?? (product?.isActive === false ? 'Ngừng bán'
          : store?.isActive === false || link.destinationWarning.startsWith('Cửa hàng')
            ? 'Cửa hàng tạm đóng' : 'Không khả dụng');
      return <span data-removed={reason.includes('xóa')} title={reason + ' · ' + link.destinationWarning} className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#7D715E]">
        <PauseCircle size={15} />{reason.includes('xóa') ? 'Đã xóa' : reason}
      </span>;
    }
    switch (link.status) {
      case 'ACTIVE':
        return (
          <span className="kol-link-status inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] font-semibold bg-white text-[#1A1612] border border-[#EAE4D7] whitespace-nowrap">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#059669] shrink-0" />
            <span>Hoạt động</span>
          </span>
        );
      case 'PAUSED':
        return (
          <span className="kol-link-status inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-[11px] font-semibold bg-white text-[#7D715E] border border-[#EAE4D7] whitespace-nowrap">
            <PauseCircle className="w-3.5 h-3.5 text-[#B88E4F] flex-shrink-0" />
            <span>Tạm ngừng</span>
          </span>
        );
      case 'EXPIRED':
        return (
          <span className="kol-link-status is-expired inline-flex items-center gap-1.5 px-2 py-1 border whitespace-nowrap">
            <Clock className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
            <span>Đã hết hạn</span>
          </span>
        );
      case 'BLOCKED':
        return (
          <div className="relative group inline-block whitespace-nowrap">
            <span className="kol-link-status is-blocked inline-flex items-center gap-1.5 px-2 py-1 border cursor-help whitespace-nowrap">
              <ShieldAlert className="w-3.5 h-3.5 text-rose-600 flex-shrink-0" />
              <span>Đã bị khóa</span>
            </span>
            {link.disabledReason && (
              <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 hidden group-hover:block z-20 w-64 p-2.5 bg-white text-[#1A1612] border border-[#EEDFC6] text-xs rounded-xl shadow-xl text-left">
                <div className="font-semibold text-[#DC2626] mb-0.5">Lý do khóa:</div>
                <div className="text-[#7D715E]">{link.disabledReason}</div>
                {link.disabledBy && (
                  <div className="text-[10px] text-[#7D715E] mt-1">
                    Người thực hiện khóa: {link.disabledBy}
                  </div>
                )}
                {link.disabledAt && (
                  <div className="text-[10px] text-gray-400">
                    Thời điểm khóa: {new Date(link.disabledAt).toLocaleDateString('vi-VN')}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      default:
        return (
          <span className="inline-flex items-center px-3 py-1.5 rounded-xl text-xs font-medium bg-gray-50 text-gray-600 border border-gray-200 whitespace-nowrap">
            {link.status}
          </span>
        );
    }
  };




  const hoverTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(hoverTimer.current), [dealPickerOpen]);
  const [pickerStore, setPickerStore] = useState('');
  const partnerProducts = useMemo(() => eligibleProducts.filter(product =>
    approvedDealStoreIds.has(product.store.id)), [eligibleProducts, approvedDealStoreIds]);
  const pickerStores = useMemo(() => new Map(partnerProducts.map(({store}) =>
    [store.id, store.name] as const)), [partnerProducts]);
  const pickerQuery = dealProductSearch.trim().toLocaleLowerCase('vi-VN');
  const pickerProducts = dealPickerOpen ? partnerProducts.filter(({ title, sku, store }) =>
    (!pickerStore || pickerStore === store.id) &&
    `${title} ${sku ?? ''} ${store.name}`.toLocaleLowerCase('vi-VN').includes(pickerQuery)
  ) : [];

  useImperativeHandle(dealAction, () => () => {
    setPickerStore(''); setDealProductSearch('');
    setDealPickerOpen(true);
    prepareDealCatalog();
  });

  return (
    <div className="kol-referral-page space-y-4">
      {<>
      {/* 4 Thẻ Thống Kê Chuẩn Warm Sand & Brand Gold */}

      {view !== 'deals' && <>
      <ToolkitMetrics label="Thống kê liên kết tiếp thị" items={[
        ['Liên kết tiếp thị', loading ? '—' : totalLinks, Layers, 'Theo bộ lọc hiện tại'],
        ['Lượt nhấp', totalClicks?.toLocaleString('vi-VN') ?? '—', MousePointerClick, 'Tổng lượt ghi nhận'],
        ['Nhấp duy nhất', totalUniqueClicks?.toLocaleString('vi-VN') ?? '—', TrendingUp, 'Tính theo từng liên kết'],
        ['Đơn chuyển đổi', totalOrders?.toLocaleString('vi-VN') ?? '—', ShoppingBag, 'Đơn qua liên kết'],
      ]}/>
      </>}
      {view !== 'links' && (
      <section
        className="kol-exclusive-deals w-full min-w-0 rounded-2xl border border-[#EAE4D7] bg-white p-3 sm:p-4"
        aria-label="Deal"
      >
        <ToolkitMetrics label="Thống kê deal" items={[
          ['Tổng đề xuất', loadingDealProposals ? '—' : dealStats.total, Handshake, 'Tất cả trạng thái'],
          ['Chờ duyệt', loadingDealProposals ? '—' : dealStats.pending, Clock3, 'Chờ phản hồi đề xuất'],
          ['Đang áp dụng', loadingDealProposals ? '—' : dealStats.approved, CircleCheck, 'Deal đang có hiệu lực'],
          ['Đã kết thúc', loadingDealProposals ? '—' : dealStats.ended, CircleX, 'Deal đã đóng'],
        ]}/>
        <div className="tm-panel">
        <div className="tm-tools">
          <label><Search/><input aria-label="Tìm Deal" placeholder="Tìm sản phẩm, cửa hàng..." value={dealSearch} onChange={e=>setDealSearch(e.target.value)}/></label>
          <label><Layers/><select aria-label="Lọc đề xuất Deal" value={dealFilter} onChange={e=>setDealFilter(e.target.value as typeof dealFilter)}>
            <option value="ALL">Tất cả trạng thái</option><option value="ACTIVE">Đang áp dụng</option>
            <option value="PENDING">Chờ duyệt</option><option value="ENDED">Đã kết thúc</option>
          </select></label>
          <label><Store/><select aria-label="Lọc Deal theo cửa hàng" value={dealStoreFilter} onChange={e=>setDealStoreFilter(e.target.value)}>
            <option value="ALL">Tất cả cửa hàng</option>
            {dealStoreOptions.map(st=><option key={st.id} value={st.id}>{st.name}</option>)}
          </select></label>
        </div>
        <div id="kol-deal-list">
          {loadingDealProposals ? (
              <div className="py-4 flex items-center justify-center gap-2 text-sm text-[#7D715E]">
                <Loader2 className="h-4 w-4 animate-spin text-[#B88E4F]" />
                <span>Đang tải danh sách đề xuất Exclusive Deal...</span>
              </div>
            ) : dealProposals.length === 0 ? (
              <p className="rounded-xl border border-dashed border-[#EAE4D7] bg-[#FAF8F5] p-4 text-center text-xs text-[#7D715E]">
                Chưa có đề xuất. Bấm “Đề xuất Deal” để chọn sản phẩm.
              </p>
            ) : visibleDeals.length === 0 ? (
              <p className="rounded-xl border border-[#EAE4D7] p-6 text-center text-sm text-[#7D715E]">{dealSearch.trim() || dealStoreFilter !== 'ALL' ? 'Không có Deal phù hợp với tìm kiếm trong nhóm này.' : 'Chưa có Deal trong nhóm này.'}</p>
            ) : (
          <div className="tm-deals">
            <div className="tm-row tm-head">{['Sản phẩm','Theo bậc','Mức deal','Trạng thái','Ngày tạo','Mã liên kết','Thao tác'].map(t=><span key={t} className={t==='Ngày tạo'?'tm-deal-date':undefined}>{t}</span>)}</div>
            {visibleDeals.slice((currentDealPage-1)*dealsPerPage,currentDealPage*dealsPerPage).map(deal=>{
              const approved = deal.status === 'APPROVED';
              const active = approved && deal.isCurrentDeal && !deal.closedAt;
              const pending = deal.status === 'PENDING';
              const rejected = deal.status === 'REJECTED';
              const createdDate = new Date(deal.createdAt).toLocaleDateString('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric'});
              const revising = pendingProductIds.has(deal.productId);
              const code = deal.shortCode || deal.id;
              return <article className="tm-row" key={deal.id} data-deal-status={deal.status}>
                <div className="tm-product">
                  <img decoding="async" src={getSafeProductImageUrl(deal.product?.imageUrl)} onError={handleProductImageError} alt=""/>
                  <div><strong title={deal.product?.title}>{deal.product?.title || 'Sản phẩm'}</strong><small>{deal.store?.name}<span className="tm-inline-date"> · {createdDate}</span></small></div>
                </div>
                <strong data-label="Theo bậc">{deal.publicCommissionRate != null ? deal.publicCommissionRate+'%' : '—'}</strong>
                <div data-label="Deal"><b className="tm-rate">{deal.approvedCommissionRate ?? deal.proposedCommissionRate}%</b>
                  {pending && deal.currentCommissionRate != null && <small>Đang áp dụng {deal.currentCommissionRate}%</small>}
                </div>
                <div><span className="tm-status" data-state={active?'ACTIVE':deal.closedAt?'ENDED':rejected?'REJECTED':approved?'ENDED':'PENDING'}>
                  {active ? <CircleCheck/> : approved || deal.closedAt ? <History/> : rejected ? <CircleX/> : <Clock3/>}
                  {deal.closedAt?'Đã kết thúc':active?'Đang áp dụng':approved?'Đã thay thế':rejected?'Bị từ chối':pending?'Chờ cửa hàng':'Chờ Admin duyệt'}
                </span>
                {pending && Number(deal.proposedCommissionRate)>16 && <small>Sau đó cần Admin duyệt</small>}
                {rejected && deal.shopResponse && <small>{deal.shopResponse}</small>}
                {active && revising && <small>Đang chờ điều chỉnh</small>}</div>
                <time className="tm-deal-date" dateTime={deal.createdAt}>{createdDate}</time>
                <div className="tm-code" data-label="Liên kết">{approved && deal.shortUrl ? <>
                  <a href={deal.shortUrl} target="_blank" rel="noreferrer" title={deal.shortUrl}>{deal.shortCode || deal.shortUrl.split('/').pop()}</a>
                  <button type="button" aria-label="Sao chép liên kết" onClick={()=>handleCopyLink(deal.shortUrl,code)}>{copiedCode===code?<Check/>:<Copy/>}</button>
                </> : active ? <button type="button" onClick={()=>navigate('/collaborator/marketing?tab=links&storeId='+deal.storeId)}>Xem liên kết</button> : '—'}</div>
                <div className="tm-actions">
                  <ToolkitMenu label={'Thao tác '+deal.product?.title}>
                    <DealKpiProgress triggerLabel={<><Eye/>Xem chi tiết</>} id={deal.id} product={deal.product} storeName={deal.store?.name}/>
                    {active && !revising && <button type="button" onClick={()=>openDealRevision(deal)}><SlidersHorizontal/>Điều chỉnh</button>}
                    {!deal.closedAt && (pending || deal.status === 'PENDING_ADMIN_APPROVAL' || rejected) && (
                      <button type="button" className="tm-danger" disabled={deletingDealId===deal.id} onClick={()=>handleDeleteDeal(deal)}>
                        <Trash2/>{rejected ? 'Xóa' : 'Hủy đề xuất'}
                      </button>
                    )}
                  </ToolkitMenu>
                </div>
              </article>;
            })}
          </div>
          )}
        </div>
        {!loadingDealProposals && dealPages > 1 && <nav className="kt-pager" aria-label="Phân trang deal">
          <div>
            <button type="button" disabled={currentDealPage === 1} onClick={()=>setDealPage(currentDealPage-1)}><ChevronLeft size={14}/>Trước</button>
            {Array.from({length:Math.min(5,dealPages)},(_,i)=>Math.max(1,Math.min(currentDealPage-2,dealPages-4))+i).map(n=>
              <button type="button" key={n} aria-current={currentDealPage===n?'page':undefined} onClick={()=>setDealPage(n)}>{n}</button>)}
            <button type="button" disabled={currentDealPage === dealPages} onClick={()=>setDealPage(currentDealPage+1)}>Sau<ChevronRight size={14}/></button>
          </div>
        </nav>}
      </div>
      </section>
      )}

      {view !== 'deals' && <section className="kt-directory" aria-label="Danh sách liên kết tiếp thị">
      <form className="kt-link-tools" onSubmit={handleSearchSubmit}>
        <label>
          <Search size={16}/>
          <input type="search" aria-label="Tìm liên kết tiếp thị" placeholder="Tìm sản phẩm, mã liên kết..."
            value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
        </label>
        <label>
          <Filter size={16}/>
          <select
            value={selectedStatus}
            aria-label="Lọc trạng thái liên kết"
            onChange={(e) => { setSelectedStatus(e.target.value); setPage(1); }}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="ACTIVE">Đang hoạt động</option>
            <option value="PAUSED">Tạm ngừng</option>
            <option value="EXPIRED">Đã hết hạn</option>
            <option value="BLOCKED">Đã bị khóa</option>
          </select>
        </label>
        <label>
          <Share2 size={16}/>
          <select
            value={selectedChannel}
            aria-label="Lọc kênh chia sẻ"
            onChange={(e) => { setSelectedChannel(e.target.value); setPage(1); }}
          >
            <option value="">Kênh chia sẻ</option>
            {Object.entries(referralChannels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <div className="kt-store-filter">
          <Store size={16} aria-hidden="true"/>
          <Select value={linkStoreFilter} aria-label="Lọc liên kết theo cửa hàng"
            portal align="right" searchable searchPlaceholder="Tìm cửa hàng…"
            className="w-full kt-store-trigger" menuClassName="kt-store-options"
            options={[{ value: '', label: 'Tất cả cửa hàng' }, ...linkStores.map(({ id, name }) => ({
              value: id, label: name,
              searchText: name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[đĐ]/g, 'd'),
            }))]}
            onChange={event => selectLinkStore(event.target.value)}/>
        </div>
      </form>


      <div className="kt-link-list">
        {loading || (loadedBatch !== batch && !errorMsg) ? (
          <div className="p-16 text-center text-[#7D715E]">
            <Loader2 className="w-8 h-8 animate-spin mx-auto mb-3 text-[#B88E4F]" />
            <p className="text-sm font-medium">Đang tải danh sách liên kết tiếp thị...</p>
          </div>
        ) : errorMsg ? (
          <div className="p-12 text-center text-rose-600">
            <AlertCircle className="w-8 h-8 mx-auto mb-2 text-rose-500" />
            <p className="text-sm font-semibold">{errorMsg}</p>
            <button
              onClick={() => void fetchLinks()}
              className="mt-4 px-4 py-2 bg-[#FAF8F5] hover:bg-[#ECE1CD] text-[#7D715E] text-xs font-semibold rounded-lg border border-[#EAE4D7]"
            >
              Thử lại
            </button>
          </div>
        ) : links.length === 0 ? (
          <div className="p-16 text-center">
            <div className="w-16 h-16 bg-[#ECE1CD] rounded-2xl flex items-center justify-center mx-auto mb-4 text-[#B88E4F]">
              <Link2 className="w-8 h-8" />
            </div>
            <h3 className="text-base font-bold text-[#1A1612] mb-1">{linkStoreFilter || appliedSearch || selectedStatus || selectedChannel ? 'Không có liên kết khớp bộ lọc' : 'Chưa có liên kết tiếp thị'}</h3>
            <p className="text-sm text-[#7D715E] max-w-md mx-auto mb-6">
              {linkStoreFilter
                ? `Chưa có link phù hợp tại ${linkStores.find(store => store.id === linkStoreFilter)?.name || 'cửa hàng đang chọn'}. Bạn có thể xem link từ các cửa hàng khác.`
                : 'Link được cấp khi bạn hợp tác với cửa hàng có sản phẩm đủ điều kiện tiếp thị.'}
            </p>
            {linkStoreFilter && <button type="button" onClick={() => selectLinkStore('')}
              className="rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] px-4 py-3 text-sm font-semibold text-[#231D15]">
              Xem link của tất cả cửa hàng
            </button>}
          </div>
        ) : (
          <div className="kt-scroll" ref={linksTable} style={{ minHeight: reservedHeight, overflowAnchor: 'none' }}>
            <table className="kt-links">
              <thead>
                <tr>
                  {['Sản phẩm', 'Mã liên kết', 'Kênh', 'Trạng thái', 'Lượt nhấp', 'Đơn hàng', 'Thao tác'].map((name,index) => {
                    const active = columnSort?.index === index;
                    const SortIcon = !active ? ChevronsUpDown : columnSort.desc ? ChevronDown : ChevronUp;
                    return <th key={name} scope="col" aria-sort={active ? (columnSort.desc ? 'descending' : 'ascending') : undefined}>
                      {index === 6 ? name : <button type="button" title="Sắp xếp trong trang này"
                        onClick={() => setColumnSort(active && columnSort.desc ? null : {index, desc:active})}>
                        {name}<SortIcon size={14}/>
                      </button>}
                    </th>;
                  })}
                </tr>
              </thead>
              <tbody>
                {displayLinks.map((link) => {
                  const isCopied = copiedCode === link.shortCode;
                  const channel = getChannelLabel(link.channel).replace('Đa kênh / Khác', 'Đa kênh');
                  return (
                    <tr key={link.id} data-link-id={link.id}>
                      <td>
                        <div className="kt-product">
                          <img src={getSafeProductImageUrl(link.product?.imageUrl)} onError={handleProductImageError} alt="" />
                          <div>
                            <Link to={`/products/${link.product?.id || link.productId}`} title={link.product?.title}>
                              {link.product?.title || 'Sản phẩm'}
                            </Link>
                            <span title={link.store?.name}>{link.store?.name}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="kt-code-line">
                          <code title={link.shortCode}>{link.shortCode}</code>
                          <button type="button" onClick={() => canShare(link) && handleCopyLink(link.shortUrl, link.shortCode)}
                            title={isCopied ? 'Đã sao chép' : 'Sao chép liên kết'}
                            aria-label={`${isCopied ? 'Đã sao chép' : 'Sao chép liên kết'} ${link.shortCode}`}>
                            {isCopied ? <Check size={14} color="#059669"/> : <Copy size={14}/>}
                          </button>
                        </div>
                      </td>
                      <td title={channel}>{channel}</td>
                      <td data-status={pendingStatuses[link.id] ?? link.status} aria-live="polite">
                        {renderStatusBadge({ ...link, status: pendingStatuses[link.id] ?? link.status })}
                        {pendingStatuses[link.id] && <small className="block text-[#7D715E]">Đang lưu…</small>}
                      </td>
                      <td title={`${link.uniqueClicks} lượt nhấp duy nhất`}>
                        {link.totalClicks}<span> lượt nhấp</span>
                      </td>
                      <td>{link.totalOrders}<span> đơn hàng</span></td>
                      <td>
                        <ReferralLinkActions
                          link={link}
                          onDetails={() => setLinkDetails(link)}
                          busy={!!pendingStatuses[link.id]}
                          onQr={() => { if (!canShare(link)) return; setSelectedLinkForQr(link); setIsQrModalOpen(true); }}
                          onAnalytics={() => handleOpenAnalytics(link)}
                          onToggle={() => { void handleToggleStatus(link); }}
                          onDelete={() => { setSelectedLinkForDelete(link); setIsDeleteModalOpen(true); }}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      {pageCount > 1 && <nav aria-label="Phân trang liên kết" className="kt-pager">
        <div>
          <button type="button" disabled={page <= 1} onClick={() => setPage(page-1)}><ChevronLeft size={14}/>Trước</button>
          {pageNumbers.map(n => <button type="button" key={n} aria-current={page === n ? 'page' : undefined}
            onClick={() => setPage(n)}>{n}</button>)}
          <button type="button" disabled={page >= pageCount} onClick={() => setPage(page+1)}>Sau<ChevronRight size={14}/></button>
        </div>
      </nav>}
      </div>
      </section>}
      </>}

      {linkDetails && <Modal isOpen stickyHeader onClose={() => setLinkDetails(null)}
        title="Chi tiết liên kết" icon={<Link2 size={22}/>} maxWidth="3xl" className="sc-popup sc-detail">
        <div className="sc-product">
          <img src={getSafeProductImageUrl(linkDetails.product?.imageUrl)} onError={handleProductImageError} alt="" />
          <div><strong>{linkDetails.product?.title}</strong><span><Store size={16}/>{linkDetails.store?.name}</span></div>
          {renderStatusBadge(linkDetails)}
        </div>
        <span className="kt-rate">{Number(linkDetails.product?.price || 0).toLocaleString('vi-VN')} đ · {linkDetails.exclusiveDealId ? 'Deal' : linkDetails.campaignId ? 'Chiến dịch cũ' : 'Theo bậc'}{linkDetails.commissionRate != null && ` ${linkDetails.commissionRate}%`}</span>
        <dl className="sc-facts">
          <div><dt>Mã liên kết</dt><dd>{linkDetails.shortCode}</dd></div>
          <div><dt>Kênh chia sẻ</dt><dd>{getChannelLabel(linkDetails.channel)}</dd></div>
          <div><dt>Nhãn</dt><dd>{linkDetails.label?.replaceAll('_', ' ') || 'Chưa đặt nhãn'}</dd></div>
          <div><dt>Ngày tạo</dt><dd>{new Date(linkDetails.createdAt).toLocaleTimeString('vi-VN', {hour:'2-digit', minute:'2-digit', timeZone:'Asia/Ho_Chi_Minh'})} · {new Date(linkDetails.createdAt).toLocaleDateString('vi-VN', {day:'2-digit',month:'2-digit',year:'numeric',timeZone:'Asia/Ho_Chi_Minh'})}</dd></div>
        </dl>
        <div>Liên kết đầy đủ</div>
        <div className="sc-url"><span>{linkDetails.shortUrl}</span>
          {!linkDetails.destinationWarning && linkDetails.status === 'ACTIVE' &&
            <a href={`/r/${encodeURIComponent(linkDetails.shortCode)}`} target="_blank" rel="noopener noreferrer" aria-label="Mở liên kết" title="Mở liên kết"><ExternalLink size={19}/></a>}
        </div>
        {linkDetails.destinationWarning && <p className="sc-warning">{linkDetails.destinationWarning}</p>}
      </Modal>}
      {isCreateModalOpen && (
        <div className="kol-create-link-overlay fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-6 bg-[#231D15]/45 backdrop-blur-sm animate-fadeIn">
          <div role="dialog" aria-modal="true" aria-labelledby="create-link-title" className={`kol-create-link-modal ${createdSuccessLink ? 'kol-link-success-modal' : ''} bg-white rounded-2xl shadow-2xl border border-[#EAE4D7] w-full max-w-[820px] max-h-[94dvh] sm:max-h-[min(92dvh,920px)] flex flex-col overflow-hidden`}>

            <div className="kol-create-link-heading gap-4 px-4 sm:px-6 py-4 sm:py-5 border-b border-[#EAE4D7] flex items-center justify-between bg-gradient-to-r from-white via-[#FAF8F5]/80 to-white flex-shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#F6EFE3] border border-[#DEBE85]/50 flex items-center justify-center text-[#B88E4F] shadow-2xs flex-shrink-0">
                  {createdSuccessLink ? <CheckCircle2 className="text-[#059669]" /> : <Link2 className="w-4 h-4 text-[#B88E4F]" />}
                </div>
                <div>
                  <h3 id="create-link-title" className="text-base sm:text-lg font-bold text-[#1A1612] leading-tight flex items-center gap-1.5">
                    {createdSuccessLink ? 'Tạo link thành công' : 'Tạo link tiếp thị'}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={closeCreateModal}
                aria-label="Đóng cửa sổ tạo link"
                className="p-1.5 text-[#7D715E] hover:text-[#1A1612] rounded-lg hover:bg-[#FAF8F5] transition-colors"
                title="Đóng modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>


            {createdSuccessLink ? (
              <div className="link-ready">
                <div className="link-ready-grid">
                  <section className="link-ready-share">
                    <div className="link-ready-product">
                      {createdSuccessLink.product?.imageUrl && <img src={createdSuccessLink.product.imageUrl} onError={handleProductImageError} alt="" />}
                      <div>
                        <strong>{createdSuccessLink.product?.title || selectedProduct?.title || createdSuccessLink.label}</strong>
                        <p role="status">Đã lưu vào danh sách liên kết của bạn.</p>
                      </div>
                    </div>
                    <h4>Liên kết chia sẻ</h4>
                    <div className="link-ready-url">
                      <Link2 size={18}/>
                      <span>{createdSuccessLink.shortUrl}</span>
                      <button type="button" onClick={() => handleCopyLink(createdSuccessLink.shortUrl, createdSuccessLink.shortCode)}>
                        {copiedCode === createdSuccessLink.shortCode ? <><Check size={16}/>Đã chép</> : <><Copy size={16}/>Sao chép</>}
                      </button>
                    </div>
                    <p className="link-ready-note"><Info size={16}/>Ghi nhận tiếp thị trong 30 ngày theo lượt nhấp cuối cùng.</p>
                  </section>
                  <section className="link-ready-qr" aria-label="Mã QR tiếp thị">
                    <div aria-busy={createdQrLoading}>
                      {createdQrLoading ? <Loader2 className="animate-spin" aria-label="Đang tạo mã QR"/> :
                        createdQrError ? <><span role="alert">Lỗi tạo mã QR</span><button type="button" onClick={retryCreatedQr}>Thử lại</button></> :
                        createdQrDataUrl && <img src={createdQrDataUrl} alt="Mã QR tiếp thị"/>}
                    </div>
                    <button type="button" disabled={isDownloadingSuccessQr}
                      title="Tải mã QR dạng PNG 1024 × 1024"
                      onClick={() => handleDownloadSuccessQr(createdSuccessLink)}>
                      {isDownloadingSuccessQr ? <><Loader2 size={16} className="animate-spin"/>Đang tải…</> : <><Download size={16}/>Tải mã QR</>}
                    </button>
                    <small>PNG · 1024 × 1024 px</small>
                    {successQrDownloadError && <span role="alert">{successQrDownloadError}</span>}
                  </section>
                </div>
                <div className="link-ready-actions">
                  <button type="button"
                    onClick={() => {
                      setCreateLinkStep(1);
                      setCreatedSuccessLink(null);
                      setCreateFromDealId(null);
                      setSelectedProduct(null);
                      setUtmCampaign('');
                      setUtmContent('');
                      setCustomExpiresAt('');
                      setFormChannel('');
                      setFormLabel('');
                      setFormTouched({});
                    }}
                  >
                    <Plus size={16}/>Tạo link khác
                  </button>
                  <button type="button" onClick={closeCreateModal}>
                    Xem danh sách link <ArrowRight size={16}/>
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={event => event.preventDefault()}
                className={`flex flex-col flex-1 min-h-0 overflow-hidden ${isSubmitting ? 'pointer-events-none opacity-90' : ''}`}
              >

                <nav className="link-steps" aria-label="Các bước tạo link">
                  {([1, 2] as const).map(step => (
                    <button key={step} type="button" disabled={isSubmitting || (step === 2 && !selectedProduct)}
                      aria-current={createLinkStep === step ? 'step' : undefined}
                      onClick={() => setCreateLinkStep(step)}>
                      {step === 1 ? '1. Chọn sản phẩm' : '2. Thiết lập liên kết'}
                    </button>
                  ))}
                </nav>
                <div data-step={createLinkStep} className="kol-create-link-body p-4 sm:p-6 overflow-y-auto overflow-x-hidden custom-scrollbar flex-1 space-y-2.5">
                  {createLinkStep === 1 && (
                    <div>
                      <div className="kol-product-choices space-y-1.5 animate-fadeIn">
                        <div className="kol-create-link-filters grid grid-cols-1 sm:grid-cols-12 gap-1.5">
                          <div className="sm:col-span-6 relative">
                            <Search className="w-3.5 h-3.5 text-[#7D715E] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                              type="text"
                              value={modalProductSearch}
                              onChange={(e) => setModalProductSearch(e.target.value)}
                              placeholder="Tìm sản phẩm, SKU..."
                              aria-label="Tìm sản phẩm để tạo link"
                              className="w-full pl-7 pr-6 py-1.5 rounded-lg border border-[#EAE4D7] bg-[#FAF8F5] text-xs text-[#1A1612] focus:bg-white focus:border-[#C59B58] outline-none transition-all"
                            />
                            {modalProductSearch && (
                              <button
                                type="button"
                                onClick={() => setModalProductSearch('')}
                                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#7D715E] hover:text-[#1A1612] p-0.5"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                          <div className="link-filter">
                            <Store size={17} aria-hidden="true"/>
                            <Select
                              value={modalShopFilter}
                              aria-label="Lọc cửa hàng sản phẩm"
                              onChange={(e) => setModalShopFilter(e.target.value)}
                              className="w-full px-2 py-1.5 rounded-lg border border-[#EAE4D7] bg-[#FAF8F5] text-xs text-[#1A1612] focus:bg-white focus:border-[#C59B58] outline-none truncate cursor-pointer"
                            >
                              <option value="ALL">Cửa hàng</option>
                              {availableShops.map((s) => (
                                <option key={s.id} value={s.id}>{s.name}</option>
                              ))}
                            </Select>
                          </div>
                          <div className="link-filter">
                            <LayoutGrid size={17} aria-hidden="true"/>
                            <Select
                              value={modalCategoryFilter}
                              aria-label="Lọc ngành hàng sản phẩm"
                              onChange={(e) => setModalCategoryFilter(e.target.value)}
                              className="w-full px-2 py-1.5 rounded-lg border border-[#EAE4D7] bg-[#FAF8F5] text-xs text-[#1A1612] focus:bg-white focus:border-[#C59B58] outline-none truncate cursor-pointer"
                            >
                              <option value="ALL">Ngành hàng</option>
                              {availableCategories.map((cat) => (
                                <option key={cat} value={cat}>{cat}</option>
                              ))}
                            </Select>
                          </div>
                        </div>


                        {loadProductsError && (
                          <div className="p-2 bg-rose-50 border border-rose-200 rounded-lg flex items-center justify-between gap-2 text-xs text-rose-700 animate-fadeIn">
                            <div className="flex items-center gap-1.5">
                              <AlertCircle className="w-3.5 h-3.5 text-rose-600 flex-shrink-0" />
                              <span>{loadProductsError}</span>
                            </div>
                            <button
                              type="button"
                              onClick={loadEligibleProductsAndCampaigns}
                              className="px-2 py-0.5 bg-rose-600 hover:bg-rose-700 text-white rounded text-xs font-semibold transition-colors flex-shrink-0"
                            >
                              Thử lại
                            </button>
                          </div>
                        )}


                        {loadingProducts ? (
                          <div className="p-3 text-center text-[#7D715E] bg-[#FAF8F5] rounded-lg border border-[#EAE4D7]">
                            <Loader2 className="w-4 h-4 animate-spin mx-auto mb-1 text-[#B88E4F]" />
                            <p className="text-xs">Đang tải danh mục sản phẩm...</p>
                          </div>
                        ) : filteredEligibleProducts.length === 0 ? (
                          <div className="p-3 text-center text-[#7D715E] bg-[#FAF8F5] rounded-lg border border-dashed border-[#EAE4D7]">
                            <PackageSearch className="w-6 h-6 text-[#B88E4F]/60 mx-auto mb-1" />
                            <p className="text-xs font-bold text-[#1A1612]">Không tìm thấy sản phẩm phù hợp</p>
                            <p className="text-[10px] text-[#7D715E] mt-0.5">Hãy thử tìm từ khóa khác hoặc liên hệ Shop để được duyệt tiếp thị.</p>
                          </div>
                        ) : (
                          <div role="group" aria-label="Chọn sản phẩm tiếp thị" className="kol-create-link-products max-h-[min(38dvh,340px)] overflow-y-auto divide-y divide-[#EAE4D7]/60 border border-[#EAE4D7] rounded-lg bg-white custom-scrollbar">
                            <div className="link-columns">
                              <span>Sản phẩm ({filteredEligibleProducts.length}{hasMoreEligibleProducts ? '+' : ''})</span>
                              <span>Giá bán</span><span>Thù lao</span>
                            </div>
                            {filteredEligibleProducts.map((p) => {
                              const isSelected = selectedProduct?.id === p.id;
                              return (
                                <button
                                  type="button"
                                  aria-pressed={isSelected}
                                  key={p.id}
                                  onClick={() => handleSelectProduct(p)}
                                  className="kol-create-product-row"
                                >
                                  <span className="link-item">
                                    <span className="kol-create-product-check" aria-hidden="true" />
                                    <img src={getSafeProductImageUrl(p.imageUrl)} onError={handleProductImageError} alt="" />
                                    <span><strong title={p.title}>{p.title}</strong><small>{p.store.name}</small></span>
                                  </span>
                                  <span className="link-price">{Number(p.price).toLocaleString('vi-VN')} đ</span>
                                  <span className="link-rate">{p.estimatedCommissionRate}%</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                        {hasMoreEligibleProducts && !loadingProducts && (
                          <button
                            type="button"
                            onClick={loadMoreEligibleProducts}
                            disabled={loadingMoreProducts}
                            className="w-full rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-3 py-2 text-xs font-semibold text-[#B88E4F] hover:bg-[#F3EFE6] disabled:cursor-not-allowed disabled:opacity-60"
                          >
                            {loadingMoreProducts ? 'Đang tải thêm…' : 'Tải thêm sản phẩm'}
                          </button>
                        )}
                      </div>
                      {formValidationErrors.product && <p role="alert">{formValidationErrors.product}</p>}
                    </div>
                  )}
                  {createLinkStep === 2 && selectedProduct && <ReferralLinkSetup
                    product={selectedProduct} deal={!!createFromDealId}
                    channel={formChannel} label={formLabel}
                    onChannel={value => { if (value !== formChannel) setUtmContent(''); setFormChannel(value); }}
                    onLabel={setFormLabel}
                    onChangeProduct={() => { setCreateLinkStep(1); }}
                    campaign={utmCampaign} content={utmContent}
                    onCampaign={setUtmCampaign} onContent={setUtmContent}
                  />}
                </div>


                <div className="kol-create-link-footer px-4 sm:px-6 py-4 border-t border-[#EAE4D7] bg-[#FAF8F5] flex flex-wrap items-center justify-between gap-3 flex-shrink-0 [&_button]:min-h-10 [&>div:last-child]:ml-auto">
                  <div className="text-xs text-[#7D715E] truncate max-w-[180px] sm:max-w-xs">
                    {createLinkStep === 1 && selectedProduct ? (<span className="link-selected" title={selectedProduct.title}><Check size={20}/>Đã chọn 1 sản phẩm</span>) : !selectedProduct ? (
                      <span className="text-[#7D715E] italic">Chưa chọn sản phẩm</span>
                    ) : !formLabel.trim() || !formChannel ? (
                      <span>{!formLabel.trim() ? 'Nhập tên liên kết' : 'Chọn kênh chia sẻ để tiếp tục'}</span>
                    ) : productRemainingQuota <= 0 ? (
                      <span className="text-rose-600 font-medium">Hết hạn mức 20 link</span>
                    ) : (
                      <span className="text-emerald-700 font-medium flex items-center gap-1">
                        <Check className="w-3.5 h-3.5 text-emerald-600 flex-shrink-0" />
                        <span className="truncate">Sẵn sàng tạo link</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-shrink-0">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => (createLinkStep === 2 ? setCreateLinkStep(1) : closeCreateModal())}
                      className="px-3 py-1.5 rounded-lg border border-[#EAE4D7] text-xs font-semibold text-[#7D715E] hover:bg-white transition-colors cursor-pointer"
                    >
                      {createLinkStep === 2 ? 'Quay lại' : 'Hủy'}
                    </button>
                    {createLinkStep === 1 ? (
                      <button
                        key="next" type="button"
                        disabled={!selectedProduct}
                        onClick={() => setCreateLinkStep(2)}
                        className="px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-[#C59B58] hover:bg-[#B88E4F] shadow-sm flex items-center gap-1.5 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <span>Tiếp tục</span><ArrowRight size={18}/>
                      </button>
                    ) : (
                      <button
                        key="confirm" type="button"
                        onClick={event => {
                          if (event.detail > 1 || !event.currentTarget.form?.reportValidity()) return;
                          void handleCreateSubmit();
                        }}
                        disabled={isSubmitDisabled}
                        className="px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-[#C59B58] hover:bg-[#B88E4F] shadow-sm flex items-center gap-1.5 transition-all disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer active:scale-95"
                      >
                        {isSubmitting ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Đang tạo...</span>
                          </>
                        ) : (
                          <>
                            <Link2 className="w-3.5 h-3.5" />
                            <span>Tạo link tiếp thị</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </form>
            )}
          </div>
        </div>
      )}




      {isQrModalOpen && selectedLinkForQr && <ReferralShareDialog
        key={selectedLinkForQr.id}
        link={selectedLinkForQr}
        targetUrl={selectedQrTargetUrl}
        qrDataUrl={selectedQrDataUrl}
        qrLoading={selectedQrLoading}
        qrError={selectedQrError}
        retryQr={retrySelectedQr}
        pngSize={qrPngSize}
        onSizeChange={setQrPngSize}
        downloading={isDownloadingQr}
        downloadError={qrDownloadError}
        onDownload={format => { void handleDownloadQr(format); }}
        onClose={() => setIsQrModalOpen(false)}
      />}

      {isAnalyticsModalOpen && selectedLinkForAnalytics && <ReferralAnalyticsDialog
        link={selectedLinkForAnalytics}
        channelLabel={getChannelLabel(selectedLinkForAnalytics.channel)}
        onClose={() => setIsAnalyticsModalOpen(false)}
      />}

      {isDeleteModalOpen && selectedLinkForDelete && (
        <Modal isOpen stickyHeader maxWidth="lg" className="sc-popup sc-delete" title="Xóa liên kết tiếp thị?"
          onClose={() => !deletingLink && setIsDeleteModalOpen(false)}
          icon={<Trash2 size={19} color="#DC2626" />}
          bodyClassName="space-y-4 text-sm text-[#231D15]"
          footer={<div className="flex justify-end gap-3">
            <button type="button" disabled={deletingLink} onClick={() => setIsDeleteModalOpen(false)}
              className="rounded-lg border border-[#EAE4D7] px-6 py-2.5 text-sm font-semibold hover:bg-[#FAF8F5]">Hủy</button>
            <button type="button" disabled={deletingLink} onClick={handleConfirmDelete}
              className="rounded-lg bg-[#DC2626] px-5 py-2.5 text-sm font-semibold text-white hover:brightness-90 disabled:opacity-60">
              {deletingLink ? 'Đang xóa…' : 'Xóa liên kết'}
            </button>
          </div>}>
          <p>Liên kết và mã QR này sẽ ngừng hoạt động sau khi xóa.</p>
          <div className="sc-product">
            <img src={getSafeProductImageUrl(selectedLinkForDelete.product?.imageUrl)} onError={handleProductImageError} alt="" />
            <div><strong>{selectedLinkForDelete.product?.title || 'Sản phẩm'}</strong>
              <span>{selectedLinkForDelete.store?.name}</span>
              <span><Link2 size={15}/>{selectedLinkForDelete.shortCode} · {getChannelLabel(selectedLinkForDelete.channel)}</span>
            </div>
          </div>
          <p className="sc-warning">
            <AlertCircle size={17} className="mt-0.5 shrink-0 text-[#B88E4F]" />
            Lịch sử lượt nhấp và đơn hàng vẫn được giữ để đối soát.
          </p>
        </Modal>
      )}


      {dealProposalProduct && <ExclusiveOfferModal mode="proposal" onChangeStore={() => {
        setDealProposalProduct(null);
        setPickerStore(''); setDealProductSearch('');
        setDealPickerOpen(true);
        prepareDealCatalog();
      }} sourceProduct={dealProposalProduct} productId={dealProposalProduct.id} storeId={dealProposalProduct.store.id} onClose={() => setDealProposalProduct(null)} onSuccess={conversationId => {
        const storeId = dealProposalProduct.store.id;
        setDealProposalProduct(null);
        navigate('/collaborator/collaboration?' + new URLSearchParams({ shop: storeId, tab: 'messages', conversationId }));
      }} />}

      <SubmitKolVideoModal
        isOpen={isSubmitVideoModalOpen}
        onClose={() => {
          setIsSubmitVideoModalOpen(false);
        }}
        onSuccess={() => {
          setIsSubmitVideoModalOpen(false);
        }}
      />

      <Modal isOpen={dealPickerOpen} onClose={() => setDealPickerOpen(false)} title="Chọn sản phẩm đề xuất Deal" icon={<Tag />} stickyHeader maxWidth="2xl" className="kol-deal-product-picker">
        <div className="deal-filters">
          <label><Search size={17}/><input type="search" aria-label="Tìm sản phẩm đề xuất Deal" placeholder="Tìm sản phẩm, SKU, cửa hàng…" value={dealProductSearch} onChange={e => setDealProductSearch(e.target.value)} /></label>
          <label><Store size={17}/><select aria-label="Lọc theo cửa hàng" value={pickerStore} onChange={e => setPickerStore(e.target.value)}>
            <option value="">Tất cả cửa hàng</option>
            {Array.from(pickerStores, ([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select></label>
        </div>
        {loadingProducts ? <p className="text-sm text-[#7D715E] py-6 text-center">Đang tải sản phẩm…</p> : loadProductsError ? <div role="alert" className="text-sm text-red-600">{loadProductsError} <button type="button" className="underline" onClick={prepareDealCatalog}>Thử lại</button></div> : <div className="kol-deal-picker-list">
          <div className="deal-columns"><span>Sản phẩm ({pickerProducts.length})</span><span>Giá bán</span><span>Trạng thái</span></div>
          {pickerProducts.map(product => {
            const nowMs = Date.now();
            const activeOrPendingDeal = dealProposals.find((d) => {
              if (d.closedAt) return false;
              const matchesProduct =
                d.scopeType === 'STORE_WIDE' && d.storeId === product.store.id ||
                d.productId === product.id ||
                d.scopeProducts?.some((sp: any) => sp.productId === product.id);
              if (!matchesProduct) return false;
              if (d.status === 'PENDING' || d.status === 'PENDING_ADMIN_APPROVAL') return true;
              if (d.status === 'APPROVED') return !d.commitmentEndsAt || new Date(d.commitmentEndsAt).getTime() > nowMs;
              return false;
            });
            const isLocked = Boolean(activeOrPendingDeal);
            return (
              <button
                key={product.id}
                type="button"
                disabled={isLocked}
                className="deal-choice"
                onPointerEnter={() => {
                  window.clearTimeout(hoverTimer.current);
                  if (!isLocked) hoverTimer.current = window.setTimeout(() => preloadDealStore(product.store.id), 100);
                }}
                onPointerLeave={() => window.clearTimeout(hoverTimer.current)}
                onFocus={() => preloadDealStore(product.store.id)}
                onClick={() => { if (!isLocked) { setDealPickerOpen(false); openExclusiveDealDialog(product); } }}
              >
                <img src={getSafeProductImageUrl(product.imageUrl)} onError={handleProductImageError} alt="" className="size-12 shrink-0 rounded-lg border border-[#EAE4D7] object-contain" />
                <span className="min-w-0 flex-1">
                  <strong className="block text-sm font-semibold line-clamp-2">{product.title}</strong>
                  <span className="block text-xs text-[#7D715E] mt-1">{product.store.name}</span>
                </span>
                <span className="deal-price">{Number(product.price).toLocaleString('vi-VN')} đ</span>
                {!isLocked ? (
                  <span className="deal-choice-state">Đề xuất <ChevronRight size={16} aria-hidden /></span>
                ) : activeOrPendingDeal?.status === 'APPROVED' ? (
                  <span className="deal-choice-state is-active"><CircleCheck size={16} aria-hidden />Đang có Deal</span>
                ) : (
                  <span className="deal-choice-state is-pending"><Clock3 size={16} aria-hidden />Chờ duyệt</span>
                )}
              </button>
            );
          })}
          {!pickerProducts.length && <p role="status" className="text-sm text-[#7D715E] p-6 text-center">
            {!approvedDealStoreIds.size ? 'Bạn chưa có cửa hàng đã duyệt hợp tác.' : 'Không tìm thấy sản phẩm phù hợp.'}
          </p>}
        </div>}
        {hasMoreEligibleProducts && <button type="button" disabled={loadingMoreProducts} onClick={() => void loadMoreEligibleProducts()} className="kol-create-link-button mt-3 w-full">{loadingMoreProducts ? 'Đang tải…' : 'Tải thêm sản phẩm'}</button>}
      </Modal>
      {/* Modal xác nhận xóa / hủy / gỡ deal độc quyền chuẩn thương hiệu */}
      <ConfirmModal
        isOpen={Boolean(dealToDelete)}
        onClose={() => !deletingDealId && setDealToDelete(null)}
        onConfirm={handleConfirmDeleteDeal}
        isLoading={Boolean(deletingDealId)}
        title={dealToDelete?.status === 'REJECTED' ? 'Xóa đề xuất đã bị từ chối?' : 'Hủy đề xuất deal?'}
        message={dealToDelete?.status === 'REJECTED'
          ? `Bạn muốn xóa đề xuất cho sản phẩm “${dealToDelete?.product?.title}” khỏi danh sách?`
          : `Đề xuất cho sản phẩm “${dealToDelete?.product?.title}” sẽ được thu hồi và không còn chờ duyệt.`}
        confirmText={dealToDelete?.status === 'REJECTED' ? 'Xóa' : 'Hủy đề xuất'}
        variant="danger"
      />
    </div>
  );
}
