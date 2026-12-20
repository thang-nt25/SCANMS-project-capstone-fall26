import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { BottomSheet } from "../../components/BottomSheet";
import { Icon } from "../../components/commerce";
import { Button, ErrorNotice } from "../../components/ui";
import { money } from "../../types/contracts";
import { profileStyles as s } from "../account/profile-styles";
import { colors as c } from "../../theme/tokens";
import { monthlyWithdrawalTax } from './monthly-withdrawal-tax';
type LedgerRow = { id: string; transactionType: string; balanceBucket?: string; amount: string | number; balanceBefore: string | number; balanceAfter: string | number; createdAt: string; referenceType?: string | null; referenceDetails?: { storeName?: string | null; orderCode?: string | null; topUpCode?: string | null } | null };
const ledgerNames: Record<string, string> = {
  COMMISSION_PENDING: "Thù lao chờ đối soát",
  COMMISSION_APPROVED: "Mở khóa thù lao",
  PAYOUT_WITHDRAW: "Yêu cầu rút tiền",
  REVERSAL: "Thu hồi thù lao",
  PAYOUT_REJECT_REFUND: "Hoàn tiền yêu cầu rút",
};
const shoppingReferences: Record<string, string> = {
  ORDER_PAYMENT: "Thanh toán đơn hàng",
  ORDER_REFUND: "Hoàn tiền đổi trả đơn hàng",
  CUSTOMER_WITHDRAWAL: "Giữ tiền chờ rút",
  CUSTOMER_WITHDRAWAL_REFUND: "Hoàn tiền yêu cầu rút",
  TOPUP_PAYOS: "Nạp ví qua payOS",
  TOPUP_DEMO: "Nạp ví thử nghiệm",
};
const bucketNames: Record<string, string> = { AVAILABLE: "Khả dụng", PENDING: "Chờ đối soát", SHOPPING: "Ví mua sắm" };
export function WalletLedgerRow({ item, last = false }: { item: LedgerRow; last?: boolean }) {
  const [detail, setDetail] = useState(false);
  const increase = Number(item.amount) > 0;
  const shoppingLabel = item.balanceBucket === "SHOPPING" && item.referenceType
    ? shoppingReferences[item.referenceType]
    : undefined;
  const label = item.referenceType === "ESCROW_REVERSAL_FIX" ? "Hoàn phần thù lao bị thu hồi dư" : shoppingLabel || ledgerNames[item.transactionType] || "Biến động số dư";
  const bucket = item.balanceBucket ? bucketNames[item.balanceBucket] || item.balanceBucket : "Số dư ví";
  const time = new Date(item.createdAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" });
  return <><Pressable accessibilityRole="button" accessibilityLabel="Xem chi tiết biến động số dư" onPress={() => setDetail(true)} style={{ padding: 12, gap: 6, borderBottomWidth: last ? 0 : 1, borderBottomColor: c.line }}>
    <View style={[s.row, { alignItems: "flex-start" }]}>
      <View style={{ width: 30, height: 30, borderRadius: 10, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" }}><Icon name={increase ? "arrow-down-left" : "arrow-up-right"} size={16} color={c.strong} /></View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}><Text style={s.label}>{label}</Text><Text style={s.note}>{time}</Text></View>
      <Text style={[s.label, { fontSize: 15, flexShrink: 1, textAlign: "right", color: increase ? c.strong : c.ink }]}>{increase ? "+" : ""}{money(item.amount)}</Text>
    </View>
    <Text style={[s.note, { marginLeft: 40 }]}>{bucket}{item.referenceDetails?.storeName ? ` · ${item.referenceDetails.storeName}` : ""}</Text>
  </Pressable>{detail && <BottomSheet title="Chi tiết giao dịch" close={() => setDetail(false)}>
    <Text style={s.label}>{label}</Text>
    <Text style={s.label}>{increase ? "+" : ""}{money(item.amount)}</Text>
    <Text style={s.note}>{time} · {bucket}</Text>
    <Text style={s.note}>Số dư trước → sau: {money(item.balanceBefore)} → {money(item.balanceAfter)}</Text>
    {item.referenceDetails?.storeName && <Text style={s.label}>{item.referenceDetails.storeName}</Text>}
    {item.referenceDetails?.orderCode && <Text selectable style={s.note}>Đơn hàng: {item.referenceDetails.orderCode}</Text>}
    {item.referenceDetails?.topUpCode && <Text selectable style={s.note}>Mã nạp payOS: {item.referenceDetails.topUpCode}</Text>}
    <Text selectable style={s.note}>Mã giao dịch: {item.id}</Text>
  </BottomSheet>}</>;
}

type Source = { storeId: string; storeName: string; availableBalance: string | number; isActive: boolean };
export function WithdrawSheet({ stores, storeId, setStoreId, value, setValue, minimum, policy, canWithdraw, busy, error, close, submit, inline = false }: { inline?: boolean; stores: Source[]; storeId: string; setStoreId(id: string): void; value: string; setValue(value: string): void; minimum: string | number; policy: { threshold: number; rate: number; policy?: string; monthlyGross?: string | number }; canWithdraw: boolean; busy: boolean; error: unknown; close(): void; submit(): void }) {
  const [picker, setPicker] = useState(false);
  const selected = stores.find(store => store.storeId === storeId);
  const gross = Number(value), valid = /^\d{1,13}(\.\d{1,2})?$/.test(value) && gross >= Number(minimum) && !!selected?.isActive && gross <= Number(selected.availableBalance);
  const tax = policy.policy === 'MONTHLY_PROGRESSIVE_V1' ? monthlyWithdrawalTax(value, String(policy.monthlyGross ?? '0')) : Number.isFinite(gross) && gross >= policy.threshold ? Math.round(gross * policy.rate * 100) / 100 : 0;
  const content = <>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><View style={w.icon}><Icon name="arrow-up-right" size={20} color={c.strong} /></View><View style={{ flex: 1, gap: 3 }}><Text style={w.heading}>Yêu cầu rút tiền</Text><Text style={w.note}>Chuyển thù lao về tài khoản đã liên kết</Text></View></View>
    <Pressable accessibilityRole="button" accessibilityLabel="Chọn nguồn thù lao" disabled={busy} onPress={() => setPicker(true)} style={w.source}>
      <Icon name="shopping-bag" color={c.strong} size={19} /><View style={{ flex: 1, minWidth: 0, gap: 3 }}><Text style={w.note}>Nguồn thù lao</Text><Text style={w.label}>{selected?.storeName || "Chọn gian hàng"}</Text></View><Icon name="chevron-down" size={17} color={c.muted} />
    </Pressable>
    <View style={{ gap: 9 }}>
      <Text style={w.label}>Số tiền muốn rút</Text>
      <View style={[w.amount, value !== "" && !valid && { borderColor: c.danger }]}>
        <TextInput accessibilityLabel="Số tiền muốn rút (VNĐ)" value={value} onChangeText={text => setValue(text.replace(/\D/g, "").slice(0, 13))} keyboardType="number-pad" placeholder="0" placeholderTextColor={c.muted} editable={!busy} maxLength={13} style={w.amountInput} />
        <Text style={w.currency}>VNĐ</Text>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Text style={[w.note, { flex: 1 }]}>Khả dụng <Text style={{ fontWeight: "700", color: c.ink }}>{selected ? money(selected.availableBalance) : "—"}</Text></Text><Pressable accessibilityRole="button" disabled={busy || !selected} onPress={() => selected && setValue(String(selected.availableBalance))} style={{ minHeight: 40, justifyContent: "center", paddingHorizontal: 6 }}><Text style={{ color: c.strong, fontWeight: "600", fontSize: 12 }}>Rút tối đa</Text></Pressable></View>
      <View style={{ flexDirection: "row", gap: 8 }}>{[200000, 500000, 1000000].map(amount => {
        const disabled = busy || !selected || amount > Number(selected.availableBalance) || amount < Number(minimum);
        const active = gross === amount;
        return <Pressable key={amount} accessibilityRole="button" accessibilityState={{ disabled, selected: active }} disabled={disabled} onPress={() => setValue(String(amount))} style={[w.quick, active && { backgroundColor: c.soft, borderColor: c.strong }, disabled && { opacity: 0.4 }]}><Text adjustsFontSizeToFit numberOfLines={1} style={{ fontSize: 12, fontWeight: "600", color: active ? c.strong : c.ink }}>{money(amount)}</Text></Pressable>;
      })}</View>
      <Text style={w.note}>Rút tối thiểu {money(minimum)}</Text>
    </View>
    <View style={w.receipt}>
      <View style={w.row}><Text style={w.note}>Số tiền yêu cầu</Text><Text style={w.label}>{money(Number.isFinite(gross) ? gross : 0)}</Text></View>
      <View style={w.row}><Text style={[w.note, { flex: 1 }]}>Phí vận hành dự tính{policy.policy !== "MONTHLY_PROGRESSIVE_V1" ? ` · ${Number((policy.rate * 100).toFixed(2))}%` : " · Lũy tiến theo tháng"}</Text><Text style={w.label}>{money(tax)}</Text></View>
      <View style={[w.row, { paddingTop: 14, marginTop: 3, borderTopWidth: 1, borderTopColor: c.brandBorder }]}><View style={{ flex: 1, gap: 3 }}><Text style={w.label}>Thực nhận dự tính</Text><Text style={w.note}>Sau khấu trừ phí vận hành</Text></View><Text adjustsFontSizeToFit numberOfLines={1} style={{ fontSize: 25, lineHeight: 34, fontWeight: "800", color: c.strong, flexShrink: 1 }}>{money(Number.isFinite(gross) ? gross - tax : 0)}</Text></View>
    </View>
    {value !== "" && !valid && <Text style={[w.note, { color: c.danger }]}>Số tiền phải từ mức tối thiểu và không vượt khả dụng của gian hàng đã chọn.</Text>}
    <ErrorNotice error={error} />
    <View style={w.row}>{!inline && <View style={{ flex: 1 }}><Button title="Hủy" secondary disabled={busy} onPress={close} /></View>}<View style={{ flex: 2 }}><Button title="Gửi yêu cầu rút tiền" loading={busy} disabled={!valid || !canWithdraw} onPress={submit} /></View></View>
    <View style={{ flexDirection: "row", gap: 7, alignItems: "flex-start" }}><Icon name="shield" size={14} color={c.muted} /><Text style={[w.note, { flex: 1 }]}>Vận hành duyệt trước khi chuyển tiền. Phí vận hành và số tiền chính thức được xác nhận khi tạo lệnh.</Text></View>
    {picker && <BottomSheet title="Chọn nguồn hoa hồng" close={() => setPicker(false)}>{stores.filter(item => item.isActive).map(item => <Pressable key={item.storeId} accessibilityRole="radio" accessibilityState={{ checked: item.storeId === storeId }} onPress={() => { setStoreId(item.storeId); setPicker(false); }} style={[s.card, s.row]}><View style={{ flex: 1 }}><Text style={s.label}>{item.storeName}</Text><Text style={s.note}>Khả dụng: {money(item.availableBalance)}</Text></View><Icon name={item.storeId === storeId ? "check-circle" : "circle"} size={18} color={c.strong} /></Pressable>)}</BottomSheet>}
  </>;
  return inline ? <View style={w.form}>{content}</View> : <BottomSheet title="Rút thù lao" close={() => { if (!busy) close(); }}>{content}</BottomSheet>;
}

const w = StyleSheet.create({
  form: { backgroundColor: c.white, borderRadius: 18, borderWidth: 1, borderColor: c.line, padding: 16, gap: 20 },
  heading: { fontSize: 16, lineHeight: 22, fontWeight: "700", color: c.ink },
  icon: { width: 40, height: 40, borderRadius: 12, backgroundColor: c.soft, alignItems: "center", justifyContent: "center" },
  label: { fontSize: 13, lineHeight: 19, fontWeight: "600", color: c.ink },
  note: { fontSize: 11, lineHeight: 17, color: c.muted },
  source: { flexDirection: "row", alignItems: "center", gap: 11, padding: 12, borderWidth: 1, borderColor: c.brandBorder, borderRadius: 12, backgroundColor: c.soft },
  amount: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 70, borderWidth: 1, borderColor: c.brandBorder, borderRadius: 12, paddingHorizontal: 15, backgroundColor: c.canvas },
  amountInput: { flex: 1, minWidth: 0, paddingVertical: 14, fontSize: 29, lineHeight: 38, fontWeight: "700", color: c.ink },
  currency: { fontSize: 12, fontWeight: "600", color: c.muted },
  quick: { flex: 1, minHeight: 44, paddingHorizontal: 6, justifyContent: "center", alignItems: "center", borderRadius: 10, borderWidth: 1, borderColor: c.line, backgroundColor: c.white },
  receipt: { backgroundColor: c.soft, borderRadius: 13, borderWidth: 1, borderColor: c.brandBorder, padding: 14, gap: 11 },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
});
