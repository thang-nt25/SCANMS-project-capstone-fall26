import { useState } from "react";
import { Text } from "react-native";
import { z } from "zod";
import { FilterTabs } from "../../components/RecordList";
import { Badge, Button, Card, Empty, Field, Screen, Title } from "../../components/ui";
import { money } from "../../types/contracts";
import { CompactEvidence } from "../common/CompactEvidence";
import { CommandForm, QueryState, useResource, type CommandFormSpec } from "../common/shared";
import { ShopDisputeResponseSchema } from "./shop-dispute-response";

const Dispute = z.object({
  orderId: z.string(),
  externalOrderSn: z.string(),
  finalAmount: z.number(),
  customerName: z.string(),
  orderItems: z.array(z.object({ id: z.string(), quantity: z.number(), product: z.object({ title: z.string() }) })).optional(),
  dispute: z.object({
    status: z.string(), reason: z.string(), customerNotes: z.string().nullish(),
    customerProofVideoUrl: z.string().nullish(), customerProofImages: z.array(z.string()).nullish(),
    storeResponse: z.string().nullish(), storeProofImages: z.array(z.string()).nullish(),
    arbitration: z.object({ ruling: z.string(), notes: z.string() }).nullish(),
  }),
});

export function ShopOrderDisputesScreen() {
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<CommandFormSpec | null>(null);
  const result = useResource("shop-order-disputes", "/orders/admin/disputes", z.array(Dispute));
  const rows = (result.data || []).filter(item => (filter === "ALL" || (filter === "OPENED" ? item.dispute.status === "OPENED" : item.dispute.status !== "OPENED")) && `${item.externalOrderSn} ${item.customerName}`.toLocaleLowerCase("vi").includes(search.trim().toLocaleLowerCase("vi")));
  return <Screen scroll compact>
    <Title>Khiếu nại đơn hàng</Title>
    <FilterTabs label="Trạng thái" value={filter} onChange={setFilter} options={[{ value: "ALL", label: "Tất cả" }, { value: "OPENED", label: "Chờ giải trình" }, { value: "RESOLVED", label: "Đã phân xử" }]} />
    <Field label="Tìm theo đơn hoặc khách hàng" value={search} onChangeText={setSearch} />
    <QueryState loading={result.isLoading} error={result.error} retry={() => void result.refetch()} />
    {!result.isLoading && !result.error && rows.length === 0 && <Empty />}
    {rows.map(item => <Card key={item.orderId}>
      <Title>{item.externalOrderSn}</Title>
      <Text>{item.customerName} · {money(item.finalAmount)}</Text>
      <Badge>{item.dispute.status === "OPENED" ? "Chờ giải trình" : item.dispute.status === "RESOLVED_REFUND" ? "Hoàn tiền khách" : "Đã phân xử"}</Badge>
      <Text>Lý do: {item.dispute.reason}</Text>
      {!!item.dispute.customerNotes && <Text>Khách ghi chú: {item.dispute.customerNotes}</Text>}
      {item.orderItems?.map(line => <Text key={line.id}>{line.product.title} × {line.quantity}</Text>)}
      <CompactEvidence urls={[...(item.dispute.customerProofImages || []), ...(item.dispute.customerProofVideoUrl ? [item.dispute.customerProofVideoUrl] : [])]} />
      {!!item.dispute.storeResponse && <Text>Giải trình của Shop: {item.dispute.storeResponse}</Text>}
      <CompactEvidence urls={item.dispute.storeProofImages || []} />
      {!!item.dispute.arbitration && <Text>Phân xử: {item.dispute.arbitration.notes}</Text>}
      {item.dispute.status === "OPENED" && <Button title={item.dispute.storeResponse ? "Cập nhật giải trình" : "Gửi giải trình"} secondary onPress={() => setForm({
        title: `Giải trình ${item.externalOrderSn}`,
        path: `/orders/${item.orderId}/dispute/respond`, method: "POST",
        successMessage: "Đã gửi giải trình cho hồ sơ khiếu nại",
        fields: [
          { key: "storeResponse", label: "Nội dung giải trình *", initial: item.dispute.storeResponse || "", multiline: true },
          { key: "storeProofImages", label: "URL ảnh chứng cứ (mỗi dòng một URL)", initial: (item.dispute.storeProofImages || []).join("\n"), multiline: true },
        ],
        schema: ShopDisputeResponseSchema,
      })} />}
    </Card>)}
    {form && <CommandForm spec={form} close={() => setForm(null)} />}
  </Screen>;
}
