# Đối chiếu nghiệp vụ Shop giữa Web, Mobile và Backend

Ngày rà soát: 2026-11-29. Trạng thái dưới đây là trạng thái kiểm thử **toàn luồng**; `PENDING` nghĩa là chưa chạy end-to-end trên môi trường test độc lập.

| Chức năng | Web làm chuẩn | Mobile sau chỉnh sửa | Kiểm thử toàn luồng |
| --- | --- | --- | --- |
| Tổng quan và báo cáo | `ShopDashboardPage` | Lọc kỳ, ngày tùy chọn, diễn biến doanh thu, CSV; kiểm tra ngày và chống công thức trong CSV | PENDING |
| Tài chính Shop, chi trả KOL | `ShopRevenueWalletPage` | Tổng quan 7/30/90 ngày, làm mới, đối soát và điều hướng payout | PENDING |
| Cài đặt gian hàng | `ShopSettingsPage` | Thông tin, logo, kho, chính sách, ngân hàng; thêm thời hạn ghi nhận link và thông báo lưu | PENDING |
| Sản phẩm, giá, tồn kho | `ProductManagementPage` | Tạo/sửa giá sàn chung và SKU, ảnh SKU, kiểm tra giá sàn; danh sách sản phẩm hiện có | PENDING |
| Đơn hàng | `OrdersManagementPage` | Lọc, tìm, chi tiết, xác nhận, giao hàng GHN/thủ công, xác nhận đã giao, hủy PENDING, xác nhận hàng loạt, in tem | PENDING |
| Đơn thủ công và Excel | `OrdersManagementPage` | Chọn đúng SKU phân loại, nhiều SKU cùng sản phẩm, chống gửi trùng bằng requestId, import Excel; form địa chỉ/quote/voucher chi tiết chưa đồng bộ | PENDING |
| Hồ sơ đổi trả | `ShopReturnsQueuePage` | Hàng đợi và xử lý trả hàng hiện có | PENDING |
| Khiếu nại đơn hàng | `ShopReturnRequestsPage` | Thêm danh sách, lọc, tìm, chứng cứ và form giải trình | PENDING |
| Hợp tác KOL/KOC | `ShopKolHubPage` | Mời, nhận/từ chối, chấm dứt, chat, AI Matching hiện có | PENDING |
| Deal VIP theo sản phẩm | `ShopKolHubPage` | Đề xuất/duyệt/từ chối theo trạng thái; sửa validation coupon đi kèm | PENDING |
| Mã KOL và yêu cầu xin mã | `ShopCreatorIncentivesTab` | Duyệt/từ chối, phát hành, sửa, tạm dừng, khóa, theo dõi; chỉ đối tác APPROVED được xin mã, không yêu cầu deal | PENDING |
| Khuyến mãi giá | `ShopPricePromotionsTab` | Đề xuất, theo dõi, hủy; chọn ngày giờ Việt Nam thay cho nhập ISO | PENDING |
| Mẫu thử và video | `ShopSampleManagementTab` | Hàng đợi, giao mẫu, gia hạn, nghiệm thu video hiện có | PENDING |
| Thông báo | `NotificationDropdown` | Đọc/đọc tất cả, mở chức năng Shop liên quan | PENDING |
| Tin nhắn và chăm sóc khách | `ShopKolHubPage` / chăm sóc khách hàng | Hội thoại KOL và khách qua `ConversationsScreen` / `ChatScreen` hiện có | PENDING |
| Đánh giá và phản hồi | `ProductManagementPage` | `ReviewsScreen` hiện có | PENDING |
| Thưởng doanh số tháng | `ShopMonthlyBonusPanel` | `BonusesScreen` hiện có | PENDING |
| Quảng bá gian hàng trả phí | `SponsoredPlacementsPanel` trong cài đặt Web | Chưa có luồng Mobile; liên quan thanh toán PayOS, cần triển khai và kiểm thử trên staging | PENDING |

## Quy tắc Backend đã kiểm tra

- API danh sách Shop đủ điều kiện xin mã lấy quan hệ `StoreCollaborator` có `status = APPROVED`; API tạo mã cũng kiểm tra lại trên Backend. Không tra deal toàn cửa hàng.
- Tạo hoa hồng từ đơn tự mua bị chặn tại dịch vụ hoa hồng, không dựa vào điều kiện hiển thị ở Mobile.
- Các lệnh ghi dữ liệu Mobile dùng API Backend và khóa thao tác đồng bộ trong `useOperation` để hạn chế gửi liên tục.

## Bằng chứng kiểm thử và giới hạn

- Mobile: typecheck, lint, unit tests và bundle Android. Các ca mới kiểm tra giá sàn, SKU đơn thủ công, form giải trình, thời gian khuyến mãi, báo cáo CSV và số tiền coupon deal.
- Backend: test unit cho quyền xin mã, tự mua, xác nhận đơn, đơn thủ công và lọc đơn.
- Web: build thành công. Bộ test Web còn một lỗi có sẵn tại `merchant-return-navigation.test.mjs`, không nằm trong các file đã sửa.
- Chưa chạy end-to-end với dữ liệu thật: API local `localhost:3000` không hoạt động, cấu hình DB Backend hiện trỏ tới máy chủ từ xa, Docker daemon và Android emulator/ADB không có. Không ghi dữ liệu vào DB từ xa để tránh ảnh hưởng production. Cần API/DB staging và tài khoản test Shop, KOL, Customer cùng thiết bị/emulator để hoàn tất các dòng PENDING.
