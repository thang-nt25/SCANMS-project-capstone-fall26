import assert from "node:assert/strict";
import test from "node:test";
import { merchantPartnerAlerts } from "../src/features/cooperation/merchant-partner-alerts";
import { ConversationSchema, CooperationSchema, DealSchema } from "../src/types/contracts";

const store = { id: "shop", name: "Shop" };
const kol = { id: "kol", fullName: "KOL" };
const pending = CooperationSchema.parse({
  id: "request", storeId: store.id, collaboratorId: kol.id, collaborator: kol,
  requestedByKol: true, status: "PENDING", createdAt: "2026-11-27T11:00:00Z",
});
const unread = ConversationSchema.parse({
  id: "thread", store, collaborator: kol, _count: { chatMessages: 3 },
  lastMessageAt: "2026-11-29T11:00:00Z",
});
const incoming = DealSchema.parse({
  id: "deal", status: "PENDING", initiatorRole: "COLLABORATOR", proposedCommissionRate: 16,
  store, collaborator: kol, createdAt: "2026-11-28T11:00:00Z",
});

test("combines unread messages and pending requests into one alert per KOL", () => {
  const alerts = merchantPartnerAlerts(store.id, [pending], [unread], [incoming]);
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0].unread, 3);
  assert.equal(alerts[0].conversation?.id, "thread");
  assert.equal(alerts[0].request?.id, "request");
  assert.deepEqual(alerts[0].deals.map(deal => deal.id), ["deal"]);
});

test("shows KOLs without a relationship and excludes read, handled and out-of-store items", () => {
  const alerts = merchantPartnerAlerts(store.id,
    [{ ...pending, requestedByKol: false }],
    [{ ...unread, customer: kol }, { ...unread, store: { ...store, id: "other" } }, { ...unread, _count: { chatMessages: 0 } }],
    [{ ...incoming, status: "APPROVED" }, { ...incoming, initiatorRole: "SHOP_MANAGER" },
      { ...incoming, id: "new", collaborator: { id: "new-kol", fullName: "New KOL" } }],
  );
  assert.deepEqual(alerts.map(alert => alert.id), ["new-kol"]);
  assert.deepEqual(alerts[0].deals.map(deal => deal.id), ["new"]);
});
