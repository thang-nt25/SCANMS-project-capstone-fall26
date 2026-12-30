import { handleAvatarImageError } from '@/utils/image-fallback.utils';
import type { CampaignGoal, KolMatchResult } from '@/services/ai-recommendation.service';
import { downloadReport } from '@/utils/report-export';
import { MultiAiRadarChart } from './AiRadarChart';
import { Award, MessageSquare, Download, Gem, Medal, AlertTriangle } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { defaultAxisWeights, extractConditionWarnings, isAxisAvailable, resolveMatchBadgeLabel } from './matching-settings';

interface KolComparisonModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedKols: KolMatchResult[];
  campaignGoal?: CampaignGoal;
  onNegotiateDeal?: (kol: KolMatchResult) => void;
  onViewAnalysis?: (kol: KolMatchResult) => void;
  productTitle?: string;
}
const COLORS = ['#B88E4F', '#231D15', '#D97706'];
const number = (value?: number | null) => value == null ? '—' : value.toLocaleString('vi-VN', {maximumFractionDigits:2});
const cold = (kol: KolMatchResult) => Boolean(kol.isRisingStar);
const weights = (kol: KolMatchResult) => ({ ...defaultAxisWeights, ...kol.scoringWeights });

export function KolComparisonModal({ isOpen, onClose, selectedKols, campaignGoal, onNegotiateDeal, onViewAnalysis, productTitle }: KolComparisonModalProps) {
  const kols = selectedKols.slice(0, 3);
  if (!isOpen || !kols.length) return null;
  const score = (kol: KolMatchResult, axis: keyof KolMatchResult['scoreBreakdown']) => !isAxisAvailable(kol, axis) ? 'Chưa có dữ liệu' : weights(kol)[axis] > 0 ? `${number(kol.scoreBreakdown[axis])}/100 · ${Math.round(weights(kol)[axis] * 100)}%` : 'Không áp dụng';
  const summary = [
    { label: 'Điểm phù hợp', value: (kol: KolMatchResult) => `${number(kol.matchScore)}/100 (${resolveMatchBadgeLabel(kol, campaignGoal)})` },
    { label: 'Đơn đã ghi nhận', value: (kol: KolMatchResult) => number(kol.lifetimeStats.totalOrders) },
    { label: 'Doanh thu sạch', value: (kol: KolMatchResult) => `${number(kol.lifetimeStats.grossRevenue)} ₫` },
    { label: 'Lượt tương tác', value: (kol: KolMatchResult) => number(kol.lifetimeStats.totalClicks) },
    { label: 'Chuyển đổi', value: (kol: KolMatchResult) => !(kol.lifetimeStats.totalClicks ?? 0) || kol.lifetimeStats.conversionRate == null ? '—' : `${number(kol.lifetimeStats.conversionRate)}%` },
  ];
  const metrics = [
    { label: 'Ngành & nội dung', value: (kol: KolMatchResult) => score(kol, 'categoryScore') },
    { label: 'Hiệu suất bán hàng', value: (kol: KolMatchResult) => score(kol, 'conversionRateScore') },
    { label: 'Phân khúc giá', value: (kol: KolMatchResult) => score(kol, 'priceFitScore') },
    { label: 'Cảnh báo vận hành', value: (kol: KolMatchResult) => { const w = extractConditionWarnings(kol); return w.length ? w.join(' ') : 'Không có'; }, isWarning: true },
    { label: 'Giá bán TB (Trung bình nhân)', value: (kol: KolMatchResult) => kol.lifetimeStats.avgSellingPrice ? `${number(kol.lifetimeStats.avgSellingPrice)} ₫` : '—' },
    { label: 'Căn cứ ngành hàng', value: (kol: KolMatchResult) => kol.categoryMatchSource === 'SALES' ? 'Đơn thực tế cùng ngành' : kol.categoryMatchSource === 'PROFILE' ? 'Hồ sơ / kênh liên kết' : 'Chưa ghi nhận bằng chứng' },
    { label: 'Kênh / Người theo dõi', value: (kol: KolMatchResult) => kol.socialChannels?.length ? kol.socialChannels.map(channel => `${channel.platform} · ${number(channel.followerCount)}`).join(' / ') : '—' },
  ];
  const table = (rows: typeof metrics, withProfiles: boolean) => <div className="overflow-x-auto"><table className="kol-comparison-table w-full table-fixed text-left text-xs">
    <colgroup><col style={{ width: '28%' }}/>{kols.map(kol => <col key={kol.collaboratorId} style={{ width: `${72 / kols.length}%` }}/>)}</colgroup>
    <thead><tr className="border-b border-[#EAE4D7] bg-[#FAF8F5]"><th className="p-3 font-medium text-[#7D715E]">{withProfiles ? 'Tiêu chí' : 'Chỉ số'}</th>{kols.map((kol, index) => <th key={kol.collaboratorId} className="border-l border-[#EAE4D7] p-3 font-semibold">
      <div className="flex items-center gap-2">{withProfiles && <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-[#F3EFE6] text-[#90682F]">{kol.avatarUrl ? <img src={kol.avatarUrl} onError={handleAvatarImageError} alt="" className="size-full object-cover"/> : kol.fullName.charAt(0)}</span>}
      <div className="min-w-0"><span className="inline-block size-2 rounded-full align-middle" style={{ background: COLORS[index] }}/> <span className="break-words">{kol.fullName}</span>
        {withProfiles && <span className="mt-1 flex items-center gap-1 text-[10px] font-medium text-[#90682F]">{/DIAMOND|KIM CƯƠNG/i.test(kol.tierName) ? <Gem size={14}/> : <Medal size={14}/>} {kol.tierName}</span>}
      </div></div>
    </th>)}</tr></thead>
    <tbody>{rows.map(row => <tr key={row.label} className="border-b border-[#EAE4D7] last:border-0"><th className="p-3 font-medium text-[#655A49]">{row.label}</th>{kols.map(kol => {
      const val = row.value(kol);
      const warn = (row as any).isWarning && val !== 'Không có';
      return <td key={kol.collaboratorId} className="border-l border-[#EAE4D7] p-3 tabular-nums">{warn ? <span className="inline-flex items-start gap-1.5 text-[#92400E] font-medium"><AlertTriangle size={13} strokeWidth={2} className="mt-0.5 shrink-0 text-[#D97706]" aria-hidden="true" /><span>{val}</span></span> : val}</td>;
    })}</tr>)}</tbody>
  </table></div>;
  return <Modal isOpen={isOpen} onClose={onClose} title="So sánh CTV" subtitle={productTitle ? `Sản phẩm: ${productTitle}` : undefined} maxWidth="5xl" stickyHeader className="kol-comparison-dialog max-w-[960px]!" bodyClassName="p-4! space-y-4"
    footer={<div className="flex flex-wrap items-center justify-between gap-2">
      <button type="button" className="inline-flex h-9 items-center gap-1.5 rounded-[6px] border border-[#EAE4D7] px-3 text-xs font-medium text-[#655A49] hover:bg-[#FAF8F5]" onClick={() => downloadReport('SCANMS_KOL_Comparison.csv', [
        ['Sản phẩm', productTitle || '—'], ['Tiêu chí', ...kols.map(kol => kol.fullName)], ...[...summary, ...metrics].map(row => [row.label, ...kols.map(row.value)]), ['Lý giải đầy đủ', ...kols.map(kol => kol.aiReasoning || '—')],
      ])}><Download size={14} strokeWidth={2}/>Xuất bảng tính</button>
      {onNegotiateDeal && <div className="flex flex-wrap gap-2">{kols.map(kol => <button key={kol.collaboratorId} type="button" title={`Nhắn tin về thỏa thuận với ${kol.fullName}`} onClick={() => { onClose(); onNegotiateDeal(kol); }} className="inline-flex min-h-9 items-center gap-1.5 rounded-[6px] border border-[#EEDFC6] bg-[#FBF5EB] hover:bg-[#F3EFE6] px-3 py-1 text-xs font-semibold text-[#1A1612]"><MessageSquare size={14} strokeWidth={2}/>Nhắn {kol.fullName}</button>)}</div>}
    </div>}>
    <div className="grid items-center gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
      <MultiAiRadarChart datasets={kols.map((kol, index) => ({ name: kol.fullName, scores: kol.scoreBreakdown, color: COLORS[index], fillColor: `${COLORS[index]}25` }))} size={220}
        axisLabels={['Ngành & nội dung', 'Hiệu suất bán', 'Khớp giá']} />
      {table(summary, false)}
    </div>
    <div className="border-y border-[#EAE4D7]">{table(metrics, true)}</div>
    <section><h4 className="mb-2 text-sm font-semibold">Căn cứ đánh giá</h4><div className="grid gap-3 divide-[#EAE4D7] sm:grid-flow-col sm:auto-cols-fr sm:divide-x">
      {kols.map(kol => <div key={kol.collaboratorId} className="min-w-0 sm:px-3 first:pl-0"><strong className="text-xs">{kol.fullName}</strong>
        <p className="mt-1 text-xs leading-relaxed text-[#7D715E]">{kol.matchedCategory || kol.lifetimeStats.primaryCategory || 'Chưa ghi nhận ngành hàng'} · {cold(kol) ? 'Hồ sơ CTV mới' : `${number(kol.lifetimeStats.totalOrders)} đơn · Chuyển đổi ${number(kol.lifetimeStats.conversionRate)}%`}</p>
        {onViewAnalysis && <button type="button" className="mt-2 text-xs font-medium text-[#90682F] underline" onClick={() => { onClose(); onViewAnalysis(kol); }}>Xem phân tích ↗</button>}
      </div>)}
    </div></section>
  </Modal>;
}

/**
 * Floating Dock at bottom of screen when >= 2 KOLs are selected for comparison
 */
export function KolComparisonDock({
  selectedKols,
  onOpenCompare,
  onClear,
}: {
  selectedKols: KolMatchResult[];
  onOpenCompare: () => void;
  onClear: () => void;
}) {
  if (selectedKols.length < 1) return null;

  return (
    <div className="kol-comparison-dock fixed bottom-4 left-1/2 -translate-x-1/2 z-40 max-w-[calc(100vw-24px)] bg-white text-[#1A1612] px-4 py-2 rounded-[8px] shadow-lg border border-[#EAE4D7] flex items-center gap-3 animate-in slide-in-from-bottom-4 duration-200">
      <div className="flex items-center gap-2.5">
        <span className="w-6 h-6 rounded-[5px] bg-[#C59B58] text-[#1A1612] text-xs font-bold flex items-center justify-center tabular-nums">
          {selectedKols.length}
        </span>
        <div className="text-xs">
          <span className="whitespace-nowrap font-semibold">Đã chọn {selectedKols.length} CTV</span>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={selectedKols.length < 2}
          onClick={onOpenCompare}
          className="px-3 py-1.5 bg-[#C59B58] hover:bg-[#B88E4F] text-[#1A1612] font-semibold text-xs rounded-[6px] transition cursor-pointer flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-default whitespace-nowrap"
        >
          <Award size={14} strokeWidth={2} />
          So sánh
        </button>
        <button
          type="button"
          onClick={onClear}
          className="px-2 py-1.5 whitespace-nowrap text-xs text-[#7D715E] hover:text-[#1A1612] rounded-[6px] transition cursor-pointer"
        >
          Bỏ chọn
        </button>
      </div>
    </div>
  );
}
