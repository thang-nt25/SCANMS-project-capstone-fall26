import type { Deal, Product } from "../../types/contracts";

// Match the web collaboration library: use the product's own approved/current proposal.
export function productRemuneration(product: Product, deals: Deal[], storeId: string) {
  const deal = deals.find(item => item.store?.id === storeId &&
    (item.productId === product.id || item.product?.id === product.id) &&
    (item.status === "APPROVED" || item.isCurrentDeal));
  const rate = Number(deal?.approvedCommissionRate ?? deal?.proposedCommissionRate ?? product.commissionRate ?? 10);
  return Number.isFinite(rate) && rate >= 0 && rate <= 25
    ? { rate, amount: Math.round(Number(product.price) * rate / 100) } : null;
}

const activeSamples = ["PENDING", "APPROVED", "SHIPPED", "RECEIVED", "VIDEO_SUBMITTED", "REVISION_REQUIRED", "APPEALED", "OVERDUE", "DELIVERY_ISSUE"];
const sampleLabels: Record<string, string> = {
  PENDING: "Đã xin mẫu · Chờ duyệt", APPROVED: "Đã duyệt mẫu", SHIPPED: "Mẫu đang giao",
  RECEIVED: "Đã nhận mẫu · Chờ review", VIDEO_SUBMITTED: "Đã nộp review", REVISION_REQUIRED: "Cần sửa review",
  APPEALED: "Đang khiếu nại", OVERDUE: "Mẫu quá hạn review", DELIVERY_ISSUE: "Mẫu có sự cố giao hàng",
  COMPLETED: "Đã hoàn thành mẫu", REJECTED: "Yêu cầu trước bị từ chối", CANCELLED: "Yêu cầu trước đã hủy",
};
export function productSampleState(product: Product, history: { id: string; status: string; createdAt?: string; product: { id: string } }[], canRequest: boolean, approved: boolean) {
  const rows = history.filter(sample => sample.product.id === product.id)
    .sort((a, b) => Date.parse(b.createdAt || "") - Date.parse(a.createdAt || ""));
  const active = rows.find(sample => activeSamples.includes(sample.status));
  const completed = rows.some(sample => sample.status === "COMPLETED");
  const sample = active || rows[0];
  const remaining = Math.max(0, (product.sampleQuota || 0) - (product.sampleGrantedCount || 0));
  const available = product.sampleAvailable ?? (product.sampleEnabled === true && remaining > 0);
  return {
    sample,
    description: sample ? sampleLabels[sample.status] || sample.status : available ? `Còn ${remaining} mẫu` : "Chưa cấp mẫu",
    canRequest: approved && canRequest && !active && !completed && available,
    button: active ? "Đã xin" : completed ? "Đã nhận" : !canRequest ? "Khóa" : available ? "Xin mẫu" : product.sampleEnabled ? "Hết mẫu" : "Chưa cấp",
  };
}
