import { CustomerOrderDetailScreen } from "../orders/CustomerOrderDetailScreen";
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter, useNavigation } from "expo-router";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { z } from "zod";
import type { ScreenProps } from "../../navigation/router";
import { api } from "../../services/api";
import { ApiError, unwrapEnvelope } from "../../services/api/client";
import { ProductPhoto } from "../../components/ProductPhoto";
import {
  Badge,
  Button,
  Caption,
  Card,
  ErrorNotice,
  Field,
  Loading,
} from "../../components/ui";
import { Icon, SectionHeading } from "../../components/commerce";
import { InfoLine } from "../../components/RecordList";
import { colors } from "../../theme/tokens";
import { money } from "../../types/contracts";
import { useAuth } from "../auth/AuthProvider";
import { AddressSchema } from "../customer/customer-contracts";
import { useOperation } from "../../hooks/useOperation";
import { useResource } from "../common/shared";
import {
  CheckoutAddressPicker,
  CheckoutAmountRow,
  CheckoutDisclosure,
  CheckoutPaymentMethods,
} from "./CheckoutPanels";
import { WalletSummarySchema } from "../wallets/wallet-contracts";
import {
  PurchaseCoordinator,
  quoteCart,
  removePurchasedCartLines,
} from "./checkout-service";
import { cartPurchaseKey, purchaseStorage } from "./checkout-storage";
import {
  CreatedPurchase,
  PurchaseAttempt,
  PurchaseInput,
  PurchaseLine,
  purchaseLineKey,
  buyNowSelection,
  deliveryAddress,
} from "./checkout-contracts";

const Policies = z.object({
  policyReturn: z.string().nullish(),
  policyWarranty: z.string().nullish(),
  policyShipping: z.string().nullish(),
});
type CheckoutGroup = {
  id: string;
  name: string;
  items: {
    line: PurchaseLine;
    title: string;
    variant?: string | null;
    image?: string | null;
    price?: number | string;
  }[];
};
const plain = (value?: string | null) =>
  value?.replace(/<[^>]+>/g, " ").trim() ||
  "Gian hàng chưa cập nhật; vui lòng liên hệ Shop để xác nhận.";

export function CheckoutScreen({ route, navigation }: ScreenProps<"Checkout">) {
  const { session } = useAuth();
  const user = session!.user;
  const fromCart = "cartItems" in route.params;
  const { groups, selectionError } = useMemo(() => {
    try {
      const params = route.params;
      if ("cartItems" in params) {
        const byStore = new Map<string, CheckoutGroup>();
        for (const item of params.cartItems) {
          const group = byStore.get(item.store.id) ?? {
            id: item.store.id,
            name: item.store.name,
            items: [],
          };
          group.items.push({
            line: PurchaseLine.parse({
              productId: item.productId,
              variantId: item.variantId ?? undefined,
              quantity: item.quantity,
            }),
            title: item.title,
            variant: item.variantName,
            image: item.imageUrl,
            price: item.price,
          });
          byStore.set(group.id, group);
        }
        return { groups: [...byStore.values()], selectionError: null };
      }
      const { product, variantId, quantity } = params;
      const variant = product.variants?.find((row) => row.id === variantId);
      return {
        groups: [
          {
            id: product.storeId || product.store?.id || "",
            name: product.store?.name || "Gian hàng SCANMS",
            items: [
              {
                line: buyNowSelection(product, variantId, quantity),
                title: product.title,
                variant: variant?.name,
                image: variant?.imageUrl || product.imageUrl,
                price: variant?.price ?? product.price,
              },
            ],
          },
        ],
        selectionError: null,
      };
    } catch (error) {
      return { groups: [], selectionError: error };
    }
  }, [route.params]);
  const storeId = groups[0]?.id ?? "";
  const purchaseScope =
    "product" in route.params ? route.params.product.id : "cart";
  const operation = useOperation(),
    client = useQueryClient(),
    router = useRouter(),
    stack = useNavigation(),
    insets = useSafeAreaInsets();
  const [addressPickerOpen, setAddressPickerOpen] = useState(false);
  const [addressId, setAddressId] = useState(""),
    [method, setMethod] = useState<"PAYOS" | "WALLET">("PAYOS");
  const [couponDrafts, setCouponDrafts] = useState<Record<string, string>>({});
  const [couponCodes, setCouponCodes] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");
  const [accepted, setAccepted] = useState(false),
    [restoring, setRestoring] = useState(true),
    [restoreError, setRestoreError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState<PurchaseAttempt | null>(null),
    [created, setCreated] = useState<CreatedPurchase | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const [cartSyncWarning, setCartSyncWarning] = useState(false);
  useEffect(() => {
    stack.setOptions({ title: created ? "Thông tin đơn hàng" : "Thanh toán" });
  }, [stack, created]);
  const coordinator = useMemo(() => {
    const key = fromCart
      ? cartPurchaseKey(user.id)
      : `scanms.purchase.${user.id}.${purchaseScope}`;
    return new PurchaseCoordinator(
      api,
      purchaseStorage(SecureStore, key, fromCart),
    );
  }, [user.id, purchaseScope, fromCart]);
  useEffect(() => {
    let active = true;
    coordinator
      .restore()
      .then((saved) => {
        if (active) {
          setAttempt(saved);
          setCreated(saved?.result || null);
        }
      })
      .catch((error: unknown) => {
        if (active) setRestoreError(error);
      })
      .finally(() => {
        if (active) setRestoring(false);
      });
    return () => {
      active = false;
    };
  }, [coordinator]);

  const addresses = useResource(
    "addresses",
    "/customer/addresses",
    z.array(AddressSchema),
  );
  const wallet = useResource("wallet", "/wallets/me", WalletSummarySchema);
  const shoppingBalance = wallet.data?.shoppingBalance ??
    (user.role === "CUSTOMER" ? wallet.data?.availableBalance : undefined);
  const policies = useQuery({
    queryKey: [user.id, "checkout-policies", groups.map((group) => group.id)],
    enabled: Boolean(storeId),
    queryFn: ({ signal }) =>
      Promise.all(
        groups.map(async (group) => ({
          name: group.name,
          ...Policies.parse(
            unwrapEnvelope(
              await api.request(
                `/stores/public/id/${encodeURIComponent(group.id)}`,
                { signal },
              ),
            ),
          ),
        })),
      ),
  });
  const payos = useResource(
    "payos-availability",
    "/orders/payos/availability",
    z.object({ available: z.boolean() }),
  );
  const address =
    addresses.data?.find((item) => item.id === addressId) ||
    addresses.data?.find((item) => item.isDefault) ||
    addresses.data?.[0];
  let addressError: unknown = null;
  let shippingAddress = "";
  try {
    if (address) shippingAddress = deliveryAddress(address);
  } catch (error) {
    addressError = error;
  }
  const quote = useQuery({
    queryKey: [
      user.id,
      "checkout-quote",
      groups.map((group) => [group.id, group.items.map((item) => item.line)]),
      shippingAddress,
      address?.phoneNumber,
      couponCodes,
    ],
    queryFn: ({ signal }) =>
      quoteCart(
        api,
        groups.map((group) => ({
          storeId: group.id,
          lines: group.items.map((item) => item.line),
        })),
        shippingAddress,
        address!.phoneNumber,
        couponCodes,
        signal,
      ),
    enabled: !restoring && !attempt && Boolean(shippingAddress && storeId),
    retry: false,
    staleTime: 15000,
  });
  const submitting = operation.busy;
  const submit = () =>
    void operation.run(async () => {
      let payload = attempt?.payload;
      if (!payload) {
        if (
          !address ||
          !storeId ||
          !quote.data ||
          !accepted ||
          !policies.data ||
          policies.error
        )
          throw new Error(
            "Kiểm tra địa chỉ, phí giao hàng và chính sách trước khi đặt.",
          );
        const latest = await quote.refetch();
        if (latest.error || !latest.data)
          throw latest.error || new Error("Chưa xác nhận được phí giao hàng.");
        if (
          JSON.stringify(latest.data.stores) !==
          JSON.stringify(quote.data.stores)
        )
          throw new Error(
            "Giá hoặc ưu đãi vừa thay đổi. Vui lòng kiểm tra tổng tiền mới rồi đặt lại.",
          );
        if (method === "PAYOS" && !payos.data?.available)
          throw new Error("PayOS chưa sẵn sàng. Chọn phương thức khác.");
        payload = PurchaseInput.parse({
          storeId,
          customerName: address.fullName,
          customerPhone: address.phoneNumber,
          shippingAddress,
          paymentMethod: method,
          policyAccepted: true,
          couponCode:
            groups.length === 1 ? latest.data.stores[0].couponCode : undefined,
          couponsByStore:
            groups.length > 1
              ? Object.fromEntries(
                  latest.data.stores.flatMap(({ storeId, couponCode }) =>
                    couponCode ? [[storeId, couponCode]] : [],
                  ),
                )
              : undefined,
          orderNotes: notes.trim() || undefined,
          idempotencyKey: Crypto.randomUUID(),
          items: groups.flatMap((group) =>
            group.items.map((item) => item.line),
          ),
        });
        setAttempt({ payload });
      }
      setCanEdit(false);
      try {
        const result = await coordinator.submit(payload);
        setCreated(result);
        setAttempt({ payload, result });
        if (fromCart) {
          try {
            await removePurchasedCartLines(api, payload.items);
          } catch {
            setCartSyncWarning(true);
          }
        }
        await client.invalidateQueries({ queryKey: [user.id] });
      } catch (error) {
        // Validation/authorization failures cannot create an order. Network/5xx/409 outcomes
        // keep the frozen payload; retrying uses the stored key, including after reopening.
        setCanEdit(
          error instanceof ApiError &&
            [400, 401, 403, 404, 422].includes(error.status) &&
            !error.unknownOutcome,
        );
        throw error;
      }
    });
  const reset = () =>
    void operation.run(async () => {
      await coordinator.clear();
      if (fromCart) {
        navigation.goBack();
        return;
      }
      setAttempt(null);
      setCreated(null);
      setCanEdit(false);
      setAccepted(false);
      await quote.refetch();
    });
  const orderRoute = user.role === "COLLABORATOR" ? "/(private)/shopping-orders" : "/(private)/(tabs)/orders";
  const viewOrders = () => router.navigate(orderRoute);
  const finishCart = () =>
    void operation.run(async () => {
      await coordinator.clear();
      router.dismissTo(orderRoute);
    });
  if (restoring) return <Loading />;
  if (restoreError)
    return (
      <View style={styles.content}>
        <ErrorNotice error={restoreError} />
        <Caption>
          Chưa đọc được lần đặt hàng trước. Mở lại màn hình để tránh đặt trùng.
        </Caption>
      </View>
    );
  if (created && fromCart) {
    return (
      <ScrollView contentContainerStyle={styles.content}>
        <Card>
          <SectionHeading title="Đã ghi nhận đơn hàng" />
          <Caption>
            {created.orders?.length ?? 1} đơn · {money(created.finalAmount)}
          </Caption>
          {created.paymentMethod === "PAYOS" && (
            <Caption>Mở từng đơn để thanh toán qua payOS.</Caption>
          )}
          {cartSyncWarning && (
            <Caption>
              Chưa cập nhật được giỏ hàng. Đơn đã được ghi nhận trong danh sách
              đơn hàng.
            </Caption>
          )}
          <ErrorNotice error={operation.error} />
          {(
            created.orders ?? [
              { ...created, store: { name: groups[0]?.name ?? "Gian hàng" } },
            ]
          ).map((order) => (
            <View key={order.publicOrderCode} style={{ gap: 4 }}>
              <Caption>
                {order.store.name} · {money(order.finalAmount)}
              </Caption>
              <Button
                title={`Xem đơn ${order.publicOrderCode}`}
                secondary
                disabled={submitting}
                onPress={() =>
                  navigation.navigate("OrderDetail", {
                    publicOrderCode: order.publicOrderCode,
                  })
                }
              />
            </View>
          ))}
          <Button
            title="Đến danh sách đơn hàng"
            loading={submitting}
            onPress={finishCart}
          />
        </Card>
      </ScrollView>
    );
  }
  if (created)
    return (
      <CustomerOrderDetailScreen
        route={{ params: { publicOrderCode: created.publicOrderCode } }}
        navigation={navigation}
        onNewPurchase={reset}
      />
    );
  if (attempt)
    return (
      <ScrollView contentContainerStyle={styles.content}>
        <Card style={{ padding: 14, gap: 12 }}>
          <SectionHeading title="Kiểm tra lần đặt hàng" />
          <Caption>
            Nếu kết nối bị gián đoạn, thử lại bằng cùng mã đặt để lấy kết quả;
            hệ thống không tạo đơn thứ hai.
          </Caption>
          <InfoLine
            label="Sản phẩm"
            value={
              fromCart
                ? `${attempt.payload.items.length} mặt hàng`
                : groups[0]?.items[0]?.title || "Đơn mua ngay"
            }
          />
          <InfoLine
            label="Số lượng"
            value={String(
              attempt.payload.items.reduce(
                (total, item) => total + item.quantity,
                0,
              ),
            )}
          />
          <InfoLine
            label="Người nhận"
            value={`${attempt.payload.customerName} · ${attempt.payload.customerPhone}`}
          />
          <Caption>{attempt.payload.shippingAddress}</Caption>
          <ErrorNotice error={operation.error} />
          <Button
            title="Kiểm tra / Thử lại cùng đơn"
            loading={submitting}
            onPress={submit}
          />
          {canEdit && (
            <Button
              title="Chỉnh lại thông tin"
              secondary
              disabled={submitting}
              onPress={reset}
            />
          )}
          <Button
            title="Xem đơn mua"
            secondary
            disabled={submitting}
            onPress={viewOrders}
          />
        </Card>
      </ScrollView>
    );
  const ready = Boolean(
    shippingAddress &&
    storeId &&
    quote.data &&
    !quote.error &&
    !quote.isFetching &&
    accepted &&
    policies.data &&
    !policies.error &&
    !submitting &&
    (method !== "PAYOS" || payos.data?.available),
  );
  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.panel}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Thay đổi địa chỉ nhận hàng"
            disabled={submitting}
            onPress={() =>
              addresses.data?.length
                ? setAddressPickerOpen(true)
                : navigation.navigate("Business", { feature: "addresses" })
            }
            style={styles.addressRow}
          >
            <Icon name="map-pin" size={19} color={colors.strong} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.heading}>Địa chỉ nhận hàng</Text>
              {address ? (
                <>
                  <Text style={styles.recipient}>
                    {address.fullName} · {address.phoneNumber}
                  </Text>
                  <Text numberOfLines={2} style={styles.small}>
                    {shippingAddress ||
                      "Địa chỉ chưa đầy đủ. Vui lòng cập nhật."}
                  </Text>
                </>
              ) : (
                <Text style={styles.small}>
                  {addresses.isLoading
                    ? "Đang tải địa chỉ…"
                    : "Thêm địa chỉ để nhận hàng"}
                </Text>
              )}
            </View>
            <View style={{ alignItems: "center", gap: 4 }}>
              <Text style={styles.link}>Thay đổi</Text>
              <Icon name="chevron-right" size={16} color={colors.muted} />
            </View>
          </Pressable>
          <ErrorNotice
            error={addresses.error}
            retry={() => void addresses.refetch()}
          />
        </View>
        {groups.map((group) => {
          const storeQuote = quote.data?.stores.find(
            (row) => row.storeId === group.id,
          );
          return (
            <View key={group.id} style={[styles.panel, styles.inset]}>
              <View style={styles.row}>
                <Icon name="shopping-bag" size={15} color={colors.strong} />
                <Text numberOfLines={1} style={styles.heading}>
                  {group.name}
                </Text>
              </View>
              {group.items.map(({ line, title, variant, image, price }) => (
                <View key={purchaseLineKey(line)} style={styles.productRow}>
                  <ProductPhoto uri={image} style={styles.photo} />
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text numberOfLines={2} style={styles.productTitle}>
                      {title}
                    </Text>
                    {!!variant && (
                      <Text numberOfLines={1} style={styles.small}>
                        {variant}
                      </Text>
                    )}
                    <View style={styles.priceRow}>
                      <Text style={styles.unitPrice}>
                        {money(
                          storeQuote?.itemPrices[purchaseLineKey(line)] ??
                            price ??
                            0,
                        )}
                      </Text>
                      <Text style={styles.small}>×{line.quantity}</Text>
                    </View>
                  </View>
                </View>
              ))}
              {groups.length > 1 && storeQuote && (
                <>
                  <CheckoutAmountRow
                    label="Phí giao gian hàng"
                    value={money(storeQuote.shippingFee)}
                  />
                  <CheckoutAmountRow
                    label="Tổng gian hàng"
                    value={money(storeQuote.total)}
                  />
                </>
              )}
            </View>
          );
        })}
        <ErrorNotice error={selectionError || addressError} />
        <CheckoutDisclosure
          title="Mã KOL & ghi chú"
          icon="tag"
          summary={
            [
              quote.data?.stores
                .filter((row) => row.couponCode)
                .map((row) => row.couponCode)
                .join(", "),
              notes.trim() ? "Có ghi chú" : "",
            ]
              .filter(Boolean)
              .join(" · ") || "Thêm mã / lời nhắn"
          }
          disabled={submitting}
        >
          {groups.map((group) => {
            const draft = couponDrafts[group.id] ?? "";
            const code = couponCodes[group.id] ?? "";
            const applied = quote.data?.stores.find(
              (row) => row.storeId === group.id,
            )?.couponCode;
            return (
              <View key={group.id} style={{ gap: 8 }}>
                <Field
                  label={
                    groups.length > 1
                      ? `Mã KOL · ${group.name}`
                      : "Mã ưu đãi KOL"
                  }
                  placeholder="Nhập mã bạn đã sao chép"
                  value={draft}
                  onChangeText={(value) =>
                    setCouponDrafts((current) => ({
                      ...current,
                      [group.id]: value,
                    }))
                  }
                  autoCapitalize="characters"
                  maxLength={100}
                  editable={!submitting}
                />
                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Button
                      title="Áp dụng"
                      secondary
                      disabled={!draft.trim() || submitting || quote.isFetching}
                      onPress={() =>
                        setCouponCodes((current) => ({
                          ...current,
                          [group.id]: draft.trim().toUpperCase(),
                        }))
                      }
                    />
                  </View>
                  {!!code && (
                    <View style={{ flex: 1 }}>
                      <Button
                        title="Bỏ mã"
                        secondary
                        disabled={submitting}
                        onPress={() => {
                          setCouponCodes((current) => ({
                            ...current,
                            [group.id]: "",
                          }));
                          setCouponDrafts((current) => ({
                            ...current,
                            [group.id]: "",
                          }));
                        }}
                      />
                    </View>
                  )}
                </View>
                {applied && <Badge>Đã áp dụng {applied}</Badge>}
              </View>
            );
          })}
          <Field
            label="Ghi chú cho Shop"
            placeholder="Lời nhắn về đơn hàng (nếu có)"
            value={notes}
            onChangeText={setNotes}
            maxLength={500}
            editable={!submitting}
          />
        </CheckoutDisclosure>
        {user.role === "COLLABORATOR" && <View style={[styles.panel, styles.inset]}>
          <Caption>Đơn mua qua link hoặc mã của chính bạn không được tính thù lao cho bạn.</Caption>
        </View>}
        <View style={[styles.panel, styles.inset]}>
          <Text style={styles.heading}>Phương thức thanh toán</Text>
          <CheckoutPaymentMethods
            value={method}
            onChange={setMethod}
            balance={shoppingBalance}
            total={quote.data?.total}
            walletError={!!wallet.error}
            payosAvailable={payos.data?.available}
            disabled={submitting}
            onTopUp={user.role === "CUSTOMER" ? () => navigation.navigate("Business", { feature: "wallet" }) : undefined}
          />
          {method === "WALLET" && (
            <ErrorNotice
              error={wallet.error}
              retry={() => void wallet.refetch()}
            />
          )}
          {method === "PAYOS" && (
            <ErrorNotice
              error={payos.error}
              retry={() => void payos.refetch()}
            />
          )}
        </View>
        <View style={[styles.panel, styles.inset, { gap: 3 }]}>
          <CheckoutAmountRow
            label="Tiền hàng"
            value={quote.data ? money(quote.data.subtotal) : "—"}
          />
          {!!quote.data?.discount && (
            <CheckoutAmountRow
              label="Giảm từ mã KOL"
              value={"−" + money(quote.data.discount)}
            />
          )}
          <CheckoutAmountRow
            label="Phí vận chuyển GHN"
            value={quote.data ? money(quote.data.shippingFee) : "—"}
          />
          {quote.isFetching && (
            <Text style={styles.small}>Đang kiểm tra giá và cước GHN…</Text>
          )}
          <ErrorNotice error={quote.error} retry={() => void quote.refetch()} />
        </View>
        <CheckoutDisclosure title="Chính sách gian hàng" icon="shield">
          <ErrorNotice
            error={policies.error}
            retry={() => void policies.refetch()}
          />
          {policies.data?.map((policy, index) => (
            <View key={groups[index].id} style={{ gap: 4 }}>
              {groups.length > 1 && (
                <Text style={styles.heading}>{policy.name}</Text>
              )}
              <Caption>Đổi trả: {plain(policy.policyReturn)}</Caption>
              <Caption>Bảo hành: {plain(policy.policyWarranty)}</Caption>
              <Caption>Giao hàng: {plain(policy.policyShipping)}</Caption>
            </View>
          ))}
        </CheckoutDisclosure>
        <Pressable
          accessibilityRole="checkbox"
          accessibilityState={{ checked: accepted, disabled: submitting }}
          disabled={submitting}
          onPress={() => setAccepted(!accepted)}
          style={styles.agreementRow}
        >
          <Icon
            name={accepted ? "check-square" : "square"}
            size={20}
            color={colors.strong}
          />
          <Text style={styles.agreement}>
            Tôi đồng ý chính sách đổi trả và bảo hành{" "}
            {groups.length > 1 ? "của các gian hàng." : "của gian hàng."}
          </Text>
        </Pressable>
        <ErrorNotice error={operation.error} />
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + 10 }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.small}>Tổng thanh toán</Text>
          <Text style={styles.total}>
            {quote.data ? money(quote.data.total) : "—"}
          </Text>
        </View>
        <View style={{ flex: 1 }}>
          <Button
            title={method === "WALLET" ? "Thanh toán ví" : "Đặt hàng"}
            disabled={
              !ready ||
              (method === "WALLET" &&
                (shoppingBalance === undefined ||
                  !!wallet.error ||
                  Number(shoppingBalance) <
                    (quote.data?.total || 0)))
            }
            loading={submitting}
            onPress={submit}
          />
        </View>
      </View>
      {addressPickerOpen && (
        <CheckoutAddressPicker
          addresses={addresses.data || []}
          selected={address?.id}
          onSelect={setAddressId}
          close={() => setAddressPickerOpen(false)}
          onManage={() =>
            navigation.navigate("Business", { feature: "addresses" })
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: 10, gap: 8, backgroundColor: colors.canvas },
  panel: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: 12,
    overflow: "hidden",
  },
  inset: { padding: 12, gap: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  addressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    minHeight: 92,
  },
  recipient: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: "500",
    lineHeight: 17,
  },
  heading: {
    color: colors.ink,
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 18,
    flexShrink: 1,
  },
  link: { color: colors.strong, fontSize: 11, fontWeight: "600" },
  small: { color: colors.muted, fontSize: 11, lineHeight: 16 },
  productRow: { flexDirection: "row", gap: 10, alignItems: "center" },
  photo: { width: 58, height: 58, borderRadius: 8 },
  productTitle: {
    color: colors.ink,
    fontSize: 12,
    fontWeight: "600",
    lineHeight: 17,
  },
  title: { color: colors.ink, fontSize: 14, fontWeight: "600", lineHeight: 20 },
  priceRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  unitPrice: { color: colors.strong, fontWeight: "600", fontSize: 13 },
  agreementRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 44,
    paddingHorizontal: 2,
    gap: 8,
  },
  agreement: { flex: 1, color: colors.muted, fontSize: 11, lineHeight: 16 },
  footer: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
    padding: 10,
    backgroundColor: colors.white,
    borderTopColor: colors.line,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  total: {
    color: colors.strong,
    fontSize: 18,
    fontWeight: "700",
    marginTop: 2,
  },
});
