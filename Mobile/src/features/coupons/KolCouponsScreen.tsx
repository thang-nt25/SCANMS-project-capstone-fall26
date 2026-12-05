import { usePartnerStoreSelection, type PartnerStoreSelection } from "../marketing/PartnerStoreFilter";
import { useEffect, useState, useCallback } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { FilterTabs } from "../../components/RecordList";
import { Avatar } from "../../components/commerce";
import { useQuery } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { z } from "zod";
import { useSuccessToast } from "../../components/SuccessToast";
import {
  Button,
  Caption,
  Empty,
  ErrorNotice,
  Screen,
  Field,
  PageControls,
} from "../../components/ui";
import {
  CompactCommandForm,
  QueryState,
  type CommandFormSpec,
  useActor,
  useCommand,
  useResource,
} from "../common/shared";
import { CouponPageSchema } from "./coupon-contracts";
import { CouponProposalSheet } from "./CouponProposalSheet";
import { KolCouponCard } from "./KolCouponCard";
import { money } from "../../types/contracts";
import { api } from "../../services/api";
import { couponFilters, effectiveCouponStatus, matchesCouponFilter, readKolCouponWorkspace } from "./kol-coupon-workspace";
import { colors } from "../../theme/tokens";

/** KOL manages their own exclusive codes. Retail voucher creation/saving is retired. */
export function KolCouponsScreen({
  onScrollOffset,
  storeSelection,
  initialStoreId,
}: { onScrollOffset?: (offset: number) => void; storeSelection?: PartnerStoreSelection; initialStoreId?: string } = {}) {
  const showSuccess = useSuccessToast();
  const { user } = useActor();
  const isKol = user.role === "COLLABORATOR";
  const command = useCommand();
  const { value: storeId, onChange: setStoreId } = usePartnerStoreSelection(storeSelection, initialStoreId);
  const [proposal, setProposal] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [cancellation, setCancellation] = useState<CommandFormSpec | null>(null);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(1);
  const base = "/collaborator/coupons";
  const list = useQuery({
    queryKey: [user.id, "kol-coupon-workspace"],
    queryFn: ({ signal }) => readKolCouponWorkspace(async page => {
      const query = new URLSearchParams({ page: String(page), limit: "100" });
      return CouponPageSchema.parse(await api.request(`${base}?${query}`, { signal }));
    }),
    enabled: isKol,
    refetchInterval: 30000,
  });
  const eligible = useResource(
    "coupon-stores",
    "/collaborator/coupons/eligible-stores",
    z.array(z.object({ id: z.string(), name: z.string() })),
    isKol,
  );
  useFocusEffect(useCallback(() => { void list.refetch(); }, [list.refetch]));
  useEffect(() => { setPage(1); }, [search, status, storeId]);
  const coupons = list.data?.data || [];
  const stores = [...new Map(coupons.map(coupon => [coupon.store?.id || coupon.storeId || "unknown",
    { value: coupon.store?.id || coupon.storeId || "unknown", label: coupon.store?.name || "Cửa hàng đối tác" }])).values()]
    .sort((a, b) => a.label.localeCompare(b.label, "vi"));
  const matching = coupons.filter(coupon => (!storeId || (coupon.store?.id || coupon.storeId || "unknown") === storeId) &&
    (!search.trim() || `${coupon.displayCode || coupon.code || ""} ${coupon.codeNormalized || ""} ${coupon.store?.name || ""}`.toLocaleLowerCase("vi").includes(search.trim().toLocaleLowerCase("vi"))));
  const filtered = matching.filter(coupon => matchesCouponFilter(coupon, status));
  const totalPages = Math.max(1, Math.ceil(filtered.length / 12));
  const currentPage = Math.min(page, totalPages);
  const grouped = new Map<string, typeof coupons>();
  for (const coupon of filtered.slice((currentPage - 1) * 12, currentPage * 12)) {
    const key = coupon.store?.id || coupon.storeId || "unknown";
    grouped.set(key, [...(grouped.get(key) || []), coupon]);
  }
  const occupied = coupons.filter(coupon => effectiveCouponStatus(coupon) === "ACTIVE" ||
    effectiveCouponStatus(coupon) === "PENDING_BLOCK_APPROVAL" && (!coupon.statusBeforeBlock || coupon.statusBeforeBlock === "ACTIVE")).length;
  const history = coupons.filter(coupon => matchesCouponFilter(coupon, "HISTORY")).length;
  const pending = coupons.filter(coupon => matchesCouponFilter(coupon, "PENDING_APPROVAL")).length;
  useEffect(() => {
    if (!copiedId) return;
    const timer = setTimeout(() => setCopiedId(null), 3000);
    return () => clearTimeout(timer);
  }, [copiedId]);
  if (!isKol) return <Empty text="Mục này dành cho đối tác KOL." />;
  return (
    <Screen scroll onScrollOffset={onScrollOffset}>
      <View style={s.summary}>
        {[["Doanh số qua mã", list.data?.summary ? money(list.data.summary.totalSales) : "—"],
          ["Thù lao dự kiến", list.data?.summary ? money(list.data.summary.totalCommission) : "—"],
          ["Đơn được ghi nhận", list.data?.summary ? `${list.data.summary.totalOrders} đơn` : "—"],
          ["Mã hoạt động", `${occupied} / 3`]].map(([label, value]) => <View key={label} style={s.metric}>
            <Caption>{label}</Caption><Text style={s.value}>{value}</Text>
          </View>)}
        <Caption>{pending} mã chờ duyệt · {history} mã lịch sử</Caption>
      </View>
      <Field label="Tìm mã ưu đãi hoặc cửa hàng" placeholder="Tìm mã ưu đãi, cửa hàng…" value={search} onChangeText={setSearch} />
      <Button
        title="Đề xuất mã độc quyền"
        secondary
        onPress={() => { setProposal(true); void eligible.refetch(); }}
      />
      <FilterTabs label="Trạng thái mã" value={status} onChange={setStatus} options={couponFilters.map(filter => ({
        value: filter.value, label: `${filter.label} (${matching.filter(coupon => matchesCouponFilter(coupon, filter.value)).length})`,
      }))} />
      <FilterTabs label="Cửa hàng có mã ưu đãi" value={storeId} onChange={setStoreId} options={[{ value: "", label: "Tất cả cửa hàng" }, ...stores]} />
      <QueryState
        loading={list.isLoading}
        error={list.error}
        retry={() => void list.refetch()}
      />
      <ErrorNotice error={command.error} />
      {!list.isLoading && !list.error && filtered.length === 0 && (
        <Empty text={status === "HISTORY" ? "Chưa có mã trong lịch sử." : "Không có mã ưu đãi phù hợp."} />
      )}
      {!list.isLoading && !list.error && filtered.length === 0 && status === "ALL" && history > 0 && <Button title={`Xem ${history} mã trong lịch sử`} secondary onPress={() => setStatus("HISTORY")} />}
      {[...grouped].map(([store, items]) => <View key={store} style={s.group}>
        <View style={s.groupHeading}><Avatar uri={items[0].store?.logoUrl} name={items[0].store?.name || "Shop"} size={32} />
          <View style={{ flex: 1 }}><Text style={s.groupName}>{items[0].store?.name || "Cửa hàng đối tác"}</Text>
            <Caption>{items.length} mã · {status === "HISTORY" ? "trong lịch sử" : `${items.filter(item => effectiveCouponStatus(item) === "ACTIVE").length} đang chạy`}</Caption></View></View>
      {items.map((item) => (
        <KolCouponCard
          key={item.id}
          coupon={item}
          copied={copiedId === item.id}
          busy={command.busy}
          requestCancellation={["ACTIVE", "PAUSED"].includes(effectiveCouponStatus(item)) ? () => setCancellation({
              title: `Yêu cầu hủy mã ${item.displayCode || item.code || ""}`,
              path: `${base}/${item.id}/request-cancellation`,
              fields: [{ key: "reason", label: "Lý do hủy", multiline: true }],
              schema: z.object({ reason: z.string().trim().min(5).max(255) }),
            }) : undefined}
          remove={["PENDING_APPROVAL", "REJECTED"].includes(effectiveCouponStatus(item)) ? () => setCancellation({
            title: effectiveCouponStatus(item) !== "REJECTED" ? `Hủy đề xuất ${item.displayCode || item.code}` : `Xóa mã ${item.displayCode || item.code}`,
            path: `${base}/${item.id}`, method: "DELETE",
            fields: [{ key: "reason", label: "Lý do (tùy chọn)", multiline: true }],
            schema: z.object({ reason: z.string().trim().max(255).optional() }),
          }) : undefined}
          copy={() =>
            void command.run(async () => {
              const code = item.code || item.displayCode;
              if (!code) throw new Error("Chưa có mã để sao chép.");
              if (!(await Clipboard.setStringAsync(code)))
                throw new Error("Chưa sao chép được mã. Hãy thử lại.");
              setCopiedId(item.id);
              showSuccess("Sao chép mã thành công");
            })
          }
        />
      ))}</View>)}
      <PageControls page={currentPage} totalPages={totalPages} loading={list.isFetching} onChange={setPage} />
      {cancellation && <CompactCommandForm spec={cancellation} close={() => { setCancellation(null); void list.refetch(); }} />}
      {proposal && (
        <CouponProposalSheet
          stores={eligible.data || []}
          initialStoreId={storeId}
          loading={eligible.isLoading}
          error={eligible.error}
          retry={() => void eligible.refetch()}
          close={() => { setProposal(false); void list.refetch(); }}
        />
      )}
    </Screen>
  );
}
const s = StyleSheet.create({
  summary: { padding: 14, flexDirection: "row", flexWrap: "wrap", gap: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 14 },
  metric: { width: "47%", gap: 5 }, value: { fontSize: 19, fontWeight: "700", color: colors.ink },
  group: { padding: 12, gap: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 16, backgroundColor: colors.canvas },
  groupHeading: { flexDirection: "row", gap: 8, alignItems: "center", paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
  groupName: { fontSize: 14, fontWeight: "700", color: colors.ink },
});
