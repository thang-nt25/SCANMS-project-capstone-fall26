import { useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { z } from "zod";
import { Badge, Button, Caption, Card, Empty, ErrorNotice, Field, Screen, Title } from "../components/ui";
import { useOperation } from "../hooks/useOperation";
import { api } from "../services/api";
import { money } from "../types/contracts";
import { financeDate } from "../features/payouts/tax-document-policy";

const Orders = z.object({ orders: z.array(z.object({
  id: z.string(), externalOrderSn: z.string(), statusLabel: z.string(),
  createdAt: z.string(), finalAmount: z.number(), trackingNumber: z.string().nullish(),
  carrierName: z.string().nullish(), ghnEnvironment: z.string().nullish(),
  store: z.object({ name: z.string() }).nullish(),
  items: z.array(z.object({ id: z.string(), productTitle: z.string(), quantity: z.number() })),
})) });

export default function PublicTrackingScreen() {
  const { sn, phone: initialPhone } = useLocalSearchParams<{ sn?: string; phone?: string }>();
  const [code, setCode] = useState(typeof sn === "string" ? sn : "");
  const [phone, setPhone] = useState(typeof initialPhone === "string" ? initialPhone : "");
  const [result, setResult] = useState<z.infer<typeof Orders>>();
  const lookup = useOperation();
  const orderSn = code.trim().replace(/^#+\s*/, "");
  const cleanPhone = phone.replace(/[\s.-]/g, "");
  const ready = Boolean(orderSn) && /^(0|\+84)\d{9}$/.test(cleanPhone);
  const search = () => void lookup.run(async () => {
    setResult(undefined);
    const query = new URLSearchParams({ orderSn, phone: cleanPhone });
    setResult(Orders.parse(await api.request(`/orders/track?${query}`, { anonymous: true })));
  });
  return <Screen scroll>
    <Card>
      <Field label="Mã đơn hàng" value={code} onChangeText={setCode} maxLength={60} autoCapitalize="characters" editable={!lookup.busy} />
      <Field label="Số điện thoại nhận hàng" value={phone} onChangeText={setPhone} maxLength={20} keyboardType="phone-pad" editable={!lookup.busy} />
      <Button title="Tra cứu" soft disabled={!ready} loading={lookup.busy} onPress={search} />
      <ErrorNotice error={lookup.error} />
    </Card>
    {result?.orders.length === 0 && <Empty text="Không tìm thấy đơn phù hợp với thông tin đã nhập." />}
    {result?.orders.map(order => <Card key={order.id}>
      <Title>{order.externalOrderSn}</Title>
      <Badge>{order.statusLabel}</Badge>
      <Caption>{order.store?.name} · {financeDate(order.createdAt)}</Caption>
      {order.items.map(item => <Caption key={item.id}>{item.productTitle} × {item.quantity}</Caption>)}
      <Title>{money(order.finalAmount)}</Title>
      {order.trackingNumber && <Caption>{order.carrierName || "Vận đơn"} · {order.trackingNumber}{order.ghnEnvironment === "TEST" ? " · Thử nghiệm" : ""}</Caption>}
    </Card>)}
  </Screen>;
}
