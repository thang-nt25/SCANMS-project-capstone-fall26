import test from "node:test";
import assert from "node:assert/strict";
import { ProductSchema, DealSchema } from "../src/types/contracts";
import { productRemuneration, productSampleState } from "../src/features/cooperation/kol-product-library";

const product = ProductSchema.parse({ id: "serum", title: "Serum", price: "390000", storeId: "sora", commissionRate: "14", sampleEnabled: true, sampleQuota: 3, sampleGrantedCount: 1 });
test("product remuneration matches the web product-specific approved deal", () => {
  const deal = DealSchema.parse({ id: "deal", productId: "serum", store: { id: "sora", name: "Sora" }, status: "APPROVED", proposedCommissionRate: 16 });
  assert.deepEqual(productRemuneration(product, [deal], "sora"), { rate: 16, amount: 62400 });
  for (const invalid of [{ ...deal, store: { id: "vela", name: "Vela" } }, { ...deal, productId: "other", scopeType: "STORE_WIDE" }, { ...deal, status: "PENDING" }]) {
    assert.equal(productRemuneration(product, [invalid], "sora")?.rate, 14);
  }
  assert.equal(productRemuneration(product, [{ ...deal, approvedCommissionRate: 18 }], "sora")?.rate, 18);
});
test("completed and active sample requests cannot be requested again", () => {
  for (const status of ["COMPLETED", "PENDING", "SHIPPED", "VIDEO_SUBMITTED"]) {
    assert.equal(productSampleState(product, [{ id: "sample", status, product: { id: "serum" } }], true, true).canRequest, false);
  }
  assert.equal(productSampleState(product, [], true, true).canRequest, true);
  assert.equal(productSampleState(product, [], true, false).canRequest, false);
  assert.equal(productSampleState(product, [], false, true).canRequest, false);
  assert.equal(productSampleState({ ...product, sampleGrantedCount: 3 }, [], true, true).canRequest, false);
});
