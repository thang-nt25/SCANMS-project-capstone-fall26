import { useState } from 'react';
import './product-dashboard.css';
import './arbitration.css';
import { Navigate } from 'react-router-dom';
import { Scale, Package } from 'lucide-react';
import { HubTabs, type HubTabItem } from '../../components/common/HubTabs';
import { authService } from '../../services/auth.service';
import { useControlledTab } from '../../hooks/useControlledTab';
import AdminReturnDisputesPage from './AdminReturnDisputesPage';
import AdminSampleRequestsPage from './AdminSampleRequestsPage';

const ARBITRATION_TABS = ['returns', 'samples'] as const;
type ArbitrationTab = (typeof ARBITRATION_TABS)[number];

export default function AdminArbitrationHubPage() {
  const { activeTab, setActiveTab, visitedTabs } = useControlledTab<ArbitrationTab>({
    defaultTab: 'returns',
    validTabs: ARBITRATION_TABS,
  });

  const [actions,setActions]=useState<HTMLDivElement|null>(null);
  const user = authService.getCurrentUser();
  if (user && user.role === 'SHOP_MANAGER') {
    return <Navigate to="/merchant/samples" replace />;
  }
  if (user && user.role === 'COLLABORATOR') {
    return <Navigate to="/collaborator/samples" replace />;
  }
  if (user && user.role === 'CUSTOMER') {
    return <Navigate to="/customer/orders" replace />;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const tabs: HubTabItem[] = [
    {
      id: 'returns',
      label: 'Khiếu nại đổi trả',
      icon: Scale,
    },
    {
      id: 'samples',
      label: 'Vi phạm hàng mẫu',
      icon: Package,
    },
  ];

  const current=tabs[activeTab==="returns"?0:1];
  const Icon=activeTab==="returns"?Scale:Package;
  return (
    <div className="w-full min-w-0 flex flex-col gap-3 text-[#1A1612]" id="admin-arbitration-hub">
      <div className="pm-navigation">
        <div className="pm-heading">
          <h1><Icon size={20}/>{current.label}</h1>
          <div ref={setActions} style={{display:'contents'}}/>
        </div>
      <HubTabs
        className="mb-0"
        variant="framed"
        stretchTabs
        stretchTabColumns={2}
        tone="white"
        tabs={tabs}
        activeTab={activeTab}
        onChange={(tabId) => setActiveTab(tabId as ArbitrationTab)}
      />
      </div>

      <div className="w-full min-w-0">
        <div style={{ display: activeTab === 'returns' ? 'block' : 'none' }}>
          {visitedTabs['returns'] && <AdminReturnDisputesPage actions={activeTab==='returns'?actions:null} />}
        </div>
        <div style={{ display: activeTab === 'samples' ? 'block' : 'none' }}>
          {visitedTabs['samples'] && <AdminSampleRequestsPage actions={activeTab==='samples'?actions:null} />}
        </div>
      </div>
    </div>
  );
}
