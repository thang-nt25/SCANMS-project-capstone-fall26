import { useNavigate } from "react-router-dom";
import { useRef, useState } from 'react';
import { SubmitKolVideoModal } from '../../components/media/SubmitKolVideoModal';
import { Handshake, Link2, Package, Ticket } from 'lucide-react';
import { Gift, Plus } from "lucide-react";
import './kol-overview.css';
import './toolkit-layout.css';
import { useControlledTab } from '../../hooks/useControlledTab';
import ReferralLinksPage from './ReferralLinksPage';
import SampleRequestsPage from './SampleRequestsPage';
import KolCouponsPage from './KolCouponsPage';

const MARKETING_TOOLKIT_TABS = ['links', 'deals', 'samples', 'coupons'] as const;
type MarketingToolkitTab = (typeof MARKETING_TOOLKIT_TABS)[number];

export default function MarketingToolkitPage() {
  const { activeTab, setActiveTab, visitedTabs } = useControlledTab<MarketingToolkitTab>({
    defaultTab: 'links',
    validTabs: MARKETING_TOOLKIT_TABS,
  });
  const [isSubmitVideoOpen, setIsSubmitVideoOpen] = useState(false);

  const tabs = [
    {
      id: 'links',
      label: 'Link & QR tiếp thị',
      icon: Link2,
    },
    {
      id: 'deals',
      label: 'Deal độc quyền',
      icon: Handshake,
    },
    {
      id: 'samples',
      label: 'Mẫu thử & Video review',
      icon: Package,
    },
    {
      id: 'coupons',
      label: 'Mã ưu đãi',
      icon: Ticket,
    },
  ];

  const navigate = useNavigate();
  const dealAction = useRef<() => void>(null);
  const actions = {
    links: { icon: Link2, label: 'Tạo link tiếp thị', run: () => navigate('/collaborator/marketing?tab=links&openCreate=1') },
    deals: { icon: Plus, label: 'Đề xuất deal', run: () => dealAction.current?.() },
    samples: { icon: Gift, label: 'Xin hàng mẫu', run: () => navigate('/collaborator/collaboration?tab=products') },
    coupons: { icon: Plus, label: 'Đề xuất mã', run: () => window.dispatchEvent(new Event('scanms_open_propose_coupon')) },
  };
  const action = actions[activeTab];
  const {icon: TitleIcon, label} = tabs.find(tab => tab.id === activeTab)!;
  return (
    <div id="marketing-toolkit-hub" data-active-tab={activeTab} role="region" aria-label="Công cụ tiếp thị" className="flex flex-col gap-4 w-full min-w-0 text-[#1A1612] pb-16 md:pb-0">
      <header className="ko-panel">
        <div className="ko-tools">
          <h1 aria-live="polite"><TitleIcon size={21}/>{label}</h1>
          <button type="button" onClick={action.run}><action.icon size={17}/>{action.label}</button>
        </div>
        <nav aria-label="Công cụ tiếp thị">
          {tabs.map(({id, label, icon: Icon}) => (
            <button key={id} id={`hub-tab-${id}`} type="button" aria-pressed={id === activeTab}
              onClick={() => setActiveTab(id as MarketingToolkitTab)}>
              <Icon size={18}/>{label}
            </button>
          ))}
        </nav>
      </header>
      {/* Container giữ DOM: Chuyển tab 0ms mượt mà, không giật lag, không reload ngầm */}
      <div className="w-full min-w-0 min-h-[500px]">
        <div className={activeTab === 'links' || activeTab === 'deals' ? 'block' : 'hidden'} role="tabpanel" aria-labelledby={`hub-tab-${activeTab === 'deals' ? 'deals' : 'links'}`}>
          {(visitedTabs['links'] || visitedTabs['deals']) && <ReferralLinksPage dealAction={dealAction} view={activeTab === 'deals' ? 'deals' : 'links'} />}
        </div>

        <div className={activeTab === 'samples' ? 'block' : 'hidden'} role="tabpanel" aria-labelledby="hub-tab-samples">
          {visitedTabs['samples'] && <SampleRequestsPage embedded onSubmitVideo={() => setIsSubmitVideoOpen(true)} />}
        </div>

        <div className={activeTab === 'coupons' ? 'block' : 'hidden'} role="tabpanel" aria-labelledby="hub-tab-coupons">
          {visitedTabs['coupons'] && <KolCouponsPage />}
        </div>
      </div>

      <SubmitKolVideoModal
        isOpen={isSubmitVideoOpen}
        onClose={() => setIsSubmitVideoOpen(false)}
        onSuccess={() => window.dispatchEvent(new CustomEvent('scanms_media_updated'))}
      />
    </div>
  );
}
