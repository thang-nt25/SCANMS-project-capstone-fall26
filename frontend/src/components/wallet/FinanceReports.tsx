import { allPages, localDate, useFinanceExport, type ReportRange, type ExportSlot } from './finance-export';
import { escrowDealStatus, escrowSettlementStatus, escrowStandardStatus } from '../../utils/escrow-status';
import { ReceiptText, RotateCcw } from 'lucide-react';
import { escrowAmounts, escrowMoney, escrowNumber, escrowStandardDisplayAmount } from '../../utils/escrow-amounts';
import './escrow-finance.css';
import './executive-finance-report.css';
import { useEffect, useRef, useState } from "react";
import api from "../../services/api";
import { Modal } from "../ui/Modal";
import { Select } from '../ui/Select';
import { VietnamMonthPicker } from "../ui/VietnamMonthPicker";
import { ArrowLeftRight, Minus, Clock3, ShieldAlert, Hourglass, Handshake, ArrowRight, Copy, Info, Check, Search, Wallet, ShoppingCart, Calculator } from "lucide-react";
import { returnStatusLabel } from '../../utils/return-status.utils';
import { DealKpiProgress } from '../affiliate/DealKpiProgress';
import { EscrowMovements } from './EscrowMovements';
import { prefetchEscrowMovements } from '../../services/escrow-movements.service';
import { cachedEscrowReport, loadEscrowReport } from '../../services/escrow-report.service';
import { EscrowProductRow } from './EscrowProductRow';
import type { ReturnStatus } from '../../services/return.service';

function unwrap<T>(response: unknown): T {
  const body = response as { data?: { data?: T } | T };
  const data = body?.data ?? body;
  return ((data as { data?: T })?.data ?? data) as T;
}
const money = (value: string | number) =>
  `${Number(value).toLocaleString("vi-VN")} ₫`;
const panel = "rounded-2xl border border-[#EAE4D7] bg-white p-5 text-[#1A1612]";
const button =
  "rounded-lg border border-[#EAE4D7] px-3 py-2 text-sm hover:bg-[#FBF5EB] disabled:opacity-50";

interface StorePnl {
  unrecognizedCommissions?: string;
  netRevenue: string;
  commissions: string;
  monthlyBonuses: string;
  sampleShipping: string;
  knownMarketingExpense: string;
  cogs?: string | null;
  sampleProductCost?: string | null;
  contributionProfit?: string | null;
}
export function StoreFinanceReport({ storeId }: { storeId: string }) {
  const [data, setData] = useState<StorePnl | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api
      .get(`/stores/${storeId}/pnl-report`, {
        headers: { "x-skip-cache": "true" },
      })
      .then((response) => {
        if (active) setData(unwrap<StorePnl>(response));
      })
      .catch(() => {
        if (active) setError("Không tải được báo cáo chi phí tiếp thị.");
      });
    return () => {
      active = false;
    };
  }, [storeId]);
  return (
    <section className={panel}>
      <h2 className="font-semibold text-lg">
        Doanh thu và chi phí tiếp thị lũy kế
      </h2>
      {error && (
        <p role="alert" className="text-[#DC2626]">
          {error}
        </p>
      )}
      {data ? (
        <>
          <dl className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 my-4">
            {Object.entries({
              "Doanh thu hàng hóa sau hoàn trả": data.netRevenue,
              "Thu nhập KOL phát sinh": data.commissions,
              "Hoa hồng đơn chưa hoàn tất (ngoài tỷ lệ)": data.unrecognizedCommissions,
              "Thưởng tháng đã cộng ví": data.monthlyBonuses,
              "Vận chuyển mẫu thử": data.sampleShipping,
              "Chi phí tiếp thị đã ghi nhận": data.knownMarketingExpense,
              "Giá vốn": data.cogs,
              "Giá vốn mẫu thử": data.sampleProductCost,
              "Lợi nhuận đóng góp": data.contributionProfit,
            }).map(([label, value]) => (
              <div key={label}>
                <dt className="text-sm text-[#7D715E]">{label}</dt>
                <dd className="text-lg font-semibold tabular-nums">
                  {value == null ? "Chưa đủ dữ liệu" : money(value)}
                </dd>
              </div>
            ))}
          </dl>
          {data.contributionProfit == null && (
            <p className="text-xs text-[#7D715E]">
              Kế toán cần bổ sung chi phí thực tế của các đơn hàng và mẫu thử
              còn thiếu để hoàn tất báo cáo lợi nhuận.
            </p>
          )}
        </>
      ) : (
        !error && <p role="status">Đang tải báo cáo…</p>
      )}
    </section>
  );
}

interface Executive {
  yearMonth?: string | null;
  sandboxNetPaid?: string;
  sandboxTaxWithheld?: string;
  unrecognizedCommissions?: string;
  asOf: string;
  gmv: string;
  netRevenue: string;
  ordersCount: number;
  affiliateExpense: string;
  affiliateExpenseRatio: string | null;
  escrowPending: string;
  availableEarnings: string;
  grossPaid: string;
  netPaid: string;
  taxWithheld: string;
  operatingFeeRevenue?: string;
  holdDays: number;
}
const executiveSummaryCache = new Map<string, Executive>();
const financeFooterButton = "min-h-9 rounded-lg border border-[#EAE4D7] bg-white px-3 text-xs font-semibold text-[#715126] hover:bg-[#FBF5EB] focus-visible:outline-2 focus-visible:outline-[#B88E4F]";

interface MetricDefinition {
  title: string;
  badge: string;
  meaning: string;
  formula?: string;
  impact: string;
}

const METRIC_DEFINITIONS = {
  gmv: {
    title: "GMV đơn đã hoàn tất",
    badge: "Doanh số gộp",
    meaning: "Tổng giá trị hàng hóa ghi nhận trên toàn bộ các đơn hàng đã giao thành công trong kỳ (trước khi trừ chiết khấu mã Voucher KOL và các đơn đổi trả).",
    formula: "GMV = Tổng (Số lượng × Đơn giá bán lẻ niêm yết)",
    impact: "Đo lường tổng quy mô dòng tiền giao dịch phát sinh qua mạng lưới tiếp thị liên kết.",
  },
  netRevenue: {
    title: "Doanh thu sau hoàn trả",
    badge: "Doanh thu ròng",
    meaning: "Doanh thu thực thu ròng của doanh nghiệp sau khi đã trừ chiết khấu mã Voucher KOL và các đơn khách hàng trả hàng hoàn tiền trong hạn 14 ngày (không bao gồm phí vận chuyển GHN).",
    formula: "Doanh thu ròng = GMV - Chiết khấu Voucher Deal KOL - Giá trị đơn hoàn trả",
    impact: "Cơ sở cốt lõi để tính toán thù lao chuẩn xác và bảo vệ Giá sàn (floorPrice) của nhãn hàng.",
  },
  affiliateExpense: {
    title: "Chi phí thu nhập tiếp thị",
    badge: "Nghĩa vụ thù lao",
    meaning: "Tổng số tiền thù lao (10% Gốc + Thưởng Bậc + Thưởng KPI Deal) đã phát sinh và ghi nhận cho đội ngũ đối tác tiếp thị trên các đơn hàng thành công trong kỳ.",
    formula: "Chi phí thù lao = Thù lao đơn thành công + Thưởng KPI Deal + Thưởng mốc tháng - Thu hồi Clawback",
    impact: "Chi phí bán hàng trực tiếp của doanh nghiệp chi trả cho đội ngũ CTV / KOL.",
  },
  unrecognizedCommissions: {
    title: "Hoa hồng chưa ghi nhận",
    badge: "Đơn đang xử lý",
    meaning: "Thù lao đã tạo trong kỳ của các đơn chưa ở trạng thái hoàn tất.",
    formula: "Tổng thù lao chưa bị thu hồi của các đơn chưa hoàn tất",
    impact: "Chỉ số dự phóng nghĩa vụ thù lao tiềm năng sẽ phát sinh trong tương lai gần.",
  },
  escrowPending: {
    title: "Bảo chứng hiện tại (Escrow 14 ngày)",
    badge: "Tạm giữ đối soát",
    meaning: "Khoản tiền thù lao đang bị tạm giữ trong vòng 14 ngày kể từ lúc khách nhận hàng thành công, dùng để đối soát đổi trả và bảo vệ doanh nghiệp.",
    formula: "Tổng thù lao đơn hàng đã giao thành công nhưng chưa qua hết mốc 14 ngày khiếu nại đổi trả",
    impact: "Sau đúng 14 ngày nếu đơn hàng sạch không đổi trả hoàn tiền, hệ thống tự động giải ngân sang Ví khả dụng.",
  },
  availableEarnings: {
    title: "Khả dụng hiện tại",
    badge: "Ví đối tác được rút",
    meaning: "Tổng số dư thù lao sạch hiện tại trong ví của toàn bộ KOL đã qua mốc 14 ngày an toàn, các đối tác có quyền tạo lệnh rút bất kỳ lúc nào.",
    formula: "Tiền bảo chứng đã qua 14 ngày + Thưởng KPI đã đạt - Tiền đã rút",
    impact: "Nghĩa vụ công nợ thanh toán ngắn hạn tức thời của doanh nghiệp đối với đối tác.",
  },
  netPaid: {
    title: "Tổng chi trả trong tháng",
    badge: "Thực chi chuyển khoản",
    meaning: "Tổng tiền sau phí trên các lệnh chi trả đã hoàn tất trong kỳ, lấy từ dữ liệu từng lệnh.",
    formula: "Thực chuyển = Tổng tiền gốc − Tổng phí vận hành đã thu",
    impact: "Dòng tiền mặt thực tế đã xuất khỏi tài khoản ngân quỹ của công ty.",
  },
  taxWithheld: {
    title: "Doanh thu phí vận hành trong tháng",
    badge: "Phí vận hành hệ thống",
    meaning: "Tổng phí vận hành đã thu trên các lệnh rút tiền hoàn tất trong kỳ.",
    formula: "Doanh thu phí = Tổng phí lưu trên các lệnh chi trả thực tế đã hoàn tất",
    impact: "Doanh thu phí vận hành hệ thống từ các khoản chi trả đã hoàn tất.",
  },
  sandboxNetPaid: {
    title: "Chi trả thử nghiệm trong tháng",
    badge: "Đối soát thử nghiệm",
    meaning: "Số tiền giải ngân mô phỏng trong môi trường thử nghiệm kiểm thử, không phát sinh dòng tiền thật ngoài đời thực.",
    impact: "Phục vụ công tác kiểm thử tính năng và đối soát nghiệp vụ.",
  },
  sandboxTaxWithheld: {
    title: "Phí đối soát thử nghiệm",
    badge: "Đối soát thử nghiệm",
    meaning: "Số tiền phí mô phỏng trong môi trường thử nghiệm kiểm thử.",
    impact: "Dữ liệu mô phỏng đối soát kế toán.",
  },
  affiliateExpenseRatio: {
    title: "Chi phí tiếp thị / doanh thu",
    badge: "Tỷ lệ kiểm soát",
    meaning: "Tỷ số chi phí tiếp thị trên doanh thu thuần của doanh nghiệp trong kỳ. Đây là chỉ số then chốt đo lường hiệu quả chiến dịch.",
    formula: "Tỷ lệ = (Chi phí thù lao tiếp thị ÷ Doanh thu sau hoàn trả) × 100%",
    impact: "Cho biết chi phí tiếp thị chiếm bao nhiêu phần trăm doanh thu ròng trong kỳ.",
  },
} satisfies Record<string, MetricDefinition>;

export function ExecutiveFinanceReport({ renderHeader }: { renderHeader?: (controls: React.ReactNode) => React.ReactNode } = {}) {
  const currentMonth = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const [data, setData] = useState<Executive | null>(() => executiveSummaryCache.get(currentMonth) ?? null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!data);
  const [selectedMetric, setSelectedMetric] = useState<MetricDefinition | null>(null);
  const [openSection, setOpenSection] = useState<"method" | null>(null);
  const currentYear = Number(currentMonth.slice(0, 4));

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = unwrap<Executive>(
          await api.get("/analytics/executive-summary", { params: { yearMonth: month } }),
        );
        if (!active) return;
        executiveSummaryCache.set(month, response);
        setData(response);
      } catch {
        if (!active) return;
        setData(null);
        setError("Không tải được báo cáo tài chính.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => { active = false; };
  }, [month]);

  function changeMonth(nextMonth: string) {
    if (nextMonth === month) return;
    setError("");
    const cached = executiveSummaryCache.get(nextMonth);
    setData(cached ?? null);
    setLoading(!cached);
    setMonth(nextMonth);
  }

  function renderMetric(
    key: keyof typeof METRIC_DEFINITIONS,
    label: string,
    value: string | null | undefined,
  ) {
    return (
      <div key={key} data-metric={key} className="finance-metric flex min-h-[88px] min-w-0 flex-col justify-center gap-2 px-4 py-3 @min-[1000px]/executive-finance:px-5">
        <dt className="flex items-start justify-between gap-2 text-[13px] font-medium leading-5 text-muted">
          <span className="min-w-0">{label}</span>
          <button
            type="button"
            onClick={() => setSelectedMetric(METRIC_DEFINITIONS[key])}
            aria-label={`Xem định nghĩa ${label}`}
            className="grid size-6 shrink-0 cursor-pointer place-items-center rounded-full text-[#7D715E] hover:bg-[#FBF5EB] hover:text-[#8C6226] focus-visible:outline-2 focus-visible:outline-[#B88E4F]"
          >
            <Info size={15} aria-hidden="true" />
          </button>
        </dt>
        <dd className={`m-0 text-[22px] leading-tight font-bold tabular-nums [overflow-wrap:anywhere] @min-[1000px]/executive-finance:text-2xl ${key === "netRevenue" ? "text-[#8C6226]" : "text-ink"}`}>
          {value ?? <span className="text-sm font-medium text-[#7D715E]">Chưa có dữ liệu</span>}
        </dd>
      </div>
    );
  }

  const formatAmount = (value: string | undefined) => value == null ? null : money(value);
  const period = data?.yearMonth
    ? `Kỳ ${data.yearMonth.slice(5)}/${data.yearMonth.slice(0, 4)}`
    : "Toàn thời gian";
  const updatedAt = data ? new Date(data.asOf) : null;

  const available = Number(data?.availableEarnings ?? 0);
  const held = Number(data?.escrowPending ?? 0);
  const walletTotal = available + held;
  const methodButton = (
    <button type="button" aria-haspopup="dialog" className={financeFooterButton}
      disabled={!data} onClick={() => setOpenSection("method")}>
      <Calculator size={15} aria-hidden="true" /> Cách tính
    </button>
  );

  const monthPicker = (
    <VietnamMonthPicker
      value={month}
      min={`${currentYear - 5}-01`}
      max={`${currentYear + 5}-12`}
      label="Kỳ báo cáo"
      compact
      onChange={changeMonth}
    />
  );

  const controls = <div className="finance-controls">{monthPicker}{methodButton}</div>;

  return (
    <section className="executive-finance-report w-full min-w-0 overflow-hidden rounded-2xl border border-[#EAE4D7] bg-white text-[#1A1612]" aria-label="Báo cáo tài chính" aria-busy={loading}>
      {renderHeader ? renderHeader(controls) : (
        <div className="executive-report-toolbar flex flex-wrap items-center justify-between">
          <span className="text-sm font-semibold text-ink">Báo cáo tài chính</span>
          {controls}
        </div>
      )}

      {error && <p role="alert" className="m-0 px-4 pb-3 text-xs font-medium text-[#DC2626]">{error}</p>}
      {loading && !data && <p role="status" className="m-0 px-4 pb-3 text-xs text-[#7D715E]">Đang tải báo cáo…</p>}

      {data && (
        <>
          <div className="finance-overview @container/executive-finance grid gap-3">
            <div className="finance-statement">
              <section className="finance-period" aria-label={period}>
                <h3>Doanh thu và tiếp thị</h3>
                <dl>
                  {renderMetric("gmv", "GMV đơn hoàn tất", money(data.gmv))}
                  {renderMetric("netRevenue", "Doanh thu sau hoàn trả", money(data.netRevenue))}
                  {renderMetric("affiliateExpense", "Chi phí tiếp thị", money(data.affiliateExpense))}
                  {renderMetric("affiliateExpenseRatio", "Tỷ lệ chi phí tiếp thị", data.affiliateExpenseRatio == null ? null : `${Number(data.affiliateExpenseRatio).toLocaleString("vi-VN", { maximumFractionDigits: 2 })}%`)}
                </dl>
                <h3>Thù lao và phí</h3>
                <dl>
                  {renderMetric("unrecognizedCommissions", "Thù lao chưa ghi nhận", formatAmount(data.unrecognizedCommissions))}
                  {renderMetric("netPaid", "Chi trả sau phí", money(data.netPaid))}
                  {renderMetric("taxWithheld", "Doanh thu phí vận hành", money(data.operatingFeeRevenue ?? data.taxWithheld))}
                </dl>
              </section>
              <section className="finance-wallet" aria-labelledby="finance-current-balances">
                <header>
                  <h3 id="finance-current-balances"><Wallet size={21} aria-hidden="true" />Ví KOL</h3>
                  <span>Hiện tại</span>
                </header>
                <div className="finance-wallet-total">
                  Khả dụng và đang giữ
                  <strong>{money(walletTotal)}</strong>
                </div>
                {walletTotal > 0 && available >= 0 && held >= 0 && (
                  <div className="finance-wallet-bar" aria-hidden="true">
                    <div style={{ width: `${available / walletTotal * 100}%` }} />
                  </div>
                )}
                <dl>
                  {renderMetric("availableEarnings", "Khả dụng", money(data.availableEarnings))}
                  {renderMetric("escrowPending", `Đang giữ · ${data.holdDays} ngày`, money(data.escrowPending))}
                </dl>
                <p><Info size={15} aria-hidden="true" />Số dư toàn hệ thống tại thời điểm cập nhật.</p>
              </section>
            </div>
            <div className="executive-report-footer flex flex-wrap items-center justify-between gap-x-5 gap-y-2.5 bg-canvas px-4 py-2.5 @min-[1000px]/executive-finance:px-5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="m-0 flex items-center gap-2 text-xs font-medium text-muted">
                  <ShoppingCart size={16} aria-hidden="true" />
                  <strong className="tabular-nums text-ink">{data.ordersCount.toLocaleString("vi-VN")} đơn</strong>
                </p>
                {updatedAt && Number.isFinite(updatedAt.getTime()) && (
                  <span className="text-[11px] text-muted @min-[800px]/executive-finance:border-l @min-[800px]/executive-finance:border-line @min-[800px]/executive-finance:pl-3">
                    Cập nhật <time dateTime={updatedAt.toISOString()}>{updatedAt.toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</time> · Giờ Việt Nam
                  </span>
                )}
              </div>
            </div>
          </div>
          {openSection === "method" && (
            <Modal isOpen title="Cách tính báo cáo" stickyHeader maxWidth="3xl" className="max-w-[720px]" bodyClassName="p-0 sm:p-0" onClose={() => setOpenSection(null)}
              footer={<div className="flex items-center justify-between gap-3"><span className="text-xs text-[#7D715E]">Giờ Việt Nam · UTC+7</span><button type="button" className="h-[42px] rounded-lg bg-[#C59B58] px-5 text-sm font-semibold text-[#231D15] hover:bg-[#B88E4F]" onClick={() => setOpenSection(null)}>Đã hiểu</button></div>}>
              <dl className="m-0 grid grid-cols-1 sm:grid-cols-2">
                {[
                  ['Doanh thu', 'Đơn hoàn tất trong kỳ. Trừ giảm giá và tiền hàng đã hoàn; không gồm phí giao hàng.'],
                  ['Chi phí tiếp thị', 'Thù lao và thưởng đã ghi nhận, sau điều chỉnh thu hồi. Tỷ lệ = Chi phí ÷ Doanh thu sau hoàn trả × 100%.'],
                  ['Số dư ví', `Số dư khả dụng và tiền đang giữ tại lần cập nhật, không giới hạn theo kỳ. Hết ${data.holdDays} ngày trả hàng mới xét đối soát; phần chênh lệch Deal còn phụ thuộc KPI và điều kiện giải ngân.`],
                  ['Chi trả & phí vận hành', 'Tiền thực nhận và phí vận hành từ các lệnh chi trả hoàn tất. Giao dịch thử nghiệm được theo dõi riêng.'],
                ].map(([label, description], index) => (
                  <div key={label} className={`min-w-0 p-5 ${index > 0 ? 'border-t border-[#EAE4D7]' : ''} ${index === 1 ? 'sm:border-t-0 sm:border-l' : index === 3 ? 'sm:border-l' : ''}`}>
                    <dt className="text-sm font-semibold text-[#1A1612]">{label}</dt>
                    <dd className="m-0 mt-2 text-[13px] leading-[1.6] text-[#7D715E]">{description}</dd>
                  </div>
                ))}
              </dl>
            </Modal>
          )}
        </>
      )}


      {/* Metric Detail Info Modal */}
      {selectedMetric && (
        <Modal
          isOpen
          title={`Chi tiết: ${selectedMetric.title}`}
          onClose={() => setSelectedMetric(null)}
        >
          <div className="space-y-3.5 text-xs text-[#1A1612]">
            <div className="flex items-center justify-between p-3 rounded-xl bg-[#FAF8F5] border border-[#EAE4D7]">
              <div>
                <span className="text-[10px] text-[#7D715E] uppercase tracking-wider block font-semibold">
                  Chỉ số tài chính
                </span>
                <strong className="text-sm font-bold text-[#1A1612]">{selectedMetric.title}</strong>
              </div>
              <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[#FBF5EB] text-[#B88E4F] border border-[#EEDFC6]">
                {selectedMetric.badge}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-white border border-[#EAE4D7] space-y-1">
              <span className="text-[10px] font-bold text-[#7D715E] uppercase tracking-wider block">
                Bản chất dòng tiền:
              </span>
              <p className="text-xs text-[#1A1612] leading-relaxed">{selectedMetric.meaning}</p>
            </div>

            {selectedMetric.formula && (
              <div className="p-3 rounded-xl bg-[#FBF5EB] border border-[#EEDFC6] space-y-1">
                <span className="text-[10px] font-bold text-[#8F682E] uppercase tracking-wider block">
                  Công thức xác định:
                </span>
                <p className="font-mono text-xs text-[#1A1612] bg-white p-2 rounded-lg border border-[#EEDFC6]">
                  {selectedMetric.formula}
                </p>
              </div>
            )}

            <div className="p-3 rounded-xl bg-white border border-[#EAE4D7] space-y-1">
              <span className="text-[10px] font-bold text-[#7D715E] uppercase tracking-wider block">
                Ý nghĩa quản trị & Dòng tiền:
              </span>
              <p className="text-xs text-[#7D715E] leading-relaxed">{selectedMetric.impact}</p>
            </div>

            <div className="flex justify-end pt-2 border-t border-[#EAE4D7]">
              <button
                type="button"
                onClick={() => setSelectedMetric(null)}
                className="px-4 py-1.5 rounded-lg bg-[#C59B58] text-white font-bold text-xs hover:bg-[#B88E4F] transition cursor-pointer"
              >
                Đã hiểu
              </button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}

export interface Escrow {
  summary?: { pendingStandardAmount: string; pendingDealAmount: string; waitingCount: number; reviewCount: number; stores: { id: string; name: string }[] };
  total: number;
  page: number;
  limit: number;
  holdDays: number;
  pendingAmount: string;
  items: Array<{
    id: string;
    commissionAmount: string;
    pendingStandardAmount?: string;
    pendingDealAmount?: string;
    status?: string;
    dealProposalId?: string | null;
    baseCommissionRate?: string | null;
    dealBonusRate?: string | null;
    dealBonusStatus?: string | null;
    baseCommissionAmount?: string | null;
    dealBonusAmount?: string | null;
    availableAt: string;
    order: {
      id: string;
      externalOrderSn: string;
      status: string;
      finalAmount?: string;
      deliveredAt?: string | null;
      createdAt?: string | null;
      completedAt?: string | null;
      clickedAt?: string | null;
      shopConfirmedAt?: string | null;
      handedToShippingAt?: string | null;
      referralLink?: { createdAt: string; shortCode: string } | null;
      attributedCollaborator?: { fullName: string; avatarUrl?: string | null } | null;
      hasReturnHistory?: boolean;
      orderItems?: { quantity: number; unitPrice: string; appliedCommissionRate: string | null; incomeState?: string; refundedQuantity?: number; remainingQuantity?: number; returnId?: string | null; product: { title: string; imageUrl?: string | null }; variant?: { name: string } | null }[];
      store: { name: string };
      returnRequest: { status: string } | null;
      holdReasons: string[];
      reviewReturnId?: string | null;
      referralReviewRequired?: boolean;
      testFixture?: boolean;
      referralRiskSignals?: string[];
    };
  }>;
}
function EscrowAvatar({ name, url }: { name: string; url?: string | null }) {
  const [failedUrl, setFailedUrl] = useState('');
  if (url && url !== failedUrl && !url.endsWith('/avatar-placeholder.svg')) {
    return <img alt="" src={url} onError={() => setFailedUrl(url)} />;
  }
  const initials = name.trim().split(/\s+/).slice(-2).map(word => word.charAt(0)).join('');
  return <span className="escrow-initials" aria-hidden="true">{initials.toLocaleUpperCase('vi')}</span>;
}

function EscrowReturnTag({ order }: { order: Escrow['items'][number]['order'] }) {
  const status = order.returnRequest?.status;
  const exchanged = status === 'COMPLETED' && order.orderItems?.some(line=>line.incomeState === 'EXCHANGED');
  const pending = status && ['REQUESTED','SHOP_APPROVED','PICKUP_BOOKED','RETURN_SHIPPED','RETURN_RECEIVED','INSPECTING','REFUND_PENDING','REFUND_PROCESSING','EXCHANGE_PENDING','EXCHANGE_SHIPPED','AWAITING_CUSTOMER_CONFIRMATION'].includes(status);
  const text = status ? returnStatusLabel(status as ReturnStatus) : 'Không phát sinh';
  const Icon = pending ? Clock3 : exchanged ? ArrowLeftRight : !status ? Minus : null;
  return <span className="escrow-return-tag" data-pending={!!pending} title={exchanged ? 'Đã đổi hàng' : text}>
    {Icon && <Icon size={13} aria-hidden="true"/>}
    {pending ? 'Đang xử lý' : exchanged ? 'Đã đổi hàng' : text}
  </span>;
}

export function EscrowFinanceReport({ range, exportSlot, onChanged, reviewCount = 0, exchangeCount = 0, active = true }: {
  onChanged?: () => void;
  range?: ReportRange;
  exportSlot?: ExportSlot;
  reviewCount?: number;
  exchangeCount?: number;
  active?: boolean;
} = {}) {
  const [historyItem, setHistoryItem] = useState<Escrow["items"][number] | null>(null);
  const [historyTab, setHistoryTab] = useState<'money' | 'order'>('money');
  const [historyCodeCopied, setHistoryCodeCopied] = useState(false);
  useEffect(() => { setHistoryTab('money'); setHistoryCodeCopied(false); }, [historyItem?.id]);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const timestamp = (value?: string | null) => value && Number.isFinite(Date.parse(value))
    ? new Date(value).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', second: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric', hourCycle: 'h23' }) : 'Chưa ghi nhận';
  const [initialSnapshot] = useState(() => cachedEscrowReport(range));
  const [data, setData] = useState<Escrow | null>(() => initialSnapshot?.data ?? null);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<'all'|'waiting'|'kpi'|'review'>('all');
  const reviewOnly = statusFilter === 'review';
  const [search, setSearch] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [storeId, setStoreId] = useState('');
  const [yearMonth, setYearMonth] = useState('');
  const [storeOptions, setStoreOptions] = useState<{id:string;name:string}[]>(() => initialSnapshot?.data.summary?.stores ?? []);
  useEffect(() => {
    const next = search.trim();
    if (next === searchQuery) return;
    const timer = setTimeout(() => { setPage(1); setSearchQuery(next); }, 300);
    return () => clearTimeout(timer);
  }, [search, searchQuery]);
  const reportRef = useRef<HTMLElement>(null);
  const reviewRowRef = useRef<HTMLTableRowElement>(null);
  const jumpToReview = useRef(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const { from, to } = range ?? {};
  useEffect(() => { setPage(1); }, [from, to]);
  useFinanceExport(exportSlot, active, loading || error || searchQuery !== search.trim() ? null : async () => {
    const rows = await allPages<Escrow['items'][number]>(page => loadEscrowReport({
      page, from, to, reviewOnly: reviewOnly || undefined, state: reviewOnly ? undefined : statusFilter,
      search: searchQuery || undefined, storeId: storeId || undefined, yearMonth: yearMonth || undefined,
    }, true));
    return { name: 'Đối soát thù lao', columns: ['Mã đơn', 'Ngày đặt', 'Cửa hàng', 'KOL', 'Thù lao tiêu chuẩn', 'Deal đang giữ', 'Ngày giải tỏa', 'Trạng thái'],
      rows: rows.map(item => [item.order.externalOrderSn || item.order.id, localDate(item.order.createdAt), item.order.store.name,
        item.order.attributedCollaborator?.fullName, escrowStandardDisplayAmount(item), escrowAmounts(item).deal,
        localDate(item.availableAt), escrowSettlementStatus(item, now)]) };
  });
  const refreshedOldSnapshot = useRef(false);
  const loadedScope = useRef<string | null>(initialSnapshot ? JSON.stringify([1, 'all', '', '', '', active, range?.from, range?.to]) : null);
  const lastLoadedAt = useRef(initialSnapshot?.at ?? 0);
  const fetching = useRef(false);
  const requestedRefresh = useRef(0);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const reload = () => {
      if (active && document.visibilityState === 'visible' && !fetching.current && Date.now() - lastLoadedAt.current >= 10_000) {
        clearTimeout(timer);
        timer = setTimeout(() => setRefresh(value => value + 1), 150);
      }
    };
    window.addEventListener('focus', reload);
    document.addEventListener('visibilitychange', reload);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', reload);
      document.removeEventListener('visibilitychange', reload);
    };
  }, [active]);
  useEffect(() => {
    if (data?.items.some(item => escrowNumber(item.pendingStandardAmount) === null) && !refreshedOldSnapshot.current) {
      refreshedOldSnapshot.current = true;
      setRefresh(value => value + 1);
    }
  }, [data]);
  useEffect(() => {
    if (!active) return;
    let live = true;
    const scope = JSON.stringify([page, statusFilter, searchQuery, storeId, yearMonth, active, from, to]);
    const background = loadedScope.current === scope;
    const forced = requestedRefresh.current !== refresh;
    requestedRefresh.current = refresh;
    if (background && !forced && Date.now() - lastLoadedAt.current < 10_000) return;
    fetching.current = true;
    if (!background) setData(null);
    setLoading(true);
    setError("");
    loadEscrowReport({ page, from, to, reviewOnly: reviewOnly || undefined, state: reviewOnly ? undefined : statusFilter,
      search: searchQuery || undefined, storeId: storeId || undefined, yearMonth: yearMonth || undefined }, forced)
      .then((response) => {
        if (live) {
          loadedScope.current = scope;
          lastLoadedAt.current = Date.now();
          const next = unwrap<Escrow>(response);
          setData(next);
          if (next.summary?.stores) setStoreOptions(next.summary.stores);
        }
      })
      .catch(() => {
        if (live) {
          if (!background) setData(null);
          setError(background ? "Chưa cập nhật được dữ liệu mới. Bảng đang hiển thị lần tải thành công gần nhất." : "Không tải được dữ liệu Escrow.");
        }
      })
      .finally(() => {
        if (live) { fetching.current = false; setLoading(false); }
      });
    return () => {
      live = false;
      fetching.current = false;
      setLoading(false);
    };
  }, [page, refresh, statusFilter, reviewOnly, searchQuery, storeId, yearMonth, active, from, to]);
  useEffect(() => {
    if (!reviewOnly || !jumpToReview.current || loading || (!data && !error)) return;
    jumpToReview.current = false;
    const target = reviewRowRef.current ?? reportRef.current;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }, [data, error, loading, reviewOnly]);
  const changeReviewFilter = (enabled: boolean) => {
    if (statusFilter === (enabled ? 'review' : 'all')) return;
    jumpToReview.current = enabled;
    setError('');
    setPage(1);
    setStatusFilter(enabled ? 'review' : 'all');
  };
  return (
    <>
    <div className="kol-metrics escrow-metrics" aria-label="Tổng hợp theo bộ lọc">
      <article>
        <ShieldAlert aria-hidden="true"/><h3>Cần xem xét</h3>
        <strong>{data?.summary?.reviewCount ?? reviewCount} <small>đơn</small></strong>
        <button type="button" onClick={()=>changeReviewFilter(!reviewOnly)}>
          {reviewOnly ? 'Xem tất cả' : 'Xem danh sách'} <ArrowRight size={15}/>
        </button>
      </article>
      <article>
        <Hourglass aria-hidden="true"/><h3>Chờ đủ 14 ngày</h3>
        <strong>{data?.summary ? data.summary.waitingCount.toLocaleString('vi-VN') : '—'} <small>đơn</small></strong>
        <span>{exchangeCount > 0 ? exchangeCount + ' khoản chờ hoàn tất đổi hàng' : 'Trong thời hạn đổi trả'}</span>
      </article>
      <article>
        <Wallet aria-hidden="true"/><h3>Thù lao tiêu chuẩn</h3>
        <strong>{data?.summary ? escrowMoney(data.summary.pendingStandardAmount) : '—'}</strong>
        <span>Đang tạm giữ</span>
      </article>
      <article>
        <Handshake aria-hidden="true"/><h3>Chênh lệch Deal</h3>
        <strong>{data?.summary ? escrowMoney(data.summary.pendingDealAmount) : '—'}</strong>
        <span>Đang tạm giữ</span>
      </article>
    </div>
    <section ref={reportRef} tabIndex={-1} className={`${panel} finance-escrow escrow-workspace scroll-mt-24`} aria-label="Đối soát thù lao" aria-busy={loading}>
      <div className="escrow-controls">
        <h3>Đối soát thù lao</h3>
        <label className="escrow-search">
          <Search size={17} aria-hidden="true"/>
          <input type="search" aria-label="Tìm mã đơn, tên KOL hoặc sản phẩm" placeholder="Tìm mã đơn, KOL, sản phẩm…"
            maxLength={200} value={search} onChange={event=>setSearch(event.target.value)}/>
        </label>
        <div className="escrow-store-filter">
          <Select aria-label="Lọc cửa hàng" value={storeId}
            options={[{value:'',label:'Tất cả cửa hàng'}, ...storeOptions.map(store=>({value:store.id,label:store.name}))]}
            onChange={event=>{setPage(1);setStoreId(event.target.value);}}
            className="escrow-store-select w-full" menuClassName="escrow-store-menu" portal searchable={false}/>
        </div>
        {!range && <div className="escrow-month-filter" data-empty={!yearMonth}><VietnamMonthPicker compact label="tháng đặt hàng" value={yearMonth||new Date(now+7*3600000).toISOString().slice(0,7)} max={new Date(now+7*3600000).toISOString().slice(0,7)} onChange={value=>{setPage(1);setYearMonth(value);}}/>{!yearMonth&&<span className="escrow-month-placeholder" aria-hidden="true">Tất cả tháng</span>}{yearMonth&&<button type="button" className="escrow-month-clear" aria-label="Bỏ lọc tháng" onClick={()=>{setPage(1);setYearMonth('');}}>×</button>}</div>}
        <div className="escrow-store-filter">
          <Select aria-label="Lọc trạng thái đối soát" value={statusFilter}
            options={[
              {value:'all',label:'Tất cả trạng thái'},
              {value:'waiting',label:'Chờ đủ 14 ngày'},
              {value:'kpi',label:'Đã đủ ngày, chờ KPI'},
              {value:'review',label:'Cần xem xét'},
            ]}
            onChange={event=>{
              const value = event.target.value;
              if (value === 'review') return changeReviewFilter(true);
              if (value === 'all' || value === 'waiting' || value === 'kpi') {
                jumpToReview.current = false;
                setPage(1);
                setStatusFilter(value);
              }
            }}
            className="escrow-store-select w-full" menuClassName="escrow-store-menu" portal searchable={false}/>
        </div>
      </div>
      {error && <div className="escrow-notice" role="alert"><span>{error}</span><button type="button" className={button} onClick={()=>setRefresh(value=>value+1)}>Thử lại</button></div>}
      {loading && !data && <p className="escrow-loading" role="status">Đang tải dữ liệu đối soát…</p>}
      {data && <>
        {data.items.some(item=>escrowAmounts(item).standard===null)&&<p role="alert" className="escrow-notice">Chưa có dữ liệu tiền chờ đối soát. <button type="button" onClick={()=>setRefresh(value=>value+1)}>Tải lại dữ liệu</button></p>}
        {!!data.items.length&&<div className="escrow-table-scroll"><table className="escrow-reconciliation-table">
          <colgroup><col/><col/><col style={{width:'14%'}}/><col style={{width:'14%'}}/><col style={{width:'14%'}}/><col style={{width:'12%'}}/><col style={{width:175}}/></colgroup>
          <thead><tr><th>Đơn hàng / KOL</th><th>Sản phẩm / Cửa hàng</th><th className="escrow-money">Thù lao tiêu chuẩn</th><th className="escrow-money">Chênh lệch Deal</th><th>Mốc đủ 14 ngày</th><th>Đổi trả</th><th className="escrow-actions">Thao tác</th></tr></thead>
          <tbody>{data.items.map(item=>{
            const available = Date.parse(item.availableAt);
            const maturity = Number.isFinite(available) ? new Date(available) : null;
            const progress = maturity && data.holdDays > 0
              ? Math.max(0, Math.min(100, 100 * (1 - (available - now) / (data.holdDays * 86400000))))
              : null;
            const kol = item.order.attributedCollaborator;
            const hasHold = item.order.referralReviewRequired || (item.order.holdReasons?.length ?? 0) > 0;
            const waitingExchange = ['EXCHANGE_SHIPPED', 'AWAITING_CUSTOMER_CONFIRMATION'].includes(item.order.returnRequest?.status ?? '');
            const needsReview = reviewOnly || (item.status === 'PENDING' && (item.order.referralReviewRequired ||
              (item.order.reviewReturnId && (!waitingExchange || item.order.holdReasons?.length > 1))));
            const waitingDeal = ['PENDING_KPI', 'QUALIFIED'].includes(item.dealBonusStatus ?? '') && (escrowAmounts(item).deal ?? 0) > 0;
            const action = needsReview ? { label: 'Kiểm tra đơn', icon: ShieldAlert, tone: 'review' }
              : item.status === 'REVERSED' || item.dealBonusStatus === 'CLAWED_BACK' ? { label: 'Xem thu hồi', icon: RotateCcw, tone: 'reversed' }
              : item.status === 'PENDING' || waitingDeal ? { label: 'Xem tiến độ', icon: Clock3, tone: 'waiting' }
              : { label: 'Xem đối soát', icon: ReceiptText, tone: 'settled' };
            return <tr key={item.id} ref={reviewOnly&&data.total===1?reviewRowRef:undefined} tabIndex={reviewOnly&&data.total===1?-1:undefined}>
              <td><strong className="escrow-primary">{item.order.externalOrderSn||item.order.id.slice(0,8)}</strong>{kol&&<span className="escrow-kol"><EscrowAvatar name={kol.fullName} url={kol.avatarUrl}/>{kol.fullName}</span>}{item.order.testFixture&&<small className="escrow-secondary">Đơn kiểm thử</small>}{hasHold&&<button type="button" className="escrow-review-tag" onClick={()=>setHistoryItem(item)}>{item.order.referralReviewRequired?'Cần xem xét':'Có điều kiện tạm giữ'}</button>}</td>
              <td><div className="escrow-product-list">{item.order.orderItems?.map((line,index)=><EscrowProductRow key={index} line={line} storeName={item.order.store.name} compact/>)}{!item.order.orderItems?.length && item.order.store.name}</div></td>
              <td className="escrow-money"><strong className="escrow-primary">{escrowMoney(escrowStandardDisplayAmount(item))}</strong><span className="escrow-secondary">{escrowStandardStatus(item)||(hasHold?'Đang giữ đối soát':available<=now?'Chờ giải tỏa':'Chờ đủ 14 ngày')}</span></td>
              <td className="escrow-money"><div className="escrow-deal-trigger">{item.dealProposalId&&(escrowAmounts(item).deal??0)>0?<DealKpiProgress id={item.dealProposalId} product={item.order.orderItems?.[0]?.product} storeName={item.order.store.name} triggerLabel={`${escrowMoney(escrowAmounts(item).deal)} ↗`} readOnly collaboratorName={item.order.attributedCollaborator?.fullName} heldAmount={escrowAmounts(item).deal??undefined} standardRate={escrowNumber(item.baseCommissionRate)??undefined} bonusRate={escrowNumber(item.dealBonusRate)??undefined}/>:<strong className="escrow-primary">{escrowMoney(escrowAmounts(item).deal)}</strong>}</div>{(escrowAmounts(item).deal??0)>0&&<span className="escrow-secondary">{escrowDealStatus(item,now)}</span>}</td>
              <td><strong className="escrow-primary" title={timestamp(item.availableAt)}>{maturity?maturity.toLocaleDateString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh',day:'2-digit',month:'2-digit',year:'numeric'}):'Chưa ghi nhận'}</strong>
                {progress !== null && <div className="escrow-progress" aria-hidden="true"><div style={{width:progress+'%'}}/></div>}
                <span className="escrow-secondary" title={escrowSettlementStatus(item,now)}>
                  {available<=now?'Đã đủ 14 ngày':escrowSettlementStatus(item,now)}
                </span></td>
              <td><EscrowReturnTag order={item.order}/></td>
              <td className="escrow-actions"><button type="button" className="escrow-view-button" data-tone={action.tone} onPointerEnter={()=>prefetchEscrowMovements(item.id)} onFocus={()=>prefetchEscrowMovements(item.id)} onPointerDown={()=>prefetchEscrowMovements(item.id)} aria-label={`${action.label} · ${item.order.externalOrderSn||item.order.id}`} onClick={()=>setHistoryItem(item)}><action.icon size={15} aria-hidden="true"/>{action.label}</button></td>
            </tr>;
          })}</tbody>
        </table></div>}
        {!data.items.length&&<div className="finance-escrow-empty" role="status"><strong>{reviewOnly && data.total === 0 ? 'Không có khoản cần xem xét' : data.total>0?'Trang này không còn bản ghi.':'Không có khoản đối soát phù hợp.'}</strong><p>{reviewOnly && data.total === 0 ? 'Không còn khoản cần xem xét trong bộ lọc này. Chọn Tất cả để xem danh sách đối soát.' : data.total>0?'Chọn trang trước để xem các khoản còn lại.':'Thử thay đổi từ khóa, cửa hàng, tháng hoặc trạng thái.'}</p></div>}
      </>}
      <div className="escrow-bottom-bar">

        <div className="escrow-pagination" aria-label="Phân trang đối soát"><button type="button" disabled={page===1||loading} onClick={()=>setPage(value=>value-1)}>Trước</button><span>Trang {page}</span><button type="button" disabled={!data||page*data.limit>=data.total||loading} onClick={()=>setPage(value=>value+1)}>Sau</button></div>
      </div>

      <Modal isOpen={!!historyItem} onClose={() => setHistoryItem(null)} title="Chi tiết đối soát"
        subtitle={historyItem && <span className="inline-flex items-center gap-2">{historyItem.order.externalOrderSn || historyItem.order.id}<button type="button" aria-label="Sao chép mã đơn" title="Sao chép mã đơn" className="inline-flex size-7 items-center justify-center rounded-md hover:bg-[#FBF5EB]" onClick={() => void navigator.clipboard.writeText(historyItem.order.externalOrderSn || historyItem.order.id).then(() => setHistoryCodeCopied(true)).catch(() => setHistoryCodeCopied(false))}>{historyCodeCopied ? <Check size={14} /> : <Copy size={14} />}</button></span>}
        maxWidth="2xl" className="escrow-detail-dialog" overlayClassName="escrow-detail-overlay" stickyHeader bodyClassName="!p-0"
        footer={<div className="flex justify-end"><button type="button" onClick={() => setHistoryItem(null)} className="min-h-10 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-6 text-sm font-medium text-[#795A2D]">Đóng</button></div>}
        belowHeader={historyItem && <div className="escrow-detail-overview shrink-0 px-4 pt-4 sm:px-7 sm:pt-5">
          <div className="escrow-detail-summary grid grid-cols-3 divide-x divide-[#EAE4D7] border border-[#EAE4D7] bg-white py-3 text-left">
            <div className="min-w-0 px-3 sm:px-4"><span className="text-xs text-[#7D715E]">Thù lao tiêu chuẩn</span><strong className="mt-1.5 block text-base font-semibold tabular-nums sm:text-xl">{escrowMoney(escrowStandardDisplayAmount(historyItem))}</strong><span className="mt-1 block text-[11px] text-[#7D715E] sm:text-xs">{escrowStandardStatus(historyItem) || (historyItem.status === 'PENDING' ? 'Chờ giải tỏa' : 'Chưa có trạng thái giải tỏa')}</span></div>
            <div className="min-w-0 px-3 sm:px-4"><span className="text-xs text-[#7D715E]">Chênh lệch Deal đang giữ</span><strong className="mt-1.5 block text-base font-semibold tabular-nums text-[#B88E4F] sm:text-xl">{escrowMoney(escrowAmounts(historyItem).deal)}</strong><span className="mt-1 block text-[11px] text-[#7D715E] sm:text-xs">{escrowDealStatus(historyItem, now)}</span></div>
            <div className="min-w-0 px-3 sm:px-4"><span className="text-xs text-[#7D715E]">Mốc đủ 14 ngày</span><strong className="mt-1.5 block text-base font-semibold tabular-nums sm:text-xl">{Number.isFinite(Date.parse(historyItem.availableAt)) ? new Date(historyItem.availableAt).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' }) : 'Chưa ghi nhận'}</strong><span className="mt-1 block text-[11px] text-[#7D715E] sm:text-xs">{Number.isFinite(Date.parse(historyItem.availableAt)) ? `${new Date(historyItem.availableAt).toLocaleTimeString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit' })} · Giờ Việt Nam` : 'Giờ Việt Nam'}</span></div>
          </div>
          <div className="escrow-detail-status my-3 flex items-center gap-2 text-xs text-[#7D715E]"><span className="min-w-0 flex-1">{escrowSettlementStatus(historyItem, now)}</span>
            {!!historyItem.order.holdReasons?.length && (
              <div className="escrow-detail-holds">
                <Clock3 size={14} aria-hidden="true"/>
                <span>Tạm giữ · {historyItem.order.holdReasons.join(' · ')}</span>
                {historyItem.order.reviewReturnId && (
                  <a href={`/admin/returns/${encodeURIComponent(historyItem.order.reviewReturnId)}`} target="_blank" rel="noopener noreferrer">
                    Xem hồ sơ đổi trả ↗
                  </a>
                )}
              </div>
            )}
            <span tabIndex={0} aria-label="Điều kiện giải tỏa" title="Thù lao tiêu chuẩn chuyển vào ví khả dụng khi đủ 14 ngày và không còn hồ sơ đổi trả, tranh chấp hoặc thẩm định chưa giải quyết. Chênh lệch Deal cần đạt thêm KPI."><Info size={15} /></span></div>
          <div role="tablist" aria-label="Chi tiết đối soát" className="escrow-detail-tabs grid grid-cols-2 gap-1 rounded-md border border-[#EAE4D7] p-1">
            {([{ id: 'money', label: 'Biến động tiền' }, { id: 'order', label: 'Tiến trình đơn' }] as const).map(tab => <button key={tab.id} id={`escrow-tab-${tab.id}`} aria-controls={`escrow-panel-${tab.id}`} role="tab" type="button" aria-selected={historyTab === tab.id} onClick={() => setHistoryTab(tab.id)} className={`h-9 rounded text-sm font-medium ${historyTab === tab.id ? 'bg-[#FBF5EB] text-[#795A2D]' : 'text-[#7D715E]'}`}>{tab.label}</button>)}
          </div>
        </div>}>
        {historyItem && <div role="tabpanel" id={`escrow-panel-${historyTab}`} aria-labelledby={`escrow-tab-${historyTab}`} className="escrow-detail-content flex min-h-0 flex-1 flex-col px-4 pb-4 pt-3 sm:px-7">
          {historyItem.order.deliveredAt&&<p className="escrow-detail-delivery">Giao thành công: {timestamp(historyItem.order.deliveredAt)}</p>}
          {historyItem.order.referralReviewRequired&&<ReferralReview compact orderId={historyItem.order.id} signals={historyItem.order.referralRiskSignals??[]} onReviewed={()=>{setHistoryItem(null);setRefresh(value=>value+1);onChanged?.();}}/>}
          <div hidden={historyTab !== 'money'}><EscrowMovements key={historyItem.id} commissionId={historyItem.id} expectedDealAmount={escrowAmounts(historyItem).deal??undefined} /></div>
          {historyTab === 'order' && <>
          <dl className="escrow-order-timeline m-0 grid gap-x-6 divide-y divide-[#EAE4D7] sm:grid-cols-2">
            {([
              ['Tạo link', historyItem.order.referralLink?.createdAt],
              ['Khách mở link', historyItem.order.clickedAt],
              ['Đặt hàng', historyItem.order.createdAt],
              ['Shop xác nhận', historyItem.order.shopConfirmedAt],
              ['Tạo vận đơn', historyItem.order.handedToShippingAt],
              ['Giao thành công', historyItem.order.deliveredAt],
              ['Khách xác nhận hoàn tất', historyItem.order.completedAt],
            ] as const).filter(([, value]) => value && Number.isFinite(Date.parse(value))).map(([label, value]) => <div key={label} className="flex flex-wrap items-center justify-between gap-2 py-3"><dt className="text-sm text-[#7D715E]">{label}</dt><dd className="m-0 text-sm font-medium tabular-nums text-[#1A1612]">{timestamp(value)}</dd></div>)}
          </dl>
          <p className="m-0 text-xs text-[#7D715E]">Chỉ hiện mốc đã ghi nhận · Giờ Việt Nam. Ngày tạo link không phải ngày chia sẻ.</p>
          </>}
        </div>}
      </Modal>
    </section>
    </>
  );
}

function ReferralReview({ orderId, signals, onReviewed, compact = false }: { orderId: string; signals: string[]; onReviewed: () => void; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  const [evidence, setEvidence] = useState<{
    orderCode: string; reviewRequired: boolean; customerName: string | null; collaboratorName: string | null;
    shippingAddress: string | null; matchedAddresses: string[]; currentSignals: string[]; recordedSignals: string[];
    customerBank: { name: string; account: string } | null; collaboratorBank: { name: string; account: string } | null;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [reload, setReload] = useState(0);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true); setError(''); setEvidence(null);
    api.get(`/commissions/orders/${orderId}/referral-review`, { headers: { 'x-skip-cache': 'true' } })
      .then(response => { if (active) setEvidence(unwrap<NonNullable<typeof evidence>>(response)); })
      .catch(() => { if (active) setError('Không tải được dữ liệu đối chiếu. Vui lòng thử lại.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [open, orderId, reload]);
  const submit = async (outcome: string) => {
    setBusy(true); setError("");
    try { await api.post(`/commissions/orders/${orderId}/referral-review`, { outcome, reason }); setOpen(false); setReason(''); onReviewed(); }
    catch { setError("Không thể lưu kết luận thẩm định. Vui lòng tải lại và kiểm tra."); }
    finally { setBusy(false); }
  };
  const label = (signal: string) => signal === 'SHARED_DELIVERY_ADDRESS' ? 'Trùng địa chỉ nhận hàng' : signal === 'SHARED_VERIFIED_BANK_ACCOUNT' ? 'Trùng tài khoản ngân hàng đã xác minh' : 'Cần đối soát';
  return <>
    <button type="button" onClick={() => setOpen(true)} className={compact ? 'mt-1 block text-left text-xs leading-relaxed text-[#8F682E] underline underline-offset-2' : 'mt-2 inline-flex max-w-full items-center justify-center gap-1 rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-2 py-2 text-xs font-semibold text-[#8F682E]'} title={signals.map(label).join('; ')}>{compact ? 'Cần kiểm tra ghi nhận tiếp thị · Kiểm tra ›' : 'Kiểm tra ›'}</button>
    <Modal isOpen={open} onClose={() => { if (!busy) setOpen(false); }} title="Đối chiếu đơn tiếp thị" subtitle={evidence?.orderCode} maxWidth="lg">
      <div className="space-y-4 text-left text-sm">
        {loading && <p role="status" className="text-[#7D715E]">Đang tải dữ liệu đối chiếu…</p>}
        {error && <div role="alert" className="text-[#DC2626]">{error}{!evidence && <button type="button" onClick={() => setReload(value => value + 1)} className={`${button} ml-2`}>Thử lại</button>}</div>}
        {evidence && <>
          <div className="rounded-xl border border-[#EEDFC6] bg-[#FBF5EB] p-3"><strong>{(evidence.recordedSignals.length ? evidence.recordedSignals : signals).map(label).join(' · ')}</strong><p className="mt-1 text-xs text-[#7D715E]">Dấu hiệu cần kiểm tra, chưa phải kết luận tự mua.</p></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <section className="min-w-0 rounded-xl border border-[#EAE4D7] p-4"><h3 className="mb-2 font-semibold">Người nhận đơn hàng</h3><p>{evidence.customerName || 'Chưa có tên'}</p><p className="mt-2 text-xs leading-relaxed text-[#7D715E]">{evidence.shippingAddress || 'Chưa có địa chỉ'}</p></section>
            <section className="min-w-0 rounded-xl border border-[#EAE4D7] p-4"><h3 className="mb-2 font-semibold">Hồ sơ KOL hiện tại</h3><p>{evidence.collaboratorName || 'Chưa có thông tin'}</p>{evidence.matchedAddresses.length ? evidence.matchedAddresses.map(address => <p key={address} className="mt-2 text-xs leading-relaxed text-[#7D715E]">{address}</p>) : <p className="mt-2 text-xs text-[#7D715E]">Không có địa chỉ khớp trong hồ sơ hiện tại.</p>}</section>
          </div>
          {evidence.recordedSignals.includes('SHARED_VERIFIED_BANK_ACCOUNT') && <section className="rounded-xl border border-[#EAE4D7] p-4"><h3 className="mb-2 font-semibold">Ngân hàng đã xác minh</h3><p>Người mua: {evidence.customerBank ? `${evidence.customerBank.name} · ${evidence.customerBank.account}` : 'Chưa có dữ liệu'}</p><p className="mt-1">KOL: {evidence.collaboratorBank ? `${evidence.collaboratorBank.name} · ${evidence.collaboratorBank.account}` : 'Chưa có dữ liệu'}</p></section>}
          <p className="text-xs leading-relaxed text-[#7D715E]">Đối chiếu bằng hồ sơ hiện tại, không phải bản chụp tại lúc đặt hàng. {evidence.currentSignals.length ? 'Hiện vẫn có dấu hiệu trùng.' : 'Hiện không còn dữ liệu trùng; cần xác minh thêm trước khi kết luận.'}</p>
          {evidence.reviewRequired ? <>
            <label className="block font-semibold" htmlFor={`review-reason-${orderId}`}>Căn cứ kết luận</label>
            <textarea id={`review-reason-${orderId}`} aria-label="Lý do kết luận thẩm định tự mua" className="min-h-24 w-full resize-y rounded-xl border border-[#EAE4D7] bg-white p-3 text-sm outline-none focus:border-[#C59B58]" value={reason} onChange={event => setReason(event.target.value)} minLength={10} maxLength={1000} placeholder="Ghi thông tin đã xác minh (ít nhất 10 ký tự)" disabled={busy} />
            <p className="text-xs leading-relaxed text-[#7D715E]">Đơn hợp lệ: tiếp tục đối soát 14 ngày. Đơn tự mua: thu hồi thù lao tạm giữ.</p>
            <div className="grid grid-cols-2 gap-2"><button type="button" className={`${button} bg-[#FBF5EB] font-semibold`} disabled={busy || reason.trim().length < 10} onClick={() => submit('CLEARED')}>Xác nhận hợp lệ</button><button type="button" className={`${button} bg-white font-semibold`} disabled={busy || reason.trim().length < 10} onClick={() => submit('SELF_REFERRAL')}>Xác nhận tự mua</button></div>
          </> : <p role="status" className="text-[#7D715E]">Đơn không còn chờ thẩm định. Đóng để xem danh sách mới.</p>}
        </>}
      </div>
    </Modal>
  </>;
}

interface Statement {
  transferProvider?: string | null;
  id: string;
  amount: string;
  taxAmount: string;
  netAmount: string;
  bankRefCode: string | null;
  processedAt: string | null;
}
export function PartnerTaxStatements({ payoutId, taxAmount = '0', sandbox = false }: { payoutId?: string; taxAmount?: string; sandbox?: boolean } = {}) {
  const [items, setItems] = useState<Statement[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  async function downloadCertificate(id: string) {
    try {
      const response = await api.get(
        `/wallets/payout-statements/${id}/certificate`,
        { responseType: "blob" },
      );
      const content = response instanceof Blob ? response : response.data;
      const url = URL.createObjectURL(
        new Blob([content], { type: "application/pdf" }),
      );
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `SCANMS-operating-fee-${id}.pdf`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setError(
        "Chứng từ phí vận hành chưa được cung cấp hoặc không tải được. Vui lòng liên hệ kế toán.",
      );
    }
  }
  useEffect(() => {
    if (payoutId) return;
    let active = true;
    api
      .get("/wallets/payout-statements")
      .then((response) => {
        if (active) setItems(unwrap<{ items: Statement[] }>(response).items);
      })
      .catch(() => {
        if (active) setError("Không tải được bảng kê chi trả.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [payoutId]);
  async function printReceipt(id: string) {
    const popup = window.open("", "_blank", "width=850,height=700");
    if (!popup) {
      setError("Cho phép cửa sổ mới để in hoặc lưu bảng kê PDF.");
      return;
    }
    try {
      const data = unwrap<
        Statement & {
          collaborator: {
            fullName: string;
            collaboratorProfile: { taxCode: string | null } | null;
          };
          bankAccountNumber: string;
        }
      >(await api.get(`/wallets/payout-statements/${id}`));
      const doc = popup.document;
      const sandbox = data.transferProvider === 'BIDV_SANDBOX';
      doc.title = sandbox ? 'SCANMS - Bảng kê Sandbox' : 'SCANMS - Bảng kê chi trả';
      const style = doc.createElement("style");
      style.textContent =
        "body{font:16px Arial;color:#1A1612;margin:48px}h1{color:#B88E4F}td{padding:12px;border-bottom:1px solid #EAE4D7}table{width:100%;border-collapse:collapse}button{padding:12px;background:#C59B58;border:0;color:white}@media print{button{display:none}}";
      doc.head.append(style);
      const title = doc.createElement("h1");
      title.textContent = sandbox ? 'SCANMS · Bảng kê chi trả thử nghiệm Sandbox' : 'SCANMS · Bảng kê chi trả thu nhập';
      doc.body.append(title);
      const table = doc.createElement("table");
      for (const [label, value] of [
        ["Mã chi trả", data.id],
        ["Đối tác", data.collaborator.fullName],
        [
          "Mã số thuế",
          data.collaborator.collaboratorProfile?.taxCode ?? "Chưa cung cấp",
        ],
        ["Tài khoản nhận", data.bankAccountNumber],
        [
          "Ngày chi trả",
          data.processedAt
            ? new Date(data.processedAt).toLocaleString("vi-VN")
            : "—",
        ],
        ["Thu nhập trước phí", money(data.amount)],
        ["Phí vận hành", money(data.taxAmount)],
        ["Thực nhận", money(data.netAmount)],
        [sandbox ? 'Mã Sandbox SCANMS' : 'Mã ngân hàng', data.bankRefCode ?? '—'],
      ]) {
        const row = doc.createElement("tr");
        for (const text of [label, value]) {
          const cell = doc.createElement("td");
          cell.textContent = text;
          row.append(cell);
        }
        table.append(row);
      }
      doc.body.append(table);
      const note = doc.createElement("p");
      note.textContent = sandbox
        ? 'BIDV Sandbox: hoàn tất yêu cầu rút tiền thử nghiệm trong SCANMS. Không chuyển tiền ngoài đời. Đây không phải chứng từ ngân hàng hoặc chứng từ phí vận hành.'
        : 'Bảng kê nội bộ SCANMS: số tiền yêu cầu, phí vận hành và thực nhận.';
      doc.body.append(note);
      const print = doc.createElement("button");
      print.textContent = "In / Lưu PDF";
      print.onclick = () => popup.print();
      doc.body.append(print);
    } catch {
      popup.close();
      setError("Không tải được chi tiết bảng kê.");
    }
  }
  if (payoutId) return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-2">
        <button type="button" className="inline-flex min-h-9 items-center justify-center rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-3 py-2 text-xs font-semibold text-[#795A2D] hover:border-[#C59B58] cursor-pointer" onClick={() => void printReceipt(payoutId)}>Xem bảng kê</button>
        {!sandbox && Number(taxAmount) > 0 && <button type="button" className={button} onClick={() => void downloadCertificate(payoutId)}>Chứng từ phí vận hành</button>}
      </div>
      {error && <p role="alert" className="max-w-64 whitespace-normal text-xs text-[#DC2626]">{error}</p>}
    </div>
  );
  return (
    <section className={panel} aria-busy={loading}>
      <h2 className="font-semibold">Bảng kê chi trả và phí vận hành</h2>
      {error && (
        <p role="alert" className="text-[#DC2626]">
          {error}
        </p>
      )}
      {loading ? (
        <p role="status">Đang tải…</p>
      ) : (
        <>
          {items.length > 0 && <p className="text-sm text-[#7D715E] my-2">
            Các khoản đã giải ngân được đối soát theo số phí đã lưu tại thời
            điểm yêu cầu.
          </p>}
          {items.length > 0 && <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead>
                <tr>
                  {[
                    "Ngày chi trả",
                    "Trước phí",
                    "Phí vận hành",
                    "Thực nhận",
                    "Bảng kê",
                  ].map((label) => (
                    <th key={label} className="p-2">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr className="border-t border-[#EAE4D7]" key={item.id}>
                    <td className="p-2">
                      {item.processedAt
                        ? new Date(item.processedAt).toLocaleDateString("vi-VN")
                        : "—"}
                      {item.transferProvider === 'BIDV_SANDBOX' && <span className="block text-xs text-[#7D715E]">BIDV Sandbox</span>}
                    </td>
                    <td className="p-2">{money(item.amount)}</td>
                    <td className="p-2">{money(item.taxAmount)}</td>
                    <td className="p-2">{money(item.netAmount)}</td>
                    <td className="p-2">
                      <div className="flex flex-wrap gap-2">
                        <button
                          className={button}
                          onClick={() => void printReceipt(item.id)}
                        >
                          In / Lưu PDF
                        </button>
                        {Number(item.taxAmount) > 0 && item.transferProvider !== 'BIDV_SANDBOX' && (
                          <button
                            className={button}
                            onClick={() => void downloadCertificate(item.id)}
                          >
                            Tải chứng từ phí vận hành
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          }
          {!items.length && (
            <p className="py-4 text-[#7D715E]">
              Chưa có khoản chi trả hoàn tất.
            </p>
          )}
        </>
      )}
    </section>
  );
}
