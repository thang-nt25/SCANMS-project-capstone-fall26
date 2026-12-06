import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon } from "../../components/commerce";
import { colors } from "../../theme/tokens";
import { money } from "../../types/contracts";
import { couponStatusText as statusText } from "./coupon-policy";
import type { Coupon } from "./coupon-contracts";
import { ProductPhoto } from "../../components/ProductPhoto";
import { useQuery } from "@tanstack/react-query";
import { CouponSchema } from "./coupon-contracts";
import { api } from "../../services/api";
import { BottomSheet } from "../../components/BottomSheet";
import { Caption, ErrorNotice, Loading } from "../../components/ui";
import { effectiveCouponStatus } from "./kol-coupon-workspace";
import { useAuth } from "../auth/AuthProvider";

export function KolCouponCard({ coupon, copied, busy, copy, requestCancellation, remove }: {
  coupon: Coupon;
  copied: boolean; busy: boolean; copy(): void; requestCancellation?: () => void; remove?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const { session } = useAuth();
  const detail = useQuery({
    queryKey: [session?.user.id, "kol-coupon-detail", coupon.id],
    queryFn: async ({ signal }) => CouponSchema.parse(await api.request(`/collaborator/coupons/${coupon.id}`, { signal })),
    enabled: detailsOpen,
    staleTime: 0,
  });
  const status = effectiveCouponStatus(coupon);
  const scope = coupon.scopeType === "PRODUCTS"
    ? coupon.couponProducts?.map(row => row.product.title).join(", ") || "Sản phẩm được chỉ định"
    : coupon.scopeType === "STORE_WIDE" ? "Toàn cửa hàng" : coupon.scopeType === "CATEGORIES" ? coupon.couponCategories?.map(row => row.categoryName).join(", ") || "Ngành hàng được chỉ định" : undefined;
  return <View style={s.card}>
    <View style={s.top}><View style={s.icon}><Icon name="tag" size={20} color={colors.strong} /></View><View style={{ flex: 1, gap: 4 }}><Text style={s.store}>{coupon.store?.name || "Gian hàng đối tác"}</Text><Text selectable style={s.code}>{coupon.code || coupon.displayCode || "Đang cấp mã"}</Text></View></View>
    <View style={s.benefit}><View style={{ flex: 1 }}><Text style={s.discount}>{coupon.discountValue == null ? "Chờ duyệt mức giảm" : coupon.discountType === "PERCENTAGE" ? `Giảm ${coupon.discountValue}%` : `Giảm ${money(coupon.discountValue)}`}</Text></View><View style={s.badge}><Text style={s.status}>{status ? statusText(status) : "Chưa rõ trạng thái"}</Text></View></View>
    <Detail label="Đơn tối thiểu" value={Number(coupon.minimumOrderAmount || 0) > 0 ? money(coupon.minimumOrderAmount!) : "Không yêu cầu"} />
    <Detail label="Hết hạn" value={coupon.expiresAt ? new Date(coupon.expiresAt).toLocaleDateString("vi-VN") : "Không giới hạn"} />
    <Detail label="Lượt đã áp dụng" value={`${coupon.usageCount ?? 0} lượt`} />
    <Detail label="Doanh số" value={coupon.totalSales == null ? "Chưa có dữ liệu" : money(coupon.totalSales)} />
    <Detail label="Thù lao dự kiến" value={coupon.totalCommission == null ? "Chưa có dữ liệu" : money(coupon.totalCommission)} />
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} style={s.detailsTrigger}><View style={s.row}><Icon name="info" size={14} color={colors.muted} /><Text style={s.detailLabel}>Điều kiện áp dụng</Text></View><Icon name={expanded ? "chevron-up" : "chevron-down"} size={16} color={colors.muted} /></Pressable>
    {expanded && <View style={s.details}>
      {coupon.scopeType === "PRODUCTS" && coupon.couponProducts?.length ? coupon.couponProducts.map(({ product }) => (
        <View key={product.id} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <ProductPhoto uri={product.imageUrl} resizeMode="contain" style={{ width: 40, height: 40, borderRadius: 8 }} />
          <Text style={{ flex: 1, fontSize: 12, color: colors.ink }}>{product.title}</Text>
        </View>
      )) : scope && <Detail label="Phạm vi áp dụng" value={scope} />}
      <Detail label="Đơn tối thiểu" value={coupon.minimumOrderAmount === undefined ? "Chưa ghi nhận" : coupon.minimumOrderAmount === null || Number(coupon.minimumOrderAmount) === 0 ? "Không yêu cầu" : money(coupon.minimumOrderAmount)} />
      <Detail label="Giảm tối đa" value={coupon.maximumDiscountAmount === undefined ? "Chưa ghi nhận" : coupon.maximumDiscountAmount === null ? "Không giới hạn" : money(coupon.maximumDiscountAmount)} />
      <Detail label="Hạn sử dụng" value={coupon.expiresAt ? new Date(coupon.expiresAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour12: false }) : "Không giới hạn"} />
      {coupon.blockedReason && <Detail label="Lý do hủy / khóa mã" value={coupon.blockedReason} />}
      {coupon.rejectedReason && <Detail label="Lý do từ chối" value={coupon.rejectedReason} />}
      {coupon.pendingPolicy && <Text style={s.small}>Chỉnh sửa đang chờ System Manager duyệt.</Text>}
    </View>}
    <View style={s.actions}>
      {requestCancellation && <Pressable accessibilityRole="button" disabled={busy} onPress={requestCancellation}
        style={[s.action, busy && s.disabled]}><Text style={[s.actionText, { color: colors.danger }]}>Yêu cầu hủy mã</Text></Pressable>}
      {remove && <Pressable accessibilityRole="button" disabled={busy} onPress={remove} style={s.action}><Text style={[s.actionText, { color: colors.danger }]}>{status !== "REJECTED" ? "Hủy đề xuất" : "Xóa mã"}</Text></Pressable>}
      <Pressable accessibilityRole="button" disabled={busy || !(coupon.code || coupon.displayCode)} onPress={copy} style={[s.action, s.primary, busy && s.disabled]}><Icon name={copied ? "check" : "copy"} size={15} color={colors.strong} /><Text style={s.actionText}>{copied ? "Đã sao chép" : "Sao chép mã"}</Text></Pressable>
    </View>
    <Pressable accessibilityRole="button" style={s.action} onPress={() => setDetailsOpen(true)}><Text style={s.actionText}>Xem chi tiết</Text></Pressable>
    {detailsOpen && <BottomSheet title={`Chi tiết mã ${coupon.displayCode || coupon.code || ""}`} close={() => setDetailsOpen(false)}>
      {detail.isLoading && <Loading />}
      <ErrorNotice error={detail.error} retry={() => void detail.refetch()} />
      {detail.data && <>
        <Caption>{detail.data.store?.name}</Caption>
        <Caption>{statusText(effectiveCouponStatus(detail.data))}</Caption>
        <Detail label="Phạm vi áp dụng" value={detail.data.scopeType === "STORE_WIDE" ? "Toàn cửa hàng" : detail.data.scopeType === "CATEGORIES" ? detail.data.couponCategories?.map(row => row.categoryName).join(", ") || "Ngành hàng được chỉ định" : detail.data.couponProducts?.map(row => row.product.title).join(", ") || "Sản phẩm được chỉ định"} />
        <Detail label="Đơn tối thiểu" value={Number(detail.data.minimumOrderAmount || 0) > 0 ? money(detail.data.minimumOrderAmount!) : "Không yêu cầu"} />
        <Detail label="Hết hạn" value={detail.data.expiresAt ? new Date(detail.data.expiresAt).toLocaleDateString("vi-VN") : "Không giới hạn"} />
        <Detail label="Ngày bắt đầu" value={detail.data.startsAt ? new Date(detail.data.startsAt).toLocaleDateString("vi-VN") : "Không ấn định"} />
        <Detail label="Giảm tối đa" value={detail.data.maximumDiscountAmount == null ? "Không giới hạn" : money(detail.data.maximumDiscountAmount)} />
        <Detail label="Ngày tạo" value={detail.data.createdAt ? new Date(detail.data.createdAt).toLocaleDateString("vi-VN") : "Chưa có dữ liệu"} />
        {detail.data.approvedAt && <Detail label="Ngày duyệt" value={new Date(detail.data.approvedAt).toLocaleDateString("vi-VN")} />}
        {detail.data.rejectedReason && <Detail label="Lý do từ chối" value={detail.data.rejectedReason} />}
        {detail.data.blockedReason && <Detail label="Lý do xử lý / yêu cầu hủy" value={detail.data.blockedReason} />}
        <Text style={s.code}>Lượt sử dụng gần đây</Text>
        {detail.data.usageHistoryTotal != null && <Caption>{detail.data.usageHistoryTotal} lượt</Caption>}
        {!detail.data.usageHistory?.length && <Caption>{detail.data.usageHistory ? "Chưa có lượt sử dụng" : "Chưa có dữ liệu lịch sử"}</Caption>}
        {detail.data.usageHistory?.map(row => <View key={row.id} style={s.details}>
          <Detail label={new Date(row.createdAt).toLocaleDateString("vi-VN")} value={money(row.discountAmount)} />
          <Caption>{({ USED: "Đã dùng", RESERVED: "Đang giữ lượt", CANCELLED: "Đã hủy", PARTIALLY_REFUNDED: "Hoàn một phần", REFUNDED: "Đã hoàn tiền" } as Record<string, string>)[row.status] || row.status}</Caption>
        </View>)}
      </>}
    </BottomSheet>}
  </View>;
}
function Detail({ label, value }: { label: string; value: string }) { return <View style={s.detailRow}><Text style={s.small}>{label}</Text><Text style={s.detailValue}>{value}</Text></View>; }
const s = StyleSheet.create({
  card: { padding: 13, gap: 11, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 16 },
  top: { flexDirection: "row", alignItems: "center", gap: 10 }, icon: { width: 38, height: 38, borderRadius: 11, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  code: { fontSize: 16, fontWeight: "700", color: colors.ink }, store: { fontSize: 11, color: colors.muted },
  benefit: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
  discount: { fontSize: 21, fontWeight: "700", color: colors.strong }, small: { fontSize: 11, lineHeight: 17, color: colors.muted },
  badge: { flexShrink: 1, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 8, backgroundColor: colors.soft, borderWidth: 1, borderColor: colors.brandBorder }, status: { fontSize: 10, color: colors.strong, fontWeight: "600" },
  row: { flexDirection: "row", alignItems: "center", gap: 6 }, detailsTrigger: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 32 }, detailLabel: { fontSize: 12, color: colors.muted },
  details: { padding: 10, gap: 7, backgroundColor: colors.canvas, borderRadius: 10 }, detailRow: { flexDirection: "row", justifyContent: "space-between", gap: 10 }, detailValue: { flexShrink: 1, textAlign: "right", fontSize: 11, lineHeight: 17, color: colors.ink },
  actions: { flexDirection: "row", gap: 8 }, action: { flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 10, borderWidth: 1, borderColor: colors.line }, primary: { backgroundColor: colors.soft, borderColor: colors.brandBorder }, actionText: { fontSize: 12, fontWeight: "600", color: colors.ink }, disabled: { opacity: 0.5 },
});
