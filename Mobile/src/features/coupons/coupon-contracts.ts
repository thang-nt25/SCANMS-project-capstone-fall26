import { z } from "zod";
import { amount } from "../common/validation";

export const CouponSchema = z.object({
  id: z.string(),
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
  couponType: z.string().optional(),
  fundingSource: z.string().optional(),
  benefitType: z.string().optional(),
  scopeType: z.string().optional(),
  couponProducts: z.array(z.object({ product: z.object({ id: z.string(), title: z.string() }) })).optional(),
  store: z.object({ id: z.string().optional(), name: z.string() }).nullish(),
});
export type Coupon = z.infer<typeof CouponSchema>;
export const CouponPageSchema = z.object({
  data: z.array(CouponSchema),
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
    discountValue: z.coerce.number().min(1, "Mức giảm từ 1 đến 100%.").max(100, "Mức giảm không vượt 100%."),
    note: z.string().trim().min(1, "Hãy nhập mục đích sử dụng.").max(1000),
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
