import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { z } from "zod";
import { FilterTabs } from "../../components/RecordList";
import { Button, Caption, Card, Empty, ErrorNotice, Title } from "../../components/ui";
import { money } from "../../types/contracts";
import { colors } from "../../theme/tokens";
import { amount, QueryState, useResource } from "../common/shared";
import { WalletLedgerRow } from "../wallets/WalletActivity";
import type { kolOverviewRange } from "./kol-overview";
import { makeCsv } from "../../services/csv";
import { sharePrivateFile } from "../../services/exports";
import { useOperation } from "../../hooks/useOperation";

const metrics = [
  { value: "clicks", label: "Lượt nhấp" },
  { value: "orders", label: "Đơn phát sinh" },
  { value: "revenue", label: "Doanh số đã giao" },
  { value: "commission", label: "Thù lao duyệt" },
] as const;
const Series = z.array(z.object({
  label: z.string(), clicks: z.number(), orders: z.number(), revenue: z.number(), commission: z.number(),
  conversionRate: z.number(),
}));
const RecentLedger = z.object({ entries: z.array(z.object({
  id: z.string(), transactionType: z.string(), balanceBucket: z.string().optional(),
  amount, balanceBefore: amount, balanceAfter: amount, createdAt: z.string(),
})) });

export function KolPerformance({ range, periodLabel }: { range: ReturnType<typeof kolOverviewRange>; periodLabel: string }) {
  const [metric, setMetric] = useState<(typeof metrics)[number]["value"]>("clicks");
  const [active, setActive] = useState<number | null>(null);
  const exportOperation = useOperation();
  const query = new URLSearchParams(range);
  const result = useResource("kol-performance-series", `/dashboard/realtime/timeseries?${query}`, Series);
  const points = result.data || [];
  const sum = points.reduce((total, point) => total + point[metric], 0);
  const peak = Math.max(0, ...points.map(point => point[metric]));
  const floor = Math.min(0, ...points.map(point => point[metric]));
  const format = (value: number) => metric === "revenue" || metric === "commission" ? money(value) : value.toLocaleString("vi-VN", { maximumFractionDigits: 1 });
  const selectedPoint = active === null ? undefined : points[active];

  return <Card>
    <Title>Hiệu quả tiếp thị</Title>
    <Caption>{periodLabel}</Caption>
    <FilterTabs label="Chỉ số biểu đồ" value={metric} options={metrics} onChange={value => {
      const option = metrics.find(item => item.value === value);
      if (option) { setMetric(option.value); setActive(null); }
    }} />
    <QueryState loading={result.isLoading} error={result.error} retry={() => void result.refetch()} />
    {result.data?.length === 0 && <Empty text="Chưa có dữ liệu trong kỳ đã chọn." />}
    {!!points.length && <>
      <Caption>Tổng {format(sum)} · Trung bình/ngày {format(sum / points.length)} · Cao nhất {format(peak)}</Caption>
      <ScrollView horizontal showsHorizontalScrollIndicator contentContainerStyle={{ gap: 4 }}>
        {points.map((point, index) => {
          const value = point[metric];
          const span = peak - floor || 1;
          const height = 100 * Math.abs(value) / span;
          const bottom = value >= 0 ? 100 * -floor / span : 100 * (value - floor) / span;
          return <Pressable key={index} accessibilityRole="button" accessibilityLabel={`${point.label}, ${format(value)}`}
            accessibilityState={{ selected: active === index }} onPress={() => setActive(index)}
            style={{ alignItems: "center", minWidth: points.length <= 7 ? 42 : 28, gap: 4 }}>
            <View style={{ height: 100, width: 18 }}>
              <View style={{ position: "absolute", bottom: `${bottom}%`, height: Math.max(1, height), width: "100%", borderRadius: 3,
                backgroundColor: active === index ? colors.strong : colors.brand }} />
            </View>
            <Text style={{ color: colors.muted, fontSize: 9 }}>{point.label}</Text>
          </Pressable>;
        })}
      </ScrollView>
      {selectedPoint && <Caption>{selectedPoint.label} · {format(selectedPoint[metric])}</Caption>}
      <ErrorNotice error={exportOperation.error} />
      <Button title="Xuất báo cáo CSV" secondary loading={exportOperation.busy} disabled={!!result.error}
        onPress={() => void exportOperation.run(() => sharePrivateFile(makeCsv([
          ["Thời gian", "Lượt nhấp", "Số đơn", "Doanh số (VNĐ)", "Thù lao (VNĐ)", "Tỷ lệ chuyển đổi (%)"],
          ...points.map(point => [point.label, point.clicks, point.orders, point.revenue, point.commission, point.conversionRate]),
        ]), `SCANMS-tiep-thi-${range.days}-ngay.csv`, "text/csv"))} />
    </>}
  </Card>;
}

export function RecentKolLedger({ onOpenWallet }: { onOpenWallet(): void }) {
  const ledger = useResource("kol-recent-ledger", "/wallets/me/ledger?page=1&limit=4", RecentLedger);
  return <Card>
    <Title>Giao dịch ví gần đây</Title>
    <QueryState loading={ledger.isLoading} error={ledger.error} retry={() => void ledger.refetch()} />
    {ledger.data?.entries.length === 0 && <Empty text="Chưa có giao dịch thù lao." />}
    {ledger.data?.entries.map(item => <WalletLedgerRow key={item.id} item={item} />)}
    <Button title="Xem tất cả giao dịch" secondary onPress={onOpenWallet} />
  </Card>;
}
