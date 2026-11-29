# Master Plan Hoàn Thiện Bộ Slide & Chuẩn Bị Bảo Vệ SCANMS (`FA26SE032`)

> **Căn cứ:** `SEP490_Presentation_Guideline.md` · `SEP490_Presentation_Template.pptx` · `4488_SP25SE136_GSP94_Slide.pdf` · Codebase thực tế (`backend/`, `frontend/`, `Mobile/`)

---

## A. QUYẾT ĐỊNH CẦN CHỐT TRƯỚC KHI LÀM (PREREQUISITES)

1. **Có nộp `Research Component Report` không?**
   - Nếu **CÓ** (cho AI Matching / MiniLM ONNX): Bắt buộc bổ sung nhóm **5 slide `R1–R5`** sau Slide 16 và trước phần Demo, có demo bước sử dụng AI Matching.
   - Nếu **KHÔNG**: Bỏ nhóm `R1–R5`, chỉ trình bày MiniLM ONNX như một tính năng/thư viện tích hợp ở phần Architecture/Tech Stack.
2. **Chốt nguồn số liệu cho Slide `03 Problem`:**
   - Chọn 2–3 số liệu thật có nguồn uy tín về thị trường Affiliate / Social Commerce / KOL Việt Nam (VD: báo cáo Metric, YouNet ECI, Decision Lab, Hiệp hội TMĐT VECOM) để thay thế biểu đồ rule nội bộ ở Slide 5 hiện tại.
3. **Chốt danh sách 4–5 màn hình chụp thật & tài khoản Demo:**
   - Đồng bộ bộ seed data, script reset DB, và 5 tài khoản demo (`CUSTOMER`, `COLLABORATOR`, `SHOP_MANAGER`, `SYSTEM_MANAGER`, `SYSTEM_ADMIN`) trên bản chạy thật (`localhost` / VPS deploy).
   - **Lưu ý bug đã phát hiện ở WF-02:** Team phải gỡ điều kiện bắt buộc `STORE_WIDE` deal trong `coupons.service.ts` và modal UI trước khi demo để KOL tạo được Coupon độc quyền đúng như Slide `WF-02`.

---

## B. KẾ HOẠCH 4 GIAI ĐOẠN HOÀN THIỆN TRỌN VẸN

### Giai đoạn 1 — Khớp Tài Liệu & Trích Xuất Thiết Kế Chuẩn Từ Code (Agent làm chính)
- **1.1. Trích xuất `Unified 5-Role Screen Flow`:** Quét toàn bộ route thực tế trong `frontend/src/` và `Mobile/` để vẽ sơ đồ điều hướng tổng hợp 5 role (thay thế việc thiếu Screen Flow trong Report 7).
- **1.2. Trích xuất `State Machine` & `DB Logical Constraints` từ Code:**
  - Vẽ State Machine chuẩn cho `SalesOrder / ReturnRequest / Commission` và `ExclusiveDealProposal` (ghi rõ guard `BR-xx` và chuyển trạng thái cấm).
  - Chọn 1–2 bảng lõi trong `prisma/schema.prisma` (VD: `ProductVariant` với `floorPrice`, `CollaboratorWallet` với `SELECT FOR UPDATE`) để làm Slide `15 DB Logical` (không cần liệt kê 69 bảng gây lệch Report 7).
- **1.3. Cập nhật `Traceability Matrix` (Slide 16):** Bổ sung đủ 5 cột chuẩn: `Requirement (WF/BR) → Screen (UI-xx) → Class/Service → Table → Test Cases`.

### Giai đoạn 2 — Chuẩn Bị Hình Ảnh & Minh Chứng Thực Tế (Team chụp / cung cấp)
- **2.1. Ảnh sản phẩm chạy thật (Slide `01 Overview` & `11 UI/UX`):**
  - 1 ảnh ghép Web Storefront + Mobile App cho Slide `01 Overview`.
  - 5 ảnh màn hình tiêu biểu theo 5 role (Executive Dashboard, Ops Payout/eKYC, Shop `floorPrice` + Deal Chat, KOL 4-Bucket Wallet + Link/QR/Coupon, Customer Checkout + Return 14D).
- **2.2. Ảnh kết quả kiểm thử (Slide `21 Testing`):**
  - Chụp terminal/report chạy Jest Backend, Playwright E2E và lấy số liệu Pass/Fail từ `Report 5` (`Test Statistics`).
- **2.3. Video dự phòng (cho `17 Demo Plan` & `25 Appendix`):**
  - Quay sẵn 4 clip ngắn (hoặc 1 clip liền mạch) cho `WF-01` → `WF-04` phòng trường hợp mạng/server trục trặc lúc bảo vệ.

### Giai đoạn 3 — Tái Cấu Trúc Toàn Bộ Bộ Slide Theo `SEP490_Presentation_Guideline.md` (Agent cập nhật PPTX)
Tuân thủ quy tắc **"Một slide, một ý — Tiêu đề là câu kết luận"**, sắp xếp lại thành 4 phần chuẩn:
1. **Part 1 — PROBLEM (`01–06`, ~1/5 thời lượng):**
   - `01 Overview` (ảnh sản phẩm chạy thật + 1 câu giá trị + nhóm/GVHD)
   - `02 Context` (quy trình thủ công hiện nay: Zalo/Excel/chuyển khoản tay)
   - `03 Problem` (biểu đồ số liệu thị trường có nguồn + `PB-01..04` đo được)
   - `04 Proposed Solution` (bảng `Problem → Solution → Expected Value` + `In scope / Out of scope` nêu rõ 4 tính năng bãi bỏ)
   - `05 Main Actors` (5 roles chuẩn khớp RBAC thật)
   - `06 Main Features` (tóm tắt 4 WF lõi: Actor → Trigger → Result)
2. **Part 2 — DESIGN (`07–16`, ~1/3 thời lượng):**
   - `07 Business Flow` (tổng quan liên hoàn `WF-01 → WF-02 → WF-03 → WF-04`)
   - `08 State Machine` (vòng đời thực thể lõi + guard `BR-xx`)
   - `09 System Architecture` (sơ đồ kiến trúc hiện tại + **1 Architecture Decision & Trade-off** cho Modular Monolith + Row Lock)
   - `10 Technology Stack` (bảng `Group | Technology | Used for` khớp 100% code)
   - `11 UI/UX Design` (Unified 5-Role Screen Flow + ảnh màn hình thật + empty/loading/error state)
   - `12 Sequence Diagram` *(hoặc đẩy xuống Appendix nếu cần rút gọn)*
   - `13 Class Design` (các Service/Module lõi đặt business rule)
   - `14–15 Database Design` (Conceptual ERD ~10–14 bảng lõi + Logical 1 bảng tiêu biểu & DB constraints)
   - `16 Traceability` (Requirement → Screen → Class → Table → Tests)
   - *(+ `R1–R5` nếu có nộp Research Component)*
3. **Part 3 — DEMO (`17–20b`, ~1/3 thời lượng — trọng tâm):**
   - `17 Demo Plan` (câu chuyện nối 4 WF + seed data + tài khoản demo + reset script)
   - `18–20b Demo WF-01..WF-04`: giữ lại 4 sơ đồ Flow sạch hiện tại (`WF-01` Thắng, `WF-02` Thịnh, `WF-03` Quý, `WF-04` Tuấn) và bổ sung khung **Trigger → Screen → Rule BR-xx → Result | State Before → After | 1 Exception cố ý làm sai**.
4. **Part 4 — PROOF & APPENDIX (`21–25`):**
   - `21 Testing` (bảng theo Test Level, Pass rate, CI, defect mở)
   - `22 Achievements` (bảng `OBJ-xx | Target | Result | Evidence` + link repo/deploy)
   - `23 Limitations & Next Steps` (bảng `Limitation | Effect | Next step`)
   - `24 Conclusion` (3 câu chốt: *Problem solved · Working product · Verified result* + link Demo/Repo/Figma — giữ nguyên slide này trên màn hình suốt phần Q&A)
   - `25 Appendix` (không chiếu, mở khi hội đồng hỏi sâu: Full ERD, Full Activity Diagram, Other Flows, Background Jobs, Test Stats).

### Giai đoạn 4 — Diễn Tập & Kiểm Tra Chéo Trước Bảo Vệ (Team thực hiện)
- **Phân vai Demo chuẩn Guideline mục 5:**
  - `WF-01`: **Nguyễn Thành Thắng** sở hữu & trình bày (1 người khác thao tác hoặc phối hợp nhịp nhàng).
  - `WF-02`: **Phan Xuân Thịnh** sở hữu & trình bày.
  - `WF-03`: **Nguyễn Phú Quý** sở hữu & trình bày.
  - `WF-04`: **Nguyễn Đình Tuấn** sở hữu & trình bày.
- **Kịch bản mỗi WF khi demo:** Chạy **1 lần Happy Path** → **1 lần cố ý làm sai (Exception)** để hội đồng thấy hệ thống chặn (VD: đặt dưới `floorPrice`, tự mua link mình, trả hàng quá 14 ngày, rút tiền vượt số dư/trùng lệnh).
- **Chạy thử toàn bộ bài** với đồng hồ bấm giờ (đảm bảo tỷ lệ `1/5 Problem – 1/3 Design – 1/3 Demo – Proof`).
