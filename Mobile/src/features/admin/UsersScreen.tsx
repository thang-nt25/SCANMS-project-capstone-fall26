import { useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AppBar, Icon, IconButton } from "../../components/commerce";
import { Empty, ErrorNotice, Loading } from "../../components/ui";
import { changeManagedAccountStatus, managedAccounts, type ManagedAccount, type ManagedAccountRole, type ManagedAccountStatus } from "../../services/admin-accounts";
import { colors } from "../../theme/tokens";
import { useAuth } from "../auth/AuthProvider";

const money = (value?: string | number | null) => Number(value || 0).toLocaleString("vi-VN") + " ₫";
const date = (value: string) => new Date(value).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });

export function UsersScreen() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const [role, setRole] = useState<ManagedAccountRole>("COLLABORATOR");
  const [status, setStatus] = useState<ManagedAccountStatus>("ALL");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [commandError, setCommandError] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => { setSearch(searchInput.trim()); setPage(1); }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);
  const result = useQuery({
    queryKey: [session!.user.id, "managed-accounts", role, status, search, page],
    queryFn: ({ signal }) => managedAccounts({ role, status, search, page, signal }),
  });
  const changeStatus = useMutation({
    mutationFn: (account: ManagedAccount) => changeManagedAccountStatus(account.id, !account.isActive, reason.trim()),
    onSuccess: async () => {
      setEditingId(null); setReason(""); setCommandError("");
      await queryClient.invalidateQueries({ queryKey: [session!.user.id, "managed-accounts"] });
    },
    onError: (error: Error) => setCommandError(error.message),
  });
  const pageCount = Math.max(1, Math.ceil((result.data?.total || 0) / 20));
  const selectRole = (next: ManagedAccountRole) => {
    setRole(next); setPage(1); setExpandedId(null); setEditingId(null);
  };
  const selectStatus = (next: ManagedAccountStatus) => {
    setStatus(next); setPage(1); setExpandedId(null); setEditingId(null);
  };

  return <View style={styles.screen}>
    <AppBar title="Tài khoản KOL & Khách hàng" subtitle="QUẢN TRỊ SCANMS">
      <IconButton name="refresh-cw" label="Làm mới tài khoản" disabled={result.isFetching} onPress={() => void result.refetch()} />
    </AppBar>
    <View style={styles.toolbar}>
      <View style={styles.tabs}>
        {([{ value: "COLLABORATOR", label: "KOL / Cộng tác viên", icon: "shield" }, { value: "CUSTOMER", label: "Khách hàng", icon: "users" }] as const).map(tab =>
          <Pressable key={tab.value} accessibilityRole="tab" accessibilityState={{ selected: role === tab.value }} onPress={() => selectRole(tab.value)} style={[styles.tab, role === tab.value && styles.tabActive]}>
            <Icon name={tab.icon} size={16} color={role === tab.value ? colors.strong : colors.muted} />
            <Text numberOfLines={2} style={[styles.tabText, role === tab.value && styles.selectedText]}>{tab.label}</Text>
          </Pressable>)}
      </View>
      <View style={styles.search}>
        <Icon name="search" size={18} color={colors.muted} />
        <TextInput accessibilityLabel="Tìm tên, email hoặc số điện thoại" placeholder="Tìm tên, email, số điện thoại…" placeholderTextColor={colors.muted} value={searchInput} onChangeText={setSearchInput} autoCapitalize="none" autoCorrect={false} returnKeyType="search" style={styles.searchInput} />
      </View>
      <View style={styles.filters}>
        {([{ value: "ALL", label: "Tất cả" }, { value: "ACTIVE", label: "Hoạt động" }, { value: "LOCKED", label: "Đã khóa" }] as const).map(item =>
          <Pressable key={item.value} accessibilityRole="button" accessibilityState={{ selected: status === item.value }} onPress={() => selectStatus(item.value)} style={[styles.filter, status === item.value && styles.tabActive]}>
            <Text style={[styles.filterText, status === item.value && styles.selectedText]}>{item.label}</Text>
          </Pressable>)}
      </View>
    </View>
    <View style={styles.summary}>
      <Text style={styles.summaryTitle}>{role === "COLLABORATOR" ? "KOL / Cộng tác viên" : "Khách hàng"}</Text>
      <Text style={styles.summaryCount}>{result.data ? result.data.total.toLocaleString("vi-VN") + " tài khoản" : "—"}</Text>
    </View>
    <ErrorNotice error={result.error} retry={() => void result.refetch()} />
    {Boolean(commandError) && <Text accessibilityRole="alert" style={styles.error}>{commandError}</Text>}
    <FlatList
      style={styles.list}
      contentContainerStyle={styles.listContent}
      data={result.data?.items || []}
      keyExtractor={item => item.id}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      refreshControl={<RefreshControl refreshing={result.isRefetching} onRefresh={() => void result.refetch()} tintColor={colors.strong} colors={[colors.strong]} />}
      ListEmptyComponent={result.isLoading ? <Loading /> : !result.error ? <Empty title="Không có tài khoản phù hợp" text="Thử đổi từ khóa hoặc bộ lọc trạng thái." /> : undefined}
      renderItem={({ item }) => <View style={styles.card}>
        <Pressable accessibilityRole="button" accessibilityLabel={item.fullName + ", " + (item.isActive ? "hoạt động" : "đã khóa") + ". Xem chi tiết"} onPress={() => setExpandedId(expandedId === item.id ? null : item.id)} style={styles.cardHeader}>
          <View style={styles.avatar}><Text style={styles.avatarText}>{item.fullName.charAt(0).toUpperCase()}</Text></View>
          <View style={styles.identity}><Text numberOfLines={2} style={styles.name}>{item.fullName}</Text><Text numberOfLines={1} style={styles.email}>{item.email}</Text><Text style={styles.phone}>{item.phoneNumber || "Chưa có số điện thoại"}</Text></View>
          <Icon name={expandedId === item.id ? "chevron-up" : "chevron-down"} size={18} color={colors.muted} />
        </Pressable>
        <View style={styles.facts}>
          <View style={styles.fact}><Text style={styles.factLabel}>Trạng thái</Text><Text style={styles.factValue}>{item.isActive ? "Hoạt động" : "Đã khóa"}</Text></View>
          <View style={styles.fact}><Text style={styles.factLabel}>{role === "COLLABORATOR" ? "eKYC / Bậc" : "Đơn hàng"}</Text><Text numberOfLines={2} style={styles.factValue}>{role === "COLLABORATOR" ? (item.collaboratorProfile?.kycStatus || "Chưa có hồ sơ") + " · " + (item.collaboratorProfile?.tier?.name || "Chưa phân bậc") : item._count.customerOrders + " đơn"}</Text></View>
        </View>
        {expandedId === item.id && <View style={styles.expanded}>
          <Text style={styles.detailText}>Ngày tạo: {date(item.createdAt)}</Text>
          <Text style={styles.detailText}>Đơn mua hàng: {item._count.customerOrders.toLocaleString("vi-VN")}</Text>
          {item.role === "COLLABORATOR" && <>
            <Text style={styles.detailText}>Đơn giới thiệu: {item.collaboratorProfile?.totalOrdersReferred ?? 0}</Text>
            <Text style={styles.detailText}>Thù lao ghi nhận: {money(item.collaboratorProfile?.totalEarnedCommission)}</Text>
            <Text style={styles.detailText}>Ví khả dụng: {money(item.wallet?.availableBalance)} · Đang chờ: {money(item.wallet?.pendingBalance)}</Text>
          </>}
          {editingId === item.id ? <View style={styles.command}>
            <Text style={styles.commandLabel}>Lý do {item.isActive ? "khóa" : "mở khóa"} tài khoản *</Text>
            <TextInput accessibilityLabel="Lý do thay đổi trạng thái" placeholder="Nhập lý do để lưu nhật ký" placeholderTextColor={colors.muted} value={reason} onChangeText={setReason} multiline maxLength={500} style={styles.reasonInput} />
            <View style={styles.actions}>
              <Pressable onPress={() => { setEditingId(null); setCommandError(""); }} disabled={changeStatus.isPending} style={styles.secondaryButton}><Text style={styles.buttonText}>Hủy</Text></Pressable>
              <Pressable onPress={() => changeStatus.mutate(item)} disabled={!reason.trim() || changeStatus.isPending} style={[styles.primaryButton, (!reason.trim() || changeStatus.isPending) && styles.disabledButton]}><Text style={styles.buttonText}>{changeStatus.isPending ? "Đang lưu…" : "Xác nhận"}</Text></Pressable>
            </View>
          </View> : <Pressable accessibilityRole="button" onPress={() => { setEditingId(item.id); setReason(""); setCommandError(""); }} style={styles.secondaryButton}><Text style={styles.buttonText}>{item.isActive ? "Khóa tài khoản" : "Mở khóa tài khoản"}</Text></Pressable>}
        </View>}
      </View>}
      ListFooterComponent={result.data && pageCount > 1 ? <View style={styles.pagination}>
        <Pressable disabled={page <= 1} onPress={() => setPage(page - 1)} style={[styles.pageButton, page <= 1 && styles.disabledButton]}><Text style={styles.pageText}>Trước</Text></Pressable>
        <Text style={styles.pageText}>Trang {page}/{pageCount}</Text>
        <Pressable disabled={page >= pageCount} onPress={() => setPage(page + 1)} style={[styles.pageButton, page >= pageCount && styles.disabledButton]}><Text style={styles.pageText}>Sau</Text></Pressable>
      </View> : undefined}
    />
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.canvas },
  toolbar: { marginHorizontal: 10, marginTop: 10, borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: colors.white, padding: 10, gap: 10 },
  tabs: { flexDirection: "row", gap: 8 },
  tab: { flex: 1, minHeight: 54, minWidth: 0, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 5, borderWidth: 1, borderColor: colors.line, borderRadius: 10 },
  tabActive: { backgroundColor: colors.soft, borderColor: colors.brandBorder },
  tabText: { flexShrink: 1, color: colors.muted, fontSize: 13, lineHeight: 17, textAlign: "center", fontWeight: "500" },
  selectedText: { color: colors.strong, fontWeight: "700" },
  search: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 9 },
  searchInput: { flex: 1, minWidth: 0, color: colors.ink, fontSize: 14, paddingVertical: 9 },
  filters: { flexDirection: "row", gap: 8 },
  filter: { flex: 1, minHeight: 38, justifyContent: "center", alignItems: "center", borderWidth: 1, borderColor: colors.line, borderRadius: 8 },
  filterText: { fontSize: 12, color: colors.muted },
  summary: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 8, marginHorizontal: 12, marginTop: 16, marginBottom: 8 },
  summaryTitle: { flex: 1, color: colors.ink, fontSize: 15, fontWeight: "700" },
  summaryCount: { color: colors.muted, fontSize: 12 },
  error: { marginHorizontal: 12, marginBottom: 8, color: colors.danger, fontSize: 12 },
  list: { flex: 1 },
  listContent: { paddingHorizontal: 10, paddingBottom: 22, gap: 9 },
  card: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: colors.white, overflow: "hidden" },
  cardHeader: { flexDirection: "row", alignItems: "center", gap: 10, padding: 13 },
  avatar: { width: 38, height: 38, alignItems: "center", justifyContent: "center", borderRadius: 19, borderWidth: 1, borderColor: colors.brandBorder, backgroundColor: colors.sand },
  avatarText: { color: colors.strong, fontSize: 14, fontWeight: "700" },
  identity: { flex: 1, minWidth: 0 },
  name: { color: colors.ink, fontSize: 14, lineHeight: 20, fontWeight: "700" },
  email: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  phone: { color: colors.muted, fontSize: 12, lineHeight: 18 },
  facts: { flexDirection: "row", gap: 12, borderTopWidth: 1, borderColor: colors.line, paddingHorizontal: 13, paddingVertical: 10 },
  fact: { flex: 1, minWidth: 0, gap: 3 },
  factLabel: { color: colors.muted, fontSize: 11 },
  factValue: { color: colors.ink, fontSize: 12, lineHeight: 17 },
  expanded: { gap: 8, padding: 13, borderTopWidth: 1, borderColor: colors.line },
  detailText: { color: colors.ink, fontSize: 12, lineHeight: 18 },
  command: { gap: 9, marginTop: 3 },
  commandLabel: { color: colors.ink, fontSize: 12, fontWeight: "600" },
  reasonInput: { minHeight: 72, borderWidth: 1, borderColor: colors.line, borderRadius: 9, padding: 10, textAlignVertical: "top", color: colors.ink, fontSize: 13 },
  actions: { flexDirection: "row", gap: 8 },
  secondaryButton: { minHeight: 40, flex: 1, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line, borderRadius: 9, paddingHorizontal: 12 },
  primaryButton: { minHeight: 40, flex: 1, alignItems: "center", justifyContent: "center", borderRadius: 9, paddingHorizontal: 12, backgroundColor: colors.brand },
  buttonText: { color: colors.ink, fontSize: 13, fontWeight: "600" },
  disabledButton: { opacity: 0.45 },
  pagination: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12, paddingVertical: 16 },
  pageButton: { minHeight: 38, paddingHorizontal: 15, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.line, borderRadius: 9 },
  pageText: { color: colors.ink, fontSize: 12 },
});
