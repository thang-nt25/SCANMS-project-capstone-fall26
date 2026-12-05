import assert from "node:assert/strict";
import test from "node:test";
import { CouponSchema } from "../src/features/coupons/coupon-contracts";
import { effectiveCouponStatus, matchesCouponFilter, readKolCouponWorkspace } from "../src/features/coupons/kol-coupon-workspace";

const coupon = (id: string, status: string, expiresAt?: string) =>
  CouponSchema.parse({ id, status, storeId: "shop", discountType: "PERCENTAGE", expiresAt });

test("coupon workspace reads all pages without dropping older active codes from the same shop", async () => {
  const pages = [[coupon("new", "BLOCKED")], [coupon("older", "ACTIVE")]];
  const result = await readKolCouponWorkspace(async page => ({ data: pages[page - 1], meta: { totalPages: 2 } }));
  assert.deepEqual(result.data.map(item => item.id), ["new", "older"]);
  assert.deepEqual(result.data.filter(item => matchesCouponFilter(item, "ALL")).map(item => item.id), ["older"]);
});

test("history, pending and expiry filters match the web workspace", () => {
  for (const status of ["EXPIRED", "REJECTED", "BLOCKED", "DELETED"]) {
    assert.equal(matchesCouponFilter(coupon("code", status), "HISTORY"), true);
    assert.equal(matchesCouponFilter(coupon("code", status), "ALL"), false);
  }
  for (const status of ["PENDING_APPROVAL", "PENDING_ADMIN_APPROVAL"]) {
    assert.equal(matchesCouponFilter(coupon("code", status), "PENDING_APPROVAL"), true);
  }
  for (const status of ["ACTIVE", "PAUSED", "PENDING_BLOCK_APPROVAL"]) {
    assert.equal(effectiveCouponStatus(coupon("code", status, "2000-01-01")), "EXPIRED");
    assert.equal(matchesCouponFilter(coupon("code", status, "2000-01-01"), "ALL"), false);
  }
  assert.equal(matchesCouponFilter(coupon("code", "PENDING_BLOCK_APPROVAL"), "ALL"), true);
  assert.equal(matchesCouponFilter(coupon("code", "PAUSED"), "PAUSED"), true);
});
