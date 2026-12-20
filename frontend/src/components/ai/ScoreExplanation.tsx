import { useState } from 'react';
import type { KolMatchResult } from '../../services/ai-recommendation.service';
import { reachScore, getReachSteps, type Bands, simulateReach } from './matching-simulation';

export const fmtScore = (n: number, digits = 2) =>
  n.toLocaleString('vi-VN', { maximumFractionDigits: digits });

export function reachEquation(n: number,bands?:Bands) {
  const reachSteps=getReachSteps(bands);
  const band = reachSteps.find(b => n <= b.end);
  if (!band) return `${fmtScore(n)} lượt đã vượt mốc ${fmtScore(reachSteps[reachSteps.length-1].end)} → 100 điểm`;
  const expression = band.start
    ? `${band.points} + (${fmtScore(n)} − ${fmtScore(band.start)}) ÷ ${fmtScore(band.step,6)}`
    : `${fmtScore(n)} ÷ ${band.step}`;
  return `${expression} → ${fmtScore(reachScore(n,bands))} điểm`;
}

export function ScoreExplanation({kol,view}: {kol: KolMatchResult; view:number}) {
  const {calculation: c, evidence: e, lifetimeStats: stats, scoreBreakdown: scores} = kol;
  const [expanded,setExpanded] = useState(false);
  const [value,setValue] = useState(String(e?.followers ?? 0));
  if (!c || !e || e.followers == null || kol.trustMultiplier == null) return <p>Hãy tính lại để xem phép tính chi tiết.</p>;
  const f = fmtScore;
  const cold = kol.scoringMode === 'COLD_START';
  const parsed = /^(?:\d{1,12}|\d{1,3}(?:\.\d{3}){1,3})$/.test(value) ? Number(value.replaceAll('.', '')) : NaN;
  const trial = view===1 && Number.isFinite(parsed) ? simulateReach(kol, parsed) : undefined;
  const topsis = 100 * c.distanceToWorst / (c.distanceToBest + c.distanceToWorst);
  const industry = e.industryWeight ?? 0;
  return <div className="space-y-3 text-xs leading-relaxed text-[#594F41] tabular-nums [overflow-wrap:anywhere]">
    {view===0 && <div className="score-result">
      <div><span>Đóng góp</span><strong>{f(c.weighted)}</strong></div>
      <div><span>So sánh nhóm</span><strong>{f(topsis)}</strong></div>
      <div><span>Trọng số tin cậy</span><strong>{f((kol.scoringWeights?.trustAndReliabilityScore ?? 0)*100)}%</strong></div>
      <b>{kol.matchScore}<small>/100</small></b>
    </div>}
    {view===1 && <section className="rounded-md border border-[#EAE4D7] p-3">
      <strong className="text-sm text-[#1A1612]">Mô phỏng sức ảnh hưởng</strong>
      <p>{f(e.followers)} lượt theo dõi · {f(reachScore(e.followers,e.reachBands))}/100 điểm</p>
      <p>{cold ? 'Sức ảnh hưởng bằng điểm theo dõi.' : 'Sức ảnh hưởng = 60% theo dõi + 40% hạng ('+kol.tierName+' · '+f(e.tierScore ?? 0)+' điểm).'}</p>
      <div className="my-2 flex items-center gap-3">
        <label className="flex flex-1 flex-wrap items-center gap-2">Tổng lượt theo dõi
          <input inputMode="numeric" maxLength={15} className="w-36 max-w-full rounded-md border border-[#EEDFC6] px-3 py-2 text-sm" value={value} onChange={ev=>setValue(ev.target.value.trim())}/>
        </label>
        <button type="button" className="text-[#805923] underline" onClick={()=>setValue(String(e.followers))}>Đặt lại</button>
      </div>
      {trial && <p>{reachEquation(parsed,e.reachBands)}</p>}
      <output className="block font-semibold text-[#805923]">{trial ? `Theo dõi ${f(trial.reach)} → Ảnh hưởng ${f(trial.social)} → Tổng dự kiến ${trial.total}/100` : 'Nhập tối đa 12 chữ số, ví dụ 3250 hoặc 3.250.'}</output>
      <p>Kết quả thử không thay đổi hồ sơ.</p>
    </section>}
    {view===2 && <div className="score-method">
      <div className="score-equation">
        <div><span>(Đóng góp + TOPSIS) ÷ 2</span>
          <strong>({f(c.weighted)} + {f(topsis)}) ÷ 2</strong>
        </div>
        <b>≈ {kol.matchScore} điểm</b>
      </div>
      <dl className="score-factors">
        <div><dt><button type="button" aria-expanded={expanded} className="cursor-pointer underline underline-offset-2" onClick={()=>setExpanded(!expanded)}>Ngành & nội dung {expanded?'−':'+'}</button></dt><dd>{industry>0 ? `Hồ sơ ${f(100*(1-industry))}% + doanh thu cùng ngành ${f(100*industry)}%` : 'Hồ sơ và nội dung'}
          {expanded && <div className="mt-2 grid gap-1 text-xs">
            {e.hasCategory ? <>
              <span>Chuyên môn {f(e.specialtyScore ?? 0)} · {e.semanticSimilarity == null ? 'Dùng 80% điểm chuyên môn' : 'Hồ sơ '+f(e.semanticSimilarity)+(e.specialtyScore?' · Tỷ lệ 60/40':' · Chỉ dùng hồ sơ')}</span>
              <span>{e.contentSimilarity==null?'Chưa tính video':'Video '+f(e.contentSimilarity)+'/100 · Trọng số '+f((e.contentWeight ?? 0)*100)+'%'}</span>
              <span>Hồ sơ sau đối chiếu {f(e.profileScore ?? 0)} · Doanh thu cùng ngành {e.industryShare==null?'—':f(e.industryShare)+'%'}</span>
            </> : <span>Thiếu ngành, dùng mức trung tính 50</span>}
            <b>{f(scores.categoryScore ?? 0)} × {f((kol.scoringWeights?.categoryScore ?? 0)*100)}% ≈ {f(kol.contributionBreakdown?.categoryScore ?? 0)} điểm</b>
          </div>}</dd></div>
        {!cold && <>
          <div><dt>Chuyển đổi</dt><dd>{f(stats.totalOrders)} đơn / {stats.totalClicks == null ? '—' : f(stats.totalClicks)} lượt nhấp · có điều chỉnh</dd></div>
          <div><dt>Khớp giá</dt><dd>{e.targetPrice && e.averagePrice ? `Giá TB ${f(e.averagePrice)} ₫ so với ${f(e.targetPrice)} ₫` : 'Thiếu giá · 50 điểm'}</dd></div>
        </>}
        <div><dt>Ảnh hưởng</dt><dd>{cold ? '100% điểm theo dõi' : '60% theo dõi + 40% hạng'}</dd></div>
        <div><dt>Tin cậy</dt><dd>Hoàn hàng, rủi ro, tiến độ mẫu · {f(scores.trustAndReliabilityScore ?? 0)}/100</dd></div>
      </dl>
    </div>}
  </div>;
}
