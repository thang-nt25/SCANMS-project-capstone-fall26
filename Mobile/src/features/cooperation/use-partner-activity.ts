import { z } from "zod";
import { api } from "../../services/api";
import { partnerWorkActivity } from "./partner-work-items";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createSandboxService } from "../samples/sandbox-service";
import { useAuth } from "../auth/AuthProvider";
import { useStoreScope } from "../auth/StoreScope";
import { cooperations, conversations, deals } from "../../services/scanms";
import { merchantPartnerAlerts } from "./merchant-partner-alerts";

export function usePartnerActivity(merchantOnly = false) {
  const client = useQueryClient();
  const { session } = useAuth();
  const { store } = useStoreScope();
  const id = session?.user.id;
  const role = session?.user.role;
  const shop = role === "SHOP_MANAGER";
  const enabled = !!id && (shop ? !!store : !merchantOnly && role === "COLLABORATOR");
  const result = useQuery({
    queryKey: [id, "cooperation", store?.id],
    queryFn: ({ signal }) => cooperations(role!, store?.id, signal),
    enabled, refetchInterval: 5000,
  });
  const inbox = useQuery({
    queryKey: [id, "conversations"],
    queryFn: ({ signal }) => conversations(signal),
    enabled, refetchInterval: 5000,
  });
  const proposals = useQuery({
    queryKey: [id, "deals"],
    queryFn: ({ signal }) => deals(role!, signal),
    enabled, refetchInterval: 5000,
  });
  const samples = useQuery({
    queryKey: [id, "cooperation-samples", store?.id],
    queryFn: async ({ signal }) => {
      const rows = z.array(z.object({
      collaboratorId: z.string(), status: z.string(), updatedAt: z.string().nullish(),
      createdAt: z.string().nullish(), product: z.object({ storeId: z.string() }),
      shippingCharges: z.array(z.object({ environment: z.string(), trackingNumber: z.string() })).optional(),
    })).parse(await api.request(shop ? `/sample-requests/shop?storeId=${encodeURIComponent(store!.id)}` : "/sample-requests/my", { signal }));
      return Promise.all(rows.map(async row => {
        const charge = row.shippingCharges?.find(charge => charge.environment === "TEST");
        if (!charge) return { ...row, storeId: row.product.storeId };
        const state = await client.fetchQuery({ queryKey: [id, "sample-sandbox", charge.trackingNumber],
          queryFn: ({ signal }) => createSandboxService(api, charge.trackingNumber).read(signal), staleTime: 5000 });
        return { ...row, status: state.status, storeId: row.product.storeId };
      }));
    },
    enabled, refetchInterval: 5000,
  });
  const coupons = useQuery({
    queryKey: [id, "cooperation-coupons", store?.id],
    queryFn: async ({ signal }) => {
      const base = shop ? `/stores/${encodeURIComponent(store!.id)}/coupons?status=PENDING_APPROVAL` : "/collaborator/coupons?view=latest&queue=pending";
      const schema = z.object({ data: z.array(z.object({
        collaboratorId: z.string().nullish(), storeId: z.string().nullish(), createdAt: z.string().nullish(),
      })), meta: z.object({ totalPages: z.number() }) });
      const first = schema.parse(await api.request(`${base}&page=1&limit=100`, { signal }));
      const rows = [...first.data];
      for (let page = 2; page <= first.meta.totalPages; page++) {
        const next = schema.parse(await api.request(`${base}&page=${page}&limit=100`, { signal }));
        rows.push(...next.data);
      }
      return rows;
    }, enabled, refetchInterval: 5000,
  });
  const workActivity = (storeId: string, collaboratorId: string) =>
    partnerWorkActivity(storeId, collaboratorId, role!, samples.data || [], coupons.data || []);
  const merchantAlerts = shop && store
    ? merchantPartnerAlerts(store.id, result.data || [], inbox.data || [], proposals.data || [])
    : [];
  if (shop && store) for (const relation of result.data || []) {
    const work = workActivity(relation.storeId, relation.collaboratorId);
    if (!work.samples && !work.coupons) continue;
    let alert = merchantAlerts.find(item => item.id === relation.collaboratorId);
    if (!alert) {
      alert = { id: relation.collaboratorId, name: relation.collaborator?.fullName || "KOL/KOC", unread: 0, deals: [], time: 0 };
      merchantAlerts.push(alert);
    }
    alert.samples = work.samples; alert.coupons = work.coupons;
    alert.time = Math.max(alert.time, work.time);
  }
  merchantAlerts.sort((a, b) => b.time - a.time);
  return { result, inbox, proposals, merchantAlerts, samples, coupons, workActivity };
}
