import { z } from "zod";
import { amount } from "../common/validation";

export const CouponSchema = z.object({
  id: z.string(),
  storeId: z.string().optional(),
  code: z.string().optional(),
  displayCode: z.string().optional(),
  status: z.string().optional(),
  discountType: z.enum(["PERCENTAGE", "FIXED_AMOUNT"]),
  discountValue: amount.nullish(),
  minimumOrderAmount: amount.nullish(),
  maximumDiscountAmount: amount.nullish(),
  budgetTotal: amount.nullish(),
  usageLimitTotal: amount.nullish(),
  usageLimitPerCustomer: amount.nullish(),
  expiresAt: z.string().nullish(),
  startsAt: z.string().nullish(),
  usageCount: amount.nullish(),
  budgetUsed: amount.nullish(),
  blockedReason: z.string().nullish(),
  rejectedReason: z.string().nullish(),
  deleteReason: z.string().nullish(),
  couponType: z.string().optional(),
  fundingSource: z.string().optional(),
  benefitType: z.string().optional(),
  scopeType: z.string().optional(),
  pendingPolicy: z.object({
    discountType: z.enum(["PERCENTAGE", "FIXED_AMOUNT"]).optional(),
    discountValue: amount.optional(),
    minimumOrderAmount: amount.optional(),
    maximumDiscountAmount: amount.optional(),
    expiresAt: z.string().optional(),
  }).nullish(),
  couponProducts: z.array(z.object({ product: z.object({ id: z.string(), title: z.string(), imageUrl: z.string().nullish() }) })).optional(),
  store: z.object({ id: z.string().optional(), name: z.string() }).nullish(),
  collaborator: z.object({ fullName: z.string().nullish() }).nullish(),
});
export type Coupon = z.infer<typeof CouponSchema>;
export const CouponPageSchema = z.object({
  data: z.array(CouponSchema),
  summary: z.object({
    totalSales: amount, totalCommission: amount, totalOrders: amount, activeCoupons: amount,
  }).optional(),
  meta: z.object({ totalPages: z.number() }),
});
export const ProposalSchema = z
  .object({
    storeId: z.string().uuid("Vui lòng chọn gian hàng."),
    productIds: z.array(z.string().uuid()).min(1, "Vui lòng chọn sản phẩm áp dụng mã.").max(50),
    code: z
      .string()
      .trim()
      .min(4, "Mã cần ít nhất 4 ký tự.")
      .max(20, "Mã tối đa 20 ký tự.")
      .regex(
        /^(?=.*[a-zA-Z])[a-zA-Z0-9]+$/,
        "Mã cần có chữ, chỉ dùng chữ Latin và số.",
      ),
    note: z.string().trim().max(1000).optional(),
  })
  .transform((body) => ({
    ...body,
    code: body.code.toUpperCase(),
    discountType: "PERCENTAGE",
    scopeType: "PRODUCTS" as const,
  }));

export const CouponTermsSchema = z
  .object({
    discountType: z.enum(["PERCENTAGE", "FIXED_AMOUNT"]),
    discountValue: z.coerce.number().positive().max(1e12),
    minimumOrderAmount: z.coerce.number().nonnegative().max(1e12),
    maximumDiscountAmount: z.coerce.number().positive().max(1e12),
    budgetTotal: z.coerce.number().positive().max(1e12),
    usageLimitTotal: z.coerce.number().int().positive().max(1e9),
    usageLimitPerCustomer: z.coerce.number().int().positive().max(1e9),
    expiresAt: z.string().datetime({ offset: true }),
  })
  .refine(
    (body) => body.discountType !== "PERCENTAGE" || body.discountValue <= 100,
    "Mức giảm phần trăm không được vượt 100%.",
  )
  .refine(
    (body) => Date.parse(body.expiresAt) > Date.now(),
    "Hạn dùng phải ở tương lai.",
  );
