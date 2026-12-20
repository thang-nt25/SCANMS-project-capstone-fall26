import { CheckCircle2, Circle, Sparkles, ArrowRight } from 'lucide-react';

interface KolDiscoverabilityCardProps {
  totalOrders: number;
  conversionRate: number;
  hasBio?: boolean;
  onNavigate: (path: string) => void;
}

export function KolDiscoverabilityCard({
  totalOrders,
  conversionRate,
  hasBio = false,
  onNavigate,
}: KolDiscoverabilityCardProps) {
  const isNewKol = totalOrders < 5;

  const items = isNewKol
    ? [
        {
          done: true,
          label: 'Hoàn tất eKYC & xác minh ảnh chụp kênh MXH',
          hint: 'Được xét duyệt Rubric 4 tiêu chí để hiện trên bảng đề xuất.',
          actionLabel: 'Xem hồ sơ',
          path: '/kol/profile',
        },
        {
          done: hasBio,
          label: 'Chọn 1–2 ngành chuyên môn & viết bio có từ khóa sản phẩm',
          hint: 'Hệ thống kết hợp tìm kiếm từ khóa (BM25) và ngữ nghĩa để ghép đúng ngành.',
          actionLabel: 'Cập nhật bio',
          path: '/kol/profile',
        },
        {
          done: false,
          label: 'Đăng ký hàng mẫu 0đ & nộp video review đúng hạn SLA 14 ngày',
          hint: 'Tăng ngay điểm Tin cậy từ mức trung tính (78) lên nhóm uy tín cao (90+).',
          actionLabel: 'Xin hàng mẫu',
          path: '/kol/samples',
        },
        {
          done: totalOrders >= 5,
          label: `Đạt đủ 5 đơn hợp lệ để mở khóa bảng Hiệu suất (hiện ${totalOrders}/5)`,
          hint: 'Khi có đủ đơn thật, hệ thống ưu tiên hiệu suất bán thay vì chỉ dựa vào hồ sơ.',
          actionLabel: 'Lấy Smart Link',
          path: '/kol/links',
        },
      ]
    : [
        {
          done: totalOrders >= 5,
          label: `Duy trì nhịp bán hàng trong 45 ngày gần nhất (${totalOrders} đơn ghi nhận)`,
          hint: 'Doanh số gần đây có trọng số cao hơn nhờ chu kỳ suy giảm theo ngành hàng.',
          actionLabel: 'Tạo link mới',
          path: '/kol/links',
        },
        {
          done: conversionRate >= 3,
          label: `Giữ tỷ lệ chuyển đổi (CR) ổn định & hạn chế click ảo (hiện ${conversionRate.toFixed(1)}%)`,
          hint: 'Điểm CR tính theo cận dưới Beta-Binomial 95%, ưu tiên hiệu suất bền vững.',
          actionLabel: 'Xem phân tích',
          path: '/kol/links',
        },
        {
          done: true,
          label: 'Không vi phạm SLA hàng mẫu 14 ngày & cam kết Exclusive Deal',
          hint: 'Trạng thái khóa mẫu hoặc cooldown Deal sẽ trực tiếp trừ điểm Tin cậy.',
          actionLabel: 'Quản lý mẫu',
          path: '/kol/samples',
        },
      ];

  return (
    <section
      aria-label="Cách tăng khả năng được cửa hàng đề xuất"
      className="rounded-2xl border border-[#EEDFC6] bg-[#FBF5EB]/70 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <span className="grid place-items-center w-8 h-8 rounded-xl bg-[#C59B58] text-white shrink-0">
            <Sparkles className="w-4 h-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-[#1A1612]">
              Cách tăng khả năng được Cửa hàng đề xuất
            </h2>
            <p className="text-[11px] text-[#7D715E]">
              {isNewKol
                ? 'Nhóm CTV mới (dưới 5 đơn) · Điểm dựa trên độ khớp nội dung & Rubric eKYC'
                : 'Nhóm CTV có hiệu suất · Điểm ưu tiên doanh số sạch, chuyển đổi & uy tín thỏa thuận'}
            </p>
          </div>
        </div>
        <span className="rounded-full border border-[#EEDFC6] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#B88E4F]">
          {isNewKol ? 'Lộ trình CTV mới' : 'Lộ trình Hiệu suất'}
        </span>
      </div>

      <ul className="space-y-2.5">
        {items.map((item) => (
          <li
            key={item.label}
            className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-2 rounded-xl border border-[#EAE4D7] bg-white px-3.5 py-2.5"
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
              className="inline-flex items-center gap-1 shrink-0 text-[11px] font-semibold text-[#B88E4F] hover:text-[#1A1612] transition-colors mt-0.5"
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
