import { z } from "zod";
const moneyInput = z.coerce
  .number()
  .positive()
  .max(1e12)
  .multipleOf(0.01, "Số tiền chỉ được có tối đa 2 chữ số thập phân.");

/** Matches SetFloorPriceDto; dynamic variant fields become the backend's nested array. */
export function floorPriceInput(variantIds: readonly string[]) {
  return z
    .object({
      floorPrice: moneyInput,
      reason: z.string().trim().min(10).max(1000),
      ...Object.fromEntries(variantIds.map((id) => [id, moneyInput])),
    })
    .transform((body) => ({
      floorPrice: body.floorPrice,
      reason: body.reason,
      variants: variantIds.map((id) => ({
        variantId: id,
        floorPrice: body[id as keyof typeof body] as number,
      })),
    }));
}
export const promotionReviewInput = z
  .object({
    approve: z.enum(["yes", "no"]),
    note: z.string().trim().min(10).max(1000),
  })
  .transform((body) => ({ approve: body.approve === "yes", note: body.note }));

const vietnamDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Chọn ngày và giờ hợp lệ.");
export function promotionProposalInput(productId: string) {
  return z.object({
    variantId: z.string(),
    proposedPrice: moneyInput,
    budgetTotal: moneyInput,
    startsAt: vietnamDateTime,
    endsAt: vietnamDateTime,
    reason: z.string().trim().min(10).max(1000),
  }).refine(body => Date.parse(`${body.endsAt}:00+07:00`) > Date.parse(`${body.startsAt}:00+07:00`), {
    message: "Ngày kết thúc phải sau ngày bắt đầu.", path: ["endsAt"],
  }).transform(body => ({
    ...body,
    variantId: body.variantId || undefined,
    startsAt: `${body.startsAt}:00+07:00`,
    endsAt: `${body.endsAt}:00+07:00`,
    productId,
  }));
}
