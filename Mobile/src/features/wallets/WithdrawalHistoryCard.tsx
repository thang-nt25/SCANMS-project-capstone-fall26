import { Pressable, Text, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import type { z } from "zod";
import { WithdrawalRecordSchema } from "./wallet-contracts";
import { money } from "../../types/contracts";
import { colors as c } from "../../theme/tokens";
import { Icon } from "../../components/commerce";
import { Button, Caption, ErrorNotice } from "../../components/ui";
import { useOperation } from "../../hooks/useOperation";
import { useSuccessToast } from "../../components/SuccessToast";
import { isSandboxPayout } from "../payouts/gateway-contract";
import { payoutDeduction } from "../payouts/payout-deduction";
import { payoutDisplayCode, withdrawalStatusLabels } from "./withdrawal-presentation";
import { PayoutDocuments } from "./PayoutDocuments";
export function WithdrawalHistoryCard({ item, open }: { item: z.infer<typeof WithdrawalRecordSchema>; open(): void }) {
  const operation = useOperation(), toast = useSuccessToast();
  const rejected = item.status === "REJECTED";
  const refunded = rejected && Number(item.refundedAmount || 0) > 0;
  const deduction = payoutDeduction(item, isSandboxPayout(item));
  const code = payoutDisplayCode(item.id, item.createdAt);
  return <View style={{ backgroundColor: c.white, borderWidth: 1, borderColor: c.line, borderRadius: 16, padding: 15, gap: 12 }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Text selectable style={{ fontSize: 12, fontWeight: "700", color: c.ink, flex: 1 }}>{code}</Text><Pressable accessibilityRole="button" accessibilityLabel={`Sao chép mã ${code}`} onPress={() => void operation.run(async () => { await Clipboard.setStringAsync(item.id); toast("Đã sao chép mã yêu cầu"); })} style={{ width: 40, height: 40, justifyContent: "center", alignItems: "center" }}><Icon name="copy" size={16} color={c.strong} /></Pressable></View>
    <Caption>{new Date(item.createdAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" })}</Caption>
    <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}><Icon name="shopping-bag" size={15} color={c.muted} /><Text style={{ color: c.muted, fontSize: 12, flex: 1 }}>{item.store?.name || "Toàn bộ ví khả dụng"}</Text></View>
    <View style={{ padding: 13, gap: 9, borderRadius: 12, backgroundColor: c.soft }}>
      <Text style={{ fontSize: 11, color: c.muted }}>{rejected ? refunded ? "Đã hoàn về ví" : "Số tiền yêu cầu" : item.status === "APPROVED" ? "Thực nhận" : "Thực nhận dự kiến"}</Text>
      <Text style={{ fontSize: 25, lineHeight: 33, color: c.ink, fontWeight: "800" }}>{rejected ? money(refunded ? item.refundedAmount! : item.amount) : item.taxCalculated ? money(item.netAmount) : "Chưa xác định"}</Text>
      {!rejected && <View style={{ flexDirection: "row", gap: 10 }}><View style={{ flex: 1, gap: 4 }}><Caption>Yêu cầu</Caption><Text style={{ color: c.ink, fontWeight: "600" }}>{money(item.amount)}</Text></View><View style={{ flex: 1, alignItems: "flex-end", gap: 4 }}><Caption>{deduction.label}</Caption><Text style={{ color: c.ink, fontWeight: "600" }}>{item.taxCalculated ? money(deduction.amount) : "Chưa tính"}</Text></View></View>}
      {rejected && !refunded && <Caption>Chưa xác nhận hoàn tiền</Caption>}
    </View>
    <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}><Icon name={rejected ? "alert-circle" : item.status === "APPROVED" ? "check-circle" : "clock"} size={15} color={rejected ? c.danger : c.strong} /><Text style={{ fontSize: 12, fontWeight: "600", color: rejected ? c.danger : c.strong }}>{withdrawalStatusLabels[item.status] || item.status}{item.status === "APPROVED" && isSandboxPayout(item) ? " · Sandbox" : ""}</Text></View>
    {rejected && item.rejectedReason && <Caption>Lý do: {item.rejectedReason}</Caption>}
    <Button title="Xem chi tiết yêu cầu" secondary onPress={open} />
    {item.status === "APPROVED" && <PayoutDocuments payout={item} />}
    <ErrorNotice error={operation.error} />
  </View>;
}
