import test from "node:test";
import assert from "node:assert/strict";
import { statusText } from "../src/types/contracts";
import {
  couponActions,
  couponStatusText,
  isCustomerKolCoupon,
} from "../src/features/coupons/coupon-policy";
import {
  CouponSchema,
  CouponTermsSchema,
  ProposalSchema,
} from "../src/features/coupons/coupon-contracts";
test("customer discovery shows only explicitly typed KOL goods coupons", () => {
  assert.equal(
    isCustomerKolCoupon({
      couponType: "KOL_EXCLUSIVE",
      fundingSource: "SHOP_FUNDED",
      benefitType: "GOODS",
    }),
    true,
  );
  for (const value of [
    {},
    { fundingSource: "SHOP_FUNDED", benefitType: "GOODS" },
    {
      couponType: "KOL_EXCLUSIVE",
      fundingSource: "PLATFORM_FUNDED",
      benefitType: "GOODS",
    },
    {
      couponType: "KOL_EXCLUSIVE",
      fundingSource: "SHOP_FUNDED",
      benefitType: "SHIPPING",
    },
  ])
    assert.equal(isCustomerKolCoupon(value), false);
});

test("coupon oversight retains cancellation reasons, product photos and manager approval state", () => {
  const coupon = CouponSchema.parse({
    id: "coupon", discountType: "PERCENTAGE", status: "PENDING_BLOCK_APPROVAL",
    blockedReason: "KOC muốn đổi mã", usageCount: 2, budgetUsed: "40000",
    couponProducts: [{ product: { id: "product", title: "Sữa rửa mặt", imageUrl: "https://example.com/product.webp" } }],
    pendingPolicy: { discountValue: "15", minimumOrderAmount: "200000", maximumDiscountAmount: "50000" },
  });
  assert.equal(coupon.blockedReason, "KOC muốn đổi mã");
  assert.equal(coupon.couponProducts?.[0].product.imageUrl, "https://example.com/product.webp");
  assert.equal(coupon.pendingPolicy?.discountValue, "15");
  assert.equal(couponStatusText("PENDING_ADMIN_APPROVAL"), "Chờ System Manager duyệt");
  assert.equal(couponStatusText("PENDING_BLOCK_APPROVAL"), "Chờ duyệt hủy");
});

test("Shop approval uses the coupon API state and cannot be exposed to other roles", () => {
  assert.equal(statusText("PENDING_APPROVAL"), "Chờ Shop duyệt");
  assert.equal(couponActions("SHOP_MANAGER", "PENDING_APPROVAL").approve, true);
  assert.equal(couponActions("SHOP_MANAGER", "PENDING").approve, false);
  for (const role of [
    "CUSTOMER",
    "COLLABORATOR",
    "SYSTEM_MANAGER",
    "SYSTEM_ADMIN",
  ] as const)
    assert.equal(couponActions(role, "PENDING_APPROVAL").approve, false);
  assert.equal(couponActions("COLLABORATOR", "PAUSED").togglePause, false);
  assert.equal(couponActions("COLLABORATOR", "ACTIVE").togglePause, false);
  assert.equal(couponActions("SHOP_MANAGER", "PAUSED").togglePause, true);
  assert.equal(couponActions("SHOP_MANAGER", "ACTIVE").togglePause, true);
  assert.equal(couponActions("COLLABORATOR", "BLOCKED").togglePause, false);
  assert.equal(couponActions("COLLABORATOR", "ACTIVE").remove, false);
  assert.equal(couponActions("SYSTEM_MANAGER", "BLOCKED").unblock, true);
  assert.equal(couponActions("SHOP_MANAGER", "BLOCKED").unblock, false);
});

test("KOL proposals apply to the entire shop and reject reserved names", () => {
  const proposal = {
    storeId: "550e8400-e29b-41d4-a716-446655440000",
    code: "  thinh10  ",
    productIds: ["550e8400-e29b-41d4-a716-446655440001"],
  };
  assert.equal(ProposalSchema.parse(proposal).code, "THINH10");
  assert.equal(ProposalSchema.parse(proposal).scopeType, "STORE_WIDE");
  assert.equal("discountValue" in ProposalSchema.parse(proposal), false);
  assert.equal("expiresAt" in ProposalSchema.parse(proposal), false);
  assert.equal("productIds" in ProposalSchema.parse(proposal), false);
  for (const patch of [
    { code: "12345" },
    { storeId: "wrong" },
    { note: "x".repeat(1001) },
    { code: "SCANMS10" },
  ])
    assert.equal(
      ProposalSchema.safeParse({ ...proposal, ...patch }).success,
      false,
    );
});

test("Shop terms accept Prisma decimal strings but reject fractional usage, nonfinite amounts and expired dates", () => {
  const terms = {
    discountType: "PERCENTAGE",
    discountValue: "10",
    minimumOrderAmount: "0",
    maximumDiscountAmount: "50000",
    budgetTotal: "1000000",
    usageLimitTotal: "100",
    usageLimitPerCustomer: "1",
    expiresAt: new Date(Date.now() + 86400000).toISOString(),
  };
  assert.equal(CouponTermsSchema.parse(terms).budgetTotal, 1000000);
  for (const patch of [
    { usageLimitTotal: "1.5" },
    { usageLimitPerCustomer: "0" },
    { budgetTotal: "Infinity" },
    { discountValue: "101" },
    { expiresAt: "2000-01-01T00:00:00Z" },
  ])
    assert.equal(
      CouponTermsSchema.safeParse({ ...terms, ...patch }).success,
      false,
    );
  assert.equal(
    CouponSchema.parse({
      id: "coupon",
      displayCode: "KOL10",
      discountType: "PERCENTAGE",
      discountValue: "10.00",
    }).discountValue,
    "10.00",
  );
});
