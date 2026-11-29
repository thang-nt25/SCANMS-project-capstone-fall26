import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { colors } from "../../theme/tokens";
import { Avatar, Icon } from "../../components/commerce";
import { BottomSheet } from "../../components/BottomSheet";
import { useMobileNavigation } from "../../navigation/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { validateInput } from "../../utils/validate-input";
import { conversations, deals, openConversation } from "../../services/scanms";
import { api } from "../../services/api";
import {
  Button,
  Card,
  Empty,
  ErrorNotice,
  Field,
  Loading,
  Screen,
  s,
} from "../../components/ui";
import { useAuth } from "../auth/AuthProvider";
import { useStoreScope } from "../auth/StoreScope";
import { useOperation } from "../../hooks/useOperation";
import type { Cooperation } from "../../types/contracts";
import { canRequestCooperation, canRespondToCooperation, cooperationLabel } from "./cooperation-policy";
import { TerminationSheet } from "./TerminationSheet";
import { useCooperations } from "./useCooperations";
import { canRespondToDeal } from "../deals/deal-policy";

function QuickAction({ title, onPress }: { title: string; onPress(): void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title.replace("\n", " ")} onPress={onPress} style={({ pressed }) => [quickStyles.tile, pressed && { backgroundColor: colors.soft, borderColor: colors.strong }]}>
    <Text numberOfLines={2} style={quickStyles.label}>{title}</Text>
  </Pressable>;
}
const quickStyles = StyleSheet.create({
  row: { flexDirection: "row", gap: 8, alignItems: "stretch" },
  tile: { flex: 1, minWidth: 0, height: 56, paddingHorizontal: 5, alignItems: "center", justifyContent: "center", backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 12 },
  label: { fontSize: 12, lineHeight: 17, fontWeight: "600", textAlign: "center", color: colors.muted },
});

function PartnerCard({ item, busy, onChat, onRespond, onTerminate, onOpenStore, onDeals, onLinks, onCoupons, onSamples }: {
  item: Cooperation; busy: boolean; onChat(): void; onRespond(accept: boolean): void;
  onTerminate(): void; onOpenStore(): void; onDeals(): void; onLinks?(): void; onCoupons(): void; onSamples(): void;
}) {
  const approved = item.status === "APPROVED";
  const pending = item.status === "PENDING";
  const name = item.store?.name || "Gian hàng đối tác";
  const state = canRespondToCooperation(item, false)
    ? "Lời mời hợp tác" : cooperationLabel(item.status, item.requestedByKol);
  return <Card style={partnerStyles.card}>
    <View style={partnerStyles.identity}>
      <Avatar uri={item.store?.logoUrl} name={name} size={44} />
      <View style={partnerStyles.heading}>
        <Text style={partnerStyles.name}>{name}</Text>
        {item.status !== "UNCONNECTED" && <Text style={partnerStyles.source}>{item.requestedByKol ? "Bạn gửi đề nghị hợp tác" : "Shop gửi lời mời hợp tác"}</Text>}
      </View>
    </View>
    {!!item.note?.trim() && <View style={partnerStyles.note}>
      <Text style={partnerStyles.detailText}>{item.note.trim()}</Text>
    </View>}
    <View style={partnerStyles.footer}>
      <View style={partnerStyles.statusRow}>
        <Icon name={approved ? "check-circle" : pending ? "clock" : "info"} size={14} color={colors.strong} />
        <Text style={partnerStyles.status}>{state}</Text>
      </View>
      {(item.hasHistory || item.status !== "BLOCKED") && <Pressable accessibilityRole="button" accessibilityLabel={`Nhắn tin với ${name}`} disabled={busy} onPress={onChat}
        style={({ pressed }) => [partnerStyles.chat, { opacity: busy ? 0.5 : pressed ? 0.7 : 1 }]}>
        <Icon name="message-circle" size={16} color={colors.strong} />
        <Text style={partnerStyles.chatLabel}>Nhắn tin</Text>
      </Pressable>}
    </View>
    {canRespondToCooperation(item, false) && <View style={partnerStyles.response}>
      <View style={{ flex: 1 }}><Button title="Chấp nhận" loading={busy} onPress={() => onRespond(true)} /></View>
      <View style={{ flex: 1 }}><Button title="Từ chối" secondary disabled={busy} onPress={() => onRespond(false)} /></View>
    </View>}
    <View style={partnerStyles.response}>
      <View style={{ flex: 1 }}><Button title="Xem cửa hàng" secondary onPress={onOpenStore} /></View>
      {approved && <View style={{ flex: 1 }}><Button title="Chấm dứt hợp tác" secondary disabled={busy} onPress={onTerminate} /></View>}
    </View>
    <View style={partnerStyles.response}>
      <View style={{ flex: 1 }}><Button title="Thỏa thuận VIP" secondary onPress={onDeals} /></View>
      <View style={{ flex: 1 }}><Button title="Hàng mẫu" secondary onPress={onSamples} /></View>
    </View>
    <View style={partnerStyles.response}>
      <View style={{ flex: 1 }}><Button title="Mã ưu đãi KOL" secondary onPress={onCoupons} /></View>
      {onLinks && <View style={{ flex: 1 }}><Button title="Link tiếp thị" secondary onPress={onLinks} /></View>}
    </View>
  </Card>;
}
const partnerStyles = StyleSheet.create({
  card: { padding: 14, gap: 12, marginVertical: 6, borderRadius: 16 },
  identity: { flexDirection: "row", alignItems: "center", gap: 11 },
  heading: { flex: 1, minWidth: 0, gap: 6 },
  name: { fontSize: 14, lineHeight: 20, fontWeight: "700", color: colors.ink },
  source: { fontSize: 11, lineHeight: 16, color: colors.muted },
  statusRow: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 6 },
  status: { fontSize: 11, lineHeight: 16, fontWeight: "600", color: colors.strong, flexShrink: 1 },
  footer: { flexDirection: "row", alignItems: "center", gap: 8, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 10 },
  chat: { minHeight: 44, paddingHorizontal: 13, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, borderRadius: 11, borderWidth: 1, borderColor: colors.brandBorder, backgroundColor: colors.soft },
  chatLabel: { fontSize: 12, fontWeight: "600", color: colors.ink },
  note: { borderLeftWidth: 2, borderLeftColor: colors.brandBorder, paddingLeft: 10, paddingVertical: 2 },
  detailText: { fontSize: 12, lineHeight: 18, color: colors.muted },
  response: { flexDirection: "row", gap: 8 },
});

export function CooperationScreen() {
  const { session } = useAuth(),
    { store } = useStoreScope(),
    operation = useOperation(),
    invitation = useOperation();
  const { clearError: clearActionError } = operation;
  const { clearError: clearInvitationError } = invitation;
  const navigation = useMobileNavigation();
  const client = useQueryClient();
  const [email, setEmail] = useState(""),
    [note, setNote] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false), [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"ALL" | "NEW" | "HANDLED">("ALL");
  const [expanded, setExpanded] = useState<string | null>(null);
  const [terminating, setTerminating] = useState<Cooperation | null>(null);
  const role = session!.user.role,
    shop = role === "SHOP_MANAGER";
  const result = useCooperations(store?.id);
  const userId = session!.user.id;
  const conversationList = useQuery({
    queryKey: [userId, "conversations"],
    queryFn: ({ signal }) => conversations(signal),
    refetchInterval: 15000,
  });
  const dealList = useQuery({
    queryKey: [userId, "deals"],
    queryFn: ({ signal }) => deals(role, signal),
    refetchInterval: 15000,
  });
  const samples = useQuery({
    queryKey: [userId, "cooperation-samples", store?.id],
    queryFn: async ({ signal }) => z.array(z.object({
      collaboratorId: z.string(), status: z.string(), updatedAt: z.string().nullish(),
      createdAt: z.string().nullish(), product: z.object({ storeId: z.string() }),
    })).parse(await api.request(shop ? `/sample-requests/shop?storeId=${store?.id}` : "/sample-requests/my", { signal })),
    enabled: !shop || Boolean(store),
    refetchInterval: 15000,
  });
  const coupons = useQuery({
    queryKey: [userId, "cooperation-coupons", store?.id],
    queryFn: async ({ signal }) => {
      const base = shop ? `/stores/${store?.id}/coupons?status=PENDING_APPROVAL` : "/collaborator/coupons?view=latest&queue=pending";
      const schema = z.object({
        data: z.array(z.object({ collaboratorId: z.string().nullish(), storeId: z.string().nullish(), createdAt: z.string().nullish() })),
        meta: z.object({ totalPages: z.number() }),
      });
      const first = schema.parse(await api.request(`${base}&page=1&limit=100`, { signal }));
      const rows = [...first.data];
      for (let page = 2; page <= first.meta.totalPages; page++) {
        const next = schema.parse(await api.request(`${base}&page=${page}&limit=100`, { signal }));
        rows.push(...next.data);
      }
      return rows;
    },
    enabled: !shop || Boolean(store),
    refetchInterval: 15000,
  });
  const time = (date?: string | null) => Date.parse(date || "") || 0;
  const partnerKey = (item: { storeId?: string; collaboratorId?: string | null }) =>
    shop ? (item.storeId === store?.id ? item.collaboratorId : undefined) : item.storeId;
  const activity = new Map<string, { last: number; unread: number; pendingDeals: number; samples: number; coupons: number }>();
  const entry = (id: string) => {
    const previous = activity.get(id);
    if (previous) return previous;
    const initial = { last: 0, unread: 0, pendingDeals: 0, samples: 0, coupons: 0 };
    activity.set(id, initial);
    return initial;
  };
  for (const conversation of conversationList.data || []) {
    if (conversation.customer || (shop && !conversation.collaboratorId)) continue;
    const id = partnerKey({ storeId: conversation.store.id, collaboratorId: conversation.collaboratorId });
    if (!id) continue;
    const state = entry(id);
    state.last = Math.max(state.last, time(conversation.lastMessageAt || conversation.chatMessages?.[0]?.createdAt));
    state.unread += conversation._count?.chatMessages ?? 0;
  }
  for (const deal of dealList.data || []) {
    const id = partnerKey(deal);
    if (!id) continue;
    const state = entry(id);
    state.last = Math.max(state.last, time(deal.updatedAt || deal.createdAt));
    if (canRespondToDeal(role, deal.status, deal.initiatorRole || (deal.initiatedById ? "SHOP_MANAGER" : "COLLABORATOR"))) state.pendingDeals++;
  }
  for (const sample of samples.data || []) {
    const id = partnerKey({ storeId: sample.product.storeId, collaboratorId: sample.collaboratorId });
    if (!id) continue;
    const state = entry(id);
    state.last = Math.max(state.last, time(sample.updatedAt || sample.createdAt));
    if ((shop ? ["PENDING", "VIDEO_SUBMITTED", "APPEALED"] : ["RECEIVED", "REVISION_REQUIRED"]).includes(sample.status)) state.samples++;
  }
  for (const coupon of coupons.data || []) {
    const id = partnerKey({ storeId: coupon.storeId ?? undefined, collaboratorId: coupon.collaboratorId });
    if (!id) continue;
    const state = entry(id);
    state.last = Math.max(state.last, time(coupon.createdAt));
    state.coupons++;
  }
  const partners = new Map((result.data || []).map(item => [shop ? item.collaboratorId : item.storeId, item]));
  for (const conversation of conversationList.data || []) {
    if (conversation.customer || !conversation.chatMessages?.length) continue;
    const id = partnerKey({ storeId: conversation.store.id, collaboratorId: conversation.collaboratorId });
    if (!id || partners.has(id)) continue;
    partners.set(id, {
      id: conversation.id,
      storeId: conversation.store.id,
      store: conversation.store,
      collaboratorId: shop ? id : userId,
      collaborator: conversation.collaborator,
      status: "UNCONNECTED",
      requestedByKol: false,
    });
  }
  const partnerRows = [...partners.values()].map(item => {
    const state = entry(shop ? item.collaboratorId : item.storeId);
    const invitation = canRespondToCooperation(item, shop);
    return { item, invitation, ...state, last: Math.max(state.last, time(item.updatedAt || item.createdAt)) };
  }).sort((a, b) => b.last - a.last);
  const needsAttention = (row: (typeof partnerRows)[number]) => Boolean(row.item.status === "PENDING" || row.unread || row.pendingDeals || row.samples || row.coupons);
  const filteredRows = partnerRows.filter(row => {
    const item = row.item;
    const name = shop ? `${item.collaborator?.fullName || ""} ${item.collaborator?.email || ""}` : item.store?.name || "";
    return (filter === "ALL" || (filter === "NEW" ? needsAttention(row) : !needsAttention(row)))
      && name.toLocaleLowerCase("vi").includes(search.trim().toLocaleLowerCase("vi"));
  });
  const invalidate = () => client.invalidateQueries({ queryKey: [session!.user.id] });
  useFocusEffect(
    useCallback(
      () => () => {
        clearActionError();
        clearInvitationError();
      },
      [clearActionError, clearInvitationError, store?.id],
    ),
  );

  const refresh = () => {
    clearActionError();
    void result.refetch();
    void conversationList.refetch();
    void dealList.refetch();
    void samples.refetch();
    void coupons.refetch();
  };
  const respond = (item: Cooperation, accept: boolean) =>
    operation.run(
      () =>
        api.request(
          `/store-collaborators/${item.id}/${shop ? (accept ? "shop-approve" : "shop-reject") : accept ? "accept" : "reject"}`,
          { method: "PATCH" },
        ),
      invalidate,
    );
  const invite = () =>
    invitation.run(
      async () => {
        validateInput(
          z.object({
            email: z.string().email("Email KOC không hợp lệ."),
            note: z.string().max(255),
          }),
          { email: email.trim(), note },
        );
        await api.request("/store-collaborators/invite", {
          method: "POST",
          body: { email: email.trim(), note, storeId: store?.id },
        });
        setEmail("");
        setNote("");
        setInviteOpen(false);
      },
      invalidate,
    );
  const chat = (item: Cooperation) =>
    operation.run(async () => {
      const existing = conversationList.data?.find(conversation => !conversation.customer && conversation.store.id === item.storeId
        && (!shop || conversation.collaboratorId === item.collaboratorId));
      const row = existing ?? await openConversation(
        session!.user.id,
        shop
          ? { storeId: item.storeId, collaboratorId: item.collaboratorId }
          : { storeId: item.storeId },
      );
      navigation.navigate("Chat", { conversation: row });
    });
  return (
    <Screen>
      <View style={{ padding: 16, gap: 10 }}>
        {!shop && (
          <View style={quickStyles.row}>
            <QuickAction title={"Tin nhắn\nđối tác"} onPress={() => navigation.navigate("Conversations")} />
            <QuickAction title={"Hàng mẫu &\nVideo review"} onPress={() => navigation.navigate("Business", { feature: "samples" })} />
            <QuickAction title={"Thỏa thuận\nVIP"} onPress={() => navigation.navigate("Deals")} />
          </View>
        )}
        {shop && <>
          <View style={quickStyles.row}><View style={{ flex: 1 }}><Button title="Mời KOL/KOC" soft disabled={!store} onPress={() => { clearActionError(); clearInvitationError(); setInviteOpen(true); }} /></View><View style={{ flex: 1 }}><Button title="Thỏa thuận VIP" secondary onPress={() => navigation.navigate("Deals")} /></View></View>

        </>}
        <View style={quickStyles.row}>
          <View style={[merchantStyles.searchBox, { flex: 1 }]}>
            <Icon name="search" size={17} color={colors.muted} />
            <TextInput accessibilityLabel="Tìm đối tác" value={search} onChangeText={(value) => { clearActionError(); setSearch(value); }}
              placeholder={shop ? "Tìm tên hoặc email KOL/KOC…" : "Tìm cửa hàng hợp tác…"} placeholderTextColor={colors.muted}
              style={{ flex: 1, minHeight: 44, fontSize: 13, color: colors.ink }} />
          </View>
        </View>
        {shop && <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !store }}
          disabled={!store}
          onPress={() => navigation.navigate("AiMatching", {})}
          style={({ pressed }) => [merchantStyles.aiAction, (pressed || !store) && { opacity: 0.65 }]}
        >
          <Icon name="search" size={16} color={colors.strong} />
          <Text style={partnerStyles.chatLabel}>Tìm KOL bằng AI</Text>
        </Pressable>}
        <View style={quickStyles.row}>{([
          ["ALL", "Tất cả"], ["NEW", `Cần xử lý (${partnerRows.filter(needsAttention).length})`], ["HANDLED", "Đã xử lý"],
        ] as const).map(([value, label]) => <Pressable key={value} accessibilityRole="tab" accessibilityState={{ selected: filter === value }} onPress={() => { clearActionError(); setFilter(value); }} style={[merchantStyles.filter, filter === value && merchantStyles.active]}><Text style={[quickStyles.label, filter === value && { color: colors.ink }]}>{label}</Text></Pressable>)}</View>
      </View>
      <ErrorNotice error={result.isRefetching ? null : result.error || conversationList.error || dealList.error || samples.error || coupons.error} retry={refresh} />
      <ErrorNotice error={operation.error} />
      {result.isLoading ? (
        <Loading />
      ) : (
        <FlatList
          data={filteredRows}
          keyExtractor={({ item }) => item.id}
          refreshing={result.isRefetching}
          onRefresh={refresh}
          ListEmptyComponent={
            !result.error ? (
              <Empty text="Chưa có quan hệ hoặc lời mời hợp tác." />
            ) : undefined
          }
          renderItem={({ item: row }) => {
            const { item } = row;
            const name = (shop ? item.collaborator?.fullName || item.collaborator?.email : item.store?.name) || "Đối tác";
            const isExpanded = expanded === item.id;
            const notices = [
              row.unread > 0 ? `${row.unread} tin chưa đọc` : "",
              row.pendingDeals > 0 ? `${row.pendingDeals} đề xuất VIP` : "",
              row.samples > 0 ? `${row.samples} hồ sơ mẫu` : "",
              row.coupons > 0 ? `${row.coupons} đề xuất mã` : "",
              row.invitation ? (shop ? "Yêu cầu hợp tác" : "Lời mời hợp tác") : "",
            ].filter(Boolean);
            const goToDeals = () => navigation.navigate("Deals", { storeId: item.storeId, collaboratorId: shop ? item.collaboratorId : undefined });
            return <>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: isExpanded }}
                onPress={() => { clearActionError(); setExpanded(isExpanded ? null : item.id); }}
                style={[partnerStyles.card, partnerStyles.identity, merchantStyles.searchBox]}>
                <Avatar uri={shop ? item.collaborator?.avatarUrl : item.store?.logoUrl} name={name} size={40} />
                <View style={partnerStyles.heading}>
                  <Text style={partnerStyles.name} numberOfLines={1}>{name}</Text>
                  <Text style={notices.length ? partnerStyles.status : partnerStyles.source} numberOfLines={2}>
                    {notices.join(" · ") || cooperationLabel(item.status, item.requestedByKol)}
                  </Text>
                </View>
                <Icon name={isExpanded ? "chevron-up" : "chevron-down"} size={18} color={colors.muted} />
              </Pressable>
              {isExpanded && (shop ? (
              <Card style={partnerStyles.card}>
                <View style={merchantStyles.state}><Icon name={item.status === "APPROVED" ? "check-circle" : "clock"} size={14} color={colors.strong} /><Text style={partnerStyles.status}>{cooperationLabel(item.status, item.requestedByKol)}</Text><Text style={[partnerStyles.source, { flex: 1, textAlign: "right" }]}>{item.status === "UNCONNECTED" ? "Đã trao đổi" : item.requestedByKol ? "KOC gửi đề nghị" : "Shop gửi lời mời"}</Text></View>
                {!!item.note?.trim() && <Text style={{ fontSize: 12, lineHeight: 18, color: colors.muted }}>{item.note.trim()}</Text>}
                {canRespondToCooperation(item, true) && (
                  <View style={s.row}>
                    <Button
                      title="Chấp nhận"
                      loading={operation.busy}
                      onPress={() => void respond(item, true)}
                    />
                    <Button
                      title="Từ chối"
                      secondary
                      disabled={operation.busy}
                      onPress={() => void respond(item, false)}
                    />
                  </View>
                )}
                <View style={quickStyles.row}>{(item.hasHistory || item.status !== "BLOCKED") && <View style={{ flex: 1 }}><Button
                  title="Nhắn tin"
                  secondary
                  disabled={operation.busy}
                  onPress={() => void chat(item)}
                /></View>}
                {shop && item.status === "APPROVED" && (
                  <View style={{ flex: 1 }}><Button
                    title="Mời VIP"
                    soft
                    onPress={() =>
                      navigation.navigate("DealEditor", {
                        collaboratorId: item.collaboratorId,
                        collaboratorName: item.collaborator?.fullName,
                        collaboratorEmail: item.collaborator?.email,
                        collaboratorAvatar: item.collaborator?.avatarUrl || undefined,
                        storeId: item.storeId,
                      })
                    }
                  /></View>
                )}</View>
                {item.status === "APPROVED" && <View style={quickStyles.row}>
                  <View style={{ flex: 1 }}><Button title="Mã ưu đãi KOL" secondary onPress={() => navigation.navigate("Business", {
                    feature: "coupons", storeId: item.storeId, collaboratorId: item.collaboratorId, collaboratorName: item.collaborator?.fullName ?? undefined,
                  })} /></View>
                  <View style={{ flex: 1 }}><Button title="Chấm dứt hợp tác" secondary disabled={operation.busy} onPress={() => setTerminating(item)} /></View>
                </View>}
                <Button title="Xem thỏa thuận VIP" secondary onPress={goToDeals} />
                <Button title="Hàng mẫu" secondary onPress={() => navigation.navigate("Business", { feature: "samples", storeId: item.storeId, collaboratorId: item.collaboratorId })} />
                {canRequestCooperation(item.status === "UNCONNECTED" ? undefined : item.status) && item.collaborator?.email && <Button title={item.status === "UNCONNECTED" ? "Mời hợp tác" : "Mời lại hợp tác"} secondary disabled={operation.busy}
                  onPress={() => { setEmail(item.collaborator!.email!); setNote(""); clearInvitationError(); setInviteOpen(true); }} />}
              </Card>
              ) : (
                <PartnerCard item={item} busy={operation.busy}
                  onChat={() => void chat(item)} onRespond={(accept) => void respond(item, accept)}
                  onTerminate={() => setTerminating(item)}
                  onOpenStore={() => navigation.navigate("Business", { feature: "storefront", storeId: item.storeId })}
                  onDeals={goToDeals}
                  onLinks={item.status === "APPROVED" ? () => navigation.navigate("Business", { feature: "marketing", storeId: item.storeId }) : undefined}
                  onCoupons={() => navigation.navigate("Business", { feature: "coupons", storeId: item.storeId })}
                  onSamples={() => navigation.navigate("Business", { feature: "samples", storeId: item.storeId })}
                />
              ))}
            </>;
          }}
        />
      )}
      {terminating && <TerminationSheet
        item={terminating}
        partnerName={(shop ? terminating.collaborator?.fullName : terminating.store?.name) || "Đối tác"}
        close={() => setTerminating(null)}
      />}
      {shop && inviteOpen && (
        <BottomSheet
          title="Mời đối tác tiếp thị"
          close={() => {
            if (invitation.busy) return;
            clearInvitationError();
            setInviteOpen(false);
          }}
        >
          <Text style={partnerStyles.detailText}>Gửi lời mời cho tài khoản KOL/KOC trên SCANMS. Quan hệ hợp tác bắt đầu sau khi đối tác chấp nhận.</Text>
          <Field
            label="Email KOL/KOC *"
            value={email}
            onChangeText={(value) => { clearInvitationError(); setEmail(value); }}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="Email tài khoản đối tác"
            editable={!invitation.busy}
          />
          <Field
            label="Nội dung lời mời"
            value={note}
            onChangeText={(value) => { clearInvitationError(); setNote(value); }}
            maxLength={255}
            multiline
            placeholder="Giới thiệu ngắn về kế hoạch hợp tác…"
            editable={!invitation.busy}
          />
          <ErrorNotice error={invitation.error} />
          <Button title="Gửi lời mời hợp tác" soft loading={invitation.busy} disabled={!store || !email.trim()} onPress={() => void invite()} />
        </BottomSheet>
      )}
    </Screen>
  );
}
const merchantStyles = StyleSheet.create({
  searchBox: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: colors.white },
  aiAction: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, borderWidth: 1, borderColor: colors.brandBorder, borderRadius: 12, backgroundColor: colors.soft },
  heading: { flexDirection: "row", alignItems: "center", gap: 10 }, headingIcon: { width: 40, height: 40, backgroundColor: colors.soft, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 17, lineHeight: 24, fontWeight: "700", color: colors.ink },
  filter: { flex: 1, minWidth: 0, minHeight: 44, borderWidth: 1, borderColor: colors.line, borderRadius: 10, backgroundColor: colors.white, alignItems: "center", justifyContent: "center", paddingHorizontal: 4 },
  active: { backgroundColor: colors.soft, borderColor: colors.strong }, state: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.line },
});
