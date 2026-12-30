import type { ReturnStatus } from '../services/return.service';

const labels: Record<ReturnStatus, string> = {
  REQUESTED: 'Chờ cửa hàng phản hồi',
  SHOP_APPROVED: 'Chờ khách gửi hàng trả',
  PICKUP_BOOKED: 'Đã đặt bưu tá lấy hàng',
  SHOP_REJECTED: 'Cửa hàng từ chối',
  EXPIRED: 'Quá hạn gửi hàng',
  RETURN_SHIPPED: 'Bưu tá đã lấy hàng trả',
  RETURN_RECEIVED: 'Cửa hàng đã nhận hàng',
  INSPECTING: 'Cửa hàng đang kiểm tra',
  INSPECTION_REJECTED: 'Cửa hàng từ chối sau kiểm tra',
  REFUND_PENDING: 'Chờ xử lý hoàn tiền',
  REFUND_PROCESSING: 'Đang xử lý hoàn tiền',
  REFUND_FAILED: 'Hoàn tiền gặp lỗi',
  EXCHANGE_PENDING: 'Cửa hàng chuẩn bị hàng đổi',
  EXCHANGE_SHIPPED: 'Đã tạo vận đơn hàng đổi',
  AWAITING_CUSTOMER_CONFIRMATION: 'Chờ khách xác nhận',
  COMPLETED: 'Đã hoàn tất',
  DISPUTED: 'Đang khiếu nại',
  REFUNDED: 'Đã hoàn tiền',
  CLOSED: 'Đã đóng hồ sơ',
};

export const returnStatusLabel = (status: ReturnStatus) => labels[status] ?? status;

const reasonLabels: Record<string, string> = {
  WRONG_ITEM: 'Cửa hàng giao sai sản phẩm',
  DAMAGED: 'Sản phẩm bị hư hỏng',
  EXPIRED: 'Sản phẩm hết hạn sử dụng',
  CHANGE_OF_MIND: 'Đổi ý / không còn nhu cầu',
  OTHER: 'Lý do khác',
};
export const returnReasonLabel = (reason: string) => reasonLabels[reason] ?? 'Lý do khác';

const carrierLabels: Record<string, string> = {
  ready_to_pick: 'Đã tạo vận đơn, chờ bưu tá lấy hàng',
  picking: 'Bưu tá đang đến lấy hàng',
  money_collect_picking: 'Bưu tá đang đến lấy hàng',
  picked: 'Bưu tá đã lấy hàng',
  storing: 'Đang ở kho vận chuyển',
  sorting: 'Đang phân loại',
  transporting: 'Đang chuyển giữa các kho',
  delivering: 'Đang giao về cửa hàng',
  money_collect_delivering: 'Đang giao về cửa hàng',
  delivered: 'Đã giao đến cửa hàng',
  delivery_fail: 'Giao về cửa hàng chưa thành công',
  waiting_to_return: 'GHN đang xử lý vận đơn chưa giao được',
  return: 'GHN đang xử lý trả lại kiện hàng',
  return_transporting: 'Đang vận chuyển kiện hàng về điểm gửi',
  return_sorting: 'Đang phân loại kiện hàng trả lại',
  returning: 'Đang trả kiện hàng về điểm gửi',
  return_fail: 'Trả kiện hàng chưa thành công',
  returned: 'Kiện hàng đã trả về điểm gửi',
  exception: 'Vận chuyển gặp sự cố',
  lost: 'Đơn vị vận chuyển báo thất lạc',
  damage: 'Đơn vị vận chuyển báo hư hỏng',
  cancel: 'Vận đơn đã hủy',
  scrap: 'GHN báo kiện hàng đã xử lý tiêu hủy',
};

export const carrierStatusLabel = (status?: string | null, destination: 'shop' | 'customer' = 'shop') => {
  if (!status) return '';
  if (destination === 'customer') {
    if (status === 'delivered') return 'Đã giao đến khách';
    if (['delivering', 'money_collect_delivering'].includes(status)) return 'Đang giao đến khách';
    if (status === 'delivery_fail') return 'Giao đến khách chưa thành công';
  }
  return carrierLabels[status] ?? status;
};
