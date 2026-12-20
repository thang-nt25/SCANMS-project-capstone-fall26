import { useState } from 'react';
import type { KolMatchResult } from '../../services/ai-recommendation.service';
import type { Bands } from './matching-simulation';

export const fmtScore = (n: number, digits = 2) =>
  n.toLocaleString('vi-VN', { maximumFractionDigits: digits });

export function reachEquation(n: number, _bands?: Bands) {
  return `${fmtScore(n)} lượt theo dõi (chỉ dùng để lọc phụ trợ, không tính vào điểm)`;
}

export function ScoreExplanation({kol,view}: {kol: KolMatchResult; view:number}) {
  const {calculation: c, evidence: e, lifetimeStats: stats, scoreBreakdown: scores} = kol;
  const [expanded,setExpanded] = useState(false);
  if (!c || !e || kol.trustMultiplier == null) return <p>Hãy tính lại để xem phép tính chi tiết.</p>;
  const f = fmtScore;
  const cold = kol.scoringMode === 'COLD_START';
  const topsis = 100 * c.distanceToWorst / (c.distanceToBest + c.distanceToWorst);
  const industry = e.industryWeight ?? 0;
  return <div className="space-y-3 text-xs leading-relaxed text-[#594F41] tabular-nums [overflow-wrap:anywhere]">
    {view===0 && <div className="score-result">
      <div><span>Đóng góp</span><strong>{f(c.weighted)}</strong></div>
      <div><span>So sánh nhóm</span><strong>{f(topsis)}</strong></div>
      <div><span>Trọng số tin cậy</span><strong>{f((kol.scoringWeights?.trustAndReliabilityScore ?? 0)*100)}%</strong></div>
      <b>{kol.matchScore}<small>/100</small></b>
    </div>}
    {view===1 && <section className="rounded-md border border-[#EAE4D7] bg-[#FAF8F5] p-3 space-y-1">
      <strong className="text-sm text-[#1A1612]">Thông tin quy mô kênh (Lọc phụ trợ)</strong>
      <p>{f(e.followers ?? 0)} lượt theo dõi{e.followerTier ? ` · Tầng ${e.followerTier}` : ''} · Hạng nội bộ: {kol.tierName}.</p>
      <p className="text-[#7D715E]">Lượt theo dõi và Hạng nội bộ <strong>không tính vào điểm phù hợp</strong> — Shop Manager dùng trực tiếp trong Bộ lọc để chọn đúng quy mô mong muốn.</p>
    </section>}
    {view===2 && <div className="score-method">
      <div className="score-equation">
        <div><span>TOPSIS thuần (Hwang &amp; Yoon 1981)</span>
          <strong>{f(topsis)} / 100 · Đóng góp tuyến tính tham khảo: {f(c.weighted)}</strong>
        </div>
        <b>≈ {kol.matchScore} điểm</b>
      </div>
      <dl className="score-factors">
        <div><dt><button type="button" aria-expanded={expanded} className="cursor-pointer underline underline-offset-2" onClick={()=>setExpanded(!expanded)}>Ngành & nội dung {expanded?'−':'+'}</button></dt><dd>{industry>0 ? `Hồ sơ ${f(100*(1-industry))}% + doanh thu cùng ngành ${f(100*industry)}%` : 'Hồ sơ và nội dung'}
          {expanded && <div className="mt-2 grid gap-1 text-xs">
            {e.hasCategory ? <>
              <span>Chuyên môn {f(e.specialtyScore ?? 0)} · {e.semanticSimilarity == null ? 'Dùng 80% điểm chuyên môn' : 'Hồ sơ '+f(e.semanticSimilarity)+(e.specialtyScore?' · Tỷ lệ theo cấu hình':' · Chỉ dùng hồ sơ')}</span>
              <span>{e.contentSimilarity==null?'Chưa tính video':'Video '+f(e.contentSimilarity)+'/100 · Trọng số '+f((e.contentWeight ?? 0)*100)+'%'}</span>
              <span>Hồ sơ sau đối chiếu {f(e.profileScore ?? 0)} · Doanh thu cùng ngành {e.industryShare==null?'—':f(e.industryShare)+'%'}</span>
            </> : <span>Thiếu ngành, dùng mức trung tính 50</span>}
            <b>{f(scores.categoryScore ?? 0)} × {f((kol.scoringWeights?.categoryScore ?? 0)*100)}% ≈ {f(kol.contributionBreakdown?.categoryScore ?? 0)} điểm</b>
          </div>}</dd></div>
        {!cold && <>
          <div><dt>Chuyển đổi</dt><dd>{f(stats.totalOrders)} đơn / {stats.totalClicks == null ? '—' : f(stats.totalClicks)} lượt nhấp · cận dưới Beta-Binomial 95%</dd></div>
          <div><dt>Khớp giá</dt><dd>{e.targetPrice && e.averagePrice ? `Giá TB ${f(e.averagePrice)} ₫ so với ${f(e.targetPrice)} ₫ (bất đối xứng)` : 'Thiếu giá · 50 điểm'}</dd></div>
        </>}
        <div><dt>Tin cậy</dt><dd>{cold ? 'Mức trung tính 78 (chưa có đơn) + Rubric eKYC / phạt vi phạm' : 'Beta-smoothed (hoàn hàng, SLA mẫu, Rubric eKYC, vi phạm Deal)'} · {f(scores.trustAndReliabilityScore ?? 0)}/100</dd></div>
        <div><dt>Follower &amp; Hạng</dt><dd>Chỉ dùng làm bộ lọc phụ trợ, không tính vào điểm.</dd></div>
      </dl>
    </div>}
  </div>;
}
