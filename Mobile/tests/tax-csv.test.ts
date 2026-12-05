import assert from "node:assert/strict";
import test from "node:test";
import { taxCsv } from "../src/features/payouts/tax-csv";

test("tax CSV preserves Vietnamese headers and keeps names or bank references from becoming formulas", () => {
  const csv = taxCsv([{
    id: "RT-01", amount: "200000.00", taxAmount: "20000.00", netAmount: "180000.00",
    bankRefCode: " =SUM(1,2)", collaborator: { fullName: 'Tên "KOL"', collaboratorProfile: { taxCode: "0123" } },
  }]);
  assert.ok(csv.startsWith('\uFEFF"Mã chi trả"'));
  assert.ok(csv.includes('"Tên ""KOL"""'));
  assert.ok(csv.includes(`"' =SUM(1,2)"`));
  assert.ok(csv.includes('"0123","200000.00","20000.00","180000.00"'));
});
