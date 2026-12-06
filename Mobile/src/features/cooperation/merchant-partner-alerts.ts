import type { Conversation, Cooperation, Deal } from "../../types/contracts";
import { canRespondToDeal } from "../deals/deal-policy";

type PartnerAlert = {
  id: string;
  name: string;
  unread: number;
  conversation?: Conversation;
  deals: Deal[];
  request?: Cooperation;
  time: number;
  samples?: number; coupons?: number;
};

export function merchantPartnerAlerts(storeId: string, relationships: Cooperation[], conversations: Conversation[], deals: Deal[]) {
  const items = new Map<string, PartnerAlert>();
  const get = (id: string, name?: string | null) => {
    let item = items.get(id);
    if (!item) {
      item = { id, name: name || "KOL/KOC", unread: 0, deals: [], time: 0 };
      items.set(id, item);
    } else if (item.name === "KOL/KOC" && name) item.name = name;
    return item;
  };
  const stamp = (value?: string | null) => Date.parse(value || "") || 0;
  for (const row of relationships) {
    if (row.storeId !== storeId || row.status !== "PENDING" || !row.requestedByKol) continue;
    const item = get(row.collaboratorId, row.collaborator?.fullName);
    item.request = row;
    item.time = Math.max(item.time, stamp(row.updatedAt), stamp(row.createdAt));
  }
  for (const row of conversations) {
    const unread = row._count?.chatMessages || 0;
    if (row.customer || row.store.id !== storeId || !row.collaborator?.id || !unread) continue;
    const item = get(row.collaborator.id, row.collaborator.fullName);
    item.unread += unread;
    const time = stamp(row.lastMessageAt || row.chatMessages?.[0]?.createdAt);
    if (!item.conversation || time > stamp(item.conversation.lastMessageAt || item.conversation.chatMessages?.[0]?.createdAt))
      item.conversation = row;
    item.time = Math.max(item.time, time);
  }
  for (const row of deals) {
    const initiator = row.initiatorRole ?? (row.initiatedById ? "SHOP_MANAGER" : "COLLABORATOR");
    if (row.store?.id !== storeId || !row.collaborator?.id || !canRespondToDeal("SHOP_MANAGER", row.status, initiator)) continue;
    const item = get(row.collaborator.id, row.collaborator.fullName);
    item.deals.push(row);
    item.time = Math.max(item.time, stamp(row.createdAt));
  }
  return [...items.values()].sort((a, b) => b.time - a.time);
}
