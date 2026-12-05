import { useState } from "react";
import { Linking, Text } from "react-native";
import { z } from "zod";
import { BottomSheet } from "../../components/BottomSheet";
import { Button, Caption, Card, Empty, ErrorNotice, Field } from "../../components/ui";
import { MessageSchema, type Message } from "../../types/contracts";
import { useOperation } from "../../hooks/useOperation";
import { QueryState, useResource } from "../common/shared";
import { SelectField } from "../common/SelectField";
import { partnershipPreview } from "./deal-card";
import { colors } from "../../theme/tokens";

const Result = z.object({ items: z.array(MessageSchema), nextCursor: z.string().nullish() });
const kinds = [
  { value: "ALL", label: "Mọi loại nội dung" }, { value: "IMAGE", label: "Hình ảnh" },
  { value: "VIDEO", label: "Video" }, { value: "DOCUMENT", label: "Tài liệu" },
];
const senders = [
  { value: "ALL", label: "Mọi người gửi" }, { value: "ME", label: "Tôi" }, { value: "OTHER", label: "Đối tác" },
];

export function ChatExplorerSheet({ conversationId, close }: { conversationId: string; close(): void }) {
  const [filters, setFilters] = useState({ q: "", kind: "ALL", sender: "ALL", from: "", to: "" });
  const [query, setQuery] = useState("");
  const [pages, setPages] = useState<string[]>([]);
  const operation = useOperation();
  const params = new URLSearchParams(query);
  const cursor = pages.at(-1);
  if (cursor) params.set("cursor", cursor);
  const result = useResource("chat-explorer", `/chat/conversations/${conversationId}/explore?${params}`, Result);
  const change = (key: keyof typeof filters, value: string) => setFilters(previous => ({ ...previous, [key]: value }));
  const apply = () => {
    setPages([]);
    setQuery(new URLSearchParams(Object.entries(filters).flatMap(([key, value]) => value.trim() ? [[key, value.trim()]] : [])).toString());
  };
  const openAttachment = (message: Message) => void operation.run(async () => {
    if (!message.mediaUrl?.startsWith("https://")) throw new Error("Địa chỉ tệp không hợp lệ.");
    await Linking.openURL(message.mediaUrl);
  });

  return <BottomSheet title="Tìm tin nhắn và tệp" close={close}>
    <Field label="Từ khóa hoặc tên tệp" value={filters.q} maxLength={200} onChangeText={value => change("q", value)}
      returnKeyType="search" onSubmitEditing={apply} />
    <SelectField label="Loại nội dung" compact options={kinds} value={filters.kind} onChange={value => change("kind", value)} />
    <SelectField label="Người gửi" compact options={senders} value={filters.sender} onChange={value => change("sender", value)} />
    <Field label="Từ ngày (YYYY-MM-DD)" value={filters.from} maxLength={10} onChangeText={value => change("from", value)} />
    <Field label="Đến ngày (YYYY-MM-DD)" value={filters.to} maxLength={10} onChangeText={value => change("to", value)} />
    <Button title="Tìm trong hội thoại" onPress={apply} />
    <QueryState loading={result.isLoading} error={result.error} retry={() => void result.refetch()} />
    <ErrorNotice error={operation.error} />
    {result.data?.items.length === 0 && <Empty text="Không tìm thấy tin nhắn hoặc tệp." />}
    {result.data?.items.map(message => <Card key={message.id}>
      <Caption>{message.sender?.fullName || "Đối tác"} · {new Date(message.createdAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</Caption>
      <Text selectable style={{ color: colors.ink }}>{partnershipPreview(message.messageText) || message.mediaName || "Tệp đính kèm"}</Text>
      {!!message.mediaUrl && <Button title="Mở tệp đính kèm" secondary disabled={operation.busy} onPress={() => openAttachment(message)} />}
    </Card>)}
    {!!pages.length && <Button title="Trang trước" secondary onPress={() => setPages(current => current.slice(0, -1))} />}
    {!!result.data?.nextCursor && <Button title="Trang sau" secondary onPress={() => {
      const next = result.data?.nextCursor;
      if (next && next !== cursor) setPages(current => [...current, next]);
    }} />}
  </BottomSheet>;
}
