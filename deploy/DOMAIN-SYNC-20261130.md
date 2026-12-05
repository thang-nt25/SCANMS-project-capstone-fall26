# Đồng bộ scanms.io.vn ngày 30/11/2026

## Cập nhật tiếp buổi chiều 30/11/2026

Ngày 01/12: đưa nút “Chấm dứt hợp tác” cạnh tên Shop, khung nhỏ cao 24px và căn giữa, giữ nguyên điều kiện hiển thị và hộp xác nhận. Kiểm tra 1440/390/320px qua; frontend dùng `/opt/scanms/.release-full-20261130-terminatepos`, backend không đổi.

Ngày 01/12: sửa nhóm nút hợp tác KOL: bố cục cũ chỉ có 3 ô nhưng có 4 nút khi đã hợp tác. Nay 3 ô hành động đều nhau và 1 ô tìm kiếm, điều chỉnh khi quan hệ bị khóa; màn hình dưới 360px rút biểu tượng phụ để giữ đủ chữ trên một hàng. Build và kiểm tra 1440/390/320px qua. Frontend hiện tại `/opt/scanms/.release-full-20261130-collabrow`, backend và nghiệp vụ giữ nguyên.

### Tái kiểm tra toàn bộ theo yêu cầu cuối ngày 30/11/2026

- So sánh local với release mới nhất `partialreview`: 3.148 file, **0 file thay đổi/thiếu**, gồm cả source chưa commit và artifact. Kiểm tra file thật trong container và source VPS: 1.433 source/config, 1.168 backend artifact, 531 frontend artifact, 16 Prisma client; không có checksum lệch, HTML khớp build local. Không cần triển khai lại cùng nội dung.
- Chạy lại 36 lượt mở trang thuộc 5 vai trò ở 1.440/390px: không lỗi render, page error hay HTTP 5xx được ghi nhận. 14 API đọc đều HTTP 200.
- Kiểm tra riêng cả bốn banner ở 320/390/430/1.440px; hai banner phụ cùng hàng trên điện thoại. Giá ngang sản phẩm, nhãn hoàn tiền, hộp chi tiết, trạng thái tháng duyệt một phần và lịch sử 36.000đ + 3.000đ đều qua trên tên miền.
- Customer sandbox availability vẫn false, UI ví không có bộ chọn sandbox; runtime `NODE_ENV=production`, `ALLOW_DEMO_WALLET_TOPUP` không bật, cron production vẫn hoạt động.
- Không tạo đơn, cộng thưởng, hủy đơn, hoàn tiền hay chuyển tiền thật để kiểm thử. Đây là xác minh đồng bộ mã/artifact và các luồng đọc đã nêu, không khẳng định mọi tổ hợp nghiệp vụ đã được nghiệm thu.

Sửa nhãn kỳ thưởng: còn pending và đã approved thì “Duyệt một phần”; pending cùng rejected thì “Đang xét duyệt”; giữ chi tiết số lượng bên dưới. Browser test desktop/mobile qua, frontend triển khai tại `/opt/scanms/.release-full-20261130-partialreview`; dữ liệu xét duyệt không đổi.

Sửa lịch sử Escrow bỏ sót điều chỉnh voucher: truy vấn thêm ledger `VOUCHER_COMMISSION_FIX` được audit liên kết đúng commission, vẫn giới hạn wallet chủ sở hữu. Không sửa hoặc chạy lại ledger/repair. Đơn E30AB55A hiện hai bút toán 36.000đ gốc và 3.000đ bổ sung, tổng 39.000đ. 8 kiểm thử qua; local/tên miền và UI lịch sử được xác minh. Runtime hiện tại `/opt/scanms/.release-full-20261130-movements`; manifest không lệch checksum. Backend local đã nạp lại.

Đơn giá trong Đối soát thù lao được chuyển vào từng dòng sản phẩm, căn phải ngang tên; ô sản phẩm gộp hai cột sản phẩm/đơn giá để tên xuống dòng không gây lệch giá. Kiểm tra căn hàng và mở chi tiết desktop/mobile qua. Frontend hiện tại `/opt/scanms/.release-full-20261130-pricealign`, backend và số tiền không đổi.

Bỏ dòng chú thích cuối bảng “Chênh lệch Deal chỉ mở khóa khi đủ KPI và hoàn tất đối soát.” theo yêu cầu; tổng tiền và điều kiện giải ngân giữ nguyên. Frontend được triển khai tại `/opt/scanms/.release-full-20261130-footer`.

Đổi tab “Yêu cầu chi trả” thành “Rút tiền KOL”, chú thích số lượng thành “yêu cầu rút tiền KOL chờ duyệt”. Frontend hiện tại dùng `/opt/scanms/.release-full-20261130-koltab`; chỉ đổi nhãn, không thay đổi luồng xử lý hay dữ liệu.

Đổi tên tab Manager từ “Bảo chứng Escrow · 14 ngày” thành “Đối soát thù lao”; mốc 14 ngày vẫn nằm ở từng đơn. Frontend được triển khai riêng tại `/opt/scanms/.release-full-20261130-tabname`, backend giữ nguyên.

Thu gọn hiển thị sản phẩm Escrow: ảnh 36px, tên sản phẩm, dòng phân loại/số lượng/nhãn ngắn; bỏ liên kết hồ sơ thành dòng riêng. Nhãn là nút mở hộp chi tiết gồm phân loại, số lượng, đơn giá, ý nghĩa trạng thái và đường dẫn hồ sơ. Test trình duyệt desktop/mobile qua; kiểm tra trực tiếp đúng đơn hỗn hợp hoàn tiền trên tên miền cũng qua. Chỉ frontend cập nhật tại `/opt/scanms/.release-full-20261130-compact`; backend và tiền giữ nguyên. Manifest 3.148 file, không lệch checksum.

Tiếp tục bổ sung trạng thái thu nhập theo từng dòng sản phẩm trong Escrow: căn cứ Refund SUCCEEDED và ReturnItem để phân biệt đã hoàn tiền, còn tính thù lao, hoàn một phần, tạm giữ và đổi hàng bảo lưu. Không chỉnh số dư, commission hoặc ledger. Đối chiếu đơn `DH-2026-4F040A06`: dòng Vitamin C 21.5% được ghi REFUNDED, dòng Vitamin C 15% ELIGIBLE; tổng chuẩn 30.800đ và Deal giữ 14.000đ không đổi. 9 kiểm thử backend qua; kiểm tra trực tiếp Manager trên tên miền ở 1.440/390px thấy đúng hai nhãn. Release hiện tại `/opt/scanms/.release-full-20261130-refundlabels`, manifest 3.147 file, không có checksum sai lệch. Cờ sandbox tiếp tục tắt; bản phục hồi được giữ.

Hai banner phụ trên điện thoại được sửa tiếp thành hai cột cùng hàng, tỷ lệ ảnh 2:1, chiều cao bằng nhau, không còn viền trống do object-contain. Kiểm tra trực tiếp tên miền ở 320/390/430px đều cùng hàng; desktop 1.440px giữ cách xếp hai hàng bên phải. Release frontend hiện tại là `/opt/scanms/.release-full-20261130-shortcuts`; kiểm tra checksum toàn bộ vẫn không có sai lệch. Backend tiếp tục dùng release PM và sandbox Customer vẫn tắt.

Cập nhật banner điện thoại sau lượt đồng bộ: sửa `MarketplaceHero.tsx` vốn vẫn dùng bố cục chữ trên/ảnh dưới ở màn hình dưới 640px. Nay dùng ảnh nền liền khối, chữ bên trái và nhãn Freeship góc trên. Kiểm tra cả bốn slide trên tên miền ở 320/390/430/1.440px đều qua; thông số bố cục desktop được đối chiếu không thay đổi. Chỉ kích hoạt frontend tại `/opt/scanms/.release-full-20261130-banner`, giữ nguyên backend và cờ khóa sandbox. Bản trước vẫn được giữ để phục hồi.

Đã đồng bộ toàn bộ working tree web/API mới nhất, bao gồm sửa ảnh biến thể và khung chọn giỏ hàng, cache sau hủy đơn Customer, chống nhấp nháy bảng đối soát, giao diện giải thích Deal, trạng thái kỳ thưởng, ưu tiên KOL đã nhận thưởng/đạt KPI, ghi chú xét duyệt và vị trí ô chọn tháng. Không push Git hoặc chạy lại script sửa tiền trong đợt này.

- Đối chiếu manifest bản trước: 113 file thay đổi, gồm 17 file source; gói chênh lệch khoảng 1,5 MB.
- Manifest mới có 3.142 file. Source/config 1.430 file, backend build 1.165 file, frontend build 531 file, Prisma client 16 file; kiểm tra source và runtime đều không lệch checksum. HTML tên miền khớp build local.
- Frontend/backend build thành công; 75 kiểm thử backend liên quan qua. Các kiểm tra trình duyệt cho hủy đơn, ảnh biến thể, kỳ thưởng, giải thích Deal và tải nền escrow đều qua; hai kiểm tra ban đầu thiếu RAM khi chạy song song đã chạy lại tuần tự thành công.
- Kiểm tra 18 đường dẫn của đủ năm vai trò, mỗi đường dẫn ở 1.440px và 390px (36 lượt): render được, không ghi nhận page error hoặc HTTP 5xx. Trang mua sắm công khai kiểm tra thêm ở hai kích thước cũng qua.
- 14 API đọc có xác thực trả HTTP 200; endpoint pending-work có dữ liệu trạng thái từng kỳ thưởng mới. Customer sandbox availability trả `false`, giao diện ví không có bộ chọn sandbox trên cả hai kích thước. PayOS giữ nguyên.
- Release mới: `/opt/scanms/.release-full-20261130-pm`. Giữ release trước và bản sao runtime/Compose để phục hồi. Các file không thay đổi dùng hardlink, không xóa image hay dữ liệu cũ. Cấu hình cron production giữ nguyên.
- Báo cáo checksum VPS: `/opt/scanms/deploy/full-release-20261130-pm.verification.json`. Báo cáo kiểm tra UI/API được lưu riêng tại `.dev-runtime/domain-full-pm-audit.local.json` và `.dev-runtime/domain-full-pm-api.local.json`.

Đây là xác minh đồng bộ mã, các màn hình và API đọc; không phải nghiệm thu mọi tổ hợp nghiệp vụ. Không tạo đơn, hoàn tiền, cộng thưởng, duyệt rút tiền hoặc chuyển khoản thật để kiểm thử. App APK không được build lại trong lần cập nhật tên miền này.

Đã triển khai frontend và backend từ working tree trên nhánh `tuan`, commit nền `5ac9ecff`, bao gồm các sửa chưa commit tại thời điểm đóng gói. Không push Git trong đợt này.

## Phạm vi và bằng chứng

- Source/config: đối chiếu 1.427 file, không lệch checksum.
- Backend build đang chạy: 1.165 file, không lệch checksum.
- Frontend build đang chạy: 531 file, không lệch checksum.
- Prisma client đang chạy: 16 file, không lệch checksum; dependencies Linux giữ nguyên vì package-lock không đổi.
- HTML trả về trên tên miền trùng checksum bản build local.
- Database hiện có đủ 70 model và 944 cột mà Prisma client cần; không chạy migration, reset hoặc seed.
- Build frontend/backend thành công; 216 kiểm thử backend được chọn liên quan ví, thu hồi, coupon, Deal, nhân sự, AI và GHN đều qua.
- Đăng nhập đủ năm vai trò và 32 API đọc đều HTTP 200.
- 17 màn hình của năm vai trò kiểm tra ở desktop và viewport điện thoại 390px: mở được, không có page error hoặc HTTP 5xx được ghi nhận trong các lượt kiểm tra sau kích hoạt.
- Trang chủ, deep link, public products, Socket.IO handshake và WebSocket chat có xác thực đều qua.

## Các thay đổi đã lên tên miền

Gói triển khai chứa toàn bộ source/build web và API hiện tại: các cải tiến từ Quy/Thịnh; giao diện ví và lịch sử; nhãn số tiền tiêu chuẩn đã nhận; cách tính thù lao trước voucher shop; đề xuất coupon và luồng xét duyệt; công cụ hợp tác và link; nhập số tiền bồi hoàn GHN; phân quyền và tìm kiếm mới. Không chạy lại các script sửa dữ liệu tài chính trong đợt triển khai.

## Ngoại lệ người dùng yêu cầu

- Customer không có chức năng nạp tiền sandbox trên tên miền: frontend production không gọi availability để bật công cụ này; backend production khóa thao tác và cờ `ALLOW_DEMO_WALLET_TOPUP=false`.
- API availability xác nhận `available: false`; kiểm tra UI ví Customer ở cả hai kích thước không hiện bộ chọn nạp thử.
- Nạp PayOS vẫn khả dụng.

## Vận hành và phục hồi

VPS thiếu dung lượng để build image đầy đủ nên sử dụng các artifact đã xác minh gắn chỉ đọc vào image Linux hiện có. `deploy/compose.prebuilt.yml` trên VPS lưu đường dẫn mount của bản đang chạy; source và các thư mục `deploy-dist` trên VPS cũng được đồng bộ. Không xóa image có tag, dữ liệu hoặc volume cũ. Giữ nguyên cấu hình cron production. Bản preview đã tắt cron và được dừng/xóa sau kiểm tra.

Manifest/checksum và bản sao runtime trước triển khai được giữ tại `/opt/scanms/.release-full-20261130`; báo cáo máy chủ tại `/opt/scanms/deploy/full-release-20261130.verification.json`. Các thư mục release đang được mount phải được giữ khi dọn VPS. Bản sao cấu hình Compose cũ cũng nằm trong thư mục release.

## Giới hạn

Kết quả xác nhận đồng bộ code/artifact và các đường đọc/màn hình đã kiểm tra; không khẳng định mọi tổ hợp nghiệp vụ đã nghiệm thu đầu cuối. Không tạo đơn, hoàn tiền, duyệt rút tiền, chuyển khoản, gửi OTP hoặc gửi tin nhắn thật để thử. Cấu hình và quyền của nhà cung cấp bên ngoài vẫn là điều kiện độc lập với việc đồng bộ code.

## Sửa chuyển Shop và khung chat — 01/12/2026

- Xác nhận lỗi cache: quay lại Shop đã tải có thể giữ sản phẩm của Shop trước. Dữ liệu sản phẩm/hàng mẫu nay gắn với storeId; phục hồi đúng cache và chặn phản hồi cũ khi chuyển Shop nhanh. Xóa lựa chọn sản phẩm khi đổi Shop.
- Khung chat chỉ hiển thị hội thoại thuộc Shop đang chọn; xóa ngữ cảnh sản phẩm ghim cũ. Ảnh/video co theo chiều rộng trên điện thoại; tin dài và xuống dòng đã kiểm tra.
- TypeScript và production build qua; hai kiểm thử browser về cache, phản hồi chậm/lỗi và hội thoại rỗng qua. Kiểm thử chỉ đọc trên tên miền chuyển A → B → A khớp API sản phẩm từng Shop.
- Frontend: `/opt/scanms/.release-full-20261201-chat-switch`. Đối chiếu manifest 3.148 file không lệch; backend, sổ cái và chính sách sandbox không đổi. Không gửi tin, tạo đơn hay yêu cầu tài chính để kiểm thử.

## Căn khung chủ Shop bằng khung KOL — 01/12/2026

- Trang `/merchant/kol-hub` dùng khoảng lề/sidebar bằng KOL; khung desktop co theo chiều cao thực tế còn lại, gộp thanh điều hướng và vùng chat trong một viền chung, bỏ khoảng hở và padding đáy thừa.
- Đo local ở viewport 1536×900: hai khung cùng x=317, y=85, rộng 1152, cao 795px. Vùng chat chủ Shop tăng từ 806×601 lên 825×620px. Kiểm tra thêm 390px không tràn ngang; TypeScript/production build qua.
- Frontend release `/opt/scanms/.release-full-20261201-chat-frame`; backend và dữ liệu nghiệp vụ không đổi.

## Thiết kế khung thiết lập mã KOL — 01/12/2026

- Thay thẻ vàng cảnh báo bằng khung trắng viền vàng be; tiêu đề mã và trạng thái rõ ràng, rút hướng dẫn còn một dòng Shop thiết lập → Manager duyệt.
- Bốn trường bố trí 2×2 trên desktop, 1 cột trên điện thoại; chiều cao 44px đồng đều, tiền có phân cách hàng nghìn, lịch đủ chỗ ngày giờ. Hai nút chân khung cân đối, CTA ghi rõ Gửi Manager duyệt.
- Kiểm thử component cô lập 320/390/768/1440px qua, không gửi duyệt/từ chối trên dữ liệu thật. Giữ giới hạn giảm 3–20%, giảm tối đa từ 10.000đ và bội số 10.000đ; không thay luồng backend.
- Release frontend `/opt/scanms/.release-full-20261201-coupon-review`.

Bổ sung sửa lịch: DateTimePicker trước đây inline và max-width theo ô nên lịch bị bó hẹp. Nay portal cố định trong lớp modal, tự chọn vị trí trong viewport, không kéo giãn form. Khung và input nền trắng. Fixture mở lịch ở 320/390/768/1440px đều rộng 256px, không tràn và các field đều 44px. Release tiếp `/opt/scanms/.release-full-20261201-coupon-calendar`.

## Thu gọn khoảng trống tiêu đề hợp tác KOL — 01/12/2026

Giảm chiều cao tối thiểu tiêu đề desktop từ 91px xuống 76px, căn giữa nội dung, đưa cụm tab và Deal lên gần tiêu đề hơn. Kiểm tra tiêu đề/nút tại 1440/390/320px qua. Chỉ sửa CSS khoảng cách; release `/opt/scanms/.release-full-20261201-chat-spacing`.

## Icon tìm KOL bằng AI — 01/12/2026

Đưa Tìm KOL bằng AI lên tiêu đề danh sách, thành icon Radar 32×32 cạnh dấu cộng và thu gọn; có title/aria-label. Bỏ nút chữ riêng dưới tìm kiếm, giữ nguyên hành động mở AI Radar. Kiểm tra 1440/390/320px ba icon đều nhau và AI mở đúng; build qua. Frontend release `/opt/scanms/.release-full-20261201-ai-icon`.

## Thu gọn nhẹ header KOL phía Shop — 01/12/2026

Ảnh đại diện 40→36px, tên 16→15px, nút 36→32px, nhóm nút 27rem→24rem, giảm gap/padding tiêu đề. Giữ nguyên hành động và responsive. Kiểm tra header desktop/điện thoại và build qua. Release `/opt/scanms/.release-full-20261201-compact-kol-header`.

## Căn đường phân cách hai tiêu đề — 01/12/2026

Đồng bộ chiều cao tiêu đề Nhà sáng tạo theo tiêu đề KOL bằng ResizeObserver và CSS variable, áp dụng khi bố cục hai cột từ 640px. Tự khớp khi đổi KOL/độ rộng, không ép chiều cao cố định gây cắt nội dung. Đo đáy hai header tại 768/1024/1440/1920px lệch dưới 1px; kiểm tra mobile 390px và nút AI qua. Release frontend `/opt/scanms/.release-full-20261201-heading-align`.

## Căn ô tìm kiếm theo hàng tab — 01/12/2026

Bỏ padding đầu khu tìm kiếm khi hai cột, tăng input lên 42px bằng hàng tab bên phải. Đo mép trên và chiều cao tại 768/1024/1440/1920px qua; mobile giữ khoảng đệm. Release frontend `/opt/scanms/.release-full-20261201-search-align`.

## Căn hàng bộ lọc với thanh Deal — 01/12/2026

Thu khoảng cách đầu hàng bộ lọc từ 8px xuống 1px để khớp viền tab bên phải; input display:block bỏ khoảng chân dòng. Đo header, input và mép bắt đầu bộ lọc/tab trên desktop/tablet. Release `/opt/scanms/.release-full-20261201-filter-align`.

## Nối thẳng viền dưới bộ lọc và thanh Deal — 01/12/2026

Bỏ padding đáy thừa của vùng tìm kiếm, hàng bộ lọc cao 39px cộng viền 1px khớp thanh Deal thực tế 40px. Giữ căn giữa nút. Đo viền dưới trên hội thoại Yến Nhi ở 768/1024/1440/1920px qua. Release `/opt/scanms/.release-full-20261201-filter-border`.

## Tái đối chiếu toàn bộ tên miền — 01/12/2026

- Release hiện hành `filter-border`: 3.148 file local/release khớp, không file thay đổi/thiếu. Đối chiếu source VPS và artifact thực trong container: 1.433 source/config, 1.168 backend artifact, 531 frontend artifact và 16 Prisma client; không checksum lệch; HTML phục vụ khớp build local. Không cần triển khai lại cùng nội dung.
- 36 lượt mở trang của Customer/KOL/Shop/Manager/Admin ở 1440/390px qua, không page error hoặc HTTP 5xx ghi nhận. 14 API đọc trả 200. Bốn banner kiểm tra tại 320/390/430/1440px qua.
- Customer sandbox availability false; không hiện lựa chọn sandbox trên UI ví. Runtime production=true, sandboxEnabled=false, scheduledJobsDisabled=false. Không gửi yêu cầu nạp sandbox hay giao dịch tài chính để thử.
- VPS chỉ còn khoảng 17MiB trống. Chưa xóa file/release hay thay đổi dung lượng trong lượt kiểm tra này.
- Phạm vi xác minh là đồng bộ source/build và những kiểm thử đọc đã nêu; không khẳng định mọi tổ hợp thao tác ghi dữ liệu đều đã được kiểm thử từ đầu đến cuối.

## Form hồ sơ sáng tạo 3 tab — 01/12/2026

- Thay ba phần xếp dọc bằng ba tab Kênh chính / Lĩnh vực hợp tác / Giới thiệu, không thêm logo hoặc tiêu đề ScanMS như ảnh tham khảo.
- Giữ nguyên dữ liệu khi chuyển tab, lưu nháp và bước định danh. Nút Tiếp theo xác minh từng nhóm; Quay lại trở về tab trước. Lỗi mở tab chứa trường cần bổ sung. Các liên kết yêu cầu sửa hồ sơ mở lại tab kênh khi cần.
- Fixture browser 390/1440px qua: chỉ một panel hiện, giữ nội dung sau đổi tab, thiếu ngành hàng mở đúng tab lỗi. Ba kiểm tra luồng hồ sơ cũ qua. Không gửi hồ sơ thật khi kiểm thử.

Build production form 3 tab qua. Đã tải gói cập nhật nhưng chưa kích hoạt tên miền: preflight dừng trước mọi thay đổi do VPS còn dưới 14MiB trống. Release đang chạy vẫn là `filter-border`; bản local đã sẵn sàng. Không xóa release hoặc bỏ qua kiểm tra dung lượng.

## Tinh gọn thành 2 tab và cân hai khung — 01/12/2026

Theo yêu cầu tiếp: gộp Giới thiệu vào tab Lĩnh vực & Giới thiệu, chọn ngành hàng bằng 4 thẻ radio 2×2 trên desktop/1 cột mobile, bỏ dropdown. Hai khung main/summary stretch bằng chiều cao desktop, footer nằm đáy main. Thiếu giới thiệu hoặc ngành đều mở tab 1. Chọn ngành xóa lỗi cũ. Fixture 390/1440px qua, đo top/bottom hai khung desktop khớp; build production qua. Chỉ hoàn tất local; triển khai tên miền vẫn chờ xử lý thiếu dung lượng VPS, không thay bản production.

## Chữ ví dụ kênh và nháp theo tài khoản — 01/12/2026

Tên thaonhi.skincare trong ảnh là placeholder, không phải giá trị hồ sơ khách mới. Đổi tất cả ví dụ kênh sang tên chung, số người theo dõi sang hướng dẫn nhập. Đồng thời khắc phục nháp dùng khóa chung: key mới có userId, không đọc nháp legacy không có chủ sở hữu, không tải vào hồ sơ read-only hoặc ghi đè kênh đang có; sau gửi thành công chỉ xóa nháp của người gửi. Không tự di chuyển nháp legacy sang tài khoản hiện tại.

Fixture browser xác nhận B không thấy nháp legacy/nháp A, A khôi phục đúng nháp của mình; kiểm thử tab và hai khung desktop/mobile cùng ba test luồng hồ sơ qua. Chỉ local, production vẫn chưa cập nhật do VPS thiếu dung lượng.

## Gợi ý tên kênh theo Customer — 01/12/2026

socialChannelFields nhận tên Customer để tạo placeholder riêng: pun pham → @punpham và URL theo đúng nền tảng; bỏ dấu/khoảng trắng cho handle, Facebook dùng tên hiển thị, không có tên hợp lệ thì dùng ví dụ chung. Áp dụng kênh chính/kênh bổ sung, chỉ placeholder không ghi dữ liệu thật. Sáu unit test và fixture browser 390/1440px qua, gồm ô trống hiển thị @punpham, phân tách nháp A/B và giữ dữ liệu khi đổi tab. Local; tên miền tiếp tục chờ giải phóng dung lượng.

## Hai tab eKYC và tài khoản nhận tiền — 01/12/2026

Bước định danh tách thành hai tab trong cùng khung, không thêm tiêu đề lớn. Tab eKYC chứa CCCD/mã số thuế cùng hàng và hai ô ảnh bằng nhau; tab nhận tiền có ghi chú cạnh tên tab Có thể bổ sung khi rút tiền. Bỏ thẻ Napas/escrow trang trí; chỉ hiện tóm tắt ngân hàng và 4 số cuối khi đầy đủ. Quay lại chuyển tab, Tiếp theo kiểm tra đủ 12 số CCCD và hai ảnh, tab cuối Gửi hồ sơ. Validation tự mở tab lỗi kể cả khi gửi từ tab ngân hàng; ngân hàng không thêm required. Liên kết yêu cầu sửa hồ sơ mở đúng tab.

Fixture desktop/mobile và ba test luồng submit qua, không gửi hồ sơ thật. Local hoàn tất; chưa deploy vì VPS thiếu dung lượng đã được báo trước.

## Thiết kế hộp xác nhận gửi hồ sơ — 01/12/2026

Tách PartnerSubmitConfirmation dùng Modal có focus/scroll, rộng tối đa 2xl thay 480px, nền trắng. Lưu ý khóa rút hai câu; nhóm Kênh sáng tạo và Định danh & nhận tiền riêng. Tóm tắt tên ngân hàng ngắn, số tài khoản/chủ tài khoản và tên ngân hàng đầy đủ cuối nhóm; số người theo dõi tiếng Việt. Nút cùng chiều cao44px, trạng thái gửi khóa hành động, giữ nguyên executeKolSubmit. Fixture 390/1440px kiểm tra dữ liệu/overflow/nút callback giả qua, production build qua. Chỉ local, chưa lên tên miền do thiếu dung lượng VPS.

## Tự nhận kết quả duyệt nâng cấp — 01/12/2026

Trang nâng cấp đọc trạng thái mới bỏ cache, kiểm tra nền 3 giây khi hồ sơ chưa xác minh, kiểm tra thêm khi focus/pageshow/visibilitychange. VERIFIED thực trên profile được ưu tiên hơn reviewStatus cũ; sau duyệt gọi auth.getMe để đồng bộ quyền/header, dừng polling khi đã xác minh, không đổi workspace tự ý. Cập nhật nền không bật loading hoặc ghi đè form nếu trạng thái chưa đổi.

Fixture giả lập pending→verified với reviewStatus cũ qua: màn hình tự đổi không reload, profile refresh và polling dừng. Không duyệt tài khoản thật. Local; chưa deploy do VPS thiếu dung lượng.
