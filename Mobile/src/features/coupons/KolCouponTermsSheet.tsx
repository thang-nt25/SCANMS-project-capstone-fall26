import { useState } from "react";
import { View } from "react-native";
import { BottomSheet } from "../../components/BottomSheet";
import { Button, Caption, ErrorNotice, Field } from "../../components/ui";
import { useCommand } from "../common/shared";
import { SelectField } from "../common/SelectField";
import { couponExpiryTimestamp, defaultCouponExpiry, VietnamExpiryField } from "./VietnamExpiryField";
import type { Coupon } from "./coupon-contracts";
import { parseDecimalInput } from "../../utils/decimal-input";

export function KolCouponTermsSheet({ storeId, partners, proposal, initialKolId, editing = false, close }: {
  storeId: string; partners: readonly { value: string; label: string }[];
  proposal?: Coupon; initialKolId?: string; editing?: boolean; close(): void;
}) {
  const command = useCommand();
  const [kol, setKol] = useState(initialKolId || "");
  const [code, setCode] = useState("");
  const [rate, setRate] = useState(String(proposal ? Math.max(3, Math.min(20, Number(proposal.discountValue) || 10)) : 10));
  const [cap, setCap] = useState(String(proposal?.maximumDiscountAmount ?? 50000));
  const [minimum, setMinimum] = useState(String(proposal?.minimumOrderAmount ?? 0));
  const [expiry, setExpiry] = useState(() => proposal?.expiresAt
    ? new Date(Date.parse(proposal.expiresAt) + 7 * 3600000).toISOString().slice(0, 16) : defaultCouponExpiry());
  const discountValue = parseDecimalInput(rate);
  const maximumDiscountAmount = Number(cap);
  const minimumOrderAmount = Number(minimum);
  const timestamp = couponExpiryTimestamp(expiry);
  const valid = !!storeId && (proposal || (partners.some(partner => partner.value === kol) && /^(?=.*[A-Z])[A-Z0-9]{4,20}$/.test(code))) &&
    discountValue !== null && discountValue >= 3 && discountValue <= 20 && Number.isSafeInteger(maximumDiscountAmount) && maximumDiscountAmount >= 10000 &&
    Number.isSafeInteger(minimumOrderAmount) && minimumOrderAmount >= 0 && timestamp > Date.now();
  const submit = () => {
    if (!valid || command.busy) return;
    const base = `/stores/${encodeURIComponent(storeId)}/coupons`;
    const path = proposal ? `${base}/${encodeURIComponent(proposal.id)}/${editing ? "policy" : "approve"}` : base;
    void command.execute(path, proposal ? "PATCH" : "POST", {
      discountType: "PERCENTAGE", discountValue, maximumDiscountAmount, minimumOrderAmount,
      expiresAt: new Date(timestamp).toISOString(),
      ...(proposal ? {} : { code, collaboratorId: kol, benefitType: "GOODS", scopeType: "STORE_WIDE" }),
    }, close);
  };
  return <BottomSheet title={editing ? "Đề xuất chỉnh sửa mã KOC" : proposal ? "Xét duyệt mã KOC" : "Cấp mã KOC"} close={() => { if (!command.busy) close(); }}>
    {proposal ? <Caption>{proposal.displayCode || proposal.code} · {proposal.collaborator?.fullName || "KOC"}</Caption> : <>
      <SelectField label="KOC đang hợp tác" options={partners} value={kol} onChange={setKol} disabled={command.busy || !partners.length} />
      {!partners.length && <Caption>Chưa có KOC đã chấp nhận hợp tác.</Caption>}
      <Field label="Tên mã mới" value={code} onChangeText={text => setCode(text.toUpperCase().replace(/[^A-Z0-9]/g, ""))} maxLength={20} autoCapitalize="characters" editable={!command.busy} />
    </>}
    <Caption>Phạm vi mã · {proposal?.scopeType === "PRODUCTS"
      ? proposal.couponProducts?.map(row => row.product.title).join(", ") || "Sản phẩm đã chọn"
      : "Toàn cửa hàng"}</Caption>
    <View style={{ flexDirection: "row", gap: 6 }}>
      {[5, 10, 15, 20].map(value => <View key={value} style={{ flex: 1 }}>
        <Button title={`${value}%`} secondary={discountValue !== value} disabled={command.busy} onPress={() => setRate(String(value))} />
      </View>)}
    </View>
    <Field label="Mức giảm · 3–20%" value={rate} onChangeText={setRate} keyboardType="decimal-pad" editable={!command.busy} />
    {rate.trim() !== "" && (discountValue === null || discountValue < 3 || discountValue > 20) &&
      <Caption>Nhập mức giảm từ 3 đến 20%, ví dụ 7,5.</Caption>}
    <Field label="Giảm tối đa / đơn (₫)" value={cap ? Number(cap).toLocaleString("vi-VN") : ""} onChangeText={text => setCap(text.replace(/\D/g, ""))} keyboardType="number-pad" editable={!command.busy} />
    <Field label="Đơn tối thiểu (₫)" value={minimum ? Number(minimum).toLocaleString("vi-VN") : ""} onChangeText={text => setMinimum(text.replace(/\D/g, ""))} keyboardType="number-pad" editable={!command.busy} />
    <VietnamExpiryField value={expiry} onChange={setExpiry} disabled={command.busy} />
    <Caption>{editing ? "Điều kiện hiện tại được giữ đến khi System Manager duyệt chỉnh sửa." : "Mã có hiệu lực sau khi System Manager duyệt."}</Caption>
    <ErrorNotice error={command.error} />
    <Button title="Gửi System Manager duyệt" disabled={!valid} loading={command.busy} onPress={submit} />
  </BottomSheet>;
}
