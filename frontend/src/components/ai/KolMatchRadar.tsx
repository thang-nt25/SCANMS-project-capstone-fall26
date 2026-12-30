import type { ScoreBreakdown } from '../../services/ai-recommendation.service';

/** Scores are ranking signals (0–100), never an estimated probability of a sale. */
export function KolMatchRadar({ scores }: { scores: ScoreBreakdown }) {
  const values = [
    scores.categoryScore,
    scores.conversionRateScore,
    scores.priceFitScore,
  ].map(value => Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0);
  const axes = [[120, 35], [193.6, 162.5], [46.4, 162.5]];
  const points = values.map((v, i) => `${120 + (axes[i][0] - 120) * v / 100},${120 + (axes[i][1] - 120) * v / 100}`).join(' ');
  return <svg viewBox="0 0 240 220" className="mx-auto w-full max-w-[240px]" role="img" aria-label={`Điểm 3 trục: ngành hàng ${values[0]}, hiệu suất bán ${values[1]}, khớp giá ${values[2]}`}>
    {[.25, .5, .75, 1].map(scale => <polygon key={scale} points={axes.map(([x, y]) => `${120 + (x - 120) * scale},${120 + (y - 120) * scale}`).join(' ')} fill="none" stroke="#EAE4D7" />)}
    {axes.map(([x, y]) => <line key={`${x}-${y}`} x1="120" y1="120" x2={x} y2={y} stroke="#EAE4D7" />)}
    <polygon points={points} fill="#C59B58" fillOpacity=".2" stroke="#B88E4F" strokeWidth="2" />
    <g fill="#7D715E" fontSize="10" textAnchor="middle"><text x="120" y="20">Ngành hàng</text><text x="206" y="180">Hiệu suất</text><text x="34" y="180">Khớp giá</text></g>
  </svg>;
}
