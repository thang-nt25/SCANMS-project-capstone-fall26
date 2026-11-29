import { canTerminateCooperation, TerminationEligibilitySchema } from "./cooperation-policy";
import { useState } from "react";
import { z } from "zod";
import { BottomSheet } from "../../components/BottomSheet";
import { Button, Caption, Card, Empty, ErrorNotice, Field, Title } from "../../components/ui";
import { money, statusText, type Cooperation } from "../../types/contracts";
import { confirmAction, QueryState, useCommand, useResource } from "../common/shared";

const kindSchema = z.enum(["DEAL", "KPI", "VOUCHER", "SAMPLE"]);
const eligibilitySchema = TerminationEligibilitySchema.extend({
  blockers: z.array(z.object({ key: kindSchema, label: z.string(), count: z.number(), detail: z.string() })),
});
const detailSchema = z.object({ hasMore: z.boolean(), items: z.array(z.object({
  id: z.string(), status: z.string().nullish(), displayCode: z.string().nullish(),
  order: z.object({ externalOrderSn: z.string().nullish() }).nullish(),
  product: z.object({ title: z.string() }).nullish(),
  dealBonusAmount: z.union([z.string(), z.number()]).nullish(),
  expiresAt: z.string().nullish(), commitmentEndsAt: z.string().nullish(),
  deadlineAt: z.string().nullish(), revisionDeadlineAt: z.string().nullish(),
  discountValue: z.union([z.string(), z.number()]).nullish(),
  discountType: z.string().nullish(), waitingFor: z.string().nullish(),
  scopeType: z.string().nullish(),
})) });
const groups = [
  { key: "DEAL", label: "Deal độc quyền" }, { key: "KPI", label: "Hoa hồng KPI" },
  { key: "VOUCHER", label: "Mã ưu đãi KOC" }, { key: "SAMPLE", label: "Hàng mẫu" },
] as const;

export function TerminateCooperationSheet({ item, close, onTerminated }: {
  item: Cooperation; close(): void; onTerminated(): void;
}) {
  const [kind, setKind] = useState<z.infer<typeof kindSchema>>();
  const [page, setPage] = useState(1);
  const [reason, setReason] = useState("");
  const command = useCommand();
  const base = `/store-collaborators/${encodeURIComponent(item.id)}`;
  const store = `storeId=${encodeURIComponent(item.storeId)}`;
  const eligibility = useResource("termination-eligibility", `${base}/termination-eligibility?${store}`, eligibilitySchema);
  const details = useResource("termination-details", `${base}/termination-eligibility/${kind ?? "DEAL"}?${store}&page=${page}`, detailSchema, !!kind);
  return <BottomSheet title={kind ? groups.find(group => group.key === kind)!.label : "Chấm dứt hợp tác"} close={() => { if (!command.busy) close(); }}>
    <Caption>{item.store?.name || item.collaborator?.fullName}</Caption>
    {kind ? <>
      <Button title="Quay lại điều kiện" secondary onPress={() => { setKind(undefined); void eligibility.refetch(); }} />
      <QueryState loading={details.isLoading} error={details.error} retry={() => void details.refetch()} />
      {details.data?.items.length === 0 && <Empty text="Không còn mục nào vướng." />}
      {details.data?.items.map(row => {
        const deadline = row.revisionDeadlineAt || row.deadlineAt || row.commitmentEndsAt || row.expiresAt;
        return <Card key={row.id}>
          <Title>{row.displayCode || row.order?.externalOrderSn || row.product?.title || (row.scopeType === "STORE_WIDE" ? "Deal toàn cửa hàng" : "Chi tiết ràng buộc")}</Title>
          {row.waitingFor ? <Caption>Chờ {row.waitingFor === "KOL" ? "KOC" : row.waitingFor === "SHOP" ? "Shop" : "Admin"} duyệt</Caption> : row.status && <Caption>{statusText(row.status)}</Caption>}
          {row.dealBonusAmount != null && <Caption>Thưởng đang giữ: {money(row.dealBonusAmount)}</Caption>}
          {row.discountValue != null && <Caption>Giảm {row.discountType === "PERCENTAGE" ? `${row.discountValue}%` : money(row.discountValue)}</Caption>}
          {deadline && <Caption>Hạn: {new Date(deadline).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</Caption>}
        </Card>;
      })}
      {page > 1 && <Button title="Trước" secondary onPress={() => setPage(page - 1)} />}
      {details.data?.hasMore && <Button title="Sau" secondary onPress={() => setPage(page + 1)} />}
    </> : <>
      <QueryState loading={eligibility.isLoading} error={eligibility.error} retry={() => void eligibility.refetch()} />
      {eligibility.data && groups.map(group => {
        const blocker = eligibility.data?.blockers.find(row => row.key === group.key);
        return <Card key={group.key}>
          <Title>{group.label} · {blocker?.count ?? 0}</Title>
          {blocker && <Caption>{blocker.detail}</Caption>}
          {!!blocker?.count && <Button title="Xem chi tiết" secondary onPress={() => { setPage(1); setKind(group.key); }} />}
        </Card>;
      })}
      <ErrorNotice error={command.error} />
      {!eligibility.isFetching && !eligibility.error && canTerminateCooperation(eligibility.data) && <>
        <Field label="Lý do · Tùy chọn, từ 5 đến 500 ký tự" value={reason} onChangeText={setReason} maxLength={500} multiline editable={!command.busy} />
        <Button title="Xác nhận chấm dứt" loading={command.busy} disabled={reason.trim().length > 0 && reason.trim().length < 5} onPress={() =>
          confirmAction("Chấm dứt hợp tác", "Xác nhận kết thúc quan hệ hợp tác này?", () => {
            void command.execute(`${base}/terminate?${store}`, "POST", { reason: reason.trim() || undefined }, onTerminated);
          })} />
      </>}
    </>}
  </BottomSheet>;
}
