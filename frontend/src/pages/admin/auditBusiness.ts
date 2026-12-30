import type { AuditLogItem } from '@/services/audit.service';

export const getRoleLabel = (role: string) => {
    switch (role) {
      case "SYSTEM_ADMIN":
        return "Quản trị viên";
      case "SYSTEM_MANAGER":
        return "Vận hành / Kế toán";
      case "SHOP_MANAGER":
        return "Quản lý cửa hàng";
      case "COLLABORATOR":
        return "Cộng tác viên (CTV)";
      case "CUSTOMER":
        return "Khách hàng";
      case "STAFF":
        return "Nhân viên";
      case "SYSTEM":
        return "Tác vụ hệ thống";
      default:
        return "Người dùng";
    }
  };

  const ACTION_NAME_VI_FALLBACK: Record<string, string> = {
    HTTP_POST_PublicProductsController_trackAnalytics: "Ghi nhận tương tác sản phẩm",
    HTTP_POST_AuthController_login: "Yêu cầu đăng nhập",
    HTTP_POST_CollaboratorReferralLinksController_syncCooperationLinks: "Đồng bộ liên kết tiếp thị cửa hàng",
    HTTP_POST_ChatController_getOrCreate: "Mở cuộc trò chuyện",
    HTTP_POST_StoreCollaboratorsController_request: "Gửi yêu cầu hợp tác cửa hàng",
    HTTP_PATCH_AdminCouponsController_blockCoupon: "Gửi yêu cầu khóa mã ưu đãi",
    HTTP_PATCH_AdminCouponsController_reviewBlockRequest: "Gửi xét duyệt ngừng mã ưu đãi",
    ADMIN_COUPON_BLOCKED: "Quản trị khóa mã ưu đãi",
    COUPON_BLOCKED: "Khóa mã ưu đãi",
    COUPON_BLOCK_REQUESTED: "Yêu cầu ngừng mã ưu đãi",
    COUPON_BLOCK_APPROVED: "Duyệt ngừng mã ưu đãi",
    COUPON_BLOCK_REJECTED: "Từ chối ngừng mã ưu đãi",
    AI_FRAUD_FLAG: "Ghi nhận dấu hiệu bất thường",
    CUSTOMER_WITHDRAWAL_APPROVED: "Xác nhận rút tiền khách hàng",
    ADMIN_APPROVE_PAYOUT: "Xác nhận chi trả CTV",
    HTTP_POST_AdminCustomerWithdrawalsController_approve:
      "Gửi xác nhận rút tiền khách hàng",
    HTTP_PUT_CustomerController_syncCart: "Đồng bộ giỏ hàng",
    ANALYTICS_PAGE_VIEW: "Xem trang phân tích & báo cáo",
    ANALYTICS_CTA_CLICK: "Tương tác trên trang",
    CREATE_REFERRAL_LINK: "Tạo liên kết tiếp thị",
    ADMIN_VIEW_TRACKING_EVENTS: "Xem dữ liệu kỹ thuật chi tiết",
    AI_FRAUD_FLAGGED: "Cảnh báo gian lận lưu lượng",
    AI_FRAUD_ACTION_APPLIED: "Xử lý cảnh báo bất thường",
    FRAUD_ALERT_DISMISSED: "Bác bỏ cảnh báo gian lận",
    USER_REGISTER: "Đăng ký tài khoản",
    USER_LOGIN: "Đăng nhập hệ thống",
    USER_LOGOUT: "Đăng xuất hệ thống",
    PASSWORD_CHANGED: "Đổi mật khẩu",
    KYC_APPROVED: "Duyệt hồ sơ xác minh",
    KYC_REJECTED: "Từ chối hồ sơ xác minh",
    USER_STATUS_UPDATED: "Khóa / Mở tài khoản",
    ACCOUNT_STATUS_CHANGED: "Khóa / Mở tài khoản CTV hoặc khách hàng",
    PAYOUT_REQUESTED: "Yêu cầu rút tiền",
    PAYOUT_APPROVED: "Duyệt lệnh rút tiền",
    PAYOUT_REJECTED: "Từ chối rút tiền",
    COMMISSION_RULE_CREATED: "Tạo chính sách thưởng",
    COMMISSION_RULE_UPDATED: "Sửa chính sách thưởng",
    COMMISSION_FROZEN: "Đóng băng hoa hồng",
    PRODUCT_CREATED: "Đăng tải sản phẩm mới",
    PRODUCT_UPDATED: "Cập nhật sản phẩm",
    PRODUCT_DELETED: "Xóa sản phẩm khỏi danh mục",
    MEDIA_REVIEWED: "Kiểm duyệt video đánh giá",
    SAMPLE_REQUEST_CREATED: "Gửi yêu cầu mẫu thử",
    SAMPLE_REQUEST_APPROVED: "Duyệt gửi hàng mẫu",
    SAMPLE_REQUEST_REJECTED: "Từ chối gửi mẫu thử",
    CAMPAIGN_CREATED: "Tạo chương trình mới",
    CAMPAIGN_INVITE_SENT: "Gửi thư mời chương trình",
    CAMPAIGN_INVITE_ACCEPTED: "Chấp nhận lời mời chương trình",
    CAMPAIGN_INVITE_REJECTED: "Từ chối lời mời chương trình",
  };


const values: Record<string,string> = {
  ACTIVE:'Đang hoạt động', LOCKED:'Đã khóa', BLOCKED:'Đã khóa', INACTIVE:'Ngừng hoạt động',
  APPROVED:'Đã duyệt', REJECTED:'Đã từ chối', PENDING:'Chờ duyệt', PAUSED:'Tạm dừng',
  SUCCESS:'Thành công', FAILED:'Thất bại', COMPLETED:'Hoàn tất', CANCELLED:'Đã hủy',
  APPROVE:'Phê duyệt', REJECT:'Từ chối', FREEZE_COMMISSION:'Tạm giữ thù lao',
  PAUSE_LINK:'Tạm dừng liên kết', RESOLVE:'Đã xử lý', DISMISS:'Bỏ qua',
  SELF_REFERRAL:'Trùng thông tin người mua và CTV', ZOMBIE_TRAFFIC:'Chuyển đổi thấp',
  CLICK_BURST_BOT:'Lượt nhấp tăng đột biến', IP_CLUSTER:'Trùng địa chỉ mạng',
  FLASH_CONVERSION:'Tạo đơn nhanh bất thường', CONVERSION_SPIKE:'Đơn tăng đột biến',
  '24h':'24 giờ', '7d':'7 ngày', '30d':'30 ngày', all:'Toàn thời gian',
};
const interactions: Record<string,string> = {
  page_view:'Xem trang sản phẩm', add_to_cart:'Thêm vào giỏ hàng', buy_now:'Chọn mua ngay',
};
const fields: Record<string,string> = {
  productTitle:'Sản phẩm', productName:'Sản phẩm', sku:'Mã sản phẩm', storeName:'Cửa hàng',
  orderCode:'Mã đơn hàng', displayCode:'Mã ưu đãi', collaboratorName:'Đối tác CTV',
  collaboratorEmail:'Email CTV', targetUserName:'Tài khoản liên quan', targetEmail:'Email liên quan',
  identifier:'Tài khoản đăng nhập', deviceName:'Thiết bị', incidentCode:'Mã cảnh báo',
  amount:'Số tiền', payoutAmount:'Tiền chi trả', finalAmount:'Giá trị đơn hàng',
  commissionAmount:'Thù lao', balance:'Số dư', floorPrice:'Giá sàn', oldFloorPrice:'Giá sàn cũ',
  newFloorPrice:'Giá sàn mới', price:'Giá bán', status:'Trạng thái', previousStatus:'Trạng thái trước',
  newStatus:'Trạng thái sau', previousActive:'Hoạt động trước thay đổi', isActive:'Đang hoạt động',
  targetRole:'Vai trò', role:'Vai trò', decision:'Quyết định', action:'Cách xử lý', actorName:'Người xử lý',
  riskScore:'Điểm rủi ro', timeframe:'Kỳ quan sát', totalClicks:'Lượt nhấp', totalOrders:'Đơn hàng',
  reason:'Lý do', rejectionReason:'Lý do từ chối', note:'Ghi chú',
};
const uuid = /[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}/i;
function text(value: unknown) {
  if (typeof value !== 'string' || uuid.test(value) || /^(?:HTTP_|\/api\/|\[|\{)|Controller_|Bearer /i.test(value.trim())) return '';
  return value.trim();
}
export function auditActivity(log: AuditLogItem) {
  const event = log.details?.input?.event ?? log.details?.event;
  if (log.action === 'HTTP_POST_PublicProductsController_trackAnalytics' && Object.hasOwn(interactions,event)) return interactions[event];
  const label = text(log.actionNameVi);
  return ACTION_NAME_VI_FALLBACK[log.action] || (label && label !== log.action && !label.includes('_') ? label : 'Hoạt động ' + ({
    AUTH:'tài khoản', PRODUCT:'sản phẩm', FINANCIAL:'tài chính', AI_SECURITY:'bảo mật',
    SAMPLE_CAMPAIGN:'hàng mẫu và chiến dịch', STORE:'cửa hàng', SYSTEM:'hệ thống', OTHER:'khác',
  }[log.category] || 'hệ thống'));
}
export function auditFacts(log: AuditLogItem) {
  const d = log.details ?? {};
  const input = d.input ?? {};
  const facts = new Map<string,string>();
  function collect(source: Record<string,unknown>, suffix = '') {
    for (const [key,label] of Object.entries(fields)) {
      const raw = source?.[key];
      if (raw == null || facts.has(label + suffix)) continue;
      let value = text(raw);
      if (typeof raw === 'boolean') value = raw ? 'Có' : 'Không';
      if (typeof raw === 'number') value = raw.toLocaleString('vi-VN');
      if (/amount|price|balance/i.test(key) && (typeof raw === 'number' || /^\d+(?:\.\d+)?$/.test(value)))
        value = Number(raw).toLocaleString('vi-VN') + ' ₫';
      if (key === 'riskScore' && value) value += '/100';
      if (key === 'role' || key === 'targetRole') value = getRoleLabel(value);
      if (/status|^action$|^decision$|timeframe/i.test(key)) value = Object.hasOwn(values,value) ? values[value] : '';
      if (value) facts.set(label + suffix,value);
    }
  }
  collect(d);
  collect(input);
  collect(input.metadata);
  collect(d.metadata);
  collect(d.previousState,' trước thay đổi');
  collect(d.newState,' sau thay đổi');
  if (Array.isArray(d.anomalies)) {
    const labels = d.anomalies.filter((v:string)=>Object.hasOwn(values,v)).map((v:string)=>values[v]);
    if (labels.length) facts.set('Dấu hiệu',labels.join(', '));
  }
  const outcome = d.outcome === 'SUCCESS' ? 'Thành công' : d.outcome === 'FAILED' ? 'Thất bại' : '';
  const sku = facts.get('Mã sản phẩm');
  return { facts, outcome, sku };
}
