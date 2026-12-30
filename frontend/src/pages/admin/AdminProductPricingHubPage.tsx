import { FinancePeriod, periodRange, type Period } from '../../components/wallet/FinancePeriod';
import { PricingHistory } from './PricingHistory';
import { AlertControls } from './AlertControls';
import '../../components/product/admin-product-pricing.css';
import { CommissionPolicyWorkspace } from '../../components/product/CommissionPolicyWorkspace';
import { adminPolicyQuery } from '../../services/product-entry-policy.service';
import { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Navigate } from 'react-router-dom';
import { Coins, Flag, Package, ShieldCheck, Tag } from 'lucide-react';
import { HubTabs, type HubTabItem } from '../../components/common/HubTabs';
import { authService } from '../../services/auth.service';
import { useControlledTab } from '../../hooks/useControlledTab';
import { fetchModerationProducts } from './moderation-catalog';
import ProductModerationPage, {
  type ModerationProduct,
} from './ProductModerationPage';
import ProductPricingPage from '../shared/ProductPricingPage';
import ProductReportsPanel from './ProductReportsPanel';
import { pricingApi } from '../../services/enterprise-pricing.service';

const PRODUCT_PRICING_TABS = ['moderation', 'pricing', 'promotions', 'reports', 'commission-policy'] as const;
type ProductPricingTab = (typeof PRODUCT_PRICING_TABS)[number];

export default function AdminProductPricingHubPage() {
  const user = authService.getCurrentUser();
  const isSystemAdmin = user?.role === 'SYSTEM_ADMIN';
  const validTabs = isSystemAdmin
    ? PRODUCT_PRICING_TABS
    : (PRODUCT_PRICING_TABS.filter((tab) => tab !== 'commission-policy') as readonly ProductPricingTab[]);
  const { activeTab, setActiveTab, visitedTabs } = useControlledTab<ProductPricingTab>({
    defaultTab: 'moderation',
    validTabs,
  });
  const queryClient = useQueryClient();
  useEffect(() => {
    if (user?.role === 'SYSTEM_ADMIN') {
      void queryClient.prefetchQuery(adminPolicyQuery(user.id));
    }
  }, [queryClient, user?.id, user?.role]);
  const [scopeSlot, setScopeSlot] = useState<HTMLDivElement | null>(null);
  const [actions, setActions] = useState<HTMLDivElement | null>(null);
  const [promoPeriod, setPromoPeriod] = useState<Period>('all');
  const [reportPeriod, setReportPeriod] = useState<Period>('all');
  const [month, setMonth] = useState('');
  const [selected, setSelected] = useState<ModerationProduct | null>(null);
  const products = useQuery({
    queryKey: ['moderation-catalog', user?.id, user?.role],
    queryFn: fetchModerationProducts,
    enabled: user?.role === 'SYSTEM_ADMIN' || user?.role === 'SYSTEM_MANAGER',
    refetchInterval: 60000,
    refetchOnWindowFocus: true,
  });
  const queueKey = ['product-pricing-review-counts', user?.id, user?.role];
  const { data: counts } = useQuery({
    queryKey: queueKey,
    queryFn: pricingApi.reviewCounts,
    enabled: user?.role === 'SYSTEM_ADMIN' || user?.role === 'SYSTEM_MANAGER',
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always',
  });
  const refreshCounts = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['moderation-catalog'] });
    void queryClient.invalidateQueries({ queryKey: ['product-pricing-review-counts', user?.id, user?.role] });
  }, [queryClient, user?.id, user?.role]);
  if (user && user.role === 'SHOP_MANAGER') {
    return <Navigate to="/merchant/pricing" replace />;
  }
  if (user && user.role === 'COLLABORATOR') {
    return <Navigate to="/collaborator/dashboard" replace />;
  }
  if (user && user.role === 'CUSTOMER') {
    return <Navigate to="/customer/orders" replace />;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const tabs: HubTabItem[] = [
    {
      id: 'moderation',
      label: 'Kiểm duyệt sản phẩm',
      icon: Package,
      badge: counts?.moderation || undefined,
    },
    {
      id: 'pricing',
      label: 'Giá sàn tối thiểu',
      icon: ShieldCheck,
    },
    {
      id: 'promotions',
      label: 'Đề xuất giảm giá',
      icon: Tag,
      badge: counts?.promotions || undefined,
    },
    { id: 'reports', label: 'Phản ánh sản phẩm', icon: Flag, badge: counts?.reports || undefined },
  ];

  if (user.role === 'SYSTEM_ADMIN')
    tabs.push({ id: 'commission-policy', label: 'Chính sách thù lao', icon: Coins });
  const currentSection = tabs.find((tab) => tab.id === activeTab) ?? tabs[0];
  const TitleIcon = currentSection.icon;
  return (
    <div className="w-full min-w-0 flex flex-col gap-3 text-[#1A1612]" id="admin-product-pricing-hub">
      <div className="pm-navigation">
      <div className="pm-heading">
        <h1>
          <TitleIcon size={22} />
          {currentSection.label}
        </h1>
        {activeTab === 'moderation' && (
          <AlertControls
            products={products.data ?? []}
            month={activeTab === 'moderation' ? month : ''}
            choose={setMonth}
            failed={products.isError}
            loading={products.isPending}
            refresh={refreshCounts}
            openProduct={(p) => {
              setActiveTab('moderation');
              setSelected(p);
            }}
            alertsOnly={false}
          />
        )}
        {activeTab === 'promotions' && (
          <FinancePeriod hint="Theo ngày gửi đề xuất" value={promoPeriod} onChange={setPromoPeriod} />
        )}
        {activeTab === 'reports' && (
          <FinancePeriod hint="Theo ngày gửi phản ánh" value={reportPeriod} onChange={setReportPeriod} />
        )}
        {(activeTab === 'pricing' || activeTab === 'promotions' || activeTab === 'reports') && (
          <PricingHistory key={activeTab} scope={activeTab} />
        )}
        {activeTab === 'commission-policy' && <div ref={setScopeSlot} className="contents" />}
        <div ref={setActions} style={{ display: 'contents' }} />
      </div>
      <HubTabs
        className="mb-0"
        variant="framed"
        stretchTabs
        stretchTabColumns={user.role === 'SYSTEM_ADMIN' ? 5 : 4}
        tone="white"
        tabs={tabs}
        activeTab={activeTab}
        onChange={(tabId) => setActiveTab(tabId as ProductPricingTab)}
      />
      </div>

      <div className="w-full min-w-0">
        {activeTab === 'commission-policy' && user.role === 'SYSTEM_ADMIN' && (
          <CommissionPolicyWorkspace scopeSlot={scopeSlot} actions={actions} />
        )}
        <div role="tabpanel" aria-labelledby="hub-tab-moderation" hidden={activeTab !== 'moderation'}>
          {visitedTabs['moderation'] && (
            <ProductModerationPage
              onQueueChange={refreshCounts}
              month={month}
              failed={products.isError}
              retry={() => void products.refetch()}
              selected={selected}
              setSelected={setSelected}
              loading={products.isPending}
              products={products.data ?? []}
            />
          )}
        </div>
        <div hidden={activeTab !== 'pricing' && activeTab !== 'promotions'}>
          {(visitedTabs.pricing || visitedTabs.promotions) && (
            <ProductPricingPage
              actions={activeTab === 'pricing' ? actions : null}
              range={periodRange(promoPeriod)}
              reviewer
              pricingSection={activeTab === 'promotions' ? 'promotions' : 'floor'}
              onQueueChange={refreshCounts}
            />
          )}
        </div>
        {visitedTabs.reports && (
          <div role="tabpanel" aria-labelledby="hub-tab-reports" hidden={activeTab !== 'reports'}>
            <ProductReportsPanel
              range={periodRange(reportPeriod)}
              active={activeTab === 'reports'}
              admin={user.role === 'SYSTEM_ADMIN'}
              onQueueChange={refreshCounts}
            />
          </div>
        )}
      </div>
    </div>
  );
}
