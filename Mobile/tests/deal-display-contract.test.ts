import test from "node:test";
import assert from "node:assert/strict";
import { DealSchema } from "../src/types/contracts";
import { pendingConversationDeals } from "../src/features/chat/deal-card";

test("VIP contract retains product thumbnail, scope and timing from backend", () => {
  const deal = DealSchema.parse({ id: "deal", status: "PENDING_ADMIN_APPROVAL", proposedCommissionRate: 20, targetRevenue: 100000000, commitmentDays: 14, scopeType: "SELECTED_PRODUCTS", scopeProducts: [{ productId: "one" }, { productId: "two" }], product: { title: "Sản phẩm", imageUrl: "/assets/product.jpg" }, createdAt: "2026-11-05T01:00:00.000Z", commitmentStartedAt: null, commitmentEndsAt: null });
  assert.equal(deal.product?.imageUrl, "/assets/product.jpg");
  assert.equal(deal.scopeProducts?.length, 2);
  assert.equal(deal.commitmentStartedAt, null);
  assert.equal(deal.createdAt, "2026-11-05T01:00:00.000Z");
});
test("older VIP responses without thumbnails or dates stay usable", () => {
  const deal = DealSchema.parse({ id: "legacy", status: "PENDING", proposedCommissionRate: "14", product: { title: "Mẫu cũ" } });
  assert.equal(deal.product?.imageUrl, undefined);
  assert.equal(deal.commitmentEndsAt, undefined);
});

test("chat pins only actionable deals shared in that conversation", () => {
  const entries = [
    ["11111111-1111-4111-8111-111111111111", "PENDING", "sora", null],
    ["22222222-2222-4222-8222-222222222222", "PENDING_ADMIN_APPROVAL", "sora", null],
    ["33333333-3333-4333-8333-333333333333", "APPROVED", "sora", null],
    ["44444444-4444-4444-8444-444444444444", "PENDING", "aura", null],
    ["55555555-5555-4555-8555-555555555555", "PENDING", "sora", "2026-12-04T00:00:00Z"],
    ["66666666-6666-4666-8666-666666666666", "PENDING", "sora", null],
  ];
  const deals = entries.map(([id, status, store, closedAt]) =>
    DealSchema.parse({ id, status, store: { id: store, name: store }, closedAt, proposedCommissionRate: 14 }),
  );
  const messages = deals.slice(0, -1).map(deal => ({
    messageText: JSON.stringify({ type: "EXCLUSIVE_DEAL_PROPOSAL", proposalId: deal.id }),
  }));
  assert.deepEqual(pendingConversationDeals(messages, deals, "sora"), deals.slice(0, 2));
  assert.deepEqual(pendingConversationDeals(messages, [{ ...deals[0], status: "APPROVED" }], "sora"), []);
});
