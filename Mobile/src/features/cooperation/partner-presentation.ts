import type { Cooperation } from "../../types/contracts";

export function partnershipStatus(item: Cooperation) {
  switch (item.status) {
    case "APPROVED": return "Đã liên kết hợp tác";
    case "PENDING": return item.requestedByKol ? "Chờ Shop duyệt yêu cầu hợp tác" : "Shop mời hợp tác · Chờ bạn phản hồi";
    case "REJECTED": return "Đề nghị hợp tác đã bị từ chối";
    case "BLOCKED": return "Hợp tác đã bị khóa";
    case "TERMINATED": return "Đã chấm dứt hợp tác";
    default: return "Chưa liên kết hợp tác";
  }
}
