import test from "node:test";
import assert from "node:assert/strict";
import { fulfillmentStage } from "../src/features/orders/fulfillment-policy";
import {
  canAccessTaxCertificate,
  isPdfHeader,
  vietnamIssuedAt,
} from "../src/features/payouts/tax-document-policy";
import { canOpenModule } from "../src/features/workspace/policy";

test("only confirmed pending orders can create a GHN waybill", () => {
  const pending = {
    status: "PENDING",
    shopConfirmedAt: null,
    trackingNumber: null,
  };
  assert.equal(fulfillmentStage(pending), "confirm");
  const confirmed = { ...pending, shopConfirmedAt: "2026-11-29T02:00:00Z" };
  assert.equal(fulfillmentStage(confirmed), "create");
  assert.equal(
    fulfillmentStage({ ...confirmed, trackingNumber: "GHN123456" }),
    "manual",
  );
  assert.equal(fulfillmentStage({ ...confirmed, status: "SHIPPING" }), "delivered");
  for (const status of ["UNPAID", "DELIVERED", "CANCELLED"])
    assert.equal(fulfillmentStage({ ...confirmed, status }), null);
});

test("tax certificates belong to actual taxed payouts and operations can open the report", () => {
  assert.equal(
    canAccessTaxCertificate({ taxAmount: "20000", transferProvider: "MANUAL" }),
    true,
  );
  assert.equal(canAccessTaxCertificate({ taxAmount: 0 }), false);
  assert.equal(
    canAccessTaxCertificate({
      taxAmount: 20000,
      transferProvider: "BIDV_SANDBOX",
    }),
    false,
  );
  assert.equal(
    canAccessTaxCertificate({ taxAmount: 20000, bankRefCode: "SBX-OLD" }),
    false,
  );
  for (const role of ["SYSTEM_MANAGER", "SYSTEM_ADMIN"] as const)
    assert.equal(canOpenModule(role, "finance-reports"), true);
  for (const role of ["CUSTOMER", "COLLABORATOR", "SHOP_MANAGER"] as const)
    assert.equal(canOpenModule(role, "finance-reports"), false);
});

test("issued dates reject invalid calendar days and preserve the Vietnam date", () => {
  assert.equal(vietnamIssuedAt("29/02/2024"), "2024-02-29T00:00:00+07:00");
  for (const invalid of [
    "29/02/2026",
    "31/04/2026",
    "01/13/2026",
    "1/1/2026",
    "2026-11-29",
  ])
    assert.equal(vietnamIssuedAt(invalid), null);
});

test("the selected tax file must start with a PDF signature", () => {
  assert.equal(isPdfHeader(Buffer.from("%PDF-1.7")), true);
  assert.equal(isPdfHeader(Buffer.from("not a pdf")), false);
  assert.equal(isPdfHeader(Buffer.from("%PDF")), false);
});
