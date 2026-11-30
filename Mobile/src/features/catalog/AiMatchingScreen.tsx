import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import type { ScreenProps } from "../../navigation/router";
import { openConversation, recommendKocs } from "../../services/scanms";
import { BottomSheet } from "../../components/BottomSheet";
import { Avatar } from "../../components/commerce";
import {
  Badge,
  Button,
  Caption,
  Card,
  Empty,
  ErrorNotice,
  Field,
  Loading,
  Screen,
  Title,
} from "../../components/ui";
import { useAuth } from "../auth/AuthProvider";
import { useStoreScope } from "../auth/StoreScope";
import { useCommand } from "../common/shared";
import { canRequestCooperation, canRespondToCooperation, cooperationLabel } from "../cooperation/cooperation-policy";
import { useCooperations } from "../cooperation/useCooperations";
import { colors } from "../../theme/tokens";
import { money, type Product } from "../../types/contracts";
import { AiMatchProductSheet } from "../cooperation/AiMatchProductSheet";
import { AiMatchingFilters, defaultAiFilters } from "./AiMatchingFilters";

const criteria = [
  ["categoryScore", "Ngành hàng"],
  ["conversionRateScore", "Chuyển đổi"],
  ["priceFitScore", "Phân khúc giá"],
  ["tierAndSocialScore", "Cấp bậc và kênh"],
] as const;

type Candidate = Awaited<ReturnType<typeof recommendKocs>>["recommendedKols"][number];

export function AiMatchingScreen({
  route,
  navigation,
}: ScreenProps<"AiMatching">) {
  const { session } = useAuth();
  const { store } = useStoreScope();
  const userId = session!.user.id;
  const managedStoreId = session?.user.role === "SHOP_MANAGER" ? store?.id : undefined;
  const command = useCommand();
  const cooperation = useCooperations(managedStoreId);
  const [choice, setChoice] = useState<Product | null | undefined>(route.params.product);
  const [mode, setMode] = useState<"ALL" | "PERFORMANCE" | "COLD_START">("ALL");
  const [filters, setFilters] = useState(defaultAiFilters);
  const [search, setSearch] = useState("");
  const [keyword, setKeyword] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [analysis, setAnalysis] = useState<Candidate | null>(null);
  const [inviting, setInviting] = useState<{ fullName: string; email: string } | null>(null);
  const [note, setNote] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setKeyword(search.trim().normalize("NFC")), 350);
    return () => clearTimeout(timer);
  }, [search]);
  const product = choice && (!managedStoreId || managedStoreId === (choice.storeId ?? choice.store?.id))
    ? choice : undefined;
  const shopCategory = managedStoreId ? store?.categoryName?.trim() : undefined;
  const category = choice === null ? undefined : product?.categoryName?.trim() || shopCategory;
  const coldStart = mode === "COLD_START";
  const scanFilters = { ...filters, mode, category, search: keyword || undefined,
    ...(coldStart ? { priceRange: undefined, minConversionRate: undefined } : {}) };
  const result = useQuery({
    queryKey: [userId, "ai", managedStoreId, product?.id, scanFilters],
    queryFn: ({ signal }) => recommendKocs(product?.id, scanFilters, signal),
    retry: false,
  });
  const candidates = result.data?.recommendedKols ?? [];
  const pair = selected.flatMap((id) => candidates.filter((koc) => koc.collaboratorId === id));
  const hasScope = Boolean(managedStoreId && (!product || managedStoreId === (product.storeId ?? product.store?.id)));
  const counts = result.data?.summaryCounts;
  const groups = [
    { id: "ALL", label: "Tất cả", count: counts && counts.performanceCount + counts.coldStartCount },
    { id: "PERFORMANCE", label: "Có hiệu suất", count: counts?.performanceCount },
    { id: "COLD_START", label: "Hồ sơ mới", count: counts?.coldStartCount },
  ] as const;
  const openInvite = (fullName: string, email: string) => {
    command.clearError();
    setNote("");
    setInviting({ fullName, email });
  };
  return (
    <Screen scroll compact>
      <Card>
        <Caption>Phạm vi đối sánh</Caption>
        <Button title={product?.title ?? category ?? "Tất cả ngành hàng"} secondary
          disabled={!managedStoreId} onPress={() => setPickerOpen(true)} />
        <View style={radar.row}>
          {groups.map(group => <View key={group.id} style={radar.equal}>
            <Button title={group.count == null ? group.label : `${group.label} · ${group.count}`} secondary={mode !== group.id}
              onPress={() => { setMode(group.id); setSelected([]); }} />
          </View>)}
        </View>
        <Field label="Tìm KOL/KOC" placeholder="Tên, email hoặc tên kênh…" value={search} maxLength={120}
          autoCapitalize="none" returnKeyType="search" onChangeText={(value) => { setSearch(value); setSelected([]); }} />
        <View style={radar.row}>
          <View style={radar.equal}><Button title="Bộ lọc" secondary onPress={() => setFiltersOpen(true)} /></View>
          <View style={radar.equal}><Button title="Quét lại" soft disabled={result.isFetching}
            onPress={() => void result.refetch()} /></View>
        </View>
        {result.data?.totalKolsScanned != null && <Caption>
          Đang hiển thị {candidates.length}/{groups.find(group => group.id === mode)?.count ?? candidates.length} kết quả · {result.data.totalKolsScanned} hồ sơ đã xác minh
        </Caption>}
      </Card>
      {candidates.length >= 2 && (
        <Button title={`So sánh hồ sơ (${pair.length}/2)`} disabled={pair.length !== 2} onPress={() => setComparing(true)} />
      )}
      <ErrorNotice error={result.error} retry={() => void result.refetch()} />
      <ErrorNotice error={cooperation.error} retry={() => void cooperation.refetch()} />
      {!inviting && <ErrorNotice error={command.error} />}
      {result.isLoading && <Loading />}
      {result.isSuccess && candidates.length === 0 && (
        <Empty text={category && managedStoreId
          ? "Không có KOL/KOC phù hợp trong phạm vi này. Bạn có thể chọn Tất cả ngành hàng để tìm rộng hơn."
          : "Không tìm thấy KOL/KOC theo điều kiện hiện tại."} />
      )}
      {candidates.map((koc) => {
        const relation = cooperation.data?.find((item) => item.collaboratorId === koc.collaboratorId);
        const status = hasScope && cooperation.isSuccess ? relation?.status : koc.cooperationStatus;
        const requestedByKol = relation?.requestedByKol ?? koc.requestedByKol;
        return (
        <Card key={koc.collaboratorId} style={{ marginHorizontal: 0 }}>
          <View style={[radar.row, { alignItems: "center" }]}>
            <Avatar name={koc.fullName} uri={koc.avatarUrl} size={42} />
            <View style={radar.equal}>
              <Text style={radar.name}>{koc.fullName}</Text>
              <Caption>{koc.tierName || "Chưa xếp hạng"}</Caption>
            </View>
            {category && <Badge>{koc.matchScore}/100</Badge>}
          </View>
          {!!koc.specialtyCategories?.length && <Caption>Lĩnh vực · {koc.specialtyCategories.join(" · ")}</Caption>}
          {koc.matchedCategory && <Caption>{koc.categoryMatchSource === "SALES" ? "Đã bán trong ngành" : "Hồ sơ phù hợp"} · {koc.matchedCategory}</Caption>}
          {hasScope && (status || cooperation.isSuccess) && <Caption>{cooperationLabel(status, requestedByKol)}</Caption>}
          <CandidateMetrics koc={koc} coldStart={koc.scoringMode ? koc.scoringMode === "COLD_START" : (koc.lifetimeStats?.totalOrders ?? 0) < 5} />
          <View style={radar.row}>
            <View style={radar.equal}><Button title="Xem phân tích" soft onPress={() => setAnalysis(koc)} /></View>
            {hasScope && cooperation.isSuccess && status !== "BLOCKED" && <View style={radar.equal}>
              <Button title="Nhắn tin" secondary disabled={command.busy} onPress={() => {
                void command.run(async () => {
                  const conversation = await openConversation(userId, { storeId: managedStoreId, collaboratorId: koc.collaboratorId });
                  navigation.navigate("Chat", { conversation });
                });
              }} />
            </View>}
          </View>
          {candidates.length >= 2 && (
            <Button
              secondary
              title={selected.includes(koc.collaboratorId) ? `Bỏ chọn ${koc.fullName}` : `So sánh ${koc.fullName}`}
              disabled={selected.length === 2 && !selected.includes(koc.collaboratorId)}
              onPress={() => setSelected((ids) => ids.includes(koc.collaboratorId)
                ? ids.filter((id) => id !== koc.collaboratorId)
                : ids.length < 2 ? [...ids, koc.collaboratorId] : ids)}
            />
          )}
          {hasScope && cooperation.isSuccess && relation?.status === "APPROVED" && <Button
            title="Đề xuất Thỏa thuận Độc quyền"
            onPress={() =>
              navigation.navigate("DealEditor", {
                product: product ?? undefined,
                collaboratorId: koc.collaboratorId,
                collaboratorName: koc.fullName,
                storeId: managedStoreId,
              })
            }
          />}
          {hasScope && cooperation.isSuccess && relation && canRespondToCooperation(relation, true) && <>
            <Button title="Chấp nhận hợp tác" loading={command.busy} onPress={() =>
              void command.execute(`/store-collaborators/${relation.id}/shop-approve`)} />
            <Button title="Từ chối hợp tác" secondary disabled={command.busy} onPress={() =>
              void command.execute(`/store-collaborators/${relation.id}/shop-reject`)} />
          </>}
          {hasScope && cooperation.isSuccess && canRequestCooperation(relation?.status) && koc.email && <Button
            title={relation ? "Mời lại hợp tác" : "Mời hợp tác"} secondary disabled={command.busy}
            onPress={() => openInvite(koc.fullName, koc.email!)} />}
        </Card>
        );
      })}
      {pickerOpen && managedStoreId && <AiMatchProductSheet userId={userId} storeId={managedStoreId} category={shopCategory}
        close={() => setPickerOpen(false)} select={(next) => {
          setChoice(next);
          setSelected([]);
          setPickerOpen(false);
        }} />}
      {filtersOpen && <AiMatchingFilters filters={filters} coldStart={coldStart}
        close={() => setFiltersOpen(false)} apply={(next) => {
          setFilters(next);
          setSelected([]);
          setFiltersOpen(false);
        }} />}
      {analysis && <BottomSheet title="Phân tích mức độ phù hợp" close={() => setAnalysis(null)}>
        <Title>{analysis.fullName} · {analysis.matchScore}/100</Title>
        <Caption>{analysis.aiReasoning}</Caption>
        {criteria.map(([key, label]) => {
          const value = analysis.scoreBreakdown?.[key];
          if (typeof value !== "number" || !Number.isFinite(value)) return null;
          return <View key={key} style={{ gap: 4 }}>
            <Caption>{label} · {value}/100</Caption>
            <View style={radar.track}><View style={[radar.fill, { width: `${Math.min(100, Math.max(0, value))}%` }]} /></View>
          </View>;
        })}
        {analysis.keyStrengths?.map((strength, index) => <Caption key={`${strength}-${index}`}>{strength}</Caption>)}
      </BottomSheet>}
      {inviting && hasScope && <BottomSheet title="Mời KOL/KOC hợp tác" close={() => {
        if (!command.busy) { command.clearError(); setInviting(null); }
      }}>
        <Title>{inviting.fullName}</Title>
        <Field label="Lời nhắn (tùy chọn)" value={note} maxLength={255} multiline editable={!command.busy}
          onChangeText={(value) => { command.clearError(); setNote(value); }} />
        <ErrorNotice error={command.error} />
        <Button title="Gửi lời mời hợp tác" loading={command.busy} onPress={() => void command.execute(
          "/store-collaborators/invite", "POST", { storeId: store?.id, email: inviting.email, note: note.trim() || undefined },
          () => setInviting(null),
        )} />
      </BottomSheet>}
      {comparing && pair.length === 2 && (
        <BottomSheet title="So sánh hai hồ sơ" close={() => setComparing(false)}>
          <View style={{ flexDirection: "row", gap: 10 }}>
            {pair.map((koc) => (
              <View key={koc.collaboratorId} style={{ flex: 1, gap: 6 }}>
                <Text style={{ fontWeight: "700", color: colors.ink }}>{koc.fullName}</Text>
                <Text style={{ fontWeight: "700", color: colors.strong }}>{koc.matchScore}/100</Text>
                <Caption>{koc.tierName || "Chưa có cấp bậc"}</Caption>
                {koc.lifetimeStats?.primaryCategory ? <Caption>{koc.lifetimeStats.primaryCategory}</Caption> : null}
              </View>
            ))}
          </View>
          {criteria.map(([key, label]) => (
            <View key={key} style={{ gap: 4 }}>
              <Caption>{label}</Caption>
              <View style={{ flexDirection: "row", gap: 10 }}>
                {pair.map((koc) => {
                  const value = koc.scoreBreakdown?.[key];
                  return <Text key={koc.collaboratorId} style={{ flex: 1, color: colors.ink }}>{typeof value === "number" && Number.isFinite(value) ? `${value}/100` : "—"}</Text>;
                })}
              </View>
            </View>
          ))}
          <Caption>Tỷ lệ chuyển đổi thực tế</Caption>
          <View style={{ flexDirection: "row", gap: 10 }}>
            {pair.map((koc) => <Text key={koc.collaboratorId} style={{ flex: 1, color: colors.ink }}>{koc.lifetimeStats?.conversionRate == null ? "—" : `${koc.lifetimeStats.conversionRate}%`}</Text>)}
          </View>
        </BottomSheet>
      )}
    </Screen>
  );
}

const count = (value?: number) => value?.toLocaleString("vi-VN") ?? "—";

function CandidateMetrics({ koc, coldStart }: { koc: Candidate; coldStart: boolean }) {
  const stats = koc.lifetimeStats;
  const channels = koc.socialChannels;
  const primary = channels?.find(channel => channel.isPrimary) ?? channels?.[0];
  const metrics = coldStart ? [
    ["Người theo dõi", count(channels?.length ? channels.reduce((total, channel) => total + channel.followerCount, 0) : undefined)],
    ["Kênh chính", primary?.platform ?? "—"],
  ] : [
    ["Đơn hàng", count(stats?.totalOrders)],
    ["Lượt nhấp", count(stats?.totalClicks)],
    ["Chuyển đổi", stats?.conversionRate == null ? "—" : `${stats.conversionRate.toLocaleString("vi-VN")}%`],
  ];
  return <>
    <View style={radar.row}>
      {metrics.map(([label, value]) => <View key={label} style={radar.metric}>
        <Caption>{label}</Caption>
        <Text style={radar.value}>{value}</Text>
      </View>)}
    </View>
    {!coldStart && !!stats?.avgSellingPrice && <Caption>Giá bán TB đã ghi nhận · {money(stats.avgSellingPrice)}</Caption>}
  </>;
}

const radar = StyleSheet.create({
  row: { flexDirection: "row", gap: 8 },
  equal: { flex: 1 },
  name: { color: colors.ink, fontSize: 16, fontWeight: "700" },
  metric: { flex: 1, padding: 8, gap: 4, backgroundColor: colors.canvas, borderRadius: 8 },
  value: { color: colors.ink, fontWeight: "700" },
  track: { height: 6, backgroundColor: colors.sand, borderRadius: 8 },
  fill: { height: 6, backgroundColor: colors.brand, borderRadius: 8 },
});
