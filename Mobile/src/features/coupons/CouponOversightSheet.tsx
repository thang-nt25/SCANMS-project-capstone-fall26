import { useState } from "react";
import { Text, View } from "react-native";
import { z } from "zod";
import { BottomSheet } from "../../components/BottomSheet";
import { ProductPhoto } from "../../components/ProductPhoto";
import { Button, Caption, ErrorNotice, Field, PageControls } from "../../components/ui";
import { colors } from "../../theme/tokens";
import { money, statusText } from "../../types/contracts";
import { QueryState, useCommand, useResource } from "../common/shared";
import { CouponSchema, type Coupon } from "./coupon-contracts";
import { couponStatusText } from "./coupon-policy";

const OversightSchema = z.object({
  coupon: CouponSchema,
  history: z.array(z.object({
    orderId: z.string(), orderCode: z.string(), status: z.string(),
    discountAmount: z.union([z.string(), z.number()]), createdAt: z.string(),
  })),
  meta: z.object({ total: z.number(), totalPages: z.number() }),
});
const date = (value?: string | null) => value
  ? new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour12: false })
  : "Không giới hạn";

export function CouponOversightSheet({ item, base, canReview, close }: {
  item: Coupon; base: string; canReview: boolean; close(): void;
}) {
  const [page, setPage] = useState(1);
  const [reason, setReason] = useState("");
  const command = useCommand();
  const detail = useResource("coupon-oversight", `${base}/${item.id}/oversight?page=${page}`, OversightSchema);
  const coupon = detail.data?.coupon;
  const review = (approve: boolean) => {
    void command.execute(`${base}/${item.id}/review-block`, "PATCH",
      { approve, reason: reason.trim() || undefined }, close);
  };
  return <BottomSheet title={canReview ? "Xét yêu cầu hủy mã" : "Chi tiết mã KOC"} close={() => { if (!command.busy) close(); }}>
    <Text selectable style={{ color: colors.strong, fontWeight: "700", fontSize: 17 }}>{item.displayCode || item.code}</Text>
    <QueryState loading={detail.isLoading} error={detail.error} retry={() => void detail.refetch()} />
    {coupon && <>
      <View style={{ borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 12, gap: 10 }}>
        <Info label="Cửa hàng" value={coupon.store?.name || "—"} />
        <Info label="KOC" value={coupon.collaborator?.fullName || "—"} />
        <Info label="Trạng thái" value={couponStatusText(coupon.status || "")} />
        <Info label="Mức giảm" value={coupon.discountType === "PERCENTAGE" ? `${coupon.discountValue}%` : money(coupon.discountValue)} />
        <Info label="Giảm tối đa / đơn" value={coupon.maximumDiscountAmount == null ? "Không giới hạn" : money(coupon.maximumDiscountAmount)} />
        <Info label="Đơn tối thiểu" value={Number(coupon.minimumOrderAmount || 0) === 0 ? "Không yêu cầu" : money(coupon.minimumOrderAmount)} />
        <Info label="Bắt đầu" value={coupon.startsAt ? date(coupon.startsAt) : "Không ấn định"} />
        <Info label="Hết hạn" value={date(coupon.expiresAt)} />
        <Info label="Lượt sử dụng" value={`${coupon.usageCount ?? 0} / ${coupon.usageLimitTotal ?? "Không giới hạn"}`} />
        <Info label="Lượt / khách" value={String(coupon.usageLimitPerCustomer ?? "Không giới hạn")} />
        <Info label="Ngân sách đã dùng" value={`${money(coupon.budgetUsed ?? 0)} / ${coupon.budgetTotal == null ? "Không giới hạn" : money(coupon.budgetTotal)}`} />
      </View>
      {coupon.couponProducts?.length ? <View style={{ gap: 8 }}>
        <Text style={{ fontWeight: "600", color: colors.ink }}>Sản phẩm áp dụng</Text>
        {coupon.couponProducts.map(({ product }) => <View key={product.id} style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <ProductPhoto uri={product.imageUrl} resizeMode="contain" style={{ width: 46, height: 46, borderRadius: 9 }} />
          <Text style={{ flex: 1, color: colors.ink, fontSize: 13 }}>{product.title}</Text>
        </View>)}
      </View> : null}
      {[["Lý do yêu cầu hủy / khóa mã", coupon.blockedReason], ["Lý do từ chối", coupon.rejectedReason], ["Lý do xóa", coupon.deleteReason]].map(([label, value]) => value ? (
        <View key={label} style={{ padding: 12, borderRadius: 10, backgroundColor: colors.soft, borderLeftWidth: 3, borderLeftColor: colors.brand, gap: 5 }}>
          <Caption>{label}</Caption><Text style={{ color: colors.ink, fontSize: 13 }}>{value}</Text>
        </View>
      ) : null)}
      {canReview && coupon.status === "PENDING_BLOCK_APPROVAL" && <>
        <Field label="Phản hồi cho Shop và KOC · Tùy chọn" multiline value={reason} onChangeText={setReason} editable={!command.busy} maxLength={255} />
        <ErrorNotice error={command.error} />
        <Button title="Duyệt hủy mã" loading={command.busy} onPress={() => review(true)} />
        <Button title="Từ chối hủy" secondary disabled={command.busy} onPress={() => review(false)} />
      </>}
      <Text style={{ fontWeight: "600", color: colors.ink }}>Lịch sử sử dụng ({detail.data?.meta.total ?? 0})</Text>
      {detail.data?.history.map(row => <View key={row.orderId} style={{ paddingVertical: 10, borderTopWidth: 1, borderColor: colors.line, gap: 4 }}>
        <Info label={row.orderCode} value={money(row.discountAmount)} />
        <Caption>{date(row.createdAt)} · {statusText(row.status)}</Caption>
      </View>)}
      {!detail.data?.history.length && <Caption>Chưa có lượt sử dụng.</Caption>}
      {(detail.data?.meta.totalPages ?? 0) > 1 && <PageControls page={page} totalPages={detail.data!.meta.totalPages} loading={detail.isFetching} onChange={setPage} />}
    </>}
  </BottomSheet>;
}

function Info({ label, value }: { label: string; value: string }) {
  return <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
    <Text style={{ flex: 1, fontSize: 12, color: colors.muted }}>{label}</Text>
    <Text style={{ flex: 1.4, textAlign: "right", fontSize: 13, fontWeight: "600", color: colors.ink }}>{value}</Text>
  </View>;
}
