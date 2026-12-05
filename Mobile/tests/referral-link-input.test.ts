import test from "node:test";
import assert from "node:assert/strict";
import { createLinkInput, referralBrowserUrl } from "../src/features/marketing/referral-link-input";

test("KOL link creation requires product, channel and a useful label", () => {
  assert.deepEqual(createLinkInput.parse({ productId: "product", label: "  Review TikTok  ", channel: "TIKTOK" }), { productId: "product", label: "Review TikTok", channel: "TIKTOK" });
  for (const input of [
    { productId: "", label: "Review", channel: "TIKTOK" },
    { productId: "product", label: "", channel: "TIKTOK" },
    { productId: "product", label: "Review", channel: "UNKNOWN" },
  ]) assert.equal(createLinkInput.safeParse(input).success, false);
});

test("opening a QR in the browser preserves the public destination and tags the QR visit", () => {
  const link = "https://scanms.io.vn/r/DEMO?foo=bar&via=link";
  assert.equal(referralBrowserUrl(link, true), "https://scanms.io.vn/r/DEMO?foo=bar&via=qr");
  assert.equal(referralBrowserUrl(link), link);
  assert.throws(() => referralBrowserUrl("file:///demo", true));
  assert.throws(() => referralBrowserUrl("https://user:password@scanms.io.vn/r/DEMO", true));
});
