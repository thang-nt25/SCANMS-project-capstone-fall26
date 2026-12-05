import type { Conversation, Cooperation, Deal, Role } from "../../types/contracts";
import { partnershipPreview } from "../chat/deal-card";
import { canRespondToDeal } from "../deals/deal-policy";

const timestamp = (value?: string | null) => value ? Date.parse(value) || 0 : 0;
const messageTime = (row?: Conversation) => row?.chatMessages?.[0]
  ? Math.max(timestamp(row.chatMessages[0].createdAt), timestamp(row.lastMessageAt))
  : 0;

export function partnerMessagePreview(conversation: Conversation | undefined, userId: string) {
  const last = conversation?.chatMessages?.[0];
  if (!last) return "";
  const content = last.messageText?.trim() ? partnershipPreview(last.messageText) : last.mediaName || "Tệp đính kèm";
  return last.senderId === userId ? `Bạn: ${content}` : content;
}

export function partnerActivity(item: Cooperation, rows: Conversation[], userId: string, deals: Deal[] = [], role: Role = "SHOP_MANAGER") {
  const conversation = rows.filter(row => !row.customer && row.store.id === item.storeId &&
    row.collaborator?.id === (role === "COLLABORATOR" ? userId : item.collaboratorId))
    .reduce<Conversation | undefined>((latest, row) => !latest || messageTime(row) > messageTime(latest) ? row : latest, undefined);
  const unread = conversation?._count?.chatMessages || 0;
  const partnerDeals = deals.filter(deal => deal.store?.id === item.storeId &&
    (role === "COLLABORATOR" || deal.collaborator?.id === item.collaboratorId));
  const waiting = partnerDeals.filter(deal => canRespondToDeal(
    role, deal.status, deal.initiatorRole ?? (deal.initiatedById ? "SHOP_MANAGER" : "COLLABORATOR"),
  ))
    .sort((a, b) => timestamp(b.createdAt) - timestamp(a.createdAt));
  const requestPending = item.status === "PENDING" && item.requestedByKol === (role === "SHOP_MANAGER");
  const cooperationTime = Math.max(timestamp(item.updatedAt), timestamp(item.createdAt));
  const latestMessageTime = messageTime(conversation);
  const time = Math.max(cooperationTime, latestMessageTime,
    ...partnerDeals.map(deal => role === "SHOP_MANAGER" ? timestamp(deal.createdAt) : 0));
  return { conversation, unread, waiting, requestPending, time,
    messageIsLatest: latestMessageTime > 0 && latestMessageTime >= cooperationTime,
    preview: partnerMessagePreview(conversation, userId),
  };
}

export function recentCollaboratorShops(items: Cooperation[], rows: Conversation[], userId: string, deals: Deal[] = []) {
  type ShopActivity =
    | { kind: "relationship"; item: Cooperation; time: number }
    | { kind: "conversation"; conversation: Conversation; time: number };
  const shops = new Map<string, ShopActivity>();
  for (const item of items) {
    const time = partnerActivity(item, rows, userId, deals, "COLLABORATOR").time;
    const current = shops.get(item.storeId);
    if (!current || time > current.time) shops.set(item.storeId, { kind: "relationship", item, time });
  }
  for (const conversation of rows) {
    const time = messageTime(conversation);
    if (!time || conversation.customer || conversation.collaborator?.id !== userId) continue;
    const current = shops.get(conversation.store.id);
    if (!current || (current.kind === "conversation" && time > current.time))
      shops.set(conversation.store.id, { kind: "conversation", conversation, time });
  }
  return [...shops.values()].sort((a, b) => b.time - a.time);
}

export function recentPartners(items: Cooperation[], rows: Conversation[], userId: string, deals: Deal[] = [], role: Role = "SHOP_MANAGER") {
  return items.map(item => ({ item, time: partnerActivity(item, rows, userId, deals, role).time }))
    .sort((a, b) => b.time - a.time).map(({ item }) => item);
}
