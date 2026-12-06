import assert from "node:assert/strict";
import test from "node:test";
import { ShopDisputeResponseSchema } from "../src/features/returns/shop-dispute-response";

test("Shop dispute form trims explanation and splits proof URLs", () => {
  const body = ShopDisputeResponseSchema.parse({
    storeResponse: "  Đã kiểm tra hàng xuất kho  ",
    storeProofImages: "https://example.com/a.jpg, https://example.com/b.jpg\n",
  });
  assert.equal(body.storeResponse, "Đã kiểm tra hàng xuất kho");
  assert.deepEqual(body.storeProofImages, ["https://example.com/a.jpg", "https://example.com/b.jpg"]);
});

test("Shop dispute form rejects blank explanations and invalid evidence", () => {
  assert.equal(ShopDisputeResponseSchema.safeParse({ storeResponse: "  ", storeProofImages: "" }).success, false);
  assert.equal(ShopDisputeResponseSchema.safeParse({ storeResponse: "Giải trình", storeProofImages: "not-a-url" }).success, false);
});
