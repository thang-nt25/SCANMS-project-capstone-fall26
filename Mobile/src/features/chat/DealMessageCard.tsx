import { Text, View } from "react-native";
import { Button, Caption } from "../../components/ui";
import { dealKpiDisplay } from "../deals/deal-policy";
import type { parseDealCard } from "./deal-card";
import { useMobileNavigation } from "../../navigation/router";
import { statusText, type Deal } from "../../types/contracts";

export function DealMessageCard({ card, deal }: { card: NonNullable<ReturnType<typeof parseDealCard>>; deal?: Deal }) {
  const navigation = useMobileNavigation();
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ fontWeight: "700" }}>
        {card.productTitle || "Thỏa thuận VIP"}
      </Text>
      {card.storeName && <Caption>{card.storeName}</Caption>}
      {card.proposedCommissionRate != null && (
        <Text>Thù lao đề nghị: {card.proposedCommissionRate}%</Text>
      )}
      {(card.targetOrders != null || card.targetRevenue != null) && (
        <Caption>
          {dealKpiDisplay(card).label}: {dealKpiDisplay(card).value}
        </Caption>
      )}
      {card.commitmentDays != null && (
        <Caption>Kỳ cam kết: {card.commitmentDays} ngày</Caption>
      )}
      {card.couponTerms?.discountPercent != null && (
        <Caption>
          Mã độc quyền: giảm {card.couponTerms.discountPercent}%
        </Caption>
      )}
      {card.salesCommitment && (
        <Text numberOfLines={3}>{card.salesCommitment}</Text>
      )}
      {deal && <Caption>{statusText(deal.closedAt ? "CLOSED" : deal.status)}</Caption>}
      <Button
        title="Xem thỏa thuận"
        secondary
        onPress={() =>
          navigation.navigate("Deals", { dealId: card.proposalId })
        }
      />
    </View>
  );
}
