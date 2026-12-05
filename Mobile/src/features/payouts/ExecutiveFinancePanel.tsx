import { z } from "zod";
import { Card, Caption, Title } from "../../components/ui";
import { money } from "../../types/contracts";
import { amount, DetailLine, QueryState, useResource } from "../common/shared";
import { financeDate } from "./tax-document-policy";

const Report = z.object({
  asOf: z.string(), gmv: amount, netRevenue: amount, ordersCount: z.number(),
  affiliateExpense: amount, affiliateExpenseRatio: amount.nullish(), escrowPending: amount,
  availableEarnings: amount, grossPaid: amount, netPaid: amount, taxWithheld: amount,
  unrecognizedCommissions: amount, holdDays: z.number(), paidCount: z.number(),
  sandboxNetPaid: amount, sandboxTaxWithheld: amount, sandboxPaidCount: z.number(),
  operatingFeeRevenue: amount.nullish(), sandboxOperatingFeeRevenue: amount.nullish(),
});
export function ExecutiveFinancePanel({ month }: { month: string }) {
  const report = useResource("executive-finance", `/analytics/executive-summary?yearMonth=${month}`, Report);
  const row = report.data;
  return <>
    <QueryState loading={report.isLoading} error={report.error} retry={() => void report.refetch()} />
    {row && <>
      <Card><Title>Kết quả kinh doanh</Title>
        <DetailLine label="Đơn hoàn tất" value={String(row.ordersCount)} />
        <DetailLine label="Tổng giá trị hàng bán" value={money(row.gmv)} />
        <DetailLine label="Doanh thu thuần" value={money(row.netRevenue)} />
        <DetailLine label="Doanh thu phí vận hành" value={money(row.operatingFeeRevenue)} />
        <DetailLine label="Chi phí tiếp thị liên kết" value={money(row.affiliateExpense)} />
        <DetailLine label="Tỷ lệ chi phí trên doanh thu" value={row.affiliateExpenseRatio == null ? "—" : `${Number(row.affiliateExpenseRatio).toLocaleString("vi-VN")}%`} />
        <DetailLine label="Thù lao chưa ghi nhận" value={money(row.unrecognizedCommissions)} />
      </Card>
      <Card><Title>Ví và chi trả</Title>
        <DetailLine label="Số dư khả dụng hiện tại" value={money(row.availableEarnings)} />
        <DetailLine label={`Bảo chứng hiện tại · ${row.holdDays} ngày`} value={money(row.escrowPending)} />
        <DetailLine label="Khoản chi thực tế" value={String(row.paidCount)} />
        <DetailLine label="Tổng tiền yêu cầu" value={money(row.grossPaid)} />
        <DetailLine label="Thuế đã khấu trừ" value={money(row.taxWithheld)} />
        <DetailLine label="Đã chi thực nhận" value={money(row.netPaid)} />
        <Caption>Cập nhật {financeDate(row.asOf)}</Caption>
      </Card>
      {row.sandboxPaidCount > 0 && <Card><Title>Chi trả thử nghiệm</Title>
        <DetailLine label="Số khoản" value={String(row.sandboxPaidCount)} />
        <DetailLine label="Thực nhận mô phỏng" value={money(row.sandboxNetPaid)} />
        <DetailLine label="Thuế mô phỏng" value={money(row.sandboxTaxWithheld)} />
        <DetailLine label="Phí vận hành mô phỏng" value={money(row.sandboxOperatingFeeRevenue)} />
      </Card>}
    </>}
  </>;
}
