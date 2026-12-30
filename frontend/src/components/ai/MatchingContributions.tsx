import { ScoreExplanation, fmtScore } from './ScoreExplanation';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, Info, ChartNoAxesColumnIncreasing, AlertTriangle } from 'lucide-react';
import type { KolMatchResult } from '../../services/ai-recommendation.service';
import { activePerformanceAxes, extractConditionWarnings, isAxisAvailable } from './matching-settings';
import { Modal } from '../ui/Modal';

const labels = {
  semantic: 'Nội dung',
  conversion: 'Hiệu suất',
  priceFit: 'Khớp giá',
  social: 'Ảnh hưởng',
  trust: 'Cảnh báo',
};
export function CardScoreAnalysis({kol}: {kol: KolMatchResult}) {
  const axes = activePerformanceAxes;
  const availableAxes = axes.filter((axis) => isAxisAvailable(kol, axis.axis));
  const missingLabels = axes.filter((axis) => !isAxisAvailable(kol, axis.axis)).map((a) => labels[a.key]);
  const hasOrders = (kol.lifetimeStats?.totalOrders ?? 0) > 0;
  const margin = hasOrders ? ((kol.evidence as any)?.conversionMarginOfError as number | undefined) : undefined;
  const conditionWarnings = extractConditionWarnings(kol);
  const maxAxisScore = availableAxes.length
    ? Math.max(...availableAxes.map(a => kol.scoreBreakdown[a.axis] ?? 0))
    : 0;
  return <>
    <div className="creator-confidence" title="Nửa độ rộng khoảng tin cậy 95% của tỷ lệ chuyển đổi — chỉ tính khi đã phát sinh đơn hàng">
      Sai số chuyển đổi (95%)
      <strong>
        {margin != null ? `±${fmtScore(margin)}%` : 'Chưa có dữ liệu'}
      </strong>
    </div>
    <section className="creator-analysis">
      <div className="creator-analysis-heading">
        <h4>
          <ChartNoAxesColumnIncreasing size={16} strokeWidth={2} color="#B88E4F" aria-hidden="true"/>
          Phân tích điểm số
        </h4>
        <ScoreDetails kol={kol} iconOnly/>
      </div>
      {availableAxes.length > 0 ? (
        <div
          className="creator-axes"
          style={availableAxes.length < 4 ? { gridTemplateColumns: `repeat(${availableAxes.length}, minmax(0, 1fr))` } : undefined}
        >
          {availableAxes.map(axis => {
            const score = kol.scoreBreakdown[axis.axis] ?? 0;
            const isLead = maxAxisScore > 0 && score === maxAxisScore;
            return <div className={`creator-axis${isLead ? ' is-lead' : ''}`} key={axis.key}>
              <span>{labels[axis.key]}</span>
              <strong>{fmtScore(score)}</strong>
              <progress aria-label={axis.label} max={100} value={score}/>
            </div>;
          })}
        </div>
      ) : (
        <p className="py-2 text-xs text-[#7D715E]">Chưa có dữ liệu cho các tiêu chí đang chọn.</p>
      )}
      {missingLabels.length > 0 && (
        <p className="mt-2 text-[11px] text-[#7D715E]">
          Chưa có dữ liệu: {missingLabels.join(', ')}
        </p>
      )}
      {conditionWarnings.length > 0 && (
        <ul
          className="mt-2.5 space-y-1.5 rounded-[6px] border border-[#F2DFBE] border-l-[3px] border-l-[#D97706] bg-[#FFFDF7] px-2.5 py-2 text-[11px] leading-[1.45] font-medium text-[#92400E]"
          role="note"
          aria-label="Cảnh báo vận hành"
        >
          {conditionWarnings.map((warn) => (
            <li key={warn} className="flex items-start gap-2">
              <AlertTriangle size={13} strokeWidth={2} className="mt-[2px] shrink-0 text-[#D97706]" aria-hidden="true" />
              <span>{warn}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  </>;
}

export function MatchingContributions({ kol }: { kol: KolMatchResult }) {
  const axes = activePerformanceAxes.filter((item) => isAxisAvailable(kol, item.axis));
  const hasOrders = (kol.lifetimeStats?.totalOrders ?? 0) > 0;
  const margin = hasOrders ? ((kol.evidence as any)?.conversionMarginOfError as number | undefined) : undefined;
  return <div className="matching-contributions">
    <div className="matching-evidence-label"><span>Sai số ước lượng</span><strong>{margin != null ? `±${fmtScore(margin)}%` : 'Chưa có dữ liệu'}</strong></div>
    <div className="matching-axis-grid" style={{gridTemplateColumns: "repeat("+Math.max(1, axes.length)+",minmax(0,1fr))"}}>{axes.map(item=><div key={item.key} title={item.label}><span>{labels[item.key]}</span><strong>{fmtScore(kol.scoreBreakdown[item.axis] ?? 0)}<small>/100</small></strong></div>)}</div>
  </div>;
}

export function ScoreDetails({kol, iconOnly = false}: {kol: KolMatchResult; iconOnly?: boolean}) {

  const [open,setOpen]=useState(false);
  return <>
    {kol.contributionBreakdown && <button type="button" className={iconOnly ? "creator-info" : "matching-evidence-trigger"} title="Giải thích điểm" aria-label="Giải thích điểm" onClick={()=>{setOpen(true)}} aria-haspopup="dialog"><Info size={14} strokeWidth={2}/>{!iconOnly && <><span>Giải thích điểm</span><ArrowUpRight size={13} strokeWidth={2}/></>}</button>}
    {open && createPortal(<Modal isOpen onClose={()=>setOpen(false)} title="Giải thích điểm CTV" subtitle={kol.fullName} icon={<Info size={20} strokeWidth={2}/>} maxWidth="5xl" stickyHeader className="matching-evidence-dialog" bodyClassName="matching-evidence-body">
      <ScorePanel kol={kol}/>
    </Modal>,document.body)}
  </>;
}

export function ScorePanel({kol,chart}: {kol:KolMatchResult; chart?:React.ReactNode}) {
  const [view,setView] = useState(0);
  const axes = activePerformanceAxes;
  const warnings = (kol.evidence?.warnings ?? []).filter(text =>
    text !== 'Chưa đủ dữ liệu nghiệm thu hàng mẫu.' &&
    text !== 'Follower khai báo trong hồ sơ, chưa xác minh độc lập.' &&
    !/người theo dõi khai báo trong hồ sơ/i.test(text)
  );
  const tabs = ['Bảng điểm','Quy mô kênh',...(chart ? ['Biểu đồ'] : []),'Cách tính'];
  return <>
      <div className="score-switch" role="group" aria-label="Nội dung giải thích">
        {tabs.map((label,i)=>
          <button type="button" key={label} aria-pressed={view===i} onClick={()=>setView(i)}>{label}{label==='Cách tính' && warnings.length>0 && <span className="score-alert" aria-label="Có lưu ý"> •</span>}</button>)}
      </div>
      <div className="score-panel" key={view}>
      {view===0 && <div className="matching-evidence-table"><div className="matching-evidence-table-head"><span>Tiêu chí</span><span>Điểm</span><span>Trọng số</span><span>Đóng góp</span></div>{axes.map(item=>{const ok=isAxisAvailable(kol,item.axis);return <div className="matching-contribution-row" key={item.key}><span>{item.label}</span><span>{ok?fmtScore(kol.scoreBreakdown[item.axis] ?? 0):'Chưa có dữ liệu'}</span><span>{fmtScore((kol.scoringWeights?.[item.axis] ?? 0)*100)}%</span><strong>{ok?fmtScore(kol.contributionBreakdown?.[item.axis] ?? 0):'—'}</strong></div>;})}</div>}
      {tabs[view]==='Biểu đồ' ? chart : <ScoreExplanation kol={kol} view={Math.min(view,2)}/>}
      {view===tabs.length-1 && warnings.length>0 && <ul className="score-warnings" aria-label="Lưu ý dữ liệu">{warnings.map(text=><li key={text}>{text}</li>)}</ul>}
      </div>

  </>;
}
