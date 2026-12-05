import assert from "node:assert/strict";
import test from "node:test";
import { validDealCouponTerms } from "../src/features/deals/deal-coupon-policy";

test("Shop deal coupon terms reject empty, nonnumeric and out-of-range budgets", () => {
  assert.equal(validDealCouponTerms("10", "1000000"), true);
  for (const budget of ["", "abc", "12.5", "0", "1000000000001"])
    assert.equal(validDealCouponTerms("10", budget), false);
  for (const discount of ["", "0", "21", "2.5", "abc"])
    assert.equal(validDealCouponTerms(discount, "1000000"), false);
});
