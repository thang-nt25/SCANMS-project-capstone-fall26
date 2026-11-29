import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { z } from "zod";
import { BottomSheet } from "../../components/BottomSheet";
import { Badge, Card, Empty, PageControls, Screen, Title } from "../../components/ui";
import { colors } from "../../theme/tokens";
import { money } from "../../types/contracts";
import { QueryState, useResource } from "../common/shared";

const Order = z.object({
  id: z.string(), orderCode: z.string(), status: z.string(), createdAt: z.string(),
  storeName: z.string(), finalAmount: z.number(), commissionAmount: z.number(),
  commissionStatus: z.string(),
  products: z.array(z.object({ title: z.string(), quantity: z.number(), unitPrice: z.number(), commissionAmount: z.number() })),
});
const Orders = z.object({
  items: z.array(Order), total: z.number(), totalPages: z.number(),
  stores: z.array(z.object({ storeId: z.string(), storeName: z.string(), ordersCount: z.number(), totalRevenue: z.number(), totalCommission: z.number(), percentage: z.number() })).optional(),
});
const Products = z.object({ items: z.array(z.object({
  productId: z.string(), productTitle: z.string(), storeName: z.string(),
  unitsSold: z.number(), ordersCount: z.number(), grossRevenue: z.number(),
  commissionEarned: z.number(), rateBreakdown: z.object({ finalRate: z.number() }),
})) });

export function KolMarketingReportsScreen() {
  const [tab, setTab] = useState<"orders" | "products" | "stores">("orders");
  const [page, setPage] = useState(1);
  const [storeId, setStoreId] = useState("");
  const [selected, setSelected] = useState<z.infer<typeof Order> | null>(null);
  const orders = useResource("kol-report-orders", `/dashboard/collaborator/referral-orders?page=${page}&limit=10${storeId ? `&storeId=${storeId}` : ""}`, Orders);
  const products = useResource("kol-report-products", "/dashboard/collaborator/top-products?limit=10", Products, tab === "products");
  return <Screen scroll>
    <Title>Báo cáo tiếp thị</Title>
    <View style={{ flexDirection: "row", gap: 6 }}>
      {([ ["orders", "Đơn hàng"], ["products", "Sản phẩm"], ["stores", "Cửa hàng"] ] as const).map(([value, label]) =>
        <View key={value} style={{ flex: 1 }}><Pressable accessibilityRole="tab" accessibilityState={{ selected: tab === value }} onPress={() => setTab(value)} style={{ minHeight: 46, justifyContent: "center", alignItems: "center", borderRadius: 10, borderWidth: 1, borderColor: tab === value ? colors.brand : colors.line, backgroundColor: tab === value ? colors.soft : colors.white }}><Text style={{ color: colors.ink, fontWeight: tab === value ? "700" : "400", fontSize: 12 }}>{label}</Text></Pressable></View>
      )}
    </View>
    {tab !== "products" && <QueryState loading={orders.isLoading} error={orders.error} retry={() => void orders.refetch()} />}
    {tab === "orders" && <>
      {storeId ? <Pressable accessibilityRole="button" onPress={() => { setStoreId(""); setPage(1); }}><Text style={{ color: colors.strong }}>Bỏ lọc cửa hàng</Text></Pressable> : null}
      {orders.data?.items.length === 0 && <Empty text="Chưa có đơn hàng tiếp thị." />}
      {orders.data?.items.map(order => <Card key={order.id}>
        <Text style={{ color: colors.ink, fontWeight: "700" }}>{order.orderCode} · {order.storeName}</Text>
        <Text style={{ color: colors.muted }}>{new Date(order.createdAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</Text>
        <Text style={{ color: colors.ink }}>Giá trị đơn: {money(order.finalAmount)}</Text>
        <Text style={{ color: colors.strong }}>Thù lao: {money(order.commissionAmount)}</Text>
        <Badge>{order.commissionStatus}</Badge>
        <Pressable accessibilityRole="button" onPress={() => setSelected(order)} style={{ minHeight: 44, justifyContent: "center" }}><Text style={{ color: colors.strong }}>Xem sản phẩm và trạng thái</Text></Pressable>
      </Card>)}
      <PageControls page={page} totalPages={orders.data?.totalPages || 1} loading={orders.isFetching} onChange={setPage} />
    </>}
    {tab === "products" && <>
      <QueryState loading={products.isLoading} error={products.error} retry={() => void products.refetch()} />
      {products.data?.items.length === 0 && <Empty text="Chưa có sản phẩm phát sinh thù lao." />}
      {products.data?.items.map(product => <Card key={product.productId}>
        <Text style={{ color: colors.ink, fontWeight: "700" }}>{product.productTitle}</Text>
        <Text style={{ color: colors.muted }}>{product.storeName} · {product.ordersCount} đơn · {product.unitsSold} sản phẩm</Text>
        <Text style={{ color: colors.ink }}>Doanh số: {money(product.grossRevenue)}</Text>
        <Text style={{ color: colors.strong }}>Thù lao: {money(product.commissionEarned)} · {product.rateBreakdown.finalRate}%</Text>
      </Card>)}
    </>}
    {tab === "stores" && <>
      {orders.data?.stores?.length === 0 && <Empty text="Chưa có doanh số theo cửa hàng." />}
      {orders.data?.stores?.map(store => <Card key={store.storeId}>
        <Text style={{ color: colors.ink, fontWeight: "700" }}>{store.storeName}</Text>
        <Text style={{ color: colors.muted }}>{store.ordersCount} đơn · {store.percentage.toFixed(1)}% tỷ trọng</Text>
        <Text style={{ color: colors.ink }}>Doanh số: {money(store.totalRevenue)}</Text>
        <Text style={{ color: colors.strong }}>Thù lao: {money(store.totalCommission)}</Text>
        <Pressable accessibilityRole="button" onPress={() => { setStoreId(store.storeId); setPage(1); setTab("orders"); }} style={{ minHeight: 44, justifyContent: "center" }}><Text style={{ color: colors.strong }}>Xem đơn của cửa hàng</Text></Pressable>
      </Card>)}
    </>}
    {selected && <BottomSheet title={selected.orderCode} close={() => setSelected(null)}>
      <Text style={{ color: colors.ink }}>Trạng thái: {selected.status} · Hoa hồng: {selected.commissionStatus}</Text>
      {selected.products.map((product, index) => <View key={`${product.title}-${index}`} style={{ paddingVertical: 8, borderBottomWidth: 1, borderColor: colors.line }}><Text style={{ color: colors.ink }}>{product.title} × {product.quantity}</Text><Text style={{ color: colors.muted }}>{money(product.unitPrice)} · Thù lao {money(product.commissionAmount)}</Text></View>)}
    </BottomSheet>}
  </Screen>;
}
