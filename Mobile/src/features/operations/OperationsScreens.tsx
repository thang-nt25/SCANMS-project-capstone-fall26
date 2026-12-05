import {
  ExpandableRecord,
  FilterTabs,
  SearchToolbar,
  InfoLine as DetailLine,
  SectionTitle as Title,
} from "../../components/RecordList";
import { CompactEvidence as Evidence } from "../common/CompactEvidence";
import { useState } from "react";
import { Text } from "react-native";
import { z } from "zod";
import {
  Badge,
  Button,
  Caption,
  Card,
  Empty,
  ErrorNotice,
  Field,
  PageControls,
  Screen,
} from "../../components/ui";
import { money, statusText } from "../../types/contracts";
import { sharePrivateFile } from "../../services/exports";
import { useOperation } from "../../hooks/useOperation";
import { shopDashboardCsv, shopDashboardRange } from "./shop-dashboard-report";
import {
  CompactCommandForm as CommandForm,
  QueryState,
  required,
  useActor,
  useResource,
  type CommandFormSpec,
} from "../common/shared";
const Overview = z.object({
  metrics: z.object({
    totalOrders: z.number(),
    completedOrders: z.number(),
    totalClicks: z.number(),
    grossRevenue: z.number(),
    totalCommission: z.number(),
    conversionRate: z.number(),
  }),
});
export function DashboardScreen() {
  const { user, store } = useActor(),
    [days, setDays] = useState(30);
  const [range, setRange] = useState("30d");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [appliedDates, setAppliedDates] = useState("");
  const report = useOperation();
  const isShop = user.role === "SHOP_MANAGER";
  const period = range === "custom" ? `range=custom&${appliedDates}` : `range=${range}`;
  const scope = store ? `&storeId=${store.id}` : "";
  const result = useResource(
    "dashboard",
    `/dashboard/realtime/overview?${isShop ? period : `days=${days}`}${isShop ? scope : ""}`,
    Overview,
    !isShop || (Boolean(store) && (range !== "custom" || Boolean(appliedDates))),
  );
  const series = useResource(
    "shop-dashboard-series",
    `/dashboard/realtime/timeseries?${period}${scope}`,
    z.array(z.object({ label: z.string(), date: z.string().optional(), clicks: z.number(), orders: z.number(), revenue: z.number(), commission: z.number(), conversionRate: z.number() })),
    isShop && Boolean(store) && (range !== "custom" || Boolean(appliedDates)),
  );
  const applyDates = () => void report.run(async () => {
    setAppliedDates(shopDashboardRange(startDate, endDate));
    setRange("custom");
  });
  const exportCsv = () => void report.run(async () => {
    if (!series.data?.length) throw new Error("Chưa có dữ liệu để xuất báo cáo.");
    const csv = shopDashboardCsv(series.data);
    await sharePrivateFile(csv, `SCANMS_Shop_Analytics_${range}_${new Date().toISOString().slice(0, 10)}.csv`, "text/csv");
  });
  return (
    <Screen scroll>
      <Title>{user.role === "COLLABORATOR" ? "Hiệu quả tiếp thị" : "Tổng quan hoạt động"}</Title>
      {isShop ? <>
        <FilterTabs label="Khoảng thời gian" value={range} onChange={setRange} options={[{ value: "7d", label: "7 ngày" }, { value: "30d", label: "30 ngày" }, { value: "this_month", label: "Tháng này" }, { value: "custom", label: "Tùy chọn" }]} />
        {range === "custom" && <><Field label="Từ ngày (YYYY-MM-DD)" value={startDate} onChangeText={setStartDate} keyboardType="numbers-and-punctuation" /><Field label="Đến ngày (YYYY-MM-DD)" value={endDate} onChangeText={setEndDate} keyboardType="numbers-and-punctuation" /><Button title="Áp dụng ngày" secondary onPress={applyDates} /></>}
        <Button title="Xuất báo cáo CSV" secondary disabled={!series.data?.length} loading={report.busy} onPress={exportCsv} />
        <ErrorNotice error={report.error} />
      </> : <FilterTabs label="Bộ lọc" value={String(days)} onChange={(value) => setDays(Number(value))} options={[7, 30, 90].map(value => ({ value: String(value), label: `${value} ngày` }))} />}
      <QueryState
        loading={result.isLoading}
        error={result.error}
        retry={() => void result.refetch()}
      />
      {isShop && !store && <Empty text="Chọn gian hàng được phân công để xem thống kê." />}
      {result.data && (
        <>
          <Card>
            {user.role === "COLLABORATOR" && (
              <DetailLine label="Đơn giao thành công" value={result.data.metrics.completedOrders} />
            )}
            <DetailLine
              label="Tổng đơn"
              value={result.data.metrics.totalOrders}
            />
            <DetailLine
              label={user.role === "COLLABORATOR" ? `Doanh số tiếp thị · ${days} ngày` : "Doanh thu"}
              value={money(result.data.metrics.grossRevenue)}
            />
          </Card>
          {isShop && <Card><DetailLine label="Doanh thu sau thù lao" value={money(Math.max(0, result.data.metrics.grossRevenue - result.data.metrics.totalCommission))} /><DetailLine label="Đơn giao thành công" value={result.data.metrics.completedOrders} /></Card>}
          <Card>
            <DetailLine
              label="Hoa hồng"
              value={money(result.data.metrics.totalCommission)}
            />
            <DetailLine
              label="Lượt nhấp"
              value={result.data.metrics.totalClicks}
            />
            <DetailLine
              label="Chuyển đổi"
              value={`${result.data.metrics.conversionRate}%`}
            />
          </Card>
          <Caption>
            Thống kê trong kỳ đã chọn theo phạm vi tài khoản và gian hàng.
          </Caption>
        </>
      )}
      {isShop && store && <><Title>Diễn biến doanh thu</Title><QueryState loading={series.isLoading} error={series.error} retry={() => void series.refetch()} />{!series.isLoading && !series.error && series.data?.length === 0 && <Empty text="Chưa có số liệu trong khoảng thời gian này." />}{series.data?.slice(-10).map((point, index) => <Card key={`${point.date || point.label}-${index}`}><DetailLine label={point.label} value={money(point.revenue)} /><DetailLine label="Đơn / click" value={`${point.orders} / ${point.clicks}`} /><DetailLine label="Thù lao KOL" value={money(point.commission)} /></Card>)}</>}
    </Screen>
  );
}
const Review = z.object({
  id: z.string(),
  customerName: z.string().nullish(),
  rating: z.number(),
  comment: z.string().nullish(),
  images: z.array(z.string()).optional(),
  status: z.string().optional(),
  isApproved: z.boolean(),
  product: z.object({ title: z.string() }),
  reply: z.object({ comment: z.string() }).nullish(),
  reports: z
    .array(
      z.object({
        id: z.string(),
        reason: z.string(),
        details: z.string(),
        resolved: z.boolean(),
      }),
    )
    .optional(),
});
export function ReviewsScreen() {
  const { reviewer } = useActor(),
    [form, setForm] = useState<CommandFormSpec | null>(null);
  const result = useResource(
    "reviews",
    "/products/reviews/moderation",
    z.array(Review),
  );
  return (
    <Screen scroll compact>
      <QueryState
        loading={result.isLoading}
        error={result.error}
        retry={() => void result.refetch()}
      />
      {result.data?.length === 0 && <Empty />}
      {result.data?.map((item) => (
        <ExpandableRecord
          key={item.id}
          title={item.product.title}
          subtitle={`${item.customerName || "Khách hàng"} · ${item.rating} ★`}
          badge={statusText(
            item.status || (item.isApproved ? "APPROVED" : "PENDING"),
          )}
          icon="star"
        >
          <Caption>
            {item.customerName} · {item.rating} ★
          </Caption>
          <Badge>
            {statusText(
              item.status || (item.isApproved ? "APPROVED" : "PENDING"),
            )}
          </Badge>
          <Text>{item.comment}</Text>
          <Evidence urls={item.images || []} />
          {item.reply && <Text>Shop: {item.reply.comment}</Text>}
          {reviewer ? (
            <Button
              title="Kiểm duyệt đánh giá"
              onPress={() =>
                setForm({
                  title: "Kiểm duyệt đánh giá",
                  path: `/products/reviews/${item.id}/moderation`,
                  fields: [
                    {
                      key: "status",
                      label: "Trạng thái",
                      options: ["APPROVED", "REJECTED", "HIDDEN"].map(
                        (value) => ({ value, label: statusText(value) }),
                      ),
                    },
                    {
                      key: "reason",
                      label: "Lý do (ít nhất 10 ký tự)",
                      multiline: true,
                    },
                  ],
                  schema: z.object({
                    status: z.enum(["APPROVED", "REJECTED", "HIDDEN"]),
                    reason: required.min(10).max(500),
                  }),
                })
              }
            />
          ) : (
            <>
              <Button
                title="Trả lời đánh giá"
                secondary
                onPress={() =>
                  setForm({
                    title: "Phản hồi của Shop",
                    path: `/products/reviews/${item.id}/reply`,
                    method: "POST",
                    fields: [
                      { key: "comment", label: "Phản hồi", multiline: true },
                    ],
                    schema: z.object({ comment: required.min(3).max(1000) }),
                  })
                }
              />
              <Button
                title="Báo cáo đánh giá"
                secondary
                onPress={() =>
                  setForm({
                    title: "Báo cáo đánh giá",
                    path: `/products/reviews/${item.id}/report`,
                    method: "POST",
                    fields: [
                      {
                        key: "reason",
                        label: "Lý do",
                        options: [
                          "ABUSE",
                          "PERSONAL_DATA",
                          "SPAM",
                          "FAKE",
                          "UNRELATED",
                          "OTHER",
                        ].map((value) => ({
                          value,
                          label: (
                            {
                              ABUSE: "Lạm dụng",
                              PERSONAL_DATA: "Lộ thông tin cá nhân",
                              SPAM: "Spam",
                              FAKE: "Giả mạo",
                              UNRELATED: "Không liên quan",
                              OTHER: "Khác",
                            } as Record<string, string>
                          )[value],
                        })),
                      },
                      { key: "details", label: "Chi tiết", multiline: true },
                    ],
                    schema: z.object({
                      reason: z.enum([
                        "ABUSE",
                        "PERSONAL_DATA",
                        "SPAM",
                        "FAKE",
                        "UNRELATED",
                        "OTHER",
                      ]),
                      details: required.min(10).max(2000),
                    }),
                  })
                }
              />
            </>
          )}
          {item.reports
            ?.filter((report) => !report.resolved)
            .map((report) => (
              <Caption key={report.id}>
                Báo cáo: {report.reason} · {report.details}
              </Caption>
            ))}
          {reviewer && item.reports?.some((report) => !report.resolved) && (
            <Button
              title="Giải quyết báo cáo"
              secondary
              onPress={() =>
                setForm({
                  title: "Giải quyết báo cáo",
                  path: `/products/reviews/${item.id}/resolve`,
                  method: "POST",
                  fields: [
                    {
                      key: "decision",
                      label: "Quyết định",
                      options: [
                        { value: "KEEP", label: "Giữ đánh giá" },
                        { value: "HIDE", label: "Ẩn đánh giá" },
                      ],
                    },
                    { key: "reason", label: "Căn cứ", multiline: true },
                  ],
                  schema: z.object({
                    decision: z.enum(["KEEP", "HIDE"]),
                    reason: required.min(10).max(2000),
                  }),
                })
              }
            />
          )}
        </ExpandableRecord>
      ))}
      {form && <CommandForm spec={form} close={() => setForm(null)} />}
    </Screen>
  );
}
const Audit = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      actionNameVi: z.string(),
      severity: z.string(),
      createdAt: z.string(),
      actor: z.object({ name: z.string() }).nullish(),
      description: z.string(),
    }),
  ),
  pagination: z.object({ totalPages: z.number() }),
});
export function AuditScreen() {
  const [page, setPage] = useState(1),
    [search, setSearch] = useState(""),
    [keyword, setKeyword] = useState("");
  const result = useResource(
    "audit",
    `/audit-logs?page=${page}&limit=20${keyword ? `&keyword=${encodeURIComponent(keyword.slice(0, 200))}` : ""}`,
    Audit,
  );
  return (
    <Screen scroll compact>
      <SearchToolbar
        value={search}
        onChange={setSearch}
        placeholder="Tìm nhật ký…"
        onSubmit={() => {
          setKeyword(search.trim());
          setPage(1);
        }}
      />
      <QueryState
        loading={result.isLoading}
        error={result.error}
        retry={() => void result.refetch()}
      />
      {result.data?.items.length === 0 && <Empty />}
      {result.data?.items.map((item) => (
        <ExpandableRecord
          key={item.id}
          title={item.actionNameVi}
          subtitle={`${item.actor?.name || "Hệ thống"} · ${new Date(item.createdAt).toLocaleString("vi-VN")}`}
          badge={item.severity}
          icon="file-text"
        >
          <Badge>{item.severity}</Badge>
          <Text>{item.description}</Text>
          <Caption>
            {item.actor?.name} ·{" "}
            {new Date(item.createdAt).toLocaleString("vi-VN")}
          </Caption>
        </ExpandableRecord>
      ))}
      <PageControls
        page={page}
        totalPages={result.data?.pagination.totalPages || 1}
        loading={result.isFetching}
        onChange={setPage}
      />
    </Screen>
  );
}
export { SocialProfileScreen as SocialScreen } from "../account/SocialProfileScreen";
