export function shopDashboardRange(startDate: string, endDate: string) {
  const valid = (value: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  };
  if (!valid(startDate) || !valid(endDate) || startDate > endDate)
    throw new Error("Nhập ngày bắt đầu và kết thúc hợp lệ (YYYY-MM-DD).");
  return `startDate=${encodeURIComponent(`${startDate}T00:00:00+07:00`)}&endDate=${encodeURIComponent(`${endDate}T23:59:59+07:00`)}`;
}

export type ShopSeriesPoint = { label: string; date?: string; clicks: number; orders: number; revenue: number; commission: number; conversionRate: number };
export function shopDashboardCsv(points: readonly ShopSeriesPoint[]) {
  const rows = [["Thời gian", "Lượt click", "Số đơn", "Doanh thu (VND)", "Thù lao KOL (VND)", "CR (%)"],
    ...points.map(point => [point.label || point.date || "", point.clicks, point.orders, point.revenue, point.commission, point.conversionRate])];
  return "\uFEFF" + rows.map(row => row.map(value => {
    const safe = /^[\s]*[=+\-@]/.test(String(value)) && typeof value === "string" ? `'${value}` : String(value);
    return `"${safe.replaceAll('"', '""')}"`;
  }).join(",")).join("\r\n");
}
