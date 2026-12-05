import { z } from "zod";
import { ApiError } from "../../services/api/client";

/** Older API releases have no provisioning route; existing links remain usable. */
export async function syncCooperationLinks(request: (path: string) => Promise<unknown>, storeId?: string) {
  try {
    const data = z.object({ created: z.number().int().nonnegative() }).parse(await request(
      `/collaborator/referral-links/sync-cooperation${storeId ? `?storeId=${encodeURIComponent(storeId)}` : ""}`,
    ));
    return { supported: true, created: data.created };
  } catch (error) {
    if (error instanceof ApiError && [404, 405].includes(error.status)) return { supported: false, created: 0 };
    throw error;
  }
}
