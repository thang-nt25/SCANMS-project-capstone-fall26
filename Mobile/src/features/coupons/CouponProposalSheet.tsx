import { useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ProposalSchema } from "./coupon-contracts";
import { Icon } from "../../components/commerce";
import { Button, ErrorNotice } from "../../components/ui";
import { colors } from "../../theme/tokens";
import { useCommand } from "../common/shared";
import { useSuccessToast } from "../../components/SuccessToast";
export function CouponProposalSheet({ stores, initialStoreId, loading, error, retry, close, fixedStore = false }: {
  stores: readonly { id: string; name: string }[]; initialStoreId?: string;
  loading: boolean; error: unknown; retry(): void; close(): void;
  fixedStore?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const command = useCommand();
  const showSuccess = useSuccessToast();
  const [storeId, setStoreId] = useState(initialStoreId || "");
  const [choosing, setChoosing] = useState(false);
  const [code, setCode] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const selected = stores.find(store => store.id === storeId);
  const submit = () => {
    if (!selected || command.busy) return;
    const parsed = ProposalSchema.safeParse({ storeId, code, note: note.trim() || undefined });
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map(issue => [String(issue.path[0]), issue.message])));
      return;
    }
    setErrors({});
    void command.execute("/collaborator/coupons", "POST", parsed.data, () => { close(); showSuccess("Đã gửi đề xuất mã đến Shop thiết lập điều kiện"); });
  };
  return <Modal visible animationType="slide" onRequestClose={() => { if (!command.busy) close(); }}>
    <StatusBar style="dark" />
    <KeyboardAvoidingView style={[s.page, { paddingTop: insets.top }]} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={s.header}>
        <View style={s.heading}><View style={s.icon}><Icon name="tag" size={20} color={colors.strong} /></View><View style={{ flex: 1 }}><Text style={s.title}>Đề xuất mã ưu đãi KOL</Text><Text style={s.hint}>Shop thiết lập điều kiện, System Manager duyệt</Text></View></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Đóng đề xuất" disabled={command.busy} onPress={close} style={s.close}><Icon name="x" size={22} /></Pressable>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
        <View style={s.card}>
          <Text style={s.label}>Gian hàng hợp tác *</Text>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: choosing, disabled: fixedStore || command.busy || loading }} disabled={fixedStore || command.busy || loading} onPress={() => setChoosing(!choosing)} style={s.selector}>
            <Icon name="shopping-bag" size={18} color={colors.strong} /><Text numberOfLines={2} style={s.selected}>{selected?.name || (loading ? "Đang tải gian hàng…" : "Chọn gian hàng")}</Text>{!fixedStore && <Icon name={choosing ? "chevron-up" : "chevron-down"} size={18} color={colors.muted} />}
          </Pressable>
          {choosing && stores.map(store => <Pressable accessibilityRole="radio" accessibilityState={{ checked: storeId === store.id }} key={store.id} disabled={command.busy} style={[s.option, storeId === store.id && s.active]} onPress={() => {
            setStoreId(store.id);
            setChoosing(false);
          }}><Text style={s.optionText}>{store.name}</Text><Icon name={storeId === store.id ? "check-circle" : "circle"} size={18} color={colors.strong} /></Pressable>)}
          {!loading && !error && !stores.length && <Text style={s.hint}>Bạn cần có cửa hàng đã chấp nhận hợp tác để đề xuất mã.</Text>}
          <ErrorNotice error={error} retry={retry} />
          {errors.storeId && <Text style={s.error}>{errors.storeId}</Text>}
          <Text style={s.label}>Phạm vi áp dụng</Text>
          <View style={s.info}><Icon name="shopping-bag" size={17} color={colors.strong} /><Text style={s.infoText}>Toàn cửa hàng</Text></View>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}><Text style={s.label}>Mã mong muốn *</Text><Text style={s.hint}>{code.length}/20</Text></View>
          <TextInput accessibilityLabel="Mã mong muốn" editable={!command.busy} value={code} onChangeText={value => setCode(value.toUpperCase().replace(/\s/g, ""))} autoCapitalize="characters" autoCorrect={false} maxLength={20} placeholder="Ví dụ: ANNHI10" placeholderTextColor={colors.muted} style={s.input} />
          <Text style={s.hint}>4–20 ký tự, gồm chữ và số; có ít nhất một chữ cái.</Text>
          <View style={{ flexDirection: "row", gap: 6 }}>{["GOCREVIEW", "CHONCUATOI", "KENHCUATOI"].map(value => <Pressable key={value} accessibilityRole="button" disabled={command.busy} onPress={() => setCode(value)} style={[s.option, { flex: 1, paddingHorizontal: 4, justifyContent: "center" }]}><Text style={[s.hint, { textAlign: "center" }]}>{value}</Text></Pressable>)}</View>
          {errors.code && <Text style={s.error}>{errors.code}</Text>}
          <Text style={s.label}>Ghi chú · Tùy chọn</Text>
          <TextInput accessibilityLabel="Ghi chú gửi cửa hàng" editable={!command.busy} value={note} onChangeText={setNote} multiline maxLength={1000} placeholder="VD: Chia sẻ mã trong video review để khách nhập khi thanh toán." placeholderTextColor={colors.muted} textAlignVertical="top" style={[s.input, s.note]} />
          <Text style={[s.hint, { textAlign: "right" }]}>{note.length}/1000</Text>
          {errors.note && <Text style={s.error}>{errors.note}</Text>}
        </View>
        <View style={s.info}><Icon name="info" size={17} color={colors.strong} /><Text style={s.infoText}>Shop thiết lập mức giảm (3–20%), giảm tối đa mỗi đơn, đơn tối thiểu và hạn dùng, sau đó chuyển System Manager duyệt mã.</Text></View>
        <ErrorNotice error={command.error} />
      </ScrollView>
      <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}><Button title="Gửi đề xuất đến Shop" secondary loading={command.busy} disabled={loading || !selected || !code.trim() || Boolean(error)} onPress={submit} /></View>
    </KeyboardAvoidingView>
  </Modal>;
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.canvas },
  header: { flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 12, borderBottomWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
  heading: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  icon: { width: 38, height: 38, borderRadius: 11, backgroundColor: colors.soft, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 17, fontWeight: "700", color: colors.ink },
  close: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  content: { padding: 16, gap: 14 },
  card: { backgroundColor: colors.white, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: colors.line, gap: 8 },
  label: { fontSize: 13, fontWeight: "600", color: colors.ink, marginTop: 6 },
  selector: { minHeight: 50, padding: 12, flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: colors.line, borderRadius: 10 },
  selected: { flex: 1, fontSize: 13, color: colors.ink },
  option: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, minHeight: 46, borderRadius: 10, borderWidth: 1, borderColor: colors.line },
  optionText: { flex: 1, fontSize: 13, color: colors.ink }, active: { backgroundColor: colors.soft, borderColor: colors.brand },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 10, minHeight: 48, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: colors.ink, backgroundColor: colors.white },
  hint: { fontSize: 11, lineHeight: 17, color: colors.muted },
  note: { minHeight: 90 }, error: { fontSize: 12, color: colors.danger, lineHeight: 18 },
  info: { flexDirection: "row", gap: 8, padding: 12, backgroundColor: colors.soft, borderRadius: 12, borderWidth: 1, borderColor: colors.brandBorder },
  infoText: { flex: 1, fontSize: 11, lineHeight: 18, color: colors.muted },
  footer: { padding: 16, borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
});
