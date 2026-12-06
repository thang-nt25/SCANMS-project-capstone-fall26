import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { EscrowReport, EscrowMovements, escrowAmounts, incomeLabels } from "../src/features/payouts/escrow-contract";
import { Creator, isNewCreator } from "../src/features/cooperation/creator-directory";
import { sponsorshipQuote, sponsorshipTime } from "../src/features/shop/sponsorship-contract";

test("mixed refund order preserves recorded standard and Deal amounts instead of summing refunded products", () => {
  const report = EscrowReport.parse({ total: 1, holdDays: 14, pendingAmount: "30800", items: [{
    id: "c1", commissionAmount: "73700", baseCommissionAmount: "30800", pendingStandardAmount: "30800", pendingDealAmount: "14000", dealBonusAmount: "14000", order: {
      id: "o1", store: { name: "Sora" }, orderItems: [
        { id: "i1", quantity: 1, unitPrice: "390000", product: { title: "Serum 21.5%" }, incomeState: "REFUNDED", remainingQuantity: 0 },
        { id: "i2", quantity: 1, unitPrice: "280000", product: { title: "Serum 15%" }, incomeState: "ELIGIBLE", remainingQuantity: 1 },
      ],
    },
  }] });
  assert.deepEqual(escrowAmounts(report.items[0]), { standard: "30800", deal: "14000" });
  assert.match(incomeLabels.REFUNDED, /Không tính/);
});
test("legacy Deal without movement snapshots never fabricates wallet balances", () => {
  const result = EscrowMovements.parse({ items: [], total: 0, limit: 10, dealHold: { amount: "15000", status: "PENDING_KPI", isHeld: true }, dealMovements: [] });
  assert.equal(result.dealMovements?.length, 0);
  assert.equal(result.dealHold?.isHeld, true);
});
test("directory retains actual Silver and uses approval time rather than account creation", () => {
  const row = Creator.parse({ id: "kol", fullName: "Yến Nhi", email: "kol@example.com", collaboratorJoinedAt: "2026-12-01T00:00:00Z", collaboratorProfile: { tier: { name: "Bạc" } } });
  assert.equal(row.collaboratorProfile?.tier?.name, "Bạc");
  assert.equal(isNewCreator(row.collaboratorJoinedAt, Date.parse("2026-12-03T00:00:00Z")), true);
  assert.equal(isNewCreator(null), false);
  assert.equal(isNewCreator("2026-12-04", Date.parse("2026-12-03")), false);
});
test("sponsorship quote uses Vietnam wall time, rounds billing periods and rejects past or reversed schedules", () => {
  const pricing = { dailyRate: 100000, billingHours: 24, minHours: 1, maxDays: 30 };
  assert.equal(sponsorshipTime("2026-12-05T10:00"), Date.parse("2026-12-05T03:00Z"));
  assert.equal(sponsorshipQuote("2026-12-05T10:00", "2026-12-06T10:01", pricing, Date.parse("2026-12-03")), 200000);
  assert.throws(() => sponsorshipQuote("2026-12-01T10:00", "2026-12-02T10:00", pricing, Date.parse("2026-12-03")));
  assert.throws(() => sponsorshipQuote("2026-12-06T10:00", "2026-12-05T10:00", pricing, Date.parse("2026-12-03")));
});
test("mobile waybill creation exposes only TEST and customer wallet has no demo topup mutation", () => {
  const source = (file: string) => readFileSync(new URL(`../src/features/${file}`, import.meta.url), "utf8");
  assert.doesNotMatch(source("orders/FulfillmentForm.tsx") + source("samples/SamplesScreen.tsx"), /environment:\s*"LIVE"|create\("LIVE"\)/);
  assert.doesNotMatch(source("wallets/WalletTopUpPanel.tsx") + source("wallets/useWalletTopUp.ts"), /top-up-demo/);
});
