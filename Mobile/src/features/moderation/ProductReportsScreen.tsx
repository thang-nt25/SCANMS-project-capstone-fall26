import { useState } from "react";
import { File, Paths } from "expo-file-system";
import { z } from "zod";
import { BottomSheet } from "../../components/BottomSheet";
import { EvidenceViewer } from "../../components/EvidenceViewer";
import { Badge, Button, Caption, Card, Empty, ErrorNotice, Field, PageControls, Screen, Title } from "../../components/ui";
import { useOperation } from "../../hooks/useOperation";
import { api, tokenSession } from "../../services/api";
import { QueryState, useActor, useCommand, useResource } from "../common/shared";
import { SelectField } from "../common/SelectField";
import { reportReasons } from "../catalog/ProductReportSheet";

const report = z.object({
  id: z.string(), reason: z.string(), status: z.string(), createdAt: z.string(),
  details: z.string().nullish(), decisionNote: z.string().nullish(),
  evidenceMime: z.string().nullish(), evidenceVideoMime: z.string().nullish(),
  variantName: z.string().nullish(), variantSku: z.string().nullish(),
  product: z.object({ title: z.string(), sku: z.string().nullish(), store: z.object({ name: z.string() }) }),
});
const decisions = [
  { value: "ESCALATED", label: "Chuyển Admin xem xét" },
  { value: "DISMISSED", label: "Không phát hiện vi phạm" },
  { value: "CORRECTION_REQUESTED", label: "Yêu cầu shop chỉnh sửa" },
  { value: "HIDDEN", label: "Ẩn sản phẩm" },
];
const statuses = [{ value: "PENDING", label: "Chờ xử lý" }, ...decisions];
const reasonLabel = (code: string) => reportReasons.find(reason => reason.value === code)?.label || code;
const statusLabel = (code: string) => statuses.find(status => status.value === code)?.label || code;

export function ProductReportsScreen() {
  const { user } = useActor();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState<z.infer<typeof report> | null>(null);
  const [decision, setDecision] = useState("");
  const [note, setNote] = useState("");
  const [evidence, setEvidence] = useState<{ url: string; kind: "video" | "image" } | null>(null);
  const command = useCommand();
  const media = useOperation();
  const list = useResource("product-reports", `/product-reports?page=${page}${status ? `&status=${status}` : ""}`,
    z.object({ items: z.array(report), total: z.number(), pageSize: z.number().positive() }));
  const admin = user.role === "SYSTEM_ADMIN";
  const viewEvidence = (kind: "video" | "image") => void media.run(async () => {
    if (!selected) return;
    const token = tokenSession.get();
    const mime = kind === "video" ? "video/mp4" : "image/webp";
    const data = await api.binary(`/product-reports/${encodeURIComponent(selected.id)}/evidence${kind === "video" ? "/video" : ""}`, { mime });
    const file = new File(Paths.cache, `scanms-report-${Date.now()}.${kind === "video" ? "mp4" : "webp"}`);
    try {
      file.write(data);
      const base64 = await file.base64();
      if (token && token === tokenSession.get()) setEvidence({ url: `data:${mime};base64,${base64}`, kind });
    } finally {
      if (file.exists) file.delete();
    }
  });
  return <Screen scroll>
    <SelectField label="Trạng thái" value={status} options={[{ value: "", label: "Đang xử lý" }, { value: "ALL", label: "Tất cả" }, ...statuses]} onChange={value => { setStatus(value); setPage(1); }} />
    <QueryState loading={list.isLoading} error={list.error} retry={() => void list.refetch()} />
    {list.data?.items.length === 0 && <Empty text="Chưa có báo cáo phù hợp." />}
    {list.data?.items.map(item => <Card key={item.id}>
      <Title>{item.product.title}</Title>
      <Caption>{item.product.store.name} · {reasonLabel(item.reason)}</Caption>
      <Badge>{statusLabel(item.status)}</Badge>
      <Button title="Xem báo cáo" secondary onPress={() => { setSelected(item); setDecision(""); setNote(""); command.clearError(); media.clearError(); }} />
    </Card>)}
    <PageControls page={page} totalPages={Math.max(1, Math.ceil((list.data?.total ?? 0) / (list.data?.pageSize ?? 20)))} loading={list.isFetching} onChange={setPage} />
    {selected && !evidence && <BottomSheet title="Chi tiết báo cáo" close={() => { if (!media.busy && !command.busy) setSelected(null); }}>
      <Title>{selected.product.title}</Title>
      <Caption>{selected.product.store.name}{selected.product.sku ? ` · SKU ${selected.product.sku}` : ""}</Caption>
      <Caption>Phân loại: {selected.variantName || "Chưa chọn"}{selected.variantSku ? ` · ${selected.variantSku}` : ""}</Caption>
      <Caption>{reasonLabel(selected.reason)} · {new Date(selected.createdAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</Caption>
      {selected.details && <Caption>{selected.details}</Caption>}
      {selected.evidenceMime && <Button title="Xem ảnh bằng chứng" secondary onPress={() => viewEvidence("image")} disabled={media.busy || command.busy} />}
      {selected.evidenceVideoMime && <Button title="Xem video bằng chứng" secondary onPress={() => viewEvidence("video")} disabled={media.busy || command.busy} />}
      <ErrorNotice error={media.error || command.error} />
      {selected.decisionNote && <Caption>Kết quả xử lý: {selected.decisionNote}</Caption>}
      {(selected.status === "PENDING" || (admin && selected.status === "ESCALATED")) && <>
        <SelectField label="Quyết định" value={decision} options={decisions.filter(option =>
          (admin || option.value !== "HIDDEN") && (selected.status !== "ESCALATED" || option.value !== "ESCALATED")
        )} onChange={setDecision} disabled={command.busy} />
        <Field label="Lý do xử lý" value={note} onChangeText={setNote} maxLength={1000} multiline editable={!command.busy} />
        <Button title="Lưu quyết định" loading={command.busy} disabled={!decision || note.trim().length < 3 || media.busy}
          onPress={() => void command.execute(`/product-reports/${encodeURIComponent(selected.id)}`, "PATCH", { decision, note: note.trim() }, () => setSelected(null))} />
      </>}
    </BottomSheet>}
    {evidence && <EvidenceViewer {...evidence} close={() => setEvidence(null)} />}
  </Screen>;
}
