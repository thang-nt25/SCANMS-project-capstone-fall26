import assert from "node:assert/strict";
import test from "node:test";
import { shopDashboardCsv, shopDashboardRange } from "../src/features/operations/shop-dashboard-report";

test("Shop custom range uses Vietnam day boundaries and rejects invalid calendar dates", () => {
  assert.match(shopDashboardRange("2026-11-01", "2026-11-29"), /startDate=2026-11-01T00%3A00%3A00%2B07%3A00/);
  assert.throws(() => shopDashboardRange("2026-02-30", "2026-03-01"));
  assert.throws(() => shopDashboardRange("2026-11-30", "2026-11-01"));
});

test("Shop CSV preserves Vietnamese and neutralizes spreadsheet formulas", () => {
  const csv = shopDashboardCsv([{ label: '=HYPERLINK("evil")', clicks: 1, orders: 2, revenue: 100000, commission: 10000, conversionRate: 2 }]);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.match(csv, /Thù lao KOL/);
  assert.match(csv, /"'=HYPERLINK\(""evil""\)"/);
});
