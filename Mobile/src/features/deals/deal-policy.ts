import { z } from "zod";
import type { Role } from "../../types/contracts";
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
    proposedCommissionRate: z.coerce.number().min(10, "Nhập tỷ lệ VIP từ 10 đến 25%.").max(25, "Nhập tỷ lệ VIP từ 10 đến 25%."),
    targetOrders: z.coerce.number().int("KPI số đơn phải là số nguyên.").min(1, "Nhập KPI từ 1 đến 1.000.000 đơn.").max(1000000, "Nhập KPI từ 1 đến 1.000.000 đơn."),
    commitmentDays: z.coerce.number().int("Số ngày cam kết phải là số nguyên.").min(1, "Nhập từ 1 đến 366 ngày cam kết.").max(366, "Nhập từ 1 đến 366 ngày cam kết."),
    salesCommitment: DealCommitmentSchema,
    videoReviewCommitment: z.literal(true),
    scopeType: z.enum(["SINGLE_PRODUCT", "SELECTED_PRODUCTS"]),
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
