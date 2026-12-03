import { useEffect, useState } from "react";
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { colors } from "../../theme/tokens";
import { Avatar, Icon } from "../../components/commerce";
import { BottomSheet } from "../../components/BottomSheet";
import { useMobileNavigation } from "../../navigation/router";
import { useLocalSearchParams } from "expo-router";
import { FilterTabs } from "../../components/RecordList";
import { z } from "zod";
import { validateInput } from "../../utils/validate-input";
import {
  openConversation,
} from "../../services/scanms";
import { api } from "../../services/api";
import {
  Badge,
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
import { statusText, type Cooperation } from "../../types/contracts";
import { TerminateCooperationSheet } from "./TerminateCooperationSheet";
import { KolCouponTermsSheet } from "../coupons/KolCouponTermsSheet";
import { AiPartnerPicker } from "./AiPartnerPicker";
import { CreatorDirectorySheet } from "./CreatorDirectorySheet";
import { partnerActivity, partnerMessagePreview, recentCollaboratorShops, recentPartners } from "./partner-activity";
import { DiscoverPartnerStores } from "./DiscoverPartnerStores";
import { usePartnerActivity } from "./use-partner-activity";
import { canRequestCooperation, cooperationLabel } from "./cooperation-policy";
import { includeChatPartners } from "./partner-work-items";
import { partnershipStatus } from "./partner-presentation";
import { KolShopWorkspace } from "./KolShopWorkspace";
import { CouponProposalSheet } from "../coupons/CouponProposalSheet";
import { useQuery } from "@tanstack/react-query";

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

const activityDate = (time: number) => new Date(time).toLocaleString("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric",
  hour: "2-digit", minute: "2-digit",
});

function PartnerCard({ item, busy, activity, onChat, onRespond, onTerminate, onOpen, onDeal, onProposeDeal, onCoupon }: {
  item: Cooperation; busy: boolean; activity: ReturnType<typeof partnerActivity> & { samples?: number; coupons?: number };
  onChat(): void; onRespond(accept: boolean): void; onTerminate(): void; onOpen(): void; onDeal(dealId: string): void;
  onProposeDeal(): void; onCoupon(): void;
}) {
  const approved = item.status === "APPROVED";
  const pending = item.status === "PENDING";
  const name = item.store?.name || "Gian hàng đối tác";
  const state = approved ? "Đang hợp tác" : pending
    ? (item.requestedByKol ? "Chờ Shop duyệt" : "Lời mời mới") : statusText(item.status);
  return <Card style={partnerStyles.card}>
    <View style={partnerStyles.identity}>
      <Avatar uri={item.store?.logoUrl} name={name} size={44} />
      <View style={partnerStyles.heading}>
        <Text style={partnerStyles.name}>{name}</Text>
        {activity.time > 0 && <Text style={partnerStyles.source}>{activity.messageIsLatest ? "Tin nhắn" : "Hợp tác"} · {activityDate(activity.time)}</Text>}
        <Text style={partnerStyles.source}>{partnershipStatus(item)}</Text>
      </View>
      {activity.unread > 0 && <Badge>{activity.unread} tin mới</Badge>}
    </View>
    {!!activity.preview && <Text numberOfLines={2} style={partnerStyles.detailText}>{activity.preview}</Text>}
    {(!!activity.samples || !!activity.coupons) && <Button title={[activity.samples ? `${activity.samples} hồ sơ mẫu cần phản hồi` : "", activity.coupons ? `${activity.coupons} mã đang xét duyệt` : ""].filter(Boolean).join(" · ")} soft onPress={onOpen} />}
    {activity.waiting.map(deal => <Button key={deal.id} title={`Deal cần phản hồi · ${deal.product?.title || name}`} soft onPress={() => onDeal(deal.id)} />)}
    {approved && <View style={partnerStyles.response}>
      <View style={{ flex: 1 }}><Button title="Đề xuất Deal" soft onPress={onProposeDeal} /></View>
      <View style={{ flex: 1 }}><Button title="Xin mã ưu đãi" secondary onPress={onCoupon} /></View>
    </View>}
    <Button title="Sản phẩm, hàng mẫu & công cụ của shop" secondary onPress={onOpen} />
    {!!item.note?.trim() && <View style={partnerStyles.note}>
      <Text style={partnerStyles.detailText}>{item.note.trim()}</Text>
    </View>}
    <View style={partnerStyles.footer}>
      <View style={partnerStyles.statusRow}>
        <Icon name={approved ? "check-circle" : pending ? "clock" : "info"} size={14} color={colors.strong} />
        <Text style={partnerStyles.status}>{state}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Nhắn tin với ${name}`} disabled={busy} onPress={onChat}
        style={({ pressed }) => [partnerStyles.chat, { opacity: busy ? 0.5 : pressed ? 0.7 : 1 }]}>
        <Icon name="message-circle" size={16} color={colors.strong} />
        <Text style={partnerStyles.chatLabel}>Nhắn tin</Text>
      </Pressable>
    </View>
    {approved && <Button title="Chấm dứt hợp tác" secondary disabled={busy} onPress={onTerminate} />}
    {pending && !item.requestedByKol && <View style={partnerStyles.response}>
      <View style={{ flex: 1 }}><Button title="Chấp nhận" loading={busy} onPress={() => onRespond(true)} /></View>
      <View style={{ flex: 1 }}><Button title="Từ chối" secondary disabled={busy} onPress={() => onRespond(false)} /></View>
    </View>}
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
    operation = useOperation(), invitation = useOperation();
  const navigation = useMobileNavigation();
  const { tool } = useLocalSearchParams<{ tool?: string }>();
  const [terminating, setTerminating] = useState<Cooperation | null>(null);
  const [couponPartner, setCouponPartner] = useState<Cooperation | null>(null);
  const [kolCouponPartner, setKolCouponPartner] = useState<Cooperation | null>(null);
  const [email, setEmail] = useState(""),
    [note, setNote] = useState("");
  const [inviteOpen, setInviteOpen] = useState(false), [search, setSearch] = useState("");
  const [aiOpen, setAiOpen] = useState(false);
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [dismissedAiEntry, setDismissedAiEntry] = useState<string>();
  const [discover, setDiscover] = useState(false);
  const [activePartner, setActivePartner] = useState<{ storeId: string; name?: string } | null>(null);
  const [filter, setFilter] = useState("ALL");
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [focusedRequest, setFocusedRequest] = useState<string>();
  const role = session!.user.role,
    shop = role === "SHOP_MANAGER";
  const { result, inbox, proposals, merchantAlerts, samples, coupons, workActivity } = usePartnerActivity();
  useEffect(() => { operation.clearError(); invitation.clearError(); }, [store?.id, operation.clearError, invitation.clearError]);
  const accountId = session!.user.id;
  const activities = (item: Cooperation) => {
    const main = partnerActivity(item, inbox.data || [], accountId, proposals.data || [], role);
    const work = workActivity(item.storeId, item.collaboratorId);
    return { ...main, samples: work.samples, coupons: work.coupons, time: Math.max(main.time, work.time) };
  };
  const relationships = shop && store ? includeChatPartners(store.id, result.data || [], inbox.data || []) : result.data || [];
  const ordered = recentPartners(relationships, inbox.data || [], accountId, proposals.data || [], role)
    .sort((a, b) => activities(b).time - activities(a).time);
  const needsAttention = (activity: ReturnType<typeof activities>) => activity.unread > 0 || activity.waiting.length > 0 || activity.requestPending || activity.samples > 0 || activity.coupons > 0;
  const attentionCount = ordered.filter(item => needsAttention(activities(item))).length;
  const visible = ordered.filter(item => {
    if (!shop) return true;
    if (focusedRequest) return item.id === focusedRequest;
    const name = `${item.collaborator?.fullName || ""} ${item.collaborator?.email || ""}`.toLocaleLowerCase("vi");
    const activity = activities(item);
    return name.includes(search.trim().toLocaleLowerCase("vi")) && (
      filter === "ALL" || item.status === filter ||
      (filter === "ACTION" && needsAttention(activity)) || (filter === "UNREAD" && activity.unread > 0)
    );
  });
  const sampleShops = useQuery({
    queryKey: [accountId, "partner-sample-shops"],
    queryFn: async ({ signal }) => z.array(z.object({ product: z.object({ storeId: z.string().optional(), store: z.object({ id: z.string() }).nullish() }) }))
      .parse(await api.request("/sample-requests/my", { signal })),
    enabled: !shop && filter === "SAMPLES",
  });
  const allPartnerRows = shop
    ? visible.map(item => ({ kind: "relationship" as const, item, time: activities(item).time }))
    : recentCollaboratorShops(result.data || [], inbox.data || [], accountId, proposals.data || []);
  const partnerRows = shop ? allPartnerRows : allPartnerRows.filter(row => {
    const relation = row.kind === "relationship" ? row.item : undefined;
    const conversation = row.kind === "conversation" ? row.conversation : activities(row.item).conversation;
    const partner = relation?.store || conversation?.store;
    if (!(partner?.name || "").toLocaleLowerCase("vi").includes(search.trim().toLocaleLowerCase("vi"))) return false;
    if (filter === "UNREAD") return (conversation?._count?.chatMessages || 0) > 0;
    if (filter === "INVITES") return relation?.status === "PENDING" && !relation.requestedByKol;
    if (filter === "SAMPLES") return sampleShops.data?.some(sample => (sample.product.storeId || sample.product.store?.id) === partner?.id);
    return true;
  });
  const invitations = (result.data || []).filter(item => item.status === "PENDING" && !item.requestedByKol).length;
  const refreshPartnerActivity = () => {
    void result.refetch();
    if (!shop || store) { void inbox.refetch(); void proposals.refetch(); }
    void samples.refetch(); void coupons.refetch();
    if (!shop && filter === "SAMPLES") void sampleShops.refetch();
  };
  const respond = (item: Cooperation, accept: boolean) =>
    operation.run(
      () =>
        api.request(
          `/store-collaborators/${item.id}/${shop ? (accept ? "shop-approve" : "shop-reject") : accept ? "accept" : "reject"}`,
          { method: "PATCH" },
        ),
      () => result.refetch(),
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
      () => result.refetch(),
    );
  const chat = (item: Cooperation) =>
    operation.run(async () => {
      const existing = activities(item).conversation;
      if (existing) {
        navigation.navigate("Chat", { conversation: existing });
        return;
      }
      const row = await openConversation(accountId,
        shop ? { storeId: item.storeId, collaboratorId: item.collaboratorId } : { storeId: item.storeId },
      );
      navigation.navigate("Chat", { conversation: row });
    });
  return (
    <Screen>
      <View style={{ padding: 16, gap: 10 }}>
        {!shop && (
          <>
          <View style={quickStyles.row}>
            <QuickAction title={"Tin nhắn\nđối tác"} onPress={() => navigation.navigate("Conversations")} />
            <QuickAction title={"Hàng mẫu &\nVideo review"} onPress={() => navigation.navigate("Business", { feature: "samples" })} />
            <QuickAction title={"Deal\nđộc quyền"} onPress={() => navigation.navigate("Deals")} />
          </View>
          <Button title="Khám phá cửa hàng" secondary onPress={() => setDiscover(true)} />
          <View style={merchantStyles.searchBox}><Icon name="search" size={17} color={colors.muted} /><TextInput accessibilityLabel="Tìm gian hàng hợp tác" value={search} onChangeText={setSearch} placeholder="Tìm gian hàng…" placeholderTextColor={colors.muted} style={{ flex: 1, minHeight: 44, color: colors.ink }} /></View>
          <FilterTabs label="Lọc gian hàng hợp tác" value={filter} onChange={setFilter} options={[
            { value: "ALL", label: "Tất cả" }, { value: "UNREAD", label: "Tin mới" },
            { value: "INVITES", label: `Lời mời (${invitations})` }, { value: "SAMPLES", label: "Mẫu thử" },
          ]} />
          <Text style={partnerStyles.source}>Cửa hàng · Hoạt động mới nhất lên đầu</Text>
          </>
        )}
        {shop && <>
          <Button title="Khám phá nhà sáng tạo" secondary disabled={!store} onPress={() => setDirectoryOpen(true)} />
          {merchantAlerts.length > 0 && <Pressable accessibilityRole="button" onPress={() => setAlertsOpen(true)} style={merchantStyles.alerts}>
            <Icon name="bell" size={18} color={colors.strong} />
            <View style={partnerStyles.heading}>
              <Text style={partnerStyles.name}>Thông báo KOL</Text>
              <Text style={partnerStyles.source}>{merchantAlerts.length} KOL cần xử lý · Tin nhắn, Deal và hợp tác</Text>
            </View>
            <Icon name="chevron-right" size={18} color={colors.strong} />
          </Pressable>}
          <Button title="Tìm KOL/KOC bằng AI" soft disabled={!store} onPress={() => setAiOpen(true)} />
          <View style={quickStyles.row}><View style={{ flex: 1 }}><Button title="Mời KOL/KOC" secondary disabled={!store} onPress={() => setInviteOpen(true)} /></View><View style={{ flex: 1 }}><Button title="Deal độc quyền" secondary disabled={!store} onPress={() => navigation.navigate("Deals", { storeId: store?.id })} /></View></View>
          <View style={merchantStyles.searchBox}><Icon name="search" size={17} color={colors.muted} /><TextInput accessibilityLabel="Tìm đối tác" value={search} onChangeText={value => { setFocusedRequest(undefined); setSearch(value); }} placeholder="Tìm tên hoặc email KOL/KOC…" placeholderTextColor={colors.muted} style={{ flex: 1, minHeight: 44, fontSize: 13, color: colors.ink }} /></View>
          <FilterTabs label="Lọc đối tác KOL" value={filter} onChange={value => { setFocusedRequest(undefined); setFilter(value); }} options={[
            { value: "ALL", label: "Tất cả" }, { value: "ACTION", label: `Cần xử lý (${attentionCount})` },
            { value: "APPROVED", label: "Đang hợp tác" }, { value: "PENDING", label: "Chờ phản hồi" },
            { value: "UNREAD", label: "Chưa đọc" },
          ]} />
        </>}
      </View>
      <ErrorNotice
        error={result.error || inbox.error || proposals.error || samples.error || coupons.error || operation.error || (filter === "SAMPLES" && sampleShops.error)}
        retry={refreshPartnerActivity}
      />
      {result.isLoading || (filter === "SAMPLES" && sampleShops.isLoading) ? (
        <Loading />
      ) : (
        <FlatList
          data={partnerRows}
          keyExtractor={row => row.kind === "relationship" ? (shop ? row.item.id : row.item.storeId) : row.conversation.store.id}
          refreshing={result.isRefetching || inbox.isRefetching || proposals.isRefetching}
          onRefresh={refreshPartnerActivity}
          ListEmptyComponent={
            !result.error ? (
              <Empty text={ordered.length ? "Không có đối tác phù hợp với bộ lọc." : shop ? "Chưa có quan hệ hoặc lời mời hợp tác." : "Chưa có hợp tác hoặc tin nhắn với cửa hàng."} />
            ) : undefined
          }
          renderItem={({ item: row }) => {
            if (row.kind === "conversation") {
              const { conversation, time } = row;
              const { store: partner } = conversation;
              const unread = conversation._count?.chatMessages || 0;
              return <Card style={partnerStyles.card}>
                <View style={partnerStyles.identity}>
                  <Avatar uri={partner.logoUrl} name={partner.name} size={44} />
                  <View style={partnerStyles.heading}>
                    <Text style={partnerStyles.name}>{partner.name}</Text>
                    <Text style={partnerStyles.source}>Tin nhắn · {activityDate(time)}</Text>
                  </View>
                  {unread > 0 && <Badge>{unread} tin mới</Badge>}
                </View>
                <Text numberOfLines={2} style={partnerStyles.detailText}>{partnerMessagePreview(conversation, accountId)}</Text>
                <Button title="Công cụ của shop" secondary onPress={() => setActivePartner({ storeId: partner.id, name: partner.name })} />
                <Button title="Nhắn tin" soft onPress={() => navigation.navigate("Chat", { conversation })} />
              </Card>;
            }
            const { item } = row;
            const activity = activities(item);
            if (!shop) return <PartnerCard item={item} activity={activity} busy={operation.busy} onOpen={() => setActivePartner({ storeId: item.storeId, name: item.store?.name })}
              onProposeDeal={() => navigation.navigate("DealEditor", { storeId: item.storeId })} onCoupon={() => setKolCouponPartner(item)}
              onDeal={dealId => navigation.navigate("Deals", { dealId, storeId: item.storeId })}
              onChat={() => void chat(item)} onRespond={accept => void respond(item, accept)} onTerminate={() => setTerminating(item)} />;
            const { waiting, requestPending } = activity;
            return (
              <Card style={partnerStyles.card}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                <Avatar uri={item.collaborator?.avatarUrl} name={item.collaborator?.fullName || item.collaborator?.email || "KOL/KOC"} size={44} />
                <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                <Text numberOfLines={2} style={{ fontSize: 15, lineHeight: 21, fontWeight: "700", color: colors.ink }}>
                  {shop
                    ? item.collaborator?.fullName || item.collaborator?.email
                    : item.store?.name}
                </Text>
                <Text style={partnerStyles.source}>{item.collaborator?.email || "Đối tác tiếp thị"}</Text>
                </View>
                {activity.unread > 0 && <Badge>{activity.unread} tin mới</Badge>}
                </View>
                {!!activity.samples && <Button title={`${activity.samples} hồ sơ mẫu cần xử lý`} soft onPress={() => navigation.navigate("Business", { feature: "samples", storeId: item.storeId, collaboratorId: item.collaboratorId })} />}
                {!!activity.coupons && <Button title={`${activity.coupons} đề xuất mã cần thiết lập`} soft onPress={() => navigation.navigate("Business", { feature: "coupons", storeId: item.storeId, collaboratorId: item.collaboratorId })} />}
                {!!activity.preview && <Text numberOfLines={2} style={{ fontSize: 12, lineHeight: 18, color: activity.unread ? colors.strong : colors.muted, fontWeight: activity.unread ? "600" : "400" }}>{activity.preview}</Text>}
                {waiting.length > 0 && <Pressable accessibilityRole="button" onPress={() => navigation.navigate("Deals", { dealId: waiting.length === 1 ? waiting[0].id : undefined, storeId: item.storeId, collaboratorId: item.collaboratorId })}
                  style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: 10, borderRadius: 10, backgroundColor: colors.soft }}>
                  <Icon name="file-text" size={16} color={colors.strong} /><Text style={{ flex: 1, fontSize: 12, color: colors.strong, fontWeight: "600" }}>{waiting.length} đề nghị Deal cần phản hồi</Text><Icon name="chevron-right" size={16} color={colors.strong} />
                </Pressable>}
                <View style={merchantStyles.state}><Icon name={item.status === "APPROVED" ? "check-circle" : "clock"} size={14} color={colors.strong} /><Text style={partnerStyles.status}>{cooperationLabel(item.status, item.requestedByKol)}</Text><Text style={[partnerStyles.source, { flex: 1, textAlign: "right" }]}>{item.requestedByKol ? "KOC gửi đề nghị" : "Shop gửi lời mời"}</Text></View>
                {!!item.note?.trim() && <Text style={{ fontSize: 12, lineHeight: 18, color: colors.muted }}>{item.note.trim()}</Text>}
                {requestPending && (
                  <>
                  <Badge>Yêu cầu hợp tác mới</Badge>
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
                  </>
                )}
                <View style={quickStyles.row}><View style={{ flex: 1 }}><Button
                  title="Nhắn tin"
                  secondary
                  disabled={operation.busy}
                  onPress={() => void chat(item)}
                /></View>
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
                {item.status === "APPROVED" && <Button title="Chấm dứt hợp tác" secondary disabled={operation.busy} onPress={() => setTerminating(item)} />}
                {item.status === "APPROVED" && <Button title="Cấp hoặc thay mã KOC" secondary onPress={() => setCouponPartner(item)} />}
                <Button title="Hàng mẫu của KOL" secondary onPress={() => navigation.navigate("Business", { feature: "samples", storeId: item.storeId, collaboratorId: item.collaboratorId })} />
                {item.status === "APPROVED" && <Button title="Mã ưu đãi của KOL" secondary onPress={() => navigation.navigate("Business", { feature: "coupons", storeId: item.storeId, collaboratorId: item.collaboratorId })} />}
                {canRequestCooperation(item.status === "UNCONNECTED" ? undefined : item.status) && item.collaborator?.email && <Button title="Mời hợp tác" secondary onPress={() => { setEmail(item.collaborator!.email!); invitation.clearError(); setInviteOpen(true); }} />}
                <Button title="Xem Deal của KOL" secondary onPress={() => navigation.navigate("Deals", { storeId: item.storeId, collaboratorId: item.collaboratorId })} />
              </Card>
            );
          }}
        />
      )}
      {directoryOpen && store && <CreatorDirectorySheet storeId={store.id} close={() => setDirectoryOpen(false)} />}
      {shop && alertsOpen && store && <BottomSheet title="Thông báo KOL" close={() => setAlertsOpen(false)}>
        {merchantAlerts.length === 0 && <Empty text="Không còn thông báo KOL cần xử lý." />}
        {merchantAlerts.map(alert => <Card key={alert.id}>
          <Text style={partnerStyles.name}>{alert.name}</Text>
          {alert.conversation && <>
            <Text numberOfLines={2} style={partnerStyles.detailText}>{partnerMessagePreview(alert.conversation, accountId)}</Text>
            <Button title={`Mở ${alert.unread} tin nhắn chưa đọc`} soft onPress={() => {
              setAlertsOpen(false);
              navigation.navigate("Chat", { conversation: alert.conversation! });
            }} />
          </>}
          {alert.deals.map(deal => <Button key={deal.id} title={`Deal cần phản hồi · ${deal.product?.title || "Xem đề nghị"}`} secondary onPress={() => {
            setAlertsOpen(false);
            navigation.navigate("Deals", { dealId: deal.id, storeId: store.id, collaboratorId: alert.id });
          }} />)}
          {!!alert.samples && <Button title={`${alert.samples} hồ sơ mẫu cần xử lý`} secondary onPress={() => { setAlertsOpen(false); navigation.navigate("Business", { feature: "samples", storeId: store.id, collaboratorId: alert.id }); }} />}
          {!!alert.coupons && <Button title={`${alert.coupons} yêu cầu mã cần thiết lập`} secondary onPress={() => { setAlertsOpen(false); navigation.navigate("Business", { feature: "coupons", storeId: store.id, collaboratorId: alert.id }); }} />}
          {alert.request && <Button title="Xem yêu cầu hợp tác mới" secondary onPress={() => {
            setAlertsOpen(false);
            setSearch(alert.name);
            setFilter("ACTION");
            setFocusedRequest(alert.request!.id);
          }} />}
        </Card>)}
      </BottomSheet>}
      {shop && inviteOpen && <BottomSheet title="Mời đối tác tiếp thị" close={() => { if (!invitation.busy) setInviteOpen(false); }}><Text style={partnerStyles.detailText}>Gửi lời mời cho tài khoản KOL/KOC trên SCANMS. Quan hệ hợp tác bắt đầu sau khi đối tác chấp nhận.</Text><Field label="Email KOL/KOC *" value={email} onChangeText={value => { invitation.clearError(); setEmail(value); }} autoCapitalize="none" keyboardType="email-address" placeholder="Email tài khoản đối tác" editable={!invitation.busy} /><Field label="Nội dung lời mời" value={note} onChangeText={value => { invitation.clearError(); setNote(value); }} maxLength={255} multiline placeholder="Giới thiệu ngắn về kế hoạch hợp tác…" editable={!invitation.busy} /><ErrorNotice error={invitation.error} /><Button title="Gửi lời mời hợp tác" soft loading={invitation.busy} disabled={!store || !email.trim()} onPress={() => void invite()} /></BottomSheet>}
      {shop && (aiOpen || (tool && tool !== dismissedAiEntry)) && store && <AiPartnerPicker key={store.id} storeId={store.id}
        close={() => { setAiOpen(false); setDismissedAiEntry(tool); }} />}
      {discover && <DiscoverPartnerStores relationships={result.data || []} close={() => setDiscover(false)} onRequested={refreshPartnerActivity} />}
      {activePartner && <BottomSheet title={activePartner.name || "Cửa hàng đối tác"} close={() => setActivePartner(null)}>
        <KolShopWorkspace storeId={activePartner.storeId} name={activePartner.name || "Gian hàng"} beforeNavigate={() => setActivePartner(null)}
          relationship={result.data?.find(item => item.storeId === activePartner.storeId)}
          conversation={inbox.data?.find(item => !item.customer && item.store.id === activePartner.storeId && item.collaborator?.id === accountId)}
          deals={proposals.data} onChat={() => {
            const relation = result.data?.find(item => item.storeId === activePartner.storeId);
            const conversation = inbox.data?.find(item => !item.customer && item.store.id === activePartner.storeId && item.collaborator?.id === accountId);
            setActivePartner(null);
            if (conversation) navigation.navigate("Chat", { conversation });
            else if (relation) void chat(relation);
          }} />
        {([
          ["marketing", "Link & QR của shop"], ["coupons", "Mã độc quyền của shop"],
        ] as const).map(([feature, title]) => <Button key={feature} title={title} secondary onPress={() => {
          setActivePartner(null);
          navigation.navigate("Business", { feature, storeId: activePartner.storeId });
        }} />)}
      </BottomSheet>}
      {kolCouponPartner && <CouponProposalSheet stores={[{ id: kolCouponPartner.storeId, name: kolCouponPartner.store?.name || "Gian hàng" }]}
        initialStoreId={kolCouponPartner.storeId} fixedStore loading={false} error={null} retry={refreshPartnerActivity} close={() => setKolCouponPartner(null)} />}
      {terminating && <TerminateCooperationSheet item={terminating} close={() => setTerminating(null)}
        onTerminated={() => { setTerminating(null); void result.refetch(); }} />}
      {couponPartner && <KolCouponTermsSheet storeId={couponPartner.storeId} initialKolId={couponPartner.collaboratorId}
        partners={[{ value: couponPartner.collaboratorId, label: couponPartner.collaborator?.fullName || "KOC" }]}
        close={() => setCouponPartner(null)} />}
    </Screen>
  );
}
const merchantStyles = StyleSheet.create({
  alerts: { flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderWidth: 1, borderColor: colors.brandBorder, borderRadius: 12, backgroundColor: colors.soft },
  searchBox: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.line, borderRadius: 12, backgroundColor: colors.white },
  state: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.line },
});
