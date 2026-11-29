import { useEffect, useState } from "react";
import { Image, Linking, Pressable, Share, StyleSheet, Text, View } from "react-native";
import { Icon } from "../../components/commerce";
import { colors } from "../../theme/tokens";
import { ProductPhoto } from "../../components/ProductPhoto";
import { statusText } from "../../types/contracts";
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
import { tokenSession } from "../../services/api";
import {
  QueryState,
  Sheet,
  confirmAction,
  useCommand,
  useResource,
} from "../common/shared";
import { PartnerStoreFilter, usePartnerStoreSelection, type PartnerStoreSelection } from "./PartnerStoreFilter";
import { groupByStore } from "./store-groups";
import { shareExport } from "../../services/exports";
import type { BusinessParams } from "../workspace/policy";
import { MarketingProductPicker } from "./MarketingProductPicker";
import { SelectField } from "../common/SelectField";
import { createLinkInput, linkChannels } from "./referral-link-input";
import { useMobileNavigation } from "../../navigation/router";
const LinkSchema = z.object({
  id: z.string(),
  shortCode: z.string().optional(),
  channel: z.string().nullish(),
  createdAt: z.string().optional(),
  label: z.string().nullish(),
  shortUrl: z.string(),
  status: z.string(),
  totalClicks: z.number(),
  uniqueClicks: z.number(),
  totalOrders: z.number(),
  commissionRate: z.number().nullish(),
  product: z.object({ title: z.string(), imageUrl: z.string().nullish(), store: z.object({ id: z.string().optional(), name: z.string() }).nullish() }),
});
const Links = z.object({
  data: z.array(LinkSchema),
  meta: z.object({ totalPages: z.number() }),
});
const EligibleProducts = z.array(z.object({
  id: z.string(), title: z.string(), imageUrl: z.string().nullish(),
  price: z.union([z.string(), z.number()]), estimatedCommissionRate: z.number().nullish(),
  store: z.object({ id: z.string(), name: z.string() }),
}));
const LinkAnalytics = z.object({ analytics: z.object({
  rawClicks: z.number(), validClicks: z.number(), uniqueClicks: z.number(),
  suspiciousClicks: z.number(), conversions: z.number(), conversionRate: z.number(),
  totalRevenue: z.number(), totalCommission: z.number(),
  breakdownByVia: z.object({ link: z.number(), qr: z.number() }),
}) });
export function MarketingScreen({ params, onScrollOffset, storeSelection }: { params: BusinessParams; onScrollOffset?: (offset: number) => void; storeSelection?: PartnerStoreSelection }) {
  const showSuccess = useSuccessToast();
  const navigation = useMobileNavigation();
  const [page, setPage] = useState(1),
    [qr, setQr] = useState<string | null>(null),
    [qrError, setQrError] = useState("");
  const [searchInput, setSearchInput] = useState(""), [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState(""), [channelFilter, setChannelFilter] = useState("");
  const { value: storeId, onChange: setStoreId } = usePartnerStoreSelection(storeSelection);
  const [copiedLink, setCopiedLink] = useState<string | null>(null);
  useEffect(() => {
    if (!copiedLink) return;
    const timer = setTimeout(() => setCopiedLink(null), 3000);
    return () => clearTimeout(timer);
  }, [copiedLink]);
  const [menu, setMenu] = useState<z.infer<typeof LinkSchema> | null>(null);
  const [analyticsLink, setAnalyticsLink] = useState<z.infer<typeof LinkSchema> | null>(null);
  const analytics = useResource("link-analytics", `/collaborator/referral-links/${analyticsLink?.id || "none"}/analytics`, LinkAnalytics, Boolean(analyticsLink));
  const [createOpen, setCreateOpen] = useState(Boolean(params.productId));
  const [productId, setProductId] = useState(params.productId || "");
  const [label, setLabel] = useState("");
  const [channel, setChannel] = useState<z.infer<typeof createLinkInput>["channel"]>("TIKTOK");
  const [utmSource, setUtmSource] = useState(""), [utmMedium, setUtmMedium] = useState("");
  const [utmCampaign, setUtmCampaign] = useState(""), [utmContent, setUtmContent] = useState("");
  const [createError, setCreateError] = useState("");
  const [productPage, setProductPage] = useState(1);
  const [moreProducts, setMoreProducts] = useState<z.infer<typeof EligibleProducts>>([]);
  const eligible = useResource("eligible-link-products", `/collaborator/referral-links/products?page=${productPage}&limit=100${storeId ? `&storeId=${storeId}` : ""}`, EligibleProducts, createOpen);
  useEffect(() => {
    if (!eligible.data) return;
    setMoreProducts(current => productPage === 1 ? eligible.data : [...current.filter(item => !eligible.data.some(next => next.id === item.id)), ...eligible.data]);
  }, [eligible.data, productPage]);
  const command = useCommand(),
    links = useResource(
      "links",
      `/collaborator/referral-links?page=${page}&limit=10${storeId ? `&storeId=${storeId}` : ""}${statusFilter ? `&status=${statusFilter}` : ""}${channelFilter ? `&channel=${channelFilter}` : ""}${search ? `&search=${encodeURIComponent(search)}` : ""}`,
      Links,
    );
  return (
    <Screen scroll onScrollOffset={onScrollOffset}>
      <Button title="Tạo link tiếp thị" disabled={command.busy} onPress={() => { setCreateError(""); setCreateOpen(true); }} />
      <PartnerStoreFilter value={storeId} onChange={value => { setStoreId(value); setPage(1); setProductPage(1); setMoreProducts([]); }} />
      <Field label="Tìm link hoặc sản phẩm" value={searchInput} onChangeText={setSearchInput} returnKeyType="search" onSubmitEditing={() => { setSearch(searchInput.trim()); setPage(1); }} placeholder="Mã link hoặc tên sản phẩm" />
      <Button title="Tìm kiếm" secondary onPress={() => { setSearch(searchInput.trim()); setPage(1); }} />
      <SelectField compact label="Trạng thái" value={statusFilter} options={[{ value: "", label: "Tất cả" }, { value: "ACTIVE", label: "Đang hoạt động" }, { value: "PAUSED", label: "Tạm dừng" }, { value: "EXPIRED", label: "Hết hạn" }, { value: "BLOCKED", label: "Bị chặn" }]} onChange={value => { setStatusFilter(value); setPage(1); }} />
      <SelectField compact label="Kênh chia sẻ" value={channelFilter} options={[{ value: "", label: "Tất cả" }, ...linkChannels]} onChange={value => { setChannelFilter(value); setPage(1); }} />
      <QueryState
        loading={links.isLoading}
        error={links.error}
        retry={() => {
          void links.refetch();
        }}
      />
      <ErrorNotice error={command.error} />
      {links.data?.data.length === 0 && <Empty />}
      {groupByStore(links.data?.data || [], item => item.product.store).map(group => <View key={group.id} style={{ gap: 10 }}>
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
            <Pressable accessibilityRole="button" onPress={() => { setQrError(""); setQr(item.id); }} style={styles.smallAction}><Icon name="grid" size={16} color={colors.strong} /><Text style={styles.actionLabel}>Mã QR</Text></Pressable>
          </View>
        </View>
      ))}</View>)}
      <PageControls
        page={page}
        totalPages={links.data?.meta.totalPages || 1}
        loading={links.isFetching}
        onChange={setPage}
      />
      {createOpen && <Sheet title="Tạo link tiếp thị" close={() => { if (!command.busy) setCreateOpen(false); }}>
        <MarketingProductPicker products={moreProducts} value={productId} onChange={setProductId} disabled={command.busy} loading={eligible.isLoading} error={eligible.error} onRefresh={() => void eligible.refetch()} />
        {eligible.data?.length === 100 && <Button title="Xem thêm sản phẩm" secondary disabled={eligible.isFetching} onPress={() => setProductPage(page => page + 1)} />}
        <Field label="Nhãn gợi nhớ *" value={label} onChangeText={setLabel} editable={!command.busy} maxLength={150} placeholder="Ví dụ: Review TikTok tháng 11" />
        <SelectField compact label="Kênh quảng bá" value={channel} options={linkChannels} onChange={value => setChannel(value as typeof channel)} disabled={command.busy} />
        <Field label="Nguồn UTM" value={utmSource} onChangeText={setUtmSource} editable={!command.busy} maxLength={100} />
        <Field label="Định dạng UTM" value={utmMedium} onChangeText={setUtmMedium} editable={!command.busy} maxLength={100} />
        <Field label="Chiến dịch UTM" value={utmCampaign} onChangeText={setUtmCampaign} editable={!command.busy} maxLength={100} />
        <Field label="Vị trí nội dung UTM" value={utmContent} onChangeText={setUtmContent} editable={!command.busy} maxLength={100} />
        <ErrorNotice error={createError || eligible.error || command.error} />
        <Button title="Tạo link" loading={command.busy} onPress={() => {
          const parsed = createLinkInput.safeParse({ productId, label, channel, utmSource, utmMedium, utmCampaign, utmContent });
          if (!parsed.success) { setCreateError(parsed.error.issues[0]?.message || "Kiểm tra thông tin link."); return; }
          setCreateError("");
          void command.execute("/collaborator/referral-links", "POST", parsed.data, () => { setCreateOpen(false); setProductId(""); setLabel(""); setUtmSource(""); setUtmMedium(""); setUtmCampaign(""); setUtmContent(""); });
        }} />
      </Sheet>}
      {menu && <Sheet title="Quản lý liên kết" close={() => setMenu(null)}>
        <Text style={styles.productName}>{menu.product.title}</Text>
        <Text selectable>{menu.shortUrl}</Text>
        {menu.shortCode && <Caption>Mã link: {menu.shortCode} · {menu.channel || "Kênh chưa rõ"}</Caption>}
        {menu.createdAt && <Caption>Ngày tạo: {new Date(menu.createdAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</Caption>}
        <Caption>{menu.totalClicks} lượt nhấp · {menu.totalOrders} đơn · {statusText(menu.status)}</Caption>
        <Button title="Chia sẻ liên kết" secondary onPress={() => void command.run(async () => { await Share.share({ message: menu.shortUrl }); })} />
        <Button title="Mở liên kết" secondary onPress={() => void command.run(async () => {
          const url = new URL(menu.shortUrl);
          if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) throw new Error("Liên kết không hợp lệ.");
          await Linking.openURL(url.toString());
        })} />
        <Button title="Thống kê hiệu suất" secondary onPress={() => { setAnalyticsLink(menu); setMenu(null); }} />
        <Button title="Hàng mẫu & video review" secondary onPress={() => { setMenu(null); navigation.navigate("Business", { feature: "samples" }); }} />
        <Button title={menu.status === "ACTIVE" ? "Tạm dừng link" : "Kích hoạt link"} secondary disabled={command.busy || !["ACTIVE", "PAUSED"].includes(menu.status)} onPress={() => void command.execute(`/collaborator/referral-links/${menu.id}/status`, "PATCH", { status: menu.status === "ACTIVE" ? "PAUSED" : "ACTIVE" }, () => setMenu(null))} />
        <Button title="Xóa link" danger disabled={command.busy} onPress={() => confirmAction("Xóa link tiếp thị?", "Link đã chia sẻ sẽ không tiếp tục hoạt động.", () => void command.execute(`/collaborator/referral-links/${menu.id}`, "DELETE", undefined, () => setMenu(null)))} />
        <ErrorNotice error={command.error} />
      </Sheet>}
      {analyticsLink && <Sheet title="Thống kê liên kết" close={() => setAnalyticsLink(null)}>
        <Text style={styles.productName}>{analyticsLink.product.title}</Text>
        <QueryState loading={analytics.isLoading} error={analytics.error} retry={() => void analytics.refetch()} />
        {analytics.data && <>
          {([
            ["Tổng lượt nhấp", analytics.data.analytics.rawClicks],
            ["Nhấp hợp lệ", analytics.data.analytics.validClicks],
            ["Nhấp duy nhất", analytics.data.analytics.uniqueClicks],
            ["Nghi ngờ / bị chặn", analytics.data.analytics.suspiciousClicks],
            ["Đơn ghi nhận", analytics.data.analytics.conversions],
            ["Tỷ lệ chuyển đổi (%)", analytics.data.analytics.conversionRate],
            ["Qua link", analytics.data.analytics.breakdownByVia.link],
            ["Qua QR", analytics.data.analytics.breakdownByVia.qr],
          ] as const).map(([name, value]) => <View key={name} style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 7, borderBottomWidth: 1, borderColor: colors.line }}><Text style={styles.caption}>{name}</Text><Text style={styles.productName}>{value.toLocaleString("vi-VN")}</Text></View>)}
        </>}
      </Sheet>}
      {qr && (
        <Sheet title="Mã QR tiếp thị" close={() => setQr(null)}>
          <Image
            source={{
              uri: `${environment.apiUrl}/collaborator/referral-links/${qr}/qr?format=png&size=512`,
              headers: { Authorization: `Bearer ${tokenSession.get() || ""}` },
            }}
            style={{ width: "100%", aspectRatio: 1 }}
            resizeMode="contain"
            onError={() =>
              setQrError("Chưa tải được ảnh QR. Hãy đóng và thử lại.")
            }
          />
          <ErrorNotice error={qrError} />
          <Caption>Mã QR trỏ tới link tiếp thị do hệ thống quản lý.</Caption>
          <Button
            title="Lưu / chia sẻ ảnh PNG"
            secondary
            loading={command.busy}
            onPress={() =>
              void command.run(() =>
                shareExport(
                  `/collaborator/referral-links/${qr}/qr?format=png&size=1024&download=true`,
                  `SCANMS-QR-${qr}.png`,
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
