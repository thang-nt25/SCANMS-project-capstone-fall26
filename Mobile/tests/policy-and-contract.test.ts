import test from "node:test";
import assert from "node:assert/strict";
import {
  canRespondToDeal,
  DealCommitmentSchema,
  DealInputSchema,
  dealKpiDisplay,
} from "../src/features/deals/deal-policy";
import {
  ProductInputSchema,
  validEan13,
} from "../src/features/catalog/product-input";
import { BootstrapSchema, RoleSchema } from "../src/types/contracts";
import { ROLE_TABS } from "../src/navigation/role-tabs";
import { canReviewVipExceptions } from "../src/features/workspace/policy";
import { mergeMessages } from "../src/services/realtime/messages";
import { validateInput } from "../src/utils/validate-input";
test("KOL starts at overview and has five task-specific destinations", () => {
  assert.deepEqual(ROLE_TABS.COLLABORATOR, [
    "workspace",
    "marketing",
    "cooperation",
    "wallet",
    "account",
  ]);
  for (const role of RoleSchema.options.filter(
    (role) => role !== "COLLABORATOR",
  )) {
    assert.ok(!ROLE_TABS[role].includes("marketing"));
    assert.ok(!ROLE_TABS[role].includes("wallet"));
  }
});
test("Manager cannot access admin-only users or exception tabs", () => {
  assert.ok(!ROLE_TABS.SYSTEM_MANAGER.includes("users"));
  assert.ok(!ROLE_TABS.SYSTEM_MANAGER.includes("exceptions"));
  assert.ok(ROLE_TABS.SYSTEM_ADMIN.includes("users"));
  assert.ok(canReviewVipExceptions("SYSTEM_ADMIN"));
  assert.equal(canReviewVipExceptions("SYSTEM_MANAGER"), false);
  for (const role of RoleSchema.options)
    assert.ok(ROLE_TABS[role].includes("account"));
});
test("only the counterparty can respond to a pending VIP agreement", () => {
  assert.equal(
    canRespondToDeal("COLLABORATOR", "PENDING", "SHOP_MANAGER"),
    true,
  );
  assert.equal(
    canRespondToDeal("SHOP_MANAGER", "PENDING", "COLLABORATOR"),
    true,
  );
  for (const role of RoleSchema.options)
    assert.equal(canRespondToDeal(role, "APPROVED", "COLLABORATOR"), false);
  assert.equal(
    canRespondToDeal("SHOP_MANAGER", "PENDING", "SHOP_MANAGER"),
    false,
  );
  assert.equal(
    canRespondToDeal("SYSTEM_MANAGER", "PENDING", "COLLABORATOR"),
    false,
  );
});
const deal = {
  productId: "98fc42f4-f231-4f41-9d2a-95d0314cb285",
  proposedCommissionRate: "20",
  targetOrders: "30",
  commitmentDays: "14",
  salesCommitment: "Video review and sales campaign",
  videoReviewCommitment: true,
  scopeType: "SINGLE_PRODUCT",
};
test("VIP uses an integer order KPI and rates above 16 while rejecting rates beyond 25", () => {
  assert.equal(DealInputSchema.parse(deal).proposedCommissionRate, 20);
  assert.equal(
    DealInputSchema.safeParse({ ...deal, proposedCommissionRate: 26 }).success,
    false,
  );
  assert.equal(
    DealInputSchema.safeParse({ ...deal, targetOrders: 0 }).success,
    false,
  );
  for (const targetOrders of [1.5, -1, "", undefined])
    assert.equal(
      DealInputSchema.safeParse({ ...deal, targetOrders }).success,
      false,
    );
  assert.equal(
    DealInputSchema.safeParse({
      ...deal,
      targetOrders: undefined,
      targetRevenue: 1000000,
    }).success,
    false,
  );
});
test("VIP commitment shows a Vietnamese message for short or whitespace-only input", () => {
  for (const value of ["", "    ", "  ABC  "]) {
    const result = DealCommitmentSchema.safeParse(value);
    assert.equal(result.success, false);
    if (!result.success) {
      assert.equal(result.error.issues[0].message, "Nhập ít nhất 5 ký tự cho kế hoạch hợp tác.");
    }
  }
  assert.equal(DealInputSchema.parse({ ...deal, salesCommitment: "  ABCDE  " }).salesCommitment, "ABCDE");
  assert.equal(DealCommitmentSchema.safeParse("a".repeat(1000)).success, true);
  assert.equal(DealCommitmentSchema.safeParse("a".repeat(1001)).success, false);
});
test("VIP display preserves the KPI unit of existing agreements", () => {
  assert.deepEqual(
    dealKpiDisplay({ targetOrders: 30, targetRevenue: 1000000 }),
    { label: "KPI số đơn", value: "30 đơn" },
  );
  assert.deepEqual(dealKpiDisplay({ targetRevenue: 1000000 }), {
    label: "KPI doanh thu (cũ)",
    value: "1.000.000 đ",
  });
  assert.equal(dealKpiDisplay({}).value, "Chưa có dữ liệu");
});
test("group scope needs at least two distinct products", () => {
  assert.equal(
    DealInputSchema.safeParse({
      ...deal,
      scopeType: "SELECTED_PRODUCTS",
      productIds: [deal.productId],
    }).success,
    false,
  );
  assert.equal(
    DealInputSchema.safeParse({
      ...deal,
      scopeType: "SELECTED_PRODUCTS",
      productIds: [deal.productId, "91545028-6b04-44e1-b2c1-b99701d9abe1"],
    }).success,
    true,
  );
});

test("new mobile VIP proposals cannot use a whole-store scope", () => {
  assert.equal(DealInputSchema.safeParse({ ...deal, scopeType: "STORE_WIDE" }).success, false);
});
test("validates EAN-13 using the checksum, not just the digit count", () => {
  assert.equal(validEan13("8938505974196"), false);
  assert.equal(validEan13("4006381333931"), true);
  assert.equal(validEan13("4006381333932"), false);
  assert.equal(validEan13("123"), false);
});
test("invalid product input shows local field errors rather than pretending the server failed", () => {
  assert.throws(() => validateInput(ProductInputSchema, {}), /title/);
});
test("product submission requires one valid evidence link or image across both evidence groups", () => {
  const product = {
    storeId: "91545028-6b04-44e1-b2c1-b99701d9abe1",
    title: "QA Product", sku: "QA-1", categoryName: "Thiết bị điện tử & Phụ kiện",
    description: "QA product submission", ingredients: "ABS", origin: "Việt Nam",
    labelInfo: "Nhãn mẫu QA", imageUrl: "https://example.com/cover.png", subImages: [],
    barcode: "4006381333931", packageWeight: 250, packageLength: 15,
    packageWidth: 10, packageHeight: 5, price: 150000, floorPrice: 100000, stockQuantity: 2,
    isAffiliateEnabled: true, sampleEnabled: false, sampleQuota: 0,
    variants: [{ name: "Mẫu A", sku: "QA-1-A", price: 150000, floorPrice: 100000, stockQuantity: 2,
      imageUrl: "https://example.com/cover.png", attributes: { model: "A" } }],
  };
  const proof = ["https://example.com/qa-proof.png"];
  assert.throws(
    () => validateInput(ProductInputSchema, { ...product, originProofLinks: [], labelProofLinks: [] }),
    /Thêm ít nhất một link hoặc ảnh minh chứng/,
  );
  for (const [originProofLinks, labelProofLinks] of [[proof, []], [[], proof]]) {
    assert.equal(ProductInputSchema.safeParse({ ...product, originProofLinks, labelProofLinks }).success, true);
  }
  assert.equal(ProductInputSchema.safeParse({ ...product, originProofLinks: [], labelProofLinks: [], originProofImages: proof }).success, true);
  assert.equal(ProductInputSchema.safeParse({ ...product, originProofLinks: [], labelProofLinks: [], labelProofImages: proof }).success, true);
});
test("chat reconnect merges duplicate IDs, preserves order, excludes another conversation", () => {
  const a = {
    id: "1",
    conversationId: "a",
    senderId: "sender",
    createdAt: "2026-11-02T00:00:00Z",
    messageText: "first",
  };
  const b = { ...a, id: "2", createdAt: "2026-11-02T00:01:00Z" };
  assert.deepEqual(
    mergeMessages(
      [
        [b, a],
        [a, { ...b, id: "secret", conversationId: "other" }],
      ],
      "a",
    ).map((item) => item.id),
    ["1", "2"],
  );
});
test("bootstrap rejects invented role aliases and missing live assignment contract", () => {
  assert.equal(RoleSchema.safeParse("ADMIN").success, false);
  assert.equal(RoleSchema.safeParse("KOL").success, false);
  assert.equal(
    BootstrapSchema.safeParse({ contractVersion: 1 }).success,
    false,
  );
});
