import type { z } from "zod";
import type { Coupon, CouponPageSchema } from "./coupon-contracts";

type CouponPage = z.infer<typeof CouponPageSchema>;
const createdAt = (coupon: Coupon) => Date.parse(coupon.createdAt || "") || 0;

export async function readLatestKolCoupons(readPage: (page: number) => Promise<CouponPage>, storeId?: string) {
  const first = await readPage(1);
  const latest = new Map<string, Coupon>();
  const collect = (coupons: Coupon[]) => {
    for (const coupon of coupons) {
      const key = coupon.storeId || coupon.store?.id || coupon.store?.name;
      if (!key || coupon.status === "DELETED") continue;
      const previous = latest.get(key);
      if (!previous || createdAt(coupon) > createdAt(previous) ||
        (createdAt(coupon) > 0 && createdAt(coupon) === createdAt(previous) && coupon.id > previous.id)) {
        latest.set(key, coupon);
      }
    }
  };
  collect(first.data);
  if (!storeId) {
    for (let page = 2; page <= first.meta.totalPages; page++) {
      collect((await readPage(page)).data);
    }
  }
  return { data: [...latest.values()].sort((a, b) => createdAt(b) - createdAt(a)), summary: first.summary };
}
