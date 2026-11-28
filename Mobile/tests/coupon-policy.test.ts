import test from "node:test";
import assert from "node:assert/strict";
import { DealSchema, statusText } from "../src/types/contracts";
import {
  couponActions,
  canIssuePartnerCoupon,
  isCustomerKolCoupon,
} from "../src/features/coupons/coupon-policy";
import {
  CouponSchema,
  CouponTermsSchema,
  ProposalSchema,
  QuickCouponIssueSchema,
} from "../src/features/coupons/coupon-contracts";
import { couponProposalStores } from "../src/features/coupons/coupon-proposal-stores";

test("direct issuance requires an approved store-wide deal for the selected partner and shop", () => {
  const deal = DealSchema.parse({
    id: "deal", storeId: "sora", collaboratorId: "kol", status: "APPROVED",
    scopeType: "STORE_WIDE", proposedCommissionRate: 14, closedAt: null,
  });
  assert.equal(canIssuePartnerCoupon([deal], "sora", "kol"), true);
  assert.equal(canIssuePartnerCoupon([deal], "eco", "kol"), false);
  assert.equal(canIssuePartnerCoupon([deal], "sora", "different-kol"), false);
  assert.equal(canIssuePartnerCoupon([{ ...deal, scopeType: "SINGLE_PRODUCT" }], "sora", "kol"), false);
  assert.equal(canIssuePartnerCoupon([{ ...deal, status: "PENDING" }], "sora", "kol"), false);
  assert.equal(canIssuePartnerCoupon([{ ...deal, closedAt: "2026-11-27T00:00:00Z" }], "sora", "kol"), false);
});

test("quick coupon issuance validates the code, discount, cap and expiry", () => {
  const input = {
    code: " maianh10 ", discountValue: "10", maximumDiscountAmount: "50000",
    expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
  };
  assert.equal(QuickCouponIssueSchema.parse(input).code, "MAIANH10");
  for (const patch of [
    { code: "1234" }, { discountValue: "2" }, { discountValue: "21" },
    { maximumDiscountAmount: "0" }, { expiresAt: "2020-01-01T00:00:00Z" },
  ]) assert.equal(QuickCouponIssueSchema.safeParse({ ...input, ...patch }).success, false);
});

test("coupon proposals display approved partnerships while keeping eligibility from the server", () => {
  const eligible = { id: "sora", name: "Sora" };
  const partner = { id: "eco", name: "EcoLiving" };
  assert.deepEqual(
    couponProposalStores([eligible], [
      { status: "APPROVED", store: { id: eligible.id, name: "Tên cũ" } },
      { status: "APPROVED", store: partner },
      { status: "PENDING", store: { id: "pending", name: "Chờ phản hồi" } },
      { status: "APPROVED", store: null },
    ]),
    [{ ...eligible, eligible: true }, { ...partner, eligible: false }],
  );
});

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
  assert.equal(couponActions("COLLABORATOR", "PAUSED").togglePause, true);
  assert.equal(couponActions("COLLABORATOR", "BLOCKED").togglePause, false);
  assert.equal(couponActions("COLLABORATOR", "ACTIVE").remove, false);
  assert.equal(couponActions("SYSTEM_MANAGER", "BLOCKED").unblock, true);
  assert.equal(couponActions("SHOP_MANAGER", "BLOCKED").unblock, false);
});

test("KOL proposals normalize the code and validate the registered Shop and percentage", () => {
  const proposal = {
    storeId: "550e8400-e29b-41d4-a716-446655440000",
    code: "  thinh10  ",
    discountValue: "10",
    note: "Mã cho người theo dõi",
  };
  assert.equal(ProposalSchema.parse(proposal).code, "THINH10");
  const nameOnly = ProposalSchema.parse({ storeId: proposal.storeId, code: "THINH10" });
  assert.equal(nameOnly.note, undefined);
  assert.equal(nameOnly.discountValue, 10);
  assert.equal(ProposalSchema.parse({ ...proposal, note: "  " }).note, undefined);
  for (const patch of [
    { code: "12345" },
    { storeId: "wrong" },
    { discountValue: "101" },
    { discountValue: "NaN" },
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
