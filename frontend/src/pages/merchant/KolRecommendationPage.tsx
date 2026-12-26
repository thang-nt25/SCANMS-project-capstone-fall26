import { ArrowUpRight, Crown, Target, SlidersHorizontal as WeightIcon } from 'lucide-react';
import { createPortal as renderActions } from 'react-dom';
import { KolMatchAnalysisDialog } from '../../components/ai/KolMatchAnalysisDialog';
import { Modal } from '../../components/ui/Modal';
import { CreateExclusiveDealModal } from '../../components/chat/CreateExclusiveDealModal';
import { handleProductImageError, handleAvatarImageError } from '@/utils/image-fallback.utils';
import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Search,
  Filter,
  Medal,
  Gem,
  Award,
  Send,
  X,
  MessageSquare,
  Info,
  RotateCcw,
  Settings2,
  TrendingUp,
  Users, UserPlus,
  CheckCircle2,
  Clock,
  Ban,
  Handshake,
  RefreshCw,
} from 'lucide-react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  aiRecommendationService,
  type KolMatchResult,
  type TargetProductSummary,
} from '../../services/ai-recommendation.service';
import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { MatchingConfigDialog, policyPresets, readPolicy, toBands } from '../../components/ai/MatchingConfigDialog';
import { authService } from '@/services/auth.service';
import api from '../../services/api';
import { Select } from '../../components/ui/Select';
import { KolComparisonModal, KolComparisonDock } from '../../components/ai/KolComparisonPanel';
import { getKolPriceComparison } from '../../utils/ai-price.utils';
import { activePerformanceAxes, matchingPresets, potentialAxes, potentialPresets } from '../../components/ai/matching-settings';
import { ScoreGuide } from '../../components/ai/ScoreGuide';
import { CardScoreAnalysis, ScoreDetails } from '../../components/ai/MatchingContributions';
import type { AiRecommendationResponse } from '../../services/ai-recommendation.service';
import './kol-matching.css';

const PRICE_RANGES = [
  { label: 'Tất cả khoảng giá', value: 'ALL' },
  { label: 'Dưới 200.000đ', value: 'UNDER_200K' },
  { label: '200.000đ - 500.000đ', value: 'FROM_200K_TO_500K' },
  { label: '500.000đ - 1.000.000đ', value: 'FROM_500K_TO_1M' },
  { label: 'Trên 1.000.000đ', value: 'OVER_1M' },
];

const TIERS = [
  { label: 'Tất cả cấp bậc', value: '' },
  { label: 'Đồng trở lên', value: 'BRONZE' },
  { label: 'Bạc trở lên', value: 'SILVER' },
  { label: 'Vàng trở lên', value: 'GOLD' },
  { label: 'Kim Cương', value: 'DIAMOND' },
];

function matchingPreferencesKey() {
  return `scanms-kol-matching:v3:${window.location.pathname}:${localStorage.getItem('current_store_id') || 'platform'}`;
}

function readMatchingPreferences(): { productId?: string; autoScan?: boolean } {
  try {
    return JSON.parse(sessionStorage.getItem(matchingPreferencesKey()) || '{}') || {};
  } catch {
    return {};
  }
}

function matchingPolicyQuery(userId?: string) {
  return { queryKey: ['matching-policy', userId], queryFn: () => readPolicy(), staleTime: 15_000 };
}

function eligibleProducts(res: any) {
  const body = res?.data?.data || res?.data || res;
  return (Array.isArray(body) ? body : body?.items || []).filter(
    (p: any) => p.moderationStatus === 'APPROVED' && p.isActive !== false && !p.isDeleted,
  );
}

function matchingKeys(admin: boolean, user: string | undefined, product: string, mode: string,
  revision: number, goal: string, weights: object, price = 'ALL', tier = '', rate = 0, limit: number | 'all' = 'all') {
  const scopeKey = JSON.stringify([admin, user, product, mode, revision]);
  return { scopeKey, scanKey: JSON.stringify([scopeKey, price, tier, rate, limit, goal, weights]) };
}

function normalizedWeights(weights: typeof matchingPresets[number]['weights']) {
  return Object.fromEntries(Object.entries(weights).map(([key,value])=>[key,value/100])) as typeof weights;
}

export async function prefetchAdminMatching(client: QueryClient, userId: string) {
  try {
    const url = new URLSearchParams(window.location.search);
    const preferred = url.get('productId') || readMatchingPreferences().productId;
    const [catalog, policy] = await Promise.all([
      client.fetchQuery(matchingProductsQuery(userId)),
      client.fetchQuery({...matchingPolicyQuery(userId), retry:false}),
    ]);
    const list = eligibleProducts(catalog);
    const id = list.find((p:any)=>p.id === preferred)?.id ?? list[0]?.id;
    if (!id) return;
    const mode = url.get('kolTab') === 'COLD_START' ? 'COLD_START' : 'PERFORMANCE';
    const goal = policyPresets(policy.config, mode === 'COLD_START')[0];
    const {scopeKey,scanKey} = matchingKeys(true,userId,id,mode,policy.revision,goal.id,goal.weights);
    await client.prefetchQuery({
      queryKey: ['admin-kol-matches', scopeKey, scanKey],
      queryFn: async () => {
        const result = await aiRecommendationService.getRecommendationsForProduct(id, {
          resultScope:'all', mode, campaignGoal:goal.id, weights:normalizedWeights(goal.weights),
        });
        if (result.targetProduct?.productId !== id) throw new Error('Kết quả không đúng sản phẩm.');
        return result;
      },
      staleTime:15_000, gcTime:60_000, retry:false,
    });
  } catch {
    // The visible page handles retry and errors if the speculative request fails.
  }
}

export function matchingProductsQuery(userId?: string) {
  return {
    queryKey: ['matching-products', userId],
    queryFn: () => api.get('/products', { params: { limit: 100 } }),
    staleTime: 30_000,
    retry: false,
  };
}

export default function KolRecommendationPage({ actions, onReturn: _onReturn, storeId, administrative = false, active = true }: { actions?: HTMLElement | null; onReturn?: () => void; storeId?: string; administrative?: boolean; active?: boolean } = {}) {
  const client = useQueryClient();
  const userId = authService.getCurrentUser()?.id;
  const navigate = useNavigate();
  const [products, setProducts] = useState<any[]>([]);
  const [searchParams] = useSearchParams();
  const urlProductId = searchParams.get('productId');
  const [selectedProductId, setSelectedProductId] = useState<string>(
    () => urlProductId || readMatchingPreferences().productId || '',
  );
  const [targetProduct, setTargetProduct] = useState<TargetProductSummary | null>(null);
  const [kols, setKols] = useState<KolMatchResult[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [analyzingKol, setAnalyzingKol] = useState<KolMatchResult | null>(null);
  const [dealRecipient, setDealRecipient] = useState<KolMatchResult | null>(null);

  const [productsReady, setProductsReady] = useState(false);
  const [productLoadFailed, setProductLoadFailed] = useState(false);
  const [productReload, setProductReload] = useState(0);
  const [autoScan, setAutoScan] = useState(() => readMatchingPreferences().autoScan === true);
  const [calculatedAt, setCalculatedAt] = useState('');
  const [scanError, setScanError] = useState('');
  const [weightsOpen, setWeightsOpen] = useState(false);
  const [weightDraft, setWeightDraft] = useState<typeof matchingPresets[number]['weights'] | null>(null);
  const [matchingModel, setMatchingModel] = useState<AiRecommendationResponse['matchingModel']>();
  const lastSuccessfulScan = useRef('');
  const scanVersion = useRef(0);
  const scanBusy = useRef(false);

  // Filters & Mode Tabs
  const urlKolTab = searchParams.get('kolTab');
  const [activeMode, setActiveMode] = useState<'ALL' | 'PERFORMANCE' | 'COLD_START'>(
    urlKolTab === 'COLD_START' ? 'COLD_START' : administrative || urlKolTab === 'PERFORMANCE' ? 'PERFORMANCE' : 'ALL',
  );
  const potential = activeMode === 'COLD_START';
  const axes = potential ? potentialAxes : activePerformanceAxes;
  const axisHelp = {
    semantic: 'Ưu tiên chuyên môn và nội dung sát sản phẩm.',
    conversion: 'Ưu tiên khả năng tạo đơn từ lượt nhấp hợp lệ.',
    priceFit: 'Ưu tiên KOL từng bán ở mức giá tương đương.',
    social: potential ? 'Xét số người theo dõi khai báo, bỏ qua hạng KOL.' : 'Xét độ phủ các kênh và hạng KOL.',
    trust: 'Xét hoàn trả, nộp mẫu và rủi ro truy cập. Hệ số rủi ro vẫn áp dụng khi đặt 0%.',
  };
  const [configOpen,setConfigOpen] = useState(false);
  const policyOptions = matchingPolicyQuery(userId);
  const policyKey = policyOptions.queryKey;
  const policyQuery = useQuery({...policyOptions,enabled:active,retry:1,
    refetchInterval:active ? 60000 : false});
  const policy = policyQuery.data;
  const revision = policy?.revision ?? 0;
  const selectedProduct = products.find((product) => String(product.id) === selectedProductId);
  const targetStoreId = storeId || selectedProduct?.storeId || selectedProduct?.store?.id;
  const storeConfig = targetStoreId ? policy?.config?.byStore?.[targetStoreId] : undefined;
  const minOrders = storeConfig?.formula?.minOrdersForPerformance ?? policy?.config?.formula?.minOrdersForPerformance ?? 5;
  const [savingPreset,setSavingPreset] = useState(false);
  const presets = useMemo(()=>policy?.config ? policyPresets({...policy.config,...storeConfig},potential)
    : potential ? potentialPresets : matchingPresets,[policy,potential,storeConfig]);
  const [settings, setSettings] = useState<Partial<Record<typeof activeMode, typeof matchingPresets[number] & {revision:number}>>>({});
  const chosen = settings[activeMode];
  const selection = chosen?.revision === revision ? chosen : presets.find(p=>p.id===chosen?.id) ?? presets[0];
  const {id: campaignGoal, weights} = selection;
  useEffect(() => {
    if (weightsOpen) setWeightDraft({ ...weights });
  }, [weightsOpen, activeMode, campaignGoal]); // eslint-disable-line react-hooks/exhaustive-deps
  const activeDraft = weightDraft ?? weights;
  const draftValuesValid = axes.every(
    (axis) =>
      Number.isInteger(activeDraft[axis.key]) &&
      activeDraft[axis.key] >= 0 &&
      activeDraft[axis.key] <= 100,
  );
  const draftTotal = axes.reduce(
    (sum, axis) => sum + (Number.isFinite(activeDraft[axis.key]) ? activeDraft[axis.key] : 0),
    0,
  );
  const draftValid = draftValuesValid && draftTotal === 100;
  const groupName = activeMode === 'ALL' ? 'Tất cả KOL' : potential ? 'KOL mới' : 'KOL đã có hiệu suất';
  const groupHint = activeMode === 'ALL'
    ? 'Gồm cả hai nhóm. KOL mới được chấm theo tiềm năng với trọng số riêng, không dựa vào chuyển đổi hoặc giá bán.'
    : potential
    ? 'Dưới '+minOrders+' đơn hợp lệ trong 365 ngày. Chấm tiềm năng theo ngành, nội dung và độ tin cậy. Chưa tính giá bán hoặc chuyển đổi.'
    : 'Từ '+minOrders+' đơn hợp lệ trong 365 ngày. Đánh giá cả ngành, nội dung, chuyển đổi, mức giá và độ tin cậy.';
  const [summaryCounts, setSummaryCounts] = useState<{ performanceCount: number; coldStartCount: number }>({
    performanceCount: 0,
    coldStartCount: 0,
  });
  const [selectedPriceRange, setSelectedPriceRange] = useState<string>('ALL');
  const [selectedMinTier, setSelectedMinTier] = useState<string>('');
  const [selectedFollowerTier, setSelectedFollowerTier] = useState<string>('');
  const [selectedPlatform, setSelectedPlatform] = useState<string>('');
  const [minConversionRate, setMinConversionRate] = useState<number>(0);
  const defaultLimit: number | 'all' = administrative ? 'all' : 6;
  const [limit, setLimit] = useState<number | 'all'>(defaultLimit);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [totalScanned, setTotalScanned] = useState(0);
  const invitationLock = useRef(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterRoot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!filtersOpen) return;
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as HTMLElement;
      if (filterRoot.current?.contains(target) || target.closest('[role="listbox"], [role="option"]')) return;
      setFiltersOpen(false);
    };
    document.addEventListener('pointerdown', closeOutside);
    return () => document.removeEventListener('pointerdown', closeOutside);
  }, [filtersOpen]);

  // Comparison State
  const [compareKolIds, setCompareKolIds] = useState<string[]>([]);
  const [isCompareModalOpen, setIsCompareModalOpen] = useState(false);

  // Cooperation Invitation Modal & Live Status Map
  const [invitingKol, setInvitingKol] = useState<KolMatchResult | null>(null);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [inviteMessage, setInviteMessage] = useState<string>('');
  const [isSendingInvite, setIsSendingInvite] = useState<boolean>(false);
  const [approvingCoopId, setApprovingCoopId] = useState<string | null>(null);
  const [coopByKolId, setCoopByKolId] = useState<
    Record<string, { id?: string; status: string; requestedByKol?: boolean }>
  >({});

  const loadShopCooperations = useCallback(async () => {
    if (administrative) return;
    try {
      const res: any = await api.get('/store-collaborators/shop', {
        headers: { 'x-skip-cache': '1' },
      });
      const body = res?.data || res;
      const map: Record<string, { id?: string; status: string; requestedByKol?: boolean }> = {};
      for (const item of body?.members || []) {
        const cid = item.collaboratorId || item.collaborator?.id;
        if (cid) map[cid] = { id: item.id, status: 'APPROVED', requestedByKol: Boolean(item.requestedByKol) };
      }
      for (const item of body?.pendingRequests || []) {
        const cid = item.collaboratorId || item.collaborator?.id;
        if (cid) map[cid] = { id: item.id, status: 'PENDING', requestedByKol: Boolean(item.requestedByKol) };
      }
      for (const item of body?.closedRelations || []) {
        const cid = item.collaboratorId || item.collaborator?.id;
        if (cid && !map[cid]) {
          map[cid] = { id: item.id, status: item.status, requestedByKol: Boolean(item.requestedByKol) };
        }
      }
      setCoopByKolId(map);
    } catch {
      /* keep fallback statuses from AI response */
    }
  }, [administrative]);

  useEffect(() => {
    void loadShopCooperations();
    const onChanged = () => void loadShopCooperations();
    window.addEventListener('focus', onChanged);
    window.addEventListener('scanms_cooperation_changed', onChanged);
    return () => {
      window.removeEventListener('focus', onChanged);
      window.removeEventListener('scanms_cooperation_changed', onChanged);
    };
  }, [loadShopCooperations]);

  useEffect(() => {
    if (!productsReady) return;
    try {
      sessionStorage.setItem(
        matchingPreferencesKey(),
        JSON.stringify({ productId: selectedProductId, autoScan }),
      );
    } catch {
      /* ignore storage errors */
    }
  }, [productsReady, selectedProductId, autoScan]);

  useEffect(() => {
    if (!invitingKol && !analyzingKol && !isCompareModalOpen && !filtersOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || isSendingInvite) return;
      setInvitingKol(null);
      setAnalyzingKol(null);
      setFiltersOpen(false);
      setIsCompareModalOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [invitingKol, analyzingKol, isCompareModalOpen, isSendingInvite, filtersOpen]);

  useEffect(() => { setCompareKolIds([]); setAnalyzingKol(null); }, [activeMode, selectedProductId]);

  // 1. Fetch Merchant Products to populate dropdown
  useEffect(() => {
    let cancelled = false;
    const fetchProducts = async () => {
      setProductsReady(false);
      setProductLoadFailed(false);
      try {
        const catalog = matchingProductsQuery(userId);
        const res: any = administrative ? await client.fetchQuery(catalog) : await catalog.queryFn();
        if (cancelled) return;
        const list = eligibleProducts(res);
        setProducts(list);
        if (list.length > 0) {
          setSelectedProductId((prev) => {
            const chosen = urlProductId || prev;
            return list.some((product: any) => product.id === chosen) ? chosen : list[0]?.id || '';
          });
        } else {
          setSelectedProductId('');
        }
      } catch {
        if (cancelled) return;
        setProductLoadFailed(true);
        toast.error('Không tải được sản phẩm của shop. Bạn vẫn có thể quét hồ sơ KOL chung.');
      } finally {
        if (!cancelled) setProductsReady(true);
      }
    };
    fetchProducts();
    return () => { cancelled = true; };
  }, [urlProductId, productReload, administrative, client, userId]);

  // 2. Fetch recommendations whenever product or filters change
  const {scopeKey,scanKey} = matchingKeys(administrative,userId,selectedProductId,activeMode,
    revision,campaignGoal,weights,selectedPriceRange,selectedMinTier,minConversionRate,limit);
  const [loadedScope, setLoadedScope] = useState('');
  const sliderChanged = useRef(false);
  const fetchRecommendations = useCallback(async (isManualRefresh = false) => {
    const version = ++scanVersion.current;

    scanBusy.current = true;
    setScanError('');
    const queryKey = ['admin-kol-matches', scopeKey, scanKey];
    setLoading(true);
    try {
      const params: any = { ...(administrative ? { resultScope: 'all' } : { limit: 100 }), mode: activeMode, campaignGoal, weights: normalizedWeights(weights) };
      if (activeMode !== 'COLD_START') {
        if (selectedPriceRange && selectedPriceRange !== 'ALL') {
          params.priceRange = selectedPriceRange;
        }
        if (minConversionRate > 0) {
          params.minConversionRate = minConversionRate;
        }
      }
      if (selectedMinTier) {
        params.minTier = selectedMinTier;
      }

      const request = async () => {
        const result = selectedProductId
          ? await aiRecommendationService.getRecommendationsForProduct(selectedProductId, params, isManualRefresh)
          : await aiRecommendationService.getGeneralRecommendations(params, isManualRefresh);
        if (selectedProductId && result.targetProduct?.productId !== selectedProductId) {
          throw new Error('Kết quả chưa đúng sản phẩm đang chọn. Vui lòng quét lại.');
        }
        return result;
      };
      if (isManualRefresh) await client.invalidateQueries({queryKey: ['admin-kol-matches', scopeKey], refetchType: 'none'});
      const res = await client.fetchQuery({
        queryKey, queryFn: request,
        staleTime: isManualRefresh ? 0 : 15_000, gcTime: 60_000, retry: false,
      });
      if (version !== scanVersion.current) return;
      setLoadedScope(scopeKey);
      setCalculatedAt(res.calculatedAt || new Date().toISOString());
      setMatchingModel(res.matchingModel);
      setTotalScanned(res.totalKolsScanned || 0);
      setKols(res.recommendedKols || []);
      if (res.summaryCounts) {
        setSummaryCounts(res.summaryCounts);
      }
      setTargetProduct(res.targetProduct || null);
      lastSuccessfulScan.current = scanKey;
      if (isManualRefresh) toast.success('Đã quét lại gợi ý KOL.');
    } catch (err: any) {
      if (version !== scanVersion.current) return;
      if (lastSuccessfulScan.current !== scanKey) {
        setKols([]);
        setTargetProduct(null);
      }
      setScanError(err.message || 'Không kết nối được máy chủ để quét KOL.');
      if (isManualRefresh) toast.error('Chưa quét lại được. Vui lòng thử lại.');
    } finally {
      if (version === scanVersion.current) {
        scanBusy.current = false;
        setLoading(false);
      }
    }
  }, [client, scopeKey, scanKey, selectedProductId, selectedPriceRange, selectedMinTier, minConversionRate, limit, activeMode, campaignGoal, weights]);

  const latestRecommendationScan = useRef(fetchRecommendations);

  useEffect(() => {
    if (!productsReady || !active || !policy) return;
    const sliding = sliderChanged.current;
    sliderChanged.current = false;
    setLoading(true);
    setScanError('');
    setAnalyzingKol(null);
    setInvitingKol(null);
    const debounce = sliding ? setTimeout(() => void fetchRecommendations(), 120) : undefined;
    if (!sliding) void fetchRecommendations();
    return () => {
      clearTimeout(debounce);
      scanVersion.current += 1;
      scanBusy.current = false;
    };
  }, [productsReady, fetchRecommendations, active,policy]);

  useEffect(() => {
    latestRecommendationScan.current = fetchRecommendations;
  }, [fetchRecommendations]);

  useEffect(() => {
    if (!productsReady || !autoScan || !active || !policy) return;
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible' && !scanBusy.current) {
        void latestRecommendationScan.current();
      }
    }, 60000);
    return () => clearInterval(timer);
  }, [productsReady, autoScan, active,policy]);

  // Filtered KOLs by search & auxiliary channel filters (follower tier, platform)
  const displayedKols = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return kols.filter((k) => {
      if (selectedFollowerTier && k.evidence?.followerTier !== selectedFollowerTier) return false;
      if (
        selectedPlatform &&
        !(k.socialChannels ?? []).some(
          (ch) => String(ch.platform).toUpperCase() === selectedPlatform,
        )
      ) {
        return false;
      }
      if (!q) return true;
      return (
        k.fullName.toLowerCase().includes(q) ||
        k.bio?.toLowerCase().includes(q) ||
        k.tierName.toLowerCase().includes(q) ||
        k.lifetimeStats?.primaryCategory?.toLowerCase().includes(q)
      );
    });
  }, [kols, searchQuery, selectedFollowerTier, selectedPlatform]);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeMode, selectedProductId, searchQuery, selectedFollowerTier, selectedPlatform, selectedMinTier, selectedPriceRange, minConversionRate, limit]);

  const PAGE_SIZE = 6;
  const limitedKols = limit === 'all' ? displayedKols : displayedKols.slice(0, limit);
  const totalPages = Math.max(1, Math.ceil(limitedKols.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const pagedKols = limitedKols.slice(pageStart, pageStart + PAGE_SIZE);



  // Compare handlers
  const toggleCompareKol = (kolId: string) => {
    setCompareKolIds((prev) => {
      if (prev.includes(kolId)) {
        return prev.filter((id) => id !== kolId);
      }
      if (prev.length >= 3) {
        toast.info('Bạn chỉ có thể so sánh tối đa 3 KOL cùng lúc.');
        return prev;
      }
      return [...prev, kolId];
    });
  };

  const selectedCompareKols = useMemo(() => {
    return compareKolIds
      .map((id) => kols.find((k) => k.collaboratorId === id))
      .filter((k): k is KolMatchResult => !!k);
  }, [kols, compareKolIds]);

  const handleNegotiateDeal = (kol: KolMatchResult) => {
    if (administrative) return;
    navigate(`/merchant/kol-hub?kol=${kol.collaboratorId}&tab=messages`);
  };

  const buildSafeInviteNote = (productTitle: string | undefined, rawMessage: string) => {
    const cleanMsg = rawMessage.trim();
    if (!productTitle) return cleanMsg.slice(0, 255);
    const shortTitle = productTitle.trim().slice(0, 60);
    const prefix = `Quan tâm SP: ${shortTitle}`;
    if (!cleanMsg) return prefix.slice(0, 255);
    return `${prefix}. ${cleanMsg}`.slice(0, 255);
  };

  // Handle Cooperation Invitation Submission
  const handleSendVipInvite = async () => {
    if (administrative || !invitingKol || invitationLock.current) return;
    invitationLock.current = true;
    setIsSendingInvite(true);
    try {
      const safeNote = buildSafeInviteNote(selectedProduct?.title, inviteMessage);
      const result: any = await api.post('/store-collaborators/invite', {
        email: invitingKol.email,
        ...(safeNote ? { note: safeNote } : {}),
      });
      const body = result?.data || result;
      if (!body?.invitation?.id) throw new Error('Máy chủ chưa xác nhận lời mời.');
      setCoopByKolId((prev) => ({
        ...prev,
        [invitingKol.collaboratorId]: {
          id: body.invitation.id,
          status: 'PENDING',
          requestedByKol: false,
        },
      }));
      window.dispatchEvent(new Event('scanms_cooperation_changed'));
      toast.success(`Đã gửi lời mời hợp tác cho ${invitingKol.fullName}.`);
      setInviteMessage('');
      setInvitingKol(null);
    } catch (err: any) {
      toast.error(
        'Gửi lời mời thất bại: ' +
        (err?.response?.data?.message || err.message || 'Lỗi'),
      );
    } finally {
      invitationLock.current = false;
      setIsSendingInvite(false);
    }
  };

  const handleApproveKolRequest = async (kol: KolMatchResult, coopId?: string) => {
    if (administrative || !coopId || approvingCoopId) return;
    setApprovingCoopId(coopId);
    try {
      await api.patch(`/store-collaborators/${coopId}/shop-approve`, {});
      setCoopByKolId((prev) => ({
        ...prev,
        [kol.collaboratorId]: { id: coopId, status: 'APPROVED', requestedByKol: true },
      }));
      window.dispatchEvent(new Event('scanms_cooperation_changed'));
      toast.success(`Đã duyệt hợp tác với ${kol.fullName}. Hai bên có thể đề xuất Deal ngay.`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || err.message || 'Không thể duyệt yêu cầu.');
    } finally {
      setApprovingCoopId(null);
    }
  };

  const getTierBadge = (tierName: string) => {
    const tier = (tierName || '').toUpperCase();
    const label =
      tier.includes('DIAMOND') || tier.includes('KIM CƯƠNG')
        ? 'Kim cương'
        : tier.includes('PLATINUM') || tier.includes('BẠCH KIM')
          ? 'Bạch kim'
          : tier.includes('GOLD') || tier.includes('VÀNG')
            ? 'Vàng'
            : tier.includes('SILVER') || tier.includes('BẠC')
              ? 'Bạc'
              : tier.includes('BRONZE') || tier.includes('ĐỒNG')
                ? 'Đồng'
                : 'Chưa xếp hạng';
    return (
      <span className="inline-flex items-center gap-[5px] rounded-full border border-[#EEDFC6] bg-[#FBF5EB] px-2.5 py-0.5 text-[11px] font-bold text-[#8C6226]">
        {label === 'Kim cương' ? <Gem size={14} /> : <Medal size={14} />} {label}
      </span>
    );
  };

  const getRankBadge = (idx: number) => <span className="text-xs font-semibold tabular-nums text-[#7D715E]">#{idx + 1}</span>;

  const compact = !administrative && !!actions;
  const activeFilterCount = Number(Boolean(selectedMinTier)) + Number(Boolean(selectedFollowerTier)) + Number(Boolean(selectedPlatform)) + Number(limit !== defaultLimit)
    + (activeMode !== 'COLD_START' ? Number(selectedPriceRange !== 'ALL') + Number(minConversionRate > 0) : 0);
  const hasActiveFilters = activeFilterCount > 0;

  return (
    <div className="kol-recommendation-page space-y-5">
      {policyQuery.isError && <p role="alert">Chưa tải được cấu hình AI. <button onClick={()=>void policyQuery.refetch()}>Thử lại</button></p>}
      {administrative && authService.getCurrentUser()?.role==='SYSTEM_ADMIN' && configOpen && policy &&
        <MatchingConfigDialog initial={policy} onClose={()=>setConfigOpen(false)} onSave={next=>{
          client.setQueryData(policyKey,next);
          setConfigOpen(false);
        }}/>}
      {!administrative && actions && renderActions(<>
        <button type="button" data-primary aria-expanded={weightsOpen} onClick={()=>setWeightsOpen(true)}><WeightIcon size={16}/>Tùy chỉnh</button>
        <button type="button" onClick={()=>setShowInfoModal(true)}><Info size={16}/>Cách tính điểm</button>
      </>, actions)}
      <div className={compact ? "radar-commandbar merchant-matching" : "radar-commandbar"}>
        <div className="radar-product-toolbar">
          <div className="radar-product-field"><label htmlFor="matching-target-product" className="mb-1.5 block text-xs font-medium text-[#7D715E]">Sản phẩm đối sánh</label><Select id="matching-target-product" className="w-full radar-product-select" aria-label="Sản phẩm đối sánh" value={selectedProductId} onChange={event => setSelectedProductId(event.target.value)}
            triggerContent={selectedProduct ? <span className="flex min-w-0 flex-1 items-center justify-center gap-2 text-center">
              <img src={selectedProduct.imageUrl || selectedProduct.thumbnailUrl || '/assets/product-placeholder.svg'} alt="" onError={handleProductImageError} className="size-7 shrink-0 rounded border border-[#EAE4D7] bg-white object-contain" />
              <span className={compact ? "flex min-w-0 flex-1 items-center justify-between gap-2 text-left" : "min-w-0"}><span className="block truncate text-xs font-medium" title={selectedProduct.title || selectedProduct.name}>{selectedProduct.title || selectedProduct.name}</span><span className="block shrink-0 whitespace-nowrap text-xs text-[#7D715E] tabular-nums">{Number(selectedProduct.price || 0).toLocaleString('vi-VN')} ₫</span></span>
            </span> : <span className="min-w-0 flex-1 truncate text-center">{productsReady ? 'Tất cả sản phẩm' : 'Đang tải sản phẩm…'}</span>}
            options={[{ value: '', label: productsReady ? 'Tất cả sản phẩm' : 'Đang tải sản phẩm…' }, ...products.map(product => ({ value: String(product.id), label: `${product.title || product.name} · ${Number(product.price || 0).toLocaleString('vi-VN')} ₫`, content: <span className="flex min-w-0 items-center gap-2"><img src={product.imageUrl || product.thumbnailUrl || '/assets/product-placeholder.svg'} alt="" onError={handleProductImageError} className="size-7 shrink-0 rounded border border-[#EAE4D7] bg-white object-contain" /><span className="min-w-0"><span className="block text-xs">{product.title || product.name}</span><span className="text-[11px] text-[#7D715E]">{Number(product.price || 0).toLocaleString('vi-VN')} ₫</span></span></span> }))]} />
          </div>
          {compact && <div className="min-w-0">
            <label htmlFor="matching-goal" className="mb-1.5 block text-xs font-medium text-[#7D715E]">Mục tiêu đối sánh</label>
            <Select id="matching-goal" aria-label="Mục tiêu đối sánh" className="w-full" value={campaignGoal}
              triggerContent={<span className="flex min-w-0 items-center gap-2"><Target size={17} color="#B88E4F"/><span className="truncate">{selection.label}</span></span>}
              options={presets.map(preset => ({value:preset.id, label:preset.label}))}
              onChange={event => {
                const preset = presets.find(item => item.id === event.target.value);
                if (preset) setSettings(current => ({...current, [activeMode]: {...preset, revision}}));
              }}/>
          </div>}
          {administrative && <button className="marketing-weights" type="button" aria-expanded={weightsOpen} onClick={()=>setWeightsOpen(true)}>Tinh chỉnh trọng số</button>}{administrative ? actions && renderActions(<>
            {authService.getCurrentUser()?.role==='SYSTEM_ADMIN' && <button className="config-open" type="button" disabled={!policy?.config} onClick={()=>setConfigOpen(true)}><Settings2/>Cấu hình AI</button>}
            <button type="button" onClick={() => setShowInfoModal(true)}><Info/>Cách tính điểm</button>
            <button type="button" disabled={loading} onClick={() => { if (!scanBusy.current) void fetchRecommendations(true); }}>
              <RotateCcw className={loading ? 'animate-spin' : ''}/>Tính lại
            </button>
          </>, actions) : <div className="radar-command-heading">{!actions && <button type="button" aria-label="Cơ chế đối sánh" title="Cơ chế đối sánh" onClick={() => setShowInfoModal(true)}><Info size={15} /><span>Cách tính điểm</span></button>}
            <button type="button" className="radar-rescan" aria-label="Quét lại gợi ý KOL"
              title={`Quét lại${calculatedAt ? ` · Cập nhật ${new Date(calculatedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}` : ''}`}
              onClick={() => { if (!scanBusy.current) void fetchRecommendations(true); }} disabled={loading} aria-busy={loading}>
              <RotateCcw size={16} aria-hidden="true" className={loading ? 'animate-spin' : ''} />
            {compact && "Quét lại"}</button></div>}
        </div>
        {productsReady && products.length === 0 && <div className="flex flex-wrap items-center gap-2 pb-3 text-xs text-[#7D715E]" role="status">
          <span>{productLoadFailed ? 'Chưa tải được danh sách sản phẩm đối sánh.' : 'Chưa có sản phẩm đã duyệt để đối sánh. Bạn vẫn có thể xem tất cả hồ sơ KOL.'}</span>
          <button type="button" className="rounded border border-[#EAE4D7] bg-white px-2 py-1 text-[#B88E4F]" onClick={() => setProductReload(value => value + 1)}>Tải lại sản phẩm</button>
        </div>}
        {!compact && <div className="matching-strategy">
          <div className="matching-strategy-heading"><span>Mục tiêu đối sánh</span>{!administrative && !actions && <button type="button" aria-expanded={weightsOpen} onClick={()=>setWeightsOpen(value=>!value)}>Tinh chỉnh trọng số</button>}</div>
          <div className="matching-goals" role="group" aria-label="Mục tiêu đối sánh">{presets.map(preset=>{
            const activePreset = campaignGoal===preset.id && axes.every(axis=>weights[axis.key]===preset.weights[axis.key]);
            const tip = potential
              ? `Nội dung ${preset.weights.semantic}% · Tin cậy ${preset.weights.trust}%`
              : `Nội dung ${preset.weights.semantic}% · Chuyển đổi ${preset.weights.conversion}% · Khớp giá ${preset.weights.priceFit}% · Tin cậy ${preset.weights.trust}%`;
            return <button
              type="button"
              key={preset.id}
              title={tip}
              aria-pressed={activePreset}
              onClick={()=>setSettings(current=>({...current,[activeMode]:{...preset,revision}}))}
            >{preset.label}</button>;
          })}</div>
        </div>}
          <Modal isOpen={weightsOpen} onClose={()=>{if(!savingPreset)setWeightsOpen(false)}} title="Tinh chỉnh trọng số"
            stickyHeader icon={<WeightIcon size={18}/>}
            subtitle={(potential ? 'KOL mới' : 'KOL đã có hiệu suất') + ' · ' + selection.label} maxWidth="2xl"
            className="matching-weights-dialog rounded-[10px]! [&_.modal-header]:px-5 [&_.modal-header]:py-3 [&_.modal-footer]:bg-[#FAF8F5] [&_.modal-footer]:px-5"
            bodyClassName="px-5 py-0 sm:px-6 sm:py-0"
            footer={
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div role="status" className="text-xs font-medium tabular-nums">
                  Tổng trọng số <strong className="ml-1 text-sm">{draftTotal}%</strong>
                  {!draftValid && <div className="text-[#DC2626]">{!draftValuesValid ? 'Nhập số nguyên từ 0 đến 100' :
                    draftTotal < 100 ? `Còn thiếu ${100-draftTotal}%` : `Vượt ${draftTotal-100}%`}</div>}
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" className="h-10 rounded border border-[#EAE4D7] bg-white px-4 text-sm hover:bg-[#FBF5EB]" onClick={()=>setWeightsOpen(false)} disabled={savingPreset}>Hủy</button>
                  <button type="button" disabled={savingPreset || !draftValid}
                    className="weight-apply h-10 rounded bg-[#C59B58] px-5 text-sm font-semibold text-[#1A1612] hover:bg-[#B88E4F] disabled:cursor-not-allowed disabled:opacity-50"
                    onClick={()=>{
                      if (!draftValid) return;
                      sliderChanged.current = true;
                      setSettings(current=>({...current,[activeMode]:{...selection,revision,weights:{...activeDraft}}}));
                      setWeightsOpen(false);
                    }}
                  >
                    Áp dụng
                  </button>
                </div>
              </div>
            }>
            <div>
              {activeMode === 'ALL' && <p className="mt-3 flex items-center gap-2 rounded bg-[#FBF5EB] px-3 py-2 text-xs text-[#805b27]"><Info size={15}/>Nhóm KOL mới dùng trọng số riêng.</p>}
              <div className="divide-y divide-[#EAE4D7]">
                {axes.map(axis=><label key={axis.key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-3 sm:gap-6 sm:py-3.5">
                  <div className="min-w-0">
                    <span className="block text-sm font-semibold text-[#1A1612]">{axis.label}</span>
                    <small className="mt-1 block text-xs sm:text-[13px] text-[#7D715E]">{axisHelp[axis.key]}</small>
                  </div>
                  <div className="flex h-10 items-center justify-between gap-2 rounded border sm:h-11 sm:w-28 border-[#EEDFC6] bg-white px-3 focus-within:border-[#B88E4F] focus-within:ring-2 focus-within:ring-[#FBF5EB]">
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      inputMode="numeric"
                      aria-label={'Trọng số '+axis.label}
                      value={Number.isFinite(activeDraft[axis.key]) ? activeDraft[axis.key] : ''}
                      onChange={event=>{
                        const raw = event.target.value;
                        const parsed = raw === '' ? NaN : Math.trunc(Number(raw));
                        setWeightDraft({ ...activeDraft, [axis.key]: parsed });
                      }}
                      disabled={savingPreset} className="w-10 sm:w-16 text-right text-sm font-semibold tabular-nums outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <span className="text-xs font-semibold text-[#7D715E]">%</span>
                  </div>
                </label>)}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EAE4D7] py-3">
                <button type="button" disabled={savingPreset} className="flex items-center gap-1.5 py-2 text-xs font-medium text-[#805b27] hover:underline" onClick={()=>{
                  const preset = presets.find(item=>item.id===campaignGoal)!;
                  setWeightDraft({ ...preset.weights });
                }}><RotateCcw size={14}/>Đặt lại theo mục tiêu</button>
                {!administrative && targetStoreId && (
                  <button
                    type="button"
                    disabled={savingPreset || !draftValid}
                    className="rounded border border-[#EEDFC6] bg-white px-3 py-2 text-xs font-semibold text-[#805b27] hover:bg-[#C59B58] hover:text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                    onClick={async () => {
                      if (!draftValid) return;
                      setSavingPreset(true);

                      try {
                        const res: any = await api.post('/ai/matching-config/store-preset', {
                          storeId: targetStoreId,
                          mode: potential ? 'COLD_START' : 'PERFORMANCE',
                          goal: campaignGoal,
                          weights: activeDraft,
                        });
                        const next = res.data?.data ?? res.data ?? res;
                        if (policy) client.setQueryData(policyKey, { ...policy, ...next });
                        setSettings(current=>({...current,[activeMode]:{...selection,revision,weights:{...activeDraft}}}));
                        setWeightsOpen(false);
                        toast.success('Đã lưu trọng số mặc định cho cửa hàng.');
                      } catch (err: any) {
                        toast.error(err?.response?.data?.message || 'Chưa lưu được trọng số mặc định.');
                      } finally {setSavingPreset(false)}
                    }}
                  >
                    {savingPreset ? 'Đang lưu…' : 'Lưu mặc định cho cửa hàng'}
                  </button>
                )}
              </div>
            </div>
          </Modal>
        <div className="radar-results-toolbar">
          <div className="radar-mode-tabs" role="group" aria-label="Nhóm KOL"><div>
            {!administrative && <button type="button" aria-pressed={activeMode === 'ALL'} onClick={() => setActiveMode('ALL')}><Users size={14}/><span>Tất cả</span><span className="radar-mode-count tabular-nums">{summaryCounts.performanceCount + summaryCounts.coldStartCount}</span></button>}
            <button type="button" aria-pressed={activeMode === 'PERFORMANCE'} onClick={() => setActiveMode('PERFORMANCE')}><TrendingUp size={14} /><span>Đã có hiệu suất</span><span className="radar-mode-count tabular-nums">{summaryCounts.performanceCount}</span></button>
            <button type="button" aria-pressed={activeMode === 'COLD_START'} onClick={() => setActiveMode('COLD_START')}><UserPlus size={14} /><span>KOL mới</span><span className="radar-mode-count tabular-nums">{summaryCounts.coldStartCount}</span></button>
          </div></div>
          <label className="radar-search"><Search size={15} /><input aria-label="Tìm KOL" value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder="Tìm kiếm KOL…" /></label>
          <div ref={filterRoot} className="relative"><button className="radar-advanced" type="button" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(!filtersOpen)}>{compact ? <WeightIcon size={15}/> : <Filter size={14}/>}Bộ lọc{activeFilterCount > 0 && <span className="radar-mode-count">{activeFilterCount}</span>}</button>
            {filtersOpen && (
              <>
                <div role="dialog" aria-label="Bộ lọc KOL" className="radar-filter-popover absolute right-0 top-full mt-2 z-30 w-80 max-w-[calc(100vw-32px)] rounded-xl border border-[#EAE4D7] bg-white p-4 shadow-xl space-y-3 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between border-b border-[#EAE4D7] pb-2">
                    <span className="flex items-center gap-2 text-sm font-bold text-[#1A1612]">{compact && <WeightIcon size={16} color="#B88E4F"/>}Bộ lọc</span>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPriceRange('ALL');
                          setSelectedMinTier('');
                          setSelectedFollowerTier('');
                          setSelectedPlatform('');
                          setMinConversionRate(0);
                          setLimit(defaultLimit);
                        }}
                        className="radar-filter-reset"
                      >
                        <RotateCcw size={12} aria-hidden="true"/>Đặt lại
                      </button>

                    )}
                  </div>

                  <div><span className="mb-1 block text-[11px] font-semibold text-[#7D715E]">Cấp bậc</span>
                    <Select aria-label="Cấp bậc KOL" portal value={selectedMinTier} onChange={event => setSelectedMinTier(event.target.value)} options={TIERS.map(tier => ({ value: tier.value, label: tier.label, content: <span className="flex items-center gap-2 whitespace-nowrap text-xs">{tier.value && (tier.value === 'DIAMOND' ? <Gem size={14} aria-hidden="true" /> : <Medal size={14} aria-hidden="true" />)}{tier.label}</span> }))} />
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#7D715E]">Số người theo dõi</label>
                    <Select
                      aria-label="Số người theo dõi"
                      value={selectedFollowerTier}
                      onChange={(e) => setSelectedFollowerTier(e.target.value)}
                      className="w-full text-xs"
                    >
                      <option value="">Tất cả quy mô</option>
                      <option value="NANO">Dưới 10.000</option>
                      <option value="MICRO">10.000 – 99.999</option>
                      <option value="MID">100.000 – 499.999</option>
                      <option value="MACRO">500.000 – 999.999</option>
                      <option value="MEGA">Từ 1.000.000 trở lên</option>
                    </Select>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-[#7D715E]">Nền tảng MXH (phụ trợ)</label>
                    <Select
                      aria-label="Nền tảng MXH"
                      value={selectedPlatform}
                      onChange={(e) => setSelectedPlatform(e.target.value)}
                      className="w-full text-xs"
                    >
                      <option value="">Tất cả nền tảng</option>
                      <option value="TIKTOK">TikTok</option>
                      <option value="YOUTUBE">YouTube</option>
                      <option value="FACEBOOK">Facebook</option>
                      <option value="INSTAGRAM">Instagram</option>
                      <option value="THREADS">Threads</option>
                      <option value="TELEGRAM">Telegram</option>
                      <option value="ZALO">Zalo</option>
                      <option value="SHOPEE_VIDEO">Shopee Video</option>
                      <option value="LEMON8">Lemon8</option>
                      <option value="OTHER">Khác</option>
                    </Select>
                  </div>
                  <div className={activeMode === 'COLD_START' ? 'hidden' : ''}>
                    <label className="block text-[11px] font-semibold text-[#7D715E] mb-1">
                      Khoảng giá phù hợp {activeMode === 'COLD_START' && <span className="text-[10px] font-normal">(Không áp dụng KOL mới)</span>}
                    </label>
                    <Select
                      aria-label="Khoảng giá phù hợp" portal
                      value={selectedPriceRange}
                      onChange={(e) => setSelectedPriceRange(e.target.value)}
                      disabled={activeMode === 'COLD_START'}
                      className="w-full text-xs"
                    >
                      {PRICE_RANGES.map((pr) => (
                        <option key={pr.value} value={pr.value}>
                          {pr.label}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div>
                    <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-[#655A49]">
                      Số gợi ý tối đa
                      {compact && <span role="status" className="text-[#895514] tabular-nums">
                        {loading ? 'Đang cập nhật…' : scanError ? 'Chưa cập nhật' : `Đang hiện ${displayedKols.length} KOL`}
                      </span>}
                    </div>
                    {compact ? <div className="kol-limit-options" role="group" aria-label="Số gợi ý tối đa">
                      {[3,6,12,24,100].map(count => (
                        <button type="button" key={count} aria-pressed={limit === count} onClick={() => setLimit(count)}>
                          {count === 100 && totalScanned <= 100 ? 'Tất cả' : count}
                        </button>
                      ))}
                    </div> : <Select
                      aria-label="Số gợi ý tối đa" value={String(limit)}
                      onChange={(e) => setLimit(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                      className="w-full text-xs"
                    >
                      {administrative ? <option value="all">Tất cả KOL</option> :
                        <option value="100">{totalScanned > 100 ? '100 KOL' : 'Tất cả KOL'}</option>}
                      <option value="3">3 KOL</option>
                      <option value="6">6 KOL</option>
                      <option value="12">12 KOL</option>
                      <option value="24">24 KOL</option>
                    </Select>}
                  </div>

                  <div className={activeMode === 'COLD_START' ? 'hidden' : ''}>
                    <div className="flex items-center justify-between text-[11px] font-semibold text-[#7D715E] mb-1">
                      <span>Chuyển đổi tối thiểu</span>
                      <span className="font-bold text-[#B88E4F] tabular-nums">{minConversionRate}%</span>
                    </div>
                    <input
                      type="range" aria-label="Chuyển đổi tối thiểu" aria-valuetext={`${minConversionRate}%`}
                      style={compact ? {background: `linear-gradient(to right,#C59B58 ${minConversionRate / 15 * 100}%,#EAE4D7 0)`} : undefined}
                      min="0"
                      max="15"
                      step="0.5"
                      value={minConversionRate}
                      disabled={activeMode === 'COLD_START'}
                      onChange={(e) => { sliderChanged.current = true; setMinConversionRate(parseFloat(e.target.value)); }}
                      className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[#EAE4D7] accent-[#C59B58] mt-1.5"
                    />
                  </div>
                  <label className="flex items-center justify-between gap-2 border-t border-[#EAE4D7] pt-3 text-xs text-[#655A49]">Tự cập nhật mỗi 60 giây<input aria-label="Tự cập nhật mỗi 60 giây" type="checkbox" checked={autoScan} onChange={event => setAutoScan(event.target.checked)} className="size-4 accent-[#C59B58]" /></label>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 3. Error Alert */}
      {scanError && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EAE4D7] px-4 py-2 text-xs text-[#DC2626]">
          <span title={scanError}>Không cập nhật được.</span>
          <button
            type="button"
            onClick={() => void fetchRecommendations()}
            className="font-bold underline text-[#B88E4F]"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* 4. Results Grid: State-of-the-art Matchmaker Cards */}
      <div className="kol-results-container" aria-busy={loading} inert={loading && loadedScope === scopeKey}>
        {loading && (loadedScope !== scopeKey || !kols.length) ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="animate-pulse rounded-2xl border border-[#EAE4D7] bg-white p-5 space-y-4 shadow-2xs"
              >
                <div className="flex items-center justify-between">
                  <div className="h-6 w-24 bg-[#F3EFE6] rounded-full" />
                  <div className="h-4 w-12 bg-[#F3EFE6] rounded-md" />
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 bg-[#F3EFE6] rounded-2xl" />
                  <div className="flex-1 space-y-2">
                    <div className="h-4 w-32 bg-[#F3EFE6] rounded" />
                    <div className="h-3 w-20 bg-[#F3EFE6] rounded" />
                  </div>
                </div>
                <div className="h-36 bg-[#FAF8F5] rounded-xl" />
                <div className="grid grid-cols-3 gap-2">
                  <div className="h-10 bg-[#FAF8F5] rounded-xl" />
                  <div className="h-10 bg-[#FAF8F5] rounded-xl" />
                  <div className="h-10 bg-[#FAF8F5] rounded-xl" />
                </div>
                <div className="h-9 bg-[#F3EFE6] rounded-xl" />
              </div>
            ))}
          </div>
        ) : displayedKols.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-[#EAE4D7] bg-white p-12 text-center space-y-3">
            <div className="w-10 h-10 rounded-lg bg-[#FBF5EB] border border-[#EEDFC6] text-[#B88E4F] flex items-center justify-center mx-auto">
              <Search className="w-6 h-6" />
            </div>
            <h3 className="text-base font-bold text-[#1A1612]">
              {activeMode === 'COLD_START'
                ? 'Chưa có KOL mới tiềm năng phù hợp tiêu chí'
                : 'Không tìm thấy KOL phù hợp tiêu chí'}
            </h3>

            <button
              type="button"
              onClick={() => {
                setSelectedPriceRange('ALL');
                setSelectedMinTier('');
                setSelectedFollowerTier('');
                setSelectedPlatform('');
                setMinConversionRate(0);
                setSearchQuery('');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C59B58] text-[#1A1612] font-bold text-xs hover:bg-[#B88E4F] transition shadow-xs cursor-pointer"
            >
              <RotateCcw size={13} />
              <span>Đặt lại bộ lọc</span>
            </button>
          </div>
        ) : (
          <>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {pagedKols.map((kol, idx) => {
              const isComparing = compareKolIds.includes(kol.collaboratorId);
              const isColdStart =
                kol.scoringMode === 'COLD_START' ||
                Boolean(kol.isRisingStar) ||
                Number(kol.lifetimeStats?.totalOrders || 0) < 5;
              const priceComp = getKolPriceComparison(
                kol.lifetimeStats?.avgSellingPrice,
                targetProduct?.price,
              );
              const totalFollowers = kol.evidence?.followers ?? (kol.socialChannels || []).reduce(
                (sum, ch) => sum + Number(ch.followerCount || 0),
                0,
              );
              const primaryPlatform =
                kol.socialChannels?.find((ch) => ch.isPrimary)?.platform ||
                kol.socialChannels?.[0]?.platform ||
                'Chưa liên kết';

              const liveCoop = coopByKolId[kol.collaboratorId];
              const coopStatus = liveCoop?.status || kol.cooperationStatus;
              const coopId = liveCoop?.id || kol.cooperationId;
              const requestedByKol = liveCoop?.requestedByKol ?? kol.requestedByKol ?? false;

              return (
                <div
                  key={kol.collaboratorId || idx}
                  className={`radar-result-card ${administrative ? '' : 'creator-match'} relative overflow-hidden rounded-3xl border transition-[border-color,box-shadow,background-color] duration-200 bg-white p-5 flex flex-col justify-between gap-3 shadow-[0_2px_10px_rgba(35,29,21,0.04)] hover:shadow-[0_10px_28px_rgba(35,29,21,0.08)] ${isComparing
                    ? 'border-[#C59B58] ring-2 ring-[#C59B58]/20 bg-[#FBF5EB]/15'
                    : 'border-[#EAE4D7] hover:border-[#C59B58]/70'
                    }`}
                >
                  {/* Top Bar: Rank Medal + Cooperation Badge + Compare Checkbox */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                      {!administrative && idx < 3 ? <span className={`creator-rank rank-${idx+1}`}>{idx === 0 ? <Crown size={15}/> : <Medal size={15}/>}#{idx+1}</span> : getRankBadge(idx)}
                      {coopStatus === 'APPROVED' && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#C59B58] bg-[#FBF5EB] px-2 py-0.5 text-[10px] font-bold text-[#8C6226]">
                          <CheckCircle2 size={11} className="text-[#059669] shrink-0" />
                          <span>Đang hợp tác</span>
                        </span>
                      )}
                      {coopStatus === 'PENDING' && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#FCD34D] bg-[#FFFBEB] px-2 py-0.5 text-[10px] font-bold text-[#B45309]">
                          <Clock size={11} className="shrink-0" />
                          <span>{requestedByKol ? 'KOL xin hợp tác' : 'Đã gửi lời mời'}</span>
                        </span>
                      )}
                      {coopStatus === 'REJECTED' && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 text-[10px] font-bold text-[#DC2626]">
                          <Ban size={11} className="shrink-0" />
                          <span>Đã từ chối</span>
                        </span>
                      )}
                      {coopStatus === 'TERMINATED' && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#EAE4D7] bg-[#F3EFE6] px-2 py-0.5 text-[10px] font-bold text-[#7D715E]">
                          <span>Đã chấm dứt</span>
                        </span>
                      )}
                      {coopStatus === 'BLOCKED' && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2 py-0.5 text-[10px] font-bold text-[#DC2626]">
                          <Ban size={11} className="shrink-0" />
                          <span>Đã khóa</span>
                        </span>
                      )}
                    </div>

                    <label className="flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-[#7D715E] hover:text-[#1A1612] select-none shrink-0">
                      <input
                        type="checkbox"
                        checked={isComparing}
                        onChange={() => toggleCompareKol(kol.collaboratorId)}
                        className="w-4 h-4 rounded border-[#EAE4D7] text-[#C59B58] focus:ring-[#C59B58] cursor-pointer"
                      />
                      <span>So sánh</span>
                    </label>
                  </div>

                  {/* Creator Identity Header */}
                  <div className="creator-identity flex items-start gap-3">
                    <div className="relative shrink-0">
                      {kol.avatarUrl ? (
                        <img
                          src={kol.avatarUrl} onError={handleAvatarImageError}
                          alt={kol.fullName}
                          className="w-10 h-10 rounded-lg object-cover ring-1 ring-black/10 shadow-2xs"
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-lg bg-[#FBF5EB] border border-[#EEDFC6] text-[#B88E4F] font-bold text-base flex items-center justify-center">
                          {kol.fullName.charAt(0)}
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-bold text-sm text-[#1A1612] truncate leading-snug" title={kol.fullName}>
                        {kol.fullName}
                      </h3>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        {getTierBadge(kol.tierName)}
                        {kol.evidence?.followerTier && (
                          <span
                            className="rounded-md border border-[#EEDFC6] bg-[#FBF5EB] px-1.5 py-0.5 text-[10px] font-semibold text-[#805B27]"
                            title="Phân tầng follower chuẩn quốc tế"
                          >
                            {kol.evidence.followerTier}
                          </span>
                        )}
                        {kol.evidence?.rubricStatus === 'EKYC_VERIFIED' && (
                          <span
                            className="rounded-md border border-[#EEDFC6] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-[#059669]"
                            title={`Rubric eKYC thủ công · Tương tác: ${kol.evidence.engagementTier || 'UNKNOWN'}`}
                          >
                            eKYC · {kol.evidence.engagementTier && kol.evidence.engagementTier !== 'UNKNOWN' ? kol.evidence.engagementTier : 'Đạt'}
                          </span>
                        )}
                        {kol.evidence?.rubricStatus === 'EKYC_FLAGGED' && (
                          <span
                            className="rounded-md border border-[#DC2626]/30 bg-[#FEF2F2] px-1.5 py-0.5 text-[10px] font-semibold text-[#DC2626]"
                            title="Cảnh báo thẩm định Rubric eKYC"
                          >
                            Cờ eKYC
                          </span>
                        )}
                        <span
                          className="rounded-md border border-[#EAE4D7] bg-[#FAF8F5] px-2 py-0.5 text-[10px] font-semibold text-[#7D715E] truncate max-w-[155px]"
                          title={
                            kol.lifetimeStats?.primaryCategory &&
                              kol.lifetimeStats.primaryCategory !== 'Chưa có lịch sử bán hàng'
                              ? kol.lifetimeStats.primaryCategory
                              : kol.categoryMatchSource === 'PROFILE' && kol.matchedCategory
                                ? `Hồ sơ: ${kol.matchedCategory}`
                                : 'Chưa có đơn hàng'
                          }
                        >
                          {kol.lifetimeStats?.primaryCategory &&
                            kol.lifetimeStats.primaryCategory !== 'Chưa có lịch sử bán hàng'
                            ? kol.lifetimeStats.primaryCategory
                            : kol.categoryMatchSource === 'PROFILE' && kol.matchedCategory
                              ? `Hồ sơ: ${kol.matchedCategory}`
                              : 'Chưa có đơn hàng'}
                        </span>
                      </div>
                    </div>
                    {!administrative && <div className="creator-score">
                      <div className="creator-ring">
                        <svg viewBox="0 0 64 64" fill="none" strokeWidth="5" aria-hidden="true">
                          <circle cx="32" cy="32" r="29" stroke="#F3EFE6"/>
                          <circle cx="32" cy="32" r="29" stroke="#C59B58" pathLength="100" strokeDasharray={`${kol.matchScore} 100`} transform="rotate(-90 32 32)"/>
                        </svg>
                        <span className="sr-only">{isColdStart ? 'Điểm tiềm năng' : 'Điểm phù hợp'}</span>
                        <strong>{kol.matchScore}</strong><small>/100</small>
                      </div>
                      <span>{kol.matchScore >= 78 ? (isColdStart ? 'Tiềm năng cao' : 'Rất phù hợp') : kol.matchScore >= 65 ? (isColdStart ? 'Có tiềm năng' : 'Phù hợp') : (isColdStart ? 'Cần kiểm chứng' : 'Cần cân nhắc')}</span>
                    </div>}
                  </div>
                  {administrative && <>
                    <div className="radar-card-score">
                      <span>{isColdStart ? 'Điểm tiềm năng' : 'Điểm phù hợp'}</span>
                      <div><strong>{kol.matchScore}</strong><span>/100</span></div>
                      <progress className="match-progress" aria-label="Điểm phù hợp" value={kol.matchScore} max={100}/>
                    </div>
                    <ScoreDetails kol={kol}/>
                  </>}
                  {/* Performance metrics */}
                  <div className="radar-card-metrics">
                    {(isColdStart ? [
                      { label: 'Người theo dõi', value: kol.socialChannels?.length ? totalFollowers.toLocaleString('vi-VN') : '—' },
                      { label: 'Kênh liên kết', value: primaryPlatform },
                      { label: 'Ngành hàng', value: kol.matchedCategory || kol.lifetimeStats?.primaryCategory || '—' },
                    ] : [
                      { label: 'Đơn hàng', value: kol.lifetimeStats?.totalOrders != null ? kol.lifetimeStats.totalOrders.toLocaleString('vi-VN') : '—' },
                      { label: 'Lượt nhấp', value: kol.lifetimeStats?.totalClicks != null ? kol.lifetimeStats.totalClicks.toLocaleString('vi-VN') : '—' },
                      { label: 'Chuyển đổi', value: kol.lifetimeStats?.conversionRate != null ? `${Number(kol.lifetimeStats.conversionRate).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%` : '—' },
                    ]).map(metric => <div key={metric.label}><span>{metric.label}</span><strong title={String(metric.value)}>{metric.value}</strong></div>)}
                  </div>
                  {isColdStart ? <div className="radar-card-price">
                    <div><span>Ngành &amp; nội dung</span><strong>{kol.scoreBreakdown.categoryScore.toLocaleString('vi-VN',{maximumFractionDigits:2})}/100</strong></div>
                    <div><span>Đơn hợp lệ trong 365 ngày</span><strong>{kol.lifetimeStats.totalOrders ?? '—'}</strong></div>
                  </div> : <div className="radar-card-price">
                    <div><span>{administrative ? 'Giá bán TB đã ghi nhận' : 'Giá bán trung bình'}</span><strong>{!isColdStart && priceComp.hasData ? priceComp.formattedAvgPrice : '—'}</strong></div>
                    <div><span>{administrative ? 'So với sản phẩm đang chọn' : 'So với sản phẩm'}</span><strong>{!isColdStart && priceComp.hasData ? priceComp.badgeText.replace('Cao hơn SP +', 'Cao hơn ').replace(/Thấp hơn SP -/, 'Thấp hơn ').replace('Ngang tầm giá SP', administrative ? 'Tương đương' : 'Tương đồng') : '—'}</strong></div>
                  </div>}

                  {!administrative && <CardScoreAnalysis kol={kol}/>}
                  <div className="radar-card-actions">
                    {administrative ? <button type="button" className="matching-admin-analysis" onClick={()=>setAnalyzingKol(kol)}>Xem hồ sơ ›</button> : <div className="radar-card-action-row">
                    {coopStatus === 'APPROVED' ? (
                      <button
                        type="button"
                        onClick={() => setDealRecipient(kol)}
                        className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#231D15] hover:bg-[#1A1612] text-[#FAF8F5] font-bold text-xs shadow-xs active:scale-[0.96] transition-[transform,background-color] duration-150 cursor-pointer"
                        title="Mở đề xuất Thỏa thuận độc quyền với KOL"
                      >
                        <Handshake size={14} strokeWidth={2} className="text-[#C59B58]" />
                        <span>Đề xuất Deal</span>
                      </button>
                    ) : coopStatus === 'PENDING' && requestedByKol ? (
                      <button
                        type="button"
                        disabled={approvingCoopId === coopId}
                        onClick={() => void handleApproveKolRequest(kol, coopId)}
                        className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#C59B58] hover:bg-[#B88E4F] text-[#1A1612] font-bold text-xs shadow-xs active:scale-[0.96] transition-[transform,background-color] duration-150 cursor-pointer disabled:opacity-60"
                        title="KOL đã chủ động xin hợp tác, bấm để duyệt ngay"
                      >
                        <CheckCircle2 size={14} strokeWidth={2} />
                        <span>{approvingCoopId === coopId ? 'Đang duyệt…' : 'Duyệt hợp tác'}</span>
                      </button>
                    ) : coopStatus === 'PENDING' ? (
                      <button
                        type="button"
                        disabled
                        className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] text-[#8C6226] font-bold text-xs cursor-not-allowed opacity-90"
                        title="Shop đã gửi lời mời hợp tác, đang chờ KOL chấp nhận"
                      >
                        <Clock size={14} strokeWidth={2} />
                        <span>Đã gửi lời mời</span>
                      </button>
                    ) : coopStatus === 'BLOCKED' ? (
                      <button
                        type="button"
                        disabled
                        className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] text-[#DC2626] font-bold text-xs cursor-not-allowed"
                      >
                        <Ban size={14} strokeWidth={2} />
                        <span>Đang khóa hợp tác</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setInviteMessage('');
                          setInvitingKol(kol);
                        }}
                        className={`w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl font-bold text-xs shadow-xs active:scale-[0.96] transition-[transform,background-color,border-color] duration-150 cursor-pointer ${coopStatus === 'REJECTED' || coopStatus === 'TERMINATED'
                          ? 'border border-[#C59B58] bg-[#FBF5EB] hover:bg-[#F3EFE6] text-[#8C6226]'
                          : 'bg-[#C59B58] hover:bg-[#B88E4F] text-[#1A1612]'
                          }`}
                        title={coopStatus === 'REJECTED' || coopStatus === 'TERMINATED' ? 'Gửi lời mời kết nối hợp tác trở lại' : 'Gửi lời mời hợp tác chính thức tới KOL'}
                      >
                        {coopStatus === 'REJECTED' || coopStatus === 'TERMINATED' ? (
                          <>
                            <RefreshCw size={14} strokeWidth={2} />
                            <span>Mời lại hợp tác</span>
                          </>
                        ) : (
                          <>
                            <Send size={14} strokeWidth={2} />
                            <span>Mời hợp tác</span>
                          </>
                        )}
                      </button>
                    )}

                      <button
                        type="button"
                        disabled={coopStatus === 'BLOCKED'}
                        onClick={() => handleNegotiateDeal(kol)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-[#EAE4D7] bg-white hover:bg-[#FAF8F5] hover:border-[#C59B58]/50 text-xs font-semibold text-[#7D715E] hover:text-[#1A1612] active:scale-[0.96] transition-[transform,background-color,border-color,color] duration-150 cursor-pointer shadow-2xs disabled:opacity-50 disabled:cursor-not-allowed"
                        title="Mở hộp thoại nhắn tin trao đổi với KOL"
                      >
                        <MessageSquare size={13} strokeWidth={1.75} className="text-[#B88E4F]" />
                        <span>Nhắn tin</span>
                      </button>

                      <button
                        type="button"
                        title="Xem phân tích" onClick={() => setAnalyzingKol(kol)}
                        className="inline-flex items-center gap-1 py-2 px-3 rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] hover:bg-[#F3EFE6] text-xs font-semibold text-[#715126] active:scale-[0.96] transition-[transform,background-color,border-color,color] duration-150 cursor-pointer shadow-2xs"
                      >
                        <ArrowUpRight size={18}/><span className="sr-only">Xem phân tích</span>
                      </button>
                    </div>}


                  </div>


                </div>
              );
            })}
          </div>
          {limitedKols.length > 0 && (
            <nav
              aria-label="Phân trang danh sách KOL"
              className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EAE4D7] bg-[#FAF8F5] px-4 py-2.5 text-xs text-[#7D715E]"
            >
              <span className="tabular-nums">
                Hiển thị <strong className="text-[#1A1612]">{pageStart + 1}–{pageStart + pagedKols.length}</strong> / <strong className="text-[#1A1612]">{limitedKols.length}</strong> KOL
                {limit !== 'all' && displayedKols.length > limitedKols.length ? ` (trong ${displayedKols.length} phù hợp)` : ''}
              </span>
              {totalPages > 1 && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-[#EAE4D7] bg-white px-2.5 py-1 font-medium text-[#1A1612] hover:border-[#C59B58] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Trang trước
                  </button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                    <button
                      key={pageNum}
                      type="button"
                      aria-current={pageNum === safePage ? 'page' : undefined}
                      onClick={() => setCurrentPage(pageNum)}
                      className={`min-w-7 rounded-lg border px-2 py-1 font-semibold tabular-nums transition-colors ${
                        pageNum === safePage
                          ? 'border-[#C59B58] bg-[#C59B58] text-white'
                          : 'border-[#EAE4D7] bg-white text-[#1A1612] hover:border-[#C59B58]'
                      }`}
                    >
                      {pageNum}
                    </button>
                  ))}
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded-lg border border-[#EAE4D7] bg-white px-2.5 py-1 font-medium text-[#1A1612] hover:border-[#C59B58] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Trang sau
                  </button>
                </div>
              )}
            </nav>
          )}
          </>
        )}
      </div>

      {!administrative && matchingModel && <p className="matching-model-note">{matchingModel.semanticSource === 'MULTILINGUAL_SENTENCE_EMBEDDING' ? 'Đối sánh ngữ nghĩa đa ngôn ngữ' : matchingModel.semanticSource === 'NO_TARGET' ? 'Chọn sản phẩm để đối sánh ngữ nghĩa; hiện đang xem tổng quan hồ sơ' : 'Chế độ dự phòng: đối chiếu hồ sơ bằng từ khóa, chưa dùng mô hình ngữ nghĩa'} · Điểm tham khảo, không phải xác suất bán hàng.</p>}
      {/* 5. Floating Bottom Dock for KOL Comparison */}
      <KolComparisonDock
        selectedKols={selectedCompareKols}
        onOpenCompare={() => setIsCompareModalOpen(true)}
        onClear={() => setCompareKolIds([])}
      />

      {/* 6. Comparison Modal (Overlaid Multi-Radar & Matrix) */}
      <KolComparisonModal
        isOpen={isCompareModalOpen}
        onClose={() => setIsCompareModalOpen(false)}
        selectedKols={selectedCompareKols}
        onNegotiateDeal={administrative ? undefined : handleNegotiateDeal}
        onViewAnalysis={setAnalyzingKol}
        productTitle={selectedProduct?.title || selectedProduct?.name}
      />

      {showInfoModal && <ScoreGuide onClose={() => setShowInfoModal(false)}
        cold={potential} group={groupName} hint={groupHint} scanned={totalScanned}
        goal={axes.every(axis => weights[axis.key] === presets.find(p => p.id === campaignGoal)?.weights[axis.key]) ? selection.label : 'Tùy chỉnh'}
        weights={weights} bands={policy?.config && toBands(policy.config.bands)} />}

      {/* 8. VIP Invitation Modal */}
      {invitingKol && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#231D15]/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg space-y-4 rounded-3xl border border-[#EAE4D7] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#EAE4D7] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#FBF5EB] border border-[#EEDFC6] text-[#B88E4F] flex items-center justify-center">
                  <Award className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#1A1612]">Gửi lời mời hợp tác KOL</h3>
                  <p className="text-xs text-[#7D715E]">Lời mời sẽ được gửi đến hòm thư thông báo của KOL</p>
                </div>
              </div>
              <button
                type="button"
                disabled={isSendingInvite}
                onClick={() => setInvitingKol(null)}
                className="w-8 h-8 rounded-full border border-[#EAE4D7] bg-white text-[#7D715E] hover:text-[#1A1612] flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3.5 text-xs">
              <div className="flex items-center gap-3 rounded-2xl border border-[#EAE4D7] bg-[#FAF8F5] p-3">
                {invitingKol.avatarUrl ? (
                  <img
                    src={invitingKol.avatarUrl} onError={handleAvatarImageError}
                    alt={invitingKol.fullName}
                    className="h-11 w-11 shrink-0 rounded-xl object-cover"
                  />
                ) : (
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#FBF5EB] font-bold text-[#B88E4F]">
                    {invitingKol.fullName.charAt(0)}
                  </div>
                )}
                <div>
                  <h4 className="font-bold text-[#1A1612]">{invitingKol.fullName}</h4>
                  <p className="text-[11px] text-[#7D715E]">{invitingKol.bio || 'Nhà sáng tạo tiềm năng'}</p>
                </div>
                <div className="ml-auto text-right">
                  <span className="font-bold text-[#8C6226]">{invitingKol.matchScore}/100 phù hợp</span>
                </div>
              </div>

              {selectedProduct && (
                <div className="flex items-center gap-3 rounded-2xl border border-[#EEDFC6] bg-[#FBF5EB]/60 p-2.5">
                  {selectedProduct.thumbnailUrl ? (
                    <img
                      src={selectedProduct.thumbnailUrl} onError={handleProductImageError}
                      alt={selectedProduct.title}
                      className="h-10 w-10 shrink-0 rounded-xl object-cover border border-[#EAE4D7]"
                    />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white border border-[#EAE4D7] text-xs font-bold text-[#B88E4F]">
                      SP
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] font-bold text-[#8C6226] uppercase tracking-wider block">Sản phẩm tiếp thị mục tiêu</span>
                    <h5 className="font-bold text-[#1A1612] truncate text-xs">{selectedProduct.title}</h5>
                    <span className="text-[11px] text-[#7D715E] font-medium">
                      {selectedProduct.price ? `${selectedProduct.price.toLocaleString('vi-VN')} ₫` : 'Giá liên hệ'}
                    </span>
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-[#EEDFC6] bg-[#FBF5EB] p-3 text-[11px] leading-relaxed text-[#7D715E]">
                <strong className="text-[#8C6226] block mb-0.5">Quy trình hợp tác chính thức:</strong>
                Sau khi KOL bấm <strong>Chấp nhận lời mời</strong>, Shop có thể tạo <strong>Đề xuất thỏa thuận độc quyền (10% - 25%)</strong> hoặc duyệt cấp hàng mẫu miễn phí.
              </div>

              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label htmlFor="kol-radar-invite-note" className="font-semibold text-[#1A1612]">
                    Lời nhắn mời hợp tác gửi KOL:
                  </label>
                  <span className="text-[11px] tabular-nums text-[#7D715E]">
                    {buildSafeInviteNote(selectedProduct?.title, inviteMessage).length}/255 ký tự
                  </span>
                </div>
                <textarea
                  id="kol-radar-invite-note"
                  rows={3}
                  maxLength={Math.max(60, 255 - (selectedProduct?.title ? `Quan tâm SP: ${selectedProduct.title.trim().slice(0, 60)}. `.length : 0))}
                  value={inviteMessage}
                  onChange={(e) => setInviteMessage(e.target.value)}
                  placeholder={`Chào ${invitingKol.fullName}, shop rất ấn tượng với phong cách nội dung của bạn và muốn mời bạn đồng hành tiếp thị sản phẩm…`}
                  className="w-full rounded-2xl border border-[#EAE4D7] p-3 text-xs text-[#1A1612] placeholder:text-[#A89D8B] focus:border-[#C59B58] focus:outline-none focus:ring-2 focus:ring-[#C59B58]/15"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-[#EAE4D7] pt-3">
              <button
                type="button"
                disabled={isSendingInvite}
                onClick={() => setInvitingKol(null)}
                className="rounded-xl px-4 py-2 text-xs font-semibold text-[#7D715E] hover:bg-[#FAF8F5] cursor-pointer"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                onClick={handleSendVipInvite}
                disabled={isSendingInvite}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#C59B58] px-4 py-2 text-xs font-bold text-[#1A1612] hover:bg-[#B88E4F] transition disabled:opacity-50 cursor-pointer shadow-xs"
              >
                <Send className="h-3.5 w-3.5" />
                <span>{isSendingInvite ? 'Đang gửi...' : 'Gửi lời mời'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {dealRecipient && (
        <CreateExclusiveDealModal
          collaboratorId={dealRecipient.collaboratorId}
          collaboratorName={dealRecipient.fullName}
          storeId={storeId}
          preferredProductId={selectedProductId}
          onClose={() => setDealRecipient(null)}
          onSuccess={() => {
            setDealRecipient(null);
            toast.success('Đã gửi đề xuất thỏa thuận độc quyền.');
          }}
        />
      )}

      {/* 9. Detailed 1-on-1 Analysis Modal (Fits cleanly in 1 viewport, no cramped card scroll) */}
      {analyzingKol && (
        <KolMatchAnalysisDialog
          kol={analyzingKol}
          product={targetProduct && { ...targetProduct, imageUrl: targetProduct.imageUrl || selectedProduct?.imageUrl || selectedProduct?.thumbnailUrl }}
          onClose={() => setAnalyzingKol(null)}
          onMessage={administrative ? undefined : () => {
            handleNegotiateDeal(analyzingKol);
            setAnalyzingKol(null);
          }}
          onInvite={!administrative && (() => {
            const st = coopByKolId[analyzingKol.collaboratorId]?.status || analyzingKol.cooperationStatus;
            return !st || st === 'REJECTED' || st === 'TERMINATED';
          })()
            ? () => {
              setInviteMessage('');
              setInvitingKol(analyzingKol);
              setAnalyzingKol(null);
            }
            : undefined}
        />
      )}
    </div>
  );
}
