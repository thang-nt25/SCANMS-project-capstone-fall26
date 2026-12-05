# Đồng bộ scanms.io.vn — 03/12/2026

Đã triển khai toàn bộ nguồn web/API và artifact build từ working tree local, gồm các thay đổi chưa commit. Không push Git, không reset/seed/migrate database, không chạy lại script điều chỉnh tiền trong lần triển khai này. App Mobile không được build APK trong lần đồng bộ tên miền.

- Release đang chạy: `/opt/scanms/.release-full-20261203-complete`.
- Manifest: 3.155 file; 278 file thay đổi so với release trước, gồm 102 file nguồn. Gói chuyển khoảng 2,47 MB; các file không đổi dùng hardlink, các file đổi được thay inode riêng để không sửa bản đang chạy/cũ.
- Đối chiếu checksum staging: 0 file lệch. Đối chiếu container thật: 1.168 backend artifact, 531 frontend artifact và 16 Prisma client, đều 0 file lệch. HTML public khớp checksum build local.
- Dependencies backend và schema Prisma không đổi so với bản nền. Database kiểm tra chỉ đọc đủ 70 model/944 cột, không thiếu cột.
- Backend/frontend production build đạt; 128 kiểm tra backend được chọn cho ví, Deal/KPI, đối soát, Customer orders và đổi trả đạt.
- Đăng nhập năm vai trò và 32 lượt kiểm tra API đạt HTTP 200.
- 17 màn hình thuộc năm vai trò, mỗi màn hình ở desktop 1.440px và điện thoại 390px: 34 lượt render thành công, không ghi nhận page error hoặc HTTP 5xx trong lượt kiểm tra sau khởi động.
- API health UP/database CONNECTED; deep links, public products, Socket.IO polling handshake/websocket upgrade đạt.
- Kiểm tra riêng trên tên miền: 10 ô thực nhận Manager không viền và không tràn cột; doanh thu phí vận hành hiển thị. KOL nhập thử 200.000đ hiện phí 20.000đ và thực nhận 180.000đ; không gửi yêu cầu rút.

## Ngoại lệ Customer sandbox

- `NODE_ENV=production`, `ALLOW_DEMO_WALLET_TOPUP=false`.
- API `/wallets/top-up-demo/availability` trả `available:false`.
- Ví Customer không hiện bộ chọn nạp sandbox ở desktop/mobile. PayOS availability vẫn true.
- Cron production giữ nguyên: `DISABLE_SCHEDULED_JOBS=false`.

## Vận hành và phạm vi xác minh

VPS ban đầu chỉ còn khoảng 11 MB. Đã dọn riêng cache Docker build không sử dụng trên 24 giờ (~118 MB), không xóa image/container/volume hay release cũ. Sau staging còn khoảng 107 MB; cần tăng dung lượng VPS hoặc tổ chức lưu trữ release để có dư địa vận hành lâu dài.

Trong lúc tái tạo container, API có trả 502 ngắn khi backend chưa khởi động xong; sau khởi động tất cả kiểm tra nêu trên đạt. Compose trước được lưu tại `compose.previous.json` trong release mới để phục hồi. Tên miền không thể hiện các đơn giống local nếu đang đăng nhập tài khoản khác; triển khai mã không sao chép lịch sử giữa tài khoản/database.

Đây là xác minh đồng bộ đầy đủ mã/artifact, các API đọc và màn hình nêu trên; không phải nghiệm thu mọi tổ hợp nghiệp vụ. Không tạo đơn, hoàn tiền, duyệt rút tiền, chuyển khoản hoặc gửi tin nhắn thật để kiểm thử.

Bằng chứng local: `deploy/domain-audit.local.json`, `deploy/ui-audit.local.json`, `deploy/ui-audit-mobile-dec03.local.json`; kiểm tra checksum runtime lưu trong `verification.json` của release trên VPS.
