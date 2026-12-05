# Cập nhật scanms.io.vn — 04/12/2026

Release hiện tại: `/opt/scanms/.release-full-20261204-complete`.

## Đồng bộ toàn bộ web/API local lần cuối

- Build production frontend và backend thành công; bao gồm thay đổi chưa commit trong working tree, giữ nguyên code local.
- Đối chiếu với release trước `.release-full-20261204-audit`: 127 file thay đổi, gồm 23 file nguồn. Staging 3.170 file, không lệch checksum. Dependency runtime và Prisma schema không đổi.
- Đối chiếu trực tiếp container: 1.171 artifact backend, 533 frontend, 16 Prisma client, không lệch checksum.
- Đối chiếu qua HTTPS công khai: 217 file HTML/JS/CSS đều khớp bản build local.
- Health UP, database CONNECTED; SPA routes, public products API và Socket.IO handshake đạt. Lần kiểm tra ngay khi backend đang khởi động trả 502; kiểm tra lại sau khi khởi động hoàn tất đã đạt.
- API có xác thực trên tên miền: kiểm tra 10 lượt lịch sử thẩm định, cả 10 liên kết được hồ sơ; tìm kiếm báo cáo sản phẩm HTTP 200; danh sách thỏa thuận đã duyệt HTTP 200, 9 hồ sơ; lịch sử đổi trả HTTP 200, 23 hồ sơ, pageSize 10.
- Customer thực tế: API demo top-up availability trả false; NODE_ENV production, ALLOW_DEMO_WALLET_TOPUP false. Giao diện chỉ cho phép bật công cụ sandbox khi import.meta.env.DEV, vì vậy production không hiển thị công cụ này.
- 7 bộ kiểm thử liên quan, tổng 65 kiểm thử đạt: referral links khi hợp tác còn chờ, thống kê thỏa thuận, chi tiết lịch sử KYC, tìm kiếm báo cáo, phân trang đổi trả và khóa nạp demo.
- Không seed/migrate hoặc chỉnh dữ liệu nghiệp vụ. Không thay dữ liệu tên miền bằng dữ liệu local. Có compose.previous.json trong release mới để phục hồi.
- Giới hạn: đây là xác minh đồng bộ artifact, API chỉ đọc và kiểm thử mục tiêu; chưa chạy thủ công mọi luồng ghi dữ liệu của cả 5 vai trò trên production. Không khẳng định mọi tính năng đã được E2E toàn bộ. APK không được build lại trong lần đồng bộ web này.

## Đợt triển khai trước

Release trước: `/opt/scanms/.release-full-20261204-ui`.

Đã triển khai working tree web/API hiện tại bằng artifact production. Không seed, migrate hoặc chỉnh database. Không build APK trong lần này.

- Staging: 3.166 file, không lệch checksum; 189 file thay đổi, trong đó 33 file nguồn.
- Runtime: 1.171 backend artifact, 532 frontend artifact và 16 Prisma client đều khớp checksum.
- HTML public khớp bản build; health UP/database CONNECTED, public products và Socket.IO handshake đạt.
- Customer sandbox top-up vẫn `false`; lịch production giữ nguyên.
- Sửa tổng KPI/thù lao theo tab thỏa thuận và bộ lọc, không gom trạng thái từ chối vào đã duyệt. Trạng thái rỗng hiện 0 đơn và không tràn ô; sửa cuộn desktop và các bố cục quản trị trong working tree.
- Bản compose trước lưu trong release mới tại `compose.previous.json` để phục hồi.
