import type { Cooperation } from "../../types/contracts";

export type CouponProposalStore = {
  id: string;
  name: string;
  eligible: boolean;
};

export function couponProposalStores(
  eligibleStores: readonly Pick<CouponProposalStore, "id" | "name">[],
  cooperations: readonly Pick<Cooperation, "status" | "store">[],
): CouponProposalStore[] {
  const stores = new Map<string, CouponProposalStore>();
  for (const { id, name } of eligibleStores) {
    stores.set(id, { id, name, eligible: true });
  }
  for (const { status, store } of cooperations) {
    if (status !== "APPROVED" || !store || stores.has(store.id)) continue;
    stores.set(store.id, { id: store.id, name: store.name, eligible: false });
  }
  return [...stores.values()];
}
