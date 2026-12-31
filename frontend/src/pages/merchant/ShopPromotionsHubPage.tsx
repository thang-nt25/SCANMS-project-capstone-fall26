import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { authService } from '../../services/auth.service';
import { pricingApi } from '../../services/enterprise-pricing.service';
import { storeService } from '../../services/store.service';
import { monthlyRewards } from '../../services/monthly-rewards.service';
import { BadgePercent, Plus, Ticket, Trophy } from 'lucide-react';
import type { HubTabItem } from '../../components/common/HubTabs';
import { useControlledTab } from '../../hooks/useControlledTab';
import { ShopPricePromotionsTab } from '../../components/promotions/ShopPricePromotionsTab';
import { ShopCreatorIncentivesTab } from '../../components/promotions/ShopCreatorIncentivesTab';

const PROMOTIONS_TABS = ['price-promotions', 'creator-incentives'] as const;
const INCENTIVE_SECTIONS = ['coupons', 'milestones'] as const;
type PromotionHubTab = (typeof PROMOTIONS_TABS)[number];

export default function ShopPromotionsHubPage() {
  const [issuing, setIssuing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [couponCount, setCouponCount] = useState<number | null>(null);
  const userId = authService.getCurrentUser()?.id;
  const priceList = useQuery({
    queryKey: ['shop-price-promotions', userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<any[]> => pricingApi.promotions(),
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always',
  });
  const monthlyCount = useQuery({
    queryKey: ['shop-monthly-policy-total', userId],
    enabled: Boolean(userId),
    queryFn: async () => {
      const store = await storeService.getMyStore();
      return (await monthlyRewards.policyHistory(store.id)).total;
    },
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always',
  });
  const { activeTab: activeSection, setActiveTab: setActiveSection } = useControlledTab({
    paramKey: 'section',
    defaultTab: 'coupons',
    validTabs: INCENTIVE_SECTIONS,
  });
  const { activeTab, setActiveTab, visitedTabs } = useControlledTab<PromotionHubTab>({
    defaultTab: 'price-promotions',
    validTabs: PROMOTIONS_TABS,
  });

  const isPrice = activeTab === 'price-promotions';
  const HeaderIcon = isPrice ? BadgePercent : Ticket;
  const tabs: HubTabItem[] = [
    {
      id: 'price-promotions',
      label: 'Giảm giá sản phẩm',
      icon: BadgePercent,
      badge: priceList.data?.length,
    },
    {
      id: 'creator-incentives',
      label: 'Mã ưu đãi KOL',
      icon: Ticket,
      badge: couponCount ?? undefined,
    },
    {
      id: 'monthly-rewards',
      label: 'Thưởng mốc tháng',
      icon: Trophy,
      badge: monthlyCount.data,
    },
  ];

  return (
    <div className="flex w-full min-w-0 flex-col gap-3 pb-6 text-[#1A1612]" id="shop-promotions-hub">
      <div className="overflow-hidden rounded-lg border border-[#EAE4D7] bg-white">
        {(isPrice || activeSection === 'coupons') && (
          <header className="flex items-center justify-between gap-2 px-3 py-3 sm:px-4">
            <h1 className="flex items-center gap-2 text-base font-bold sm:text-xl">
              <HeaderIcon className="hidden text-[#B88E4F] sm:block" size={22} />
              {isPrice ? 'Giảm giá sản phẩm' : 'Mã ưu đãi KOL'}
            </h1>
            <button
              type="button"
              onClick={() => isPrice ? setCreating(true) : setIssuing(true)}
              className="inline-flex h-[42px] shrink-0 items-center justify-center gap-2 rounded-[6px] bg-[#C59B58]! px-3 text-sm font-semibold hover:bg-[#B88E4F]! sm:min-w-[158px]"
            >
              <Plus size={16} />
              {isPrice ? 'Tạo đề xuất' : 'Cấp mã độc quyền'}
            </button>
          </header>
        )}
        <nav className="promotion-primary-nav" aria-label="Nhóm quản lý ưu đãi">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const selected =
              tab.id === 'price-promotions'
                ? activeTab === 'price-promotions'
                : activeTab === 'creator-incentives' &&
                  activeSection === (tab.id === 'monthly-rewards' ? 'milestones' : 'coupons');
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  setActiveTab(tab.id === 'price-promotions' ? 'price-promotions' : 'creator-incentives');
                  if (tab.id !== 'price-promotions')
                    setActiveSection(tab.id === 'monthly-rewards' ? 'milestones' : 'coupons');
                }}
              >
                <Icon size={17} />
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span className="rounded-md bg-[#F3EFE6] px-1.5 py-0.5 text-[11px] tabular-nums text-[#7D715E]">
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="w-full min-w-0">
        {visitedTabs['price-promotions'] && (
          <div
            className={activeTab === 'price-promotions' ? 'block animate-in fade-in-50 duration-200' : 'hidden'}
          >
            <ShopPricePromotionsTab
              promotions={priceList.data ?? []}
              loading={priceList.isLoading}
              listError={priceList.error}
              isCreateOpen={creating}
              onClose={() => setCreating(false)}
              onChanged={() => {
                void priceList.refetch();
              }}
            />
          </div>
        )}

        {visitedTabs['creator-incentives'] && (
          <div
            className={activeTab === 'creator-incentives' ? 'block animate-in fade-in-50 duration-200' : 'hidden'}
          >
            <ShopCreatorIncentivesTab
              issuing={issuing} onIssuingChange={setIssuing}
              section={activeSection}
              hideNavigation
              onCouponCount={setCouponCount}
              onMilestonesChanged={() => {
                void monthlyCount.refetch();
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
