import { CheckCircle2, Circle, TrendingUp, ArrowRight } from 'lucide-react';
import type { KolDiscoverabilityStatus } from '../../services/ai-recommendation.service';

interface KolDiscoverabilityCardProps {
  totalOrders: number;
  conversionRate: number;
  status?: KolDiscoverabilityStatus | null;
  onNavigate: (path: string) => void;
}

export function KolDiscoverabilityCard({
  totalOrders,
  conversionRate,
  status,
  onNavigate,
}: KolDiscoverabilityCardProps) {
  const effectiveOrders = Math.max(totalOrders, status?.cleanOrders ?? 0);
  const hasOrders = effectiveOrders > 0;
  const kycReady = Boolean(status?.kycApproved && (status?.channelCount ?? 0) > 0);
  const bioAndSpecialtyReady = Boolean(status?.hasBio && status?.hasSpecialty);
  const hasCompletedSample = (status?.completedSamples ?? 0) > 0;
  const hasAchievedDeal = (status?.achievedDealsCount ?? 0) > 0;

  const items = [
    {
      done: kycReady,
      label: 'Hoàn tất xác minh danh tính & liên kết kênh mạng xã hội',
      hint: kycReady
        ? `Đã xác minh danh tính với ${status?.channelCount ?? 1} kênh liên kết.`
        : 'Điều kiện bắt buộc để cửa hàng tìm thấy và gửi lời mời hợp tác cho bạn.',
      actionLabel: 'Xem hồ sơ xác minh',
      path: '/collaborator/profile?tab=kyc',
    },
    {
      done: bioAndSpecialtyReady,
      label: 'Cập nhật giới thiệu nội dung & ngành hàng thế mạnh',
      hint:
        status?.hasBio && !status?.hasSpecialty
          ? 'Bạn đã có phần giới thiệu; nên bổ sung ngành chuyên môn để cửa hàng lọc đúng sản phẩm hơn.'
          : 'Mô tả rõ phong cách đánh giá và dòng sản phẩm bạn hay làm giúp cửa hàng ghép đúng sản phẩm.',
      actionLabel: 'Cập nhật hồ sơ',
      path: '/collaborator/profile?tab=kyc',
    },
    {
      done: hasCompletedSample,
      label: 'Nhận hàng mẫu 0đ & nộp video đánh giá đúng hạn 14 ngày',
      hint: hasCompletedSample
        ? `Đã hoàn thành ${status?.completedSamples ?? 1} đợt trải nghiệm hàng mẫu.`
        : 'Video trải nghiệm giúp cửa hàng thấy rõ chất lượng nội dung thực tế trước khi ký thỏa thuận.',
      actionLabel: 'Xem hàng mẫu',
      path: '/collaborator/marketing?tab=samples',
    },
    {
      done: hasOrders,
      label: hasOrders
        ? `Duy trì đơn hàng sạch (${effectiveOrders} đơn đã ghi nhận${conversionRate > 0 ? ` · Chuyển đổi ${conversionRate.toFixed(1)}%` : ''})`
        : 'Tạo đơn hàng sạch đầu tiên qua Liên kết tiếp thị hoặc Mã ưu đãi Độc quyền',
      hint: 'Đơn giao thành công không hoàn tiền và giữ ổn định doanh thu giúp tăng thứ hạng đề xuất.',
      actionLabel: 'Lấy liên kết',
      path: '/collaborator/marketing?tab=links',
    },
    {
      done: hasAchievedDeal,
      label: 'Tham gia & đạt chỉ tiêu Thỏa thuận Độc quyền với cửa hàng',
      hint: hasAchievedDeal
        ? `Đã đạt chỉ tiêu ${status?.achievedDealsCount ?? 1} thỏa thuận độc quyền.`
        : (status?.approvedDealsCount ?? 0) > 0
          ? `Đang có ${status?.approvedDealsCount} thỏa thuận đã duyệt — hoàn thành đúng chỉ tiêu để không phát sinh cảnh báo trễ/hụt cam kết.`
          : 'Hoàn thành đúng cam kết chỉ tiêu và nộp mẫu đúng hạn giúp hồ sơ không dính cảnh báo vận hành trước cửa hàng.',
      actionLabel: 'Xem thỏa thuận',
      path: '/collaborator/marketing?tab=deals',
    },
  ];

  return (
    <section
      aria-label="Cách tăng khả năng được cửa hàng đề xuất"
      className="rounded-[10px] border border-[#EAE4D7] bg-white p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
        <div className="flex items-center gap-2.5">
          <span className="grid place-items-center w-8 h-8 rounded-[6px] border border-[#EEDFC6] bg-[#FBF5EB] text-[#8A642C] shrink-0">
            <TrendingUp className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-[#1A1612]">
              Cách tăng cơ hội được Cửa hàng mời hợp tác
            </h2>
            <p className="text-[11px] text-[#7D715E]">
              Cửa hàng tìm CTV theo 3 yếu tố: Hợp sản phẩm · Hiệu quả bán hàng · Mức giá quen (kèm cảnh báo hoàn đơn/hạn mẫu)
            </p>
          </div>
        </div>
        <span className="rounded-[6px] border border-[#EEDFC6] bg-[#FBF5EB] px-2.5 py-0.5 text-[11px] font-semibold text-[#8A642C] tabular-nums">
          {hasOrders ? `${effectiveOrders} đơn sạch` : 'CTV mới'}
        </span>
      </div>

      <ul className="space-y-2">
        {items.map((item) => (
          <li
            key={item.label}
            className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-2 rounded-[8px] border border-[#EAE4D7] bg-[#FAF8F5]/75 px-3.5 py-2.5"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              {item.done ? (
                <CheckCircle2 className="w-4 h-4 text-[#059669] mt-0.5 shrink-0" aria-hidden="true" />
              ) : (
                <Circle className="w-4 h-4 text-[#C59B58] mt-0.5 shrink-0" aria-hidden="true" />
              )}
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#1A1612]">{item.label}</p>
                <p className="text-[11px] text-[#7D715E] mt-0.5">{item.hint}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(item.path)}
              className="inline-flex items-center gap-1 shrink-0 text-[11px] font-semibold text-[#B88E4F] hover:text-[#1A1612] transition-colors mt-0.5 cursor-pointer"
            >
              {item.actionLabel}
              <ArrowRight className="w-3 h-3" aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
