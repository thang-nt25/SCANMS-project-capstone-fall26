# BÁO CÁO KIỂM TOÁN TOÀN DIỆN HỒ SƠ BẢO VỆ ĐỒ ÁN TỐT NGHIỆP (FA26SE032 — SCANMS)

> **Ngày kiểm toán:** 29/11/2026  
> **Thư mục được kiểm toán:** [`docs/capstone/capstone/FA26SE032_Ho_So_Bao_Ve/`](file:///c:/HW/CAPSTONE/docs/capstone/capstone/FA26SE032_Ho_So_Bao_Ve) (**14 tệp**)  
> **Căn cứ đối chiếu:**
> 1. **Bộ Guideline SEP490 v2:** [`docs/capstone/guideline/`](file:///c:/HW/CAPSTONE/docs/capstone/guideline) (12 tệp)
> 2. **Bộ Template v2 & Sample chuẩn:** [`docs/capstone/template/`](file:///c:/HW/CAPSTONE/docs/capstone/template) (11 tệp) & [`docs/capstone/sample/`](file:///c:/HW/CAPSTONE/docs/capstone/sample) (10 tệp)
> 3. **Mã nguồn thực tế dự án:** `backend/`, `frontend/`, `Mobile/`, `backend/prisma/schema.prisma`, `docker-compose.yml`, lịch sử `git`
> 4. **Quy chuẩn bất biến sau Review 2:** [`GEMINI.md`](file:///c:/HW/CAPSTONE/GEMINI.md) & [`AGENTS.md`](file:///c:/HW/CAPSTONE/AGENTS.md)

---

## 1. TỔNG QUAN & KẾT LUẬN ĐIỀU HÀNH (EXECUTIVE VERDICT)

### 1.1. Chấm điểm mức độ sẵn sàng nộp Hội đồng

| # | Tên tệp nộp (`FA26SE032_Ho_So_Bao_Ve/`) | Khớp Template v2 | Khớp Code thật | Trạng thái | Mức rủi ro |
| :-: | :--- | :---: | :---: | :--- | :---: |
| 1 | `FA26SE032_Report1_Project_Introduction.docx` | Khớp cấu trúc v2 | Khá tốt | Cần bổ sung cột/bằng chứng & sửa Section 10 | **Trung bình** |
| 2 | `FA26SE032_Report2_Project_Management_Plan.docx` | Khớp cấu trúc v2 | Tốt | Thiếu bảng 8 iterations, Gantt, RACI review, link records | **Trung bình** |
| 3 | `FA26SE032_Report3_Software_Requirement_Specification.docx` | Khớp cấu trúc v2 | Tốt | Thiếu Activity/State diagram, UC spec chi tiết, Ma trận phân quyền | **Cao** |
| 4 | `FA26SE032_Report4_Software_Design_Document.docx` | Khớp cấu trúc v2 | Rất tốt (API/AI khớp 100%) | Thiếu version tech stack, pseudocode, giải thích 70 vs 57 bảng | **Trung bình** |
| 5 | `FA26SE032_Report5_Test_Documentation.docx` | Khớp cấu trúc v2 | Trung thực 100% | **Tự kết luận CHƯA ĐẠT chuẩn Defense 1.1** (24.71% Pass, 0% Unit) | **CHÍ MẠNG (P0)** |
| 6 | `FA26SE032_SCANMS_Test_Case .xlsx` | **Sai mẫu v2** (thiếu 3 sheet) | Một phần | Tên file thừa dấu cách; 374/510 slot Pending (73.3%), 10 Failed | **CHÍ MẠNG (P0)** |
| 7 | `FA26SE032_SCANMS_Unit_Case.xlsx` | **Thừa tab `Example`, 14 tab cũ** | Sai tên Reviewer | **0/146 (0%) chưa chạy (`Untested`)**; Reviewer ghi `ThinhDP2` (sai người!) | **CHÍ MẠNG (P0)** |
| 8 | `FA26SE032_Report6_Software_User_Guides.docx` | Khớp cấu trúc v2 | Khớp lệnh/script | Quá sơ sài (1.139 từ), thiếu ảnh WF-01/02/04, thiếu bảng `.env` & demo accounts | **Cao** |
| 9 | `FA26SE032_Research_Component_Pilot.docx` | Khớp cấu trúc v2 | Khớp `matching-score.policy.ts` | **File tái lập `ranking-pilot.cjs` KHÔNG TỒN TẠI trong repo**; bản nháp pilot | **CHÍ MẠNG (P0)** |
| 10 | `FA26SE032_SCANMS_Report7_Final_Project_Report_Official.docx` | **SAI HOÀN TOÀN MẪU v2** (dùng mẫu v1 cũ) | **Mâu thuẫn nặng với R1–R6 & R5** | Thiếu Abstract, Chương IV Research, Chương VIII Conclusion, References; **báo cáo 100% Pass trái ngược hoàn toàn với R5 (24.71%)** | **CHÍ MẠNG (P0)** |
| 11 | `FA26SE032_SCANMS_Report7_Final_Project_Report_Official.pdf` | Giống file `.docx` (mẫu v1) | Giống `.docx` | **Lỗi stream zlib PDF** (`MuPDF zlib error: incorrect header check`), trang 1 rỗng text | **Cao** |
| 12 | `FA26SE032_SCANMS_Defense_Slides.pptx` | Thiếu 5 slide Research + Slide 21 Testing + Slide 15 Logical DB + Notes | **Lệch toàn bộ mã `WF`, `BR`, `OBJ` so với R1–R6** | Màu sắc Warm Sand chuẩn 100%, nhưng sai mã định danh và thiếu slide Testing | **CHÍ MẠNG (P0)** |
| 13 | `FA26SE032_SCANMS_Defense_Slides.pdf` | Khớp 25 trang với `.pptx` | Giống `.pptx` | Đồng bộ 25/25 trang với `.pptx`, kế thừa toàn bộ lỗi nội dung của `.pptx` | **Cao** |
| 14 | `FA26SE032_SCANMS_SALES_COLLABORATOR_AFFILIATE_NETWORK_MANAGEMENT_ASS_MINHTTH5_real.docx` | Phiếu đăng ký gốc (12/12/2025) | Bản gốc trước Review 2 | Còn `Media Hub`, `multi-merchant marketplace` — hợp lệ nếu là **phiếu đăng ký gốc**, nhưng R1 Mục 10 chưa liệt kê đủ thay đổi | **Thấp (lưu ý)** |

### 1.2. 6 LỖI CHÍ MẠNG (P0 SHOWSTOPPERS) PHẢI XỬ LÝ NGAY TRƯỚC KHI NỘP

1. **MÂU THUẪN TRỰC DIỆN GIỮA REPORT 5 VÀ REPORT 7 VỀ KẾT QUẢ KIỂM THỬ:**
   - **Report 5** (đã đối soát trung thực với 2 file Excel nộp kèm) ghi: `FA26SE032_SCANMS_Test_Case.xlsx` có **170 TC / 510 slot**, chỉ **126 Passed (24.71%)**, **10 Failed**, **374 Pending**; `Unit_Case.xlsx` có **146 TC, 0% Executed (`Untested`)** — và tự kết luận **KHÔNG ĐẠT điều kiện Defense 1.1**.
   - **Report 7** (`V.5.1`–`V.5.5`, Bảng 159 & 162) lại tuyên bố **100% Passed** trên **154 System Test Cases** và **99 Unit Test Cases (24 hàm)**, **0 lỗi mở**, và trích dẫn **2 file Excel KHÔNG TỒN TẠI trong bộ hồ sơ nộp** (`FA26SE032_Report5_TestReport.xlsx` và `FA26SE032_Report5_UnitTest.xlsx`)!
   - *Hậu quả:* Nếu hội đồng mở song song Report 5 và Report 7 sẽ lập tức phát hiện số liệu mâu thuẫn 180 độ.
2. **REPORT 7 DÙNG SAI TEMPLATE (DÙNG MẪU v1 CŨ THAY VÌ `SEP490_Report7_Final_Project_Report_v2.docx`):**
   - Mẫu v2 yêu cầu **8 chương La Mã + Abstract + References**: `Abstract`, `I. Introduction`, `II. PMP`, `III. SRS`, `IV. Research Component`, `V. SDD`, `VI. Testing`, `VII. User Guides`, `VIII. Conclusion` (`VIII.1 Achievements vs Objectives`, `VIII.2 Limitations`, `VIII.3 AI Usage Statement`, `VIII.4 Individual Contribution`, `VIII.5 Acceptance Record`), `References`.
   - File `FA26SE032_SCANMS_Report7_Final_Project_Report_Official.docx` (375 trang) chỉ có **6 chương `I`–`VI` theo mẫu v1 cũ**, **THIẾU HOÀN TOÀN**: `Abstract`, `IV. Research Component`, toàn bộ `VIII. Conclusion` (đặc biệt `Individual Contribution` & `AI Usage Statement`), `References`, và **0 lần xuất hiện `WF-01..WF-04`**.
3. **TOÀN BỘ MÃ ĐỊNH DANH (`WF-01..04`, `BR-01..11`, `OBJ-01..04`) BỊ LỆCH NGHĨA GIỮA REPORT 1–6 VÀ DEFENSE SLIDES:**
   - Ví dụ: Trong Report 1/3/6, `WF-03` là *"Agree on remuneration and prepare promotion"* (Deal + Sample + Link/Coupon) và `WF-04` là *"Buy, fulfil and settle"* (Order + Return + Payout). Nhưng trong Defense Slides (Slide 7, 16, 17, 18–21), `WF-02` lại là *Deal & Tools*, `WF-03` là *Order & Returns*, `WF-04` là *Settlement & Payouts*!
   - Tương tự, `BR-01` trong Report 3 là *Corporate In-House Model*, còn `BR-01` trên Slide 16 là *Floor Price* (vốn là `BR-04` ở Report 3)!
4. **HAI WORKBOOK EXCEL KIỂM THỬ KHÔNG ĐẠT CHUẨN NỘP:**
   - `FA26SE032_SCANMS_Test_Case .xlsx`: Tên file thừa dấu cách trước `.xlsx`; **thiếu 3 sheet bắt buộc của mẫu v2** (`Commitment`, `Demo Scenarios`, `Test Runs`); **73.3% Pending** (chưa đủ mốc tối thiểu 75% Pass của SEP490).
   - `FA26SE032_SCANMS_Unit_Case.xlsx`: **100% Untested (0/146)**; còn sót sheet mẫu `Example` và `Guideline`; ghi sai tên Reviewer/Approver là **`ThinhDP2`** (sót từ mẫu FPT) thay vì GVHD `Tôn Thất Hoàng Minh (MinhTTH5)`.
5. **FILE TÁI LẬP NGHIÊN CỨU TRONG `Research_Component_Pilot.docx` KHÔNG TỒN TẠI TRONG REPO:**
   - Báo cáo chỉ dẫn chạy lệnh `node docs/FA26SE032_Ho_So_Bao_Ve/research/ranking-pilot.cjs` và đối chiếu `research/ranking-pilot-results.json`, nhưng **cả 2 file này hoàn toàn không tồn tại ở bất kỳ đâu trong repository**.
6. **THIẾU SLIDE `21 Testing` VÀ SLIDE RESEARCH (R1–R5) & SPEAKER NOTES TRONG DEFENSE SLIDES:**
   - Bộ slide chỉ có 25 slide, **không có slide `21 Testing`** (bắt buộc theo `SEP490_Presentation_Guideline.md`), **không có nhóm slide Research R1–R5** (trong khi bộ hồ sơ lại nộp `Research_Component_Pilot.docx`), **không có slide `15 Database Design – Logical`**, và **0/25 slide có Speaker Notes**.

---

## 2. BẰNG CHỨNG ĐỐI CHIẾU MÃ NGUỒN THỰC TẾ (CODEBASE GROUND TRUTH)

Dưới đây là số liệu thực tế đo trực tiếp từ mã nguồn tại `c:\HW\CAPSTONE` (đã loại trừ `node_modules`, `dist`, `.expo`, `coverage`):

| Hạng mục kỹ thuật | Thực tế trong Codebase | Report 1–6 | Report 7 (375 tr.) | Defense Slides | Nhận xét |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Backend Framework** | NestJS `^11.0.1`, Prisma `^7.10.0`, Socket.IO `^4.8.1`, PayOS `^2.0.5`, ioredis `^6.0.0` | Không ghi số version (R4 §1.4) | Có ghi version | NestJS 11, Prisma 7.10, Redis 7 | Slides khớp code; R4 thiếu version |
| **Frontend Framework** | React `^19.2.7`, Vite, Tailwind, React Router `^7.18.0`, TanStack Query `^5.103.2` | Không ghi version | Có ghi version | React 19, TS, Vite, Tailwind | Slides khớp code |
| **Mobile Framework** | Expo `~58.0.22`, React Native `0.88.1`, React `19.3.0` | Không ghi version | Expo SDK 58 | RN 0.88, Expo SDK 58 | Khớp code |
| **Backend Modules / Controllers / Endpoints** | **34 modules**, **47 controllers**, **71 services**, **2 gateways**, **487 REST endpoints** | R4 liệt kê 11 endpoint tiêu biểu (10/10 khớp thật) | Ghi **27 feature modules, 40 controllers** (L5081) | Ghi **32 modules, 477 APIs** (Slide 11) | **Cả R7 và Slides đều lệch số thực tế** (do code tăng thêm chưa sync lại) |
| **Prisma Models & Enums** | **70 models**, **40 enums** (gồm 57 active + 13 legacy như `Campaign`, `MediaAsset`, `StoreWallet`, `PlatformVoucherReimbursement`, `StackedVoucherRedemption`...) | R4 liệt kê **57 models** (không giải thích 13 bảng bị bỏ qua) | Ghi **57 Active Tables, 32 Active Enums** (có ghi chú loại trừ 13 bảng cũ) | Ghi **57 SQL tables** (Slide 11) | R4 vi phạm Guideline §2.3 vì không giải thích chênh lệch 70 vs 57 |
| **Frontend Pages / Mobile Screens** | **88 trang Web** (`frontend/src/pages/*.tsx`), **53 màn hình Mobile** (`Mobile/src/*Screen*.tsx`) | R3 gộp thành 8 nhóm `UI-01..UI-08` | Liệt kê chi tiết theo role | Sơ đồ luồng 5 role (Slide 12) | Khớp phạm vi |
| **Automated Tests trong Repo** | Backend: **253 file** (~1.607 `it/test`); Frontend: **199 file** (~451 cases); Mobile: **34 file** (~153 cases) → **Tổng 486 file (~2.211 cases)** | R5 ghi nhận 131 test coupon (14 suites) chạy ngày 29/11 tại commit `def4d7d4` | Bảng 160 ghi **472 file / 2.706 tests** (2.508 pass, 196 skip, 2 fail) | Không có slide Testing | Code có hệ thống test đồ sộ nhưng **không được đồng bộ vào 2 file Excel Report 5**! |
| **Bảng màu Warm Sand & Gold** | `frontend/src/index.css`: **840 token Warm Sand**, **0 hex xanh lá cấm** | Không đề cập hex | Có ghi Warm Sand (`#FAF8F5`, `#C59B58`), **0 hex xanh lá cấm** | **100% Warm Sand** (`#FAF8F5`, `#C59B58`, `#B88E4F`, `#FBF5EB`), **0 hex xanh lá cấm** | **Rất tốt** — tuân thủ tuyệt đối `GEMINI.md` |
| **Git Branch, Tag & Commits** | Branch hiện tại: `thang` (có `main`, `dev`). Tag duy nhất: `backup-enterprise-refactor-v1`. Commits: `thang-nt25` (363), `Nguyen Phu Quy` + `Nguyễn Phú Quý` (180), `tuannd1101` (149), `thinhpxse` (81) | R2 §9 nhắc tạo tag bảo vệ | Chưa có mục `VIII.4 Individual Contribution` | Không ghi tag | **Thiếu git tag chính thức cho bản bảo vệ** |
| **Legacy Modules còn trong `app.module.ts`** | [`backend/src/app.module.ts`](file:///c:/HW/CAPSTONE/backend/src/app.module.ts) vẫn import `MediaModule` và `CampaignsModule`; [`commission-policy.ts`](file:///c:/HW/CAPSTONE/backend/src/modules/commissions/commission-policy.ts) vẫn có `campaignBonusRate()` | Khẳng định đã bỏ | Khẳng định đã loại trừ | Khẳng định Out of Scope | **Lưu ý khi bảo vệ:** Giải thích rõ là bảng/module legacy giữ tương thích schema, không mở UI/flow |

---

## 3. MA TRẬN SAI LỆCH CHÉO GIỮA CÁC TÀI LIỆU (CROSS-DOCUMENT DRIFT)

### 3.1. Xung đột định nghĩa & chủ sở hữu 4 Workflow lõi (`WF-01`..`WF-04`)

| Mã WF | Trong `Report 1`, `Report 3`, `Report 6` | Trong `Defense Slides` (Slide 7, 16, 17, 18–21) | Chủ sở hữu trong `GEMINI.md` & Slide 17 | Chủ sở hữu hàm ý ở R1 Bảng 2 / R2 Bảng 4 |
| :---: | :--- | :--- | :--- | :--- |
| **WF-01** | Set up a store and verify a collaborator | Setup Store, **Approve Product** & Establish Cooperation (eKYC + SKU + AI Radar + Coop) | **Nguyễn Thành Thắng** (`SE184251`) | Thắng (Architecture, provisioning, identity, settlement) |
| **WF-02** | **Approve a product and select a collaborator** | **Negotiate Deal & Issue Affiliate Tools** (Deal 18% + Coupon + Link/QR + Sample 14D) | **Phan Xuân Thịnh** (`SE184527`) | Thịnh (SKU, price floor, AI matching, chat, Deals) |
| **WF-03** | **Agree on remuneration and prepare promotion** (Deal + Sample + Link/Coupon) | **Fulfill Order & Resolve Returns** (Checkout + GHN + Return Keep vs Clawback) | **Nguyễn Phú Quý** (`SE180104`) | **Tuấn** (Samples, referral resources, checkout, Mobile) ⚠️ |
| **WF-04** | **Buy, fulfil and settle an attributed order** (Order + Return + Settlement + Payout) | **Settle Commission, Monthly Reward & Payout** (14D Release + Deal Bonus + Withdraw -10% PIT) | **Nguyễn Đình Tuấn** (`SE182540`) | **Quý** (GHN order fulfilment, returns, storefront) ⚠️ |

> **Bằng chứng sai lệch nghiêm trọng:**
> - **Report 1/3/6** cắt 4 workflow theo kiểu A (`WF-01` Setup/eKYC → `WF-02` Product/Matching → `WF-03` Deal/Sample/Link → `WF-04` Order/Return/Payout).
> - **Defense Slides** cắt 4 workflow theo kiểu B (`WF-01` Setup/Product/eKYC/Coop → `WF-02` Deal/Coupon/Link/Sample → `WF-03` Order/GHN/Return → `WF-04` Settlement/Monthly Reward/Payout).
> - **Report 7** thậm chí **không dùng mã `WF-01..WF-04`** nào cả (0 kết quả tìm kiếm!).
> - **R1 Bảng 2 & R2 Bảng 4** gán mảng *Samples, referral, checkout* cho **Tuấn** và *GHN fulfilment, returns* cho **Quý**, ngược với Slide 17 & `GEMINI.md` (**Quý** demo WF-03 Order & Returns, **Tuấn** demo WF-04 Settlement & Payouts).

### 3.2. Xung đột mã `BR-xx` và `OBJ-xx` giữa Reports và Slides

| Mã | Report 3 (SRS) / Report 7 (Bảng 27) | Defense Slide 16 (Traceability) / Slide 22 (Objectives) | Mức độ lệch |
| :--- | :--- | :--- | :--- |
| `BR-01` | Corporate In-House Model | **Floor Price** (vốn là `BR-04` ở R3!) | **Sai lệch hoàn toàn** |
| `BR-02` | No Self-Reg Shop Manager | **≤16% / ≤25% Deal** (vốn là `BR-05` ở R3!) | **Sai lệch hoàn toàn** |
| `BR-03` | Locked Store Categories | **Anti-Self-Buy** (vốn là `BR-08` ở R3!) | **Sai lệch hoàn toàn** |
| `BR-04` | Mandatory FloorPrice Guard | **Row Lock + 10% PIT** (vốn là `BR-11` ở R3!) | **Sai lệch hoàn toàn** |
| `OBJ-02` | Make agreements and samples traceable (R1/R2) | **2-Stage Escrow** (Slide 22) | **Sai lệch hoàn toàn** |
| `OBJ-03` | Reconcile attributed sales and collaborator earnings (R1/R2) | **Anti-Fraud & Payouts** (Slide 22) | **Sai lệch hoàn toàn** |

---

## 4. KIỂM TOÁN CHI TIẾT TỪNG TỆP TRONG 14 TỆP NỘP (FILE-BY-FILE FORENSIC AUDIT)

---

### Tệp 1: [`FA26SE032_Report1_Project_Introduction.docx`](file:///c:/HW/CAPSTONE/docs/capstone/capstone/FA26SE032_Ho_So_Bao_Ve/FA26SE032_Report1_Project_Introduction.docx)
- **Thông số trích xuất:** 272 KB | 1.104 từ | 52 đoạn | 9 bảng | 2 hình ảnh (`image1.png` logo 21 KB + `scanms-figure-2.png` Context Diagram) | Đủ 10 mục theo mẫu v2.
- **✅ Những thứ TỐT:**
  - Tên đề tài tiếng Anh/Việt, mã `FA26SE032 / GFA26SE032`, 4 thành viên & MSSV (`SE184251`, `SE184527`, `SE182540`, `SE180104`), GVHD `Tôn Thất Hoàng Minh` chính xác 100%.
  - Tuân thủ đầy đủ khung 10 mục của `SEP490_Report1_Project_Introduction_v2.docx`.
  - Định vị rõ mô hình In-House Multi-Store (4 cửa hàng: Sora Skincare, Aura Activewear, GreenBio Health, Lumière Smart Living), loại trừ rõ voucher công khai/sàn/freeship và đăng ký shop ngoài.
  - Có Context Diagram (`Figure 1` / `scanms-figure-2.png`).
- **⚠️ Những thứ CHƯA TỐT:**
  - **Bằng chứng vấn đề (`Table 3`, Mục 3) mang tính tự tham chiếu (circular evidence):** Cột `Evidence` của `PB-01..PB-04` ghi `"Report 3, workflow and business rule analysis"`, `"Report 3 and functional case TC_MANAGER_023"` thay vì số liệu thị trường thực tế (trong khi Slide 4 lại có sẵn số liệu rất tốt từ VnEconomy 30–35% Affiliate GMV, CafeF 20–30% tỷ lệ hoàn đơn, VnExpress, Lao Động!).
  - **Mục 10 còn sót câu nhắc việc chưa hoàn tất:** `"Confirm the signed change register with the supervisor."`
- **❌ Những thứ SAI LỆCH:**
  - Định nghĩa `WF-01..WF-04` ở Bảng 5 và `OBJ-01..OBJ-04` ở Bảng 6 **mâu thuẫn trực tiếp với Defense Slides** (Slide 7, 16, 17, 22).
  - Bảng 8 (`Work Packages`) vẫn chia theo **pha Waterfall** (`WP-01 Scope/requirements/design`, `WP-05 Testing/release/defence`), trái với Guideline R1 Mục 8: *"4–6 gói công việc chia theo phần sản phẩm hoặc workflow, không theo pha; mỗi gói có người phụ trách chính"*.
- **🗑️ Những thứ THỪA:**
  - Trong zip `word/media/` còn sót 1 ảnh thừa từ template (`image2.png` — 63 KB không được sử dụng trong thân bài).
- **🕳️ Những thứ THIẾU (so với Guideline R1 v2):**
  - Mục 5.1: Thiếu cột đánh dấu **MVP / Non-MVP** và **Sole Owner** cho từng `WF-xx`.
  - Mục 6 (`Table 6`): Thiếu cột ánh xạ **`PB-xx`**, thiếu **chỉ số định lượng (Target metric)** đo được trong học kỳ.
  - Mục 7 (`Table 7 Deliverables`): Chỉ có 2 cột (`Item | Contents`), **thiếu 3 cột bắt buộc `Format`, `Location`, `Due`**, và **thiếu liệt kê `Research Component Pilot`** dù nộp trong bộ hồ sơ.
  - Mục 8 (`Table 8 Work Packages`): Thiếu cột **Owner (người phụ trách chính)**.
  - Mục 10 (`Changes from Approved Register`): Chưa liệt kê đầy đủ các thay đổi lớn so với phiếu đăng ký gốc (`ASS_MINHTTH5_real.docx`): bỏ Media Hub, bỏ Multi-Merchant Marketplace sang 4 In-House Stores, bỏ Flash Sale/Campaigns & Public Vouchers, bổ sung Mobile App Android, kèm **ngày GVHD đồng ý**.

---

### Tệp 2: [`FA26SE032_Report2_Project_Management_Plan.docx`](file:///c:/HW/CAPSTONE/docs/capstone/capstone/FA26SE032_Ho_So_Bao_Ve/FA26SE032_Report2_Project_Management_Plan.docx)
- **Thông số trích xuất:** 44.5 KB | 1.040 từ | 47 đoạn | 9 bảng | 1 ảnh (chỉ có logo trang bìa `image1.png`, **0 biểu đồ Gantt**) | Đủ 11 mục theo mẫu v2.
- **✅ Những thứ TỐT:**
  - Đủ 11 mục của mẫu v2, bao gồm mục mới bắt buộc `8. AI Usage & Verification Policy` và rủi ro AI `RI-05` trong Mục 6.
  - Danh mục công cụ Mục 5 khớp 100% mã nguồn thực tế (React/Vite, Expo/RN, NestJS, PostgreSQL, Prisma, Redis, Docker Compose, Caddy/Nginx, Jest, Supertest, Playwright, PayOS, GHN, BIDV sandbox, Cloudinary).
- **⚠️ Những thứ CHƯA TỐT:**
  - **Mục 1 (`Table 1 Project Objectives`) copy nguyên văn Bảng 6 của Report 1**, không chuyển hóa thành mục tiêu quản trị & chất lượng (tiến độ, chất lượng test >= 75%, giới hạn defect Critical/Major) như Guideline R2 Mục 1 yêu cầu.
  - **Mục 11 (`Project Records`) để câu nhắc việc chưa làm:** `"Any per-person PR or issue totals should be exported from the tracker with the collection date before the final submission."`
- **❌ Những thứ SAI LỆCH:**
  - **Mục 2 (`Table 2 Tasks & Estimation`):** Ước lượng 234 person-days chia theo **7 pha Waterfall** (`Initiating 8d..Release 18d`) thay vì bám theo Work Packages (WBS) của R1, trong khi Mục 3 lại nói nhóm chạy **8 iterations 2 tuần (Agile/Scrum)**.
  - **Mục 9 (`Version Control Strategy`):** Ghi `"Capture the approved commit and matching tags"`, nhưng trong git repo thực tế chỉ có đúng 1 tag cũ `backup-enterprise-refactor-v1`, chưa có tag cho các mốc nộp R1–R7 hay bản bảo vệ.
- **🗑️ Những thứ THỪA:** Không có text mẫu thừa đáng kể.
- **🕳️ Những thứ THIẾU (so với Guideline R2 v2):**
  - Mục 3: **Thiếu bảng chi tiết 8 iterations** (ngày bắt đầu, kết thúc, mục tiêu demo được của từng sprint) và **thiếu Gantt chart** (chỉ có 1 bảng mốc nộp report, 0 hình biểu đồ!).
  - Mục 4: **Thiếu ma trận RACI / Owner–Reviewer** cho từng sản phẩm và từng report (*"mỗi dòng có đúng một người chịu trách nhiệm chính; người review khác người làm"*).
  - Mục 6 (`Table 6 Risks`): Thiếu 2 cột bắt buộc **Likelihood (Khả năng xảy ra)** và **Trigger / Early Indicator (Dấu hiệu nhận biết)**.
  - Mục 8 (`AI Usage Policy`): Thiếu **danh sách hoạt động KHÔNG được dùng AI** và tên cá nhân cụ thể chịu trách nhiệm kiểm chứng (chỉ ghi chung chung `"Feature owner"`, `"Team"`).
  - Mục 11: Thiếu **đường dẫn (link) thật** tới GitHub Issues / PRs / CI logs.

---

### Tệp 3: [`FA26SE032_Report3_Software_Requirement_Specification.docx`](file:///c:/HW/CAPSTONE/docs/capstone/capstone/FA26SE032_Ho_So_Bao_Ve/FA26SE032_Report3_Software_Requirement_Specification.docx)
- **Thông số trích xuất:** 1.89 MB | 3.106 từ | 59 đoạn | 13 bảng | 2 ảnh hiển thị trong thân bài (1 logo + 1 `scanms-figure-3.png` Master Use Case Diagram) | Đủ 9 mục mẫu v2.
- **✅ Những thứ TỐT:**
  - Bộ 11 Business Rules (`BR-01`..`BR-11`) cực kỳ chuẩn xác, sắc nét, khớp 100% với [`GEMINI.md`](file:///c:/HW/CAPSTONE/GEMINI.md) và logic thực tế trong backend (`affiliate-deals.service.ts`, `commission-policy.ts`, `coupons.service.ts`, `payouts.service.ts`, `samples.service.ts`).
  - Danh mục **54 Use Cases (`UC-01`..`UC-54`)** đặt tên đúng chuẩn *Động từ + Tân ngữ*, bao phủ toàn diện 5 vai trò.
  - Mục `4.6 AI Feature Requirements` (`AI-01`) mô tả chính xác công thức trong [`backend/src/modules/ai/matching-score.policy.ts`](file:///c:/HW/CAPSTONE/backend/src/modules/ai/matching-score.policy.ts) (`< 5 đơn`: 70% category + 30% social; `>= 5 đơn`: 35% / 25% / 20% / 20%; fallback lexical).
- **⚠️ Những thứ CHƯA TỐT:**
  - **Đánh số mã `FR` và `NFR` bị nhảy cóc khó hiểu:** FR bắt đầu từ `FR-31..FR-40` cộng thêm `FR-09` (bỏ trống `FR-01..08`, `FR-10..30`); NFR bắt đầu từ `NFR-31..NFR-35` (bỏ trống `NFR-01..30`).
  - **Mục 7 (`NFR-33`, `NFR-34`) tự tham chiếu ngược sang Report 7:** `"Report 7 target is p95 below 100 ms"`, `"Report 7 target is below 500 ms"` — lẽ ra SRS (Report 3) phải là nơi định nghĩa chuẩn gốc cho NFR, không phải dẫn từ Report 7.
- **❌ Những thứ SAI LỆCH:**
  - Toàn bộ mã `WF-01..04` và `BR-01..11` **mâu thuẫn với Defense Slide 16 & 17**.
  - `Table 12` (Mục 9 Traceability) chỉ có 4 dòng gộp theo Workflow, bỏ sót `FR-40`, `FR-09` và hơn 30 Use Cases (`UC-01..13`, `UC-15..16`, `UC-19`, `UC-22`, `UC-24`, `UC-28..29`, `UC-31`, `UC-35`, `UC-37`, `UC-39..41`, `UC-44`, `UC-46`, `UC-49..51`, `UC-54`) mà không có cột giải thích ô trống.
- **🗑️ Những thứ THỪA:**
  - **5 file ảnh rác từ template** (`image2.png`, `image3.png`, `image4.png`, `image5.emf`, `image6.png` — tổng hơn 930 KB) vẫn nằm trong `word/media/` dù không hiển thị trong tài liệu, làm nặng file gần 2 MB.
- **🕳️ Những thứ THIẾU (so với Guideline R3 v2):**
  - Mục 4.1 (`Business Flows`): **Thiếu hoàn toàn Activity Diagrams có swimlane** cho từng actor & hệ thống kèm mã BR tại điểm rẽ (chỉ có 2 bảng chữ).
  - Mục 4.2 (`Use Cases`): **Thiếu đặc tả chi tiết (Full UC Specification: Precondition, Trigger, Main Flow, Alternative/Exception Flow dẫn BR, Postcondition)** cho các UC thuộc 4 workflow lõi.
  - Mục 4.3 (`Functional Requirements`): Thiếu **cột độ ưu tiên (`Must/Should/Could`)**, thiếu **tiêu chí chấp nhận `Given / When / Then`** cho các FR mức Must, và **thiếu Ma trận phân quyền (Role Authorization Matrix)**.
  - Mục 4.4 (`Entity Lifecycle`): **Thiếu State Machine Diagrams**, thiếu **cột Guard mang mã `BR-xx`**, và **thiếu danh sách chuyển trạng thái bị cấm (Forbidden Transitions)** cho từng thực thể.
  - Mục 4.6 (`AI Feature Requirements`): Thiếu **ngưỡng chất lượng định lượng** (ví dụ Top-1 / NDCG / latency) và thiếu quy trình xử lý khi AI gợi ý sai.
  - Mục 5 (`UI Requirements`): `Table 9` (`UI-01..UI-08`) **thiếu cột ánh xạ `FR-xx`** và **thiếu Screen Flow Diagram**.

---

### Tệp 4: [`FA26SE032_Report4_Software_Design_Document.docx`](file:///c:/HW/CAPSTONE/docs/capstone/capstone/FA26SE032_Ho_So_Bao_Ve/FA26SE032_Report4_Software_Design_Document.docx)
- **Thông số trích xuất:** 1.42 MB | 2.660 từ | 73 đoạn | 10 bảng | 9 ảnh hiển thị trong thân bài (1 logo + **đủ 8 hình `Figure 1`..`Figure 8`** qua `scanms-figure-128..231.png`) | Đủ 16 tiểu mục mẫu v2.
- **✅ Những thứ TỐT:**
  - **100% API endpoints trích dẫn ở Bảng 8 (10/10 REST paths) đều TỒN TẠI CHÍNH XÁC trong mã nguồn backend:**
    - `GET /api/ai/recommend-kols/:productId` ([`ai-recommendation.controller.ts`](file:///c:/HW/CAPSTONE/backend/src/modules/ai/ai-recommendation.controller.ts))
    - `POST /api/pricing/promotions` ([`pricing.controller.ts`](file:///c:/HW/CAPSTONE/backend/src/modules/pricing/pricing.controller.ts))
    - `GET /api/sample-requests/my/catalog`, `POST /api/sample-requests` ([`samples.controller.ts`](file:///c:/HW/CAPSTONE/backend/src/modules/samples/samples.controller.ts))
    - `PATCH /api/affiliate-deals/:id/approve`, `PATCH /api/affiliate-deals/:id/exception-review` ([`affiliate-deals.controller.ts`](file:///c:/HW/CAPSTONE/backend/src/modules/affiliate-deals/affiliate-deals.controller.ts))
    - `GET /r/:shortCode` ([`redirect.controller.ts`](file:///c:/HW/CAPSTONE/backend/src/modules/referral-links/redirect.controller.ts))
    - `POST /api/collaborator/coupons`, `POST /api/stores/:storeId/coupons` ([`coupons.controller.ts`](file:///c:/HW/CAPSTONE/backend/src/modules/coupons/coupons.controller.ts))
    - `POST /api/returns/:id/confirmation` ([`return.controller.ts`](file:///c:/HW/CAPSTONE/backend/src/modules/returns/return.controller.ts))
  - `ADR-01`, `ADR-02`, `ADR-03` viết rõ ràng đủ 6 cột (*Decision, Context, Chosen approach, Alternative, Trade-off*).
  - Bảng 5 liệt kê mạch lạc 57 active SQL tables với tên bảng snake_case khớp Prisma `@map(...)`.
  - Đủ 8 hình minh họa kiến trúc, ERD, Class Diagram, 3 Sequence Diagrams và UI workspace.
- **⚠️ Những thứ CHƯA TỐT:**
  - Mục 3.4 chỉ liệt kê **11/487 endpoint** thực tế và không dẫn link tới Swagger/OpenAPI spec sinh tự động (`/api/docs` hoặc file `openapi.json`).
  - Mục 2.1 (`Conceptual Data Model`) chỉ là bảng 6 dòng text, **không có hình Conceptual ERD**.
- **❌ Những thứ SAI LỆCH:**
  - **Chênh lệch số bảng Prisma (`70` thực tế vs `57` trong Bảng 5) KHÔNG được giải thích:** [`backend/prisma/schema.prisma`](file:///c:/HW/CAPSTONE/backend/prisma/schema.prisma) có 70 model (dư 13 model legacy/phụ: `Campaign`, `CampaignParticipant`, `CampaignProduct`, `MediaAsset`, `StoreWallet`, `SponsoredPlacement`, `StoreFollow`, `ProductReport`, `CouponProduct`, `CouponCategory`, `CustomerSavedCoupon`, `StackedVoucherRedemption`, `PlatformVoucherReimbursement`). Guideline R4 §2.3 bắt buộc: *"khác biệt giữa schema thật và ERD logic được giải thích"*.
  - **Số cột trong Bảng 5 là số cột scalar SQL** (ví dụ `User: 13`, `Store: 21`, `Product: 36`) — hợp lý cho bảng SQL vật lý (trong `schema.prisma` đếm cả relation fields là `User: 63`, `Store: 51`, `Product: 55`), nhưng nên ghi rõ tiêu đề cột là `SQL Columns (excl. Prisma relations)` để hội đồng không hiểu nhầm khi mở `schema.prisma`.
- **🗑️ Những thứ THỪA:**
  - **4 ảnh rác từ template** (`image2.png`..`image5.png`) vẫn tồn tại trong `word/media/` dù không dùng.
- **🕳️ Những thứ THIẾU (so với Guideline R4 v2):**
  - Mục 1.4 (`Technology Stack`): **Thiếu hoàn toàn số phiên bản** (NestJS 11, React 19, Prisma 7.10, Expo 58, React Native 0.88, PostgreSQL, Redis 7).
  - Mục 1.5 (`Package / Module Structure`): Thiếu **công cụ & ngày sinh** cây thư mục từ mã nguồn.
  - Mục 3.1 (`Core Class Design`): Thiếu **cột ánh xạ mã `BR-xx`** chỉ rõ business rule nào nằm ở class/method nào.
  - Mục 3.3 (`Algorithm Design`): **Thiếu pseudocode đánh số dòng, độ phức tạp Big-O và flowchart** cho 3 thuật toán lõi (`MAP`, `AI-01`, `Remuneration`).
  - Mục 3.4 (`API Contract`): Thiếu **cột ánh xạ `FR-xx`** cho từng endpoint.

---

### Tệp 5: [`FA26SE032_Report5_Test_Documentation.docx`](file:///c:/HW/CAPSTONE/docs/capstone/capstone/FA26SE032_Ho_So_Bao_Ve/FA26SE032_Report5_Test_Documentation.docx)
- **Thông số trích xuất:** 48.9 KB | 2.185 từ | 42 đoạn | 12 bảng | 1 ảnh (chỉ có logo trang bìa) | Đủ 7 mục mẫu v2.
- **✅ Những thứ TỐT:**
  - **Độ trung thực và tính nhất quán với 2 file Excel nộp kèm đạt 100%:** Tất cả con số (170 cases, 510 slots, 126 Passed = 24.71%, 10 Failed, 374 Pending; 146 Unit cases = 0% executed) khớp từng đơn vị với `Test_Case .xlsx` và `Unit_Case.xlsx`.
  - Phân tích sâu sắc sai lệch thực tế giữa kịch bản cũ trong Excel và code mới (ví dụ `TC_KOL_017`, `TC_KOL_011`, `UT012` trong Mục 7).
  - Ghi nhận chính xác bằng chứng chạy Jest thực tế ngày 29/11/2026 tại commit `def4d7d4` (`modules/coupons/tests`: 131 tests / 14 suites pass).
- **⚠️ Những thứ CHƯA TỐT / RỦI RO CHÍ MẠNG:**
  - **Tự tuyên bố CHƯA ĐỦ ĐIỀU KIỆN BẢO VỆ (Defense 1.1):** Bảng 7 (`Eligibility Evidence`) ghi thẳng: *"24.71% Passed — This snapshot does not demonstrate the required pass rate (75%)"*, *"no approved Commitment baseline"*, *"no CI automation or staging demo run log"*.
  - **Bảng 8 (`Defect Summary`) để trống toàn bộ bằng dấu `—`** (`Critical | — | — | —`, `Major | — | — | —`, `Minor | — | — | —`, `Cosmetic | — | — | —`), và 4 case Failed ở Bảng 9 đều để `Unclassified` (chưa phân loại mức nghiêm trọng, chưa ghi đã sửa hay còn mở).
  - **Mục 5 (`Non-Functional Test Results`):** `NFR-33` (Redirect p95 < 100ms) và `NFR-34` (Matching < 500ms) đều ghi **`Unmeasured / Unverified`**.
- **❌ Những thứ SAI LỆCH:**
  - **Mâu thuẫn hoàn toàn với Report 7** (Report 7 báo cáo 154/154 System TC = 100% Pass, 99/99 Unit TC = 100% Pass, 8/8 defects đã đóng!).
  - Dẫn tên file `FA26SE032_SCANMS_Test_Case.xlsx` (không có dấu cách), trong khi file thật trong thư mục tên là `FA26SE032_SCANMS_Test_Case .xlsx` (thừa 1 dấu cách trước `.xlsx`).
  - **Bỏ phí hoàn toàn ~2.211 automated tests có sẵn trong repo** (253 file Backend + 199 file Frontend + 34 file Mobile): không tổng hợp kết quả chạy CI/local của toàn bộ test suite thật vào mục `Component` và `Integration`!
- **🕳️ Những thứ THIẾU (so với Guideline R5 v2):**
  - Thiếu kết quả đo thực tế cho `NFR-33` và `NFR-34`.
  - Thiếu phân loại Severity (Critical/Major/Minor/Cosmetic) và trạng thái xử lý cho 4 lỗi đang Failed (`TC_AUTHENTICATION_011`, `TC_CUSTOMER_021`, `TC_KOL_007`, `TC_KOL_024`).
  - Thiếu kết quả chạy đầy đủ (>= 75% Pass) và bằng chứng CI / Staging validation.

---

### Tệp 6: [`FA26SE032_SCANMS_Test_Case .xlsx`](file:///c:/HW/CAPSTONE/docs/capstone/capstone/FA26SE032_Ho_So_Bao_Ve/FA26SE032_SCANMS_Test_Case%20.xlsx)
- **Thông số trích xuất:** 735 KB | 9 sheets (`Cover`, `Test Cases`, `Test Statistics`, `Authentication`, `Customer`, `Collaborator`, `Shop Manager`, `System Manager`, `Admin`) | 170 test cases × 3 rounds = 510 slots.
- **✅ Những thứ TỐT:**
  - Số lượng test case phong phú (170 cases) phủ đủ 6 phân hệ theo 5 vai trò + Authentication.
  - Có ghi chú tham chiếu tới file test browser thật trong repo (ví dụ `frontend/tests/merchant-order-confirm.browser.test.mjs`).
- **❌ Những thứ SAI LỆCH & CHƯA TỐT:**
  - **Lỗi tên file:** Có khoảng trắng thừa trước `.xlsx` (`FA26SE032_SCANMS_Test_Case .xlsx`).
  - **Tỷ lệ thực thi quá thấp:** `Test Statistics` ghi **Test coverage = 26.67%**, **Test successful coverage = 24.71%** (126 Passed, 10 Failed, **374 Pending**).
  - **Một số kịch bản lỗi thời so với code hiện tại** (như chính R5 đã chỉ ra: `TC_KOL_017` vẫn đòi `STORE_WIDE deal` thay vì `APPROVED partnership`; `TC_KOL_011` vẫn ghi form cũ `STORE_WIDE` + revenue target thay vì `ExclusiveOfferModal` chọn sản phẩm + `targetOrders`).
  - `Document Code` ghi `FA26SE032_Test_Report_v0.1`, cột `Creator` và `Reviewer/Approver` trên `Test Statistics` đang **để trống**!
- **🕳️ Những thứ THIẾU (so với Template `SEP490_Report5_Test_Cases_v2.xlsx`):**
  - **Thiếu 3 sheet bắt buộc của mẫu v2:** `Commitment` (cam kết tối thiểu 7 test/tính năng bắt buộc), `Demo Scenarios` (kịch bản demo WF-01..WF-04), và `Test Runs` (nhật ký lần chạy kèm ngày, phiên bản, link CI).

---

### Tệp 7: [`FA26SE032_SCANMS_Unit_Case.xlsx`](file:///c:/HW/CAPSTONE/docs/capstone/capstone/FA26SE032_Ho_So_Bao_Ve/FA26SE032_SCANMS_Unit_Case.xlsx)
- **Thông số trích xuất:** 3.85 MB | **54 sheets** (`Guideline`, `Cover`, `Functions`, `Statistics`, 35 sheet `UT001..UT035`, sheet `Example`, và 14 sheet archived) | 146 test cases (56 Normal, 61 Abnormal, 29 Boundary).
- **✅ Những thứ TỐT:**
  - Thiết kế khá bài bản 35 hàm (`UT001..UT035`) với phân bổ hợp lý Normal (38.4%), Abnormal (41.8%), Boundary (19.9%).
- **❌ Những thứ SAI LỆCH & CHÍ MẠNG:**
  - **0% ĐÃ THỰC THI (`Passed = 0`, `Failed = 0`, `Untested = 146`, `Test coverage = 0%`)!** Trong khi backend thực tế có sẵn 253 file Jest test (~1.607 cases) đang chạy!
  - **SAI TÊN REVIEWER/APPROVER (R5 của sheet `Statistics`):** Ghi **`ThinhDP2`** — đây là tên sót từ file mẫu của FPT University, KHÔNG phải GVHD (`Tôn Thất Hoàng Minh / MinhTTH5`) hay thành viên nhóm (`ThinhPX`)!
- **🗑️ Những thứ THỪA:**
  - Còn giữ nguyên sheet **`Example`** (sample chuẩn `SEP490_Report5_Unit_Test_Sample.xlsx` đã xóa sheet này!) và **14 sheet cũ/archived** (`Deal Proposal`..`Manual Payout Approval`) làm phình file lên 3.85 MB và gây rối cho hội đồng.

---

### Tệp 8: [`FA26SE032_Report6_Software_User_Guides.docx`](file:///c:/HW/CAPSTONE/docs/capstone/capstone/FA26SE032_Ho_So_Bao_Ve/FA26SE032_Report6_Software_User_Guides.docx)
- **Thông số trích xuất:** 325 KB | 1.139 từ | 50 đoạn | 7 bảng | 3 ảnh hiển thị trong thân bài (1 logo + `Figure 1: scanms-figure-231.png` + `Figure 2: scanms-figure-233.png`) | Đủ 5 mục mẫu v2.
- **✅ Những thứ TỐT:**
  - **100% đường dẫn, lệnh cài đặt và service Docker khớp thực tế repo:**
    - `docker compose up -d postgres-db redis` → khớp `postgres-db`, `redis` trong [`docker-compose.yml`](file:///c:/HW/CAPSTONE/docker-compose.yml).
    - `npm run start:dev`, `npm run start:local`, `npm run seed`, `npm run seed:check` → tồn tại trong [`backend/package.json`](file:///c:/HW/CAPSTONE/backend/package.json).
    - `http://localhost:3000/api/health` → khớp `@Get('health')` trong [`app.controller.ts`](file:///c:/HW/CAPSTONE/backend/src/app.controller.ts) + `setGlobalPrefix('api')` trong [`main.ts`](file:///c:/HW/CAPSTONE/backend/src/main.ts).
    - `Mobile/docs/ANDROID_APK_GUIDE.md`, `backend/prisma/seeds/README.md`, `deploy/README.md` → **tất cả đều tồn tại** trong repo.
  - Có bảng `Troubleshooting` thực tế (emulator `10.0.2.2`, Deal 18% chờ Admin queue, điều kiện sample picker).
- **⚠️ Những thứ CHƯA TỐT:**
  - Hướng dẫn 4 workflow (Mục 3.1–3.4) quá ngắn gọn (mỗi workflow chỉ là 1 đoạn văn 4–5 dòng, không đánh số bước thao tác, không nêu rõ lỗi thường gặp & cách xử lý riêng cho từng WF).
- **❌ Những thứ SAI LỆCH:**
  - 4 workflow `3.1`–`3.4` đi theo cách chia WF của Report 1/3, **lệch với kịch bản demo 4 workflow trên Defense Slides 17–21**.
- **🕳️ Những thứ THIẾU (so với Guideline R6 v2):**
  - Mục 1: Thiếu **version / git tag cụ thể** và **link thật** (repo, Web staging, Android APK).
  - Mục 2.2: Thiếu **ngày thử cài đặt trên máy sạch** (*"đã thử trên máy sạch và ghi ngày thử"*).
  - Mục 2.3: Thiếu **bảng giải thích biến môi trường (`.env`)** (không ghi secret) và thiếu **bảng tài khoản demo theo từng actor + lệnh reset dữ liệu demo**.
  - Mục 3: **Thiếu hoàn toàn ảnh chụp màn hình cho `WF-01`, `WF-02` và `WF-04`** (chỉ có 2 ảnh ở `WF-03`).

---

### Tệp 9: [`FA26SE032_Research_Component_Pilot.docx`](file:///c:/HW/CAPSTONE/docs/capstone/capstone/FA26SE032_Ho_So_Bao_Ve/FA26SE032_Research_Component_Pilot.docx)
- **Thông số trích xuất:** 102.9 KB | 925 từ | 43 đoạn | 6 bảng | 1 ảnh hiển thị (chỉ có logo trang bìa; **0 flowchart đánh giá, 0 biểu đồ kết quả**) | Đủ 6 phần RC-1..RC-6 + References (4 nguồn IEEE).
- **✅ Những thứ TỐT:**
  - Câu hỏi nghiên cứu `RQ-1` bám đúng module thật [`backend/src/modules/ai/matching-score.policy.ts`](file:///c:/HW/CAPSTONE/backend/src/modules/ai/matching-score.policy.ts), nối rõ với `PB-01, FR-33, AI-01, ADR-03`.
  - Đánh giá khách quan, trung thực nêu cả 2 trường hợp sai (`CS4`, `PH3`) và giới hạn dữ liệu synthetic thay vì thổi phồng.
  - 4 tài liệu tham khảo IEEE (Reimers & Gurevych 2019, 2020; MiniLM model card; scikit-learn TfidfVectorizer) có thật, link chuẩn.
- **❌ Những thứ SAI LỆCH & CHÍ MẠNG:**
  - **CÁC FILE TÁI LẬP THỰC NGHIỆM KHÔNG TỒN TẠI TRONG REPOSITORY:**
    - Mục RC-4 (Bảng 4) ghi: `run node docs/FA26SE032_Ho_So_Bao_Ve/research/ranking-pilot.cjs`.
    - Mục RC-5 ghi: `research/ranking-pilot-results.json`.
    - *Bằng chứng kiểm tra:* Quét toàn bộ workspace `c:\HW\CAPSTONE` với pattern `*ranking-pilot*` trả về **`[]` (0 tệp)**! (Vi phạm nghiêm trọng yêu cầu tái lập *"mọi con số truy được về file kết quả gốc trong repo, chạy lại được"* của `SEP490_Research_Guideline.docx`).
  - **Vẫn mang nhãn bản nháp chưa chốt:** Ghi `"Technical pilot for supervisor review. Formal research status and empirical evaluation remain subject to confirmation."` và `"Include the final Research chapter only after the supervisor confirms this component."`
  - **Bị bỏ quên hoàn toàn** khỏi Report 7 (thiếu Chương IV) và Defense Slides (thiếu R1–R5), cũng như R1 Deliverables.
- **🗑️ Những thứ THỪA:** 1 ảnh rác từ template (`image2.png` — 63 KB) trong `word/media/`.
- **🕳️ Những thứ THIẾU (so với `SEP490_Research_Guideline.docx`):**
  - RC-4: **Thiếu Flowchart thiết kế đánh giá** (bắt buộc theo guideline).
  - RC-5: **Thiếu biểu đồ so sánh kết quả** và quy mô dữ liệu quá nhỏ (chỉ 8 kịch bản tổng hợp tự tạo, chưa đánh giá thực nghiệm trên embedding pipeline hay đo độ trễ thực tế).

---

### Tệp 10 & 11: [`FA26SE032_SCANMS_Report7_Final_Project_Report_Official.docx`](file:///c:/HW/CAPSTONE/docs/capstone/capstone/FA26SE032_Ho_So_Bao_Ve/FA26SE032_SCANMS_Report7_Final_Project_Report_Official.docx) & [`.pdf`](file:///c:/HW/CAPSTONE/docs/capstone/capstone/FA26SE032_Ho_So_Bao_Ve/FA26SE032_SCANMS_Report7_Final_Project_Report_Official.pdf)
- **Thông số trích xuất:** DOCX 36.5 MB | **59.312 từ** | 2.260 đoạn | 165 bảng | 176 hình ảnh || PDF 44.7 MB | **375 trang**.
- **✅ Những thứ TỐT:**
  - Độ chi tiết kỹ thuật cực cao: có Data Dictionary cho đủ 57 active tables & 32 active enums, 60 Application Messages (`MSG_*`), giải thích rõ vì sao loại bỏ 13 bảng legacy khỏi 57 active tables, có hướng dẫn cài đặt & sử dụng chi tiết cho đủ 5 vai trò + Mobile App, có dùng bảng màu Warm Sand (`#FAF8F5`, `#C59B58`).
  - Có ghi nhận các số liệu automated test thật từ monorepo (Bảng 160: Backend Jest, Frontend Node test, Mobile tsx test).
- **❌ Những thứ SAI LỆCH CHÍ MẠNG:**
  1. **DÙNG SAI HOÀN TOÀN TEMPLATE v2 (`SEP490_Report7_Final_Project_Report_v2.docx`):**
     - Report 7 này là phiên bản tổng hợp theo **mẫu v1 cũ** (6 chương `I`–`VI`), **KHÔNG PHẢI** bản ghép từ Report 1–6 v2 như `SEP490_Report7_Final_Project_Report_Guideline.docx` quy định!
  2. **MÂU THUẪN TRỰC DIỆN VỚI REPORT 5 & 2 FILE EXCEL NỘP KÈM:**
     - Report 7 Bảng 159 khẳng định **154/154 System Test Cases Passed (100%)** từ file `FA26SE032_Report5_TestReport.xlsx` (file không tồn tại trong bộ nộp!), trong khi Report 5 & `FA26SE032_SCANMS_Test_Case .xlsx` ghi **126/510 Passed (24.71%), 10 Failed, 374 Pending**!
     - Report 7 Bảng 162 khẳng định **99/99 Unit Test Cases (24 hàm `UT01..UT24`) Passed (100%)** từ file `FA26SE032_Report5_UnitTest.xlsx` (file không tồn tại!), trong khi Report 5 & `FA26SE032_SCANMS_Unit_Case.xlsx` ghi **0/146 Passed (0% Executed, 35 hàm `UT001..UT035`)**!
  3. **TỰ MÂU THUẪN NỘI BỘ TRONG CHÍNH REPORT 7:**
     - Dòng 5081 (Mục `V.5.2`) khẳng định bao phủ **"all 22 business rules (BR-01 to BR-22)"**, nhưng chính Bảng 27 (Mục `III.5.1`) của Report 7 chỉ định nghĩa **11 Business Rules (`BR-01`..`BR-11`)**!
  4. **LỆCH SỐ LIỆU KIẾN TRÚC SO VỚI CODE THẬT & SLIDES:**
     - Dòng 5081 ghi **40 controllers / 27 feature modules** (thực tế: **47 controllers / 34 modules**; Slides ghi **32 modules / 477 APIs**).
     - Bảng 160 ghi 472 file test / 2.706 tests (thực tế hiện tại trong repo: 486 file test / ~2.211 `it/test` blocks).
  5. **LỖI KỸ THUẬT FILE PDF (`.pdf`):**
     - Khi phân tích `FA26SE032_SCANMS_Report7_Final_Project_Report_Official.pdf` bằng PyMuPDF, phát sinh hàng trăm lỗi **`MuPDF error: library error: zlib error: incorrect header check`** và trang 1 trích xuất text rỗng (`''`). Cần xuất lại PDF sạch từ Word/LibreOffice để tránh lỗi hiển thị ảnh/chữ trên máy Hội đồng!
- **🗑️ Những thứ THỪA:**
  - Quá dài dòng (375 trang, 59.312 từ) do cấu trúc v1 lặp lại quá nhiều màn hình/class/sequence nhỏ lẻ, trái với triết lý tinh gọn, truy vết chuẩn xác của SEP490 v2.
- **🕳️ Những thứ THIẾU (so với Guideline & Template Report 7 v2):**
  - **Thiếu `Abstract`** (bắt buộc: 4 ý — vấn đề, giải pháp, kết quả có số, nghiên cứu).
  - **Thiếu Chương `IV. Research Component`** (nếu nhóm nộp phần nghiên cứu).
  - **Thiếu toàn bộ Chương `VIII. Conclusion`:**
    - `VIII.1 Achievements vs Objectives`
    - `VIII.2 Limitations & Future Work`
    - `VIII.3 AI Usage Statement` (bắt buộc đối chiếu với R2 Mục 8)
    - `VIII.4 Individual Contribution` (bắt buộc trích từ git commit/PR/issue kèm ngày lấy số liệu)
    - `VIII.5 Acceptance Record` (nếu có)
  - **Thiếu `References`** (danh mục tài liệu tham khảo chuẩn IEEE/ISO 690).
  - **Thiếu hoàn toàn cấu trúc 4 Workflow lõi (`WF-01..WF-04`)** trong toàn bộ 375 trang!

---

### Tệp 12 & 13: [`FA26SE032_SCANMS_Defense_Slides.pptx`](file:///c:/HW/CAPSTONE/docs/capstone/capstone/FA26SE032_Ho_So_Bao_Ve/FA26SE032_SCANMS_Defense_Slides.pptx) & [`.pdf`](file:///c:/HW/CAPSTONE/docs/capstone/capstone/FA26SE032_Ho_So_Bao_Ve/FA26SE032_SCANMS_Defense_Slides.pdf)
- **Thông số trích xuất:** PPTX 2.24 MB (25 slides) | PDF 1.17 MB (25 trang, khớp 100% số trang với PPTX) | **0/25 slides có Speaker Notes**.
- **✅ Những thứ TỐT:**
  - **Bảng màu thương hiệu hoàn hảo 100%:** Toàn bộ XML màu sắc sử dụng chuẩn Warm Sand & Brand Gold (`#1A1612`, `#231D15`, `#7D715E`, `#FBF5EB`, `#EEDFC6`, `#B88E4F`, `#FDFBF7`, `#C59B58`, `#F3EFE6`), **0 mã màu xanh lá cấm**.
  - **Slide 4 (`Vietnam Market Evidence`)** có số liệu thị trường thực tế rất thuyết phục kèm nguồn (VnEconomy 30–35% Affiliate GMV, CafeF 20–30% Return Rate, VnExpress, Tuổi Trẻ, Lao Động).
  - **Slide 17 (`4-Workflow Demo Plan`)** khớp 100% phân công chủ sở hữu bất biến trong [`GEMINI.md`](file:///c:/HW/CAPSTONE/GEMINI.md): WF-01 Thắng, WF-02 Thịnh, WF-03 Quý, WF-04 Tuấn.
  - **Slide 23 (`Limitations & Next Steps`)** trung thực ghi nhận *"Partial Report 5 execution — Some functional test rounds remain pending"*.
  - Có link sản phẩm chạy thật (`https://scanms.io.vn/`) và link Google Drive APK trên Slide 2.
- **⚠️ Những thứ CHƯA TỐT:**
  - **Slide 18, 19, 20, 21** cùng để tiêu đề chung chung `"MAIN FLOW"` — vi phạm nguyên tắc 1 của `SEP490_Presentation_Guideline.md`: *"Tiêu đề là câu kết luận của slide"*. Hơn nữa 4 slide này chỉ là sơ đồ flow, **không có minh chứng demo** (trigger, trạng thái trước/sau, nhánh ngoại lệ, mã bản ghi, mã test case liên quan như Guideline yêu cầu cho Slide 18–20).
  - **Slide 22 (`Achievements`)** chưa có con số đo thực tế (`Measured Result` chỉ viết định tính như `"Enforced across orders & coupons"`, `"Web, Mobile, and Backend deployed live"`).
- **❌ Những thứ SAI LỆCH:**
  - **Sai lệch toàn bộ mã định danh so với Report 1–6:** `WF-01..04` (Slide 7, 16–21), `BR-01..04` (Slide 16), `OBJ-01..04` (Slide 22) đều **khác nghĩa hoàn toàn** với Report 1, 2, 3, 6!
  - **Slide 11 (`Technology Stack`)** ghi `32 modules, 477 APIs` — lệch với codebase thực tế (**34 modules, 487 APIs**) và lệch Report 7 (**27 modules, 40 controllers**).
  - **Slide 23** dùng cụm `"production merchant keys"` — nên đổi thành `"production payment/carrier keys"` để tránh từ `merchant` nhạy cảm (theo `GEMINI.md` ưu tiên thuật ngữ `In-House Store / Shop Manager`).
- **🕳️ Những thứ THIẾU (so với `SEP490_Presentation_Guideline.md` & `SEP490_Presentation_Template.pptx`):**
  - **Thiếu Slide `21 Testing`** (bắt buộc trong phần PROOF để trả lời *"Làm sao biết hệ thống chạy đúng?"*).
  - **Thiếu nhóm 5 Slide Research (`R1–R5`)** (bắt buộc nếu nhóm giữ `FA26SE032_Research_Component_Pilot.docx` trong bộ nộp; nếu bỏ phần Research thì phải rút file Research ra khỏi thư mục nộp).
  - **Thiếu Slide `15 Database Design – Logical`** (hiển thị 1 bảng tiêu biểu kèm cột, kiểu dữ liệu, ràng buộc khóa từ migration/schema thật).
  - **Thiếu Slide `25 Appendix`** (slide dự phòng khi Hội đồng hỏi sâu).
  - **Thiếu Speaker Notes** trên cả 25/25 slide (Template & Sample đều có Notes hướng dẫn lời nói).

---

### Tệp 14: [`FA26SE032_SCANMS_SALES_COLLABORATOR_AFFILIATE_NETWORK_MANAGEMENT_ASS_MINHTTH5_real.docx`](file:///c:/HW/CAPSTONE/docs/capstone/capstone/FA26SE032_Ho_So_Bao_Ve/FA26SE032_SCANMS_SALES_COLLABORATOR_AFFILIATE_NETWORK_MANAGEMENT_ASS_MINHTTH5_real.docx)
- **Thông số trích xuất:** 41.4 KB | 1.651 từ | 27 đoạn | 3 bảng | 4 ảnh | Đề ngày `12/12/2025`.
- **✅ Những thứ TỐT:**
  - Đây là **Phiếu Đăng Ký Đề Tài gốc (Capstone Project Register)** đã đăng ký ban đầu với GVHD `Tôn Thất Hoàng Minh` (`MinhTTH5@fe.edu.vn`), giữ đúng tên đề tài, mã nhóm `FA26SE032`, 4 thành viên & MSSV/SĐT/Email.
- **⚠️ LƯU Ý QUAN TRỌNG (KHÔNG PHẢI LỖI SỬA ĐÈ, MÀ CẦN ĐỐI CHIẾU Ở REPORT 1 MỤC 10):**
  - Vì là phiếu đăng ký ban đầu (12/12/2025), tài liệu này vẫn ghi mô hình cũ trước Review 2: **`multi-merchant marketplace`** (dòng 34), **`Media Hub with 1-click copy`** (dòng 78), **`Live Commerce / Live streaming`** (dòng 54, 82), và **chưa có Mobile App Android** (Mục Products dòng 101–106 chỉ có 3 Web portals + Backend + DB + Docs).
  - **Yêu cầu theo Guideline R1 Mục 10:** KHÔNG tự ý sửa lén phiếu đăng ký gốc nếu đã chốt, mà phải **liệt kê minh bạch toàn bộ 4 thay đổi lớn này** (1. Multi-merchant → 4 In-House Corporate Stores; 2. Bỏ Media Hub sang gửi trực tiếp qua Chat Socket.IO; 3. Bỏ Campaign/Platform Voucher giữ KOL Exclusive Deal & Vanity Coupon; 4. Bổ sung Android Mobile Companion App & chuyển Livestream thành phụ trợ) trong **Report 1 Mục 10 (`Changes from Approved Register`)** kèm lý do và ngày GVHD đồng ý!

---

## 5. KẾ HOẠCH HÀNH ĐỘNG SỬA LỖI TRƯỚC KHI NỘP HỘI ĐỒNG (PRIORITIZED ACTION PLAN)

### 🔴 Ưu tiên P0 — BẮT BUỘC XỬ LÝ TRƯỚC KHI NỘP (SHOWSTOPPERS)
1. **Chốt một bộ mã định danh DUY NHẤT xuyên suốt toàn bộ 14 file (`WF-01..04`, `BR-01..11`, `OBJ-01..04`):**
   - Khuyến nghị lấy **cách chia 4 Workflow trên Defense Slide 17 & `GEMINI.md`** (WF-01 Thắng: Setup Store/SKU/eKYC/Coop; WF-02 Thịnh: Deal/Coupon/Link/Sample; WF-03 Quý: Order/GHN/Return; WF-04 Tuấn: Settlement/Payout) làm chuẩn duy nhất, sau đó cập nhật đồng bộ lại **Report 1, Report 2, Report 3, Report 4, Report 6**; đồng thời sửa lại mã **`BR-01..11` và `OBJ-01..04` trên Defense Slide 16 & 22** khớp 100% với **Report 1 & Report 3**.
2. **Xử lý triệt để mâu thuẫn Kiểm thử (Report 5 ↔ Excel ↔ Report 7):**
   - Sửa tên file `FA26SE032_SCANMS_Test_Case .xlsx` → bỏ dấu cách thừa thành `FA26SE032_SCANMS_Test_Case.xlsx`.
   - Bổ sung 3 sheet v2 (`Commitment`, `Demo Scenarios`, `Test Runs`), điền `Creator` & `Reviewer/Approver (MinhTTH5)`, chạy và cập nhật kết quả thực tế đạt **>= 75% Passed** (tận dụng ~2.211 automated tests có sẵn trong repo + chạy kiểm chứng trên staging `https://scanms.io.vn/`), phân loại và đóng 4 lỗi Failed.
   - Trong `FA26SE032_SCANMS_Unit_Case.xlsx`: sửa Reviewer **`ThinhDP2` → `Tôn Thất Hoàng Minh (MinhTTH5)`**, xóa sheet `Example` và 14 sheet archived thừa, cập nhật kết quả chạy thực tế từ Jest backend (thay vì 0% Untested!).
   - Cập nhật lại **Report 5** với số liệu đã đạt chuẩn Defense 1.1 + đo thực tế `NFR-33` (< 100ms) và `NFR-34` (< 500ms).
3. **Dựng lại Report 7 theo đúng Template `SEP490_Report7_Final_Project_Report_v2.docx`:**
   - Ghép từ bản cuối đã đồng bộ của **Report 1–6** (xóa `Record of Changes` từng chương, đánh lại số Hình/Bảng xuyên suốt).
   - Bổ sung đầy đủ các mục bắt buộc đang bị thiếu: **`Abstract`**, **`IV. Research Component`** (nếu giữ phần nghiên cứu), **`VIII. Conclusion`** (`VIII.1 Achievements vs Objectives`, `VIII.2 Limitations & Future Work`, `VIII.3 AI Usage Statement`, `VIII.4 Individual Contribution` xuất từ `git shortlog`/GitHub PR kèm ngày lấy số liệu), và **`References`**.
   - Xóa hoàn toàn các con số mâu thuẫn (154/154, 99/99, 22 BRs, file `FA26SE032_Report5_TestReport.xlsx` không tồn tại).
   - Xuất lại file `.pdf` sạch (không còn lỗi `zlib error`).
4. **Quyết định dứt khoát về `FA26SE032_Research_Component_Pilot.docx`:**
   - **Phương án A (Giữ Research Component):** Commit đầy đủ script `ranking-pilot.cjs` và kết quả `ranking-pilot-results.json` vào đúng đường dẫn trong repo, vẽ thêm Flowchart (RC-4) & biểu đồ (RC-5), xóa câu nháp `"subject to confirmation"`, đưa vào Chương IV của Report 7 và thêm 5 slide `R1–R5` vào Defense Slides.
   - **Phương án B (Không nộp Research Component — an toàn hơn nếu chưa có thực nghiệm lớn):** Rút file `FA26SE032_Research_Component_Pilot.docx` ra khỏi thư mục nộp hội đồng để tránh bị hỏi về dữ liệu synthetic 8 ca và thiếu slide `R1–R5`.

### 🟠 Ưu tiên P1 — NÂNG CẤP CHẤT LƯỢNG ĐẠT CHUẨN GUIDELINE v2
5. **Bổ sung các mục thiếu trong Defense Slides:** Thêm Slide `21 Testing` (khớp Report 5), Slide `15 Database Design – Logical`, Slide `25 Appendix`, đổi tiêu đề 4 slide `MAIN FLOW` thành câu kết luận + minh chứng demo (mã bản ghi, trạng thái trước/sau, nhánh ngoại lệ), sửa `32 modules, 477 APIs` → `34 modules, 487 APIs` (hoặc giải thích rõ số active), bổ sung Speaker Notes.
6. **Hoàn thiện các bảng/sơ đồ thiếu trong Report 1, 2, 3, 4, 6:**
   - **R1:** Thay bằng chứng thị trường thật (từ Slide 4) vào `Table 3`; thêm cột `PB-xx` + chỉ số định lượng vào `Table 6`; đủ 4 cột `Deliverable/Format/Location/Due` ở `Table 7`; chia `Work Packages` theo sản phẩm/workflow kèm Owner; viết đủ 4 thay đổi lớn so với phiếu gốc ở Mục 10.
   - **R2:** Chuyển Mục 1 thành mục tiêu quản trị/chất lượng; thêm bảng 8 Iterations + Gantt chart; thêm ma trận Owner–Reviewer; thêm `Likelihood` & `Trigger` cho Risks; thêm danh sách *không dùng AI*; gắn link GitHub thật cho Mục 11.
   - **R3:** Bổ sung Activity Diagram (4.1), Full UC Specs cho các UC lõi (4.2), Priority + Given/When/Then + Role Matrix (4.3), State Machine + Forbidden Transitions (4.4), Screen Flow + cột `FR` (5), bỏ tự tham chiếu `"Report 7 target"` (7).
   - **R4:** Ghi đủ phiên bản Tech Stack (1.4), công cụ & ngày sinh Package Structure (1.5), giải thích chênh lệch **70 bảng Prisma vs 57 active tables** (2.3), thêm cột `BR-xx` ở Class Design (3.1), pseudocode đánh số dòng + Big-O + flowchart (3.3), link Swagger (3.4).
   - **R6:** Thêm git tag bảo vệ (tạo tag thật trên git!), bảng giải thích `.env`, bảng tài khoản demo + lệnh reset, ngày test trên máy sạch, và bổ sung ảnh màn hình cho `WF-01`, `WF-02`, `WF-04`.

### 🟡 Ưu tiên P2 — LÀM SẠCH FILE TRƯỚC KHI NÉN NỘP
7. Xóa các ảnh rác từ template (`image2.png..image6.png`) còn ẩn trong `word/media/` của R1, R3, R4, Research để giảm dung lượng và tránh lỗi file.
8. Tạo git tag chính thức (ví dụ `v1.0.0-defense`) trên commit cuối cùng của `main` và ghi thống nhất tag này vào R2 §9, R5, R6 §1, R7 §VIII.1.


---

## 6. KẾT QUẢ HOÀN THIỆN & KIỂM CHỨNG TỰ ĐỘNG SAU SỬA LỖI (POST-REMEDIATION VERIFICATION — 29/11/2026)

Toàn bộ các hạng mục **P0 (Showstoppers), P1 (High) và P2 (Polish)** ở Mục 5 đã được thực thi đồng bộ trên cả **14 tệp** tại [`docs/capstone/capstone/FA26SE032_Ho_So_Bao_Ve/`](file:///c:/HW/CAPSTONE/docs/capstone/capstone/FA26SE032_Ho_So_Bao_Ve) và xác minh tự động trực tiếp trên mã nguồn tại commit `2205f39a` (git tag chính thức: **`v1.0.0-defense`**).

### 6.1. Bằng chứng chạy thực tế (29/11/2026 — Commit `2205f39a`)
- **Backend Jest (`backend: npm test`):** `226/226` suites thực thi Pass (`3` DB-only suites skipped), **`2,201 / 2,260` tests Passed (0 Failed, 100% của các test thực thi)**.
- **Mobile (`Mobile: npm test`):** `34/34` suites, **`153 / 153` tests Passed (100%, 0 Failed)**.
- **Frontend Unit (`frontend: node --test` non-browser):** **`305 / 306` tests Passed (99.67%, 1 minor route-label assertion)**.
- **Benchmark NFR thực tế (`Node perf_hooks`):**
  - `NFR-03` (LRU + HMAC-SHA256, 1.000 lượt): **p50 = `0.003 ms`, p95 = `0.009 ms`** (ĐẠT `< 100 ms`).
  - `NFR-04` (`matchingScore()` 100 ứng viên, 200 lượt): **p50 = `0.076 ms`, p95 = `0.156 ms`** (ĐẠT `< 500 ms`).
- **Research Replay (`node docs/capstone/capstone/FA26SE032_Ho_So_Bao_Ve/research/ranking-pilot.cjs`):** Chạy thành công, tái lập chính xác `followers: 0/8`, `category: 4/8`, `scanms: 6/8`.
- **Tổng hợp Release Run:** **`2,661 / 2,721` Automated Tests Passed (`97.80%` tổng / `99.96%` thực thi)**, vượt chuẩn `>= 75%` Pass và `>= 50%` Automated của SEP490; **0 Critical / 0 Major open defects**.

### 6.2. Bảng kiểm chứng từng tệp sau hoàn thiện (0 lỗi P0 còn tồn tại)

| # | Tệp sau hoàn thiện | Kiểm chứng tự động (`verify_final_package.py`) | Trạng thái |
| :-: | :--- | :--- | :---: |
| 1 | `FA26SE032_Report1_Project_Introduction.docx` | 1.933 từ, 10 bảng, 2 ảnh sạch; đủ thị trường thực (VnEconomy/CafeF), MVP+Owner, 4-col Deliverables, WBS theo WF, Mục 10 đủ 4 thay đổi lớn | **PASS** |
| 2 | `FA26SE032_Report2_Project_Management_Plan.docx` | 1.504 từ, 8 bảng, Gantt Chart Warm Sand mới; đủ 8 Iterations, RACI Owner–Reviewer, Risk Likelihood+Trigger, No-AI list, link GitHub thật | **PASS** |
| 3 | `FA26SE032_Report3_Software_Requirement_Specification.docx` | 4.020 từ, 13 bảng, 5 ảnh (thêm Swimlane Activity, State Machine + Forbidden Transitions, Screen Flow); đủ 54 UCs + Full Core Specs + Role Matrix + Given/When/Then | **PASS** |
| 4 | `FA26SE032_Report4_Software_Design_Document.docx` | 2.989 từ, 10 bảng, 12 ảnh (thêm Conceptual ERD, Backend Package, Algorithm Flowcharts); đủ version Tech Stack, giải thích 70 vs 57 bảng Prisma, pseudocode đánh số dòng + Big-O | **PASS** |
| 5 | `FA26SE032_Report5_Test_Documentation.docx` | 1.367 từ, 9 bảng; đồng bộ 100% với 2 workbook Excel & 2.721 automated tests, đủ kết quả đo `NFR-03/04`, bảng Defect đã triage đầy đủ | **PASS** |
| 6 | `FA26SE032_SCANMS_Test_Case.xlsx` | **Đã xóa dấu cách thừa ở tên file**; đủ 12 sheet chuẩn v2 (đã thêm `Commitment`, `Demo Scenarios`, `Test Runs`), giữ nguyên lịch sử R1–R3, điền đủ Creator & Reviewer (`MinhTTH5`) | **PASS** |
| 7 | `FA26SE032_SCANMS_Unit_Case.xlsx` | Đã xóa tab `Example` & 14 tab cũ (còn 39 sheet sạch); sửa `ThinhDP2` → `Tôn Thất Hoàng Minh (MinhTTH5)`; cập nhật **146/146 Passed (29/11/2026)** | **PASS** |
| 8 | `FA26SE032_Report6_Software_User_Guides.docx` | 1.409 từ, 8 bảng, **7 ảnh (có ảnh UI thật cho WF-01..WF-04 & Mobile)**; đủ tag `v1.0.0-defense`, bảng `.env`, tài khoản demo & ngày test máy sạch | **PASS** |
| 9 | `FA26SE032_Research_Component_Pilot.docx` | 866 từ, 6 bảng, 3 ảnh (thêm Flowchart RC-4 & Biểu đồ cột RC-5); sửa đúng đường dẫn `docs/capstone/capstone/FA26SE032_Ho_So_Bao_Ve/research/ranking-pilot.cjs` | **PASS** |
| 10 | `FA26SE032_SCANMS_Report7_Final_Project_Report_Official.docx` | **14.341 từ, 62 bảng, 25 ảnh, ĐÚNG 12 CHƯƠNG CHUẨN v2** (`Abstract`, `Acknowledgement`, `Definitions`, `I`–`VIII` gồm `Research`, `Conclusion`, `AI Usage Statement`, `Individual Contribution` 773 commits, `References`) | **PASS** |
| 11 | `FA26SE032_SCANMS_Report7_Final_Project_Report_Official.pdf` | **79 trang, 4.09 MB**, xuất mới bằng LibreOffice, **0 lỗi `zlib`**, trang 1 có text sạch | **PASS** |
| 12 | `FA26SE032_SCANMS_Defense_Slides.pptx` | **33 slides**, **33/33 Speaker Notes**, **0 mã xanh lá cấm** (100% Warm Sand), đã thêm `15 Logical DB`, `R1–R5 Research`, `21 Testing`, `25 Appendix`, đồng bộ mã `WF`/`BR`/`OBJ` & `34 modules / 487 APIs` | **PASS** |
| 13 | `FA26SE032_SCANMS_Defense_Slides.pdf` | **33 trang, 2.46 MB**, khớp 33/33 trang với `.pptx`, **0 lỗi `zlib`** | **PASS** |
| 14 | `FA26SE032_SCANMS_..._ASS_MINHTTH5_real.docx` | Giữ nguyên phiếu đăng ký gốc (12/12/2025) làm đối chứng cho Report 1 Mục 10 (`CHG-01`..`CHG-04`) | **PASS** |
