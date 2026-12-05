import { BankSelect } from "../../components/BankSelect";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { BottomSheet } from "../../components/BottomSheet";
import { Avatar, Icon } from "../../components/commerce";
import { Button, ErrorNotice, Field } from "../../components/ui";
import { colors as c } from "../../theme/tokens";
import { useMobileNavigation } from "../../navigation/router";
import type { z } from "zod";
import { WalletSummarySchema } from "./wallet-contracts";
import { WalletStoreDetails } from "./WalletStoreDetails";
import { walletAllocation, walletStoreHasIncome, walletStoreRows } from "./wallet-allocation";
import { money, statusText } from "../../types/contracts";

type Balance = string | number;
type Bank = { bankName: string; maskedAccountNumber: string; accountName: string };
type WalletView = z.infer<typeof WalletSummarySchema>;
const displayBalance = (value?: Balance) => value === undefined ? "—" : money(value);
const explanations = {
  available: "Thu nhập đã đủ điều kiện rút. Cần KYC đã xác minh, tài khoản nhận tiền và số dư tối thiểu theo quy định.",
  pending: "Thù lao tiêu chuẩn bằng 10% cộng bậc KOL. Mở khóa sau 14 ngày từ khi giao thành công, không có đổi trả.",
  deal: "Chênh lệch bằng Deal% − (10% + Bậc%). Chỉ mở khóa khi đủ KPI và các đơn đã qua 14 ngày đối soát; không cộng dồn Deal với bậc.",
  locked: "Tiền đã giữ cho các yêu cầu rút đang chờ xử lý. Khoản này tách khỏi số dư khả dụng; thuế được tính theo chính sách API và thể hiện trước khi gửi lệnh.",
};

export function WalletPresentation({ wallet, editBank, disconnectBank, busy, mode = "summary", onHistory }: {
  wallet: WalletView; editBank(): void; disconnectBank(): void; busy: boolean; mode?: "summary" | "bank" | "stores"; onHistory?(): void;
}) {
  const navigation = useMobileNavigation();
  const [details, setDetails] = useState<string>();
  const history = () => onHistory ? onHistory() : navigation.navigate("Business", { feature: "wallet", walletTab: "history" });
  const [info, setInfo] = useState<keyof typeof explanations>();
  const verified = wallet.kycStatus === "VERIFIED";
  const rows = walletStoreRows(wallet);
  const allocation = walletAllocation(wallet);
  const review = wallet.earningsReviewRequired || wallet.balanceConsistency?.requiresReview;
  const dealReview = wallet.dealBalanceConsistency?.requiresReview;
  return <View style={{ gap: 14 }}>
    {(mode === "summary" || mode === "stores") && <>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {([
          ["available", "Có thể rút", wallet.availableBalance, `Tối thiểu ${money(wallet.minimumWithdrawalAmount)}`],
          ["pending", "Chờ đối soát", wallet.pendingBalance, "14 ngày sau khi giao thành công"],
          ["deal", "Chênh lệch Deal đang giữ", wallet.conditionalDealEscrowBalance, "Đủ KPI và qua 14 ngày đối soát"],
          ["locked", "Đang rút", wallet.lockedPayoutBalance, "Yêu cầu đang chờ xử lý"],
        ] as const).map(([key, label, value, note]) => <Pressable key={key} accessibilityRole="button" accessibilityLabel={`Giải thích: ${label}`} onPress={() => setInfo(info === key ? undefined : key)} style={[s.card, { width: "48%", flexGrow: 1, minWidth: 130, padding: 12, backgroundColor: key === "available" ? c.soft : c.white }]}>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 6 }}><Text style={[s.label, { flex: 1, fontSize: 12, lineHeight: 18 }]}>{label}</Text><Icon name="info" size={14} color={c.muted} /></View>
          <Text adjustsFontSizeToFit numberOfLines={1} style={{ fontSize: 23, lineHeight: 32, fontWeight: "800", color: key === "deal" ? c.strong : c.ink }}>{displayBalance(value)}</Text>
          <Text style={s.hint}>{note}</Text>
          {key === "available" && <Text style={s.hint}>{wallet.canWithdraw ? "Sẵn sàng rút" : "Chưa đủ điều kiện rút"}</Text>}
        </Pressable>)}
      </View>
      {info && <View style={[s.card, s.balance]}><Text style={s.muted}>{explanations[info]}</Text></View>}
      {review && <View style={[s.card, s.balance]}><Text style={s.heading}>Số dư cần đối soát nguồn tiền</Text><Text style={s.muted}>Các khoản phân bổ chưa khớp. Hãy kiểm tra sổ giao dịch hoặc liên hệ vận hành trước khi rút.</Text></View>}
      {dealReview && <View style={[s.card, s.balance]}><Text style={s.heading}>Phân bổ chênh lệch Deal cần kiểm tra</Text><Text style={s.muted}>Tiền Deal theo từng shop chưa khớp tổng tiền đang giữ. Khoản này chưa được rút; số dư khả dụng và quyền rút vẫn theo kết quả hệ thống.</Text></View>}
    </>}
    {mode === "stores" && <>
      <View style={{ gap: 10 }}><View style={s.inline}><View style={s.icon}><Icon name="shopping-bag" size={18} color={c.strong} /></View><View style={{ flex: 1, gap: 3 }}><Text style={s.heading}>Thu nhập theo cửa hàng</Text><Text style={s.hint}>{rows.length} nhãn hàng đối tác</Text></View></View>
        <View style={{ flexDirection: "row", gap: 8 }}><View style={{ flex: 1 }}><Button title="Xem giao dịch" secondary onPress={history} /></View><View style={{ flex: 1 }}><Button title="Điều kiện mở khóa" secondary onPress={() => setDetails("all")} /></View></View>
      </View>
      {rows.length === 0 && <Text style={s.muted}>Chưa có cửa hàng đối tác.</Text>}
      {rows.map(store => <View key={store.storeId} style={[s.card, { gap: 14, padding: 16 }]}>
        <View style={s.inline}><Avatar uri={store.logoUrl} name={store.storeName} size={40} /><Text style={[s.heading, { flex: 1, fontSize: 15, lineHeight: 22 }]}>{store.storeName}</Text></View>
        <View style={{ gap: 10 }}>
          <View style={[s.row, { paddingBottom: 12, borderBottomWidth: 1, borderBottomColor: c.line }]}><Text style={[s.muted, { flex: 1 }]}>Có thể rút</Text><Text style={{ color: c.ink, fontSize: 21, lineHeight: 29, fontWeight: "800" }}>{money(store.availableBalance)}</Text></View>
          <View style={s.row}><Text style={[s.muted, { flex: 1 }]}>Chờ đối soát 14 ngày</Text><Text style={s.amount}>{money(store.pendingBalance)}</Text></View>
          <Pressable accessibilityRole="button" accessibilityLabel={`Xem Deal tại ${store.storeName}`} onPress={() => setDetails(store.storeId)} style={[s.row, { minHeight: 38 }]}><Text style={[s.muted, { flex: 1 }]}>Chênh lệch Deal đang giữ</Text><Text style={[s.amount, { color: c.strong }]}>{store.conditionalDealEscrowBalance === undefined ? "Chưa có phân bổ" : money(store.conditionalDealEscrowBalance)}</Text><Icon name="info" size={14} color={c.strong} /></Pressable>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Đối soát tại ${store.storeName}`} onPress={() => setDetails(store.storeId)} style={[s.row, { borderTopWidth: 1, borderTopColor: c.line, paddingTop: 12, minHeight: 44 }]}><Text style={s.muted}>Đối soát</Text><Text style={{ fontSize: 11, lineHeight: 16, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8, backgroundColor: c.soft, fontWeight: "600", color: walletStoreHasIncome(store) ? c.strong : c.muted }}>{walletStoreHasIncome(store) ? "Xem đối soát" : "Chưa phát sinh"}</Text><Icon name="arrow-up-right" size={15} color={c.muted} /></Pressable>
      </View>)}
      <View style={[s.card, s.balance, { gap: 12 }]}><Text style={s.heading}>Tổng thu nhập của bạn · {rows.length} cửa hàng</Text>
        <View style={s.row}><Text style={[s.muted, { flex: 1 }]}>Có thể rút</Text><Text style={s.amount}>{money(wallet.availableBalance)}</Text></View>
        <View style={s.row}><Text style={[s.muted, { flex: 1 }]}>Chờ đối soát</Text><Text style={s.amount}>{money(wallet.pendingBalance)}</Text></View>
        <View style={s.row}><Text style={[s.muted, { flex: 1 }]}>Deal đang giữ</Text><Text style={s.amount}>{displayBalance(wallet.conditionalDealEscrowBalance)}</Text></View>
        <Button title={allocation.matches ? "Khớp tổng ví · Xem điều kiện" : "Cần đối soát · Xem chi tiết"} secondary onPress={() => setDetails("all")} />
      </View>
    </>}
    {details && <WalletStoreDetails wallet={wallet} storeId={details === "all" ? undefined : details} close={() => setDetails(undefined)} onHistory={history} />}
    {mode === "bank" && <View style={[s.card, { padding: 0, overflow: "hidden", borderColor: c.brandBorder }]}>
      <View style={{ paddingHorizontal: 16, paddingVertical: 13, flexDirection: "row", alignItems: "center", justifyContent: "space-between", backgroundColor: c.soft, borderBottomWidth: 1, borderBottomColor: c.brandBorder }}>
        <View style={s.inline}><Icon name="credit-card" size={17} color={c.strong} /><Text style={s.heading}>Tài khoản nhận tiền</Text></View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><Icon name={verified ? "check-circle" : "shield"} size={13} color={c.strong} /><Text style={[s.hint, { color: c.strong }]}>{verified ? "KYC đã xác minh" : statusText(wallet.kycStatus)}</Text></View>
      </View>
      <View style={{ padding: 16, paddingTop: 8, gap: 15 }}>
        {wallet.bankAccount ? <>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: c.soft, borderWidth: 1, borderColor: c.line, alignItems: "center", justifyContent: "center" }}><Icon name="credit-card" size={23} color={c.strong} /></View>
            <View style={{ flex: 1, gap: 3 }}><Text style={s.bank}>{wallet.bankAccount.bankName.split(" (")[0]}</Text><Text style={s.hint}>Ngân hàng thụ hưởng</Text></View>
          </View>
          <View style={{ gap: 5 }}><Text selectable style={{ color: c.ink, fontSize: 27, lineHeight: 36, fontWeight: "700", letterSpacing: 2 }}>{wallet.bankAccount.maskedAccountNumber}</Text><Text style={{ color: c.muted, fontSize: 12, lineHeight: 18, letterSpacing: 0.8 }}>{wallet.bankAccount.accountName}</Text></View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8, borderTopWidth: 1, borderTopColor: c.line, paddingTop: 12 }}>
            <Pressable accessibilityRole="button" accessibilityLabel="Đổi tài khoản nhận tiền" disabled={busy} onPress={editBank} style={{ flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, borderWidth: 1, borderColor: c.brandBorder, borderRadius: 11, backgroundColor: c.soft, opacity: busy ? 0.5 : 1 }}><Icon name="refresh-cw" size={15} color={c.strong} /><Text style={{ fontSize: 12, color: c.ink, fontWeight: "600" }}>Đổi tài khoản</Text></Pressable>
            <Pressable accessibilityRole="button" accessibilityLabel="Ngừng dùng tài khoản nhận tiền" disabled={busy} onPress={disconnectBank} style={{ width: 44, minHeight: 44, borderWidth: 1, borderColor: c.line, borderRadius: 11, alignItems: "center", justifyContent: "center" }}><Icon name="more-horizontal" size={20} color={c.muted} /></Pressable>
          </View>
        </> : <><Text style={s.muted}>Liên kết tài khoản ngân hàng chính chủ để nhận thù lao.</Text><Button title="Liên kết tài khoản" disabled={busy} onPress={editBank} /></>}
      </View>
    </View>}
  </View>;
}

export type BankInput = { bankName: string; bankAccountNumber: string; bankAccountName: string };
export function BankAccountSheet({ current, busy, error, close, save }: { current?: Bank | null; busy: boolean; error: unknown; close(): void; save(body: BankInput): void }) {
  const [bankName, setName] = useState(current?.bankName || "");
  const [bankAccountNumber, setNumber] = useState("");
  const [bankAccountName, setOwner] = useState(current?.accountName || "");
  const [localError, setError] = useState<Error | null>(null);
  const valid = bankName.trim().length > 0 && /^\d{6,30}$/.test(bankAccountNumber.trim()) && bankAccountName.trim().length > 0;
  return <BottomSheet title="Ngân hàng nhận hoa hồng" close={() => { if (!busy) close(); }}>
    <View style={s.intro}><View style={s.icon}><Icon name="credit-card" color={c.strong} /></View><View style={{ flex: 1, gap: 3 }}><Text style={s.heading}>{current ? "Cập nhật người thụ hưởng" : "Liên kết tài khoản chính chủ"}</Text><Text style={s.muted}>Dùng tài khoản ngân hàng khớp hồ sơ KYC.</Text></View></View>
    <BankSelect value={bankName} onChange={setName} disabled={busy} />
    <Field label="Số tài khoản *" value={bankAccountNumber} onChangeText={setNumber} placeholder="Nhập đầy đủ số tài khoản" keyboardType="number-pad" maxLength={30} editable={!busy} style={s.input} />
    {current && <Text style={s.hint}>Tài khoản hiện tại: {current.maskedAccountNumber}. Nhập lại số đầy đủ khi cập nhật.</Text>}
    <Field label="Tên chủ tài khoản *" value={bankAccountName} onChangeText={setOwner} placeholder="VD: NGUYEN VAN AN" autoCapitalize="characters" maxLength={150} editable={!busy} style={s.input} />
    <Text style={s.hint}>Thay đổi ngân hàng sẽ cần xác minh lại KYC trước khi rút tiền.</Text>
    <ErrorNotice error={localError || error} />
    <View style={[s.row, s.divider]}><View style={{ flex: 1 }}><Button title="Hủy" secondary disabled={busy} onPress={close} /></View><View style={{ flex: 2 }}><Button title="Lưu tài khoản" loading={busy} disabled={!valid} onPress={() => {
      if (!valid) { setError(new Error("Kiểm tra ngân hàng, số tài khoản 6–30 chữ số và tên chủ tài khoản.")); return; }
      setError(null); save({ bankName: bankName.trim(), bankAccountNumber: bankAccountNumber.trim(), bankAccountName: bankAccountName.trim().toUpperCase() });
    }} /></View></View>
  </BottomSheet>;
}

const s = StyleSheet.create({
  card: { backgroundColor: c.white, borderWidth: 1, borderColor: c.line, borderRadius: 18, padding: 16, gap: 10 },
  balance: { backgroundColor: c.soft, borderColor: c.brandBorder },
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  inline: { flexDirection: "row", alignItems: "center", gap: 8 },
  label: { fontSize: 14, fontWeight: "600", color: c.ink },
  total: { fontSize: 32, lineHeight: 42, fontWeight: "800", color: c.ink, marginVertical: 5 },
  divider: { borderTopWidth: 1, borderTopColor: c.line, paddingTop: 12 },
  storeDivider: { borderTopWidth: 1, borderTopColor: c.line, paddingTop: 16, marginTop: 6 },
  heading: { fontSize: 14, lineHeight: 20, fontWeight: "700", color: c.ink },
  muted: { fontSize: 12, lineHeight: 18, color: c.muted },
  amount: { fontSize: 16, lineHeight: 23, fontWeight: "700", color: c.ink },
  column: { flex: 1, gap: 4 },
  icon: { width: 36, height: 36, backgroundColor: c.soft, borderRadius: 11, justifyContent: "center", alignItems: "center" },
  tag: { fontSize: 10, lineHeight: 15, color: c.strong, backgroundColor: c.white, borderColor: c.brandBorder, borderWidth: 1, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4 },
  bank: { fontSize: 14, lineHeight: 21, color: c.ink, fontWeight: "600", marginTop: 4 },
  account: { fontSize: 19, lineHeight: 26, color: c.ink, fontWeight: "700" },
  edit: { minHeight: 44, borderRadius: 11, borderWidth: 1, borderColor: c.brandBorder, backgroundColor: c.soft, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 4 },
  editText: { fontSize: 12, fontWeight: "600", color: c.ink },
  intro: { flexDirection: "row", alignItems: "center", gap: 10 },
  input: { minHeight: 46, paddingVertical: 10, fontSize: 14, backgroundColor: c.white },
  hint: { fontSize: 11, lineHeight: 17, color: c.muted },
});
