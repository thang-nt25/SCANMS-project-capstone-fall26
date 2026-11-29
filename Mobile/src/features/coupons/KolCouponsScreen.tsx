import { PartnerStoreFilter, usePartnerStoreSelection, type PartnerStoreSelection } from "../marketing/PartnerStoreFilter";
import { groupByStore } from "../marketing/store-groups";
import { Text, View } from "react-native";
import { colors } from "../../theme/tokens";
import { useEffect, useState } from "react";
import * as Clipboard from "expo-clipboard";
import { z } from "zod";
import { useSuccessToast } from "../../components/SuccessToast";
import {
  Button,
  Caption,
  Empty,
  ErrorNotice,
  PageControls,
  Screen,
} from "../../components/ui";
import {
  CompactCommandForm,
  QueryState,
  type CommandFormSpec,
  useActor,
  useCommand,
  useResource,
} from "../common/shared";
import { CouponPageSchema } from "./coupon-contracts";
import { CouponProposalSheet } from "./CouponProposalSheet";
import { KolCouponCard } from "./KolCouponCard";
import { FilterTabs } from "../../components/RecordList";
import { money } from "../../types/contracts";

/** KOL manages their own exclusive codes. Retail voucher creation/saving is retired. */
export function KolCouponsScreen({
  onScrollOffset,
  storeSelection,
}: { onScrollOffset?: (offset: number) => void; storeSelection?: PartnerStoreSelection } = {}) {
  const showSuccess = useSuccessToast();
  const { user } = useActor();
  const isKol = user.role === "COLLABORATOR";
  const command = useCommand();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const { value: storeId, onChange: setStoreId } = usePartnerStoreSelection(storeSelection);
  const [proposal, setProposal] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [cancellation, setCancellation] = useState<CommandFormSpec | null>(null);
  const base = "/collaborator/coupons";
  const list = useResource(
    "kol-exclusive-codes",
    `${base}?page=${page}&limit=10${status ? `&status=${status}` : ""}${storeId ? `&storeId=${storeId}` : ""}`,
    CouponPageSchema,
    isKol,
  );
  const eligible = useResource(
    "coupon-stores",
    "/collaborator/coupons/eligible-stores",
    z.array(z.object({ id: z.string(), name: z.string() })),
    isKol,
  );
  useEffect(() => {
    if (!copiedId) return;
    const timer = setTimeout(() => setCopiedId(null), 3000);
    return () => clearTimeout(timer);
  }, [copiedId]);
  if (!isKol) return <Empty text="Mục này dành cho đối tác KOL." />;
  return (
    <Screen scroll onScrollOffset={onScrollOffset}>
      {list.data?.summary && <Caption>
        Doanh số {money(list.data.summary.totalSales)} · Thù lao {money(list.data.summary.totalCommission)}
        {"\n"}{list.data.summary.totalOrders} đơn · {list.data.summary.activeCoupons}/3 mã hoạt động trên tất cả cửa hàng
      </Caption>}
      <PartnerStoreFilter value={storeId} onChange={value => { setStoreId(value); setPage(1); }} />
      <Button
        title="Đề xuất mã độc quyền"
        secondary
        onPress={() => { setProposal(true); void eligible.refetch(); }}
      />
      <FilterTabs label="Trạng thái mã" value={status} onChange={value => { setStatus(value); setPage(1); }} options={[
        { value: "", label: "Tất cả" }, { value: "ACTIVE", label: "Đang chạy" },
        { value: "PENDING_APPROVAL", label: "Chờ Shop" }, { value: "PENDING_ADMIN_APPROVAL", label: "Chờ Manager" },
        { value: "PENDING_BLOCK_APPROVAL", label: "Chờ hủy" }, { value: "PAUSED", label: "Tạm ngưng" },
        { value: "EXPIRED", label: "Hết hạn" }, { value: "BLOCKED", label: "Đã khóa" }, { value: "DELETED", label: "Đã hủy / xóa" },
      ]} />
      <QueryState
        loading={list.isLoading}
        error={list.error}
        retry={() => void list.refetch()}
      />
      <ErrorNotice error={command.error} />
      {!list.isLoading && !list.error && list.data?.data.length === 0 && (
        <Empty />
      )}
      {groupByStore(list.data?.data || [], item => item.store).map(group => <View key={group.id} style={{ gap: 10 }}>
        <Text style={{ fontSize: 14, fontWeight: "700", color: colors.ink }}>{group.name}</Text>
        {group.items.map((item) => (
        <KolCouponCard
          key={item.id}
          coupon={item}
          copied={copiedId === item.id}
          busy={command.busy}
          requestCancellation={["ACTIVE", "PAUSED"].includes(item.status || "") &&
            (!item.expiresAt || Date.parse(item.expiresAt) > Date.now()) ? () => setCancellation({
              title: `Yêu cầu hủy mã ${item.displayCode || item.code || ""}`,
              path: `${base}/${item.id}/request-cancellation`,
              fields: [{ key: "reason", label: "Lý do hủy", multiline: true }],
              schema: z.object({ reason: z.string().trim().min(5).max(255) }),
            }) : undefined}
          copy={() =>
            void command.run(async () => {
              const code = item.code || item.displayCode;
              if (!code) throw new Error("Chưa có mã để sao chép.");
              if (!(await Clipboard.setStringAsync(code)))
                throw new Error("Chưa sao chép được mã. Hãy thử lại.");
              setCopiedId(item.id);
              showSuccess("Sao chép mã thành công");
            })
          }
        />
      ))}</View>)}
      <PageControls
        page={page}
        totalPages={list.data?.meta.totalPages || 1}
        loading={list.isFetching}
        onChange={setPage}
      />
      {cancellation && <CompactCommandForm spec={cancellation} close={() => { setCancellation(null); void list.refetch(); }} />}
      {proposal && (
        <CouponProposalSheet
          stores={eligible.data || []}
          loading={eligible.isLoading}
          error={eligible.error}
          retry={() => void eligible.refetch()}
          close={() => setProposal(false)}
        />
      )}
    </Screen>
  );
}
