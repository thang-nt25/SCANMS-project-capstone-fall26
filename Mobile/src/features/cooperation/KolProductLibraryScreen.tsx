import { useState } from "react";
import { FlatList, Image, Linking, Pressable, Share, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { z } from "zod";
import { api, tokenSession } from "../../services/api";
import { environment } from "../../config/environment";
import { ProductSchema, PaginationSchema, money, type Product } from "../../types/contracts";
import { useAuth } from "../auth/AuthProvider";
import { useMobileNavigation } from "../../navigation/router";
import { useOperation } from "../../hooks/useOperation";
import { useSuccessToast } from "../../components/SuccessToast";
import { BottomSheet } from "../../components/BottomSheet";
import { ProductPhoto } from "../../components/ProductPhoto";
import { Icon } from "../../components/commerce";
import { Button, Caption, Card, Empty, ErrorNotice, Field, Loading, Screen } from "../../components/ui";
import { colors } from "../../theme/tokens";
import { useResource } from "../common/shared";
import { Sample, Eligibility } from "../samples/sample-contracts";
import { SampleRequestForm } from "../samples/SampleRequestForm";
import { usePartnerActivity } from "./use-partner-activity";
import { productRemuneration, productSampleState } from "./kol-product-library";
import { referralBrowserUrl } from "../marketing/referral-link-input";

const Products = z.object({ items: z.array(ProductSchema), pagination: PaginationSchema });
const Link = z.object({ id: z.string(), productId: z.string().optional(), product: z.object({ id: z.string().optional() }).nullish(), shortUrl: z.string().url(), expiresAt: z.string().nullish() });
const Links = z.object({ data: z.array(Link), meta: z.object({ totalPages: z.number() }) });

export function KolProductLibraryScreen({ storeId }: { storeId?: string }) {
  const { session } = useAuth();
  const navigation = useMobileNavigation();
  const { width } = useWindowDimensions();
  const columns = width >= 768 ? 2 : 1;
  const operation = useOperation();
  const toast = useSuccessToast();
  const activity = usePartnerActivity();
  const relationship = activity.result.data?.find(item => item.storeId === storeId);
  const approved = relationship?.status === "APPROVED";
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [sampleProduct, setSampleProduct] = useState<Product>();
  const [link, setLink] = useState<z.infer<typeof Link>>();
  const [qrError, setQrError] = useState("");
  const result = useQuery({
    queryKey: [session!.user.id, "partner-product-library", storeId],
    enabled: !!storeId,
    refetchInterval: 30000,
    queryFn: async ({ signal }) => {
      const items: Product[] = [];
      for (let page = 1; ; page++) {
        const response = Products.parse(await api.request(`/products?storeId=${encodeURIComponent(storeId!)}&page=${page}&limit=100`, { signal }));
        items.push(...response.items.filter(product => (product.storeId || product.store?.id) === storeId));
        if (page >= response.pagination.totalPages || !response.items.length) break;
      }
      return [...new Map(items.map(product => [product.id, product])).values()];
    },
  });
  const samples = useResource("partner-product-samples", `/sample-requests/my?storeId=${encodeURIComponent(storeId || "")}`, z.array(Sample), !!storeId);
  const eligibility = useResource("sample-eligibility", "/sample-requests/my/eligibility", Eligibility);
  const visible = (result.data || []).filter(product => `${product.title} ${product.sku || ""}`.toLocaleLowerCase("vi").includes(search.trim().toLocaleLowerCase("vi")));
  const chosen = (result.data || []).filter(product => selected.includes(product.id));
  const toggle = (id: string) => setSelected(previous => previous.includes(id) ? previous.filter(value => value !== id) : [...previous, id]);
  const refresh = () => { void result.refetch(); void samples.refetch(); void eligibility.refetch(); void activity.proposals.refetch(); void activity.result.refetch(); };
  const getLink = (product: Product) => void operation.run(async () => {
    let existing: z.infer<typeof Link> | undefined;
    for (let page = 1; ; page++) {
      const response = Links.parse(await api.request(`/collaborator/referral-links?storeId=${encodeURIComponent(storeId!)}&status=ACTIVE&page=${page}&limit=100`));
      existing = response.data.find(item => (item.productId || item.product?.id) === product.id && (!item.expiresAt || Date.parse(item.expiresAt) > Date.now()));
      if (existing || page >= response.meta.totalPages || !response.data.length) break;
    }
    // Reuse the shop's automatic link first, as on web. Only create if no usable link exists.
    const shared = existing || Link.parse(await api.request("/collaborator/referral-links", {
      method: "POST", body: { productId: product.id, label: `Chia sẻ: ${product.title}`.slice(0, 150), channel: "OTHER" },
    }));
    setQrError(""); setLink(shared);
  });
  if (!storeId) return <Empty text="Mở sản phẩm từ gian hàng trong mục Hợp tác." />;
  return <Screen>
    <FlatList key={columns} numColumns={columns} data={visible} keyExtractor={item => item.id}
      contentContainerStyle={{ padding: 12, gap: 10, paddingBottom: 24 }} columnWrapperStyle={columns > 1 ? { gap: 10 } : undefined}
      refreshing={result.isRefetching || samples.isRefetching} onRefresh={refresh}
      ListHeaderComponent={<View style={{ gap: 10, marginBottom: 4 }}>
        <Text style={styles.heading}>{relationship?.store?.name || result.data?.[0]?.store?.name || "Sản phẩm hợp tác"}</Text>
        <Caption>Sản phẩm dành cho KOL · {result.data?.length ?? "—"} sản phẩm</Caption>
        <Field label="Tìm sản phẩm hoặc SKU" value={search} onChangeText={setSearch} />
        <View style={styles.selection}>
          <Pressable accessibilityRole="checkbox" accessibilityLabel="Chọn tất cả sản phẩm đang hiển thị" accessibilityState={{ checked: visible.length > 0 && visible.every(product => selected.includes(product.id)) }} onPress={() => setSelected(previous => visible.length && visible.every(product => previous.includes(product.id)) ? previous.filter(id => !visible.some(product => product.id === id)) : [...new Set([...previous, ...visible.map(product => product.id)])])} style={styles.check}>
            <Icon name={visible.length > 0 && visible.every(product => selected.includes(product.id)) ? "check-square" : "square"} size={20} color={colors.strong} /><Text style={styles.small}>Chọn tất cả</Text>
          </Pressable>
          {chosen.length > 0 && <Button title={`Đề xuất Deal · ${chosen.length} sản phẩm`} secondary disabled={!approved} onPress={() => navigation.navigate("DealEditor", { product: chosen[0], products: chosen, storeId })} />}
        </View>
        {!approved && !activity.result.isLoading && <Caption>Cần liên kết hợp tác để lấy link, xin mẫu và đề xuất Deal.</Caption>}
        <ErrorNotice error={result.error || samples.error || eligibility.error || activity.result.error || activity.proposals.error || operation.error} retry={refresh} />
        {result.isLoading && <Loading />}
      </View>}
      ListEmptyComponent={!result.isLoading && !result.error ? <Empty text="Không có sản phẩm phù hợp." /> : undefined}
      renderItem={({ item: product }) => {
        const sample = samples.data && productSampleState(product, samples.data, eligibility.data?.canRequest === true, approved);
        const remuneration = activity.proposals.data && !activity.proposals.error ? productRemuneration(product, activity.proposals.data, storeId) : null;
        return <Card style={styles.card}>
          <View style={styles.identity}>
            <Pressable accessibilityRole="checkbox" accessibilityLabel={`Chọn ${product.title} vào Deal`} accessibilityState={{ checked: selected.includes(product.id) }} onPress={() => toggle(product.id)}>
              <ProductPhoto uri={product.imageUrl?.startsWith("/assets/") ? `https://scanms.io.vn${product.imageUrl}` : product.imageUrl} resizeMode="contain" style={{ width: columns === 1 ? 88 : 72, height: columns === 1 ? 88 : 72, borderRadius: 12 }} />
              <View style={styles.checkbox}><Icon name={selected.includes(product.id) ? "check-square" : "square"} size={20} color={colors.strong} /></View>
            </Pressable>
            <View style={{ flex: 1, minWidth: 0, gap: 5 }}>
              <Caption>{product.sku || "Chưa có SKU"}</Caption><Text style={styles.name}>{product.title}</Text><Text style={styles.price}>{money(product.price)}</Text>
            </View>
          </View>
          <View style={styles.sample}>
            <Text style={[styles.small, { flex: 1 }]}>{sample?.description || (samples.error ? "Chưa tải được lịch sử mẫu" : "Đang kiểm tra mẫu…")}</Text>
            {sample?.sample && <Button title="Xem yêu cầu" secondary onPress={() => navigation.navigate("Business", { feature: "samples", storeId, id: sample.sample!.id })} />}
          </View>
          <View style={styles.metrics}>
            <View style={[styles.metric, { borderRightWidth: 1, borderRightColor: colors.brandBorder }]}><Caption>Thù lao áp dụng</Caption><Text style={styles.rate}>{remuneration ? `${remuneration.rate}%` : "—"}</Text></View>
            <View style={styles.metric}><Caption>Ước tính</Caption><Text style={styles.rate}>{remuneration ? money(remuneration.amount) : "—"}</Text></View>
          </View>
          <View style={styles.actions}>
            <View style={{ flex: 1 }}><Button title="Lấy link" soft loading={operation.busy} disabled={!approved || product.isAffiliateEnabled === false} onPress={() => getLink(product)} /></View>
            <View style={{ flex: 1 }}><Button title={sample?.button || "Kiểm tra…"} secondary disabled={!sample?.canRequest || !eligibility.data} onPress={() => setSampleProduct(product)} /></View>
            <View style={{ flex: 1 }}><Button title="Đề xuất Deal" secondary disabled={!approved} onPress={() => navigation.navigate("DealEditor", { product, storeId })} /></View>
          </View>
        </Card>;
      }} />
    {sampleProduct && <SampleRequestForm key={sampleProduct.id} initialProductId={sampleProduct.id} eligibility={eligibility.data} done={() => { setSampleProduct(undefined); void samples.refetch(); }} />}
    {link && <BottomSheet title="Link & QR tiếp thị của bạn" close={() => setLink(undefined)}>
      <Text selectable style={styles.name}>{link.shortUrl}</Text>
      <Image source={{ uri: `${environment.apiUrl}/collaborator/referral-links/${encodeURIComponent(link.id)}/qr?format=png&size=512`, headers: { Authorization: `Bearer ${tokenSession.get() || ""}` } }} style={{ width: "100%", aspectRatio: 1 }} resizeMode="contain" onError={() => setQrError("Chưa tải được mã QR. Hãy đóng và thử lại.")} />
      <Button title="Sao chép link" onPress={() => void operation.run(async () => { await Clipboard.setStringAsync(link.shortUrl); toast("Đã sao chép link tiếp thị"); })} />
      <Button title="Mở liên kết QR" secondary disabled={operation.busy} onPress={() => void operation.run(() => Linking.openURL(referralBrowserUrl(link.shortUrl, true)))} />
      <Button title="Chia sẻ link" secondary onPress={() => void operation.run(() => Share.share({ message: link.shortUrl }))} />
      <ErrorNotice error={qrError || operation.error} />
    </BottomSheet>}
  </Screen>;
}

const styles = StyleSheet.create({
  heading: { fontSize: 17, lineHeight: 23, fontWeight: "700", color: colors.ink },
  selection: { padding: 12, borderRadius: 12, backgroundColor: colors.soft, borderWidth: 1, borderColor: colors.brandBorder, gap: 10 },
  check: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 32 },
  card: { flex: 1, minWidth: 0, gap: 14, padding: 16, marginVertical: 0, marginHorizontal: 0, borderRadius: 16 },
  identity: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  checkbox: { position: "absolute", top: -3, left: -3, borderRadius: 4, backgroundColor: colors.white },
  name: { color: colors.ink, fontSize: 15, lineHeight: 22, fontWeight: "600" },
  price: { color: colors.ink, fontSize: 17, lineHeight: 24, fontWeight: "700" },
  small: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  sample: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 36 },
  metrics: { flexDirection: "row", borderRadius: 12, padding: 12, backgroundColor: colors.soft, borderWidth: 1, borderColor: colors.brandBorder, gap: 8 },
  metric: { flex: 1, alignItems: "center", gap: 5 },
  rate: { color: colors.strong, fontSize: 16, fontWeight: "700" },
  actions: { flexDirection: "row", alignItems: "stretch", gap: 8, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.line },
});
