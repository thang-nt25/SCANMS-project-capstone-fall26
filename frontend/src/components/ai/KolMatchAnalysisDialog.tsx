import { useState } from 'react';
import './kol-match-analysis.css';
import { createPortal } from 'react-dom';
import { Handshake, ChartNoAxesCombined, Gem, Medal, MessageSquare, ExternalLink, AlertTriangle } from 'lucide-react';
import type { CampaignGoal, KolMatchResult, TargetProductSummary } from '../../services/ai-recommendation.service';
import { handleProductImageError, handleAvatarImageError } from '../../utils/image-fallback.utils';
import { getKolPriceComparison } from '../../utils/ai-price.utils';
import { Modal } from '../ui/Modal';
import { defaultAxisWeights, extractConditionWarnings, followerTierLabel, isAxisAvailable, resolveMatchBadgeLabel } from './matching-settings';
import { MatchAssessment } from './MatchAssessment';
import { MatchingContributions, ScorePanel } from './MatchingContributions';
import { AiRadarChart } from './AiRadarChart';

function channelUrl(value?: string) {
  try {
    const url = new URL(value || '');
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined;
  } catch { return undefined; }
}
const number = (value?: number | null) => value == null ? '—' : value.toLocaleString('vi-VN', { maximumFractionDigits: 2 });

export function KolMatchAnalysisDialog({ kol, product, campaignGoal, onClose, onMessage, onInvite }: {
  kol: KolMatchResult; product?: TargetProductSummary | null; campaignGoal?: CampaignGoal; onClose: () => void; onMessage?: () => void; onInvite?: () => void;
}) {
  const [view,setView] = useState(0);
  const cold = Boolean(kol.isRisingStar);
  const weights = { ...defaultAxisWeights, ...kol.scoringWeights };
  const axes = [
    { key: 'categoryScore', label: 'Ngành & nội dung' },
    { key: 'conversionRateScore', label: 'Hiệu suất bán' },
    { key: 'priceFitScore', label: 'Phân khúc giá' },
  ] as const;
  const price = getKolPriceComparison(kol.lifetimeStats?.avgSellingPrice, product?.price);
  const hasClicks = (kol.lifetimeStats?.totalClicks ?? 0) > 0;
  const conversion = !(kol.lifetimeStats?.totalOrders > 0) || !hasClicks || kol.lifetimeStats?.conversionRate == null ? '—' : number(kol.lifetimeStats.conversionRate)+'%';
  const evidence = [
    ['Theo dõi (lọc phụ trợ)', kol.evidence?.followers != null ? `${number(kol.evidence.followers)} người theo dõi${kol.evidence.followerTier ? ` · ${followerTierLabel(kol.evidence.followerTier)}` : ''}` : 'Chưa có dữ liệu'],
    ['Ngành hàng', kol.categoryMatchSource === 'SALES' ? 'Có đơn đã giao/hoàn tất cùng ngành' : kol.categoryMatchSource === 'PROFILE' ? 'Khớp hồ sơ / kênh liên kết' : 'Chưa ghi nhận bằng chứng cùng ngành'],
    ...(kol.evidence?.profileScore != null ? [['Điểm hồ sơ', number(kol.evidence.profileScore)+'/100 · '+number(100*(1-(kol.evidence.industryWeight ?? 0)))+'% tiêu chí ngành và nội dung']] : []),
    ['Đơn ghi nhận', number(kol.lifetimeStats?.totalOrders)],
    ['Doanh thu sạch', kol.lifetimeStats?.grossRevenue != null ? `${number(kol.lifetimeStats.grossRevenue)} ₫` : '—'],
    ['Chuyển đổi', conversion],
    ['Giá bán TB', price.hasData ? `${price.formattedAvgPrice} · ${price.badgeText.replace('Cao hơn SP +', 'Cao hơn ').replace('Thấp hơn SP -', 'Thấp hơn ').replace('Ngang tầm giá SP', 'Ngang tầm sản phẩm')}` : '—'],
  ];
  return createPortal(<Modal isOpen onClose={onClose} icon={<ChartNoAxesCombined size={18}/>}
    title={<span className="analysis-title">Phân tích độ phù hợp</span>} stickyHeader maxWidth="3xl" className="kol-match-analysis max-w-[780px]! max-h-[85dvh]! sm:max-h-[90dvh]!" bodyClassName="analysis-body"
    footer={(onMessage || onInvite) && <div className="analysis-actions">
      {onMessage && <button type="button" onClick={onMessage}><MessageSquare size={16}/>Nhắn tin</button>}
      {onInvite && <button type="button" className="invite" onClick={onInvite}><Handshake size={17}/>Mời hợp tác</button>}
    </div>}>
    <div className="analysis-summary">
      <div className="analysis-person">
        <span>{kol.avatarUrl ? <img src={kol.avatarUrl} onError={handleAvatarImageError} alt=""/> : kol.fullName.charAt(0)}</span>
        <div><strong>{kol.fullName}</strong><small>{/DIAMOND|KIM CƯƠNG/i.test(kol.tierName) ? <Gem size={16}/> : <Medal size={16}/>} {kol.tierName}</small></div>
      </div>
      {product?.title && <div className="analysis-product">
        <img src={product.imageUrl || '/assets/product-placeholder.svg'} onError={handleProductImageError} alt=""/>
        <div><strong>{product.title}</strong><small>{number(product.price)} ₫</small></div>
      </div>}
      <div className="analysis-rating">
        <div style={{background: 'conic-gradient(#c59b58 '+kol.matchScore+'%, #eae4d7 0)'}}>
          <strong>{number(kol.matchScore)}<small>/100</small></strong>
        </div>
        {resolveMatchBadgeLabel(kol, campaignGoal)}
      </div>
    </div>
    <div className="analysis-nav" role="group" aria-label="Nội dung phân tích">
      {['Tổng quan','Chi tiết điểm','Chiến lược','Dữ liệu CTV'].map((label,i)=><button key={label} type="button" aria-pressed={view===i} onClick={()=>setView(i)}>{label}</button>)}
    </div>
    <div key={view} className="analysis-content">
    <div hidden={view!==0}>
    <dl className="analysis-stats">
      {[
        ['Người theo dõi',number(kol.evidence?.followers ?? (kol.socialChannels.length ? kol.socialChannels.reduce((sum,c)=>sum+c.followerCount,0) : null))],
        ['Đơn hàng',number(kol.lifetimeStats.totalOrders)],
        ['Lượt nhấp',number(kol.lifetimeStats.totalClicks)],
        ['Chuyển đổi', conversion],
        ['Giá bán TB',price.hasData ? price.formattedAvgPrice : '—']
      ].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
    <div className="analysis-overview">
    <section className="analysis-axes">
      <h4>Điểm theo tiêu chí</h4>
      {(() => {
        const visibleAxes = axes.filter((axis) => weights[axis.key] > 0 && isAxisAvailable(kol, axis.key));
        const missing = axes.filter((axis) => !isAxisAvailable(kol, axis.key)).map((a) => a.label);
        const warnings = extractConditionWarnings(kol);
        return (
          <>
            {visibleAxes.map((axis) => {
              const score = kol.scoreBreakdown[axis.key];
              return <div key={axis.key}>
                <span>{axis.label}</span><b>{number(score)}</b>
                <meter aria-label={axis.label} min={0} max={100} value={score ?? 0}/>
              </div>;
            })}
            {missing.length > 0 && <p className="mt-2 text-xs text-[#7D715E]">Chưa có dữ liệu: {missing.join(', ')}.</p>}
            {warnings.length > 0 && (
              <ul className="mt-2.5 space-y-1.5 rounded-[6px] border border-[#F2DFBE] border-l-[3px] border-l-[#D97706] bg-[#FFFDF7] px-3 py-2 text-xs font-medium text-[#92400E]">
                {warnings.map((warn) => (
                  <li key={warn} className="flex items-start gap-2">
                    <AlertTriangle size={13} strokeWidth={2} className="mt-[2px] shrink-0 text-[#D97706]" aria-hidden="true" />
                    <span>{warn}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        );
      })()}
    </section>
    <MatchAssessment kol={kol} product={product} cold={cold}/>
    </div>
    </div>
    <div hidden={view!==1} className="space-y-3">
    {kol.contributionBreakdown && <ScorePanel kol={kol} chart={<AiRadarChart scores={kol.scoreBreakdown} expanded size={320} className="analysis-radar"/>}/>}
    <div hidden={!!kol.contributionBreakdown}>
    {!kol.contributionBreakdown && <AiRadarChart scores={kol.scoreBreakdown} expanded size={320} className="analysis-radar"/>}
    <MatchingContributions kol={kol}/>

    <section className="border-t border-[#EAE4D7] pt-3"><h4 className="mb-3 text-xs font-semibold">Điểm và trọng số theo tiêu chí</h4>
      <div className="grid grid-cols-2 gap-y-4">{axes.filter(axis => weights[axis.key] > 0).map((axis, index) => {
        const value = kol.scoreBreakdown?.[axis.key];
        return <div key={axis.key} className={`min-w-0 ${index % 2 ? 'border-l border-[#EAE4D7] pl-4' : 'pr-4'}`}>
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs"><span className="text-[#655A49]">{axis.label} · {Math.round(weights[axis.key] * 100)}%</span><strong className="tabular-nums">{number(value)}{value != null ? '/100' : ''}</strong></div>
          {value != null && <progress aria-label={`Điểm ${axis.label}`} value={Math.max(0, Math.min(100, value))} max={100} className="deal-kpi-progress mt-2 h-1!"/>}
        </div>;
      })}</div>
    </section>
    </div>
    </div>
    <div hidden={view!==2} className="[&_h5]:font-bold">
      <MatchAssessment kol={kol} product={product} cold={cold} details/>
    </div>
    <div hidden={view!==3} className="space-y-3">
    <section className="border-t border-[#EAE4D7] pt-3"><h4 className="mb-2 text-xs font-semibold">Căn cứ đánh giá</h4><dl className="space-y-2 text-xs">{evidence.map(([label, value]) => <div key={label} className="grid grid-cols-[100px_minmax(0,1fr)] gap-3"><dt className="text-[#7D715E]">{label}</dt><dd className="break-words tabular-nums text-[#1A1612]">{value}</dd></div>)}</dl></section>
    {kol.socialChannels?.length > 0 && <section className="border-t border-[#EAE4D7] pt-3"><h4 className="mb-2 text-xs font-semibold">Kênh liên kết</h4><div className="divide-y divide-[#EAE4D7]">{kol.socialChannels.map((channel, index) => <div key={`${channel.platform}-${index}`} className="flex items-center justify-between gap-3 py-2 text-xs">
      <div className="min-w-0"><strong className="font-medium">{channel.platform}</strong>{channel.channelName && <span className="ml-2 break-all text-[#7D715E]">@{channel.channelName.replace(/^@/, '')}</span>}<span className="mt-1 block text-[11px] tabular-nums text-[#7D715E]">{number(channel.followerCount)} người theo dõi</span></div>
      {channelUrl(channel.channelUrl) && <a href={channelUrl(channel.channelUrl)} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-1 text-[#90682F]">Mở kênh <ExternalLink size={13}/></a>}
    </div>)}</div></section>}
    {kol.aiReasoning && <section className="border-t border-[#EAE4D7] pt-3"><h4 className="mb-1 text-xs font-semibold">Ghi chú phân tích</h4><p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-[#7D715E]">{kol.aiReasoning}</p></section>}
    </div>
    </div>
  </Modal>, document.body);
}
