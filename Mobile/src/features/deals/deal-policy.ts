import { z } from "zod";
import type { Deal, Role } from "../../types/contracts";
export function canRespondToDeal(
  role: Role,
  status: string,
  initiatorRole?: string,
) {
  return (
    status === "PENDING" &&
    ((role === "COLLABORATOR" && initiatorRole === "SHOP_MANAGER") ||
      (role === "SHOP_MANAGER" && initiatorRole === "COLLABORATOR"))
  );
}
export const DEAL_COMMITMENT_MIN_LENGTH = 5;
export const DEAL_COMMITMENT_MAX_LENGTH = 1000;

export const DealCommitmentSchema = z
  .string()
  .trim()
  .min(DEAL_COMMITMENT_MIN_LENGTH, `Nhập ít nhất ${DEAL_COMMITMENT_MIN_LENGTH} ký tự cho kế hoạch hợp tác.`)
  .max(DEAL_COMMITMENT_MAX_LENGTH, `Kế hoạch hợp tác tối đa ${DEAL_COMMITMENT_MAX_LENGTH} ký tự.`);

export const DealInputSchema = z
  .object({
    productId: z.string().uuid("Chọn sản phẩm hợp lệ."),
    proposedCommissionRate: z.coerce.number().min(10).max(25),
    targetOrders: z.coerce.number().int().min(1).max(1000000),
    commitmentDays: z.coerce.number().int().min(1).max(366),
    salesCommitment: DealCommitmentSchema,
    videoReviewCommitment: z.literal(true),
    scopeType: z.enum(["SINGLE_PRODUCT", "SELECTED_PRODUCTS", "STORE_WIDE"]),
    productIds: z.array(z.string().uuid()).max(100).optional(),
  })
  .superRefine((input, context) => {
    if (
      input.scopeType === "SELECTED_PRODUCTS" &&
      new Set([input.productId, ...(input.productIds || [])]).size < 2
    )
      context.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Chọn ít nhất hai sản phẩm cùng gian hàng.",
        path: ["productIds"],
      });
  });

export function storeWideProposalBlock(deals: readonly Deal[], storeId: string, now = Date.now()) {
  const openDeals = deals.filter((deal) => (deal.storeId ?? deal.store?.id) === storeId && !deal.closedAt);
  if (openDeals.some(({ status }) => status === "PENDING" || status === "PENDING_ADMIN_APPROVAL")) {
    return "Gian hàng đang có đề nghị VIP chờ xử lý.";
  }
  // The server checks the latest approved deal whose commitment window is open.
  const current = openDeals.find((deal) => deal.status === "APPROVED" &&
    (!deal.commitmentEndsAt || Date.parse(deal.commitmentEndsAt) > now));
  if (current?.scopeKey && current.scopeKey !== "STORE_WIDE") {
    const until = current.commitmentEndsAt
      ? ` đến ${new Intl.DateTimeFormat("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(current.commitmentEndsAt))}`
      : "";
    return `Gian hàng còn thỏa thuận VIP theo sản phẩm${until}. Bạn có thể đề xuất phạm vi toàn gian hàng sau khi thỏa thuận này kết thúc.`;
  }
  return null;
}

/** New agreements use orders; preserve the unit of legacy revenue agreements. */
export function dealKpiDisplay(deal: {
  targetOrders?: number | null;
  targetRevenue?: number | string | null;
}) {
  if (deal.targetOrders != null && deal.targetOrders > 0)
    return {
      label: "KPI số đơn",
      value: `${deal.targetOrders.toLocaleString("vi-VN")} đơn`,
    };
  if (deal.targetRevenue != null && Number(deal.targetRevenue) > 0)
    return {
      label: "KPI doanh thu (cũ)",
      value: `${Number(deal.targetRevenue).toLocaleString("vi-VN")} đ`,
    };
  return { label: "KPI", value: "Chưa có dữ liệu" };
}
