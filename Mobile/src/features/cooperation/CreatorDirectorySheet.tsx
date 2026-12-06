import { useState } from "react";
import { Linking, Text, View } from "react-native";
import { z } from "zod";
import { BottomSheet } from "../../components/BottomSheet";
import { Avatar } from "../../components/commerce";
import { Badge, Button, Caption, Card, Empty, Field } from "../../components/ui";
import { Choice, DetailLine, QueryState, useActor, useCommand, useResource } from "../common/shared";
import { SelectField } from "../common/SelectField";
import { useMobileNavigation } from "../../navigation/router";
import { openConversation } from "../../services/scanms";
import { Creator, isNewCreator } from "./creator-directory";
import { colors } from "../../theme/tokens";
import { matchesVietnameseSearch, normalizeVietnameseSearch } from "../../utils/vietnamese-search";

export function CreatorDirectorySheet({ storeId, close }: { storeId: string; close(): void }) {
  const [tab, setTab] = useState("ALL"), [search, setSearch] = useState(""), [tier, setTier] = useState(""), [expanded, setExpanded] = useState<string>();
  const result = useResource("creator-directory", "/chat/search-collaborators", z.array(Creator));
  const command = useCommand(), navigation = useMobileNavigation();
  const { user } = useActor();
  const all = result.data || [], recent = all.filter(row => isNewCreator(row.collaboratorJoinedAt));
  const keyword = normalizeVietnameseSearch(search);
  const rows = (tab === "NEW" ? recent : all).filter(row => (!tier || row.collaboratorProfile?.tier?.name === tier) && matchesVietnameseSearch(keyword, row.fullName, row.email, ...(row.socialChannels || []).map(channel => channel.channelName)))
    .sort((a, b) => (Date.parse(b.collaboratorJoinedAt || "") || 0) - (Date.parse(a.collaboratorJoinedAt || "") || 0));
  const invite = (email: string) => void command.execute("/store-collaborators/invite", "POST", { storeId, email });
  return <BottomSheet title="Khám phá nhà sáng tạo" close={close}>
    <Choice label="Nhà sáng tạo" value={tab} onChange={setTab} options={[{ value: "ALL", label: `Tất cả KOL · ${all.length}` }, { value: "NEW", label: `Mới tham gia · ${recent.length}` }]} />
    <Field label="Tìm nhà sáng tạo" value={search} onChangeText={setSearch} placeholder="Tên, email hoặc kênh…" />
    <SelectField label="Hạng hiện tại" compact value={tier} onChange={setTier} options={[{ value: "", label: "Tất cả hạng" }, ...[...new Set(all.flatMap(row => row.collaboratorProfile?.tier?.name ? [row.collaboratorProfile.tier.name] : []))].map(name => ({ value: name, label: name }))]} />
    <QueryState loading={result.isLoading} error={result.error || command.error} retry={() => void result.refetch()} />
    {!result.isLoading && !result.error && !rows.length && <Empty text={tab === "NEW" ? "Chưa có KOL được duyệt trong 30 ngày gần nhất phù hợp bộ lọc." : "Không có nhà sáng tạo phù hợp."} />}
    {rows.map(row => <Card key={row.id} style={{ marginHorizontal: 0 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><Avatar uri={row.avatarUrl} name={row.fullName} size={44} /><View style={{ flex: 1, gap: 5 }}><Text style={{ color: colors.ink, fontWeight: "700" }}>{row.fullName}</Text><Caption>{row.collaboratorProfile?.kycStatus === "VERIFIED" ? "Đã xác minh" : "Chưa xác minh"}</Caption></View><Badge>{row.collaboratorProfile?.tier?.name || "Chưa có hạng"}</Badge></View>
      <Button title={expanded === row.id ? "Ẩn hồ sơ" : "Xem hồ sơ"} secondary onPress={() => setExpanded(expanded === row.id ? undefined : row.id)} />
      {expanded === row.id && <><Caption>{row.email}</Caption><DetailLine label="Người theo dõi" value={(row.collaboratorProfile?.totalFollowers ?? 0).toLocaleString("vi-VN")} /><DetailLine label="Đơn giới thiệu" value={row.collaboratorProfile?.totalOrdersReferred ?? 0} />
        {row.socialChannels?.map(channel => <Button key={channel.id} title={`${channel.platformName} · ${channel.channelName}`} secondary onPress={() => { if (channel.channelUrl.startsWith("https://")) void Linking.openURL(channel.channelUrl); }} />)}
      </>}
      <View style={{ flexDirection: "row", gap: 8 }}><View style={{ flex: 1 }}><Button title="Mời hợp tác" soft loading={command.busy} onPress={() => invite(row.email)} /></View><View style={{ flex: 1 }}><Button title="Nhắn tin" secondary disabled={command.busy} onPress={() => void command.run(async () => {
        const conversation = await openConversation(user.id, { storeId, collaboratorId: row.id }); close(); navigation.navigate("Chat", { conversation });
      })} /></View></View>
    </Card>)}
  </BottomSheet>;
}
