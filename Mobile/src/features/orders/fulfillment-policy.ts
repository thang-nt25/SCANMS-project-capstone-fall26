import type { Order } from "../../types/contracts";

export type GhnEnvironment = "LIVE" | "TEST";

export function fulfillmentStage(
  order: Pick<Order, "status" | "trackingNumber" | "shopConfirmedAt">,
) {
  if (order.status === "SHIPPING") return "delivered";
  if (order.status !== "PENDING") return null;
  if (!order.shopConfirmedAt) return "confirm";
  return order.trackingNumber ? "manual" : "create";
}
