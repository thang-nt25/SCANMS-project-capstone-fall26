import { useState } from "react";
import { View } from "react-native";
import * as Clipboard from "expo-clipboard";
import { z } from "zod";
import { BottomSheet } from "../../components/BottomSheet";
import { FilterTabs } from "../../components/RecordList";
import { Button, Card, Caption, Empty, PageControls, Screen, Title } from "../../components/ui";
import { useSuccessToast } from "../../components/SuccessToast";
import { money } from "../../types/contracts";
import { useMobileNavigation } from "../../navigation/router";
import { amount, DetailLine, QueryState, useResource } from "../common/shared";
import { groupByStore } from "./store-groups";

const Order = z.object({
  id: z.string(), orderCode: z.string(), status: z.string(), commissionStatus: z.string(),
  createdAt: z.string(), storeName: z.string(), storeId: z.string().nullish(),
  finalAmount: amount, commissionAmount: amount, availableAt: z.string().nullish(),
  products: z.array(z.object({
    title: z.string(), unitPrice: amount.nullish(), variantName: z.string().nullish(), quantity: z.number(), commissionAmount: amount,
  })),
});
const Orders = z.object({
  items: z.array(Order), totalPages: z.number(),
  stores: z.array(z.object({
    storeId: z.string(), storeName: z.string(), ordersCount: z.number(),
    totalRevenue: amount, totalCommission: amount, percentage: z.number(),
  })),
});
const Products = z.object({
  items: z.array(z.object({
    productId: z.string(), productTitle: z.string(), storeName: z.string(),
    ordersCount: z.number(), unitsSold: z.number(), grossRevenue: amount, commissionEarned: amount,
    rateBreakdown: z.object({ baseRate: amount, tierBonus: amount, finalRate: amount, hasExclusiveDeal: z.boolean() }),
  })),
});

const tabs = [
  { value: "orders", label: "Đơn hàng" },
  { value: "products", label: "Sản phẩm" },
  { value: "stores", label: "Cửa hàng" },
] as const;
type Tab = typeof tabs[number]["value"];
type ReferralOrder = z.infer<typeof Order>;
const date = (value: string) => new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

export function referralCommissionStatus({ status, commissionStatus }: Pick<ReferralOrder, "status" | "commissionStatus">) {
  if (commissionStatus === "REVERSED") return "Đã thu hồi";
  if (status === "CANCELLED") return "Đã hủy";
  if (["RETURNED", "REFUNDED"].includes(status)) return "Đã hoàn trả";
  if (commissionStatus === "PAID") return "Đã chi trả";
  if (commissionStatus === "APPROVED") return "Khả dụng";
  if (commissionStatus === "IN_ESCROW" || ["DELIVERED", "COMPLETED"].includes(status)) return "Chờ đối soát";
  return "Tạm tính";
}

export function MarketingReportsScreen() {
  const [tab, setTab] = useState<Tab>("orders");
  const [page, setPage] = useState(1);
  const [store, setStore] = useState<{ id: string; name: string } | null>(null);
  const [selected, setSelected] = useState<ReferralOrder | null>(null);
  const navigation = useMobileNavigation();
  const toast = useSuccessToast();
  const query = new URLSearchParams({ page: String(tab === "stores" ? 1 : page), limit: "10" });
  if (tab === "orders" && store) query.set("storeId", store.id);
  const orders = useResource("kol-report-orders", `/dashboard/collaborator/referral-orders?${query}`, Orders, tab !== "products");
  const products = useResource("kol-report-products", "/dashboard/collaborator/top-products?limit=10", Products, tab === "products");
  const result = tab === "products" ? products : orders;

  return <Screen scroll>
    <FilterTabs label="Loại báo cáo" value={tab} options={tabs} onChange={value => {
      const next = tabs.find(option => option.value === value);
      if (next) setTab(next.value);
    }} />
    <QueryState loading={result.isLoading} error={result.error} retry={() => void result.refetch()} />
    {tab === "orders" && <>
      {store && <Button title={`${store.name} · Xóa bộ lọc`} secondary onPress={() => { setStore(null); setPage(1); }} />}
      {orders.data?.items.length === 0 && <>
        <Empty text="Chưa phát sinh đơn hàng tiếp thị." />
        <Button title="Xem link tiếp thị" secondary onPress={() => navigation.navigate("Business", { feature: "marketing", storeId: store?.id })} />
      </>}
      {groupByStore(orders.data?.items || [], order => ({ id: order.storeId || undefined, name: order.storeName })).map(group => (
        <View key={group.id} style={{ gap: 8 }}>
          <Title>{group.name}</Title>
          {group.items.map(order => <Card key={order.id}>
            <Caption>{date(order.createdAt)} · {referralCommissionStatus(order)}</Caption>
            <DetailLine label="Giá trị đơn" value={money(order.finalAmount)} />
            <DetailLine label="Thù lao ghi nhận" value={money(["RETURNED", "REFUNDED", "CANCELLED"].includes(order.status) || order.commissionStatus === "REVERSED" ? 0 : order.commissionAmount)} />
            <Button title={`Xem đơn ${order.orderCode}`} secondary onPress={() => setSelected(order)} />
          </Card>)}
        </View>
      ))}
      {orders.data && <PageControls page={page} totalPages={Math.max(1, orders.data.totalPages)} loading={orders.isFetching}
        onChange={setPage} />}
    </>}
    {tab === "products" && <>
      {products.data?.items.length === 0 && <Empty text="Chưa có doanh số sản phẩm được ghi nhận." />}
      {groupByStore(products.data?.items || [], item => ({ name: item.storeName })).map(group => (
        <View key={group.id} style={{ gap: 8 }}>
          <Title>{group.name}</Title>
          {group.items.map(item => <Card key={item.productId}>
            <Title>{item.productTitle}</Title>
            <Caption>{item.ordersCount} đơn · {item.unitsSold} sản phẩm</Caption>
            <DetailLine label="Doanh số" value={money(item.grossRevenue)} />
            <DetailLine label="Thù lao ghi nhận" value={money(item.commissionEarned)} />
            <DetailLine label={item.rateBreakdown.hasExclusiveDeal ? "Tỷ lệ theo Deal" : "Tỷ lệ tiêu chuẩn"} value={`${item.rateBreakdown.finalRate}%`} />
          </Card>)}
        </View>
      ))}
    </>}
    {tab === "stores" && <>
      {orders.data?.stores.length === 0 && <Empty text="Chưa có doanh số cửa hàng được ghi nhận." />}
      {orders.data?.stores.map(item => <Card key={item.storeId}>
        <Title>{item.storeName}</Title>
        <Caption>{item.ordersCount} đơn · {item.percentage.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}% thù lao</Caption>
        <DetailLine label="Doanh số" value={money(item.totalRevenue)} />
        <DetailLine label="Thù lao ghi nhận" value={money(item.totalCommission)} />
        <Button title="Xem đơn hàng của shop" secondary onPress={() => {
          setStore({ id: item.storeId, name: item.storeName });
          setPage(1);
          setTab("orders");
        }} />
      </Card>)}
    </>}
    {selected && <BottomSheet title={`Đơn ${selected.orderCode}`} close={() => setSelected(null)}>
      <Caption>{selected.storeName} · {date(selected.createdAt)}</Caption>
      <DetailLine label="Đối soát thù lao" value={referralCommissionStatus(selected)} />
      <DetailLine label="Giá trị đơn" value={money(selected.finalAmount)} />
      <DetailLine label="Thù lao ghi nhận" value={money(selected.commissionAmount)} />
      {selected.products.map((product, index) => <Card key={index}>
        <Title>{product.title}</Title>
        <Caption>{[product.variantName, `Số lượng ${product.quantity}`].filter(Boolean).join(" · ")}</Caption>
        {product.unitPrice != null && <DetailLine label="Đơn giá" value={money(product.unitPrice)} />}
        <DetailLine label="Thù lao sản phẩm" value={money(product.commissionAmount)} />
      </Card>)}
      {!!selected.availableAt && <Caption>Mốc khả dụng ghi nhận · {date(selected.availableAt)}</Caption>}
      <Button title="Sao chép mã đơn" secondary onPress={() => {
        void Clipboard.setStringAsync(selected.orderCode).then(copied => {
          toast(copied ? "Đã sao chép mã đơn" : "Chưa sao chép được mã đơn");
        }).catch(() => toast("Chưa sao chép được mã đơn"));
      }} />
    </BottomSheet>}
  </Screen>;
}
