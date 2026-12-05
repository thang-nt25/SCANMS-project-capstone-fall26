# Đồng bộ scanms.io.vn — 05/12/2026

## Kết quả triển khai

Đã chuyển Web/API hiện tại trong working tree lên https://scanms.io.vn, gồm các sửa giao diện và chức năng chưa commit. Release đang chạy: `/opt/scanms/.release-full-20261205-complete`.

- 3.177 file được đối chiếu SHA-256: 1.457 file nguồn, 1.171 backend artifact, 533 frontend artifact, 16 Prisma client.
- So với release 04/12: 223 file thay đổi, trong đó 87 file nguồn; loại 85 đường dẫn artifact cũ khỏi release mới.
- HTML và hai entry asset JS/CSS phục vụ qua HTTPS khớp bản build production local.
- Backend/frontend đang dùng mount của release mới, mạng `scanms_app`, tự khởi động `unless-stopped`. Giữ lịch tác vụ production hoạt động.
- Customer sandbox top-up tiếp tục bị khóa: `ALLOW_DEMO_WALLET_TOPUP=false`, API availability trả `false`, giao diện Customer không có bộ chọn nạp demo. PayOS availability trả `true`.
- Không seed, reset hoặc thay dữ liệu nghiệp vụ bằng dữ liệu local. Không build/cập nhật APK trong đợt đồng bộ Web/API này.

## Dữ liệu và khả năng khôi phục

Đối chiếu 70 model, 944 cột và 40 enum. Không thiếu cột hoặc giá trị enum sau cập nhật.

Người dùng đã đồng ý riêng việc thêm `CANCELLED` vào `StoreCollaboratorStatus`. Đã áp dụng migration `20261205093000_cooperation_invitation_withdrawal` và ghi nhận checksum trong lịch sử migration. Không sửa các hàng nghiệp vụ hay số dư. Sao lưu trước thay đổi tại `database-before-cooperation.json` trong release, quyền riêng tư 600; không đưa nội dung vào báo cáo.

Ba migration cũ chưa được ghi nhận trong lịch sử: `20261123090000_mobile_sample_appeals`, `20261123130000_merge_dev_coupon_sample_contracts`, `20261129120000_kol_coupon_policy_review`. Các cột, enum và bảy index tương ứng đã tồn tại. Không chạy lại hàng loạt hoặc tự chỉnh lịch sử cũ.

`compose.previous.json` giữ cấu hình phục hồi; `compose.next.json` là cấu hình bản mới. Hai file có môi trường riêng tư, không công khai. Trong lần chuyển đầu, cấu hình release cũ không khai báo mạng Docker hiện hữu, gây 502 tạm thời. Đã khôi phục kết nối và sửa cả cấu hình mới/khôi phục để dùng `scanms_app`; kiểm tra HTTPS, mạng và container sau đó đạt.

## Kiểm tra

- Build production frontend và backend: đạt.
- Backend: 239 suite đạt, 3 suite bỏ qua; 2.342 bài đạt, 59 bỏ qua, không thất bại.
- Frontend: 334 bài đạt, 176 bỏ qua theo cấu hình; không thất bại. Cập nhật các fixture kiểm thử cũ theo component Select, nút icon đổi trả và hook polling hiện tại.
- Đăng nhập 5 vai trò và 32 kiểm tra API: tất cả HTTP 200.
- 35 màn hình desktop 1440×960 và cùng 35 màn hình mobile 390×844: đều render, không lỗi JavaScript, không phản hồi 5xx được ghi nhận, không tràn ngang trang.
- Các màn hình bao gồm tài khoản Customer, ví, đơn hàng, KOL dashboard/công cụ/hợp tác/hồ sơ/kênh/KYC/cấp bậc/bảng hạng/thưởng tháng, Shop dashboard/sản phẩm/đơn/hàng mẫu/đổi trả/hợp tác/radar/bảng hạng/ưu đãi/cài đặt/chat, các màn hình quản trị và kế toán.
- Chat WebSocket có xác thực: đạt, không gửi tin nhắn thử.
- SMTP xác thực, Cloudinary ping, API địa phương GHN và GHN thử nghiệm: đạt; không gửi email hoặc tạo vận đơn.

Bằng chứng máy đọc: `domain-audit.local.json`, `ui-audit-20261205.local.json`, `ui-audit-mobile-20261205.local.json`, `backend-tests-20261205.local.log`, `frontend-tests-20261205.local.log`.

## Giới hạn và phần cần theo dõi

Đã xác minh đồng bộ mã nguồn/artifact và các kiểm tra trên, chưa thử mọi tổ hợp nghiệp vụ bằng giao dịch thật. Không tạo đơn mới, chuyển tiền, hoàn tiền, gửi OTP hoặc duyệt hồ sơ thật để kiểm thử production.

Các bài bỏ qua chưa được tính là đã kiểm chứng. Kiểm tra màn hình tự động không thay thế đánh giá trực quan tất cả modal và trạng thái. Bước chụp ảnh bổ sung cuối cùng chưa chạy vì bộ xét duyệt tự động hết hạn mức sử dụng; không phải lỗi kiểm thử ứng dụng.

Google OAuth từng có `origin_mismatch`, cần chủ OAuth client cho phép `https://scanms.io.vn`; chưa xác minh lại đăng nhập Google tương tác trong đợt này. Không có bằng chứng mới để khẳng định cấu hình bên Google đã được sửa. Xem `DOMAIN-DEPLOYMENT-AUDIT.md`.

VPS còn khoảng 69 MiB trống sau xác minh. Cần tăng dung lượng hoặc dọn có chọn lọc với bản sao lưu để bảo đảm vận hành và các lần triển khai tiếp theo; đợt này không xóa release, volume hay dữ liệu cũ.
