import { useState } from "react";
import { Text, View } from "react-native";
import { useQuery } from "@tanstack/react-query";
import type { ScreenProps } from "../../navigation/router";
import { recommendKocs } from "../../services/scanms";
import { BottomSheet } from "../../components/BottomSheet";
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

const criteria = [
  ["categoryScore", "Ngành hàng"],
  ["conversionRateScore", "Chuyển đổi"],
  ["priceFitScore", "Phân khúc giá"],
  ["tierAndSocialScore", "Cấp bậc và kênh"],
] as const;

export function AiMatchingScreen({
  route,
  navigation,
}: ScreenProps<"AiMatching">) {
  const { session } = useAuth();
  const { store } = useStoreScope();
  const command = useCommand();
  const cooperation = useCooperations(store?.id);
  const [inviting, setInviting] = useState<{ fullName: string; email: string } | null>(null);
  const [note, setNote] = useState("");
  const [selected, setSelected] = useState<string[]>([]);
  const [comparing, setComparing] = useState(false);
  const result = useQuery({
    queryKey: [session!.user.id, "ai", route.params.product.id],
    queryFn: ({ signal }) => recommendKocs(route.params.product.id, signal),
    retry: false,
  });
  const candidates = result.data?.recommendedKols ?? [];
  const pair = selected.flatMap((id) => candidates.filter((koc) => koc.collaboratorId === id));
  const productStoreId = route.params.product.storeId ?? route.params.product.store?.id;
  const hasScope = Boolean(store && store.id === productStoreId);
  const openInvite = (fullName: string, email: string) => {
    command.clearError();
    setNote("");
    setInviting({ fullName, email });
  };
  return (
    <Screen scroll>
      <Title>KOC phù hợp</Title>
      <Caption>{route.params.product.title}</Caption>
      {candidates.length >= 2 && (
        <Button title={`So sánh KOC (${pair.length}/2)`} disabled={pair.length !== 2} onPress={() => setComparing(true)} />
      )}
      <ErrorNotice error={result.error} retry={() => void result.refetch()} />
      <ErrorNotice error={cooperation.error} retry={() => void cooperation.refetch()} />
      {!inviting && <ErrorNotice error={command.error} />}
      {!hasScope && <Caption>Chọn cửa hàng quản lý của sản phẩm để thao tác với KOC.</Caption>}
      {result.isLoading && <Loading />}
      {result.data?.recommendedKols.length === 0 && (
        <Empty text="Chưa có KOC phù hợp với điều kiện hiện tại." />
      )}
      {candidates.map((koc) => {
        const relation = cooperation.data?.find((item) => item.collaboratorId === koc.collaboratorId);
        const status = hasScope && cooperation.isSuccess ? relation?.status : koc.cooperationStatus;
        const requestedByKol = relation?.requestedByKol ?? koc.requestedByKol;
        return (
        <Card key={koc.collaboratorId} style={{ marginHorizontal: 0 }}>
          <Title>{koc.fullName}</Title>
          <Badge>{koc.tierName || "Hồ sơ KOC"}</Badge>
          {hasScope && (status || cooperation.isSuccess) && <Caption>{cooperationLabel(status, requestedByKol)}</Caption>}
          <Text
            style={{ color: colors.strong, fontWeight: "700", fontSize: 26 }}
          >
            {koc.matchScore}/100
          </Text>
          {koc.scoreBreakdown &&
            Object.entries(koc.scoreBreakdown).map(([key, value]) =>
              typeof value === "number" && Number.isFinite(value) ? (
                <View key={key} style={{ gap: 5 }}>
                  <Caption>
                    {key}: {value}
                  </Caption>
                  <View
                    style={{
                      height: 6,
                      backgroundColor: colors.sand,
                      borderRadius: 8,
                    }}
                  >
                    <View
                      style={{
                        height: 6,
                        borderRadius: 8,
                        backgroundColor: colors.brand,
                        width: `${Math.min(100, Math.max(0, value))}%`,
                      }}
                    />
                  </View>
                </View>
              ) : null,
            )}
          <Caption>{koc.aiReasoning}</Caption>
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
            title="Đề nghị VIP"
            onPress={() =>
              navigation.navigate("DealEditor", {
                product: route.params.product,
                collaboratorId: koc.collaboratorId,
                collaboratorName: koc.fullName,
                storeId: store?.id,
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
      {inviting && hasScope && <BottomSheet title="Mời KOL hợp tác" close={() => {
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
        <BottomSheet title="So sánh hai KOC" close={() => setComparing(false)}>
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
