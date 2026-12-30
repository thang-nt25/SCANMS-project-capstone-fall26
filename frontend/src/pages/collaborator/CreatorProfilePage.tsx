import { useLocation, useNavigate } from 'react-router-dom';
import { User, ShieldCheck, Share2, Award } from 'lucide-react';
import { HubTabs, type HubTabItem } from '../../components/common/HubTabs';
import { useControlledTab } from '../../hooks/useControlledTab';
import CreatorAccountDetails from './CreatorAccountDetails';
import KycSubmissionPage from './KycSubmissionPage';
import SocialChannelsPage from './SocialChannelsPage';
import KolTierStatusPage from './KolTierStatusPage';

const CREATOR_PROFILE_TABS = ['profile', 'kyc', 'social', 'tiers'] as const;
type CreatorProfileTab = (typeof CREATOR_PROFILE_TABS)[number];

export default function CreatorProfilePage() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const isLeaderboard = pathname === '/collaborator/leaderboard';
  const isBonusProgress = pathname === '/collaborator/bonus-progress';
  const isTierPage = isLeaderboard || isBonusProgress;

  const { activeTab, setActiveTab } = useControlledTab<CreatorProfileTab>({
    defaultTab: isTierPage ? 'tiers' : 'profile',
    validTabs: CREATOR_PROFILE_TABS,
  });

  const handleTabChange = (tabId: string) => {
    if (isTierPage) {
      navigate(`/collaborator/profile?tab=${tabId}`);
      return;
    }
    setActiveTab(tabId as CreatorProfileTab);
  };

  const tabs: HubTabItem[] = [
    {
      id: 'profile',
      label: 'Hồ sơ',
      icon: User,
    },
    {
      id: 'kyc',
      label: 'Xác minh danh tính',
      icon: ShieldCheck,
    },
    {
      id: 'social',
      label: 'Kênh mạng xã hội',
      icon: Share2,
    },
    {
      id: 'tiers',
      label: 'Cấp bậc',
      icon: Award,
    },
  ];

  return (
    <div className="w-full flex flex-col" id="creator-profile-hub" data-profile-tab={activeTab}>
      <HubTabs
        className="kol-profile-tabs"
        tone="white"
        compact
        stretchTabs
        stretchTabColumns={4}
        tabs={tabs}
        activeTab={activeTab}
        onChange={handleTabChange}
      />

      <div className="w-full min-w-0">
        {(activeTab === 'profile' || activeTab === 'social') && (
          <div className="creator-profile-shared-frame">
            <div className="creator-profile-account-panel" data-active={activeTab === 'profile'} aria-hidden={activeTab !== 'profile'} inert={activeTab !== 'profile'}>
              <CreatorAccountDetails />
            </div>
            <div className="creator-profile-social-panel" data-active={activeTab === 'social'} aria-hidden={activeTab !== 'social'} inert={activeTab !== 'social'}>
              <SocialChannelsPage />
            </div>
          </div>
        )}

        {(activeTab === 'kyc' || activeTab === 'tiers') && (
          <div className="creator-profile-verification-frame" data-fit-content={isLeaderboard || isBonusProgress}>
            <div className="creator-profile-tier-panel" data-active={activeTab === 'tiers'} aria-hidden={activeTab !== 'tiers'} inert={activeTab !== 'tiers'}>
              <KolTierStatusPage view={isLeaderboard ? 'leaderboard' : isBonusProgress ? 'bonus' : 'tiers'} />
            </div>
            <div className="creator-profile-kyc-panel" data-active={activeTab === 'kyc'} aria-hidden={activeTab !== 'kyc'} inert={activeTab !== 'kyc'}>
              <KycSubmissionPage />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
