import test from "node:test";
import assert from "node:assert/strict";
import { parseCouponCard, partnershipPreview, sharedConversationDeals } from "../src/features/chat/deal-card";
import { partnerActivity, recentCollaboratorShops, recentPartners } from "../src/features/cooperation/partner-activity";
import { groupByStore } from "../src/features/marketing/store-groups";
import { ConversationSchema, CooperationSchema, DealSchema } from "../src/types/contracts";
import { partnershipStatus } from "../src/features/cooperation/partner-presentation";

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

test("approved cooperation never displays its historical invitation as a pending request", () => {
  const approved = relation("relation", "sora", "2026-11-01T00:00:00Z");
  assert.equal(partnershipStatus(approved), "Đã liên kết hợp tác");
  assert.equal(partnershipStatus({ ...approved, requestedByKol: true }), "Đã liên kết hợp tác");
  assert.equal(partnershipStatus({ ...approved, status: "PENDING" }), "Shop mời hợp tác · Chờ bạn phản hồi");
  assert.equal(partnershipStatus({ ...approved, status: "PENDING", requestedByKol: true }), "Chờ Shop duyệt yêu cầu hợp tác");
});

test("chat preserves the server total separately from unread count and coupon shop context", () => {
  const row = ConversationSchema.parse({ ...conversation, messageCount: 26 });
  assert.equal(row.messageCount, 26);
  assert.equal(row._count?.chatMessages, 2);
  assert.equal(parseCouponCard(JSON.stringify({ ...JSON.parse(payload), storeId: "sora" }))?.storeId, "sora");
});

test("conversation deal count excludes unshared shop deals, duplicates and foreign shops", () => {
  const id = "1244ee8a-597b-4362-8c55-5abf5bcbd506";
  const deal = DealSchema.parse({ id, status: "APPROVED", proposedCommissionRate: 15, store: { id: "sora", name: "Sora" } });
  const messages = ["EXCLUSIVE_DEAL_PROPOSAL", "EXCLUSIVE_DEAL_DECISION"].map(type => ({ messageText: JSON.stringify({ type, proposalId: id }) }));
  const result = sharedConversationDeals(messages, [deal, { ...deal, id: "unshared" }], "sora");
  assert.deepEqual(result.map(item => item.id), [id]);
  assert.deepEqual(sharedConversationDeals(messages, [deal], "vela"), []);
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

test("incoming deals stay scoped to the collaborator and shop and affect activity order", () => {
  const sora = relation("sora", "sora", "2026-11-01T00:00:00Z");
  const aura = relation("aura", "aura", "2026-11-28T00:00:00Z");
  const deal = DealSchema.parse({
    id: "pending", status: "PENDING", proposedCommissionRate: 15, createdAt: "2026-11-30T09:00:00Z",
    initiatedById: null, store: { id: "sora", name: "Sora" }, collaborator: { id: "kol" },
  });
  const unrelated = { ...deal, id: "other", collaborator: { id: "another-kol" } };
  const shopOffer = { ...deal, id: "offer", initiatedById: "shop" };
  assert.deepEqual(recentPartners([aura, sora], [], "shop", [deal]).map(item => item.id), ["sora", "aura"]);
  assert.deepEqual(partnerActivity(sora, [], "shop", [deal, unrelated, shopOffer]).waiting.map(item => item.id), ["pending"]);
  assert.deepEqual(partnerActivity(aura, [], "shop", [deal]).waiting, []);
  assert.deepEqual(partnerActivity(sora, [], "kol", [deal, shopOffer], "COLLABORATOR").waiting.map(item => item.id), ["offer"]);
});

test("KOL gets one card per shop ordered by actual messages or cooperation, including chat-only shops", () => {
  const sora = relation("sora", "sora", "2026-11-01T00:00:00Z");
  const aura = relation("aura", "aura", "2026-11-29T12:00:00Z");
  const newMessage = { ...conversation, id: "vela-chat", store: { id: "vela", name: "Vela" },
    lastMessageAt: "2026-11-29T13:00:00Z" };
  const emptyChat = { ...conversation, id: "empty", store: { id: "empty", name: "Empty" },
    lastMessageAt: "2026-11-29T14:00:00Z", chatMessages: [] };
  const newerDeal = DealSchema.parse({ id: "deal", status: "PENDING", proposedCommissionRate: 15,
    createdAt: "2026-11-30T14:00:00Z", store: { id: "sora", name: "Sora" } });
  const shops = recentCollaboratorShops([sora, aura], [emptyChat, conversation, newMessage], "kol", [newerDeal]);
  assert.deepEqual(shops.map(row => row.kind === "relationship" ? row.item.storeId : row.conversation.store.id), ["vela", "aura", "sora"]);
  assert.equal(partnerActivity(sora, [conversation], "kol", [newerDeal], "COLLABORATOR").messageIsLatest, true);
});
