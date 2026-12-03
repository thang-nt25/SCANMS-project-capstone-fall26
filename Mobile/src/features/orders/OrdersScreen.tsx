import { useEffect, useState } from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Linking from "expo-linking";
import { z } from "zod";
import { useMobileNavigation, type ScreenProps } from "../../navigation/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { orders } from "../../services/scanms";
import {
  Badge,
  Button,
  Caption,
  Card,
  Empty,
  ErrorNotice,
  Loading,
  PageControls,
  Screen,
  Title,
  s,
} from "../../components/ui";
import { AppBar, Icon, IconButton } from "../../components/commerce";
import { colors } from "../../theme/tokens";
import { money, statusText } from "../../types/contracts";
import { useAuth } from "../auth/AuthProvider";
import { useStoreScope } from "../auth/StoreScope";
import { TrackingCard } from "./TrackingCard";
import { FulfillmentForm } from "./FulfillmentForm";
import { CustomerOrderDetailScreen } from "./CustomerOrderDetailScreen";
import { DetailLine } from "../common/shared";
import { ProductPhoto } from "../../components/ProductPhoto";
import { BottomSheet } from "../../components/BottomSheet";
import { api } from "../../services/api";
import { useOperation } from "../../hooks/useOperation";

const PrintBatch = z.object({ batches: z.array(z.object({
  environment: z.enum(["LIVE", "TEST"]),
  printA6Url: z.url().refine(value => {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && !url.port &&
      ["online-gateway.ghn.vn", "dev-online-gateway.ghn.vn"].includes(url.hostname) &&
      url.pathname === "/a5/public-api/printA5" && url.searchParams.has("token");
  }),
})).min(1) });

export function OrdersScreen({ shopping = false }: { shopping?: boolean } = {}) {
  const { session } = useAuth(),
    { store } = useStoreScope(),
    params = useLocalSearchParams<{ status?: string; entry?: string }>();
  const role = shopping ? "CUSTOMER" : session!.user.role,
    navigation = useMobileNavigation(), router = useRouter();
  const client = useQueryClient();
  const [selectionMode, setSelectionMode] = useState<"print" | "prepare" | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [printResult, setPrintResult] = useState<z.infer<typeof PrintBatch>>();
  const [selectionMessage, setSelectionMessage] = useState("");
  const printing = useOperation();
  const [status, setStatus] = useState(""),
    [page, setPage] = useState(1),
    [input, setInput] = useState(""),
    [keyword, setKeyword] = useState("");
  useEffect(() => {
    setStatus(params.status || "");
    setPage(1);
  }, [params.status, params.entry]);
  const result = useQuery({
    queryKey: [session!.user.id, "orders", role, store?.id, page, keyword, status],
    queryFn: ({ signal }) =>
      orders(role, page, keyword, store?.id, signal, status),
    enabled: role !== "SHOP_MANAGER" || Boolean(store),
    refetchInterval: 5000,
  });
  const filters = [
    { value: "", label: "Tất cả" },
    { value: "UNPAID", label: "Chưa thanh toán" },
    { value: "PENDING", label: "Chờ xác nhận" },
    { value: "SHIPPING", label: "Đang giao" },
    { value: "DELIVERED", label: "Đã giao" },
    { value: "COMPLETED", label: "Hoàn tất" },
    { value: role === "CUSTOMER" || role === "COLLABORATOR" ? "RETURNED" : "RETURNS", label: "Đổi trả" },
    { value: "CANCELLED", label: "Đã hủy" },
  ];
  const submit = () => {
    setKeyword(input.trim());
    setPage(1);
  };
  const print = () => void printing.run(async () => {
    setPrintResult(PrintBatch.parse(await api.request("/shipping/ghn/print-batch", {
      method: "POST", body: { orderIds: picked }, timeout: 45000,
    })));
  });
  const prepare = () => void printing.run(async () => {
    const settled = await Promise.allSettled(picked.map(async id => z.object({ success: z.literal(true), shopConfirmedAt: z.string().min(1) }).parse(await api.request(`/orders/${id}/confirm`, { method: "POST" }))));
    const confirmed = settled.filter(result => result.status === "fulfilled").length;
    const failed = settled.length - confirmed;
    setSelectionMessage(`Đã xác nhận ${confirmed} đơn${failed ? ` · ${failed} đơn thất bại, hãy tải lại và kiểm tra` : ""}.`);
    setPicked([]);
    await client.invalidateQueries({ queryKey: [session!.user.id, "orders"] });
  });
  const toggleMode = (mode: "print" | "prepare") => {
    setSelectionMode(current => current === mode ? null : mode);
    setPicked([]);
    setSelectionMessage("");
    printing.clearError();
  };
  return (
    <View style={{ flex: 1, backgroundColor: colors.canvas }}>
      {!shopping && <AppBar
        title={role === "CUSTOMER" || role === "COLLABORATOR" ? "Đơn mua của tôi" : "Quản lý đơn hàng"}
      >
        {(role === "CUSTOMER" || role === "COLLABORATOR") && <IconButton name="search" label="Tra cứu đơn hàng" onPress={() => router.push("/tracking")} />}
        {role === "SHOP_MANAGER" && <><IconButton name="check-square" label="Xác nhận đơn hàng loạt" onPress={() => toggleMode("prepare")} /><IconButton name="printer" label="In tem GHN hàng loạt" onPress={() => toggleMode("print")} /></>}
      </AppBar>}
      {selectionMode && <View style={{ paddingHorizontal: 12, paddingVertical: 6, gap: 6 }}>
        <Button title={selectionMode === "print" ? `Tạo tem GHN A6 (${picked.length}/20)` : `Xác nhận ${picked.length} đơn đang chờ`} soft disabled={!picked.length}
          loading={printing.busy} onPress={selectionMode === "print" ? print : prepare} />
        <Caption>{selectionMode === "print" ? "Chọn đơn có vận đơn GHN." : "Chọn đơn PENDING chưa được Shop xác nhận."} Lựa chọn được giữ khi chuyển trang.</Caption>
        {!!selectionMessage && <Caption>{selectionMessage}</Caption>}
        <ErrorNotice error={printing.error} />
      </View>}
      <View style={orderStyles.search}>
        <Icon name="search" size={16} color={colors.muted} />
        <TextInput
          accessibilityLabel="Tìm đơn hàng"
          placeholder="Tìm theo mã đơn hàng…"
          placeholderTextColor={colors.muted}
          style={{
            flex: 1,
            fontSize: 13,
            color: colors.ink,
            paddingVertical: 10,
          }}
          value={input}
          onChangeText={setInput}
          onSubmitEditing={submit}
          returnKeyType="search"
        />
        <IconButton name="arrow-right" label="Tìm đơn" onPress={submit} />
      </View>
      <View style={{ backgroundColor: colors.white }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 8, gap: 7 }}
        >
          {filters.map((item) => (
            <Pressable
              key={item.value}
              accessibilityRole="button"
              accessibilityState={{ selected: item.value === status }}
              onPress={() => {
                setStatus(item.value);
                setPage(1);
              }}
              style={[
                orderStyles.filter,
                item.value === status && { borderColor: colors.brand, backgroundColor: colors.soft },
              ]}
            >
              <Text
                style={{
                  fontSize: 12,
                  color: item.value === status ? colors.strong : colors.muted,
                  fontWeight: item.value === status ? "700" : "400",
                }}
              >
                {item.label}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
      <ErrorNotice error={result.error} retry={() => void result.refetch()} />
      {result.isLoading ? (
        <Loading />
      ) : (
        <FlatList
          data={result.data?.items || []}
          keyExtractor={(item) => item.id}
          refreshing={result.isRefetching}
          onRefresh={() => void result.refetch()}
          contentContainerStyle={{
            padding: 12,
            paddingBottom: 24,
            flexGrow: 1,
          }}
          showsVerticalScrollIndicator={false}
          ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
          ListEmptyComponent={
            !result.error ? (
              <Empty
                title="Chưa có đơn hàng"
                text="Các đơn ở trạng thái này sẽ xuất hiện tại đây."
              />
            ) : undefined
          }
          renderItem={({ item }) => {
            const printable = Boolean(item.trackingNumber && /GHN|Giao Hàng Nhanh/i.test(item.carrierName || "") &&
              !/^(?:TEST-GHN-|GHN-)[A-Z0-9]{9}$/i.test(item.trackingNumber));
            const selectable = selectionMode === "prepare" ? item.status === "PENDING" && !item.shopConfirmedAt : printable;
            const checked = picked.includes(item.id);
            const product = item.orderItems?.[0]?.product,
              title =
                product?.title ||
                item.items?.[0]?.title ||
                "Sản phẩm trong đơn hàng";
            const quantity =
              item.orderItems?.reduce((sum, row) => sum + row.quantity, 0) ||
              item.items?.reduce((sum, row) => sum + row.quantity, 0);
            return (
              <Pressable
                accessibilityRole={selectionMode ? "checkbox" : "button"}
                accessibilityState={selectionMode ? { checked, disabled: !selectable } : undefined}
                accessibilityLabel={(selectionMode ? "Chọn đơn " : "Xem đơn ") + item.externalOrderSn}
                disabled={Boolean(selectionMode && (!selectable || (!checked && picked.length >= 20) || printing.busy))}
                onPress={() => {
                  if (!selectionMode) navigation.navigate("OrderDetail", { order: item });
                  else setPicked(current => checked ? current.filter(id => id !== item.id) : [...current, item.id]);
                }}
                style={orderStyles.card}
              >
                <View style={orderStyles.shop}>
                  {selectionMode && <Icon name={checked ? "check-square" : "square"} size={17} color={selectable ? colors.strong : colors.line} />}
                  <Icon name="shopping-bag" size={14} color={colors.strong} />
                  <Text style={orderStyles.shopName} numberOfLines={1}>
                    {item.store?.name || "SCANMS"}
                  </Text>
                  <Text style={orderStyles.status}>
                    {statusText(item.status)}
                  </Text>
                </View>
                <View style={orderStyles.product}>
                  <View style={orderStyles.image}>
                    <ProductPhoto
                      uri={product?.imageUrl || item.items?.[0]?.imageUrl}
                      style={StyleSheet.absoluteFill}
                    />
                  </View>
                  <View style={{ flex: 1, gap: 7 }}>
                    <Text style={orderStyles.title} numberOfLines={2}>
                      {title}
                    </Text>
                    <Text numberOfLines={1} style={orderStyles.meta}>
                      {item.externalOrderSn}
                    </Text>
                    <Text style={orderStyles.meta}>
                      {quantity ? String(quantity) + " sản phẩm · " : ""}
                      {new Date(item.createdAt).toLocaleDateString("vi-VN")}
                    </Text>
                    {item.customerName && role === "SHOP_MANAGER" && <Text numberOfLines={1} style={orderStyles.meta}>Khách: {item.customerName}</Text>}
                  </View>
                </View>
                <View style={orderStyles.summary}>
                  <Text style={orderStyles.meta}>Thành tiền</Text>
                  <Text style={orderStyles.price}>
                    {money(item.finalAmount)}
                  </Text>
                </View>
                <View style={orderStyles.detail}><Text style={orderStyles.link}>{selectionMode === "print" ? item.trackingNumber ?? "Chưa có vận đơn" : selectionMode === "prepare" ? "Chờ xác nhận" : "Xem chi tiết"}</Text><Icon name={selectionMode === "print" ? "printer" : selectionMode === "prepare" ? "check" : "chevron-right"} size={15} color={colors.strong} /></View>
              </Pressable>
            );
          }}
          ListFooterComponent={
            result.data ? (
              <PageControls
                page={page}
                totalPages={result.data.totalPages}
                loading={result.isFetching}
                onChange={setPage}
              />
            ) : undefined
          }
        />
      )}
      {printResult && <BottomSheet title="In tem vận đơn GHN" close={() => setPrintResult(undefined)}>
        {printResult.batches.map(batch => <Button key={batch.environment}
          title={batch.environment === "LIVE" ? "Mở bản in GHN A6" : "Mở bản in thử nghiệm A6"}
          secondary disabled={printing.busy}
          onPress={() => void printing.run(() => Linking.openURL(batch.printA6Url))} />)}
        <ErrorNotice error={printing.error} />
      </BottomSheet>}
    </View>
  );
}
const orderStyles = StyleSheet.create({
  search: {
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    paddingLeft: 13,
    marginHorizontal: 14,
    marginBottom: 10,
    borderRadius: 10,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
  },
  filter: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 10,
  },
  card: {
    padding: 13,
    borderRadius: 13,
    backgroundColor: colors.white,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    gap: 12,
  },
  shop: {
    flexDirection: "row",
    gap: 6,
    alignItems: "center",
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.line,
  },
  shopName: { flex: 1, fontSize: 12, fontWeight: "600", color: colors.ink },
  status: { fontSize: 10, color: colors.strong, backgroundColor: colors.soft, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 7, maxWidth: "40%" },
  product: { flexDirection: "row", gap: 12 },
  image: {
    width: 76,
    height: 80,
    borderRadius: 9,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.soft,
  },
  title: { fontSize: 13, fontWeight: "500", lineHeight: 18, color: colors.ink },
  meta: { fontSize: 11, color: colors.muted },
  summary: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    paddingTop: 12,
  },
  price: { fontSize: 16, fontWeight: "700", color: colors.strong },
  link: { fontSize: 11, color: colors.muted, textAlign: "right" },
  detail: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, minHeight: 36, borderWidth: 1, borderColor: colors.line, borderRadius: 8 },
});

export function OrderDetailScreen(props: ScreenProps<"OrderDetail">) {
  const { session } = useAuth();
  if (session!.user.role === "CUSTOMER" || session!.user.role === "COLLABORATOR")
    return <CustomerOrderDetailScreen {...props} />;
  if (!props.route.params.order)
    return (
      <Screen scroll>
        <Caption>Hãy mở đơn hàng từ danh sách quản lý.</Caption>
      </Screen>
    );
  return <ManagedOrderDetailScreen {...props} />;
}

function ManagedOrderDetailScreen({
  route,
}: ScreenProps<"OrderDetail">) {
  const { session } = useAuth(),
    { store } = useStoreScope(),
    client = useQueryClient(),
    initial = route.params.order!;
  const detail = useQuery({
    queryKey: [session!.user.id, "order-detail", initial.id],
    queryFn: async ({ signal }) => {
      const found = (
        await orders(
          session!.user.role,
          1,
          initial.externalOrderSn,
          store?.id,
          signal,
        )
      ).items.find((item) => item.id === initial.id);
      if (!found)
        throw new Error("Không tìm thấy đơn trong phạm vi tài khoản hiện tại.");
      return found;
    },
    refetchInterval: 5000,
  });
  const order = detail.data || initial;
  return (
    <Screen scroll>
      <Title>{order.externalOrderSn}</Title>
      <Badge>{statusText(order.status)}</Badge>
      <Text style={s.price}>{money(order.finalAmount)}</Text>
      <Caption>{order.store?.name}</Caption>
      <Text>{order.customerName}</Text>
      <Text>{order.shippingAddress}</Text>
      {order.totalAmount != null && (
        <DetailLine label="Tiền hàng" value={money(order.totalAmount)} />
      )}
      {order.shippingFee != null && (
        <DetailLine label="Phí vận chuyển" value={money(order.shippingFee)} />
      )}
      {order.discountAmount != null && (
        <DetailLine label="Giảm giá" value={money(order.discountAmount)} />
      )}
      <DetailLine
        label="Phương thức thanh toán"
        value={order.paymentMethod || order.rawPayload?.paymentMethod}
      />
      <DetailLine
        label="Trạng thái thanh toán"
        value={statusText(
          order.paymentStatus || order.rawPayload?.paymentStatus || "",
        )}
      />
      <TrackingCard order={order} />
      {session!.user.role === "SHOP_MANAGER" &&
        detail.data &&
        !detail.error && (
          <FulfillmentForm
            order={detail.data}
            refresh={async () => {
              await detail.refetch();
              await client.invalidateQueries({
                queryKey: [session!.user.id, "orders"],
              });
            }}
          />
        )}
      {order.items?.map((item) => (
        <Card key={item.productId}>
          <Text>{item.title}</Text>
          <Caption>
            Số lượng {item.quantity} · {money(item.unitPrice)}
          </Caption>
        </Card>
      ))}
      {order.orderItems?.map((item) => (
        <Card key={item.id}>
          <Text>{item.product?.title || "Sản phẩm"}</Text>
          <Caption>
            Số lượng {item.quantity} · {money(item.unitPrice)}
          </Caption>
        </Card>
      ))}
      <ErrorNotice error={detail.error} retry={() => void detail.refetch()} />
    </Screen>
  );
}
