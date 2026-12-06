import { Text, View } from "react-native";
import { Button, Caption } from "../../components/ui";
import { Icon } from "../../components/commerce";
import { colors } from "../../theme/tokens";
import { useMobileNavigation } from "../../navigation/router";
import { parseCouponCard } from "./deal-card";
import { couponStatusText } from "../coupons/coupon-policy";

export function CouponMessageCard({ text }: { text: string }) {
  const card = parseCouponCard(text), navigation = useMobileNavigation();
  if (!card) return null;
  return <View style={{ gap: 10, minWidth: 190 }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Icon name="tag" size={18} color={colors.strong} />
      <Text style={{ fontWeight: "700", color: colors.ink }}>Mã ưu đãi KOC</Text>
    </View>
    <Text selectable style={{ fontSize: 19, fontWeight: "700", color: colors.strong }}>{card.code || "Đề xuất mã"}</Text>
    {card.storeName && <Caption>{card.storeName}</Caption>}
    <Caption>{card.productNames?.join(" · ") || (card.scopeType === "STORE_WIDE" ? "Toàn cửa hàng" : "Sản phẩm theo đề xuất")}</Caption>
    {card.status && <Caption>Lúc gửi · {couponStatusText(card.status)}</Caption>}
    <Button title="Xem mã ưu đãi" secondary onPress={() => navigation.navigate("Business", { feature: "coupons", storeId: card.storeId })} />
  </View>;
}
