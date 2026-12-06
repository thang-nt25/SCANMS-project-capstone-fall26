import test from "node:test";
import assert from "node:assert/strict";
import { WalletSummarySchema, WalletDealProgressSchema } from "../src/features/wallets/wallet-contracts";
import { walletAllocation, walletStoreHasIncome } from "../src/features/wallets/wallet-allocation";
const base = {
  availableBalance: "0.30", pendingBalance: "0", conditionalDealEscrowBalance: "0.30",
  minimumWithdrawalAmount: "200000", canWithdraw: false, kycStatus: "VERIFIED",
  withdrawalTaxPolicy: { threshold: "0", rate: "0.1" },
  stores: [
    { storeId: "a", storeName: "A", availableBalance: "0.10", pendingBalance: "0", conditionalDealEscrowBalance: "0.1", isActive: true },
    { storeId: "b", storeName: "B", availableBalance: "0.20", pendingBalance: "0", conditionalDealEscrowBalance: "0.2", isActive: true },
  ],
};
test("wallet allocation matches cents exactly without float rounding", () => {
  assert.equal(walletAllocation(WalletSummarySchema.parse(base)).matches, true);
  assert.equal(walletAllocation(WalletSummarySchema.parse({ ...base, conditionalDealEscrowBalance: "267600" })).matches, false);
  assert.equal(walletAllocation(WalletSummarySchema.parse({ ...base, balanceConsistency: { requiresReview: true } })).matches, false);
});
test("unknown Deal allocation is not reported as zero or reconciled", () => {
  const wallet = WalletSummarySchema.parse({ ...base, stores: base.stores.map(({ conditionalDealEscrowBalance: _unusedAllocation, ...store }) => store) });
  assert.equal(walletAllocation(wallet).complete, false);
  assert.equal(walletAllocation(wallet).matches, false);
});
test("no-income status includes debt and held Deal income, independently of approved deals", () => {
  assert.equal(walletStoreHasIncome({ availableBalance: "0", pendingBalance: "0", conditionalDealEscrowBalance: "0" }), false);
  assert.equal(walletStoreHasIncome({ availableBalance: "0", pendingBalance: "0", conditionalDealEscrowBalance: "1" }), true);
  assert.equal(walletStoreHasIncome({ availableBalance: "-1", pendingBalance: "0" }), true);
});

test("wallet progress accepts order and revenue KPI without inventing missing progress", () => {
  const progress = { state: "ACTIVE", targetOrders: 31, completedOrders: 7, pendingOrders: 2, missingOrders: 24, percent: 22, endsAt: "2026-12-02T00:00:00Z", settlementEndsAt: "2026-12-16T00:00:00Z", vipRebateEscrow: 12500 };
  assert.equal(WalletDealProgressSchema.parse(progress).completedOrders, 7);
  assert.equal(WalletDealProgressSchema.parse({ ...progress, targetRevenue: 2000000, validRevenue: 500000, pendingRevenue: 100000 }).targetRevenue, 2000000);
  for (const patch of [{ completedOrders: undefined }, { percent: NaN }, { vipRebateEscrow: -1 }, { endsAt: "invalid" }]) {
    assert.equal(WalletDealProgressSchema.safeParse({ ...progress, ...patch }).success, false);
  }
});
