import { ExecutiveFinanceReport } from '../../components/wallet/FinanceReports';
import { authService } from '../../services/auth.service';
import { TrendingUp, Trophy, DollarSign } from 'lucide-react';
import type { HubTabItem } from '../../components/common/HubTabs';
import { useControlledTab } from '../../hooks/useControlledTab';
import RealtimeAnalyticsPage from '../dashboard/RealtimeAnalyticsPage';
import LeaderboardPage from '../dashboard/LeaderboardPage';
import { Navigate, useSearchParams } from 'react-router-dom';
import './admin-analytics-layout.css';

const ADMIN_ANALYTICS_TABS = ['realtime', 'finance', 'leaderboard'] as const;
type AdminAnalyticsTab = (typeof ADMIN_ANALYTICS_TABS)[number];

export default function AdminAnalyticsHubPage() {
  const [searchParams] = useSearchParams();
  const isAdmin = authService.getCurrentUser()?.role === 'SYSTEM_ADMIN';
  const { activeTab, setActiveTab, visitedTabs } = useControlledTab<AdminAnalyticsTab>({
    defaultTab: 'realtime',
    validTabs: ADMIN_ANALYTICS_TABS,
  });

  const tabs: HubTabItem[] = [
    {
      id: 'realtime',
      label: 'Tổng quan hệ thống',
      icon: TrendingUp,
    },
    ...(isAdmin ? [{ id: 'finance', label: 'Tài chính doanh nghiệp', icon: DollarSign }] : []),
    {
      id: 'leaderboard',
      label: 'Bảng vinh danh đối tác',
      icon: Trophy,
    },
  ];
  if (searchParams.get('tab') === 'ai-matching') {
    return <Navigate to={`/admin/affiliate-oversight?${searchParams.toString()}`} replace/>;
  }

  const currentSection = tabs.find(tab => tab.id === activeTab) ?? tabs[0];
  const TitleIcon = currentSection.icon;
  const renderHeader = (controls?: React.ReactNode) => (
    <header className="revenue-header">
      <div className="revenue-heading">
        <h1><TitleIcon size={22} aria-hidden="true" />{currentSection.label}</h1>
        {controls}
      </div>
      <div role="tablist" aria-label="Báo cáo hệ thống" className={`revenue-tabs grid grid-cols-1 ${tabs.length === 2 ? 'sm:grid-cols-2' : 'sm:grid-cols-3'}`}>
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              type="button"
              role="tab"
              aria-selected={isActive}
              key={tab.id}
              onClick={() => setActiveTab(tab.id as AdminAnalyticsTab)}
              className="flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Icon className="hidden h-4 w-4 shrink-0 lg:block" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </header>
  );

  return (
    <div className="w-full min-w-0 text-[#1A1612]" id="admin-analytics-hub">
      {visitedTabs.realtime && (
        <div className={activeTab === 'realtime' ? 'block' : 'hidden'}>
          <RealtimeAnalyticsPage renderHeader={renderHeader} />
        </div>
      )}
      {isAdmin && visitedTabs.finance && (
        <div className={activeTab === 'finance' ? 'flex flex-col gap-3' : 'hidden'}>
          <ExecutiveFinanceReport renderHeader={renderHeader} />
        </div>
      )}
      {visitedTabs.leaderboard && (
        <div className={activeTab === 'leaderboard' ? 'flex flex-col gap-3' : 'hidden'}>
          <LeaderboardPage alignToContainer renderHeader={renderHeader} />
        </div>
      )}
    </div>
  );
}
