import { KolCouponsScreen } from "./KolCouponsScreen";
import type { PartnerStoreSelection } from "../marketing/PartnerStoreFilter";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Text } from "react-native";
import * as Clipboard from "expo-clipboard";
import { z } from "zod";
import {
  Button,
  Caption,
  Empty,
  ErrorNotice,
  PageControls,
  Screen,
} from "../../components/ui";
import { money } from "../../types/contracts";
import { colors } from "../../theme/tokens";
import { cooperations } from "../../services/scanms";
import { KolCouponTermsSheet } from "./KolCouponTermsSheet";
import { CouponOversightSheet } from "./CouponOversightSheet";
import {
  CompactCommandForm as CommandForm,
  confirmAction,
  QueryState,
  required,
  useActor,
  useCommand,
  useResource,
  type CommandFormSpec,
} from "../common/shared";
import { ExpandableRecord, FilterTabs } from "../../components/RecordList";
import { IconButton } from "../../components/commerce";
import { couponActions, couponStatusText as statusText } from "./coupon-policy";
import {
  CouponPageSchema,
  type Coupon,
} from "./coupon-contracts";

const filters = [
  { value: "", label: "Tất cả" },
  { value: "PENDING_APPROVAL", label: "Chờ duyệt" },
  { value: "PENDING_ADMIN_APPROVAL", label: "Chờ System Manager" },
  { value: "PENDING_BLOCK_APPROVAL", label: "Chờ duyệt hủy" },
  { value: "ACTIVE", label: "Đang dùng" },
  { value: "PAUSED", label: "Tạm dừng" },
  { value: "BLOCKED", label: "Đã khóa" },
  { value: "REJECTED", label: "Từ chối" },
  { value: "EXPIRED", label: "Hết hạn" },
];

function discountLabel(item: Coupon): string {
  if (item.discountValue == null) return "Ưu đãi KOL";
  return item.discountType === "PERCENTAGE"
    ? `Giảm ${item.discountValue}%`
    : `Giảm ${money(item.discountValue)}`;
}
function minimumLabel(item: Coupon): string {
  if (item.minimumOrderAmount == null) return "Xem điều kiện áp dụng";
  return Number(item.minimumOrderAmount) > 0
    ? `Đơn từ ${money(item.minimumOrderAmount)}`
    : "Không yêu cầu đơn tối thiểu";
}
export function CouponsScreen({ onScrollOffset, storeSelection, storeId, initialStoreId, collaboratorId }: {
  onScrollOffset?: (offset: number) => void;
  storeSelection?: PartnerStoreSelection;
  storeId?: string;
  initialStoreId?: string;
  collaboratorId?: string;
} = {}) {
  const { user } = useActor();
  return user.role === "COLLABORATOR"
    ? <KolCouponsScreen onScrollOffset={onScrollOffset} storeSelection={storeSelection} initialStoreId={initialStoreId || storeId} />
    : <CouponManagementScreen collaboratorId={collaboratorId} />;
}
function CouponManagementScreen({ collaboratorId }: { collaboratorId?: string }) {
  const { user, store, reviewer } = useActor();
  const customer = user.role === "CUSTOMER";
  const command = useCommand();
  const [page, setPage] = useState(1),
    [status, setStatus] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [form, setForm] = useState<CommandFormSpec | null>(null);
  const [issue, setIssue] = useState(false);
  const [review, setReview] = useState<Coupon | null>(null);
  const [oversight, setOversight] = useState<Coupon | null>(null);
  const [policy, setPolicy] = useState<Coupon | null>(null);
  const partners = useQuery({
    queryKey: [user.id, "cooperation", store?.id],
    queryFn: ({ signal }) => cooperations(user.role, store?.id, signal),
    enabled: user.role === "SHOP_MANAGER" && !!store?.id,
  });
  const approvedPartners = (partners.data ?? []).filter(item => item.status === "APPROVED").map(item => ({
    value: item.collaboratorId, label: item.collaborator?.fullName || item.collaborator?.email || "KOC",
  }));
  const base = reviewer
    ? "/admin/coupons"
    : `/stores/${store?.id}/coupons`;
  const list = useResource(
    "kol-coupon-management-v2",
    `${base}?page=${page}&limit=10${status ? `&status=${status}` : ""}${collaboratorId ? `&collaboratorId=${encodeURIComponent(collaboratorId)}` : ""}`,
    CouponPageSchema,
    !customer && (user.role !== "SHOP_MANAGER" || Boolean(store)),
  );
  const rows = customer ? undefined : list.data?.data;
  const reasonForm = (path: string, title: string, method = "PATCH") =>
    setForm({
      title,
      path,
      method,
      fields: [{ key: "reason", label: "Lý do", multiline: true }],
      schema: z.object({ reason: required.min(5).max(255) }),
    });
  return (
    <Screen scroll compact>
      <Caption>
        {customer
          ? "Nhập mã bạn nhận từ KOL hoặc KOC khi thanh toán."
          : "Bấm mã để xem điều kiện và quản lý."}
      </Caption>
      {user.role === "SHOP_MANAGER" && !store && (
        <Empty text="Chọn gian hàng được phân công trong tab Tôi trước khi xử lý mã KOL." />
      )}
      {user.role === "SHOP_MANAGER" && store && <>
        <ErrorNotice error={partners.error} retry={() => void partners.refetch()} />
        <Button title="Phát hành mã cho KOC" disabled={partners.isLoading || !!partners.error} onPress={() => setIssue(true)} />
      </>}
      {!customer && (
        <FilterTabs
          label="Trạng thái mã"
          value={status}
          options={filters}
          onChange={(value) => {
            setStatus(value);
            setPage(1);
          }}
        />
      )}
      <QueryState loading={!customer && list.isLoading} error={list.error} retry={() => void list.refetch()} />
      <ErrorNotice error={command.error} />
      {rows?.length === 0 && (
        <Empty text="Chưa có mã KOL trong danh sách này." />
      )}
      {rows?.map((item) => {
        const actions = couponActions(user.role, item.status);
        return (
          <ExpandableRecord
            key={item.id}
            title={item.displayCode || item.code || "Mã ưu đãi KOL"}
            subtitle={item.store?.name}
            meta={`${discountLabel(item)} · ${minimumLabel(item)}`}
            badge={
              copied === item.id
                ? "Đã sao chép"
                : item.status
                  ? statusText(item.status)
                  : "Đang khả dụng"
            }
            icon="gift"
            disabled={command.busy}
            accessory={
              <IconButton
                name={copied === item.id ? "check" : "copy"}
                label="Sao chép mã KOL"
                disabled={command.busy || (!item.displayCode && !item.code)}
                onPress={() =>
                  void command.run(async () => {
                    await Clipboard.setStringAsync(
                      item.displayCode || item.code || "",
                    );
                    setCopied(item.id);
                  })
                }
              />
            }
          >
            <Text
              style={{ color: colors.strong, fontSize: 18, fontWeight: "600" }}
            >
              {discountLabel(item)}
            </Text>
            <Caption>
              {minimumLabel(item)}
              {item.maximumDiscountAmount != null
                ? ` · Tối đa ${money(item.maximumDiscountAmount)}`
                : ""}
            </Caption>
            {item.blockedReason && <Caption>Yêu cầu hủy / khóa mã · {item.blockedReason}</Caption>}
            <Button title="Xem chi tiết và lịch sử" secondary onPress={() => setOversight(item)} />
            {item.scopeType === "PRODUCTS" && <Caption>
              Sản phẩm áp dụng: {item.couponProducts?.map(row => row.product.title).join(", ") || "Sản phẩm đã chọn"}
            </Caption>}
            {item.expiresAt && (
              <Caption>
                Hạn {new Date(item.expiresAt).toLocaleString("vi-VN")}
              </Caption>
            )}
            <Button
              title={copied === item.id ? "Đã sao chép mã" : "Sao chép mã"}
              secondary
              disabled={!item.displayCode && !item.code}
              loading={command.busy}
              onPress={() =>
                void command.run(async () => {
                  await Clipboard.setStringAsync(
                    item.displayCode || item.code || "",
                  );
                  setCopied(item.id);
                })
              }
            />
            {actions.togglePause && (!item.expiresAt || Date.parse(item.expiresAt) > Date.now()) && (
              <Button
                secondary={item.status === "ACTIVE"}
                disabled={command.busy}
                title={
                  item.status === "PAUSED" ? "Kích hoạt lại" : "Tạm ngưng"
                }
                onPress={() =>
                  void command.execute(`${base}/${item.id}/pause`, "PATCH", { paused: item.status === "ACTIVE" })
                }
              />
            )}
            {actions.remove && (
              <Button
                title="Xóa đề xuất"
                secondary
                disabled={command.busy}
                onPress={() =>
                  reasonForm(
                    `${base}/${item.id}`,
                    "Xóa đề xuất mã KOL",
                    "DELETE",
                  )
                }
              />
            )}
            {actions.approve && (
              <>
                <Button
                  title="Xét duyệt mã"
                  disabled={command.busy}
                  onPress={() => setReview(item)}
                />
                <Button
                  title="Từ chối đề xuất"
                  secondary
                  disabled={command.busy}
                  onPress={() =>
                    reasonForm(`${base}/${item.id}/reject`, "Từ chối mã KOL")
                  }
                />
              </>
            )}
            {actions.edit && (
              <Button
                title="Chỉnh chính sách & ngân sách"
                secondary
                disabled={command.busy}
                onPress={() => setPolicy(item)}
              />
            )}
            {actions.block && (
              <Button
                title="Khóa mã KOL"
                secondary
                disabled={command.busy}
                onPress={() =>
                  reasonForm(`${base}/${item.id}/block`, "Khóa mã KOL")
                }
              />
            )}
            {actions.unblock && (
              <Button
                title="Mở khóa mã KOL"
                secondary
                disabled={command.busy}
                onPress={() =>
                  setForm({
                    title: "Xác nhận mở khóa mã KOL",
                    path: `${base}/${item.id}/unblock`,
                    fields: [],
                    schema: z.object({}),
                  })
                }
              />
            )}
            {user.role === "SYSTEM_MANAGER" && item.status === "PENDING_ADMIN_APPROVAL" && <>
              <Button title="Duyệt mã" disabled={command.busy} onPress={() => confirmAction("Duyệt mã", "Xác nhận áp dụng các điều kiện Shop đã thiết lập?", () => void command.execute(`${base}/${item.id}/approve-exception`, "PATCH", { approve: true }))} />
              <Button title="Từ chối mức giảm" secondary disabled={command.busy} onPress={() => setForm({
                title: "Từ chối mức giảm ngoại lệ", path: `${base}/${item.id}/approve-exception`,
                fields: [{ key: "reason", label: "Lý do", multiline: true }],
                schema: z.object({ reason: required.min(5).max(255) }).transform(values => ({ ...values, approve: false })),
              })} />
            </>}
            {item.pendingPolicy && <Caption>Chỉnh sửa đang chờ System Manager duyệt.</Caption>}
            {user.role === "SYSTEM_MANAGER" && item.pendingPolicy && item.storeId && <>
              <Caption>
                {[
                  item.pendingPolicy.discountValue !== undefined && `Mức giảm ${item.pendingPolicy.discountValue}${(item.pendingPolicy.discountType ?? item.discountType) === "PERCENTAGE" ? "%" : " ₫"}`,
                  item.pendingPolicy.maximumDiscountAmount !== undefined && `Giảm tối đa ${money(item.pendingPolicy.maximumDiscountAmount)}`,
                  item.pendingPolicy.minimumOrderAmount !== undefined && `Đơn tối thiểu ${money(item.pendingPolicy.minimumOrderAmount)}`,
                  item.pendingPolicy.expiresAt && `Hạn ${new Date(item.pendingPolicy.expiresAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}`,
                ].filter(Boolean).join(" · ")}
              </Caption>
              {["ACTIVE", "PAUSED"].includes(item.status || "") && <Button title="Duyệt chỉnh sửa" disabled={command.busy} onPress={() =>
                confirmAction("Duyệt chỉnh sửa", "Áp dụng điều kiện mới cho mã này?", () =>
                  void command.execute(`${base}/${item.storeId}/${item.id}/review-policy`, "PATCH", { approve: true }))} />}
              <Button title="Từ chối chỉnh sửa" secondary disabled={command.busy} onPress={() =>
                confirmAction("Từ chối chỉnh sửa", "Giữ nguyên điều kiện hiện tại của mã?", () =>
                  void command.execute(`${base}/${item.storeId}/${item.id}/review-policy`, "PATCH", { approve: false }))} />
            </>}
            {user.role === "SYSTEM_MANAGER" && item.status === "PENDING_BLOCK_APPROVAL" && <>
              <Button title="Xét yêu cầu hủy" disabled={command.busy} onPress={() => setOversight(item)} />
            </>}
          </ExpandableRecord>
        );
      })}
      {!customer && (
        <PageControls
          page={page}
          totalPages={list.data?.meta.totalPages || 1}
          loading={list.isFetching}
          onChange={setPage}
        />
      )}
      {form && <CommandForm spec={form} close={() => setForm(null)} />}
      {oversight && <CouponOversightSheet item={oversight} base={base} canReview={user.role === "SYSTEM_MANAGER" && oversight.status === "PENDING_BLOCK_APPROVAL"} close={() => setOversight(null)} />}
      {store && policy && <KolCouponTermsSheet storeId={store.id} partners={approvedPartners} proposal={policy} editing close={() => setPolicy(null)} />}
      {store && (issue || review) && <KolCouponTermsSheet storeId={store.id} partners={approvedPartners}
        proposal={review ?? undefined} close={() => { setIssue(false); setReview(null); }} />}
    </Screen>
  );
}
