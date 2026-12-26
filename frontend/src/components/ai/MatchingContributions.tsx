import { ScoreExplanation, fmtScore } from './ScoreExplanation';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowUpRight, Info, ChartNoAxesColumnIncreasing, ShieldCheck } from 'lucide-react';
import type { KolMatchResult } from '../../services/ai-recommendation.service';
import { activePerformanceAxes, potentialAxes } from './matching-settings';
import { Modal } from '../ui/Modal';

const labels={semantic:'Nội dung',conversion:'Chuyển đổi',priceFit:'Khớp giá',social:'Ảnh hưởng',trust:'Tin cậy'};
export function CardScoreAnalysis({kol}: {kol: KolMatchResult}) {
  const axes = kol.scoringMode === 'COLD_START' ? potentialAxes : activePerformanceAxes;
  const confidence = kol.dataConfidence || kol.lifetimeStats.dataConfidence || 'LOW';
  return <>
    <div className="creator-confidence">
      Độ tin cậy
      <strong>
        {confidence === 'HIGH' && <ShieldCheck size={16} color="#059669" aria-hidden="true"/>}
        {confidence === 'HIGH' ? 'Cao' : confidence === 'MEDIUM' ? 'Trung bình' : 'Ít dữ liệu'}
      </strong>
    </div>
    <section className="creator-analysis">
      <div className="creator-analysis-heading">
        <h4>
          <ChartNoAxesColumnIncreasing size={17} color="#B88E4F" aria-hidden="true"/>
          Phân tích điểm số
        </h4>
        <ScoreDetails kol={kol} iconOnly/>
      </div>
      <div className="creator-axes">
        {axes.map(axis => {
          const score = kol.scoreBreakdown[axis.axis] ?? 0;
          return <div className="creator-axis" key={axis.key}>
            <span>{labels[axis.key]}</span>
            <strong>{fmtScore(score)}</strong>
            <progress aria-label={axis.label} max={100} value={score}/>
          </div>;
        })}
      </div>
    </section>
  </>;
}

export function MatchingContributions({ kol }: { kol: KolMatchResult }) {
  const axes = kol.scoringMode === 'COLD_START' ? potentialAxes : activePerformanceAxes;

  const confidence=({HIGH:'Cao',MEDIUM:'Trung bình',LOW:'Ít dữ liệu'} as Record<string,string>)[kol.dataConfidence || kol.lifetimeStats.dataConfidence || 'LOW'];
  return <div className="matching-contributions">
    <div className="matching-evidence-label"><span>Độ tin cậy dữ liệu</span><strong>{confidence}</strong></div>
    <div className="matching-axis-grid" style={{gridTemplateColumns: "repeat("+axes.length+",minmax(0,1fr))"}}>{axes.map(item=><div key={item.key} title={item.label}><span>{labels[item.key]}</span><strong>{fmtScore(kol.scoreBreakdown[item.axis] ?? 0)}<small>/100</small></strong></div>)}</div>
  </div>;
}

export function ScoreDetails({kol, iconOnly = false}: {kol: KolMatchResult; iconOnly?: boolean}) {

  const [open,setOpen]=useState(false);
  return <>
    {kol.contributionBreakdown && <button type="button" className={iconOnly ? "creator-info" : "matching-evidence-trigger"} title="Giải thích điểm" aria-label="Giải thích điểm" onClick={()=>{setOpen(true)}} aria-haspopup="dialog"><Info size={14}/>{!iconOnly && <><span>Giải thích điểm</span><ArrowUpRight size={13}/></>}</button>}
    {open && createPortal(<Modal isOpen onClose={()=>setOpen(false)} title="Giải thích điểm KOL" subtitle={kol.fullName} icon={<Info size={18}/>} maxWidth="2xl" stickyHeader className="matching-evidence-dialog" bodyClassName="matching-evidence-body">
      <ScorePanel kol={kol}/>
    </Modal>,document.body)}
  </>;
}

export function ScorePanel({kol,chart}: {kol:KolMatchResult; chart?:React.ReactNode}) {
  const [view,setView] = useState(0);
  const axes = kol.scoringMode === 'COLD_START' ? potentialAxes : activePerformanceAxes;
  const warnings = (kol.evidence?.warnings ?? []).filter(text =>
    text !== 'Chưa đủ dữ liệu nghiệm thu hàng mẫu.' &&
    text !== 'Follower khai báo trong hồ sơ, chưa xác minh độc lập.'
  );
  const tabs = ['Bảng điểm','Quy mô kênh',...(chart ? ['Biểu đồ'] : []),'Cách tính'];
  return <>
      <div className="score-switch" role="group" aria-label="Nội dung giải thích">
        {tabs.map((label,i)=>
          <button type="button" key={label} aria-pressed={view===i} onClick={()=>setView(i)}>{label}{label==='Cách tính' && warnings.length>0 && <span className="score-alert" aria-label="Có lưu ý"> •</span>}</button>)}
      </div>
      <div className="score-panel" key={view}>
      {view===0 && <div className="matching-evidence-table"><div className="matching-evidence-table-head"><span>Tiêu chí</span><span>Điểm</span><span>Trọng số</span><span>Đóng góp</span></div>{axes.map(item=><div className="matching-contribution-row" key={item.key}><span>{item.label}</span><span>{fmtScore(kol.scoreBreakdown[item.axis] ?? 0)}</span><span>{fmtScore((kol.scoringWeights?.[item.axis] ?? 0)*100)}%</span><strong>{fmtScore(kol.contributionBreakdown?.[item.axis] ?? 0)}</strong></div>)}</div>}
      {tabs[view]==='Biểu đồ' ? chart : <ScoreExplanation kol={kol} view={Math.min(view,2)}/>}
      {view===tabs.length-1 && warnings.length>0 && <ul className="score-warnings" aria-label="Lưu ý dữ liệu">{warnings.map(text=><li key={text}>{text}</li>)}</ul>}
      </div>

  </>;
}
