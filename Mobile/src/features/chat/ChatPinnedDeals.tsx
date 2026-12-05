import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { BottomSheet } from "../../components/BottomSheet";
import { Button, Caption } from "../../components/ui";
import { useMobileNavigation } from "../../navigation/router";
import { statusText, type Deal, type Message } from "../../types/contracts";
import { pendingConversationDeals } from "./deal-card";
import { colors } from "../../theme/tokens";
import { Icon } from "../../components/commerce";

export function ChatPinnedDeals({ messages, deals, storeId }: { messages: Message[]; deals?: Deal[]; storeId: string }) {
  const items = pendingConversationDeals(messages, deals ?? [], storeId);
  return items.length > 0 ? <PendingDeals items={items} storeId={storeId} /> : null;
}

function PendingDeals({ items, storeId }: { items: Deal[]; storeId: string }) {
  const [open, setOpen] = useState(false);
  const navigation = useMobileNavigation();
  return <>
    <Pressable accessibilityRole="button" onPress={() => setOpen(true)}
      style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 10 }}>
      <Icon name="file-text" color={colors.strong} size={15} />
      <Text style={{ flex: 1, color: colors.ink, fontSize: 12 }}>Deal chờ xử lý ({items.length})</Text>
      <Icon name="chevron-right" color={colors.muted} size={15} />
    </Pressable>
    {open && <BottomSheet title="Deal chờ xử lý" close={() => setOpen(false)}>
      {items.map(deal => <View key={deal.id} style={{ gap: 6, paddingVertical: 8 }}>
        <Text style={{ color: colors.ink, fontWeight: "700" }}>{deal.product?.title || "Deal của gian hàng"}</Text>
        <Caption>{statusText(deal.closedAt ? "CLOSED" : deal.status)} · {Number(deal.approvedCommissionRate ?? deal.proposedCommissionRate)}% thù lao</Caption>
        <Button title="Xem chi tiết Deal" secondary onPress={() => { setOpen(false); navigation.navigate("Deals", { dealId: deal.id, storeId }); }} />
      </View>)}
    </BottomSheet>}
  </>;
}
