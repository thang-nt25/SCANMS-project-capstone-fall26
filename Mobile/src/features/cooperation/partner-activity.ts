import type { Conversation, Cooperation } from "../../types/contracts";
import { partnershipPreview } from "../chat/deal-card";

export function partnerActivity(item: Cooperation, rows: Conversation[], userId: string) {
  const conversation = rows.find(row => row.store.id === item.storeId && row.collaborator?.id === item.collaboratorId);
  const last = conversation?.chatMessages?.[0];
  const unread = conversation?._count?.chatMessages || 0;
  const time = Math.max(...[item.updatedAt, item.createdAt, conversation?.lastMessageAt, last?.createdAt]
    .map(value => value ? Date.parse(value) || 0 : 0));
  return { conversation, unread, time,
    preview: last ? `${last.senderId === userId ? "Bạn: " : ""}${partnershipPreview(last.messageText)}` : "",
  };
}

export function recentPartners(items: Cooperation[], rows: Conversation[], userId: string) {
  return [...items].sort((a, b) => partnerActivity(b, rows, userId).time - partnerActivity(a, rows, userId).time);
}
