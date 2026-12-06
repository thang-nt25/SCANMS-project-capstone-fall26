# Chuyển nguồn style web sang Tailwind — 05/12/2026

Đã chuyển 9.754 khai báo CSS còn lại trong `frontend/src/index.css` sang Tailwind v4 `@apply`, theo kiến trúc Tailwind đã có của dự án. Không đổi selector, media query, thứ tự cascade, trạng thái tương tác hay logic TSX/API.

Giữ các biến theme và 76 khai báo animation bên trong `@keyframes`: Tailwind không cho phép `@apply` trong keyframes. Giữ file `.css` đầu vào là yêu cầu bình thường của Tailwind v4, không phải quay về hệ thống CSS riêng.

## Bằng chứng giữ giao diện

- So sánh toàn bộ CSS AST sau biên dịch trước/sau: khớp selector, at-rule, thứ tự khai báo, giá trị và `!important`; chỉ chuẩn hóa khoảng trắng sau dấu phẩy ngoài chuỗi.
- Build production đạt. Tất cả frontend artifact khớp checksum release trước; CSS vẫn là `index-DORHCitD.css`, cùng nội dung từng byte.
- Gói triển khai có đúng một file nguồn thay đổi, không xóa file nào. Đã xác minh 3.177 file trên server sau đồng bộ.
- CSS/JS public HTTPS khớp checksum. Health HTTP 200. Không restart container vì artifact runtime không thay đổi.

## Đồng bộ tên miền

Release đang chạy vẫn là `/opt/scanms/.release-full-20261205-complete`. Nguồn `source/frontend/src/index.css` và manifest đã cập nhật atomically, không ghi đè inode dùng chung với release cũ.

Snapshot `/opt/scanms/.release-full-20261205-tailwind` giữ bản nguồn mới và bản khôi phục `index.previous.css`, `manifest.previous.json`. Biến môi trường và khóa nạp tiền sandbox Customer được giữ nguyên.

Theo đồng ý riêng của người dùng, đã xoay và dọn nhật ký hệ thống cũ bằng `journalctl --vacuum-size=32M`, giải phóng 88 MiB. Không xóa database, đơn hàng, ảnh, volume hay release ứng dụng. Sau stage còn khoảng 60 MiB trống; VPS vẫn cần bổ sung dung lượng cho vận hành lâu dài.

## Mobile và phần giữ nguyên

Web trên điện thoại sử dụng cùng bundle CSS responsive, đã khớp từng byte với trước chuyển đổi. App Mobile riêng sử dụng React Native/Expo và không import CSS này; không sửa API, dependency hay giao diện native trong đợt chuyển đổi. Không build APK.

Các CSS trong `public/reference/css` là tài sản trang tham chiếu; được giữ nguyên để các trang đó tiếp tục hoạt động. Không viết lại CSS thư viện ngoài hoặc nội dung nhúng.

## Kiểm thử

Build log: `tailwind-build-20261205.local.log`. Chứng minh tương đương: `.tmp/tailwind-index-20261205/report.json`, `before.css`, `after.css`.

Hai lượt test đầu gặp điều kiện môi trường: Chrome bị giới hạn quyền, cổng fixture 5203 bị tiến trình test khác giữ, và web local 5173 chưa chạy. Đã khởi động server local và chạy lại tuần tự với quyền trình duyệt. Kết quả cuối lưu ở `tailwind-tests-final-20261205.local.log`.

Kết quả cuối: **334 bài đạt, 0 thất bại, 176 bỏ qua theo cấu hình sẵn có**. Các bài bỏ qua không được tính là đã kiểm chứng. Các kiểm thử trình duyệt đang bật, gồm bố cục hàng mẫu desktop/mobile, theo dõi và tạo vận đơn thử nghiệm, đã chạy thành công trong lượt cuối.

Chi tiết kiến trúc và script chuyển đổi: `frontend/scripts/TAILWIND-MIGRATION.md`.
