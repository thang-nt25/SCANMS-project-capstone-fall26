import { useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Icon } from "../../components/commerce";
import { Button, ErrorNotice } from "../../components/ui";
import { colors } from "../../theme/tokens";
import { useCommand } from "../common/shared";
import { useSuccessToast } from "../../components/SuccessToast";
import { ProposalSchema } from "./coupon-contracts";
import type { CouponProposalStore } from "./coupon-proposal-stores";

export function CouponProposalSheet({ stores, loading, loadingPartnerships, error, partnershipError, retry, close }: {
  stores: readonly CouponProposalStore[];
  loading: boolean;
  loadingPartnerships: boolean;
  error: unknown;
  partnershipError: unknown;
  retry(): void;
  close(): void;
}) {
  const insets = useSafeAreaInsets();
  const command = useCommand();
  const showSuccess = useSuccessToast();
  const [storeId, setStoreId] = useState("");
  const [choosing, setChoosing] = useState<boolean>();
  const [code, setCode] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const selected = stores.find(store => store.id === storeId && store.eligible);
  const hasEligibleStore = stores.some(store => store.eligible);
  const expanded = choosing ?? (stores.length > 0 && !hasEligibleStore);
  const isLoadingStores = loading || loadingPartnerships;
  const storePrompt = isLoadingStores && !stores.length
    ? "Đang tải cửa hàng…"
    : stores.length > 0 && !hasEligibleStore
      ? "Xem cửa hàng đã hợp tác"
      : "Chọn cửa hàng";
  const unavailableLabel = error
    ? "Chưa xác minh được điều kiện đề xuất"
    : loading
      ? "Đang xác minh điều kiện đề xuất"
      : "Đã hợp tác · Chưa đủ điều kiện đề xuất mã";
  const submit = () => {
    const parsed = ProposalSchema.safeParse({ storeId: selected?.id ?? "", code, note });
    if (!parsed.success) {
      setErrors(Object.fromEntries(parsed.error.issues.map(issue => [String(issue.path[0]), issue.message])));
      return;
    }
    setErrors({});
    void command.execute("/collaborator/coupons", "POST", parsed.data, () => {
      close();
      showSuccess("Đã gửi đề xuất mã ưu đãi");
    });
  };
  return <Modal visible animationType="slide" onRequestClose={() => { if (!command.busy) close(); }}>
    <StatusBar style="dark" />
    <KeyboardAvoidingView style={[s.page, { paddingTop: insets.top }]} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={s.header}>
        <View style={s.heading}>
          <View style={s.icon}><Icon name="tag" size={20} color={colors.strong} /></View>
          <Text style={[s.title, { flex: 1 }]}>Đề xuất mã ưu đãi định danh KOL</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Đóng đề xuất" disabled={command.busy} onPress={close} style={s.close}><Icon name="x" size={22} /></Pressable>
      </View>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
        <View style={s.card}>
          <Text style={s.label}>Cửa hàng nhận đề xuất *</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded }}
            disabled={command.busy || stores.length === 0}
            onPress={() => setChoosing(!expanded)}
            style={s.selector}
          >
            <Icon name="shopping-bag" size={18} color={colors.strong} />
            <Text numberOfLines={2} style={s.selected}>
              {selected?.name ?? storePrompt}
            </Text>
            <Icon name={expanded ? "chevron-up" : "chevron-down"} size={18} color={colors.muted} />
          </Pressable>
          {expanded && stores.map(store => {
            const checked = selected?.id === store.id;
            const disabled = command.busy || loading || Boolean(error) || !store.eligible;
            return (
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked, disabled }}
                key={store.id}
                disabled={disabled}
                style={[s.option, checked && s.active]}
                onPress={() => {
                  setStoreId(store.id);
                  setChoosing(false);
                  setErrors(current => ({ ...current, storeId: "" }));
                }}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.optionText}>{store.name}</Text>
                  {!store.eligible && <Text style={s.hint}>{unavailableLabel}</Text>}
                </View>
                <Icon name={checked ? "check-circle" : store.eligible ? "circle" : "lock"} size={18} color={store.eligible ? colors.strong : colors.muted} />
              </Pressable>
            );
          })}
          {!isLoadingStores && !error && !partnershipError && !stores.length && (
            <Text style={s.hint}>Chưa có gian hàng nào duyệt hợp tác.</Text>
          )}
          {!loading && !error && stores.some(store => !store.eligible) && (
            <Text style={s.hint}>Gian hàng cần có chính sách hoa hồng đang hiệu lực để nhận đề xuất mã.</Text>
          )}
          <ErrorNotice error={error || partnershipError} retry={retry} />
          {errors.storeId && <Text style={s.error}>{errors.storeId}</Text>}
          <View style={s.fieldHeading}>
            <Text style={s.label}>Mã ưu đãi mong muốn *</Text>
            <Text style={s.hint}>{code.length}/20</Text>
          </View>
          <TextInput
            accessibilityLabel="Mã ưu đãi mong muốn"
            editable={!command.busy}
            value={code}
            onChangeText={value => {
              setCode(value.toUpperCase().replace(/\s/g, ""));
              if (errors.code) setErrors(current => ({ ...current, code: "" }));
            }}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={20}
            placeholder="VD: MAIVIP10 hoặc YENNHI5"
            placeholderTextColor={colors.muted}
            style={s.input}
          />
          <Text style={s.hint}>4–20 ký tự, chỉ chữ và số, có ít nhất 1 chữ cái.</Text>
          {errors.code && <Text style={s.error}>{errors.code}</Text>}
          <Text style={s.label}>Lời nhắn gửi Shop (Tùy chọn)</Text>
          <TextInput accessibilityLabel="Lời nhắn gửi Shop" editable={!command.busy} value={note} onChangeText={setNote} multiline maxLength={1000} placeholder="Gắn bio, video review chiến dịch…" placeholderTextColor={colors.muted} textAlignVertical="top" style={[s.input, s.note]} />
          {errors.note && <Text style={s.error}>{errors.note}</Text>}
        </View>
        <View style={s.info}>
          <Icon name="info" size={17} color={colors.strong} />
          <View style={s.infoBody}>
            <Text style={s.infoTitle}>Điều kiện do Shop Manager thiết lập khi duyệt</Text>
            <Text style={s.hint}>Shop Manager ấn định mức giảm (3%–20%), trần giảm mỗi đơn và thời hạn hiệu lực. Mức giảm trên 10% cần System Admin duyệt.</Text>
            <Text style={s.hint}>Áp dụng toàn cửa hàng.</Text>
          </View>
        </View>
        <ErrorNotice error={command.error} />
      </ScrollView>
      <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}><Button title="Gửi đề xuất mã" secondary loading={command.busy} disabled={loading || !selected || !code.trim() || Boolean(error)} onPress={submit} /></View>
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
  fieldHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 4 },
  selector: { minHeight: 50, padding: 12, flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: colors.line, borderRadius: 10 },
  selected: { flex: 1, fontSize: 13, color: colors.ink },
  option: { flexDirection: "row", alignItems: "center", gap: 8, padding: 12, minHeight: 46, borderRadius: 10, borderWidth: 1, borderColor: colors.line },
  optionText: { fontSize: 13, color: colors.ink }, active: { backgroundColor: colors.soft, borderColor: colors.brand },
  input: { borderWidth: 1, borderColor: colors.line, borderRadius: 10, minHeight: 48, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14, color: colors.ink, backgroundColor: colors.white },
  hint: { fontSize: 11, lineHeight: 17, color: colors.muted },
  note: { minHeight: 90 }, error: { fontSize: 12, color: colors.danger, lineHeight: 18 },
  info: { flexDirection: "row", gap: 8, padding: 12, backgroundColor: colors.soft, borderRadius: 12, borderWidth: 1, borderColor: colors.brandBorder },
  infoBody: { flex: 1, gap: 6 },
  infoTitle: { fontSize: 12, fontWeight: "700", color: colors.ink },
  footer: { padding: 16, borderTopWidth: 1, borderColor: colors.line, backgroundColor: colors.white },
});
