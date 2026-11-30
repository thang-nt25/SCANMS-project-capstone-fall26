import assert from "node:assert/strict";
import test from "node:test";
import { messageOf } from "../src/components/error-message";
import { parseMinimumConversion } from "../src/features/catalog/ai-matching-input";
import { matchesVietnameseSearch, normalizeVietnameseSearch } from "../src/utils/vietnamese-search";
import { parseDecimalInput } from "../src/utils/decimal-input";
import { DealInputSchema } from "../src/features/deals/deal-policy";

test("KOC search matches Vietnamese without accents and with decomposed accents", () => {
  const fullName = "Lê Hoàng Yến Nhi";
  assert.equal(normalizeVietnameseSearch(fullName.normalize("NFD")), "le hoang yen nhi");
  assert.equal(normalizeVietnameseSearch("  ĐỒNG   "), "dong");
  assert.ok(normalizeVietnameseSearch(fullName).includes(normalizeVietnameseSearch("Yen Nhi")));
  assert.equal(matchesVietnameseSearch(normalizeVietnameseSearch(" Do  Bep "), undefined, "Thiết bị & Đồ bếp"), true);
  assert.equal(matchesVietnameseSearch(normalizeVietnameseSearch("Không tồn tại"), null, fullName), false);
});

test("conversion accepts the Vietnamese decimal separator and rejects non-decimal input", () => {
  for (const value of ["2,5", "2.5", " 2,5 "]) assert.equal(parseMinimumConversion(value), 2.5);
  assert.equal(parseMinimumConversion(""), 0);
  assert.equal(parseMinimumConversion("15,0"), 15);
  for (const value of ["-1", "15,1", "2,5,1", "0xA", "1e1", "hai"]) {
    assert.equal(parseMinimumConversion(value), null);
  }
});

test("mobile translates technical errors but preserves Vietnamese business messages", () => {
  assert.equal(messageOf(new Error("Internal server error")), "Máy chủ đang gặp lỗi. Hãy thử lại sau.");
  assert.equal(messageOf("salesCommitment: Too small: expected string to have >=5 characters"),
    "Nội dung cam kết phải có ít nhất 5 ký tự.");
  const message = "Sản phẩm chưa được duyệt.";
  assert.equal(messageOf(new Error(message)), message);
});

test("a Vietnamese VIP rate above 16% is preserved for admin review", () => {
  const draft = {
    productId: "00000000-0000-4000-8000-000000000001",
    proposedCommissionRate: parseDecimalInput("16,5"),
    targetOrders: "30",
    commitmentDays: "14",
    salesCommitment: "Đánh giá sản phẩm",
    videoReviewCommitment: true,
    scopeType: "SINGLE_PRODUCT",
  };
  assert.equal(DealInputSchema.parse(draft).proposedCommissionRate, 16.5);
  const bad = DealInputSchema.safeParse({ ...draft, proposedCommissionRate: parseDecimalInput("16,5%") });
  assert.equal(bad.success, false);
  if (!bad.success) assert.equal(bad.error.issues[0].message, "Nhập tỷ lệ VIP từ 10 đến 25%.");
});
