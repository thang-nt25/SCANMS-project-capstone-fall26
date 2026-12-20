import { useId, useState } from 'react';
import './kol-match-analysis.css';
import { createPortal } from 'react-dom';
import { X, Handshake, Info, ChartNoAxesCombined, Gem, Medal, MessageSquare, ExternalLink } from 'lucide-react';
import type { KolMatchResult, TargetProductSummary } from '../../services/ai-recommendation.service';
import { handleProductImageError, handleAvatarImageError } from '../../utils/image-fallback.utils';
import { getKolPriceComparison } from '../../utils/ai-price.utils';
import { Modal } from '../ui/Modal';
import { defaultAxisWeights } from './matching-settings';
import { AssessmentGuide, MatchAssessment } from './MatchAssessment';
import { MatchingContributions, ScorePanel } from './MatchingContributions';
import { AiRadarChart } from './AiRadarChart';
import { reachEquation } from './ScoreExplanation';

function channelUrl(value?: string) {
  try {
    const url = new URL(value || '');
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined;
  } catch { return undefined; }
}
const number = (value?: number | null) => value == null ? '—' : value.toLocaleString('vi-VN', { maximumFractionDigits: 2 });

export function KolMatchAnalysisDialog({ kol, product, onClose, onMessage, onInvite }: {
  kol: KolMatchResult; product?: TargetProductSummary | null; onClose: () => void; onMessage?: () => void; onInvite?: () => void;
}) {
  const [guide,setGuide] = useState(false);
  const guideId = useId();
  const [view,setView] = useState(0);
  const cold = kol.scoringMode === 'COLD_START' || (!kol.scoringMode && (kol.lifetimeStats?.totalOrders ?? 0) < 5);
  const weights = { ...defaultAxisWeights, ...kol.scoringWeights };
  const axes = [
    { key: 'categoryScore', label: 'Ngành & nội dung' },
    { key: 'conversionRateScore', label: 'Chuyển đổi' },
    { key: 'priceFitScore', label: 'Phân khúc giá' },
    { key: 'tierAndSocialScore', label: cold ? 'Người theo dõi' : 'Cấp bậc & MXH' },
    { key: 'trustAndReliabilityScore', label: 'Độ tin cậy vận hành' },
  ] as const;
  const price = getKolPriceComparison(kol.lifetimeStats?.avgSellingPrice, product?.price);
  const conversion = cold || kol.lifetimeStats?.conversionRate == null ? '—' : number(kol.lifetimeStats.conversionRate)+'%';
  const evidence = [
    ['Theo dõi', kol.evidence?.followers != null ? reachEquation(kol.evidence.followers,kol.evidence.reachBands) : 'Chưa có dữ liệu'],
    ['Ngành hàng', kol.categoryMatchSource === 'SALES' ? 'Có đơn đã giao/hoàn tất cùng ngành' : kol.categoryMatchSource === 'PROFILE' ? 'Khớp hồ sơ / kênh liên kết' : 'Chưa ghi nhận bằng chứng cùng ngành'],
    ...(kol.evidence?.profileScore != null ? [['Điểm hồ sơ', number(kol.evidence.profileScore)+'/100 · '+number(100*(1-(kol.evidence.industryWeight ?? 0)))+'% tiêu chí ngành và nội dung']] : []),
    ['Đơn ghi nhận', number(kol.lifetimeStats?.totalOrders)],
    ['Chuyển đổi', conversion],
    ['Giá bán TB', !cold && price.hasData ? `${price.formattedAvgPrice} · ${price.badgeText.replace('Cao hơn SP +', 'Cao hơn ').replace('Thấp hơn SP -', 'Thấp hơn ').replace('Ngang tầm giá SP', 'Ngang tầm sản phẩm')}` : '—'],
  ];
  return createPortal(<Modal isOpen onClose={onClose} icon={<ChartNoAxesCombined size={18}/>}
    title={<span className="analysis-title">Phân tích độ phù hợp
      <button type="button" aria-label="Hướng dẫn đọc điểm" aria-controls={guideId} aria-expanded={guide} onClick={()=>setGuide(!guide)}><Info size={18}/></button>
    </span>} stickyHeader maxWidth="3xl" className={`kol-match-analysis max-w-[780px]! max-h-[85dvh]! sm:max-h-[90dvh]! ${guide?'with-guide':''}`} bodyClassName="analysis-body"
    footer={(onMessage || onInvite) && <div className="analysis-actions">
      {onMessage && <button type="button" onClick={onMessage}><MessageSquare size={16}/>Nhắn tin</button>}
      {onInvite && <button type="button" className="invite" onClick={onInvite}><Handshake size={17}/>Mời hợp tác</button>}
    </div>}>
    <aside id={guideId} hidden={!guide} className="analysis-guide">
      <h3><Info size={18}/> Hướng dẫn đọc điểm
        <button type="button" aria-label="Đóng hướng dẫn" onClick={()=>setGuide(false)}><X size={18}/></button>
      </h3>
      <AssessmentGuide kol={kol} product={product}/>
      <svg viewBox="0 0 300 58" aria-hidden="true" className="guide-wave">
        {Array.from({length:10},(_,i)=><path key={i} d={`M0 ${8+i*3} C110 ${2+i*2} 152 ${100-i*6} 300 ${5+i*3}`}/>)}
      </svg>
    </aside>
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
        {cold ? kol.matchLevel : kol.matchScore>=78 ? 'Rất phù hợp' : kol.matchScore>=65 ? 'Phù hợp' : 'Cần cân nhắc'}
      </div>
    </div>
    <div className="analysis-nav" role="group" aria-label="Nội dung phân tích">
      {['Tổng quan','Chi tiết điểm','Chiến lược','Dữ liệu KOL'].map((label,i)=><button key={label} type="button" aria-pressed={view===i} onClick={()=>setView(i)}>{label}</button>)}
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
      {axes.filter(axis=>weights[axis.key]>0).map(axis=>{
        const score=kol.scoreBreakdown[axis.key];
        return <div key={axis.key}>
          <span>{axis.label}</span><b>{number(score)}</b>
          <meter aria-label={axis.label} min={0} max={100} value={score??0}/>
        </div>
      })}

    </section>
    <MatchAssessment kol={kol} product={product} cold={cold}/>
    </div>
    </div>
    <div hidden={view!==1} className="space-y-3">
    {kol.contributionBreakdown && <ScorePanel kol={kol} chart={!cold ? <AiRadarChart scores={kol.scoreBreakdown} expanded size={320} className="analysis-radar"/> : undefined}/>}
    <div hidden={!!kol.contributionBreakdown}>
    {!cold && !kol.contributionBreakdown && <AiRadarChart scores={kol.scoreBreakdown} expanded size={320} className="analysis-radar"/>}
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
