import { Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import type { z } from "zod";
import { BottomSheet } from "../../components/BottomSheet";
import { ProductPhoto } from "../../components/ProductPhoto";
import { Button, Caption, ErrorNotice, Loading } from "../../components/ui";
import { colors as c } from "../../theme/tokens";
import { money } from "../../types/contracts";
import { api } from "../../services/api";
import { useAuth } from "../auth/AuthProvider";
import { useMobileNavigation } from "../../navigation/router";
import { WalletDealProgressSchema, type WalletSummarySchema } from "./wallet-contracts";
import { walletAllocation, walletStoreRows } from "./wallet-allocation";
type Wallet = z.infer<typeof WalletSummarySchema>;
type Deal = NonNullable<Wallet["activeDeals"]>[number];
const states: Record<string, string> = { PENDING: "Chờ Shop chấp thuận", PENDING_ADMIN_APPROVAL: "Chờ Admin duyệt Deal", ACTIVE: "Đang thực hiện", SETTLING: "Chờ đối soát", ACHIEVED: "Đã đạt KPI", REVIEW_REQUIRED: "Cần xem xét", CLOSED: "Đã đóng", LEGACY: "Cam kết cũ", REJECTED: "Đã từ chối" };
const display = (value?: string | number) => value === undefined ? "Chưa có phân bổ" : money(value);
function DetailValue({ label, value }: { label: string; value: string }) {
  return <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 10 }}><Text style={{ color: c.muted, fontSize: 12, flex: 1 }}>{label}</Text><Text style={{ color: c.ink, fontSize: 14, fontWeight: "700", flexShrink: 1, textAlign: "right" }}>{value}</Text></View>;
}
function DealProgress({ deal, close }: { deal: Deal; close(): void }) {
  const { session } = useAuth(), navigation = useMobileNavigation();
  const result = useQuery({ queryKey: [session!.user.id, "wallet-deal-progress", deal.id], queryFn: async ({ signal }) => WalletDealProgressSchema.parse(await api.request(`/affiliate-deals/${encodeURIComponent(deal.id)}/progress`, { signal })), refetchInterval: 30000 });
  const data = result.data;
  const revenue = data?.targetRevenue !== undefined && data.targetRevenue > 0;
  const target = revenue ? money(data!.targetRevenue!) : (data?.targetOrders ?? deal.targetOrders) != null ? `${data?.targetOrders ?? deal.targetOrders} đơn` : deal.targetRevenue ? money(deal.targetRevenue) : "Chưa thiết lập";
  const deadline = data?.endsAt || deal.commitmentEndsAt;
  const percent = data ? Math.min(100, Math.max(0, data.percent)) : 0;
  return <View style={{ borderWidth: 1, borderColor: c.line, borderRadius: 14, padding: 13, gap: 10, backgroundColor: c.white }}>
    <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}><ProductPhoto uri={deal.product?.imageUrl?.startsWith("/assets/") ? `https://scanms.io.vn${deal.product.imageUrl}` : deal.product?.imageUrl} resizeMode="contain" style={{ width: 42, height: 42, borderRadius: 10 }} /><View style={{ flex: 1, gap: 4 }}><Text style={{ fontWeight: "700", color: c.ink, fontSize: 13 }}>{deal.product?.title || "Sản phẩm Deal"}</Text><Caption>{deal.store.name}</Caption></View></View>
    <Caption>{data ? states[data.state] || data.state : result.error ? "Chưa tải được tiến độ" : "Đang kiểm tra tiến độ"}</Caption>
    <DetailValue label="Mức Deal" value={`${Number(deal.approvedCommissionRate ?? deal.proposedCommissionRate)}%`} />
    <DetailValue label="KPI cam kết" value={target} />
    <DetailValue label="Hạn hoàn thành" value={deadline ? new Date(deadline).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "Chưa thiết lập"} />
    {result.isLoading && <Loading />}
    <ErrorNotice error={result.error} retry={() => void result.refetch()} />
    {data && <>
      <DetailValue label="Đã đạt" value={revenue ? money(data.validRevenue || 0) : `${data.completedOrders} đơn`} />
      <View accessibilityRole="progressbar" accessibilityLabel="Tiến độ KPI Deal" accessibilityValue={{ min: 0, max: 100, now: percent }} style={{ height: 7, borderRadius: 5, overflow: "hidden", backgroundColor: c.line }}><View style={{ width: `${percent}%`, height: "100%", backgroundColor: c.brand }} /></View>
      <Caption>{data.percent.toLocaleString("vi-VN")}% KPI · {revenue ? `${money(data.pendingRevenue || 0)} chờ đối soát` : `${data.pendingOrders} đơn chờ đối soát · Còn thiếu ${data.missingOrders} đơn`}</Caption>
      {data.settlementEndsAt && <Caption>Hạn đối soát: {new Date(data.settlementEndsAt).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</Caption>}
      {data.baseCommissionEarned !== undefined && <DetailValue label="Tiêu chuẩn đã ghi nhận" value={money(data.baseCommissionEarned)} />}
      {data.vipRebateEscrow !== undefined && <DetailValue label="Chênh lệch đang giữ" value={money(data.vipRebateEscrow)} />}
    </>}
    <Button title="Xem thỏa thuận Deal" secondary onPress={() => { close(); navigation.navigate("Deals", { dealId: deal.id, storeId: deal.storeId }); }} />
  </View>;
}
export function WalletStoreDetails({ wallet, storeId, close, onHistory }: { wallet: Wallet; storeId?: string; close(): void; onHistory(): void }) {
  const selected = walletStoreRows(wallet).find(store => store.storeId === storeId);
  const allocation = walletAllocation(wallet);
  const deals = wallet.activeDeals?.filter(deal => !storeId || deal.storeId === storeId) || [];
  return <BottomSheet title={selected ? "Đối soát thu nhập" : "Điều kiện mở khóa Deal"} close={close}>
    {selected && <View style={{ gap: 12 }}><Text style={{ fontSize: 16, fontWeight: "700", color: c.ink }}>{selected.storeName}</Text><DetailValue label="Có thể rút" value={money(selected.availableBalance)} /><DetailValue label="Chờ đối soát" value={money(selected.pendingBalance)} /><DetailValue label="Deal đang giữ" value={display(selected.conditionalDealEscrowBalance)} /></View>}
    {!selected && !allocation.matches && <View style={{ padding: 12, gap: 9, borderRadius: 12, backgroundColor: c.soft }}><Caption>Phân bổ theo cửa hàng chưa khớp đầy đủ với tổng ví. Cần kiểm tra giao dịch trước khi xác nhận số liệu.</Caption><DetailValue label="Deal theo cửa hàng" value={allocation.complete ? money(allocation.allocatedDeal) : "Chưa đủ phân bổ"} /><DetailValue label="Deal trên tổng ví" value={display(wallet.conditionalDealEscrowBalance)} /></View>}
    <View style={{ padding: 13, borderRadius: 12, backgroundColor: c.soft, gap: 7 }}><Text style={{ color: c.ink, fontWeight: "700" }}>Thù lao tiêu chuẩn · 10% + bậc</Text><Caption>Mở khóa sau 14 ngày từ khi giao thành công, không có đổi trả.</Caption><Text style={{ color: c.ink, fontWeight: "700" }}>Chênh lệch · Deal% − mức tiêu chuẩn</Text><Caption>Chỉ mở khóa khi đủ KPI và qua đối soát 14 ngày. Deal không cộng dồn với bậc.</Caption></View>
    <Text style={{ color: c.ink, fontWeight: "700" }}>Deal đã được duyệt · {deals.length}</Text>
    {!deals.length && <Caption>Chưa có Deal đã duyệt trong phạm vi này.</Caption>}
    {deals.map(deal => <DealProgress key={deal.id} deal={deal} close={close} />)}
    <Button title="Xem giao dịch" secondary onPress={() => { close(); onHistory(); }} />
  </BottomSheet>;
}
