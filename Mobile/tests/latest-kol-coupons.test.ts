import assert from "node:assert/strict";
import test from "node:test";
import { CouponSchema } from "../src/features/coupons/coupon-contracts";
import { readLatestKolCoupons } from "../src/features/coupons/latest-kol-coupons";

const coupon = (id: string, storeId: string, createdAt: string, status = "ACTIVE") =>
  CouponSchema.parse({ id, storeId, createdAt, status, discountType: "PERCENTAGE" });

test("shows only each shop's latest coupon, including shops appearing on later pages", async () => {
  const pages = [
    [coupon("a-new", "sora", "2026-11-29", "EXPIRED"), coupon("a-old", "sora", "2026-10-01")],
    [coupon("b-new", "vela", "2026-11-21"), coupon("a-deleted", "sora", "2026-11-30", "DELETED")],
  ];
  const result = await readLatestKolCoupons(async page => ({ data: pages[page - 1], meta: { totalPages: 2 } }));
  assert.deepEqual(result.data.map(row => row.id), ["a-new", "b-new"]);
});

test("uses just the newest page returned by the API when a shop is selected", async () => {
  const fetched: number[] = [];
  const result = await readLatestKolCoupons(async page => {
    fetched.push(page);
    return { data: [coupon("a-new", "sora", "2026-11-29")], meta: { totalPages: 20 } };
  }, "sora");
  assert.deepEqual(fetched, [1]);
  assert.deepEqual(result.data.map(row => row.id), ["a-new"]);
});
