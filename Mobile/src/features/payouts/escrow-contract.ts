import { z } from "zod";
import { amount } from "../common/validation";

export const EscrowLine = z.object({
  id: z.string(), quantity: z.number(), unitPrice: amount,
  product: z.object({ title: z.string(), imageUrl: z.string().nullish() }),
  variant: z.object({ name: z.string() }).nullish(),
  refundedQuantity: z.number().optional(), remainingQuantity: z.number().optional(),
  incomeState: z.string().optional(), returnId: z.string().nullish(),
});
export const EscrowRow = z.object({
  id: z.string(), commissionAmount: amount, baseCommissionAmount: amount.nullish(),
  pendingStandardAmount: amount.optional(), pendingDealAmount: amount.optional(),
  dealBonusAmount: amount.nullish(), dealBonusStatus: z.string().nullish(),
  dealProposalId: z.string().nullish(), availableAt: z.string().nullish(),
  order: z.object({
    id: z.string(), externalOrderSn: z.string().nullish(), deliveredAt: z.string().nullish(),
    attributedCollaborator: z.object({ fullName: z.string() }).nullish(),
    store: z.object({ name: z.string() }),
    returnRequest: z.object({ status: z.string() }).nullish(),
    referralReviewRequired: z.boolean().optional(), holdReasons: z.array(z.string()).optional(),
    orderItems: z.array(EscrowLine).optional(),
  }),
});
export const EscrowReport = z.object({
  total: z.number(), holdDays: z.number(), pendingAmount: amount, items: z.array(EscrowRow),
});
const Movement = z.object({
  id: z.string(), createdAt: z.string(), amount, balanceBefore: amount, balanceAfter: amount,
  transactionType: z.string().optional(), balanceBucket: z.string().optional(), kind: z.string().optional(),
});
export const EscrowMovements = z.object({
  items: z.array(Movement), total: z.number(), limit: z.number(),
  dealHold: z.object({ amount, status: z.string().nullish(), isHeld: z.boolean() }).optional(),
  dealMovements: z.array(Movement).optional(), hasMoreDealMovements: z.boolean().optional(),
});
export const incomeLabels: Record<string, string> = {
  REFUNDED: "Đã hoàn tiền · Không tính thù lao", HELD: "Tạm giữ · Chờ xử lý",
  PARTIALLY_REFUNDED: "Hoàn tiền một phần", EXCHANGED: "Đã đổi hàng · Được tính", ELIGIBLE: "Được tính thù lao",
};
export function escrowAmounts(row: z.infer<typeof EscrowRow>) {
  return {
    standard: row.pendingStandardAmount ?? row.baseCommissionAmount ?? row.commissionAmount,
    deal: row.pendingDealAmount ?? row.dealBonusAmount,
  };
}
