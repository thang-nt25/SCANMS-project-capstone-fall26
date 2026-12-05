import { useState } from "react";
import { printAsync } from "expo-print";
import { View } from "react-native";
import { z } from "zod";
import { Badge, Button, Caption, ErrorNotice } from "../../components/ui";
import { useOperation } from "../../hooks/useOperation";
import { shareExport } from "../../services/exports";
import { money } from "../../types/contracts";
import { colors } from "../../theme/tokens";
import { amount, DetailLine, QueryState, useResource } from "../common/shared";
import { isSandboxPayout } from "../payouts/gateway-contract";
import { payoutDeduction } from "../payouts/payout-deduction";
import {
  canAccessTaxCertificate,
  Certificate,
  financeDate,
  PDF_MIME,
} from "../payouts/tax-document-policy";

const Statement = z.object({
  amount,
  taxAmount: amount,
  operatingFeeAmount: amount.nullish(),
  netAmount: amount,
  bankAccountNumber: z.string().nullish(),
  transferProvider: z.string().nullish(),
  bankRefCode: z.string().nullish(),
  processedAt: z.string().nullish(),
  collaborator: z.object({
    fullName: z.string(),
    collaboratorProfile: z.object({ taxCode: z.string().nullish() }).nullish(),
  }),
  certificate: Certificate.nullish(),
});
const htmlText = (value: string) => value.replace(/[&<>"']/g, char =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!,
);

export function PayoutDocuments({
  payout,
}: {
  payout: {
    id: string;
    taxAmount: number | string;
    transferProvider?: string | null;
    bankRefCode?: string | null;
  };
}) {
  const [expanded, setExpanded] = useState(false);
  const download = useOperation();
  const print = useOperation();
  const path = `/wallets/tax-invoices/${encodeURIComponent(payout.id)}`;
  const receipt = useResource(
    "payout-statement",
    path,
    Statement,
    expanded || canAccessTaxCertificate(payout),
  );
  const statement = receipt.data;
  const sandbox = isSandboxPayout(statement ?? payout);
  const deduction = statement && payoutDeduction(statement, sandbox);
  const certificate = statement?.certificate;
  const printStatement = (row: z.infer<typeof Statement>) => {
    const title = sandbox ? "Bảng kê chi trả thử nghiệm" : "Bảng kê chi trả thu nhập";
    const deduction = payoutDeduction(row, sandbox);
    const rows = [
      ["Mã chi trả", payout.id],
      ["Đối tác", row.collaborator.fullName],
      ["Mã số thuế", row.collaborator.collaboratorProfile?.taxCode || "—"],
      ["Tài khoản nhận", row.bankAccountNumber || "—"],
      ["Ngày chi trả", financeDate(row.processedAt)],
      ["Thu nhập gộp", money(row.amount)],
      [deduction.label, money(deduction.amount)],
      ["Thực nhận", money(row.netAmount)],
      ["Mã chuyển khoản", row.bankRefCode || "—"],
    ];
    return printAsync({ html: `<!doctype html><html lang="vi"><meta charset="utf-8"><title>${title}</title><style>
      body{font:16px Arial;color:#231d15;margin:40px}h1{color:#795a2d}
      table{width:100%;border-collapse:collapse}th,td{padding:12px;text-align:left;border-bottom:1px solid #eae4d7}
      </style><body><h1>${title}</h1><p>SCANMS · ${sandbox ? "Chi trả mô phỏng" : "Đối soát thu nhập"}</p>
      <table>${rows.map(([label, value]) => `<tr><th scope="row">${htmlText(label)}</th><td>${htmlText(value)}</td></tr>`).join("")}</table></body></html>` });
  };
  return (
    <View
      style={{
        gap: 10,
        paddingTop: 12,
        borderTopWidth: 1,
        borderColor: colors.line,
      }}
    >
      <Button
        title={expanded ? "Ẩn bảng kê" : "Xem bảng kê chi trả"}
        soft
        onPress={() => setExpanded(!expanded)}
      />
      {canAccessTaxCertificate(statement ?? payout) && (
        <>
          {certificate === null && (
            <Caption>
              Chứng từ phát hành chưa được đính kèm. Hiện có bản tổng hợp khấu
              trừ.
            </Caption>
          )}
          <Button
            title={
              certificate === null
                ? "Tải bản tổng hợp PDF"
                : "Tải chứng từ thuế PDF"
            }
            secondary
            disabled={receipt.isLoading || !!receipt.error}
            loading={download.busy}
            onPress={() =>
              void download.run(() =>
                shareExport(
                  `${path}/certificate`,
                  `SCANMS-tax-${payout.id}.pdf`,
                  PDF_MIME,
                ),
              )
            }
          />
        </>
      )}
      <ErrorNotice error={download.error} />
      {expanded && statement && <Button title="In / lưu bảng kê PDF" secondary loading={print.busy}
        onPress={() => void print.run(() => printStatement(statement))} />}
      <ErrorNotice error={print.error} />
      {(expanded || (canAccessTaxCertificate(payout) && !!receipt.error)) && (
        <>
          <QueryState
            loading={receipt.isLoading}
            error={receipt.error}
            retry={() => void receipt.refetch()}
          />
          {statement && (
            <View
              style={{
                gap: 7,
                padding: 12,
                borderRadius: 12,
                backgroundColor: colors.canvas,
              }}
            >
              <Badge>
                {sandbox ? "Bảng kê thử nghiệm" : "Bảng kê chi trả thu nhập"}
              </Badge>
              <DetailLine
                label="Đối tác"
                value={statement.collaborator.fullName}
              />
              <DetailLine
                label="Mã số thuế"
                value={
                  statement.collaborator.collaboratorProfile?.taxCode ||
                  "Chưa cung cấp"
                }
              />
              <DetailLine
                label="Tài khoản nhận"
                value={statement.bankAccountNumber || "Chưa ghi nhận"}
              />
              <DetailLine
                label="Ngày chi trả"
                value={financeDate(statement.processedAt)}
              />
              <DetailLine label="Số tiền yêu cầu" value={money(statement.amount)} />
              {deduction && <DetailLine label={deduction.label} value={money(deduction.amount)} />}
              <DetailLine
                label="Thực nhận"
                value={money(statement.netAmount)}
              />
              {statement.bankRefCode && (
                <DetailLine
                  label="Mã chuyển khoản"
                  value={statement.bankRefCode}
                />
              )}
              {certificate && (
                <>
                  <DetailLine
                    label="Số chứng từ"
                    value={certificate.certificateNumber}
                  />
                  <DetailLine
                    label="Đơn vị phát hành"
                    value={certificate.issuer}
                  />
                </>
              )}
            </View>
          )}
        </>
      )}
    </View>
  );
}
