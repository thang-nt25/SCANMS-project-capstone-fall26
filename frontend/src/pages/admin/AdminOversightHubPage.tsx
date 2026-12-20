import { OversightHeader } from './OversightLayout';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { Link2, Megaphone, Tag, Radar } from 'lucide-react';
import { type HubTabItem } from '../../components/common/HubTabs';
import { authService } from '../../services/auth.service';
import { useControlledTab } from '../../hooks/useControlledTab';
import AdminReferralLinksPage from './AdminReferralLinksPage';
import { KolCouponManagement } from '../../components/coupons/KolCouponManagement';
import { SponsoredPlacementsPanel } from '../../components/stores/SponsoredPlacementsPanel';
import KolRecommendationPage, { prefetchAdminMatching } from '../merchant/KolRecommendationPage';
import './admin-oversight-layout.css';

const ADMIN_OVERSIGHT_TABS = ['links', 'coupons', 'sponsorship', 'ai-matching'] as const;
type AdminOversightTab = (typeof ADMIN_OVERSIGHT_TABS)[number];

export default function AdminOversightHubPage() {
  const client = useQueryClient();
  const [actions, setActions] = useState<HTMLDivElement | null>(null);
  const { activeTab, setActiveTab, visitedTabs } = useControlledTab<AdminOversightTab>({
    defaultTab: 'links',
    validTabs: ADMIN_OVERSIGHT_TABS,
  });

  const user = authService.getCurrentUser();
  if (user && user.role === 'SHOP_MANAGER') {
    return <Navigate to="/merchant/kol-hub?tab=performance" replace />;
  }
  if (user && user.role === 'COLLABORATOR') {
    return <Navigate to="/collaborator/marketing?tab=links" replace />;
  }
  if (user && user.role === 'CUSTOMER') {
    return <Navigate to="/customer/orders" replace />;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const tabs: HubTabItem[] = [
    {
      id: 'links',
      label: 'Liên kết tiếp thị',
      icon: Link2,
    },
    {
      id: 'coupons',
      label: 'Mã ưu đãi KOL',
      icon: Tag,
    },
    { id: 'sponsorship', label: 'Quảng bá gian hàng', icon: Megaphone },
    { id: 'ai-matching', label: 'AI Matching', icon: Radar,
      onIntent: () => { if (!visitedTabs['ai-matching']) void prefetchAdminMatching(client,user.id); } },
  ];

  return (
    <div className="w-full min-w-0 flex flex-col gap-3 text-[#1A1612]" id="admin-oversight-hub">
      <OversightHeader tabs={tabs} activeTab={activeTab} onChange={id=>setActiveTab(id as AdminOversightTab)}>
        <div className="marketing-actions" ref={setActions}/>
      </OversightHeader>

      <div className="w-full min-h-[500px]">
        {visitedTabs['ai-matching'] && <div hidden={activeTab !== 'ai-matching'} className="min-w-0">
          <KolRecommendationPage actions={activeTab === 'ai-matching' ? actions : null} administrative active={activeTab === 'ai-matching'}/>
        </div>}
        {visitedTabs['links'] && (
          <div className={activeTab === 'links' ? 'block' : 'hidden'}>
            <AdminReferralLinksPage actions={activeTab === 'links' ? actions : null}/>
          </div>
        )}

        {visitedTabs['coupons'] && (
          <div className={activeTab === 'coupons' ? 'block' : 'hidden'}>
            <KolCouponManagement actions={activeTab === 'coupons' ? actions : null} shop={false} />
          </div>
        )}
        {visitedTabs['sponsorship'] && (
          <div hidden={activeTab !== 'sponsorship'}>
            <SponsoredPlacementsPanel actions={activeTab === 'sponsorship' ? actions : null} admin />
          </div>
        )}
      </div>
    </div>
  );
}
