# Nghiên Cứu Học Thuật, Phản Biện Chuyên Sâu & Phương Án Tái Cấu Trúc Cơ Chế Hoa Hồng Đa Ngành Hàng (SCANMS)

> **Tài liệu hợp nhất toàn diện (Post-Defense Review):**  
> Tổng hợp đầy đủ cơ sở pháp lý, 4 nghiên cứu khoa học kinh điển, dữ liệu biên lợi nhuận thực nghiệm, lập luận phản biện bám sát mô hình **Hệ thống quản lý đội ngũ cộng tác viên bán hàng và tiếp thị liên kết (`SCANMS`)**, kiểm toán toàn bộ các điểm hardcode trong mã nguồn (bao gồm cả **Hoa hồng ngành hàng, Bậc CTV, Deal VIP, Giá sàn `floorPrice` và Thưởng doanh số tháng**), bảng so sánh **Nên / Không nên** và lộ trình tái cấu trúc kỹ thuật chi tiết.

---

## 1. Phân Biệt & Phản Biện Học Thuật: "Hoa Hồng" vs "Thù Lao" vs "Tiền Thưởng"

### 1.1. Vì sao Hội đồng nhận xét "Đây là Hoa hồng, không phải Thù lao" là hoàn toàn chính xác?
Dưới góc độ **Luật Thương mại Việt Nam 2005** (Điều 166 – Điều 171), **Thông tư 111/2013/TT-BTC** và chuẩn mực kế toán thương mại điện tử:

| Tiêu chí | Thù lao (`Remuneration / Compensation`) | Hoa hồng (`Commission`) | Đối chiếu thực tế trong SCANMS |
| :--- | :--- | :--- | :--- |
| **Phạm vi khái niệm** | Khái niệm **bao trùm (tập mẹ)**, chỉ mọi khoản trả cho sức lao động hoặc dịch vụ (gồm lương cứng, phụ cấp, phí booking cố định theo bài đăng, thưởng định kỳ, chênh lệch giá tự định đoạt, hoặc hoa hồng). | Khái niệm **chuyên biệt (tập con)** — theo **Khoản 2 Điều 171 Luật Thương mại 2005**: Khi bên giao đại lý/doanh nghiệp **ấn định giá bán cố định** cho khách hàng, khoản trả theo **tỷ lệ phần trăm (`%`) trên giá trị giao dịch thành công** bắt buộc gọi là **Hoa hồng**. | SCANMS khóa giá bán niêm yết & `floorPrice` từ phía doanh nghiệp; CTV không tự nâng giá ăn chênh lệch mà hưởng `%` trên đơn giao thành công (`CPS/CPA`) $\rightarrow$ Bản chất đích xác là **Hoa hồng**. |
| **Góc độ Thuế TNCN (TT 111/2013/TT-BTC)** | Điểm c Khoản 2 Điều 2 liệt kê chung vào nhóm thu nhập từ tiền lương, tiền công (*"tiền dịch vụ khác, thù lao khác"*). | Điểm c Khoản 2 Điều 2 định danh đích danh: **"Tiền hoa hồng đại lý bán hàng hóa, tiền hoa hồng môi giới"** (bao gồm tiếp thị liên kết trực tuyến). Khấu trừ 10% tại nguồn với khoản chi từ `2.000.000 ₫/lần` trở lên cho cá nhân không ký HĐLĐ (Điểm i Khoản 1 Điều 25). | Trong DB hiện tại, bảng đã mang tên chuẩn là `commissions` (`commissionAmount`, `baseCommissionRate`), nhưng giao diện Web lại dịch đồng loạt thành *"Thù lao"* gây lệch chuẩn thuật ngữ chuyên ngành. |
| **Rủi ro khi gọi sai trước Hội đồng** | Gọi `%` chiết khấu đơn hàng là *"thù lao"* dễ bị hiểu nhầm sang **phí booking trả cứng (Flat-fee casting)** bất kể có bán được hàng hay không. | Khẳng định rõ mô hình **Performance-based Marketing (Chỉ trả chi phí khi có doanh thu thực qua 14 ngày đối soát)**. | Cần đổi toàn bộ nhãn `%` trên đơn hàng, Smart Link, Deal VIP thành **Hoa hồng (`Commission`)**. |

### 1.2. Góc độ Phản biện Chiều sâu: Cấu trúc Đãi ngộ 2 Thành phần của Đội ngũ CTV
Không cực đoan xóa bỏ hoàn toàn khái niệm thu nhập tổng hợp, mà phải **phân tầng thuật ngữ chuẩn xác theo đúng tên đề tài** (*Hệ thống quản lý đội ngũ cộng tác viên bán hàng và tiếp thị liên kết*):
- Nếu dự án chỉ là một công cụ gắn link vãng lai thì 100% khoản chi là *Hoa hồng tiếp thị liên kết*.
- Nhưng SCANMS quản lý **đội ngũ CTV bán hàng chuyên nghiệp** theo lý thuyết *Salesforce Compensation* (Basu et al., 1985), trong đó tổng gói đãi ngộ của CTV gồm **2 cấu phần bản chất khác nhau**:
  1. **Hoa hồng bán hàng / Tiếp thị liên kết (`Sales / Affiliate Commission`):** Mọi khoản tính theo **`%` giá trị đơn hàng** (Hoa hồng cơ bản ngành hàng + Hoa hồng theo Bậc + Hoa hồng chênh lệch Deal độc quyền + Hoa hồng chiến dịch/livestream).
  2. **Tiền thưởng đạt mốc doanh số tháng (`Monthly Milestone / Quota Bonus`):** Khoản tiền mặt cố định thưởng cuối kỳ tại `store-monthly-rewards.service.ts` và `commission-rules.service.ts` khi đạt ngưỡng doanh số sạch. Khoản này **không tính theo `%` từng đơn** nên gọi là **Tiền thưởng (`Bonus`)**, không gọi là hoa hồng.
  3. **Tổng thu nhập CTV (`Total Partner Earnings`):** Trên Ví tổng (`WalletPage.tsx`) và Phiếu rút tiền (`PayoutRequest`) = **Hoa hồng đã đối soát + Tiền thưởng mốc tháng**.

---

## 2. Cơ Sở Khoa Học & Benchmark Thực Nghiệm Về Phân Hóa Hoa Hồng Theo Ngành Hàng

### 2.1. 4 Công trình Nghiên cứu Học thuật Nền tảng (Dùng để Trích dẫn Báo cáo & Bảo vệ)

1. **Định lý Cân bằng Biên lợi nhuận Đa sản phẩm — Farley, J. U. (1964):**
   - *Nguồn:* *"An Optimal Plan for Salesmen's Compensation"*, **Journal of Marketing Research**, Vol. 1, No. 2, pp. 39–43. (Mở rộng bởi *Weinberg, C. B., 1975*, *Management Science*).
   - *Chứng minh toán học cốt lõi:* Khi doanh nghiệp kinh doanh nhiều nhóm sản phẩm có **Biên lợi nhuận gộp (`Gross Margin` — $GM_i = \frac{P_i - C_i}{P_i}$)** khác nhau, việc trả chung một tỷ lệ hoa hồng cố định trên **Doanh thu (`Gross Sales`)** là **phi tối ưu (suboptimal)** và gây **lệch hướng nỗ lực (`Effort Misallocation`)**. CTV sẽ dồn lực đẩy mặt hàng giá bán cao nhưng biên lợi nhuận mỏng (dễ đạt GMV thăng hạng), làm doanh thu tăng ảo nhưng lợi nhuận ròng công ty sụt giảm hoặc âm.
   - *Hệ quả thiết kế bắt buộc:* Tỷ lệ hoa hồng ngành hàng $R_i$ **bắt buộc tỷ lệ thuận với biên lợi nhuận gộp $GM_i$** của ngành hàng đó:
     $$R_i = \alpha \times GM_i \quad \text{với } \alpha \in (0, 1) \text{ là tỷ trọng phân bổ ngân sách CAC kênh CTV trên lãi gộp}$$

2. **Lý thuyết Đại diện & Hoa hồng Phi tuyến theo Bậc — Basu, A. K., Lal, R., Srinivasan, V., & Staelin, R. (1985) [BLSS] & Raju, J. S., & Srinivasan, V. (1996):**
   - *Nguồn:* *"Salesforce Compensation Plans: An Agency Theoretic Perspective"*, **Marketing Science**, Vol. 4, No. 4, pp. 267–291; và *"Quota-Based Compensation Plans for Multiterritory Heterogeneous Salesforces"*, **Marketing Science**, Vol. 15, No. 4, pp. 297–314.
   - *Kết luận học thuật:* Dưới sự bất cân xứng thông tin (doanh nghiệp không giám sát trực tiếp giờ làm việc của CTV bên ngoài), một mức hoa hồng phẳng duy nhất không tạo động lực bứt phá. Thiết kế tối ưu là hàm **phi tuyến từng khúc (piecewise-linear tiered rates + quota bonuses)** — xấp xỉ tới **~99% hiệu quả tối ưu lý thuyết** của đường cong BLSS. Tuy nhiên, bước nhảy giữa các bậc và ngưỡng thưởng quota phải **tương thích với biên lợi nhuận và quy mô đơn hàng của từng ngành**, không thể dùng chung một con số cộng phẳng hay một ngưỡng tiền cố định cho mọi ngành.

3. **Mô hình Định phí Giới thiệu theo CLV & Tỷ lệ Chuyển đổi — Libai, B., Biyalogorsky, E., & Gerstner, E. (2003):**
   - *Nguồn:* *"Setting Referral Fees in Affiliate Marketing"*, **Journal of Service Research**, Vol. 5, No. 4, pp. 303–315.
   - *Kết luận học thuật:* Trần hoa hồng tối ưu phụ thuộc vào: **(a) Biên lợi nhuận gộp đơn vị ($GM$)**, **(b) Giá trị vòng đời khách hàng / Tần suất mua lặp lại ($CLV$)** — ngành tiêu hao nhanh (Mỹ phẩm, Thực phẩm sức khỏe) có tỷ lệ khách quay lại mua tự nhiên cao nên chịu được `%` hoa hồng đơn đầu cao hơn ngành hàng lâu bền (Điện tử gia dụng vài năm mới mua 1 lần), và **(c) Xác suất khách tự mua không cần CTV**.

4. **Quản trị Rủi ro & Động lực trong Mô hình Affiliate Nội bộ (`In-House`) — Edelman, B., & Brandi, W. (2015):**
   - *Nguồn:* *"Risk, Information, and Incentives in Online Affiliate Marketing"*, **Journal of Marketing Research**, Vol. 52, No. 1, pp. 1–12 (Harvard Business School).
   - *Kết luận học thuật:* Đội ngũ quản trị **In-House** kiểm soát các hành vi lách luật/gian lận vùng xám (tự mua trục lợi, spam voucher, phá giá thương hiệu) hiệu quả hơn thuê mạng lưới trung gian bên ngoài nhờ sự đồng nhất lợi ích với lợi nhuận dài hạn của nhãn hàng — đây là cơ sở học thuật bảo vệ kiến trúc **In-House Multi-Store + Maker-Checker + Escrow 14 ngày** của SCANMS.

### 2.2. Đối chiếu Dữ liệu Biên lợi nhuận Ngành & Tỷ lệ Hoa hồng Thị trường Thực tế

Tổng hợp từ bộ dữ liệu biên lợi nhuận ngành bán lẻ của **GS. Aswath Damodaran (NYU Stern School of Business)**, báo cáo Retail Operations Benchmark và biểu phí thực tế tại **TikTok Shop Vietnam, Shopee Affiliate, ACCESSTRADE Vietnam, Amazon Associates**:

| Ngành hàng (Ánh xạ 4 Store của SCANMS) | Biên lợi nhuận gộp bán lẻ / D2C (*Gross Margin*) | Đặc thù AOV & Tần suất mua lại (*CLV*) | Shopee Affiliate (Hoa hồng cơ bản sàn) | Amazon Associates (Biểu phí cố định) | ACCESSTRADE VN (Brand D2C Campaigns) | TikTok Shop VN (Seller tự đặt theo biên) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **1. Mỹ phẩm & Chăm sóc da** (*Sora Skincare*) | **60% – 75%** | AOV vừa (`180k–450k`), tiêu hao nhanh (1–2 tháng), CLV rất cao | ~3.68% (cộng Xtra Brand lên 15%–25%) | **10.00%** (*Luxury Beauty* — cao nhất sàn) | **10% – 20%** | **10% – 25%** |
| **2. Thực phẩm dinh dưỡng & Sức khỏe** (*GreenBio Health*) | **55% – 75%** | AOV vừa (`135k–350k`), tiêu hao đều hàng tháng, cần uy tín chuyên gia/KOC | ~3.68% (cộng Xtra 10%–20%) | 1.00% – 4.50% | **10% – 18%** | **10% – 20%** |
| **3. Thời trang & Đồ tập thể thao** (*Aura Activewear*) | **48% – 60%** *(Damodaran Apparel: 56.88%)* | AOV vừa (`320k–450k`), chịu rủi ro tồn kho size/màu & đổi size | ~3.68% (cộng Xtra 10%–18%) | **4.00%** (*Apparel & Fashion*) | **8% – 15%** | **8% – 18%** |
| **4. Thiết bị điện tử & Gia dụng thông minh** (*Lumière Smart Living*) | **18% – 30%** *(Damodaran Electronics: 15%–28%)* | **AOV cao (`650k–1.450k+`)**, chu kỳ mua dài (2–5 năm), bảo hành & ship kiện lớn cao | **1.58% – 3.50%** *(thấp nhất toàn sàn)* | **2.00% – 4.50%** *(PC 2.5%, Audio 3%, Kitchen 4.5%)* | **3% – 10%** | **4% – 10%** |

---

## 3. Lập Luận Phản Biện Sâu Bám Sát Đề Tài SCANMS (Điểm Ăn Tiền Khi Bảo Vệ)

1. **Phản biện Định vị Mô hình (D2C In-House Brand Gross Margin $\neq$ Marketplace Take-Rate):**
   - Shopee hay Amazon là **sàn trung gian mở**: Sàn chỉ thu phí sàn (*take-rate* ~5%–10% từ người bán), nên phần *"Hoa hồng cơ bản của sàn"* trích lại cho Affiliate chỉ còn `1.5% – 3.68%`.
   - **SCANMS** là **Hệ thống Quản lý Đội ngũ CTV Nội bộ của Doanh nghiệp sở hữu trực tiếp 4 chuỗi nhãn hàng D2C**. Doanh nghiệp nắm trọn **Biên lợi nhuận gộp của chủ thương hiệu (`Brand Gross Margin`: 22% đến 70%)** và dùng mạng lưới CTV/KOL như **kênh chi phí thu hút khách hàng theo hiệu quả (`Performance-based CAC`)** thay cho quảng cáo trả trước. Vì vậy, khung hoa hồng của SCANMS tương đương với **Brand Direct Commission / Seller Affiliate trên TikTok Shop & ACCESSTRADE D2C (`4% – 25%` tùy ngành)** chứ không phải hoa hồng trích lại của sàn trung gian.

2. **Phản biện Bù trừ Giá trị Đơn hàng Trung bình (`AOV Parity` — Công bằng thu nhập thực tế cho CTV):**
   - Giảm hoa hồng ngành Điện tử (*Lumière Smart Living*) xuống `4% – 5%` (thấp hơn 3 lần so với `12%` của Mỹ phẩm *Sora*) có khiến CTV bỏ không bán đồ Điện tử?
   - **Chứng minh bằng số liệu thực ngay trong `catalog.data.ts`:**
     - Bán 1 Sữa rửa mặt *Sora* (`180.000 ₫`) × Hoa hồng cơ bản Mỹ phẩm `12%` = **`21.600 ₫/đơn`**; Kem chống nắng (`320.000 ₫` × `12%`) = **`38.400 ₫/đơn`**.
     - Bán 1 Nồi chiên không dầu *Lumière* (`1.450.000 ₫`) × Hoa hồng cơ bản Điện tử `4%` = **`58.000 ₫/đơn`**; Bàn phím cơ (`890.000 ₫` × `4%`) = **`35.600 ₫/đơn`**.
   - **Kết luận:** Nhờ **AOV ngành Điện tử cao gấp 3–5 lần ngành Mỹ phẩm**, mức hoa hồng `4%` vẫn mang lại **thu nhập tiền mặt tuyệt đối (`VNĐ/đơn`) cao hơn hoặc tương đương** `12%` ngành Mỹ phẩm, vừa giữ chân KOC Tech/Gia dụng, vừa bảo vệ tuyệt đối biên lợi nhuận mỏng `22%–28%` của doanh nghiệp.

3. **Phản biện Chống Lệch Động lực Xét Hạng & Thưởng Tháng (`Anti-Gaming Tier & Quota Evaluation`):**
   - Nếu xét hạng Bạc/Vàng/Kim Cương hay thưởng tháng chỉ dựa trên **tổng GMV thô** không gắn với biên lợi nhuận ngành, CTV sẽ ưu tiên đẩy hàng Điện tử giá trị cao (`1.450.000 ₫`) để nhanh đạt mốc `20M / 50M / 100M` và hưởng cộng phẳng `+3%` hoặc thưởng tháng lớn, làm doanh nghiệp lỗ ròng trên đơn hàng Điện tử.
   - Do đó, **cả Hoa hồng cơ bản, Hệ số Bậc CTV, Trần Deal VIP, Trần Voucher và Ngưỡng + Trần Thưởng tháng đều phải động hóa theo cấu hình DB gắn với biên lợi nhuận ngành hàng**.

---

## 4. Kiểm Toán Toàn Diện Codebase Hiện Tại: 8 Điểm Hardcode & Mâu Thuẫn Toán Học

Qua rà soát trực tiếp mã nguồn Backend, Prisma Seed và Frontend, dưới đây là **8 điểm đang bị hardcode hoặc mâu thuẫn** cần xử lý triệt để:

| # | Vị trí trong Codebase | Hiện trạng Hardcode / Lỗ hổng | Hệ quả sai lệch nghiệp vụ |
| :-: | :--- | :--- | :--- |
| **1** | `backend/prisma/seeds/catalog.seed.ts` (L36, L102–103)<br>`backend/prisma/seeds/data/catalog.data.ts` | Cả 4 Store (từ *Sora Mỹ phẩm* đến *Lumière Điện tử*) đều gán `defaultCommissionRate: 10`, `customCommissionRate: 10`, và **`floorPrice = 0.70 * price`** (dư địa tối đa chỉ 30%). | `pricing-math.ts` tính `minSafePrice = ceil(0.70 * price / 0.65) = 1.077 * price > price` $\rightarrow$ **100% SKU seed đang vi phạm giá sàn an toàn của chính hệ thống**, và Điện tử có `floorPrice` 70% là phi thực tế. |
| **2** | `backend/src/modules/commissions/commission-calculator.service.ts` (L29, L59–61) | Bỏ qua `_defaultCommissionRate` của Store và `customCommissionRate` của Product; đóng cứng **`const baseRate = new Prisma.Decimal(10)`** và trần **`25`**. | Không thể phân hóa hoa hồng cơ bản theo ngành hàng hoặc SKU dù cột DB đã có sẵn. |
| **3** | `backend/src/modules/commissions/commission-policy.ts` (L1–10)<br>`backend/src/modules/tiers/tiers.service.ts` (L76, L150) | Đóng cứng `BASE_COMMISSION_RATE = 10`, `MAX_COMMISSION_RATE = 25`; hàm `tierBonusByName` dùng **Regex tên** (`+1%/+2%/+3%`) và **ghi đè luôn cột `extraBonusPercentage` trong DB**. Ngưỡng duy trì đóng cứng **`* 0.6`** tại `getMaintenanceThreshold`. | Không cho Admin chỉnh sửa tỷ lệ bậc hay ngưỡng duy trì trong DB; cộng phẳng `+3%` làm vỡ biên ngành Điện tử (`4% -> 7%`). |
| **4** | `backend/prisma/seeds/data/people.data.ts` (L57–62)<br>`backend/src/modules/tiers/tiers.controller.ts` | Đóng cứng ngưỡng bậc `0 / 20M / 50M / 100M` và bonus `0 / 1 / 2 / 3` trong seed. `TiersController` **không có API `PATCH/PUT`** để Admin cấu hình lại bậc hay ngưỡng. | Ngưỡng lên hạng bị chết cứng từ lúc seed, không thích ứng khi quy mô doanh nghiệp hoặc ngành hàng thay đổi. |
| **5** | `backend/src/modules/affiliate-deals/deal-proposal-creation.ts` (L33)<br>`affiliate-deals.service.ts` (L909)<br>`exclusive-deal-activation.ts` (L83, L213) | Khóa cứng biên đề xuất **`10%–25%`** (hoặc `11%–25%`) và khóa cứng ngưỡng `SHOP_MANAGER` tự duyệt **`<= 16%`** cho mọi Store. | Quản lý Store Điện tử có thể tự duyệt Deal `16%` gây lỗ nặng; ngược lại Store Mỹ phẩm muốn Deal `17%–18%` lại bị đẩy lên Admin không cần thiết. |
| **6** | `backend/src/modules/commission-rules/store-monthly-rewards.service.ts` (L108–112)<br>`create-commission-rule.dto.ts` (L56–68)<br>`frontend/src/components/promotions/MonthlyRewardsPanel.tsx` (L64) | **Hardcode & Thiếu ràng buộc ngưỡng Thưởng tháng:**<br>- `MonthlyRewardsPanel.tsx` hardcode giá trị khởi tạo `useState("50000000")`.<br>- `store-monthly-rewards.service.ts` hàm `validateReward` **chỉ kiểm tra `rewardAmount <= targetRevenue`** (tức cho phép đề xuất thưởng tới **100%** doanh thu mà không kiểm tra biên lãi gộp ngành hàng!).<br>- `create-commission-rule.dto.ts` cho `bonusPercentage` từ `0%` đến `100%` không chặn theo trần biên ngành.<br>- Ngưỡng doanh số tháng không tham chiếu quy mô/AOV Store hay ngưỡng hoa hồng đã chi ở đơn hàng. | Cửa hàng Điện tử có thể vô tình tạo mốc thưởng tháng `50M` thưởng `5M` (`10%`) cộng với `7%` hoa hồng đơn + `5%` voucher = **`22%`** tổng chi phí kênh trên biên lãi gộp `22%` $\rightarrow$ **hòa vốn hoặc lỗ ròng**! Ngược lại, một Shop quy mô nhỏ hoặc AOV thấp bị gợi ý mặc định `50M` là bất khả thi với CTV. |
| **7** | `backend/src/modules/pricing/pricing-math.ts` (L1–22)<br>`backend/src/modules/coupons/coupons.service.ts` (L3403–3439) | Đóng cứng `DEFAULT_MAX_VOUCHER_RATE = 0.10`, `DEFAULT_MAX_COMMISSION_RATE = 0.25` (hệ số chia `0.65`) và khoảng Voucher KOL `3%–20%` chung cho mọi ngành. | Ép ngành Điện tử phải gánh công thức `minSafePrice` của Mỹ phẩm; không chặn được Voucher KOL `20%` trên mặt hàng biên `20%`. |
| **8** | `frontend/src/utils/partner-tier.ts` (L14–18)<br>`frontend/src/components/affiliate/DealKpiProgress.tsx` (L32)<br>Nhiều file UI (`WalletPage.tsx`, `VipExceptionsPage.tsx`, `KolProductCommissionTable.tsx`) | Frontend suy ngược tên hạng từ con số cứng `{ 10: 'Đồng', 11: 'Bạc', 12: 'Vàng', 13: 'Kim Cương' }` và tính `standardRate - 10`. Thuật ngữ trên UI dùng lẫn lộn chữ *"Thù lao"* cho các khoản `%` hoa hồng. | Khi đổi sang đa ngành hàng (vd: Điện tử `4%`), UI lập tức hiển thị *"Hạng chưa xác định"* hoặc phép trừ âm `-6%`. |

---

## 5. Kiến Trúc Thiết Kế Động Toàn Diện (Zero-Hardcode Architecture)

Để loại bỏ 100% hardcode từ **Hoa hồng cơ bản $\rightarrow$ Bậc CTV $\rightarrow$ Deal VIP $\rightarrow$ Giá sàn $\rightarrow$ Thưởng doanh số tháng**, toàn bộ hệ thống được tổ chức thành **4 lớp tham số động lưu trong Database**, mọi con số đều có thể cấu hình bởi `SYSTEM_ADMIN` (có versioning & `AuditLog`) và tự động kiểm soát biên lợi nhuận gộp.

### 5.1. Lớp 1 — Chính sách Hoa hồng theo Ngành hàng (`CategoryCommissionPolicy`)

Áp dụng Định lý **Farley (1964)** với tỷ trọng phân bổ ngân sách kênh CTV trên Biên lợi nhuận gộp:
- Hoa hồng cơ bản: $\alpha_{\text{base}} \approx 17\%\text{–}19\% \cdot GM$
- Trần `SHOP_MANAGER` tự duyệt Deal: $\alpha_{\text{shop\_max}} \approx 26\%\text{–}30\% \cdot GM$
- Trần đặc cách `SYSTEM_ADMIN`: $\alpha_{\text{admin\_max}} \approx 36\%\text{–}40\% \cdot GM$

| Mã Ngành (`code`) & Store Nội bộ | Biên Lãi Gộp ($GM$) | `floorPrice` Chuẩn (% Giá bán) | Hoa hồng Cơ bản Ngành ($R_{\text{base}}$) | Trần Bậc Cao Nhất ($1.25 \times R_{\text{base}}$) | Ngưỡng `SHOP_MANAGER` Tự Duyệt ($\le R_{\text{shop\_max}}$) | Trần Đặc Cách `SYSTEM_ADMIN` ($\le R_{\text{ceiling}}$) | Trần Voucher KOL ($R_{\text{voucher\_max}}$) | Trần Quỹ Thưởng Tháng ($R_{\text{bonus\_max}}$) | Tổng Chi Kênh Kịch Trần ($R_{\text{ceiling}} + R_{\text{voucher}} + R_{\text{bonus}}$) |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **`COSMETICS`** (*Sora Skincare*) | 60% – 75% | **58% – 62%** | **`12.0%`** | **`15.0%`** | **`<= 18.0%`** | **`25.0%`** | **`10.0%`** | **`5.0%`** | **40.0%** (Còn **60%** $\ge$ `floorPrice`, Lãi ròng sau COGS 30% = **+30%**) |
| **`HEALTH`** (*GreenBio Health*) | 55% – 70% | **64% – 66%** | **`10.0%`** | **`12.5%`** | **`<= 15.0%`** | **`20.0%`** | **`10.0%`** | **`4.0%`** | **34.0%** (Còn **66%** $\ge$ `floorPrice`, Lãi ròng sau COGS 35% = **+31%**) |
| **`FASHION`** (*Aura Activewear*) | 48% – 60% | **70% – 72%** | **`8.0%`** | **`10.0%`** | **`<= 13.0%`** | **`18.0%`** | **`8.0%`** | **`3.0%`** | **29.0%** (Còn **71%** $\ge$ `floorPrice`, Lãi ròng sau COGS 45% = **+26%**) |
| **`ELECTRONICS`** (*Lumière Smart Living*) | 18% – 30% | **82% – 84%** | **`4.0%`** | **`5.0%`** | **`<= 7.0%`** | **`10.0%`** | **`5.0%`** | **`2.0%`** | **17.0%** (Còn **83%** $\ge$ `floorPrice`, Lãi ròng sau COGS 76% = **+7%**, **KHÔNG BAO GIỜ LỖ**) |

> **Công thức Giá bán an toàn tối thiểu (`minSafePrice`) động theo từng ngành:**
> $$\text{minSafePrice}_c = \left\lceil \frac{\text{floorPrice}}{1 - R_{\text{voucher\_max}, c} - R_{\text{ceiling}, c}} \right\rceil$$

### 5.2. Lớp 2 — Bậc CTV Động (`CollaboratorTier` — Không hardcode Regex hay `60%`)

Thay vì hardcode `+1%/+2%/+3%` và `0.6` trong code, mọi tham số của `CollaboratorTier` được lưu trong DB và cho phép `SYSTEM_ADMIN` cấu hình qua API:
- `code`: `BRONZE | SILVER | GOLD | DIAMOND` (không dùng Regex đoán tên).
- `minRevenueThreshold`: Ngưỡng doanh số quy đổi xét lên hạng (cấu hình được trong DB, không chốt cứng trong code).
- `maintenanceRatio`: Tỷ lệ duy trì hạng (mặc định `0.60`, nhưng đọc từ DB để Admin điều chỉnh theo chiến dịch/năm tài chính).
- `commissionMultiplier`: **Hệ số nhân theo Bậc** thay cho cộng `%` phẳng:

| Mã Bậc | Tên | Hệ số Nhân (`commissionMultiplier`) | Mỹ phẩm (`12%`) | Sức khỏe (`10%`) | Thời trang (`8%`) | Điện tử (`4%`) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| `BRONZE` | **Đồng** | **`1.00x`** | `12.0%` | `10.0%` | `8.0%` | `4.0%` |
| `SILVER` | **Bạc** | **`1.08x`** | `13.0%` | `10.8%` | `8.6%` | `4.3%` |
| `GOLD` | **Vàng** | **`1.16x`** | `13.9%` | `11.6%` | `9.3%` | `4.6%` |
| `DIAMOND` | **Kim Cương** | **`1.25x`** | `15.0%` | `12.5%` | `10.0%` | `5.0%` |

- **Cơ chế chống trục lợi xét hạng chéo ngành (Khuyến nghị nâng cao):** Thay vì cộng thẳng GMV thô (1 đơn Điện tử `1.45M` bằng 8 đơn Sữa rửa mặt `180k`), điểm xét hạng tháng tính theo **Doanh thu quy đổi trọng số ngành (`Weighted Qualifying GMV`)** hoặc **Tổng Hoa hồng cơ bản tạo ra** — giúp CTV ngành Mỹ phẩm/Dinh dưỡng và Điện tử có cơ hội thăng hạng công bằng theo đúng giá trị lợi nhuận đóng góp cho doanh nghiệp.

### 5.3. Lớp 3 — Thỏa thuận Deal Độc Quyền & Quyết toán 2 Giai đoạn Động

1. **Hoa hồng cơ bản SKU:** $R_{\text{sku\_base}} = \text{clamp}(\text{Product.customCommissionRate} ?? \text{Category.baseRate},\; R_{\text{min}, c},\; R_{\text{shop\_max}, c})$.
2. **Giỏ 1 — Hoa hồng Tiêu chuẩn (Chờ 14 ngày đổi trả):** $R_{\text{standard}} = \min(R_{\text{ceiling}, c},\; \text{round}(R_{\text{sku\_base}} \times M_{\text{tier}}, 1))$.
3. **Giỏ 2 — Hoa hồng Chênh lệch Deal KPI (Chờ 100% KPI + 14 ngày, KHÔNG cộng dồn Bậc):**
   - Nếu $R_{\text{standard}} < R_{\text{deal}} \le R_{\text{shop\_max}, c}$: `SHOP_MANAGER` tự duyệt.
   - Nếu $R_{\text{shop\_max}, c} < R_{\text{deal}} \le R_{\text{ceiling}, c}$: Bắt buộc `SYSTEM_ADMIN` duyệt đặc cách.
   - Phần treo chờ KPI: $R_{\text{kpi\_diff}} = \max(0,\; R_{\text{deal}} - R_{\text{standard}})$.

### 5.4. Lớp 4 — Cơ Chế Thưởng Mốc Doanh Số Tháng Động (Không Hardcode Ngưỡng `50M`, Không Vỡ Biên Lãi)

Cả hai phân hệ thưởng tháng (`StoreMonthlyRewardPolicy` và `CommissionRule`) phải bỏ toàn bộ con số mặc định cứng (`"50000000"`, `amount <= kpi`, `bonusPercentage <= 100%`) và áp dụng **3 quy tắc động** sau:

1. **Gợi ý Ngưỡng Mục tiêu Động theo Quy mô Thực tế của Cửa hàng (`Dynamic Baseline Target`):**
   - Không gán cứng `"50000000"` trên UI `MonthlyRewardsPanel.tsx`.
   - Backend cung cấp endpoint `GET /api/monthly-rewards/stores/:storeId/recommended-baseline` tính toán từ dữ liệu thực của Store:
     - **Mức gợi ý 1 (Khởi động):** $\approx \text{AOV}_{\text{store}} \times 25 \text{ đơn}$ (làm tròn triệu đồng).
     - **Mức gợi ý 2 (Tăng trưởng):** $\approx \max(\text{Trung vị doanh số CTV tháng trước} \times 1.25,\; \text{AOV}_{\text{store}} \times 50 \text{ đơn})$.
     - *Ví dụ thực tế:* Với *GreenBio* (AOV ~220k), 50 đơn chỉ khoảng `11.000.000 ₫`; còn *Lumière* (AOV ~1.000k), 50 đơn là `50.000.000 ₫`. Ngưỡng phải đi theo AOV và lịch sử từng Store chứ không áp 1 con số `50M` chết!
     - `SHOP_MANAGER` vẫn có quyền tự nhập `targetRevenue` và `rewardAmount` tùy ý trong giới hạn an toàn bên dưới (hoặc chọn từ mức gợi ý).

2. **Chặn Trần Tiền Thưởng Tháng Theo Dư Địa Biên Lãi Ngành (`Margin-Safe Reward Cap`):**
   - Thay thế hàm `validateReward` lỏng lẻo hiện tại (`amount.gt(kpi)`) trong `store-monthly-rewards.service.ts` và `commission-rules.service.ts` bằng công thức kiểm soát biên gộp:
     $$\text{rewardAmount} \le \text{targetRevenue} \times R_{\text{bonus\_max}, c}$$
     *(và tương ứng cho `CommissionRule`: `bonusPercentage <= R_bonus_max, c`, hoặc `achievementBonus <= minMonthlyRevenue * R_bonus_max, c`)*.
   - Trong đó $R_{\text{bonus\_max}, c}$ đọc từ `CategoryCommissionPolicy.maxMonthlyBonusRate` (ví dụ: Mỹ phẩm `<= 5%`, Sức khỏe `<= 4%`, Thời trang `<= 3%`, Điện tử `<= 2%`).
   - **Ngoại lệ vượt trần thưởng tháng:** Nếu Shop muốn đặt thưởng tháng cao hơn $R_{\text{bonus\_max}, c}$ (ví dụ chiến dịch xả kho/ra mắt sản phẩm mới), hệ thống đánh dấu cờ `requiresAdminOverride = true` và **chỉ `SYSTEM_ADMIN` mới được duyệt** (tương tự cơ chế Deal vượt ngưỡng Shop và Khuyến mãi dưới `minSafePrice`).

3. **Cấu hình Nhiều Mốc Lũy Tiến Động (`Dynamic Tiered Milestones`):**
   - Một Store có thể cấu hình 1 mốc (`StoreMonthlyRewardPolicy`) hoặc nhiều bậc mốc (`CommissionRule`: Khởi động / Bứt phá / Xuất sắc) trong DB với `effectiveFrom`, `effectiveTo`, `version`, tất cả đều bị kiểm tra điều kiện đơn điệu (mốc doanh số cao hơn không được có tỷ lệ thưởng thấp hơn mốc trước) và kiểm tra trần biên ngành $R_{\text{bonus\_max}, c}$.

---

## 6. Bảng So Sánh Tổng Hợp: NÊN vs KHÔNG NÊN (Do's & Don'ts)

| Khía cạnh | ❌ KHÔNG NÊN LÀM | ✅ NÊN LÀM | Căn cứ Bảo vệ trước Hội đồng |
| :--- | :--- | :--- | :--- |
| **1. Thuật ngữ Hệ thống** | Gọi các khoản `%` chiết khấu đơn hàng là *"Thù lao"*; hoặc gọi tiền thưởng cố định cuối tháng là *"Hoa hồng"*. | - Khoản `%` trên đơn hàng/Deal/Link $\rightarrow$ **Hoa hồng (`Commission`)**.<br>- Khoản thưởng cố định đạt KPI tháng $\rightarrow$ **Thưởng doanh số tháng (`Milestone Bonus`)**.<br>- Tổng ví rút $\rightarrow$ **Tổng thu nhập CTV (`Partner Earnings`)**. | Khoản 2 Điều 171 Luật Thương mại 2005 & Điểm c Khoản 2 Điều 2 Thông tư 111/2013/TT-BTC. |
| **2. Tỷ lệ theo Ngành hàng** | Áp đồng phục `10%` gốc – `16%` Shop – `25%` trần cho mọi Store từ Mỹ phẩm đến Điện tử. | Thiết lập bảng **`CategoryCommissionPolicy`** trong DB theo Biên lợi nhuận gộp từng ngành (Mỹ phẩm `12%–25%`, Sức khỏe `10%–20%`, Thời trang `8%–18%`, Điện tử `4%–10%`). | Định lý **Farley (1964, *JMR*)** & thực nghiệm biên lợi nhuận ngành của Damodaran. |
| **3. Đối chiếu Sàn TMĐT** | Lấy nguyên mức `1.58% – 3.68%` của Shopee Affiliate / Amazon áp cho SCANMS. | Giữ khung **D2C In-House Brand Commission (`4% – 25%`)** gắn với `floorPrice` + chứng minh **bù trừ AOV** (`4%` của `1.45M` = `58k/đơn` > `12%` của `180k` = `21.6k/đơn`). | Giữ đúng bản sắc **Hệ thống quản lý nội bộ CTV đa nhãn hàng D2C**, không lệch sang sàn TMĐT mở. |
| **4. Cơ chế Bậc CTV (`Tier`)** | Hardcode Regex `tierBonusByName` (`+1%, +2%, +3%`), hardcode ngưỡng `20M/50M/100M` và hardcode `0.6` duy trì; suy ngược hạng từ `10/11/12/13` ở UI. | Lưu **`code`, `commissionMultiplier` (`1.00x–1.25x`), `minRevenueThreshold`, `maintenanceRatio`** trong DB để Admin cấu hình động; lưu snapshot `tierCode` vào đơn hàng. | Lý thuyết **BLSS (1985)** & **Raju-Srinivasan (1996)**; không làm vỡ biên ngành Điện tử khi lên hạng Kim Cương. |
| **5. Thưởng Mốc Tháng** | Hardcode ngưỡng mặc định `50.000.000 ₫` trên UI; chỉ check `rewardAmount <= targetRevenue` (cho phép thưởng tới 100% doanh thu!). | Gợi ý ngưỡng động theo **`AOV * targetOrders` của từng Store**, và **chặn trần tiền thưởng theo `maxMonthlyBonusRate` của ngành hàng** (`2%–5%`), vượt trần phải qua `SYSTEM_ADMIN`. | Bảo toàn công thức lợi nhuận ròng `Net Margin > 0` khi CTV hưởng đồng thời cả Hoa hồng đơn + Voucher + Thưởng tháng. |
| **6. Bảo vệ Giá sàn & Voucher** | Hardcode `0.10` + `0.25` = `0.35` trong `pricing-math.ts` và `floorPrice = 0.70 * price` trong seed. | Đọc `maxVoucherRate` và `adminCeilingRate` từ `CategoryCommissionPolicy` của từng ngành khi tính `minSafePrice`; seed `floorPrice` khớp biên ngành. | Đảm bảo **100% sản phẩm** hợp lệ toán học (`price >= minSafePrice`), không bán lỗ ở ngành biên mỏng. |
| **7. Dữ liệu Lịch sử & Sổ cái** | Thay đổi chính sách ngành/bậc rồi tính lại hoa hồng các đơn đã phát sinh trước đó. | **Snapshot bất biến** `(categoryCode, baseRate, tierCode, multiplier, appliedStandardRate, dealRate)` vào `OrderItem` & `Commission` tại thời điểm đặt đơn. | Bảo toàn tuyệt đối tính toàn vẹn của `FinancialLedger` và đối soát 14 ngày. |

---

## 7. Lộ Trình Thực Thi Kỹ Thuật Chi Tiết (Làm Như Thế Nào?)

### Giai đoạn 1 — Prisma Schema & Migration (`backend/prisma/schema.prisma`)
1. **Tạo model `CategoryCommissionPolicy`:**
   - Trường: `id`, `code` (unique: `COSMETICS`, `HEALTH`, `FASHION`, `ELECTRONICS`), `name`, `typicalGrossMarginMin`, `typicalGrossMarginMax`, `baseCommissionRate`, `minProductRate`, `shopApprovalMaxRate`, `adminCeilingRate`, `maxVoucherRate`, `maxMonthlyBonusRate`, `recommendedFloorRatio`, `version`, `updatedBy`, `updatedAt`.
2. **Mở rộng `Store`:** Thêm `categoryPolicyId` liên kết `CategoryCommissionPolicy`.
3. **Mở rộng `CollaboratorTier`:** Thêm `code` (`BRONZE | SILVER | GOLD | DIAMOND`), `commissionMultiplier` (`Decimal(5,2)`), `maintenanceRatio` (`Decimal(4,2)`), `sortOrder`, `version`, `updatedAt`.
4. **Mở rộng `Commission` & `OrderItem`:** Thêm `tierCodeSnapshot` (nullable string) hoặc lưu đủ trong `rawPayload.goodsPricing` để UI hiển thị chính xác hạng tại thời điểm mua mà không suy đoán từ số `%`.

### Giai đoạn 2 — Tái Cấu Trúc Backend Logic (Xóa 100% Hardcode)
1. **`commissions/commission-policy.ts` & `commission-calculator.service.ts`:**
   - Xóa hằng số tĩnh `BASE_COMMISSION_RATE = 10`, `MAX_COMMISSION_RATE = 25` và hàm Regex `tierBonusByName()`.
   - Viết hàm thuần `resolveStandardCommissionRate(skuBaseRate, tierMultiplier, adminCeilingRate)` và `resolveEffectiveCommissionRate(standardRate, dealRate, campaignRate, adminCeilingRate)`.
   - `CommissionCalculatorService` sử dụng `product.customCommissionRate ?? store.categoryPolicy.baseCommissionRate` và `tier.commissionMultiplier`.
2. **`tiers/tiers.service.ts` & `tiers.controller.ts`:**
   - Xóa dòng ghi đè `extraBonusPercentage` bằng Regex; đọc `maintenanceRatio` từ chính `tier` trong DB thay cho `* 0.6`.
   - Thêm endpoint `PATCH /api/tiers/:id` (chỉ `SYSTEM_ADMIN`) cho phép cập nhật `minRevenueThreshold`, `commissionMultiplier`, `maintenanceRatio` (kèm optimistic lock `version` + `AuditLog` + xóa cache `tiers:all`).
3. **`affiliate-deals/` (`deal-proposal-creation.ts`, `affiliate-deals.service.ts`, `exclusive-deal-activation.ts`):**
   - Đọc `categoryPolicy` của Store để kiểm tra:
     - Biên đề xuất hợp lệ: `standardRate < rate <= categoryPolicy.adminCeilingRate`.
     - Ngưỡng tự duyệt vs đẩy Admin: `rate > categoryPolicy.shopApprovalMaxRate` $\rightarrow$ `PENDING_ADMIN_APPROVAL`.
4. **`commission-rules/` (`store-monthly-rewards.service.ts`, `commission-rules.service.ts`, DTOs):**
   - Bổ sung `GET /api/monthly-rewards/stores/:storeId/recommended-baseline` trả về ngưỡng gợi ý động dựa trên AOV thực tế của Store và trần thưởng tối đa `categoryPolicy.maxMonthlyBonusRate`.
   - Sửa `validateReward()` để kiểm tra `rewardAmount <= targetRevenue * categoryPolicy.maxMonthlyBonusRate` (nếu vượt trần phải gắn cờ/chỉ `SYSTEM_ADMIN` mới được duyệt).
   - Sửa `CommissionRulesService.create()` & `update()` để kiểm tra `bonusPercentage` / `achievementBonus` theo `categoryPolicy.maxMonthlyBonusRate` của Store.
5. **`pricing/pricing-math.ts` & `pricing.service.ts` & `coupons/coupons.service.ts`:**
   - Truyền `categoryPolicy.maxVoucherRate` và `categoryPolicy.adminCeilingRate` vào `calculateMinSafePrice()`.
   - Giới hạn `%` Voucher KOL theo `categoryPolicy.maxVoucherRate` của ngành hàng.
6. **`backend/prisma/seeds/` (`catalog.seed.ts`, `people.data.ts`, `commission.seed.ts`):**
   - Seed 4 bản ghi `CategoryCommissionPolicy` và 4 bản ghi `CollaboratorTier` (`1.00x / 1.08x / 1.16x / 1.25x`).
   - Seed `floorPrice` và `customCommissionRate` của 4 Store theo đúng Bảng 5.1 để **100% SKU seed thỏa mãn `price >= minSafePrice(floorPrice)`**.

### Giai đoạn 3 — Cập Nhật Web Frontend (Giữ nguyên 100% Hệ màu Vàng Be `#C59B58` / `#FAF8F5`)
1. **Xóa Hardcode UI:**
   - Sửa `frontend/src/utils/partner-tier.ts` và `DealKpiProgress.tsx` đọc tên hạng và tỷ lệ từ API/snapshot của đơn hàng, bỏ map cứng `{ 10: 'Đồng', 11: 'Bạc', 12: 'Vàng', 13: 'Kim Cương' }`.
   - Sửa `MonthlyRewardsPanel.tsx`: Gọi API gợi ý baseline của Store thay cho `useState("50000000")`, hiển thị cảnh báo trần thưởng theo biên lợi nhuận ngành ngay trên form tạo chính sách.
2. **Màn hình Cấu hình cho `SYSTEM_ADMIN`:**
   - Tại Hub `/admin/products-pricing` (hoặc tab Chính sách Hoa hồng), thêm bảng **Khung Hoa hồng theo Ngành hàng** & **Cấu hình Bậc CTV** cho phép Admin tinh chỉnh trực tiếp (không cần đụng code) và xem ngay tác động lên `minSafePrice`.
3. **Chuẩn hóa Thuật ngữ Toàn hệ thống:**
   - Đổi toàn bộ nhãn *"Mức thù lao"*, *"Thù lao tiêu chuẩn"*, *"Deal thù lao"* thành **"Hoa hồng"** (`Hoa hồng cơ bản ngành`, `Hoa hồng tiêu chuẩn theo bậc`, `Hoa hồng Deal độc quyền`); giữ **"Thưởng doanh số tháng"** cho `MonthlyRewardsPanel` và **"Tổng thu nhập"** trên `WalletPage.tsx`.
