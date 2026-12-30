import { AlertTriangle } from 'lucide-react';
import type { KolMatchResult } from '../../services/ai-recommendation.service';
import { extractConditionWarnings, followerTierLabel, isAxisAvailable } from './matching-settings';

export type Bands = readonly (readonly [number, number])[];

export const fmtScore = (n: number, digits = 1) =>
  n.toLocaleString('vi-VN', { maximumFractionDigits: digits });

const SPECIALTY_REASON: Record<string, string> = {
  EXACT: 'trùng đúng ngành sản phẩm → 100 điểm',
  RELATED: 'thuộc nhóm ngành liên quan → 80 điểm',
  PROFILE: 'chưa chọn ngành nhưng phần giới thiệu có nhắc tới ngành này → 60 điểm',
  NONE: 'chưa khớp ngành sản phẩm → 0 điểm',
};

export function ScoreExplanation({ kol, view }: { kol: KolMatchResult; view: number }) {
  const { calculation: c, evidence: e, lifetimeStats: stats, scoreBreakdown: scores } = kol;

  if (!c || !e) return <p>Hãy tính lại để xem phép tính chi tiết.</p>;
  const f = fmtScore;
  const industry = e.industryWeight ?? 0;

  const wCat = (kol.scoringWeights?.categoryScore ?? 0) * 100;
  const wConv = (kol.scoringWeights?.conversionRateScore ?? 0) * 100;
  const wPrice = (kol.scoringWeights?.priceFitScore ?? 0) * 100;

  const cCat = kol.contributionBreakdown?.categoryScore ?? 0;
  const cConv = kol.contributionBreakdown?.conversionRateScore ?? 0;
  const cPrice = kol.contributionBreakdown?.priceFitScore ?? 0;
  const round1 = (n: number) => Math.round(n * 10) / 10;

  const conditionWarnings = extractConditionWarnings(kol);
  const activeWeightTerms = [
    { label: 'Ngành', score: scores.categoryScore ?? 0, weight: wCat, contrib: cCat },
    { label: 'Hiệu suất', score: scores.conversionRateScore ?? 0, weight: wConv, contrib: cConv },
    { label: 'Khớp giá', score: scores.priceFitScore ?? 0, weight: wPrice, contrib: cPrice },
  ].filter((t) => t.weight > 0);
  const shownTerms = activeWeightTerms.length
    ? activeWeightTerms
    : [{ label: 'Ngành', score: scores.categoryScore ?? 0, weight: 100, contrib: scores.categoryScore ?? 0 }];
  const shownContribSum = shownTerms.reduce((sum, t) => sum + round1(t.contrib), 0);

  return (
    <div className="space-y-4 text-sm leading-relaxed text-[#594F41] tabular-nums [overflow-wrap:anywhere]">
      {view === 0 && (
        <div className="score-result">
          <div>
            <span>Tổng (điểm × %)</span>
            <strong>{f(c.weighted)}</strong>
          </div>
          <div>
            <span>Cảnh báo vận hành</span>
            <strong>{conditionWarnings.length > 0 ? `${conditionWarnings.length} cảnh báo` : 'Không có'}</strong>
          </div>
          <b>
            {kol.matchScore}
            <small>/100</small>
          </b>
        </div>
      )}

      {view === 1 && (
        <section className="rounded-[6px] border border-[#EAE4D7] bg-[#FAF8F5] p-3 space-y-1">
          <strong className="text-sm text-[#1A1612]">Quy mô kênh</strong>
          <p>
            {f(e.followers ?? 0, 0)} lượt theo dõi
            {e.followerTier ? ` · Nhóm ${followerTierLabel(e.followerTier)}` : ''} · Hạng nội bộ: {kol.tierName}.
          </p>
          <p className="text-[#7D715E]">
            Lượt theo dõi và hạng nội bộ chỉ dùng để cửa hàng lọc theo nhu cầu, không cộng vào điểm phù hợp.
          </p>
        </section>
      )}

      {view === 2 && (
        <div className="score-method space-y-3">
          <div className="score-equation">
            <div className="space-y-1">
              <span>Công thức tổng điểm: lấy điểm từng mục nhân với % ưu tiên rồi cộng lại</span>
              <strong className="block font-mono text-[13px] text-[#1A1612]">
                {shownTerms.map((t) => `${f(t.score)}×${f(t.weight)}%`).join(' + ')}
                {shownTerms.length > 1 ? ` = ${shownTerms.map((t) => f(t.contrib)).join(' + ')}` : ''} = {f(c.weighted)}
              </strong>
              {Math.abs(shownContribSum - c.weighted) >= 0.05 && (
                <span className="block text-[11px] font-normal text-[#7D715E]">
                  (Cộng từ giá trị gốc chưa làm tròn trước khi làm tròn 1 chữ số thập phân = {f(c.weighted)})
                </span>
              )}
            </div>
            <b>≈ {kol.matchScore} điểm</b>
          </div>

          <dl className="score-factors">
            {/* 1. NGÀNH & NỘI DUNG */}
            <div>
              <dt>1. Ngành &amp; nội dung ({f(scores.categoryScore ?? 0)}/100)</dt>
              <dd>
                <div className="grid gap-1.5 text-sm leading-relaxed">
                  {e.hasCategory ? (
                    (() => {
                      const spec = e.specialtyScore ?? 0;
                      const specShare = e.specialtyShare ?? 0.5;
                      const sim = e.semanticSimilarity;
                      const cw = e.contentWeight ?? 0;
                      const cSim = e.contentSimilarity;
                      const baseProfile =
                        e.baseProfileScore ??
                        (sim == null ? spec : spec > 0 ? specShare * spec + (1 - specShare) * sim : sim);
                      const profileAfterVideo =
                        e.profileScore ?? (cSim != null && cw > 0 ? baseProfile * (1 - cw) + cSim * cw : baseProfile);
                      const salesCat = e.industryShare ?? 0;
                      const effOrders = e.effectiveOrders ?? 0;
                      const m0 = e.smoothingOrders ?? 1;
                      const declared = kol.specialtyCategories?.length
                        ? kol.specialtyCategories.join(', ')
                        : 'Chưa khai báo ngành chuyên môn';
                      const activeSources = e.rrfActiveSources ?? (e.bm25Rank != null && e.sbertRank != null ? 2 : 1);

                      return (
                        <>
                          <div>
                            <strong>Bước 1 — Điểm chuyên môn đăng ký ({f(spec)} điểm):</strong>{' '}
                            {kol.specialtyCategories?.length ? (
                              <>CTV đăng ký <em>"{declared}"</em>, đối chiếu với ngành sản phẩm là{' '}</>
                            ) : (
                              <>CTV chưa chọn danh mục chuyên môn, đối chiếu với ngành sản phẩm là{' '}</>
                            )}
                            <strong>{SPECIALTY_REASON[e.specialtyMatch || 'NONE']}</strong>.
                          </div>

                          <div>
                            <strong>
                              Bước 2 — Điểm khớp bài viết &amp; kênh ({sim == null ? 'chưa có' : `${f(sim)} điểm`}):
                            </strong>{' '}
                            Gộp tìm kiếm từ khóa và ngữ nghĩa bài viết:
                            {sim != null && (e.bm25Rank != null || e.sbertRank != null) ? (
                              <div className="mt-1 rounded-[6px] border border-[#EAE4D7] bg-[#FAF8F5] px-3 py-2 text-[13px] space-y-0.5">
                                <div>
                                  • So khớp từ khóa:{' '}
                                  {e.bm25Rank != null
                                    ? `hạng ${e.bm25Rank}/${e.bm25PoolSize ?? '—'} CTV (độ trùng chữ ${f(e.bm25Score ?? 0)}/100)`
                                    : 'không có từ khóa trùng trực tiếp'}
                                </div>
                                <div>
                                  • So khớp ngữ nghĩa:{' '}
                                  {e.sbertRank != null
                                    ? `hạng ${e.sbertRank}/${e.sbertPoolSize ?? '—'} CTV (độ giống nghĩa ${f(e.sbertScore ?? 0)}/100)`
                                    : 'chưa bật mô hình ngữ nghĩa'}
                                </div>
                                <div className="font-mono text-[#1A1612] pt-0.5">
                                  Điểm gộp xếp hạng = [{e.bm25Rank != null ? `1/(60 + ${e.bm25Rank})` : '0'}
                                  {activeSources > 1 || e.sbertRank != null
                                    ? ` + ${e.sbertRank != null ? `1/(60 + ${e.sbertRank})` : '0'}`
                                    : ''}
                                  ] ÷ ({activeSources}/61) × 100 = <strong>{f(sim)} điểm</strong>
                                </div>
                              </div>
                            ) : null}
                          </div>

                          <div>
                            <strong>Bước 3 — Điểm Hồ sơ &amp; Video mẫu ({f(profileAfterVideo)} điểm):</strong>
                            <div className="mt-1 rounded-[6px] border border-[#EAE4D7] bg-[#FAF8F5] px-3 py-2 font-mono text-[13px] text-[#1A1612] space-y-0.5">
                              <div>
                                {sim == null
                                  ? `Chưa có điểm khớp bài viết → giữ nguyên Chuyên môn = ${f(baseProfile)} điểm`
                                  : spec > 0
                                    ? `Hồ sơ gốc = Chuyên môn ${f(spec)}×${f(specShare * 100)}% + Điểm gộp ${f(sim)}×${f((1 - specShare) * 100)}% = ${f(baseProfile)} điểm`
                                    : `Chưa khớp chuyên môn đăng ký → lấy thẳng Điểm gộp = ${f(baseProfile)} điểm`}
                              </div>
                              {cSim != null && cw > 0 ? (
                                <div>
                                  Trộn {e.contentCount ?? 1} video mẫu theo trọng số ({e.contentCount ?? 1}/({e.contentCount ?? 1}+1) = {f(cw * 100)}%):{' '}
                                  {f(baseProfile)}×{f((1 - cw) * 100)}% + {f(cSim)}×{f(cw * 100)}% ={' '}
                                  <strong>{f(profileAfterVideo)} điểm</strong>
                                </div>
                              ) : (
                                <div className="font-sans text-xs text-[#7D715E]">
                                  (Chưa có video trả mẫu đã duyệt nên giữ nguyên {f(profileAfterVideo)} điểm)
                                </div>
                              )}
                            </div>
                          </div>

                          <div>
                            <strong>
                              Bước 4 — Điều chỉnh từ lịch sử bán hàng thật (ra {f(scores.categoryScore ?? 0)} điểm):
                            </strong>
                            {industry > 0 ? (
                              <div className="mt-1 rounded-[6px] border border-[#EAE4D7] bg-[#FAF8F5] px-3 py-2 text-[13px] space-y-0.5">
                                <div className="text-xs text-[#7D715E]">
                                  Tỷ trọng tin vào lịch sử bán = đơn hiệu dụng ÷ (đơn hiệu dụng + mức trung vị hệ thống) ={' '}
                                  {f(effOrders, 2)} ÷ ({f(effOrders, 2)} + {f(m0, 1)}) ={' '}
                                  <strong>{f(industry * 100)}%</strong>; điểm bán đúng ngành đạt{' '}
                                  <strong>{f(salesCat)} điểm</strong>.
                                </div>
                                <div className="font-mono text-[#1A1612]">
                                  Điểm mục này = Hồ sơ {f(profileAfterVideo)}×{f((1 - industry) * 100)}% + Bán đúng
                                  ngành {f(salesCat)}×{f(industry * 100)}% ={' '}
                                  <strong>{f(scores.categoryScore ?? 0)} điểm</strong>
                                </div>
                              </div>
                            ) : (
                              <span>
                                {' '}
                                Chưa có đơn hàng gần đây nên lấy trọn điểm Hồ sơ ={' '}
                                <strong>{f(scores.categoryScore ?? 0)} điểm</strong>.
                              </span>
                            )}
                          </div>
                        </>
                      );
                    })()
                  ) : (
                    <span>Chưa chọn sản phẩm hoặc ngành hàng đối sánh (chỉ tính điểm 100% trên Hiệu suất bán).</span>
                  )}
                  <b className="text-[#805B27]">
                    → Đóng góp vào tổng điểm: {f(scores.categoryScore ?? 0)} × {f(wCat)}% = {f(cCat)} điểm
                  </b>
                </div>
              </dd>
            </div>

            {/* 2. HIỆU SUẤT BÁN HÀNG */}
            <div>
              <dt>2. Hiệu suất bán hàng ({isAxisAvailable(kol, 'conversionRateScore') ? `${f(scores.conversionRateScore ?? 0)}/100` : 'Chưa có dữ liệu'})</dt>
              <dd>
                <div className="grid gap-1.5 text-sm leading-relaxed">
                  {isAxisAvailable(kol, 'conversionRateScore') ? (
                    (() => {
                      const totalInt = stats.totalClicks ?? 0;
                      const linkClicks = e.linkClicks ?? totalInt;
                      const voucherSaves = e.voucherSaves ?? 0;
                      const priorPct = (e.priorRate ?? 0.5) * 100;
                      const priorClicks = e.priorClicks ?? 2;
                      const rLowPct = (e.conservativeRate ?? 0) * 100;
                      const scalePct = (e.conversionScale ?? 0.05) * 100;
                      const crScore = e.crScore ?? 0;
                      const gmvScore = e.gmvScore ?? 0;
                      const netGmv = e.netGmvDecay ?? stats.grossRevenue ?? 0;
                      const gmvScale = e.gmvScale ?? 1;
                      const effOrders = e.effectiveOrders ?? stats.totalOrders;
                      const priorLabel =
                        e.priorSource === 'DATA_DRIVEN'
                          ? `ước lượng từ dữ liệu hệ thống (${f(priorPct, 2)}%, ${f(priorClicks, 0)} mẫu đối chiếu)`
                          : 'mức nền cân bằng do hệ thống chưa đủ 30 lượt tương tác';
                      return (
                        <>
                          <div>
                            <strong>Phần A — Tỷ lệ chuyển đổi chắc chắn ({f(crScore)}/100):</strong>{' '}
                            {totalInt > 0 ? (
                              <>
                                Có <strong>{f(stats.totalOrders, 0)}</strong> đơn /{' '}
                                <strong>{f(totalInt, 0)}</strong> tương tác ({f(linkClicks, 0)} lượt nhấp +{' '}
                                {f(voucherSaves, 0)} lưu mã) = <strong>{f(stats.conversionRate ?? 0)}%</strong>. Kết hợp
                                mặt bằng {priorLabel}, lấy cận dưới tin cậy 95% được{' '}
                                <strong>{f(rLowPct, 2)}%</strong>
                                {e.conversionMarginOfError != null ? ` (±${f(e.conversionMarginOfError)}%)` : ''}.
                                <div className="mt-1 rounded-[6px] border border-[#EAE4D7] bg-[#FAF8F5] px-3 py-1.5 font-mono text-[13px] text-[#1A1612]">
                                  100 × (1 − e^(−{f(rLowPct, 2)}% ÷ {f(scalePct, 2)}%)) = <strong>{f(crScore)} điểm</strong>
                                </div>
                              </>
                            ) : (
                              <span>Chưa có lượt nhấp/lưu mã hợp lệ → phần tỷ lệ chuyển đổi = <strong>0,0 điểm</strong>.</span>
                            )}
                          </div>
                          <div>
                            <strong>Phần B — Quy mô doanh thu sạch ({f(gmvScore)}/100):</strong>{' '}
                            Doanh thu sạch sau suy giảm thời gian đạt <strong>{f(netGmv, 0)} ₫</strong> (mức trung vị tham
                            chiếu <strong>{f(gmvScale, 0)} ₫</strong>), nhân hệ số tin cậy đơn{' '}
                            <span className="font-mono">{f(effOrders, 2)} ÷ ({f(effOrders, 2)} + 1)</span>:
                            <div className="mt-1 rounded-[6px] border border-[#EAE4D7] bg-[#FAF8F5] px-3 py-1.5 font-mono text-[13px] text-[#1A1612]">
                              100 × {f(netGmv, 0)} ÷ ({f(netGmv, 0)} + {f(gmvScale, 0)}) × ({f(effOrders, 2)} ÷ {f(effOrders + 1, 2)}) ={' '}
                              <strong>{f(gmvScore)} điểm</strong>
                            </div>
                          </div>
                          <div className="font-mono text-[13px] text-[#1A1612]">
                            {totalInt > 0 ? (
                              <>
                                Tổng trục Hiệu suất = ({f(crScore)} + {f(gmvScore)}) ÷ 2 ={' '}
                                <strong>{f(scores.conversionRateScore ?? 0)} điểm</strong>
                              </>
                            ) : (
                              <>
                                Đơn qua mã nhập trực tiếp (0 lượt nhấp) → dùng điểm Doanh thu sạch ={' '}
                                <strong>{f(scores.conversionRateScore ?? 0)} điểm</strong>
                              </>
                            )}
                          </div>
                        </>
                      );
                    })()
                  ) : (
                    <span>
                      CTV chưa có đơn hàng thành công nào (0 đơn{stats.totalClicks ? ` trong ${f(stats.totalClicks, 0)} lượt tương tác` : ''}) → chưa có dữ liệu đo Hiệu suất bán (không chấm điểm ảo từ lượt nhấp).
                    </span>
                  )}
                  <b className="text-[#805B27]">
                    → Đóng góp vào tổng điểm: {f(scores.conversionRateScore ?? 0)} × {f(wConv)}% = {f(cConv)} điểm
                  </b>
                </div>
              </dd>
            </div>

            {/* 3. KHỚP GIÁ */}
            <div>
              <dt>3. Khớp giá ({isAxisAvailable(kol, 'priceFitScore') ? `${f(scores.priceFitScore ?? 0)}/100` : 'Chưa có dữ liệu'})</dt>
              <dd>
                <div className="grid gap-1.5 text-sm leading-relaxed">
                  {isAxisAvailable(kol, 'priceFitScore') && e.targetPrice && e.averagePrice ? (
                    (() => {
                      const ratio = e.targetPrice / e.averagePrice;
                      const diffPct = Math.round((ratio - 1) * 100);
                      const lnVal = Math.log(ratio);
                      const sigma = e.priceSigma ?? 0.7;
                      return (
                        <>
                          <div>
                            <strong>Bước 1 — Tỷ lệ lệch tầm giá:</strong> Sản phẩm giá{' '}
                            <strong>{f(e.targetPrice, 0)} ₫</strong>, giá bán đại diện (Geometric Mean) của CTV là{' '}
                            <strong>{f(e.averagePrice, 0)} ₫</strong> → tỷ lệ{' '}
                            <span className="font-mono text-[#1A1612]">
                              <strong>{f(ratio, 2)}×</strong>
                            </span>{' '}
                            ({diffPct === 0 ? 'ngang tầm giá' : diffPct > 0 ? `đắt hơn ${diffPct}%` : `rẻ hơn ${Math.abs(diffPct)}%`};{' '}
                            <span className="font-mono">ln({f(ratio, 2)}) = {f(lnVal, 4)}</span>).
                          </div>
                          <div>
                            <strong>Bước 2 — Hàm Gaussian Weber–Fechner</strong> (độ rộng ngành σ ={' '}
                            <strong>{f(sigma, 2)}</strong>):
                            <div className="mt-1 rounded-md border border-[#EAE4D7] bg-[#FAF8F5] px-3 py-2 font-mono text-[13px] text-[#1A1612]">
                              100 × e^(−({f(lnVal, 4)})² ÷ (2 × {f(sigma, 2)}²)) ={' '}
                              <strong>{f(scores.priceFitScore ?? 0)} điểm</strong>
                            </div>
                          </div>
                        </>
                      );
                    })()
                  ) : (
                    <span>
                      {!e.targetPrice
                        ? 'Chưa chọn sản phẩm đối sánh để so khớp mức giá → không tính trục Khớp giá.'
                        : 'CTV chưa có đơn hàng thành công nên chưa xác định được tầm giá khách quen → chấm 0,0 điểm.'}
                    </span>
                  )}
                  <b className="text-[#805B27]">
                    → Đóng góp vào tổng điểm: {f(scores.priceFitScore ?? 0)} × {f(wPrice)}% = {f(cPrice)} điểm
                  </b>
                </div>
              </dd>
            </div>

            {/* 4. CẢNH BÁO VẬN HÀNH & RỦI RO (KHÔNG TÍNH ĐIỂM) */}
            <div>
              <dt>4. Cảnh báo vận hành &amp; rủi ro (chỉ hiển thị cảnh báo, không tính điểm)</dt>
              <dd>
                <div className="grid gap-1.5 text-sm leading-relaxed">
                  <span>
                    Hệ thống không cộng hay trừ điểm Độ tin cậy ảo. Đơn hoàn trả đã bị loại khỏi doanh thu/đơn hợp lệ, lượt nhấp bất thường đã bị lọc khỏi tỷ lệ chuyển đổi, và mọi vi phạm (hoàn hàng, trễ hạn nộp mẫu 14 ngày, chưa đạt chỉ tiêu thỏa thuận, lưu lượng bất thường) được hiển thị thành dòng cảnh báo rõ ràng để chủ cửa hàng tự quyết định.
                  </span>
                  {conditionWarnings.length > 0 ? (
                    <ul className="mt-1.5 space-y-1.5 rounded-[6px] border border-[#F2DFBE] border-l-[3px] border-l-[#D97706] bg-[#FFFDF7] px-3 py-2 text-[12px] font-medium text-[#92400E]">
                      {conditionWarnings.map((warn) => (
                        <li key={warn} className="flex items-start gap-2">
                          <AlertTriangle size={13} strokeWidth={2} className="mt-[2px] shrink-0 text-[#D97706]" aria-hidden="true" />
                          <span>{warn}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <span className="text-[#7D715E]">Chưa ghi nhận cảnh báo hoàn đơn, trễ mẫu hay hụt chỉ tiêu nào.</span>
                  )}
                </div>
              </dd>
            </div>

            <div>
              <dt>Người theo dõi &amp; Hạng</dt>
              <dd>Chỉ dùng làm bộ lọc để cửa hàng chọn quy mô kênh, không cộng vào điểm phù hợp.</dd>
            </div>
          </dl>
        </div>
      )}
    </div>
  );
}
