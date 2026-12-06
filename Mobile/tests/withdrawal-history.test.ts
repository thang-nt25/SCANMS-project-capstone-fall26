import test from "node:test";
import assert from "node:assert/strict";
import { WithdrawalRecordSchema } from "../src/features/wallets/wallet-contracts";
import { payoutDisplayCode } from "../src/features/wallets/withdrawal-presentation";
test("withdrawal display code matches web and Vietnam day boundary", () => {
  assert.equal(payoutDisplayCode("0932db30-0000-0000-0000-000000000000", "2026-11-15T15:00:00Z"), "RT-20261115-0932DB30");
  assert.equal(payoutDisplayCode("abcd1234-0000", "2026-11-15T18:00:00Z"), "RT-20261116-ABCD1234");
});
test("withdrawal preserves tax snapshots and actual refunded amounts without recalculation", () => {
  const base = { id: "id", status: "APPROVED", amount: "1000000", netAmount: "900000", taxAmount: "100000", taxCalculated: true, createdAt: "2026-11-15T15:00:00Z", store: null };
  assert.equal(WithdrawalRecordSchema.parse(base).taxCalculated, true);
  const legacy = WithdrawalRecordSchema.parse({ ...base, netAmount: "0", taxAmount: "0", taxCalculated: false });
  assert.equal(legacy.taxCalculated, false);
  const rejected = WithdrawalRecordSchema.parse({ ...base, status: "REJECTED", refundedAmount: "1000000", rejectedReason: "Sai tài khoản" });
  assert.equal(rejected.refundedAmount, "1000000");
  assert.equal(rejected.rejectedReason, "Sai tài khoản");
});
