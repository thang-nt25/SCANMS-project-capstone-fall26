import { useState } from "react";
import { Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { Button, Caption, ErrorNotice } from "../../components/ui";
import { useAuth } from "../auth/AuthProvider";
import { useMobileNavigation } from "../../navigation/router";
import { api } from "../../services/api";
import { PaginationSchema, type Conversation, type Cooperation, type Deal } from "../../types/contracts";
import { CouponProposalSheet } from "../coupons/CouponProposalSheet";
import { colors } from "../../theme/tokens";

// Fetch counts only for the shop currently opened; never equate unread with total messages.
const ProductCount = z.object({ pagination: PaginationSchema });
const Samples = z.array(z.object({ id: z.string() }));
export function KolShopWorkspace({ storeId, name, relationship, conversation, deals, onChat, beforeNavigate, showDeals = true }: {
  storeId: string; name: string; relationship?: Cooperation; conversation?: Conversation;
  deals?: Deal[]; onChat?(): void; beforeNavigate?(): void; showDeals?: boolean;
}) {
  const navigation = useMobileNavigation();
  const { session } = useAuth();
  const [proposal, setProposal] = useState(false);
  const approved = relationship?.status === "APPROVED";
  const productCount = useQuery({
    queryKey: [session!.user.id, "partner-product-count", storeId],
    queryFn: async ({ signal }) => ProductCount.parse(await api.request(`/products?storeId=${encodeURIComponent(storeId)}&limit=1`, { signal })).pagination.total,
    refetchInterval: 30000,
  });
  const samples = useQuery({
    queryKey: [session!.user.id, "partner-sample-count", storeId],
    queryFn: async ({ signal }) => Samples.parse(await api.request(`/sample-requests/my?storeId=${encodeURIComponent(storeId)}`, { signal })).length,
    refetchInterval: 30000,
  });
  const shopDeals = deals?.filter(deal => deal.store?.id === storeId);
  const count = (value?: number) => value === undefined ? "—" : String(value);
  return <View style={{ gap: 8 }}>
    <View style={{ flexDirection: "row", gap: 8 }}>
      <View style={{ flex: 1 }}><Button title="Đề xuất Deal" soft disabled={!approved} onPress={() => { beforeNavigate?.(); navigation.navigate("DealEditor", { storeId }); }} /></View>
      <View style={{ flex: 1 }}><Button title="Xin mã ưu đãi" secondary disabled={!approved} onPress={() => setProposal(true)} /></View>
    </View>
    {!approved && <Caption>Cần liên kết hợp tác trước khi đề xuất Deal hoặc xin mã ưu đãi.</Caption>}
    <View style={{ flexDirection: "row", gap: 6 }}>
      {onChat && <View style={{ flex: 1 }}><Button title={`Tin nhắn (${count(conversation?.messageCount)})`} secondary onPress={onChat} /></View>}
      <View style={{ flex: 1 }}><Button title={`Sản phẩm (${count(productCount.data)})`} secondary onPress={() => { beforeNavigate?.(); navigation.navigate("Business", { feature: "partner-products", storeId }); }} /></View>
      <View style={{ flex: 1 }}><Button title={`Hàng mẫu (${count(samples.data)})`} secondary onPress={() => { beforeNavigate?.(); navigation.navigate("Business", { feature: "samples", storeId }); }} /></View>
    </View>
    {!onChat && <Caption>{conversation?.messageCount === undefined ? "Chưa có tổng số tin nhắn" : `${conversation.messageCount} tin nhắn trong hội thoại`}</Caption>}
    {showDeals && <Button title={`Deal của shop (${count(shopDeals?.length)}) · Xem danh sách`} secondary onPress={() => { beforeNavigate?.(); navigation.navigate("Deals", { storeId }); }} />}
    <ErrorNotice error={productCount.error || samples.error} retry={() => { void productCount.refetch(); void samples.refetch(); }} />
    {(productCount.isLoading || samples.isLoading) && <Text style={{ color: colors.muted, fontSize: 11 }}>Đang tải số liệu của gian hàng…</Text>}
    {proposal && <CouponProposalSheet stores={[{ id: storeId, name }]} initialStoreId={storeId} fixedStore loading={false} error={null} retry={() => {}} close={() => setProposal(false)} />}
  </View>;
}
