import { z } from "zod";
import { api } from "./api";

export const ManagedAccountSchema = z.object({
  id: z.string(), email: z.string(), fullName: z.string(),
  phoneNumber: z.string().nullish(),
  role: z.enum(["COLLABORATOR", "CUSTOMER"]),
  isActive: z.boolean(), createdAt: z.string(),
  collaboratorProfile: z.object({
    kycStatus: z.string(), totalOrdersReferred: z.number(),
    totalEarnedCommission: z.union([z.string(), z.number()]),
    tier: z.object({ name: z.string() }).nullish(),
  }).nullish(),
  wallet: z.object({
    availableBalance: z.union([z.string(), z.number()]),
    pendingBalance: z.union([z.string(), z.number()]),
  }).nullish(),
  _count: z.object({ customerOrders: z.number(), commissions: z.number() }),
});
export type ManagedAccount = z.infer<typeof ManagedAccountSchema>;
export type ManagedAccountRole = ManagedAccount["role"];
export type ManagedAccountStatus = "ALL" | "ACTIVE" | "LOCKED";

const AccountPageSchema = z.object({
  items: z.array(ManagedAccountSchema), total: z.number(),
  page: z.number(), pageSize: z.number(),
});

export async function managedAccounts(params: {
  role: ManagedAccountRole; status: ManagedAccountStatus;
  search: string; page: number; signal?: AbortSignal;
}) {
  const query = new URLSearchParams({
    role: params.role, status: params.status,
    page: String(params.page), pageSize: "20",
  });
  if (params.search) query.set("search", params.search);
  return AccountPageSchema.parse(await api.request(`/users/accounts?${query}`, { signal: params.signal }));
}

export async function changeManagedAccountStatus(id: string, isActive: boolean, reason: string) {
  return ManagedAccountSchema.parse(await api.request(`/users/accounts/${encodeURIComponent(id)}/status`, {
    method: "PATCH", body: { isActive, reason },
  }));
}
