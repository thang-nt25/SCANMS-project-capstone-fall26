import type { Conversation, Cooperation, Role } from "../../types/contracts";

export type PartnerWorkItem = {
  storeId?: string | null; collaboratorId?: string | null;
  status?: string; createdAt?: string | null; updatedAt?: string | null;
};
const stamp = (date?: string | null) => Date.parse(date || "") || 0;
export function partnerWorkActivity(storeId: string, collaboratorId: string, role: Role,
  samples: PartnerWorkItem[], coupons: PartnerWorkItem[]) {
  const belongs = (row: PartnerWorkItem) => row.storeId === storeId &&
    (role !== "SHOP_MANAGER" || row.collaboratorId === collaboratorId);
  const ownSamples = samples.filter(belongs), ownCoupons = coupons.filter(belongs);
  const sampleStates = role === "SHOP_MANAGER" ? ["PENDING", "VIDEO_SUBMITTED", "APPEALED"] : ["RECEIVED", "REVISION_REQUIRED"];
  return {
    samples: ownSamples.filter(row => sampleStates.includes(row.status || "")).length,
    coupons: ownCoupons.length,
    time: Math.max(0, ...[...ownSamples, ...ownCoupons].map(row => Math.max(stamp(row.updatedAt), stamp(row.createdAt)))),
  };
}

/** Keep KOL conversations visible even before a shop sends an invitation. */
export function includeChatPartners(storeId: string, rows: Cooperation[], inbox: Conversation[]) {
  const partners = new Map(rows.filter(row => row.storeId === storeId).map(row => [row.collaboratorId, row]));
  for (const conversation of inbox) {
    const kol = conversation.collaborator;
    if (conversation.customer || conversation.store.id !== storeId || !kol?.id || !conversation.chatMessages?.length || partners.has(kol.id)) continue;
    partners.set(kol.id, { id: conversation.id, storeId, store: conversation.store,
      collaboratorId: kol.id, collaborator: kol, status: "UNCONNECTED", requestedByKol: false });
  }
  return [...partners.values()];
}
