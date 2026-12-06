import type { Coupon, CouponPageSchema } from "./coupon-contracts";
import type { z } from "zod";

export const couponFilters = [
  { value: "ALL", label: "Tất cả" },
  { value: "ACTIVE", label: "Đang chạy" },
  { value: "PENDING_APPROVAL", label: "Chờ duyệt" },
  { value: "PAUSED", label: "Tạm ngưng" },
  { value: "HISTORY", label: "Lịch sử" },
] as const;
export function effectiveCouponStatus(coupon: Coupon, now = Date.now()) {
  return ["ACTIVE", "PAUSED", "PENDING_BLOCK_APPROVAL"].includes(coupon.status || "") &&
    coupon.expiresAt && Date.parse(coupon.expiresAt) <= now ? "EXPIRED" : coupon.status || "";
}
export function matchesCouponFilter(coupon: Coupon, filter: string) {
  const status = effectiveCouponStatus(coupon);
  const history = ["EXPIRED", "REJECTED", "BLOCKED", "DELETED"].includes(status);
  if (filter === "ALL") return !history;
  if (filter === "HISTORY") return history;
  if (filter === "PENDING_APPROVAL") return ["PENDING_APPROVAL", "PENDING_ADMIN_APPROVAL"].includes(status);
  return status === filter;
}
export async function readKolCouponWorkspace(readPage: (page: number) => Promise<z.infer<typeof CouponPageSchema>>) {
  const first = await readPage(1);
  const items = new Map(first.data.map(coupon => [coupon.id, coupon]));
  for (let page = 2; page <= first.meta.totalPages; page++) {
    const result = await readPage(page);
    if (!result.data.length) break;
    for (const coupon of result.data) items.set(coupon.id, coupon);
  }
  return { data: [...items.values()], summary: first.summary };
}
