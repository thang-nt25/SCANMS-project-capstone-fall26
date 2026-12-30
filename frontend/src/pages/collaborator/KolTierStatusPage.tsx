import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Crown, Trophy, Award, Target, Info, Check, ArrowUpRight, Layers3 } from 'lucide-react';
import { tierService, type TierStatus, type TierPolicy } from '../../services/tier.service';
import LeaderboardPage from '../dashboard/LeaderboardPage';
import { MonthlyRewardsPanel } from '../../components/promotions/MonthlyRewardsPanel';
import { Modal } from '../../components/ui/Modal';

const money = (value: number) => `${Math.round(Number(value)).toLocaleString('vi-VN')} ₫`;
const pct = (value: number) => `${Number(value).toLocaleString('vi-VN', { maximumFractionDigits: 2 })}%`;
const date = (value: string) => new Date(value).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
const shortIndustryLabel = (name: string) => {
  if (/Mỹ phẩm/i.test(name)) return 'Mỹ phẩm';
  if (/Dinh dưỡng|Sức khỏe/i.test(name)) return 'Dinh dưỡng';
  if (/Thời trang/i.test(name)) return 'Thời trang';
  if (/Điện tử|Gia dụng/i.test(name)) return 'Điện tử';
  return name;
};
const tierKeyFromName = (name = ''): 'bronze' | 'silver' | 'gold' | 'diamond' => {
  const n = name.toLowerCase();
  if (n.includes('kim') || n.includes('diamond')) return 'diamond';
  if (n.includes('vàng') || n.includes('vang') || n.includes('gold')) return 'gold';
  if (n.includes('bạc') || n.includes('bac') || n.includes('silver')) return 'silver';
  return 'bronze';
};

export default function KolTierStatusPage({ view = 'tiers' }: { view?: 'tiers' | 'leaderboard' | 'bonus' } = {}) {
  const [status, setStatus] = useState<TierStatus | null>(null);
  const [policies, setPolicies] = useState<TierPolicy[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [policyError, setPolicyError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [showRules, setShowRules] = useState(false);
  const [showAllIndustries, setShowAllIndustries] = useState(false);
  const [selectedIndustryCode, setSelectedIndustryCode] = useState<string>('');
  useEffect(() => {
    if (view !== 'tiers') return;
    let active = true; setLoading(true); setError('');
    Promise.allSettled([tierService.getMyTierStatus(), tierService.getAllTiers()]).then(([result, rules]) => {
      if (!active) return;
      const statusData = result.status === 'fulfilled' ? result.value : null;
      setStatus(statusData);
      if (statusData?.industryTierRates?.length) {
        setSelectedIndustryCode((prev) =>
          statusData.industryTierRates?.some((c) => c.code === prev)
            ? prev
            : statusData.defaultIndustryCode || statusData.industryTierRates![0].code,
        );
      }
      setError(result.status === 'rejected' ? 'Chưa tải được cấp bậc đang áp dụng.' : '');
      setPolicies(rules.status === 'fulfilled' ? rules.value : []); setPolicyError(rules.status === 'rejected'); setLoading(false);
    });
    return () => { active = false; };
  }, [view, revision]);
  const current = status?.currentTier;
  const revenue = Number(status?.currentRevenue || 0);
  const maintenance = Number(status?.maintenanceThreshold ?? current?.maintenanceThreshold ?? Number(current?.minRevenueThreshold || 0) * (current?.maintenancePercent ?? 60) / 100);
  const maintained = status?.isMaintained ?? revenue >= maintenance;
  const next = status?.nextTier;
  const target = Number(next?.minRevenueThreshold || 0);
  const progress = next && target ? Math.min(100, Math.max(0, revenue / target * 100)) : 100;
  const industries = status?.industryTierRates ?? [];
  const activeIndustry = industries.find((c) => c.code === selectedIndustryCode) ?? industries[0] ?? null;
  const currentTierKey = tierKeyFromName(current?.name);
  const currentEffectiveRate = activeIndustry ? activeIndustry.tierRates[currentTierKey] : (10 + Number(current?.extraBonusPercentage || 0));
  const nextEffectiveRate = next && activeIndustry ? activeIndustry.tierRates[tierKeyFromName(next.name)] : (next ? 10 + Number(next.extraBonusPercentage || 0) : null);
  const tabs = [{ label: 'Cấp bậc & Quyền lợi', path: '/collaborator/tiers', key: 'tiers', icon: Award }, { label: 'Bảng vinh danh', path: '/collaborator/leaderboard', key: 'leaderboard', icon: Trophy }, { label: 'Thưởng doanh số tháng', path: '/collaborator/bonus-progress', key: 'bonus', icon: Target }];
  return <div className="kol-tier-workspace pb-16">
    <nav className="kol-tier-navigation" aria-label="Cấp bậc và vinh danh">{tabs.map(tab => <Link key={tab.key} to={tab.path} aria-current={view === tab.key ? 'page' : undefined}><tab.icon size={17} /><span>{tab.label}</span></Link>)}</nav>
    {view === 'leaderboard' ? <LeaderboardPage alignToContainer /> : view === 'bonus' ? <MonthlyRewardsPanel mode="kol" /> : <>
      {loading ? <div className="kol-tier-state" role="status">Đang tải cấp bậc…</div> : error || !status || !current ? <div className="kol-tier-state" role="alert">{error || 'Chưa có dữ liệu cấp bậc.'}<button onClick={() => setRevision(v => v + 1)}>Thử lại</button></div> : <div className="kol-tier-grid">
        <section className="kol-current-tier" aria-label="Cấp bậc hiện tại">
          <header>
            <span className="kol-tier-crown"><Crown size={28} /></span>
            <div className="min-w-0 flex-1">
              <span>Cấp bậc hiện tại</span>
              <h2>{current.name}</h2>
              <p>Hoa hồng chuẩn <strong className="text-[#895514]">{pct(currentEffectiveRate)}</strong>{activeIndustry ? ` · ${activeIndustry.name}` : ''}</p>
            </div>
            <button className="kol-tier-rules-button shrink-0" onClick={() => setShowRules(true)}><Info size={14} />Cách xét hạng</button>
          </header>
          <div className="kol-tier-stats"><div><span>Doanh số kỳ xét</span><strong>{money(revenue)}</strong></div><div><span>Đơn hợp lệ</span><strong>{Number(status.totalOrders).toLocaleString('vi-VN')} đơn</strong></div><div><span>Ngưỡng duy trì</span><strong>{money(maintenance)}</strong></div></div>
          {status.assessmentPeriod && <p className="kol-tier-period">Kỳ xét: {date(status.assessmentPeriod.startsAt)} – {date(new Date(new Date(status.assessmentPeriod.endsAt).getTime() - 1).toISOString())}</p>}
          <div className="kol-tier-progress">
            <p className="kol-tier-maintained">{status.assessmentIncomplete ? <><Info size={15} />Số liệu kỳ xét cần đối soát</> : maintained ? <><Check size={15} />Đã đạt ngưỡng duy trì</> : <>Còn {money(Math.max(0, maintenance - revenue))} để duy trì hạng</>}</p>
            {next ? <><div className="kol-tier-progress-label"><span>Còn <strong>{money(Math.max(0, target - revenue))}</strong> để lên hạng {next.name}{nextEffectiveRate != null ? ` (${pct(nextEffectiveRate)}${activeIndustry ? ` · ${shortIndustryLabel(activeIndustry.name)}` : ''})` : ''}</span><strong>{progress.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%</strong></div><div className="kol-tier-track" role="progressbar" aria-label={`Tiến độ hạng ${next.name}`} aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${progress}%` }} /></div><div className="kol-tier-progress-caption"><span>{money(revenue)}</span><span>Mục tiêu {money(target)}</span></div></> : <p>Bạn đang ở cấp bậc cao nhất.</p>}
            {!maintained && status.cycleStatus === 'GRACE_PERIOD' && <p className="kol-tier-grace">Đang ân hạn · Còn {status.daysRemaining ?? '—'} ngày theo kỳ đánh giá.</p>}
          </div>
          <footer><span>Hạng áp dụng theo kết quả hệ thống.</span><Link to="/collaborator/marketing?tab=links">Xem liên kết tiếp thị<ArrowUpRight size={14} /></Link></footer>
        </section>
        <section className="kol-tier-policy" aria-label="Các cấp bậc">
          <header className="flex-wrap gap-2">
            <div>
              <h2>Cấp bậc & quyền lợi</h2>
              {activeIndustry && <span className="block text-[11px] text-[#7D715E] mt-0.5">Đang xem: <strong className="text-[#895514]">{activeIndustry.name}</strong></span>}
            </div>
            {industries.length > 0 && (
              <button
                type="button"
                onClick={() => setShowAllIndustries(true)}
                className="!border-[#EEDFC6] !bg-[#FBF5EB] !text-[#855F2D] font-semibold hover:!border-[#C59B58] cursor-pointer whitespace-nowrap"
              >
                <Layers3 size={14} />Xem tất cả ngành ({industries.length})
              </button>
            )}
          </header>
          {industries.length > 0 && (
            <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Chọn ngành hàng xem quyền lợi">
              {industries.map((ind) => {
                const pressed = activeIndustry?.code === ind.code;
                return (
                  <button
                    key={ind.code}
                    type="button"
                    aria-pressed={pressed}
                    onClick={() => setSelectedIndustryCode(ind.code)}
                    className={`min-h-8 px-2.5 py-1 text-xs rounded-lg border transition cursor-pointer ${
                      pressed
                        ? '!border-[#C59B58] !bg-[#FBF5EB] !text-[#855F2D] font-semibold'
                        : '!border-[#EAE4D7] !bg-white !text-[#7D715E] hover:!border-[#C59B58]'
                    }`}
                  >
                    {shortIndustryLabel(ind.name)}
                  </button>
                );
              })}
            </div>
          )}
          <div className="kol-tier-policy-grid">{policies.map(policy => {
            const active = policy.id === current.id;
            const tKey = tierKeyFromName(policy.name);
            const totalRate = activeIndustry ? activeIndustry.tierRates[tKey] : (10 + Number(policy.extraBonusPercentage));
            const baseRate = activeIndustry ? activeIndustry.baseRate : 10;
            const deltaVsBronze = Math.round((totalRate - baseRate) * 100) / 100;
            return <article key={policy.id} data-current={active || undefined}><header><h3>{policy.name}</h3>{active && <span><Check size={11} />Hiện tại</span>}</header><strong className="kol-tier-policy-bonus tabular-nums">{pct(totalRate)}<small>{deltaVsBronze > 0 ? `tăng +${pct(deltaVsBronze).replace('%', ' điểm %')} so với Đồng` : 'mức tiêu chuẩn khởi điểm'}</small></strong><dl><div><dt className="shrink-0 whitespace-nowrap">Lên hạng</dt><dd className="whitespace-nowrap">{money(Number(policy.minRevenueThreshold))}</dd></div><div><dt className="shrink-0 whitespace-nowrap">Duy trì</dt><dd className="whitespace-nowrap">{money(Number(policy.maintenanceThreshold ?? Math.round(Number(policy.minRevenueThreshold) * (policy.maintenancePercent ?? 60) / 100)))}</dd></div></dl></article>;
          })}</div>
          {activeIndustry && (
            <p className="mt-3 rounded-lg border border-[#EEDFC6] bg-[#FAF8F5] px-3 py-2 text-[11px] leading-relaxed text-[#7D715E]">
              Thỏa thuận độc quyền ngành <strong className="text-[#1A1612]">{activeIndustry.name}</strong>: Shop &amp; Vận hành duyệt tối đa <strong className="text-[#895514]">{pct(activeIndustry.shopApprovalMaxRate)}</strong>, Admin duyệt tới <strong className="text-[#895514]">{pct(activeIndustry.adminCeilingRate)}</strong>.
            </p>
          )}
          {policyError && <p role="alert">Chưa tải được chính sách. <button onClick={() => setRevision(v => v + 1)}>Thử lại</button></p>}
        </section>
      </div>}
    </>}
    {showRules && status && <Modal isOpen title="Cách xét hạng" onClose={() => setShowRules(false)} maxWidth="xl"><div className="kol-tier-rule-content"><p>Doanh số hợp lệ tính từ đơn tiếp thị đã giao hoặc hoàn tất trong kỳ xét, không gồm phí vận chuyển và đã trừ ưu đãi, hoàn trả.</p>{status.assessmentPeriod && <p><strong>Kỳ dữ liệu:</strong> {date(status.assessmentPeriod.startsAt)} – {date(new Date(new Date(status.assessmentPeriod.endsAt).getTime() - 1).toISOString())}</p>}<p><strong>Duy trì hạng:</strong> theo ngưỡng cấu hình của từng cấp bậc. Đạt ngưỡng không phải xác nhận bảo toàn hạng cho một kỳ tương lai.</p>{status.nextEvaluationAt && <p><strong>Lần đánh giá tiếp theo:</strong> {new Date(status.nextEvaluationAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</p>}<p><strong>Ân hạn:</strong> {status.daysRemaining ?? '—'} ngày theo trạng thái kỳ; khi chưa duy trì được hạng, hệ thống áp dụng quy tắc chuyển tiếp.{status.stepDownTier ? ` Hạng chuyển tiếp: ${status.stepDownTier.name}.` : ''}</p><p>Thù lao theo bậc không cộng dồn vào tổng mức thỏa thuận đã ký.</p><button onClick={() => setShowRules(false)}>Đóng</button></div></Modal>}
    {showAllIndustries && status && industries.length > 0 && (
      <Modal
        isOpen
        title="Quyền lợi cấp bậc theo tất cả ngành hàng"
        subtitle="Tổng tỷ lệ hoa hồng chuẩn CTV thực nhận cho từng ngành (cấu hình trực tiếp bởi Quản trị)"
        maxWidth="3xl"
        className="!max-w-[820px]"
        stickyHeader
        onClose={() => setShowAllIndustries(false)}
        footer={<div className="flex justify-end"><button type="button" onClick={() => setShowAllIndustries(false)} className="h-9 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-4 text-xs font-semibold text-[#855F2D]">Đóng</button></div>}
      >
        <div className="overflow-x-auto rounded-xl border border-[#EAE4D7]">
          <table className="w-full text-left text-xs tabular-nums border-collapse">
            <thead className="bg-[#FAF8F5] text-[#7D715E] border-b border-[#EAE4D7]">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Ngành hàng</th>
                {(['bronze', 'silver', 'gold', 'diamond'] as const).map((tierKey, idx) => {
                  const isMine = currentTierKey === tierKey;
                  return (
                    <th key={tierKey} className={`px-2.5 py-2.5 text-center font-semibold whitespace-nowrap ${isMine ? 'bg-[#FBF5EB] text-[#895514]' : ''}`}>
                      {['Đồng', 'Bạc', 'Vàng', 'Kim Cương'][idx]}
                      {isMine && <span className="block text-[10px] font-medium">(Của bạn)</span>}
                    </th>
                  );
                })}
                <th className="px-3 py-2.5 text-right font-semibold whitespace-nowrap">Thỏa thuận tối đa</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAE4D7] bg-white">
              {industries.map((ind) => {
                const isSelected = activeIndustry?.code === ind.code;
                return (
                  <tr
                    key={ind.code}
                    className={`transition cursor-pointer ${isSelected ? 'bg-[#FBF5EB]/60' : 'hover:bg-[#FAF8F5]'}`}
                    onClick={() => { setSelectedIndustryCode(ind.code); setShowAllIndustries(false); }}
                  >
                    <td className="px-3 py-3 font-semibold text-[#1A1612]">
                      <span>{ind.name}</span>
                      {isSelected && <span className="ml-2 inline-block whitespace-nowrap rounded-full border border-[#EEDFC6] bg-[#FBF5EB] px-2 py-0.5 text-[10px] font-semibold text-[#855F2D]">Đang chọn</span>}
                    </td>
                    {(['bronze', 'silver', 'gold', 'diamond'] as const).map((tierKey) => (
                      <td key={tierKey} className={`px-2.5 py-3 text-center font-bold whitespace-nowrap ${currentTierKey === tierKey ? 'bg-[#FBF5EB]/70 text-[#895514]' : 'text-[#1A1612]'}`}>
                        {pct(ind.tierRates[tierKey])}
                      </td>
                    ))}
                    <td className="px-3 py-3 text-right font-semibold text-[#7D715E] whitespace-nowrap">
                      Shop ≤ {pct(ind.shopApprovalMaxRate)} · Admin {pct(ind.adminCeilingRate)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs leading-relaxed text-[#7D715E]">Nhấp vào một ngành hàng để áp dụng xem chi tiết theo ngành đó. Thỏa thuận độc quyền thay thế hoa hồng theo bậc, không cộng dồn.</p>
      </Modal>
    )}
  </div>;
}
