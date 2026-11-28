import type { Deal, Role } from "../../types/contracts";

export function canIssuePartnerCoupon(deals: Deal[], storeId: string, collaboratorId: string) {
  return deals.some((deal) => deal.storeId === storeId &&
    (deal.collaboratorId ?? deal.collaborator?.id) === collaboratorId &&
    deal.status === "APPROVED" && deal.scopeType === "STORE_WIDE" && !deal.closedAt);
}

/** Copy-only discovery. Legacy cached retail vouchers are excluded. */
export function isCustomerKolCoupon(value: {
  couponType?: string;
  benefitType?: string;
  fundingSource?: string;
}) {
  return (
    value.couponType === "KOL_EXCLUSIVE" &&
    value.benefitType === "GOODS" &&
    value.fundingSource === "SHOP_FUNDED"
  );
}

/** The API returns PENDING_APPROVAL, not the order status PENDING. */
export function couponActions(role: Role, status: string | undefined) {
  return {
    approve: role === "SHOP_MANAGER" && status === "PENDING_APPROVAL",
    edit:
      role === "SHOP_MANAGER" && ["ACTIVE", "PAUSED"].includes(status || ""),
    togglePause:
      role === "COLLABORATOR" && ["ACTIVE", "PAUSED"].includes(status || ""),
    remove:
      role === "COLLABORATOR" &&
      ["PENDING_APPROVAL", "REJECTED"].includes(status || ""),
    block:
      ["SHOP_MANAGER", "SYSTEM_MANAGER", "SYSTEM_ADMIN"].includes(role) &&
      ["PENDING_APPROVAL", "ACTIVE", "PAUSED"].includes(status || ""),
    unblock:
      ["SYSTEM_MANAGER", "SYSTEM_ADMIN"].includes(role) && status === "BLOCKED",
  };
}
