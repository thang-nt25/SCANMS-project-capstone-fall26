import { z } from "zod";
export const Creator = z.object({
  id: z.string(), fullName: z.string(), email: z.string(), avatarUrl: z.string().nullish(),
  collaboratorJoinedAt: z.string().nullish(),
  collaboratorProfile: z.object({
    tier: z.object({ name: z.string() }).nullish(), kycStatus: z.string().optional(),
    totalFollowers: z.coerce.number().optional(), totalOrdersReferred: z.number().optional(),
  }).nullish(),
  socialChannels: z.array(z.object({
    id: z.string(), channelName: z.string(), platformName: z.string(), channelUrl: z.string(),
    followerCount: z.coerce.number(),
  })).optional(),
});
export function isNewCreator(date?: string | null, now = Date.now()) {
  const time = Date.parse(date || "");
  return Number.isFinite(time) && time <= now && time >= now - 30 * 86400000;
}
