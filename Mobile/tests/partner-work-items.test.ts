import test from "node:test";
import assert from "node:assert/strict";
import { includeChatPartners, partnerWorkActivity } from "../src/features/cooperation/partner-work-items";
import { ConversationSchema, CooperationSchema } from "../src/types/contracts";

test("sample and coupon notices stay within the selected shop and collaborator", () => {
  const rows = [
    { storeId: "sora", collaboratorId: "nhi", status: "VIDEO_SUBMITTED", updatedAt: "2026-11-29T12:00:00Z" },
    { storeId: "sora", collaboratorId: "other", status: "PENDING" },
    { storeId: "aura", collaboratorId: "nhi", status: "PENDING" },
    { storeId: "sora", collaboratorId: "nhi", status: "COMPLETED" },
  ];
  const coupons = [{ storeId: "sora", collaboratorId: "nhi" }, { storeId: "aura", collaboratorId: "nhi" }];
  const activity = partnerWorkActivity("sora", "nhi", "SHOP_MANAGER", rows, coupons);
  assert.equal(activity.samples, 1);
  assert.equal(activity.coupons, 1);
  assert.equal(activity.time, Date.parse("2026-11-29T12:00:00Z"));
  assert.equal(partnerWorkActivity("sora", "nhi", "COLLABORATOR", rows, []).samples, 0);
  assert.equal(partnerWorkActivity("sora", "nhi", "COLLABORATOR", [{ ...rows[0], status: "REVISION_REQUIRED" }], []).samples, 1);
});

test("chat-only KOLs remain visible without replacing a real relationship or including customers", () => {
  const chat = ConversationSchema.parse({ id: "chat", store: { id: "sora", name: "Sora" },
    collaborator: { id: "nhi", fullName: "Nhi" }, chatMessages: [{ senderId: "nhi", createdAt: "2026-11-29T12:00:00Z" }] });
  assert.equal(includeChatPartners("sora", [], [chat, chat])[0].status, "UNCONNECTED");
  assert.equal(includeChatPartners("sora", [], [{ ...chat, customer: { id: "buyer" } }]).length, 0);
  assert.equal(includeChatPartners("aura", [], [chat]).length, 0);
  const relation = CooperationSchema.parse({ id: "real", storeId: "sora", collaboratorId: "nhi", status: "APPROVED", requestedByKol: false });
  assert.equal(includeChatPartners("sora", [relation], [chat])[0].id, "real");
});
