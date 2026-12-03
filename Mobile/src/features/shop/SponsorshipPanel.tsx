import { useRef, useState } from "react";
import { Linking, View } from "react-native";
import * as Crypto from "expo-crypto";
import { z } from "zod";
import { BottomSheet } from "../../components/BottomSheet";
import { Badge, Button, Caption, Card, Empty, ErrorNotice, Field, PageControls, Title } from "../../components/ui";
import { ProductPhoto } from "../../components/ProductPhoto";
import { DetailLine, QueryState, useActor, useCommand, useResource } from "../common/shared";
import { SelectField } from "../common/SelectField";
import { VietnamExpiryField, defaultCouponExpiry } from "../coupons/VietnamExpiryField";
import { api } from "../../services/api";
import { money } from "../../types/contracts";
import { safePayosCheckout } from "../wallets/wallet-contracts";
import { Sponsorship, SponsorshipPricing, sponsorshipQuote, sponsorshipTime } from "./sponsorship-contract";

const labels: Record<string, string> = { REQUESTED: "Chờ duyệt nội dung", AWAITING_PAYMENT: "Chờ thanh toán", PAYMENT_REVIEW: "Cần đối soát", APPROVED: "Đã duyệt", REJECTED: "Đã từ chối", CANCELLED: "Đã hủy", EXPIRED: "Hết hạn" };
export function SponsorshipPanel({ close }: { close(): void }) {
  const { user, store } = useActor(), shop = user.role === "SHOP_MANAGER";
  const [page, setPage] = useState(1), [status, setStatus] = useState(""), [booking, setBooking] = useState(false);
  const [headline, setHeadline] = useState(""), [productId, setProductId] = useState("");
  const [startsAt, setStartsAt] = useState(defaultCouponExpiry), [endsAt, setEndsAt] = useState(() => new Date(Date.now() + 7 * 3600000 + 15 * 86400000).toISOString().slice(0, 16));
  const [decision, setDecision] = useState<{ id: string; cancel?: boolean }>(), [note, setNote] = useState("");
  const requestKey = useRef(Crypto.randomUUID());
  const command = useCommand();
  const result = useResource("sponsorships", `/sponsored-placements?page=${page}${status ? `&status=${status}` : ""}`, z.object({ items: z.array(Sponsorship), totalPages: z.number() }));
  const pricing = useResource("sponsorship-pricing", "/sponsored-placements/pricing", SponsorshipPricing, shop);
  const catalog = useResource("sponsorship-products", `/public/products?storeId=${store?.id || ""}&page=1&limit=100`, z.object({ items: z.array(z.object({ id: z.string(), title: z.string() })) }), booking && shop && !!store);
  let quote: number | undefined;
  try { if (pricing.data) quote = sponsorshipQuote(startsAt, endsAt, pricing.data); } catch { /* Show validation on submission. */ }
  const book = () => void command.run(async () => {
    if (!pricing.data) throw new Error("Chưa tải được đơn giá. Hãy thử lại.");
    const title = z.string().trim().min(5, "Nhập tiêu đề từ 5 ký tự.").max(160).parse(headline);
    const quotedAmount = sponsorshipQuote(startsAt, endsAt, pricing.data);
    await api.request("/sponsored-placements", { method: "POST", body: { requestKey: requestKey.current, headline: title, startsAt: new Date(sponsorshipTime(startsAt)).toISOString(), endsAt: new Date(sponsorshipTime(endsAt)).toISOString(), quotedAmount, ...(productId ? { productId } : {}) } });
    requestKey.current = Crypto.randomUUID(); setBooking(false); setHeadline(""); await result.refetch();
  });
  const act = (approve: boolean) => {
    if (!decision) return;
    const input = z.string().trim().min(5, "Nhập ghi chú ít nhất 5 ký tự.").max(2000).safeParse(note);
    if (!input.success) { void command.run(async () => { throw input.error; }); return; }
    void command.execute(`/sponsored-placements/${decision.id}/${decision.cancel ? "cancel" : "review"}`, "PATCH", decision.cancel ? { note: input.data } : { decision: approve ? "APPROVE" : "REJECT", note: input.data }, () => { setDecision(undefined); setNote(""); });
  };
  return <BottomSheet title="Quảng bá gian hàng" close={close}>
    <SelectField label="Trạng thái" compact value={status} onChange={value => { setStatus(value); setPage(1); }} options={[{ value: "", label: "Tất cả" }, ...Object.entries(labels).map(([value, label]) => ({ value, label }))]} />
    {shop && <Button title={booking ? "Đóng đăng ký" : "Đăng ký quảng bá"} soft onPress={() => setBooking(!booking)} />}
    {booking && <Card style={{ marginHorizontal: 0 }}><Title>Đăng ký hiển thị</Title>
      <Field label="Tiêu đề *" value={headline} onChangeText={setHeadline} maxLength={160} />
      <SelectField label="Sản phẩm" compact value={productId} onChange={setProductId} options={[{ value: "", label: "Giới thiệu gian hàng" }, ...(catalog.data?.items || []).map(row => ({ value: row.id, label: row.title }))]} />
      <VietnamExpiryField label="Bắt đầu *" value={startsAt} onChange={setStartsAt} />
      <VietnamExpiryField label="Kết thúc *" value={endsAt} onChange={setEndsAt} />
      <QueryState loading={pricing.isLoading} error={pricing.error || catalog.error} retry={() => void pricing.refetch()} />
      {pricing.data && <Caption>{money(pricing.data.dailyRate)} / {pricing.data.billingHours} giờ</Caption>}
      <DetailLine label="Chi phí dự kiến" value={quote === undefined ? "Chọn lịch hiển thị" : money(quote)} />
      <Button title="Gửi duyệt nội dung" loading={command.busy} onPress={book} />
    </Card>}
    <QueryState loading={result.isLoading} error={result.error} retry={() => void result.refetch()} /><ErrorNotice error={command.error} />
    {result.data?.items.length === 0 && <Empty text="Chưa có đăng ký phù hợp." />}
    {result.data?.items.map(row => <Card key={row.id} style={{ marginHorizontal: 0 }}><Title>{row.headline}</Title><Caption>{row.store.name}</Caption><Badge>{labels[row.status] || row.status}</Badge>
      {row.product && <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}><ProductPhoto uri={row.product.imageUrl} style={{ width: 42, height: 44 }} resizeMode="contain" /><Caption>{row.product.title}</Caption></View>}
      <DetailLine label="Bắt đầu" value={new Date(row.startsAt).toLocaleString("vi-VN")} /><DetailLine label="Kết thúc" value={new Date(row.endsAt).toLocaleString("vi-VN")} />
      {row.amount != null && <DetailLine label="Chi phí" value={money(row.amount)} />}
      {!!row.reviewNote && <Caption>{row.reviewNote}</Caption>}{!!row.paymentIssue && <Caption>{row.paymentIssue}</Caption>}
      {shop && row.status === "AWAITING_PAYMENT" && <><Button title="Thanh toán qua payOS" loading={command.busy} onPress={() => void command.run(async () => {
        const response = z.object({ checkoutUrl: z.string() }).parse(await api.request(`/sponsored-placements/${row.id}/payment`, { method: "POST" }));
        const url = safePayosCheckout(response.checkoutUrl); if (!url) throw new Error("Liên kết thanh toán không hợp lệ."); await Linking.openURL(url);
      })} /><Button title="Kiểm tra thanh toán" secondary loading={command.busy} onPress={() => void command.run(async () => { await api.request(`/sponsored-placements/${row.id}/payment`); await result.refetch(); })} /></>}
      {!shop && ["REQUESTED", "PAYMENT_REVIEW"].includes(row.status) && <Button title="Xét duyệt" soft onPress={() => { setDecision({ id: row.id }); setNote(""); }} />}
      {!["CANCELLED", "EXPIRED", "REJECTED"].includes(row.status) && <Button title="Hủy đăng ký" secondary onPress={() => { setDecision({ id: row.id, cancel: true }); setNote(""); }} />}
      {decision?.id === row.id && <><Field label="Ghi chú / Lý do *" value={note} onChangeText={setNote} multiline maxLength={2000} />{!decision.cancel && <Button title="Phê duyệt" loading={command.busy} onPress={() => act(true)} />}<Button title={decision.cancel ? "Xác nhận hủy" : "Từ chối"} danger loading={command.busy} onPress={() => act(false)} /></>}
    </Card>)}
    <PageControls page={page} totalPages={result.data?.totalPages || 1} loading={result.isFetching} onChange={setPage} />
  </BottomSheet>;
}
