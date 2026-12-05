import { useState } from "react";
import { z } from "zod";
import {
  Badge,
  Button,
  Caption,
  Card,
  Empty,
  Field,
  PageControls,
  Screen,
  Title,
} from "../../components/ui";
import { money } from "../../types/contracts";
import { DetailLine, QueryState, amount, useActor, useResource } from "../common/shared";
import { FinanceCostPanel } from "./FinanceCostPanel";
import { MonthlyRewardReviewPanel } from "./MonthlyRewardReviewPanel";
import { ExecutiveFinancePanel } from "./ExecutiveFinancePanel";
import { taxCsv } from "./tax-csv";
import { sharePrivateFile } from "../../services/exports";
import { useOperation } from "../../hooks/useOperation";
import { ErrorNotice } from "../../components/ui";
import { SelectField } from "../common/SelectField";
import { EscrowReport, type EscrowRow, escrowAmounts } from "./escrow-contract";
import { EscrowDetails, EscrowProducts } from "./EscrowDetails";
import { SponsorshipPanel } from "../shop/SponsorshipPanel";
import { TaxCertificateUploadSheet } from "./TaxCertificateUploadSheet";
import {
  canAccessTaxCertificate,
  Certificate,
  financeDate,
} from "./tax-document-policy";

const TaxRow = z.object({
  id: z.string(),
  amount,
  taxAmount: amount,
  processedAt: z.string().nullish(),
  netAmount: amount,
  collaborator: z.object({ fullName: z.string(), collaboratorProfile: z.object({ taxCode: z.string().nullish() }).nullish() }),
  transferProvider: z.string().nullish(),
  bankRefCode: z.string().nullish(),
  certificate: Certificate.nullish(),
});
const Tax = z.object({
  yearMonth: z.string(),
  gross: amount,
  tax: amount,
  net: amount,
  items: z.array(TaxRow),
  sandbox: z.object({
    count: z.number(),
    gross: amount,
    tax: amount,
    net: amount,
  }),
});
const Ledger = z.object({
  yearMonth: z.string(),
  basis: z.literal("MONTHLY_MOVEMENT"),
  balanced: z.boolean(),
  items: z.array(
    z.object({
      account: z.string(),
      walletAmount: amount,
      bookAmount: amount,
      difference: amount,
    }),
  ),
});
const accounts: Record<string, string> = {
  PARTNER_EARNINGS_PAYABLE: "Thu nhập khả dụng",
  AFFILIATE_ESCROW: "Hoa hồng bảo chứng",
  CUSTOMER_FUNDS: "Tiền mua hàng",
  PAYOUT_RESERVED: "Tiền giữ chi trả",
  CORPORATE_BANK: "Chi trả ngoài Sandbox",
  PIT_TAX_PAYABLE: "Phí vận hành ngoài Sandbox",
  OPERATING_FEE_REVENUE: "Doanh thu phí vận hành",
  SANDBOX_OPERATING_FEE: "Phí vận hành mô phỏng",
  BIDV_SANDBOX_BANK: "Chi trả Sandbox",
  SANDBOX_PIT_PAYABLE: "Phí vận hành mô phỏng Sandbox",
};
const date = (value: string | null | undefined) =>
  value && Number.isFinite(Date.parse(value))
    ? new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
    : "Chưa ghi nhận";
export function FinanceReportsScreen() {
  const [escrowDetail, setEscrowDetail] = useState<z.infer<typeof EscrowRow> | null>(null);
  const [sponsorshipOpen, setSponsorshipOpen] = useState(false);
  const { user } = useActor();
  const exportTax = useOperation();
  const [tab, setTab] = useState("tax"),
    [page, setPage] = useState(1);
  const [certificateId, setCertificateId] = useState<string | null>(null);
  const [certificatePage, setCertificatePage] = useState(1);
  const [draft, setDraft] = useState(
      new Intl.DateTimeFormat("sv-SE", {
        timeZone: "Asia/Ho_Chi_Minh",
        year: "numeric",
        month: "2-digit",
      }).format(new Date()),
    ),
    [month, setMonth] = useState(draft);
  const validMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(draft);
  const tax = useResource(
    "finance-tax",
    `/admin/payouts/tax-report?yearMonth=${month}`,
    Tax,
    tab === "tax",
  );
  const certificates = useResource(
    "finance-certificates",
    `/admin/payouts/tax-report?yearMonth=${month}&includeCertificates=true`,
    Tax,
    tab === "certificates",
  );
  const ledger = useResource(
    "finance-ledger",
    `/admin/payouts/ledger-reconciliation?yearMonth=${month}`,
    Ledger,
    tab === "ledger",
  );
  const escrow = useResource(
    "finance-escrow",
    `/admin/payouts/escrow?page=${page}`,
    EscrowReport,
    tab === "escrow",
  );
  const active =
    tab === "tax"
      ? tax
      : tab === "certificates"
        ? certificates
        : tab === "ledger"
          ? ledger
          : tab === "escrow" ? escrow : undefined;
  const taxed = certificates.data?.items.filter(canAccessTaxCertificate) ?? [];
  const selected = taxed.find((row) => row.id === certificateId);
  return (
    <Screen scroll>
      <Title>Phí vận hành & đối soát</Title>
      <SelectField
        label="Nội dung"
        value={tab}
        onChange={setTab}
        compact
        options={[
          { value: "tax", label: "Doanh thu phí vận hành" },
          { value: "certificates", label: "Chứng từ phí vận hành" },
          { value: "cost", label: "Ghi nhận giá vốn" },
          { value: "monthly-rewards", label: "Duyệt thưởng doanh số tháng" },
          ...(user.role === "SYSTEM_ADMIN" ? [{ value: "executive", label: "Tài chính doanh nghiệp" }] : []),
          { value: "ledger", label: "Đối chiếu sổ cái" },
          { value: "escrow", label: "Đối soát thù lao" },
        ]}
      />
      {tab !== "escrow" && tab !== "cost" && (
        <>
          <Field
            label="Kỳ báo cáo (YYYY-MM)"
            value={draft}
            onChangeText={setDraft}
            maxLength={7}
            placeholder="2026-11"
          />
          <Button
            title="Xem kỳ đã chọn"
            disabled={!validMonth || active?.isFetching}
            secondary
            onPress={() => {
              if (draft === month) void active?.refetch();
              else {
                setMonth(draft);
                setCertificatePage(1);
              }
            }}
          />
          <Caption>
            Kỳ {month} theo giờ Việt Nam. Chi trả và phí tính theo ngày hoàn
            tất payout, tách Sandbox.
          </Caption>
        </>
      )}
      {tab === "certificates" && certificates.data && (
        <>
          {!taxed.length && (
            <Empty text="Kỳ này chưa có khoản chi trả thực tế đã khấu trừ phí vận hành." />
          )}
          {taxed
            .slice((certificatePage - 1) * 10, certificatePage * 10)
            .map((row) => (
              <Card key={row.id}>
                <Title>{row.collaborator.fullName}</Title>
                <Caption>
                  #{row.id.slice(0, 8).toUpperCase()} · Chi trả{" "}
                  {financeDate(row.processedAt)}
                </Caption>
                <DetailLine label="Khoản chi" value={money(row.amount)} />
                <DetailLine
                  label="Phí vận hành đã khấu trừ"
                  value={money(row.taxAmount)}
                />
                {row.certificate ? (
                  <>
                    <Badge>Đã đính kèm</Badge>
                    <DetailLine
                      label="Số chứng từ"
                      value={row.certificate.certificateNumber}
                    />
                    <DetailLine
                      label="Đơn vị phát hành"
                      value={row.certificate.issuer}
                    />
                    <DetailLine
                      label="Ngày phát hành"
                      value={financeDate(row.certificate.issuedAt)}
                    />
                  </>
                ) : (
                  <Button
                    title="Đính kèm chứng từ"
                    secondary
                    onPress={() => setCertificateId(row.id)}
                  />
                )}
              </Card>
            ))}
          <PageControls
            page={certificatePage}
            totalPages={Math.ceil(taxed.length / 10)}
            loading={certificates.isFetching}
            onChange={setCertificatePage}
          />
          {selected && !selected.certificate && (
            <TaxCertificateUploadSheet
              key={selected.id}
              payout={{
                id: selected.id,
                fullName: selected.collaborator.fullName,
                taxAmount: selected.taxAmount,
              }}
              close={() => setCertificateId(null)}
              refresh={async () => {
                await certificates.refetch();
              }}
            />
          )}
        </>
      )}
      {tab === "cost" && <FinanceCostPanel />}
      {tab === "monthly-rewards" && <MonthlyRewardReviewPanel key={month} month={month} />}
      {tab === "executive" && user.role === "SYSTEM_ADMIN" && <ExecutiveFinancePanel month={month} />}
      {active && <QueryState
        loading={active.isLoading}
        error={active.error}
        retry={() => void active.refetch()}
      />}
      {tab === "tax" && tax.data && (
        <>
          <Button title="Xuất CSV báo cáo phí vận hành" secondary loading={exportTax.busy}
            disabled={!tax.data.items.length} onPress={() => {
              const report = tax.data;
              void exportTax.run(() => sharePrivateFile(taxCsv(report.items), `SCANMS-thue-${report.yearMonth}.csv`, "text/csv"));
            }} />
          <ErrorNotice error={exportTax.error} />
          <Card>
            <Title>Ngoài Sandbox</Title>
            <Caption>
              {tax.data.items.length} khoản đã hoàn tất trong kỳ
            </Caption>
            <DetailLine label="Trước phí" value={money(tax.data.gross)} />
            <DetailLine label="Khấu trừ" value={money(tax.data.tax)} />
            <DetailLine label="Thực nhận" value={money(tax.data.net)} />
          </Card>
          <Card>
            <Title>Thử nghiệm Sandbox</Title>
            <Caption>
              {tax.data.sandbox.count} khoản · không xác nhận chuyển tiền thật
            </Caption>
            <DetailLine
              label="Trước phí"
              value={money(tax.data.sandbox.gross)}
            />
            <DetailLine
              label="Phí vận hành mô phỏng"
              value={money(tax.data.sandbox.tax)}
            />
            <DetailLine
              label="Thực nhận mô phỏng"
              value={money(tax.data.sandbox.net)}
            />
          </Card>
        </>
      )}
      {tab === "ledger" && ledger.data && (
        <>
          <Badge>
            {ledger.data.balanced
              ? "Khớp biến động trong kỳ"
              : "Có chênh lệch cần đối soát"}
          </Badge>
          <Caption>
            Đây là biến động trong tháng, không phải số dư hiện tại hay số dư
            cuối tháng.
          </Caption>
          {ledger.data.items.map((row) => (
            <Card key={row.account}>
              <Title>{accounts[row.account] || row.account}</Title>
              <DetailLine
                label="Biến động nghiệp vụ"
                value={money(row.walletAmount)}
              />
              <DetailLine
                label="Biến động sổ cái"
                value={money(row.bookAmount)}
              />
              <DetailLine label="Chênh lệch" value={money(row.difference)} />
            </Card>
          ))}
        </>
      )}
      {tab === "escrow" && escrow.data && (
        <>
          <Caption>
            {escrow.data.total} khoản · {money(escrow.data.pendingAmount)} tạm
            giữ · cơ sở {escrow.data.holdDays} ngày từ giao thành công. Khoản
            đang có tranh chấp hoặc thẩm định tiếp tục được giữ.
          </Caption>
          {!escrow.data.items.length && (
            <Caption>Không có khoản hoa hồng đang tạm giữ.</Caption>
          )}
          {escrow.data.items.map((row) => (
            <Card key={row.id}>
              <Title>{row.order.externalOrderSn || row.order.id}</Title>
              <Caption>
                {row.order.attributedCollaborator?.fullName ||
                  "Chưa có tên KOL"}{" "}
                · {row.order.store.name}
              </Caption>
              <EscrowProducts row={row} />
              <DetailLine
                label="Tiêu chuẩn chờ đối soát"
                value={money(escrowAmounts(row).standard)}
              />
              {escrowAmounts(row).deal != null && <DetailLine label="Deal đang giữ" value={money(escrowAmounts(row).deal!)} />}
              <DetailLine
                label="Giao thành công"
                value={date(row.order.deliveredAt)}
              />
              <DetailLine
                label="Dự kiến giải tỏa"
                value={date(row.availableAt)}
              />
              <Badge>
                {row.order.returnRequest
                  ? `Đổi trả: ${row.order.returnRequest.status}`
                  : "Không có yêu cầu đổi trả"}
              </Badge>
              {row.order.referralReviewRequired && (
                <Caption>Đang cần thẩm định tiếp thị.</Caption>
              )}
              {row.order.holdReasons?.map(reason => <Caption key={reason}>{reason}</Caption>)}
              <Button title="Lịch sử & chi tiết đối soát" secondary onPress={() => setEscrowDetail(row)} />
            </Card>
          ))}
          <PageControls
            page={page}
            totalPages={Math.ceil(escrow.data.total / 20)}
            loading={escrow.isFetching}
            onChange={setPage}
          />
        </>
      )}
      {escrowDetail && <EscrowDetails row={escrowDetail} close={() => setEscrowDetail(null)} />}
      <Button title="Xét duyệt quảng bá gian hàng" secondary onPress={() => setSponsorshipOpen(true)} />
      {sponsorshipOpen && <SponsorshipPanel close={() => setSponsorshipOpen(false)} />}
    </Screen>
  );
}
