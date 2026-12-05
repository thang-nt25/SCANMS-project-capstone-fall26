import { useEffect, useState } from "react";
import { Image, Linking, Pressable, Share, StyleSheet, Text, View } from "react-native";
import { Icon } from "../../components/commerce";
import { colors } from "../../theme/tokens";
import { ProductPhoto } from "../../components/ProductPhoto";
import { money, statusText } from "../../types/contracts";
import * as Clipboard from "expo-clipboard";
import { useSuccessToast } from "../../components/SuccessToast";
import { z } from "zod";
import {
  Button,
  Caption,
  Empty,
  ErrorNotice,
  Field,
  PageControls,
  Screen,
} from "../../components/ui";
import { environment } from "../../config/environment";
import { api, tokenSession } from "../../services/api";
import {
  QueryState,
  DetailLine,
  Sheet,
  confirmAction,
  useCommand,
  useResource,
} from "../common/shared";
import { SelectField } from "../common/SelectField";
import { PartnerStoreFilter, usePartnerStoreSelection, type PartnerStoreSelection } from "./PartnerStoreFilter";
import { groupByStore } from "./store-groups";
import { shareExport } from "../../services/exports";
import type { BusinessParams } from "../workspace/policy";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthProvider";
import { useCooperations } from "../cooperation/useCooperations";
import { CampaignLinkSheet } from "./CampaignLinkSheet";
import { syncCooperationLinks } from "./sync-cooperation-links";
import { linkChannels, referralBrowserUrl } from "./referral-link-input";
const LinkSchema = z.object({
  id: z.string(),
  label: z.string().nullish(),
  shortUrl: z.string(),
  status: z.string(),
  totalClicks: z.number(),
  uniqueClicks: z.number(),
  totalOrders: z.number(),
  commissionRate: z.number().nullish(),
  createdAt: z.string().nullish(),
  expiresAt: z.string().nullish(),
  channel: z.string().nullish(),
  shortCode: z.string().nullish(),
  exclusiveDealId: z.string().nullish(),
  store: z.object({ id: z.string().optional(), name: z.string() }).nullish(),
  product: z.object({ title: z.string(), imageUrl: z.string().nullish(), store: z.object({ id: z.string().optional(), name: z.string() }).nullish() }),
});
const Links = z.object({
  data: z.array(LinkSchema),
  meta: z.object({ totalPages: z.number() }),
});
const Analytics = z.object({ analytics: z.object({
  rawClicks: z.number(), validClicks: z.number(), uniqueClicks: z.number(),
  suspiciousClicks: z.number(), conversions: z.number(), conversionRate: z.number(),
  totalRevenue: z.number().optional(), totalCommission: z.number().optional(),
  breakdownByVia: z.object({ link: z.number(), qr: z.number() }),
}) });
type ReferralLink = z.infer<typeof LinkSchema>;

export function MarketingScreen({ params, onScrollOffset, storeSelection }: { params: BusinessParams; onScrollOffset?: (offset: number) => void; storeSelection?: PartnerStoreSelection }) {
  const showSuccess = useSuccessToast();
  const [page, setPage] = useState(1),
    [qr, setQr] = useState<ReferralLink | null>(null),
    [qrError, setQrError] = useState("");
  const { value: storeId, onChange: setStoreId } = usePartnerStoreSelection(storeSelection, params.storeId);
  const { session } = useAuth();
  const cooperation = useCooperations();
  const approvedStores = (cooperation.data || []).filter(item => item.status === "APPROVED");
  const sync = useQuery({
    queryKey: [session!.user.id, "sync-cooperation-links", storeId],
    queryFn: ({ signal }) => syncCooperationLinks(path => api.request(path, { method: "POST", signal }), storeId),
    enabled: cooperation.isSuccess && approvedStores.some(item => !storeId || item.storeId === storeId),
    staleTime: 300000, retry: false,
  });
  const [campaignOpen, setCampaignOpen] = useState(false);
  const [channelFilter, setChannelFilter] = useState("");
  const [search, setSearch] = useState("");
  const [searchDraft, setSearchDraft] = useState("");
  const [status, setStatus] = useState("");
  const [remuneration, setRemuneration] = useState("");
  const [analyticsLink, setAnalyticsLink] = useState<ReferralLink | null>(null);
  const [copiedLink, setCopiedLink] = useState<string | null>(null);
  useEffect(() => {
    if (!copiedLink) return;
    const timer = setTimeout(() => setCopiedLink(null), 3000);
    return () => clearTimeout(timer);
  }, [copiedLink]);
  const [menu, setMenu] = useState<ReferralLink | null>(null);
  const query = new URLSearchParams({ page: String(page), limit: "10" });
  if (storeId) query.set("storeId", storeId);
  if (search) query.set("search", search);
  if (status) query.set("status", status);
  if (channelFilter) query.set("channel", channelFilter);
  if (remuneration) query.set("remuneration", remuneration);
  const command = useCommand(),
    links = useResource(
      "links",
      `/collaborator/referral-links?${query}`,
      Links,
      true,
      5000,
    );
  useEffect(() => { if (sync.data?.supported) void links.refetch(); }, [sync.data, sync.dataUpdatedAt, links.refetch]);
  return (
    <Screen scroll onScrollOffset={onScrollOffset}>
      <PartnerStoreFilter value={storeId} onChange={value => { setStoreId(value); setPage(1); }} />
      <Caption>Link và QR được cấp sẵn cho sản phẩm đủ điều kiện của shop đã hợp tác.</Caption>
      <Button title="Tạo link riêng cho chiến dịch" secondary onPress={() => setCampaignOpen(true)} />
      <SelectField compact label="Kênh chia sẻ" value={channelFilter} options={[{ value: "", label: "Tất cả kênh" }, ...linkChannels]} onChange={value => { setChannelFilter(value); setPage(1); }} />
      <ErrorNotice error={sync.error} retry={() => void sync.refetch()} />
      <Field label="Tìm link theo sản phẩm, nhãn hoặc mã" value={searchDraft} onChangeText={setSearchDraft} returnKeyType="search"
        onSubmitEditing={() => { setSearch(searchDraft.trim()); setPage(1); }} />
      {searchDraft.trim() !== search && <Button title="Tìm liên kết" secondary onPress={() => { setSearch(searchDraft.trim()); setPage(1); }} />}
      <View style={styles.linkActions}>
        <View style={{ flex: 1 }}><SelectField label="Trạng thái" compact value={status} onChange={value => { setStatus(value); setPage(1); }}
          options={[{ value: "", label: "Tất cả trạng thái" }, ...["ACTIVE", "PAUSED", "BLOCKED", "EXPIRED"].map(value => ({ value, label: statusText(value) }))]} /></View>
        <View style={{ flex: 1 }}><SelectField label="Nguồn thù lao" compact value={remuneration} onChange={value => { setRemuneration(value); setPage(1); }}
          options={[{ value: "", label: "Tất cả nguồn" }, { value: "STANDARD", label: "Tiêu chuẩn" }, { value: "DEAL", label: "Deal độc quyền" }]} /></View>
      </View>
      <QueryState
        loading={links.isLoading}
        error={links.error}
        retry={() => {
          void links.refetch();
        }}
      />
      <ErrorNotice error={command.error} />
      {links.data?.data.length === 0 && <Empty text="Chưa có link tiếp thị phù hợp với bộ lọc." />}
      {groupByStore(links.data?.data || [], item => item.store || item.product.store).map(group => <View key={group.id} style={{ gap: 10 }}>
        <Text style={styles.productName}>{group.name}</Text>
        {group.items.map((item) => (
        <View key={item.id} style={styles.linkCard}>
          <View style={styles.linkTop}>
            <ProductPhoto uri={item.product.imageUrl} resizeMode="contain" style={styles.photo} />
            <View style={styles.productText}>
              <Text numberOfLines={2} style={styles.productName}>{item.product.title}</Text>
              {item.product.store?.name && <Text numberOfLines={1} style={styles.caption}>{item.product.store.name}</Text>}
              <Text style={styles.status}>{statusText(item.status)}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={`Quản lý link ${item.product.title}`} onPress={() => setMenu(item)} style={styles.more}><Icon name="more-horizontal" size={20} /></Pressable>
          </View>
          {item.label && <Text numberOfLines={1} style={styles.linkLabel}>{item.label.replace(/_/g, " ")}</Text>}
          <View style={styles.stats}>
            <LinkStat value={item.totalClicks} label="Lượt nhấp" />
            <LinkStat value={item.uniqueClicks} label="Duy nhất" />
            <LinkStat value={item.totalOrders} label="Đơn hàng" />
          </View>
          <View style={styles.urlRow}><Icon name="link" size={13} color={colors.muted} /><Text selectable numberOfLines={1} style={styles.url}>{item.shortUrl}</Text></View>
          <View style={styles.linkActions}>
            <Pressable accessibilityRole="button" disabled={command.busy} onPress={() => void command.run(async () => {
              const copied = await Clipboard.setStringAsync(item.shortUrl);
              if (!copied) throw new Error("Chưa sao chép được liên kết. Hãy thử lại.");
              setCopiedLink(item.id);
              showSuccess("Sao chép liên kết thành công");
            })} style={[styles.smallAction, styles.copyAction]}><Icon name={copiedLink === item.id ? "check" : "copy"} size={16} color={colors.strong} /><Text style={styles.actionLabel}>{copiedLink === item.id ? "Đã sao chép" : "Sao chép link"}</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => { command.clearError(); setQrError(""); setQr(item); }} style={styles.smallAction}><Icon name="grid" size={16} color={colors.strong} /><Text style={styles.actionLabel}>Mã QR</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={() => setAnalyticsLink(item)} style={styles.smallAction}><Icon name="bar-chart-2" size={16} color={colors.strong} /><Text style={styles.actionLabel}>Thống kê</Text></Pressable>
          </View>
        </View>
      ))}</View>)}
      <PageControls
        page={page}
        totalPages={links.data?.meta.totalPages || 1}
        loading={links.isFetching}
        onChange={setPage}
      />
      {campaignOpen && <CampaignLinkSheet storeId={storeId} initialProductId={params.productId} close={() => setCampaignOpen(false)} created={() => void links.refetch()} />}
      {menu && <Sheet title="Quản lý liên kết" close={() => setMenu(null)}>
        <Text style={styles.productName}>{menu.product.title}</Text>
        <Text selectable style={styles.url}>{menu.shortUrl}</Text>
        <DetailLine label="Nguồn thù lao" value={menu.exclusiveDealId ? "Deal độc quyền" : "Tiêu chuẩn"} />
        {menu.commissionRate != null && <DetailLine label="Tỷ lệ thù lao" value={`${menu.commissionRate}%`} />}
        {menu.channel && <DetailLine label="Kênh" value={menu.channel} />}
        {menu.expiresAt && <DetailLine label="Hết hạn" value={new Date(menu.expiresAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })} />}
        <Button title="Mở liên kết" secondary disabled={command.busy} onPress={() => void command.run(() => Linking.openURL(referralBrowserUrl(menu.shortUrl)))} />
        <Button title="Chia sẻ liên kết" secondary disabled={command.busy} onPress={() => void command.run(() => Share.share({ message: menu.shortUrl }))} />
        <Button title={menu.status === "ACTIVE" ? "Tạm dừng link" : "Kích hoạt link"} secondary disabled={command.busy || !["ACTIVE", "PAUSED"].includes(menu.status)} onPress={() => void command.execute(`/collaborator/referral-links/${menu.id}/status`, "PATCH", { status: menu.status === "ACTIVE" ? "PAUSED" : "ACTIVE" }, () => setMenu(null))} />
        <Button title="Xóa link" danger disabled={command.busy} onPress={() => confirmAction("Xóa link tiếp thị?", "Link đã chia sẻ sẽ không tiếp tục hoạt động.", () => void command.execute(`/collaborator/referral-links/${menu.id}`, "DELETE", undefined, () => setMenu(null)))} />
        <ErrorNotice error={command.error} />
      </Sheet>}
      {analyticsLink && <LinkAnalytics link={analyticsLink} close={() => setAnalyticsLink(null)} />}
      {qr && (
        <Sheet title="Mã QR tiếp thị" close={() => setQr(null)}>
          <Image
            source={{
              uri: `${environment.apiUrl}/collaborator/referral-links/${encodeURIComponent(qr.id)}/qr?format=png&size=512`,
              headers: { Authorization: `Bearer ${tokenSession.get() || ""}` },
            }}
            style={{ width: "100%", aspectRatio: 1 }}
            resizeMode="contain"
            onError={() =>
              setQrError("Chưa tải được ảnh QR. Hãy đóng và thử lại.")
            }
          />
          <ErrorNotice error={qrError} />
          <Text selectable style={styles.url}>{qr.shortUrl}</Text>
          <Button title="Mở liên kết QR" disabled={command.busy}
            onPress={() => void command.run(() => Linking.openURL(referralBrowserUrl(qr.shortUrl, true)))} />
          <Button
            title="Lưu / chia sẻ ảnh PNG"
            secondary
            loading={command.busy}
            onPress={() =>
              void command.run(() =>
                shareExport(
                  `/collaborator/referral-links/${encodeURIComponent(qr.id)}/qr?format=png&size=1024&download=true`,
                  `SCANMS-QR-${qr.id}.png`,
                  "image/png",
                ),
              )
            }
          />
          <ErrorNotice error={command.error} />
        </Sheet>
      )}
    </Screen>
  );
}

function LinkAnalytics({ link, close }: { link: ReferralLink; close(): void }) {
  const result = useResource("kol-link-analytics", `/collaborator/referral-links/${link.id}/analytics`, Analytics);
  const data = result.data?.analytics;
  return <Sheet title="Thống kê liên kết" close={close}>
    <Text style={styles.productName}>{link.product.title}</Text>
    <Caption>{[link.shortCode, link.channel].filter(Boolean).join(" · ")}</Caption>
    <QueryState loading={result.isLoading} error={result.error} retry={() => void result.refetch()} />
    {data && <>
      <DetailLine label="Tổng lượt nhấp" value={data.rawClicks} />
      <DetailLine label="Nhấp hợp lệ" value={data.validClicks} />
      <DetailLine label="Nhấp duy nhất" value={data.uniqueClicks} />
      <DetailLine label="Lượt nhấp nghi ngờ" value={data.suspiciousClicks} />
      <DetailLine label="Đơn ghi nhận" value={data.conversions} />
      <DetailLine label="Tỷ lệ chuyển đổi" value={`${data.conversionRate}%`} />
      {data.totalRevenue != null && <DetailLine label="Doanh số" value={money(data.totalRevenue)} />}
      {data.totalCommission != null && <DetailLine label="Thù lao" value={money(data.totalCommission)} />}
      <DetailLine label="Qua liên kết" value={data.breakdownByVia.link} />
      <DetailLine label="Qua mã QR" value={data.breakdownByVia.qr} />
    </>}
  </Sheet>;
}
function LinkStat({ value, label }: { value: number; label: string }) {
  return <View style={styles.stat}><Text style={styles.statValue}>{value.toLocaleString("vi-VN")}</Text><Text style={styles.caption}>{label}</Text></View>;
}

const styles = StyleSheet.create({
  copiedAction: { backgroundColor: colors.soft, borderColor: colors.strong },
  linkCard: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 12, gap: 9 },
  linkTop: { flexDirection: "row", alignItems: "center", gap: 9 },
  photo: { width: 54, height: 62, borderRadius: 9, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  more: { width: 36, height: 44, alignItems: "center", justifyContent: "center" },
  status: { fontSize: 10, color: colors.strong, marginTop: 2 },
  linkLabel: { fontSize: 10, color: colors.muted },
  stats: { flexDirection: "row", backgroundColor: colors.canvas, borderRadius: 10, paddingVertical: 8 },
  stat: { flex: 1, alignItems: "center", gap: 3 },
  statValue: { fontSize: 14, fontWeight: "700", color: colors.ink },
  urlRow: { width: "100%", alignSelf: "stretch", minHeight: 44, flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 10, borderWidth: 1, borderColor: colors.line, borderRadius: 10, backgroundColor: colors.canvas },
  url: { flex: 1, minWidth: 0, fontSize: 12, color: colors.muted },
  linkActions: { flexDirection: "row", gap: 8 },
  smallAction: { flex: 1, minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  copyAction: { backgroundColor: colors.soft, borderColor: colors.brandBorder },
  actionLabel: { fontSize: 12, fontWeight: "600", color: colors.ink },
  createCard: { backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 16, padding: 12, gap: 10 },
  heading: { fontSize: 14, fontWeight: "700", color: colors.ink },
  selector: { minHeight: 64, borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 10, flexDirection: "row", alignItems: "center", gap: 10 },
  productIcon: { width: 36, height: 36, backgroundColor: colors.soft, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  productText: { flex: 1, gap: 3 },
  caption: { fontSize: 10, color: colors.muted },
  productName: { fontSize: 13, lineHeight: 18, fontWeight: "600", color: colors.ink },
  createButton: { minHeight: 48, borderWidth: 1, borderColor: colors.brandBorder, borderRadius: 12, backgroundColor: colors.soft, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7 },
  disabledButton: { backgroundColor: colors.canvas, borderColor: colors.line },
  createText: { fontSize: 13, fontWeight: "700", color: colors.ink },
  disabledText: { color: colors.muted },
  hint: { fontSize: 11, color: colors.muted, textAlign: "center" },
});
