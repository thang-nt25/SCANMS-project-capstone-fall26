import assert from "node:assert/strict";
import test from "node:test";
import { manualOrderSkuOptions } from "../src/features/orders/manual-order-options";

test("manual Shop order offers each active variant SKU and the base SKU only for products without variants", () => {
  const options = manualOrderSkuOptions([
    { id: "p1", title: "Áo", price: 200000, sku: "PARENT", variants: [
      { id: "v1", name: "S", price: 200000, stockQuantity: 2, sku: "SKU-S" },
      { id: "v2", name: "M", price: 210000, stockQuantity: 3, sku: "SKU-M" },
      { id: "v3", name: "L", price: 220000, stockQuantity: 0, sku: "SKU-L", isActive: false },
    ] },
    { id: "p2", title: "Túi", price: 90000, sku: "BAG" },
  ]);
  assert.deepEqual(options.map(item => item.value), ["SKU-S", "SKU-M", "BAG"]);
});
