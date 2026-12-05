import { z } from "zod";
import type { Deal } from "../../types/contracts";
const number = z.coerce.number().finite().nonnegative();
const Card = z.object({
  type: z.string().startsWith("EXCLUSIVE_DEAL"),
  proposalId: z.string().uuid(),
  productTitle: z.string().optional(),
  storeName: z.string().optional(),
  proposedCommissionRate: number.max(25).optional(),
  targetRevenue: number.optional(),
  targetOrders: z.coerce.number().int().nonnegative().nullish(),
  commitmentDays: z.number().int().positive().optional(),
  salesCommitment: z.string().optional(),
  scopeType: z.string().optional(),
  couponTerms: z
    .object({
      discountPercent: number.optional(),
      minimumOrderAmount: number.optional(),
      maximumDiscountAmount: number.optional(),
    })
    .optional(),
});
export function parseDealCard(text?: string | null) {
  if (!text || text.length > 30000 || !text.trimStart().startsWith("{"))
    return null;
  try {
    const parsed = Card.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function sharedConversationDeals(messages: { messageText?: string | null }[], deals: Deal[], storeId: string) {
  const ids = new Set(messages.flatMap(message => {
    const card = parseDealCard(message.messageText);
    return card && ["EXCLUSIVE_DEAL_PROPOSAL", "EXCLUSIVE_DEAL_DECISION"].includes(card.type) ? [card.proposalId] : [];
  }));
  return deals.filter(deal => deal.store?.id === storeId && ids.has(deal.id));
}

export function pendingConversationDeals(messages: { messageText?: string | null }[], deals: Deal[], storeId: string) {
  return sharedConversationDeals(messages, deals, storeId).filter(
    deal => !deal.closedAt && (deal.status === "PENDING" || deal.status === "PENDING_ADMIN_APPROVAL"),
  );
}

const CouponCard = z.object({
  type: z.string().regex(/^COUPON_/),
  couponId: z.string().uuid(), code: z.string().optional(),
  storeName: z.string().optional(), status: z.string().optional(),
  storeId: z.string().optional(),
  scopeType: z.string().optional(), productNames: z.array(z.string()).optional(),
});
export function parseCouponCard(text?: string | null) {
  if (!text || text.length > 30000 || !text.trimStart().startsWith("{")) return null;
  try { const result = CouponCard.safeParse(JSON.parse(text)); return result.success ? result.data : null; }
  catch { return null; }
}
export function partnershipPreview(text?: string | null) {
  const coupon = parseCouponCard(text);
  if (coupon) return `Mã ưu đãi · ${coupon.code || "Yêu cầu mới"}`;
  const deal = parseDealCard(text);
  if (deal) return `Deal · ${deal.productTitle || "Đề nghị hợp tác"}`;
  return text?.trim() || "Đã gửi tệp đính kèm";
}
