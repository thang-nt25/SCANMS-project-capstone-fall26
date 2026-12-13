# SCANMS — Bậc CTV và Deal độc quyền theo chính sách cửa hàng

Tài liệu này chốt hai thay đổi từ bản nghiên cứu `SCANMS_COMMISSION_RESEARCH_AND_REDESIGN (1).md`. Các nhận định về biên lợi nhuận, thưởng mốc tháng, voucher và giá sàn trong bản nghiên cứu là đề xuất để thẩm định riêng; chúng không tự động trở thành quy tắc của hai luồng này.

## 1. Bậc CTV

`SYSTEM_ADMIN` cấu hình từng `CollaboratorTier`: `code`, `minRevenueThreshold`, `commissionMultiplier`, `maintenanceRatio`, `version`. Kỳ xét là GMV hợp lệ của tháng trước theo giờ Việt Nam. Đủ ngưỡng bậc cao hơn thì lên hạng; nếu dưới `minRevenueThreshold × maintenanceRatio` của bậc hiện tại thì hạ tối đa một bậc trong kỳ (Soft Landing). Đồng có ngưỡng 0.

| Bậc | Hệ số khởi tạo | Ngưỡng lên hạng khởi tạo | Tỷ lệ duy trì khởi tạo |
| --- | ---: | ---: | ---: |
| Đồng | 1.00x | 0 ₫ | 60% |
| Bạc | 1.08x | 20.000.000 ₫ | 60% |
| Vàng | 1.16x | 50.000.000 ₫ | 60% |
| Kim Cương | 1.25x | 100.000.000 ₫ | 60% |

Tỷ lệ tiêu chuẩn cho mỗi dòng hàng là `min(trần Store, round(min(tỷ lệ cơ bản SKU hoặc Store, trần Store) × hệ số bậc, 2))`. Giá trị `round` là làm tròn đến 0,01 điểm phần trăm. Ví dụ, tỷ lệ 12% × 1,08 = 12,96%, không phải 13% nếu chưa làm tròn hiển thị.

## 2. Chính sách Deal theo Store

Mỗi `Store` có `shopApprovalMaxRate`, `adminCeilingRate` và `commissionPolicyVersion`. Điều kiện bất biến: `0 ≤ shopApprovalMaxRate ≤ adminCeilingRate ≤ 25`. Deal phải **cao hơn tỷ lệ tiêu chuẩn lớn nhất** trong phạm vi sản phẩm đã chọn. Deal đến ngưỡng Shop do hai bên chấp thuận sẽ kích hoạt; Deal trên ngưỡng Shop phải qua `SYSTEM_ADMIN` độc lập. Khi Admin giảm trần, Deal đã duyệt vẫn giữ tỷ lệ hợp đồng đến khi kết thúc; đề nghị đang chờ được kiểm tra lại theo chính sách mới lúc duyệt.

| Store nội bộ | Tỷ lệ cơ bản khởi tạo | Shop tự duyệt đến | Trần Admin |
| --- | ---: | ---: | ---: |
| Sora Skincare | 12% | 18% | 25% |
| Aura Activewear | 8% | 13% | 18% |
| GreenBio Health | 10% | 15% | 20% |
| Lumière Smart Living | 4% | 7% | 10% |

Các mức trên là **giá trị khởi tạo cho bốn Store đã biết**, không phải ngưỡng cố định theo ngành. Admin có thể chỉnh từng Store. Store khác giữ cấu hình cũ khi migrate, sau đó có thể chỉnh riêng. Cần đối chiếu chi phí và biên lợi nhuận thực tế trước khi dùng các mức khởi tạo trong vận hành thương mại.

Store mới do Admin tạo bắt đầu với ngưỡng Shop bằng tỷ lệ cơ bản của chính Store và trần Admin 25%; Admin có thể chỉnh hai ngưỡng trong mục chính sách hoa hồng.

## 3. Ghi nhận và giải ngân hai giai đoạn

Tại checkout, hệ thống chọn `max(tỷ lệ tiêu chuẩn, tỷ lệ Deal có hiệu lực, tỷ lệ chiến dịch đủ điều kiện)` và giới hạn 25% toàn hệ thống. **Deal là tỷ lệ tổng**, không cộng thêm hệ số bậc. `OrderItem` lưu tỷ lệ tiêu chuẩn, mã bậc, hệ số bậc, tỷ lệ đã áp dụng và số tiền để các thay đổi chính sách sau đó không tính lại đơn cũ.

Khi Deal thắng, hoa hồng tiêu chuẩn chờ hết 14 ngày đổi trả rồi vào số dư khả dụng. Phần `Deal − tiêu chuẩn` nằm ở giỏ chờ KPI; chỉ giải ngân khi KPI đạt và đơn đã qua thời hạn đổi trả, hoặc thu hồi theo quy tắc hoàn trả. Ví dụ Lumière: tỷ lệ cơ bản 4%, Kim Cương 1,25x → tiêu chuẩn 5%; Deal 8% → 5% ở giai đoạn một và 3% ở giỏ KPI. Deal 8% cần Admin vì vượt ngưỡng Shop 7%, dù thấp hơn 16%.

## 4. Quyền thao tác và triển khai

- `GET /tiers` và `GET /tiers/my-status`: danh mục và tiến độ bậc.
- `PATCH /tiers/:id`: chỉ `SYSTEM_ADMIN`; gửi ngưỡng, hệ số, tỷ lệ duy trì và `version`. Kiểm tra thứ tự ngưỡng/hệ số, khóa phiên bản, ghi `AuditLog`, xóa cache.
- `GET /stores/commission-policy/:id`: người dùng đã đăng nhập xem ngưỡng của Store.
- `PATCH /stores/admin/:id/commission-policy`: chỉ `SYSTEM_ADMIN`; gửi hai mức trần và `version`, ghi `AuditLog`.
- Chạy migration `20261211120000_configurable_tiers_store_deal_policy` trước khi chạy backend mới. Migration tạo cột, gán hệ số cho bậc hiện có và khởi tạo bốn Store đã biết. Không tính lại `OrderItem`/`Commission` đã tồn tại.

Phạm vi thay đổi này không bao gồm thiết kế lại thưởng mốc tháng, voucher hoặc công thức `floorPrice` trong bản nghiên cứu đính kèm.
