import assert from "node:assert/strict";
import test from "node:test";
import { promotionProposalInput } from "../src/features/pricing/pricing-inputs";

const input = { variantId: "", proposedPrice: "150000", budgetTotal: "1000000", startsAt: "2026-12-02T09:00", endsAt: "2026-12-04T18:30", reason: "Ưu đãi theo kế hoạch Shop" };

test("Shop promotion form sends Vietnam wall time with explicit offset", () => {
  const body = promotionProposalInput("product-1").parse(input);
  assert.equal(body.startsAt, "2026-12-02T09:00:00+07:00");
  assert.equal(body.endsAt, "2026-12-04T18:30:00+07:00");
  assert.equal(body.variantId, undefined);
});

test("Shop promotion form rejects reversed or malformed dates", () => {
  assert.equal(promotionProposalInput("product-1").safeParse({ ...input, endsAt: "2026-12-01T18:30" }).success, false);
  assert.equal(promotionProposalInput("product-1").safeParse({ ...input, startsAt: "02/12/2026" }).success, false);
});
