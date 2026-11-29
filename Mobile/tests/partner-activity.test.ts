import test from "node:test";
import assert from "node:assert/strict";
import { parseCouponCard, partnershipPreview } from "../src/features/chat/deal-card";
import { partnerActivity, recentPartners } from "../src/features/cooperation/partner-activity";
import { groupByStore } from "../src/features/marketing/store-groups";
import { ConversationSchema, CooperationSchema } from "../src/types/contracts";

const payload = JSON.stringify({ type: "COUPON_PROPOSAL", couponId: "1244ee8a-597b-4362-8c55-5abf5bcbd506", code: "TUAN5", scopeType: "PRODUCTS", productNames: ["Serum"], status: "PENDING_APPROVAL" });
const relation = (id: string, storeId: string, createdAt: string) => CooperationSchema.parse({ id, storeId, collaboratorId: "kol", status: "APPROVED", requestedByKol: false, createdAt });
const conversation = ConversationSchema.parse({ id: "chat", store: { id: "sora", name: "Sora" }, collaborator: { id: "kol" }, _count: { chatMessages: 2 }, lastMessageAt: "2026-11-29T10:00:00Z", chatMessages: [{ senderId: "kol", messageText: payload, createdAt: "2026-11-29T10:00:00Z" }] });

test("coupon proposal is recognized and previews readable code rather than JSON", () => {
  assert.deepEqual(parseCouponCard(payload)?.productNames, ["Serum"]);
  assert.equal(partnershipPreview(payload), "Mã ưu đãi · TUAN5");
  assert.equal(parseCouponCard('{"type":"COUPON_PROPOSAL","couponId":"wrong"}'), null);
  assert.equal(parseCouponCard("{broken"), null);
  assert.equal(partnershipPreview("Hello"), "Hello");
});
test("latest conversation or new partnership sorts first without crossing store boundaries", () => {
  const old = relation("old", "sora", "2026-11-01T00:00:00Z");
  const other = relation("other", "vela", "2026-11-28T00:00:00Z");
  const newest = relation("new", "aura", "2026-11-29T11:00:00Z");
  const items = [old, other, newest];
  assert.deepEqual(recentPartners(items, [conversation], "shop").map(item => item.id), ["new", "old", "other"]);
  assert.deepEqual(items.map(item => item.id), ["old", "other", "new"]);
  assert.equal(partnerActivity(other, [conversation], "shop").unread, 0);
  assert.equal(partnerActivity(old, [conversation], "shop").unread, 2);
  assert.equal(partnerActivity(old, [conversation], "shop").preview, "Mã ưu đãi · TUAN5");
});
test("store grouping keeps all records and separates stores with the same display name", () => {
  const items = [{ id: "a", name: "Shop" }, { id: "b", name: "Shop" }, { id: "a", name: "Shop" }];
  assert.deepEqual(groupByStore(items, item => item).map(group => group.items.length), [2, 1]);
});
