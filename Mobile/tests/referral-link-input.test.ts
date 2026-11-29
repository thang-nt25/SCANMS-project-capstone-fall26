import test from "node:test";
import assert from "node:assert/strict";
import { createLinkInput } from "../src/features/marketing/referral-link-input";

test("KOL link creation requires product, channel and a useful label", () => {
  assert.deepEqual(createLinkInput.parse({ productId: "product", label: "  Review TikTok  ", channel: "TIKTOK" }), { productId: "product", label: "Review TikTok", channel: "TIKTOK" });
  for (const input of [
    { productId: "", label: "Review", channel: "TIKTOK" },
    { productId: "product", label: "", channel: "TIKTOK" },
    { productId: "product", label: "Review", channel: "UNKNOWN" },
  ]) assert.equal(createLinkInput.safeParse(input).success, false);
});
