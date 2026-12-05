import { z } from "zod";

// Prisma Decimal is serialized as a decimal string. Reject empty/non-numeric values,
// while accepting the numeric representation used by older API deployments.
const decimal = z.union([
  z.number().finite(),
  z
    .string()
    .regex(/^-?\d+(\.\d+)?$/)
    .refine((value) => Number.isFinite(Number(value))),
]);
const nonnegative = decimal.refine((value) => Number(value) >= 0);
export const WithdrawalRecordSchema = z.object({
  id: z.string(), status: z.string(), amount: nonnegative, netAmount: nonnegative, taxAmount: nonnegative,
  operatingFeeAmount: nonnegative.optional(),
  taxCalculated: z.boolean().optional(), refundedAmount: nonnegative.nullish(), rejectedReason: z.string().nullish(),
  createdAt: z.string(), processedAt: z.string().nullish(), transferProvider: z.string().nullish(), bankRefCode: z.string().nullish(),
  store: z.object({ name: z.string() }).nullish(),
});
export const WalletDealProgressSchema = z.object({
  state: z.string(),
  targetOrders: z.number().int().nonnegative().nullish(),
  completedOrders: z.number().int().nonnegative(),
  pendingOrders: z.number().int().nonnegative(),
  missingOrders: z.number().int().nonnegative(),
  percent: z.number().finite().nonnegative(),
  targetRevenue: z.number().finite().nonnegative().optional(),
  validRevenue: z.number().finite().nonnegative().optional(),
  pendingRevenue: z.number().finite().nonnegative().optional(),
  endsAt: z.string().datetime({ offset: true }).nullish(),
  settlementEndsAt: z.string().datetime({ offset: true }).nullish(),
  vipRebateEscrow: z.number().finite().nonnegative().optional(),
  baseCommissionEarned: z.number().finite().nonnegative().optional(),
});
export const WalletSummarySchema = z.object({
  availableBalance: decimal,
  shoppingBalance: nonnegative.optional(),
  pendingBalance: nonnegative,
  conditionalDealEscrowBalance: nonnegative.optional(),
  lockedPayoutBalance: nonnegative.optional(),
  earningsReviewRequired: z.boolean().optional(),
  balanceConsistency: z.object({ requiresReview: z.boolean() }).passthrough().optional(),
  dealBalanceConsistency: z.object({ requiresReview: z.boolean() }).passthrough().optional(),
  cooperationStores: z.array(z.object({
    storeId: z.string(), storeName: z.string(), logoUrl: z.string().nullish(), status: z.string(),
    availableBalance: decimal, pendingBalance: nonnegative, conditionalDealEscrowBalance: nonnegative.optional(),
  })).optional(),
  activeDeals: z.array(z.object({
    id: z.string(), storeId: z.string(), store: z.object({ name: z.string() }),
    product: z.object({ title: z.string(), imageUrl: z.string().nullish() }).nullish(),
    proposedCommissionRate: decimal, approvedCommissionRate: decimal.nullish(),
    targetOrders: z.number().nullish(), targetRevenue: decimal.nullish(), commitmentEndsAt: z.string().nullish(),
  })).optional(),
  minimumWithdrawalAmount: nonnegative,
  canWithdraw: z.boolean(),
  kycStatus: z.string(),
  stores: z.array(
    z.object({
      storeId: z.string(),
      storeName: z.string(),
      availableBalance: decimal,
      pendingBalance: nonnegative,
      conditionalDealEscrowBalance: nonnegative.optional(),
      logoUrl: z.string().nullish(),
      isActive: z.boolean(),
    }),
  ),
  withdrawalTaxPolicy: z.object({
    policy: z.string().optional(),
    month: z.string().optional(),
    monthlyGross: nonnegative.optional(),
    threshold: nonnegative,
    rate: nonnegative.refine((value) => Number(value) <= 1),
  }),
  bankAccount: z
    .object({
      bankName: z.string(),
      maskedAccountNumber: z.string(),
      accountName: z.string(),
    })
    .nullish(),
});
export const TopUpAmountInput = z
  .string()
  .trim()
  .regex(/^\d{1,8}$/, "Nhập số tiền nguyên VNĐ.")
  .transform(Number)
  .refine(
    (value) =>
      Number.isSafeInteger(value) && value >= 10000 && value <= 50000000,
    "Số tiền nạp từ 10.000 đến 50.000.000 đ.",
  );
export const TopUpSchema = z.object({
  id: z.string().uuid(),
  orderCode: z.number().int().positive(),
  amount: z.number().int().positive(),
  status: z.enum([
    "CREATING",
    "PENDING",
    "UNDERPAID",
    "PROCESSING",
    "PAID",
    "CANCELLED",
    "EXPIRED",
    "FAILED",
  ]),
  paymentLinkId: z.string().nullable(),
  checkoutUrl: z.string().nullable(),
  qrCode: z.string().nullable(),
  bin: z.string().nullable(),
  accountNumber: z.string().nullable(),
  accountName: z.string().nullable(),
  description: z.string().nullable(),
  expiresAt: z.string().datetime({ offset: true }),
  paidAt: z.string().nullable(),
});
export type WalletTopUp = z.infer<typeof TopUpSchema>;
export const isOpenTopUp = (status: WalletTopUp["status"]) =>
  ["CREATING", "PENDING", "UNDERPAID", "PROCESSING"].includes(status);
export const topUpStatusLabels: Record<WalletTopUp["status"], string> = {
  CREATING: "Đang kiểm tra giao dịch",
  PENDING: "Chờ thanh toán",
  UNDERPAID: "Chưa nhận đủ tiền",
  PROCESSING: "Đang xử lý",
  PAID: "Đã nạp tiền vào ví",
  CANCELLED: "Đã hủy giao dịch",
  EXPIRED: "Mã thanh toán đã hết hạn",
  FAILED: "Giao dịch không thành công",
};
/** Never open arbitrary URLs or attach the app's token to a checkout link. */
export function safePayosCheckout(value: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      url.hostname === "pay.payos.vn" &&
      !url.port &&
      !url.username &&
      !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}
export const ledgerLabels: Record<string, string> = {
  COMMISSION_PENDING: "Hoa hồng tạm giữ",
  COMMISSION_APPROVED: "Hoa hồng đã duyệt",
  PAYOUT_WITHDRAW: "Yêu cầu rút tiền",
  PAYOUT_REJECT_REFUND: "Hoàn tiền rút bị từ chối",
  REVERSAL: "Thu hồi hoa hồng",
  TOPUP_DEMO: "Nạp ví thử nghiệm",
  TOPUP_PAYOS: "Nạp ví qua payOS",
  WALLET_TOPUP: "Nạp tiền vào ví",
  ORDER_PAYMENT: "Thanh toán đơn hàng",
  REFUND: "Hoàn tiền",
};
