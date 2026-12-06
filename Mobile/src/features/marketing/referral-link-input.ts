import { z } from "zod";

export const createLinkInput = z.object({
  productId: z.string().min(1, "Chọn sản phẩm tiếp thị."),
  label: z.string().trim().min(2, "Nhãn gợi nhớ cần ít nhất 2 ký tự.").max(150),
  channel: z.enum(["TIKTOK", "YOUTUBE", "FACEBOOK", "INSTAGRAM", "THREADS", "ZALO", "TELEGRAM", "SHOPEE_VIDEO", "LEMON8", "OTHER"]),
  utmSource: z.string().trim().max(100).optional(),
  utmMedium: z.string().trim().max(100).optional(),
  utmCampaign: z.string().trim().max(100).optional(),
  utmContent: z.string().trim().max(100).optional(),
});

export const linkChannels = createLinkInput.shape.channel.options.map(value => ({ value, label: value.replace("_", " ") }));

export function referralBrowserUrl(shortUrl: string, viaQr = false) {
  const url = new URL(shortUrl);
  if (!["https:", "http:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("Địa chỉ liên kết tiếp thị không hợp lệ.");
  }
  if (viaQr) url.searchParams.set("via", "qr");
  return url.href;
}
