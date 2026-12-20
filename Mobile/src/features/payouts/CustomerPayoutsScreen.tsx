import { useState } from "react";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import * as Linking from "expo-linking";
import { z } from "zod";
import { BottomSheet } from "../../components/BottomSheet";
import { Badge, Button, Caption, Card, Empty, ErrorNotice, Field, PageControls, Screen, Title } from "../../components/ui";
import { useOperation } from "../../hooks/useOperation";
import { api } from "../../services/api";
import { money, statusText } from "../../types/contracts";
import { amount, confirmAction, QueryState, useCommand, useResource } from "../common/shared";
import { SelectField } from "../common/SelectField";

const row = z.object({
  id: z.string(), amount, status: z.string(), bankName: z.string(),
  bankAccountNumber: z.string(), bankAccountName: z.string(), hasProof: z.boolean(),
  bankRefCode: z.string().nullish(), note: z.string().nullish(), claimedByMe: z.boolean().optional(),
  customer: z.object({ fullName: z.string().nullish() }).optional(),
});
const statuses = [{ value: "", label: "Tất cả" }, ...["PENDING", "PROCESSING", "APPROVED", "REJECTED"].map(value => ({ value, label: statusText(value) }))];
const mimeTypes = ["image/png", "image/jpeg", "image/webp", "application/pdf"];

export function CustomerPayoutsScreen() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("PENDING");
  const [selection, setSelection] = useState<{ item: z.infer<typeof row>; action: "approve" | "reject" }>();
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const [bill, setBill] = useState<DocumentPicker.DocumentPickerAsset>();
  const command = useCommand();
  const files = useOperation();
  const list = useResource("customer-payouts", `/admin/customer-withdrawals?page=${page}&limit=10${status ? `&status=${status}` : ""}`,
    z.object({ items: z.array(row), total: z.number() }));
  const open = (item: z.infer<typeof row>, action: "approve" | "reject") => {
    setReference(""); setNote(""); setBill(undefined); setSelection({ item, action }); command.clearError(); files.clearError();
  };
  const submit = () => {
    if (!selection || command.busy) return;
    const { item, action } = selection;
    const path = `/admin/customer-withdrawals/${encodeURIComponent(item.id)}/${action}`;
    if (action === "reject") {
      if (note.trim().length >= 5) void command.execute(path, "POST", { reason: note.trim() }, () => setSelection(undefined));
      return;
    }
    if (!bill || !/^[A-Z0-9][A-Z0-9._/ -]{0,99}$/.test(reference.trim())) return;
    confirmAction("Xác nhận đã chuyển khoản", `${money(item.amount)} · ${item.bankName} · ${item.bankAccountNumber}`, () => {
      const body = new FormData();
      body.append("bankRefCode", reference.trim());
      if (note.trim()) body.append("note", note.trim());
      body.append("proof", new File(bill.uri), bill.name);
      void command.execute(path, "POST", body, () => setSelection(undefined));
    });
  };
  return <Screen scroll>
    <SelectField label="Trạng thái" options={statuses} value={status} onChange={value => { setStatus(value); setPage(1); }} />
    <QueryState loading={list.isLoading} error={list.error} retry={() => void list.refetch()} />
    <ErrorNotice error={selection ? files.error : command.error || files.error} />
    {list.data?.items.length === 0 && <Empty text="Chưa có yêu cầu phù hợp." />}
    {list.data?.items.map(item => <Card key={item.id}>
      <Title>{money(item.amount)}</Title>
      <Badge>{statusText(item.status)}</Badge>
      <Caption>{item.customer?.fullName || item.bankAccountName}</Caption>
      <Caption>{item.bankName} · {item.bankAccountNumber}</Caption>
      {item.bankRefCode && <Caption>Mã chuyển khoản: {item.bankRefCode}</Caption>}
      {item.note && <Caption>{item.note}</Caption>}
      {item.status === "PENDING" && <Button title="Tiếp nhận" disabled={command.busy} onPress={() =>
        confirmAction("Tiếp nhận yêu cầu", "Bạn sẽ chịu trách nhiệm xử lý yêu cầu này. Tiền chưa được chuyển.", () => {
          void command.execute(`/admin/customer-withdrawals/${encodeURIComponent(item.id)}/claim`, "POST", undefined,
            () => { setPage(1); setStatus("PROCESSING"); });
        })} />}
      {item.status === "PROCESSING" && (item.claimedByMe
        ? <Button title="Xác nhận chuyển khoản" onPress={() => open(item, "approve")} />
        : <Caption>Nhân viên khác đang xử lý. Không chuyển khoản lại.</Caption>)}
      {(item.status === "PENDING" || item.claimedByMe) && <Button title="Từ chối" disabled={command.busy} secondary onPress={() => open(item, "reject")} />}
      {item.hasProof && <Button title="Xem chứng từ" secondary disabled={files.busy} onPress={() => void files.run(async () => {
        const { url } = z.object({ url: z.url({ protocol: /^https$/ }) }).parse(
          await api.request(`/admin/customer-withdrawals/${encodeURIComponent(item.id)}/proof`),
        );
        await Linking.openURL(url);
      })} />}
    </Card>)}
    <PageControls page={page} totalPages={Math.max(1, Math.ceil((list.data?.total ?? 0) / 10))} loading={list.isFetching} onChange={setPage} />
    {selection && <BottomSheet title={selection.action === "approve" ? "Xác nhận chuyển khoản" : "Từ chối yêu cầu"} close={() => { if (!command.busy && !files.busy) setSelection(undefined); }}>
      <Title>{money(selection.item.amount)}</Title>
      <Caption>{selection.item.bankName} · {selection.item.bankAccountNumber} · {selection.item.bankAccountName}</Caption>
      {selection.action === "reject" && selection.item.status === "PROCESSING" && <Caption>Chỉ từ chối khi đã kiểm tra chưa chuyển khoản.</Caption>}
      {selection.action === "approve" && <>
        <Field label="Mã giao dịch ngân hàng *" value={reference} onChangeText={value => setReference(value.toUpperCase())} maxLength={100} editable={!command.busy} />
        <Button title={bill?.name || "Đính kèm chứng từ"} secondary disabled={command.busy || files.busy} onPress={() => void files.run(async () => {
          const picked = await DocumentPicker.getDocumentAsync({ type: mimeTypes, copyToCacheDirectory: true });
          if (picked.canceled) return;
          const asset = picked.assets[0];
          if (!asset.size || asset.size > 5 * 1024 * 1024 || !asset.mimeType || !mimeTypes.includes(asset.mimeType))
            throw new Error("Chọn chứng từ PNG, JPG, WebP hoặc PDF tối đa 5 MB.");
          setBill(asset);
        })} />
      </>}
      <Field label={selection.action === "approve" ? "Ghi chú · Tùy chọn" : "Lý do từ chối *"} value={note} onChangeText={setNote} multiline maxLength={500} editable={!command.busy} />
      <ErrorNotice error={command.error || files.error} />
      <Button title={selection.action === "approve" ? "Xác nhận đã chuyển khoản" : "Xác nhận từ chối"} loading={command.busy}
        disabled={files.busy || (selection.action === "approve" ? !bill || !/^[A-Z0-9][A-Z0-9._/ -]{0,99}$/.test(reference.trim()) : note.trim().length < 5)} onPress={submit} />
    </BottomSheet>}
  </Screen>;
}
