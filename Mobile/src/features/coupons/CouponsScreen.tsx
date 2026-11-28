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
import {
  CompactCommandForm as CommandForm,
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
import { canIssuePartnerCoupon, couponActions } from "./coupon-policy";
import { deals } from "../../services/scanms";
import { useCooperations } from "../cooperation/useCooperations";
import {
  CouponPageSchema,
  CouponTermsSchema,
  ProposalSchema,
  QuickCouponExpirySchema,
  QuickCouponIssueSchema,
  QuickCouponTermsSchema,
  type Coupon,
} from "./coupon-contracts";

const filters = [
  { value: "", label: "Tất cả" },
  { value: "PENDING_APPROVAL", label: "Chờ duyệt" },
  { value: "PENDING_ADMIN_APPROVAL", label: "Chờ Admin" },
  { value: "PENDING_BLOCK_APPROVAL", label: "Chờ duyệt ngừng" },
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

interface CouponPartner {
  storeId: string;
  collaboratorId: string;
  name?: string;
}

export function CouponsScreen({ onScrollOffset, partner }: {
  onScrollOffset?: (offset: number) => void;
  partner?: CouponPartner;
} = {}) {
  const { user } = useActor();
  return user.role === "COLLABORATOR"
    ? <KolCouponsScreen onScrollOffset={onScrollOffset} />
    : <CouponManagementScreen partner={partner} />;
}

const nextExpiry = (expiresAt?: string | null) => new Date(
  Math.max(Date.now(), Date.parse(expiresAt ?? "") || 0) + 14 * 86_400_000,
).toISOString();

function quickTermFields(item?: Coupon): FormField[] {
  return [
    { key: "discountValue", label: "Mức giảm (3–20%, trên 10% chuyển Admin)", numeric: true,
      initial: item?.discountType === "PERCENTAGE" ? String(Math.max(3, Math.min(Number(item.discountValue) || 10, 20))) : "10" },
    { key: "maximumDiscountAmount", label: "Giảm tối đa mỗi đơn (VNĐ)", numeric: true, initial: String(item?.maximumDiscountAmount ?? 50_000) },
    { key: "expiresAt", label: "Hạn dùng (ISO có múi giờ)", initial: nextExpiry() },
  ];
}

function CouponManagementScreen({ partner }: { partner?: CouponPartner }) {
  const { user, store, reviewer } = useActor();
  const customer = user.role === "CUSTOMER",
    koc = user.role === "COLLABORATOR";
  const command = useCommand();
  const [page, setPage] = useState(1),
    [status, setStatus] = useState("");
  const [copied, setCopied] = useState<string | null>(null);
  const [form, setForm] = useState<CommandFormSpec | null>(null);
  const shopScopeMatches = !partner || (user.role === "SHOP_MANAGER" && partner.storeId === store?.id);
  const cooperation = useCooperations(store?.id, Boolean(partner && shopScopeMatches));
  const partnerApproved = partner && cooperation.isSuccess && cooperation.data.some(
    (relation) => relation.storeId === partner.storeId && relation.collaboratorId === partner.collaboratorId && relation.status === "APPROVED",
  );
  const shopDeals = useQuery({
    queryKey: [user.id, "deals"],
    queryFn: ({ signal }) => deals(user.role, signal),
    enabled: Boolean(partnerApproved),
  });
  const base = reviewer
    ? "/admin/coupons"
    : koc
      ? "/collaborator/coupons"
      : `/stores/${store?.id}/coupons`;
  const list = useResource(
    "kol-coupon-management-v2",
    `${base}?page=${page}&limit=20${status ? `&status=${status}` : ""}${partner ? `&collaboratorId=${encodeURIComponent(partner.collaboratorId)}` : ""}`,
    CouponPageSchema,
    !customer && shopScopeMatches && (user.role !== "SHOP_MANAGER" || Boolean(store)),
  );
  const eligible = useResource(
    "coupon-stores",
    "/collaborator/coupons/eligible-stores",
    z.array(z.object({ id: z.string(), name: z.string() })),
    koc,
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
  const policyForm = (item: Coupon, approve: boolean) =>
    setForm({
      title: approve
        ? "Duyệt mã KOL & cấp ngân sách"
        : "Cập nhật chính sách mã KOL",
      path: `${base}/${item.id}/${approve ? "approve" : "policy"}`,
      fields: termFields(item),
      schema: CouponTermsSchema,
    });
  const quickApprove = (item: Coupon) => setForm({
    title: "Duyệt mã ưu đãi định danh KOL",
    path: `${base}/${item.id}/approve`,
    fields: quickTermFields(item),
    schema: QuickCouponTermsSchema.transform((body) => ({
      ...body, discountType: "PERCENTAGE", scopeType: "STORE_WIDE",
    })),
  });
  const extend = (item: Coupon) => setForm({
    title: "Gia hạn mã ưu đãi",
    path: `${base}/${item.id}/policy`,
    fields: [{ key: "expiresAt", label: "Hạn dùng mới (ISO có múi giờ)", initial: nextExpiry(item.expiresAt) }],
    schema: QuickCouponExpirySchema.refine(
      (body) => !item.expiresAt || Date.parse(body.expiresAt) > Date.parse(item.expiresAt), "Hạn mới phải sau hạn hiện tại.",
    ),
  });
  const canIssue = Boolean(partner && partnerApproved && shopDeals.isSuccess &&
    canIssuePartnerCoupon(shopDeals.data, partner.storeId, partner.collaboratorId));
  const issue = () => {
    if (!canIssue || !partner) return;
    setForm({
      title: "Phát hành hoặc thay mã ưu đãi",
      path: base,
      method: "POST",
      fields: [{ key: "code", label: "Mã ưu đãi (4–20 ký tự)" }, ...quickTermFields()],
      schema: QuickCouponIssueSchema.transform((body) => ({
        ...body, collaboratorId: partner.collaboratorId,
        discountType: "PERCENTAGE", scopeType: "STORE_WIDE", benefitType: "GOODS",
      })),
    });
  };
  const review = (item: Coupon, type: "approve-exception" | "review-block", approve: boolean) => setForm({
    title: type === "approve-exception"
      ? (approve ? "Duyệt ngoại lệ mã KOL" : "Từ chối ngoại lệ mã KOL")
      : (approve ? "Duyệt ngừng mã KOL" : "Từ chối ngừng mã KOL"),
    path: `${base}/${item.id}/${type}`,
    fields: approve ? [] : [{ key: "reason", label: "Lý do", multiline: true }],
    schema: z.object({ reason: approve ? required.max(255).optional() : required.min(5).max(255) })
      .transform((body) => ({ ...body, approve })),
  });

  if (!shopScopeMatches) return <Empty text="Hãy quay lại mạng lưới đối tác của cửa hàng đang quản lý." />;

  return (
    <Screen scroll compact>
      <Caption>
        {customer
          ? "Nhập mã bạn nhận từ KOL hoặc KOC khi thanh toán."
          : "Bấm mã để xem điều kiện và quản lý."}
      </Caption>
      {partner && <>
        <Caption>Đối tác · {partner.name || "KOL/KOC"}</Caption>
        <QueryState loading={cooperation.isLoading || shopDeals.isLoading}
          error={cooperation.error || (partnerApproved ? shopDeals.error : null)}
          retry={() => { void cooperation.refetch(); if (partnerApproved) void shopDeals.refetch(); }} />
        {cooperation.isSuccess && !partnerApproved && <Caption>Hai bên cần ở trạng thái Đang hợp tác để phát hành mã.</Caption>}
        {partnerApproved && shopDeals.isSuccess && <Caption>{canIssue
          ? "Mã mới thay mã cũ khi được kích hoạt. Mức giảm trên 10% chuyển System Admin duyệt."
          : "Cần có thỏa thuận VIP toàn cửa hàng đang hiệu lực để Shop phát hành mã trực tiếp."}</Caption>}
        <Button title="Phát hành / Thay mã" disabled={!canIssue} onPress={issue} />
      </>}
      {user.role === "SHOP_MANAGER" && !store && (
        <Empty text="Chọn gian hàng được phân công trong tab Tôi trước khi xử lý mã KOL." />
      )}
      {koc && (
        <>
          <Button
            title="Đề xuất mã KOL"
            disabled={eligible.isLoading || !eligible.data?.length}
            onPress={() =>
              setForm({
                title: "Đề xuất mã ưu đãi",
                path: base,
                method: "POST",
                schema: ProposalSchema,
                fields: [
                  {
                    key: "storeId",
                    label: "Shop đã hợp tác",
                    options: (eligible.data || []).map((item) => ({
                      value: item.id,
                      label: item.name,
                    })),
                  },
                  { key: "code", label: "Mã đề xuất (4–20 ký tự)" },
                  {
                    key: "discountValue",
                    label: "Mức giảm phần trăm",
                    numeric: true,
                  },
                  { key: "note", label: "Mục đích sử dụng", multiline: true },
                ],
              })
            }
          />
          {!eligible.isLoading &&
            !eligible.error &&
            eligible.data?.length === 0 && (
              <Caption>
                Chưa có Shop đủ điều kiện. Hoàn tất hợp tác với Shop trước khi
                đề xuất mã.
              </Caption>
            )}
        </>
      )}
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
      <QueryState
        loading={
          (!customer && list.isLoading) ||
          (koc && eligible.isLoading)
        }
        error={list.error || eligible.error}
        retry={() => {
          if (!customer) void list.refetch();
          if (koc) void eligible.refetch();
        }}
      />
      <ErrorNotice error={command.error} />
      {rows?.length === 0 && (
        <Empty text="Chưa có mã KOL trong danh sách này." />
      )}
      {rows?.map((item) => {
        const actions = couponActions(user.role, item.status);
        const reviewType = user.role === "SYSTEM_ADMIN" && item.status === "PENDING_ADMIN_APPROVAL"
          ? "approve-exception"
          : reviewer && item.status === "PENDING_BLOCK_APPROVAL" ? "review-block" : null;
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
                  title={partner ? "Duyệt đề xuất mã" : "Duyệt & cấp ngân sách"}
                  disabled={command.busy}
                  onPress={() => partner ? quickApprove(item) : policyForm(item, true)}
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
                title={partner ? "Gia hạn mã" : "Chỉnh chính sách & ngân sách"}
                secondary
                disabled={command.busy}
                onPress={() => partner ? extend(item) : policyForm(item, false)}
              />
            )}
            {reviewType && <>
              <Button title={reviewType === "approve-exception" ? "Duyệt ngoại lệ" : "Duyệt ngừng mã"}
                onPress={() => review(item, reviewType, true)} />
              <Button title="Từ chối yêu cầu" secondary onPress={() => review(item, reviewType, false)} />
            </>}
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
    </Screen>
  );
}
