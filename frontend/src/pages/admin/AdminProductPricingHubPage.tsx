import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Navigate } from 'react-router-dom';
import { Flag, Package, ShieldCheck, Tag, Percent } from 'lucide-react';
import { HubTabs, type HubTabItem } from '../../components/common/HubTabs';
import { authService } from '../../services/auth.service';
import { useControlledTab } from '../../hooks/useControlledTab';
import ProductModerationPage from './ProductModerationPage';
import ProductPricingPage from '../shared/ProductPricingPage';
import ProductReportsPanel from './ProductReportsPanel';
import { pricingApi } from '../../services/enterprise-pricing.service';
import CommissionPolicyPanel from './CommissionPolicyPanel';

const PRODUCT_PRICING_TABS = ['moderation', 'pricing', 'promotions', 'reports', 'commission'] as const;
type ProductPricingTab = (typeof PRODUCT_PRICING_TABS)[number];

export default function AdminProductPricingHubPage() {
  const { activeTab, setActiveTab, visitedTabs } = useControlledTab<ProductPricingTab>({
    defaultTab: 'moderation',
    validTabs: PRODUCT_PRICING_TABS,
  });
  const user = authService.getCurrentUser();
  const queryClient = useQueryClient();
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
      label: 'Giá sàn MAP',
      icon: ShieldCheck,
    },
    {
      id: 'promotions',
      label: 'Đề xuất giảm giá',
      icon: Tag,
      badge: counts?.promotions || undefined,
    },
    { id: 'reports', label: 'Báo cáo sản phẩm', icon: Flag, badge: counts?.reports || undefined },
    ...(user.role === 'SYSTEM_ADMIN' ? [{ id: 'commission', label: 'Hoa hồng', icon: Percent }] : []),
  ];

  return (
    <div className="w-full min-w-0 flex flex-col gap-3 text-[#1A1612]" id="admin-product-pricing-hub">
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

      <div className="w-full min-w-0">
        <div role="tabpanel" aria-labelledby="hub-tab-moderation" hidden={activeTab !== 'moderation'}>
          {visitedTabs['moderation'] && <ProductModerationPage onQueueChange={refreshCounts} />}
        </div>
        <div hidden={activeTab !== 'pricing' && activeTab !== 'promotions'}>
          {(visitedTabs.pricing || visitedTabs.promotions) && (
            <ProductPricingPage
              reviewer
              pricingSection={activeTab === 'promotions' ? 'promotions' : 'floor'}
              onQueueChange={refreshCounts}
            />
          )}
        </div>
        {activeTab === 'reports' && (
          <div role="tabpanel" aria-labelledby="hub-tab-reports">
            <ProductReportsPanel admin={user.role === 'SYSTEM_ADMIN'} onQueueChange={refreshCounts} />
          </div>
        )}
        {activeTab === 'commission' && user.role === 'SYSTEM_ADMIN' && <CommissionPolicyPanel />}
      </div>
    </div>
  );
}
