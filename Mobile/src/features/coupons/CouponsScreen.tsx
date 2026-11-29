import { KolCouponsScreen } from "./KolCouponsScreen";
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
import { money, statusText } from "../../types/contracts";
import { colors } from "../../theme/tokens";
import { cooperations } from "../../services/scanms";
import { KolCouponTermsSheet } from "./KolCouponTermsSheet";
import {
  CompactCommandForm as CommandForm,
  confirmAction,
  QueryState,
  required,
  useActor,
  useCommand,
  useResource,
  type CommandFormSpec,
  type FormField,
} from "../common/shared";
import { ExpandableRecord, FilterTabs } from "../../components/RecordList";
import { IconButton } from "../../components/commerce";
import { couponActions } from "./coupon-policy";
import {
  CouponPageSchema,
  CouponTermsSchema,
  type Coupon,
} from "./coupon-contracts";

const filters = [
  { value: "", label: "Tất cả" },
  { value: "PENDING_APPROVAL", label: "Chờ duyệt" },
  { value: "PENDING_ADMIN_APPROVAL", label: "Chờ Admin" },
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
function termFields(item: Coupon): FormField[] {
  const fields: FormField[] = [
    {
      key: "discountType",
      label: "Hình thức giảm",
      initial: item.discountType,
      options: [
        { value: "PERCENTAGE", label: "Phần trăm" },
        { value: "FIXED_AMOUNT", label: "Số tiền" },
      ],
    },
  ];
  for (const [key, label, initial] of [
    ["discountValue", "Mức giảm", item.discountValue ?? 10],
    ["minimumOrderAmount", "Đơn tối thiểu (VNĐ)", item.minimumOrderAmount ?? 0],
    [
      "maximumDiscountAmount",
      "Giảm tối đa (VNĐ)",
      item.maximumDiscountAmount ?? 50000,
    ],
    ["budgetTotal", "Ngân sách (VNĐ)", item.budgetTotal ?? 1000000],
    ["usageLimitTotal", "Tổng số lượt dùng", item.usageLimitTotal ?? 100],
    [
      "usageLimitPerCustomer",
      "Số lượt mỗi khách",
      item.usageLimitPerCustomer ?? 1,
    ],
  ] as const)
    fields.push({ key, label, numeric: true, initial: String(initial) });
  fields.push({
    key: "expiresAt",
    label: "Hết hạn (ISO có múi giờ, ví dụ 2026-12-01T23:59:00+07:00)",
    initial:
      item.expiresAt || new Date(Date.now() + 7 * 86400000).toISOString(),
  });
  return fields;
}

export function CouponsScreen({ onScrollOffset }: { onScrollOffset?: (offset: number) => void } = {}) { const { user } = useActor(); return user.role === "COLLABORATOR" ? <KolCouponsScreen onScrollOffset={onScrollOffset} /> : <CouponManagementScreen />; }
function CouponManagementScreen() {
  const { user, store, reviewer } = useActor();
  const customer = user.role === "CUSTOMER";
  const command = useCommand();
  const [page, setPage] = useState(1),
    [status, setStatus] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [form, setForm] = useState<CommandFormSpec | null>(null);
  const [issue, setIssue] = useState(false);
  const [review, setReview] = useState<Coupon | null>(null);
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
    `${base}?page=${page}&limit=10${status ? `&status=${status}` : ""}`,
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
  const policyForm = (item: Coupon) =>
    setForm({
      title: "Cập nhật chính sách mã KOL",
      path: `${base}/${item.id}/policy`,
      fields: termFields(item),
      schema: CouponTermsSchema,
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
            {actions.togglePause && (
              <Button
                secondary
                disabled={command.busy}
                title={
                  item.status === "PAUSED"
                    ? "Tiếp tục sử dụng mã"
                    : "Tạm dừng mã"
                }
                onPress={() =>
                  setForm({
                    title:
                      item.status === "PAUSED"
                        ? "Xác nhận kích hoạt lại mã"
                        : "Xác nhận tạm dừng mã",
                    path: `${base}/${item.id}/pause`,
                    fields: [],
                    schema: z.object({}),
                  })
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
                onPress={() => policyForm(item)}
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
            {user.role === "SYSTEM_ADMIN" && item.status === "PENDING_ADMIN_APPROVAL" && <>
              <Button title="Duyệt mức giảm ngoại lệ" disabled={command.busy} onPress={() =>
                confirmAction("Duyệt mức giảm ngoại lệ", "Xác nhận áp dụng mức giảm đã được Shop thiết lập?", () =>
                  void command.execute(`${base}/${item.id}/approve-exception`, "PATCH", { approve: true }))} />
              <Button title="Từ chối mức giảm" secondary disabled={command.busy} onPress={() => setForm({
                title: "Từ chối mức giảm ngoại lệ", path: `${base}/${item.id}/approve-exception`,
                fields: [{ key: "reason", label: "Lý do", multiline: true }],
                schema: z.object({ reason: required.min(5).max(255) }).transform(values => ({ ...values, approve: false })),
              })} />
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
      {store && (issue || review) && <KolCouponTermsSheet storeId={store.id} partners={approvedPartners}
        proposal={review ?? undefined} close={() => { setIssue(false); setReview(null); }} />}
    </Screen>
  );
}
