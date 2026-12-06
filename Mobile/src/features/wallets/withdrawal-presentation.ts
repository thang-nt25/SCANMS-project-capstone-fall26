export function payoutDisplayCode(id: string, createdAt: string) {
  const short = id.replace(/-/g, "").slice(0, 8).toUpperCase();
  const date = new Date(createdAt);
  if (!Number.isFinite(date.getTime())) return `RT-${short}`;
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const part = (key: string) => parts.find(item => item.type === key)?.value || "";
  return `RT-${part("year")}${part("month")}${part("day")}-${short}`;
}
export const withdrawalStatusLabels: Record<string, string> = { PENDING: "Chờ xử lý", PROCESSING: "Chờ chuyển khoản", APPROVED: "Hoàn tất", REJECTED: "Đã từ chối" };
