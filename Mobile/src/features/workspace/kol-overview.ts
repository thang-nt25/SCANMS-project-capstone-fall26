/** Same Vietnam calendar-day boundaries as the web KOL dashboard. */
export function kolOverviewRange(days: number, now = new Date()) {
  if (!Number.isInteger(days) || days < 1 || days > 366 || !Number.isFinite(now.getTime())) throw new Error("Khoảng ngày không hợp lệ.");
  const local = new Date(now.getTime() + 7 * 3600000);
  const today = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) - 7 * 3600000;
  return { range: "custom", days: String(days), startDate: new Date(today - (days - 1) * 86400000).toISOString(), endDate: now.toISOString() };
}

export function kolCustomOverviewRange(start: string, end: string) {
  const first = new Date(`${start}T00:00:00+07:00`);
  const last = new Date(`${end}T23:59:59.999+07:00`);
  const localDay = (date: Date) => new Date(date.getTime() + 7 * 3600000).toISOString().slice(0, 10);
  if (!Number.isFinite(first.getTime()) || !Number.isFinite(last.getTime()) ||
      localDay(first) !== start || localDay(last) !== end || last < first)
    throw new Error("Nhập hai ngày hợp lệ theo định dạng YYYY-MM-DD, từ ngày trước đến ngày sau.");
  const days = Math.ceil((last.getTime() - first.getTime()) / 86400000);
  if (days > 365) throw new Error("Khoảng thời gian tối đa là 365 ngày.");
  return { range: "custom", days: String(days), startDate: first.toISOString(), endDate: last.toISOString() };
}
