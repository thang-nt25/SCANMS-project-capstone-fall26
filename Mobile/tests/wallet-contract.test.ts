import test from "node:test";
import assert from "node:assert/strict";
import {
  WalletSummarySchema,
  TopUpAmountInput,
  TopUpSchema,
  isOpenTopUp,
  safePayosCheckout,
  WithdrawalRecordSchema,
} from "../src/features/wallets/wallet-contracts";
import { paymentQrImage } from "../src/features/wallets/payment-qr";
import { estimateOperatingFee, payoutDeduction } from "../src/features/payouts/payout-deduction";

const summary = {
  availableBalance: "1500000.00",
  pendingBalance: "0.00",
  minimumWithdrawalAmount: "200000.00",
  canWithdraw: false,
  kycStatus: "UNVERIFIED",
  stores: [],
  bankAccount: null,
  withdrawalTaxPolicy: { threshold: "0.00", rate: "0.10" },
};
test("new payouts deduct 10% at every amount with the API's rounding", () => {
  assert.equal(estimateOperatingFee("400000"), 40000);
  assert.equal(estimateOperatingFee("200005.00"), 20001);
  assert.equal(estimateOperatingFee("200000.05"), 20000.01);
  assert.equal(estimateOperatingFee(""), 0);
});

test("withdrawal history retains the recorded operating fee and supports legacy tax", () => {
  const base = { id: "payout", status: "APPROVED", createdAt: "2026-12-04T00:00:00Z", amount: "400000", netAmount: "360000" };
  const fee = WithdrawalRecordSchema.parse({ ...base, operatingFeeAmount: "40000", taxAmount: "0" });
  assert.deepEqual(payoutDeduction(fee, true), { label: "Phí vận hành mô phỏng", amount: "40000" });
  const historical = WithdrawalRecordSchema.parse({ ...base, taxAmount: "40000" });
  assert.deepEqual(payoutDeduction(historical), { label: "Thuế đã khấu trừ", amount: "40000" });
});
test("wallet accepts the actual Prisma Decimal tax policy instead of rejecting the whole summary", () => {
  const actual = WalletSummarySchema.parse(summary);
  assert.equal(actual.availableBalance, "1500000.00");
  assert.equal(Number(actual.withdrawalTaxPolicy.rate) * 100, 10);
  assert.equal(
    WalletSummarySchema.parse({
      ...summary,
      withdrawalTaxPolicy: { threshold: 2000000, rate: 0.1 },
    }).withdrawalTaxPolicy.threshold,
    2000000,
  );
});

test("KOL wallet preserves all four balances, per-shop escrow and reconciliation warnings", () => {
  const wallet = WalletSummarySchema.parse({ ...summary,
    availableBalance: "330501.00", pendingBalance: "14600.00",
    conditionalDealEscrowBalance: "267600.00", lockedPayoutBalance: "400000.00",
    earningsReviewRequired: true, balanceConsistency: { requiresReview: true },
    cooperationStores: [{ storeId: "sora", storeName: "Sora", status: "APPROVED", availableBalance: "330501.00", pendingBalance: "14600.00", conditionalDealEscrowBalance: "267600.00" }],
  });
  assert.equal(wallet.conditionalDealEscrowBalance, "267600.00");
  assert.equal(wallet.lockedPayoutBalance, "400000.00");
  assert.equal(wallet.cooperationStores?.[0].conditionalDealEscrowBalance, "267600.00");
  assert.equal(wallet.balanceConsistency?.requiresReview, true);
  assert.equal(WalletSummarySchema.parse(summary).lockedPayoutBalance, undefined);
  for (const value of ["bad", "", -1]) {
    assert.equal(WalletSummarySchema.safeParse({ ...summary, conditionalDealEscrowBalance: value }).success, false);
  }
});
test("wallet rejects invalid financial values rather than coercing missing data to zero", () => {
  for (const value of ["", "not-a-number", null, undefined, Infinity])
    assert.equal(
      WalletSummarySchema.safeParse({ ...summary, availableBalance: value })
        .success,
      false,
    );
  assert.equal(
    WalletSummarySchema.safeParse({
      ...summary,
      withdrawalTaxPolicy: { threshold: "0", rate: "1.1" },
    }).success,
    false,
  );
});
test("clawback debt stays visible as a negative balance and does not invent withdrawal permission", () => {
  const actual = WalletSummarySchema.parse({
    ...summary,
    availableBalance: "-10000.00",
  });
  assert.equal(actual.availableBalance, "-10000.00");
  assert.equal(actual.canWithdraw, false);
});
test("top-up requires an integer VND amount within backend payOS limits", () => {
  for (const value of ["10000", " 100000 ", "50000000"])
    assert.equal(typeof TopUpAmountInput.parse(value), "number");
  for (const value of [
    "0",
    "9999",
    "50000001",
    "-10000",
    "10000.5",
    "1e5",
    "100.000",
    "",
  ])
    assert.equal(TopUpAmountInput.safeParse(value).success, false);
});
test("checkout URLs cannot use another host, credentials, a port or an unsafe scheme", () => {
  assert.equal(
    safePayosCheckout("https://pay.payos.vn/web/abc"),
    "https://pay.payos.vn/web/abc",
  );
  for (const url of [
    "https://pay.payos.vn.attacker.test/",
    "https://pay.payos.vn@attacker.test/",
    "https://name:secret@pay.payos.vn/",
    "https://pay.payos.vn:8443/",
    "http://pay.payos.vn/",
    "javascript:alert(1)",
    "bad",
    null,
  ])
    assert.equal(safePayosCheckout(url), null);
});
test("only open payment states are eligible for polling and cancellation", () => {
  for (const status of [
    "CREATING",
    "PENDING",
    "UNDERPAID",
    "PROCESSING",
  ] as const)
    assert.equal(isOpenTopUp(status), true);
  for (const status of ["PAID", "CANCELLED", "EXPIRED", "FAILED"] as const)
    assert.equal(isOpenTopUp(status), false);
  assert.equal(
    TopUpSchema.shape.status.safeParse("SUCCESS_FROM_REDIRECT").success,
    false,
  );
});
test("payment QR is generated locally as an embedded image and preserves UTF-8 input", () => {
  const image = paymentQrImage("SCANMS TEST 100000");
  assert.ok(image.startsWith("data:image/gif;base64,"));
  assert.ok(
    Buffer.from(image.split(",")[1], "base64")
      .subarray(0, 6)
      .toString()
      .startsWith("GIF"),
  );
  assert.notEqual(paymentQrImage("NẠP VÍ"), paymentQrImage("NAP VI"));
  assert.throws(() => paymentQrImage(""));
});
