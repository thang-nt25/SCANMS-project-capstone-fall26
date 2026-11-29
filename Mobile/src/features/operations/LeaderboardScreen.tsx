import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { z } from "zod";
import { Avatar, Icon } from "../../components/commerce";
import { BottomSheet } from "../../components/BottomSheet";
import { Caption, Card, Empty, Screen, Title } from "../../components/ui";
import { colors } from "../../theme/tokens";
import { money } from "../../types/contracts";
import { SelectField } from "../common/SelectField";
import { QueryState, useActor, useResource } from "../common/shared";

const metrics = {
  REVENUE: "Doanh số",
  ORDERS: "Số đơn",
  CONVERSION_RATE: "Tỷ lệ chuyển đổi",
  COMMISSION: "Thù lao",
};
type Metric = keyof typeof metrics;
const periods = [
  { value: "this_month", label: "Tháng này" },
  { value: "last_month", label: "Tháng trước" },
  { value: "this_quarter", label: "Quý này" },
  { value: "all_time", label: "Toàn thời gian" },
];
const Entry = z.object({
  rank: z.number(),
  rankDelta: z.number(),
  collaboratorId: z.string(),
  fullName: z.string(),
  avatarUrl: z.string().nullish(),
  tierName: z.string(),
  primaryChannelHandle: z.string().nullish(),
  grossRevenue: z.number(),
  totalOrders: z.number(),
  totalClicks: z.number(),
  conversionRate: z.number(),
  totalCommission: z.number(),
  isCurrentUser: z.boolean(),
});
type Entry = z.infer<typeof Entry>;
const Ranking = z.object({
  periodLabel: z.string(),
  totalParticipants: z.number(),
  podium: z.object({
    rank1: Entry.nullable(),
    rank2: Entry.nullable(),
    rank3: Entry.nullable(),
  }),
  rankings: z.array(Entry),
  myRankStatus: z
    .object({ myRank: z.number().nullable(), rankDelta: z.number() })
    .nullish(),
});
const Store = z.object({ id: z.string(), name: z.string() });
const Stores = z.union([
  z.array(Store),
  z.object({ items: z.array(Store) }).transform((value) => value.items),
]);
const Profile = z.object({
  fullName: z.string(),
  avatarUrl: z.string().nullish(),
  tierName: z.string(),
  bio: z.string().nullish(),
  lifetimeStats: z.object({
    totalOrders: z.number(),
    totalRevenue: z.number(),
    totalCommission: z.number(),
    totalSamplesReceived: z.number(),
  }),
  socialChannels: z.array(
    z.object({
      platform: z.string(),
      channelName: z.string().nullish(),
      followerCount: z.number(),
    }),
  ),
  topProducts: z.array(
    z.object({
      productId: z.string(),
      title: z.string(),
      quantitySold: z.number(),
    }),
  ),
});

function metricValue(row: Entry, metric: Metric) {
  switch (metric) {
    case "REVENUE":
      return money(row.grossRevenue);
    case "ORDERS":
      return `${row.totalOrders.toLocaleString("vi-VN")} đơn`;
    case "COMMISSION":
      return money(row.totalCommission);
    case "CONVERSION_RATE":
      return row.totalClicks
        ? `${row.conversionRate.toLocaleString("vi-VN")}%`
        : "—";
  }
}

export function LeaderboardScreen() {
  const { user, store } = useActor();
  const operations =
    user.role === "SYSTEM_ADMIN" || user.role === "SYSTEM_MANAGER";
  const merchant = user.role === "SHOP_MANAGER";
  const [metric, setMetric] = useState<Metric>("REVENUE");
  const [period, setPeriod] = useState("this_month");
  const [storeId, setStoreId] = useState("");
  const [selected, setSelected] = useState<Entry | null>(null);
  const stores = useResource(
    "leaderboard-stores",
    "/stores/marketplace",
    Stores,
    operations,
  );
  const filters = new URLSearchParams({
    metric,
    timeRange: period,
    limit: "10",
    scope: storeId ? "STORE" : "GLOBAL",
  });
  if (storeId) filters.set("storeId", storeId);
  const result = useResource(
    "leaderboard",
    `/leaderboard?${filters.toString()}`,
    Ranking,
  );
  const data = result.data;
  const podium = data
    ? [data.podium.rank1, data.podium.rank2, data.podium.rank3].filter(
        (row) => row !== null,
      )
    : [];
  const options = operations
    ? (stores.data ?? [])
    : merchant && store
      ? [store]
      : [];

  return (
    <Screen scroll>
      <View style={styles.filters}>
        <View style={styles.filter}>
          <SelectField
            label="Tiêu chí"
            compact
            value={metric}
            options={Object.entries(metrics).map(([value, label]) => ({
              value,
              label,
            }))}
            onChange={(value) => setMetric(value as Metric)}
          />
        </View>
        <View style={styles.filter}>
          <SelectField
            label="Kỳ xếp hạng"
            compact
            value={period}
            options={periods}
            onChange={setPeriod}
          />
        </View>
      </View>
      {(merchant || operations) && (
        <SelectField
          label="Phạm vi"
          compact
          value={storeId}
          options={[
            { value: "", label: "Toàn hệ thống" },
            ...options.map((row) => ({ value: row.id, label: row.name })),
          ]}
          onChange={setStoreId}
        />
      )}
      {operations && (
        <QueryState
          loading={stores.isLoading}
          error={stores.error}
          retry={() => void stores.refetch()}
        />
      )}
      <QueryState
        loading={result.isLoading}
        error={result.error}
        retry={() => void result.refetch()}
      />
      {data && (
        <>
          <View style={styles.heading}>
            <Title>{data.periodLabel}</Title>
            <Caption>
              {data.totalParticipants.toLocaleString("vi-VN")} nhà sáng tạo
            </Caption>
          </View>
          {user.role === "COLLABORATOR" &&
            data.myRankStatus?.myRank != null && (
              <View style={styles.mine}>
                <Icon name="award" size={19} color={colors.strong} />
                <Text style={styles.name}>
                  Hạng của bạn · #{data.myRankStatus.myRank}
                </Text>
              </View>
            )}
          {podium.length === 0 && (
            <Empty text="Chưa có dữ liệu xếp hạng trong kỳ này." />
          )}
          {podium.length > 0 && (
            <View style={styles.list}>
              {[...podium, ...data.rankings].map((row, index) => (
                <Pressable
                  key={row.collaboratorId}
                  accessibilityRole="button"
                  onPress={() => setSelected(row)}
                  style={[
                    styles.row,
                    index > 0 && styles.divider,
                    (index === 0 || row.isCurrentUser) && styles.highlight,
                  ]}
                >
                  <Text style={styles.rank}>{row.rank}</Text>
                  <Avatar uri={row.avatarUrl} name={row.fullName} size={36} />
                  <View style={styles.identity}>
                    <Text numberOfLines={2} style={styles.name}>
                      {row.fullName}
                    </Text>
                    <Caption>
                      {row.tierName}
                      {row.isCurrentUser ? " · Bạn" : ""}
                    </Caption>
                    {row.primaryChannelHandle && (
                      <Text numberOfLines={1} style={styles.handle}>
                        {row.primaryChannelHandle}
                      </Text>
                    )}
                  </View>
                  <View style={styles.metric}>
                    <Text style={styles.value}>{metricValue(row, metric)}</Text>
                    {!!row.rankDelta && (
                      <Caption>
                        {row.rankDelta > 0
                          ? `↑ ${row.rankDelta}`
                          : `↓ ${-row.rankDelta}`}
                      </Caption>
                    )}
                  </View>
                  <Icon name="chevron-right" size={14} color={colors.muted} />
                </Pressable>
              ))}
            </View>
          )}
        </>
      )}
      {selected && (
        <CreatorDetail
          key={selected.collaboratorId}
          entry={selected}
          close={() => setSelected(null)}
        />
      )}
    </Screen>
  );
}

function CreatorDetail({ entry, close }: { entry: Entry; close(): void }) {
  const creator = useResource(
    "leaderboard-creator",
    `/leaderboard/creator/${encodeURIComponent(entry.collaboratorId)}`,
    Profile,
  );
  const profile = creator.data;
  return (
    <BottomSheet title={entry.fullName} close={close}>
      <View style={styles.filters}>
        <Avatar
          uri={profile?.avatarUrl ?? entry.avatarUrl}
          name={entry.fullName}
          size={44}
        />
        <Caption>{entry.tierName}</Caption>
      </View>
      <QueryState
        loading={creator.isLoading}
        error={creator.error}
        retry={() => void creator.refetch()}
      />
      {profile && (
        <>
          {profile.bio && <Caption>{profile.bio}</Caption>}
          <Card style={{ marginHorizontal: 0, marginVertical: 0 }}>
            <Title>Thành tích</Title>
            <Caption>
              Doanh số · {money(profile.lifetimeStats.totalRevenue)}
            </Caption>
            <Caption>
              Đơn hàng ·{" "}
              {profile.lifetimeStats.totalOrders.toLocaleString("vi-VN")}
            </Caption>
            <Caption>
              Thù lao · {money(profile.lifetimeStats.totalCommission)}
            </Caption>
            <Caption>
              Mẫu đã duyệt · {profile.lifetimeStats.totalSamplesReceived}
            </Caption>
          </Card>
          {profile.socialChannels.length > 0 && (
            <Card style={{ marginHorizontal: 0, marginVertical: 0 }}>
              <Title>Kênh truyền thông</Title>
              {profile.socialChannels.map((row, index) => (
                <Caption key={`${row.platform}:${index}`}>
                  {row.platform}
                  {row.channelName ? ` · ${row.channelName}` : ""} ·{" "}
                  {row.followerCount.toLocaleString("vi-VN")} người theo dõi
                </Caption>
              ))}
            </Card>
          )}
          {profile.topProducts.length > 0 && (
            <Card style={{ marginHorizontal: 0, marginVertical: 0 }}>
              <Title>Sản phẩm nổi bật</Title>
              {profile.topProducts.map((row, index) => (
                <Caption key={`${row.productId}:${index}`}>
                  {row.title} · {row.quantitySold} đã bán
                </Caption>
              ))}
            </Card>
          )}
        </>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  filters: { flexDirection: "row", alignItems: "center", gap: 8 },
  filter: { flex: 1, minWidth: 0 },
  heading: { gap: 2, marginTop: 4 },
  mine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 12,
    padding: 12,
    backgroundColor: colors.soft,
  },
  list: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.white,
    overflow: "hidden",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingVertical: 12,
    paddingHorizontal: 9,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
  },
  highlight: { backgroundColor: colors.soft },
  identity: { flex: 1, minWidth: 0, gap: 2 },
  rank: {
    width: 22,
    textAlign: "center",
    color: colors.strong,
    fontSize: 14,
    fontWeight: "700",
  },
  name: { color: colors.ink, fontSize: 14, fontWeight: "700" },
  handle: { color: colors.muted, fontSize: 11 },
  metric: { alignItems: "flex-end", maxWidth: "32%" },
  value: {
    color: colors.ink,
    fontWeight: "700",
    textAlign: "right",
    fontVariant: ["tabular-nums"],
  },
});
