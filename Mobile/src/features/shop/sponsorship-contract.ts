import { z } from "zod";
import { amount } from "../common/validation";
export const Sponsorship = z.object({
  id: z.string(), headline: z.string(), startsAt: z.string(), endsAt: z.string(), status: z.string(),
  amount: amount.nullish(), receivedAmount: amount.nullish(), reviewNote: z.string().nullish(),
  paymentIssue: z.string().nullish(), paymentDeadline: z.string().nullish(),
  store: z.object({ id: z.string(), name: z.string() }),
  product: z.object({ id: z.string(), title: z.string(), imageUrl: z.string().nullish() }).nullish(),
});
export const SponsorshipPricing = z.object({ dailyRate: z.number().positive(), billingHours: z.number().positive(), minHours: z.number().positive(), maxDays: z.number().positive() });
export function sponsorshipQuote(start: string, end: string, pricing: z.infer<typeof SponsorshipPricing>, now = Date.now()) {
  const starts = sponsorshipTime(start), ends = sponsorshipTime(end), duration = ends - starts;
  if (!Number.isFinite(starts) || !Number.isFinite(ends) || starts <= now || duration < pricing.minHours * 3600000 || duration > pricing.maxDays * 86400000) throw new Error(`Chọn lịch trong tương lai, kéo dài từ ${pricing.minHours} giờ đến ${pricing.maxDays} ngày.`);
  return Math.ceil(duration / (pricing.billingHours * 3600000)) * pricing.dailyRate;
}
export const sponsorshipTime = (value: string) => Date.parse(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value) ? `${value}+07:00` : value);
