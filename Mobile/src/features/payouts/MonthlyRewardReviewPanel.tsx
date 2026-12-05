import { useState } from "react";
import { z } from "zod";
import { Button, Caption, Empty, Field, Title } from "../../components/ui";
import { ExpandableRecord, FilterTabs, InfoLine } from "../../components/RecordList";
import { money, statusText } from "../../types/contracts";
import { matchesVietnameseSearch, normalizeVietnameseSearch } from "../../utils/vietnamese-search";
import { CompactCommandForm, QueryState, amount, useResource, type CommandFormSpec } from "../common/shared";

const ReviewQueue = z.object({
  policies: z.array(z.object({
    id: z.string(),
    name: z.string(),
    storeName: z.string().nullish(),
    status: z.string(),
    targetRevenue: amount,
    rewardAmount: amount,
    reviewNote: z.string().nullish(),
    members: z.array(z.object({
      name: z.string(),
      validRevenue: amount.nullish(),
      eligible: z.boolean(),
      error: z.string().nullish(),
      grant: z.object({
        id: z.string(),
        status: z.string(),
        amount,
        reviewNote: z.string().nullish(),
      }).nullish(),
    })),
  })),
});

export function MonthlyRewardReviewPanel({ month }: { month: string }) {
  const [search, setSearch] = useState("");
  const [queue, setQueue] = useState("pending");
  const [form, setForm] = useState<CommandFormSpec | null>(null);
  const result = useResource("monthly-reward-review", `/monthly-rewards?month=${encodeURIComponent(month)}`, ReviewQueue);
  const keyword = normalizeVietnameseSearch(search);
  const rows = result.data?.policies.filter(policy =>
    (queue === "all" || policy.status === "PENDING" || policy.members.some(member => member.grant?.status === "PENDING")) &&
    matchesVietnameseSearch(keyword, policy.storeName, policy.name, ...policy.members.map(member => member.name)),
  ) ?? [];

  const review = (kind: "policies" | "grants", id: string, name: string, canApprove = true) => {
    setForm({
      title: name,
      path: `/monthly-rewards/${kind}/${id}/review`,
      method: "POST",
      fields: [
        { key: "decision", label: "Quyết định", options: [
          ...(canApprove ? [{ value: "APPROVED", label: kind === "grants" ? "Duyệt và cộng ví" : "Duyệt chính sách" }] : []),
          { value: "REJECTED", label: "Từ chối" },
        ] },
        { key: "note", label: "Ghi chú (bắt buộc khi từ chối)", multiline: true, maxLength: 500 },
      ],
      schema: z.object({
        decision: z.enum(["APPROVED", "REJECTED"], { error: "Chọn quyết định xét duyệt." }),
        note: z.string().trim().max(500),
      }).refine(value => value.decision !== "REJECTED" || value.note.length > 0, {
        path: ["note"], message: "Nhập lý do từ chối.",
      }).transform(value => ({ ...value, note: value.note || undefined })),
    });
  };

  return <>
    <Title>Duyệt thưởng doanh số tháng</Title>
    <Field label="Tìm chính sách thưởng" placeholder="Tên cửa hàng, chính sách hoặc KOL…"
      value={search} onChangeText={setSearch} returnKeyType="search" />
    <FilterTabs label="Trạng thái thưởng" value={queue} onChange={setQueue} options={[
      { value: "pending", label: "Chờ duyệt" },
      { value: "all", label: "Tất cả" },
    ]} />
    <QueryState loading={result.isLoading} error={result.error} retry={() => void result.refetch()} />
    {result.isSuccess && !rows.length && <Empty text={keyword ? "Không tìm thấy hồ sơ phù hợp." : "Kỳ này chưa có hồ sơ trong bộ lọc."} />}
    {rows.map(policy => <ExpandableRecord key={policy.id} title={policy.name} subtitle={policy.storeName ?? undefined}
      badge={statusText(policy.status)} icon="award">
      <InfoLine label="Doanh số mục tiêu" value={money(policy.targetRevenue)} />
      <InfoLine label="Mức thưởng" value={money(policy.rewardAmount)} />
      {!!policy.reviewNote && <Caption>{policy.reviewNote}</Caption>}
      {policy.status === "PENDING" && (
        <Button title="Xét duyệt chính sách" onPress={() => review("policies", policy.id, policy.name)} />
      )}
      {[...policy.members].sort((a, b) => Number(b.grant?.status === "PAID" || b.grant?.status === "APPROVED") - Number(a.grant?.status === "PAID" || a.grant?.status === "APPROVED") || Number(b.eligible) - Number(a.eligible) || Number(b.validRevenue || 0) - Number(a.validRevenue || 0)).map(member => {
        const grant = member.grant;
        if (!grant || (queue === "pending" && grant.status !== "PENDING")) return null;
        return <ExpandableRecord key={grant.id} title={member.name} subtitle={money(grant.amount)} badge={statusText(grant.status)} icon="user">
          <InfoLine label="Doanh số đã đối soát" value={member.validRevenue == null ? "—" : money(member.validRevenue)} />
          {!!member.error && <Caption>{member.error}</Caption>}
          {!!grant.reviewNote && <Caption>{grant.reviewNote}</Caption>}
          {grant.status === "PENDING" && (
            <Button title="Xét duyệt khoản thưởng" onPress={() => review("grants", grant.id, member.name, member.eligible && !member.error)} />
          )}
        </ExpandableRecord>;
      })}
    </ExpandableRecord>)}
    {form && <CompactCommandForm spec={form} close={() => setForm(null)} />}
  </>;
}
