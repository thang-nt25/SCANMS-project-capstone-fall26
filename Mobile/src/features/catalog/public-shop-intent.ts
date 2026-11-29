import type { Role } from "../../types/contracts";

export function publicProductId(value: unknown) {
  return typeof value === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value) ? value : "";
}

export function publicPurchaseMode(value: unknown) {
  return value === "BUY_NOW" || value === "CART" ? value : undefined;
}
export function canShop(role?: Role) {
  return role === "CUSTOMER" || role === "COLLABORATOR";
}
