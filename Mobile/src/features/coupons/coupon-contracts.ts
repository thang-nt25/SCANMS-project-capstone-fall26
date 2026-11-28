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
  store: z.object({ id: z.string().optional(), name: z.string() }).nullish(),
});
export type Coupon = z.infer<typeof CouponSchema>;
export const CouponPageSchema = z.object({
  data: z.array(CouponSchema),
  meta: z.object({ totalPages: z.number() }),
});
const CouponCodeSchema = z.string().trim()
  .min(4, "Mã ưu đãi cần ít nhất 4 ký tự.")
  .max(20, "Mã ưu đãi tối đa 20 ký tự.")
  .regex(/^(?=.*[a-z])[a-z0-9]+$/i, "Mã cần có chữ, chỉ dùng chữ Latin và số.")
  .transform((code) => code.toUpperCase());

const FutureExpiry = z.string().datetime({ offset: true })
  .refine((value) => Date.parse(value) > Date.now(), "Hạn dùng phải ở tương lai.");

export const QuickCouponTermsSchema = z.object({
  discountValue: z.coerce.number().min(3, "Mức giảm tối thiểu 3%.").max(20, "Mức giảm tối đa 20%."),
  maximumDiscountAmount: z.coerce.number().int().positive("Mức giảm tối đa phải lớn hơn 0."),
  expiresAt: FutureExpiry,
});
export const QuickCouponExpirySchema = z.object({ expiresAt: FutureExpiry });
export const QuickCouponIssueSchema = QuickCouponTermsSchema.extend({ code: CouponCodeSchema });

export const ProposalSchema = z
  .object({
    storeId: z.string().uuid("Vui lòng chọn cửa hàng nhận đề xuất."),
    code: CouponCodeSchema,
    // Match the web's pending proposal default. The Shop sets the approved discount.
    discountValue: z.coerce.number().min(1).max(100).default(10),
    note: z.string().trim().max(1000, "Lời nhắn tối đa 1.000 ký tự.").optional(),
  })
  .transform((body) => ({
    ...body,
    note: body.note || undefined,
    discountType: "PERCENTAGE",
    scopeType: "STORE_WIDE",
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
