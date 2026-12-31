const orderCreatedFormatter = new Intl.DateTimeFormat('vi-VN', {
  day:'2-digit', month:'2-digit', year:'numeric', hour:'2-digit', minute:'2-digit',
  hourCycle:'h23', timeZone:'Asia/Ho_Chi_Minh',
});

export function orderCreatedTime(value: string) {
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? orderCreatedFormatter.format(timestamp) : 'Chưa có ngày tạo';
}
