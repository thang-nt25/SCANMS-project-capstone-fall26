import { useState } from "react";
import { z } from "zod";
import { Button, Card, Empty, ErrorNotice, Field } from "../../components/ui";
import { useSuccessToast } from "../../components/SuccessToast";
import { SelectField } from "../common/SelectField";
import { QueryState, useResource, useCommand } from "../common/shared";

const Stores = z.array(z.object({ id: z.string(), name: z.string() }));
const Costs = z.object({
  ordersMissingCost: z.array(z.object({ id: z.string(), code: z.string() })),
  samplesMissingCost: z.array(z.string()),
});

export function FinanceCostPanel() {
  const [store, setStore] = useState("");
  const [subject, setSubject] = useState("");
  const [amount, setAmount] = useState("");
  const [evidence, setEvidence] = useState("");
  const stores = useResource("cost-stores", "/stores/all-admin", Stores);
  const costs = useResource("missing-costs", `/stores/${store}/pnl-report`, Costs, Boolean(store));
  const command = useCommand();
  const success = useSuccessToast();
  const options = [
    ...(costs.data?.ordersMissingCost ?? []).map(order => ({ value: `ORDER:${order.id}`, label: `Đơn ${order.code}` })),
    ...(costs.data?.samplesMissingCost ?? []).map(id => ({ value: `SAMPLE:${id}`, label: `Mẫu ${id.slice(0, 8).toUpperCase()}` })),
  ];
  const normalized = amount.trim().replace(",", ".");
  const ready = options.some(row => row.value === subject) && /^\d{1,13}(\.\d{1,2})?$/.test(normalized) && !!evidence.trim();
  return <Card>
    <QueryState loading={stores.isLoading} error={stores.error} retry={() => void stores.refetch()} />
    <SelectField label="Nhãn hàng" value={store} options={(stores.data ?? []).map(row => ({ value: row.id, label: row.name }))}
      disabled={command.busy} onChange={value => { setStore(value); setSubject(""); }} />
    {store && <QueryState loading={costs.isLoading} error={costs.error} retry={() => void costs.refetch()} />}
    {store && costs.data && options.length === 0 && <Empty text="Nhãn hàng đã đủ giá vốn cho các khoản hiện có." />}
    {options.length > 0 && <>
      <SelectField label="Đơn hàng hoặc mẫu thử" value={subject} options={options} onChange={setSubject} disabled={command.busy} />
      <Field label="Giá vốn thực tế (VNĐ)" value={amount} onChangeText={setAmount} maxLength={16} keyboardType="decimal-pad" editable={!command.busy} />
      <Field label="Căn cứ kế toán" value={evidence} onChangeText={setEvidence} maxLength={500} multiline editable={!command.busy} />
      <Button title="Ghi nhận giá vốn" soft loading={command.busy} disabled={!ready} onPress={() => {
        const [subjectType, subjectId] = subject.split(":");
        void command.execute(`/stores/${store}/finance-costs`, "POST",
          { subjectType, subjectId, amount: normalized, evidence: evidence.trim() },
          () => { setSubject(""); setAmount(""); setEvidence(""); success("Đã ghi nhận giá vốn"); });
      }} />
    </>}
    <ErrorNotice error={command.error} />
  </Card>;
}
