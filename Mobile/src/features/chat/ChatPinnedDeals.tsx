import { useState } from "react";
import { Text, View } from "react-native";
import { BottomSheet } from "../../components/BottomSheet";
import { Button, Caption } from "../../components/ui";
import { useMobileNavigation } from "../../navigation/router";
import { statusText, type Deal, type Message } from "../../types/contracts";
import { sharedConversationDeals } from "./deal-card";
import { colors } from "../../theme/tokens";

export function ChatPinnedDeals({ messages, deals, storeId }: { messages: Message[]; deals?: Deal[]; storeId: string }) {
  const [open, setOpen] = useState(false);
  const navigation = useMobileNavigation();
  // As on web, this banner counts deals actually shared in this conversation, not all shop deals.
  const items = deals && sharedConversationDeals(messages, deals, storeId);
  if (!items?.length) return null;
  return <>
    <Button title={`Deal trong hội thoại (${items.length}) · Xem danh sách`} secondary onPress={() => setOpen(true)} />
    {open && <BottomSheet title="Deal trong hội thoại" close={() => setOpen(false)}>
      {items.map(deal => <View key={deal.id} style={{ gap: 6, paddingVertical: 8 }}>
        <Text style={{ color: colors.ink, fontWeight: "700" }}>{deal.product?.title || "Deal của gian hàng"}</Text>
        <Caption>{statusText(deal.closedAt ? "CLOSED" : deal.status)} · {Number(deal.approvedCommissionRate ?? deal.proposedCommissionRate)}% thù lao</Caption>
        <Button title="Xem chi tiết Deal" secondary onPress={() => { setOpen(false); navigation.navigate("Deals", { dealId: deal.id, storeId }); }} />
      </View>)}
    </BottomSheet>}
  </>;
}
