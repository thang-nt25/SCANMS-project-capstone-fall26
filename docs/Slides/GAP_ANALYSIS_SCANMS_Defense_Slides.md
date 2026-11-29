# Báo Cáo Đối Chiếu & Tổng Hợp Thiếu Sót Slide Bảo Vệ SCANMS (`FA26SE032`)

Tài liệu này tổng hợp toàn bộ kết quả đối chiếu giữa bộ slide hiện tại của nhóm:
- **Slide hiện tại:** `docs/Slides/FA26SE032_SCANMS_Defense_Slides.pptx` (22 trang)

Với **2 bộ chuẩn tham chiếu**:
1. **Slide mẫu cùng GVHD (`MinhTTH5`):** `docs/Slides/4488_SP25SE136_GSP94_SP25SE136_GSP94_MinhTTH5_Slide.pdf` (20 trang)
2. **Bộ Template chuẩn SEP490:** `docs/capstone/template/SEP490_Presentation_Template.pptx` (30 trang, kèm Speaker Notes hướng dẫn mục đích từng slide)

---

## PHẦN 1: SO SÁNH VỚI SLIDE MẪU `4488` (CÙNG GVHD `MinhTTH5`)

### 1.1. Điểm thiếu sót lớn nhất: Biểu đồ Research thị trường thực tế
| Tiêu chí | `4488` (Slide 4) | `SCANMS` (Slide 4 & Slide 5) | Tác động khi bảo vệ |
| :--- | :--- | :--- | :--- |
| **Loại biểu đồ** | Pie chart + Bar chart **số liệu thống kê thực tế 2023** (tỉ lệ có bằng B2 `12.7%` vs chưa có `87.3%`; ~12.5M bằng B2 vs ~4.9M ô tô lưu hành). | **Slide 4:** Chỉ có text 4 thẻ Pain Points.<br>**Slide 5:** Donut & Bar chart mô tả **rule nội bộ tự đặt** (`75% Margin / 25% Cap` và bậc `10%–25%`). | Hội đồng sẽ hỏi *"Bằng chứng thực tế nào cho thấy thị trường có vấn đề này?"* — biểu đồ rule nội bộ không chứng minh được bài toán thực tế. |
| **Nguồn dẫn chứng** | Có 4 nguồn tham khảo rõ ràng bên dưới biểu đồ. | Không có nguồn số liệu thị trường/khảo sát thực tế. | Giảm tính thuyết phục ở phần mở đầu (*Problem Validation*). |

### 1.2. So sánh các trang có/không giữa 2 bộ
- **Trang `4488` có mà `SCANMS` thiếu:**
  - Slide biểu đồ số liệu research thị trường thực tế (Slide 4 của `4488`).
- **Trang `SCANMS` có mà `4488` không có:**
  - **Slide 5 (`ENTERPRISE IN-HOUSE POSITIONING`):** Giải thích mô hình 4 In-House Stores & trần hoa hồng 25%.
  - **Slide 16 (`WORKFLOW 7-COMPONENT SPEC & TRACEABILITY`):** Bảng đối chiếu quy trình, rule, state machine, exception và test cases.
  - **Slide 20 (`OUTCOMES & DELIVERABLES`):** Tổng kết định lượng hệ thống (`4488` có mục `OUTCOMES` trong mục lục nhưng bị thiếu slide nội dung).
  - **Chuẩn hóa 4 Main Flows (`WF-01` → `WF-04`):** Gộp gọn theo đúng nguyên tắc 1 Sole Owner / 1 WF thay vì tách 5 flow rời như `4488`.

---

## PHẦN 2: SO SÁNH VỚI TEMPLATE CHUẨN `SEP490_Presentation_Template.pptx`

Dưới đây là các slide/nội dung có trong `SEP490_Presentation_Template.pptx` nhưng `SCANMS` đang **thiếu hoặc chưa đúng mục đích**, kèm **ý nghĩa thực sự** theo hướng dẫn của template:

### 2.1. Nhóm `PROBLEM` (Template Slide 01–06)
| Hạng mục thiếu / lệch trong `SCANMS` | Template yêu cầu | Ý nghĩa thực sự (Vì sao hội đồng cần?) |
| :--- | :--- | :--- |
| **1. Chưa có Product Screenshot/GIF ở Slide 01 (`Overview`)** | `01 Overview`: 1 câu sản phẩm là gì, cho ai + **ảnh/GIF sản phẩm đang chạy thật** + link hệ thống. | Giúp hội đồng thấy ngay từ giây đầu tiên rằng nhóm đã làm ra **sản phẩm chạy thật**, không chỉ nói ý tưởng trên giấy. |
| **2. Thiếu hoàn toàn Slide `02 Context`** | `02 Context`: Mô tả cách doanh nghiệp/KOL làm việc hiện nay (quy mô, tần suất, công cụ thủ công như chat/Excel/chuyển khoản tay) — chưa nói vấn đề hay giải pháp. | Tạo bối cảnh chung để người nghe hiểu quy trình vận hành thực tế trước khi chỉ ra chỗ gãy (*pain points*). |
| **3. Slide `03 Problem` thiếu định lượng (`Cause / Impact / Evidence`)** | Mỗi `PB-xx` phải có: **Nguyên nhân**, **Hậu quả đo được**, **Nguồn số liệu & cỡ mẫu**. | Chứng minh vấn đề không phải do nhóm tự nghĩ ra mà có dữ liệu đo lường cụ thể (trùng với thiếu sót so với `4488`). |
| **4. Slide `04 Proposed Solution` thiếu bảng `Problem → Solution → Expected Value` và `In scope / Out of scope`** | Bảng 3 cột đối chiếu trực tiếp từng Problem với Solution & Giá trị kỳ vọng, kèm phạm vi **In scope / Out of scope**. | Chứng minh giải pháp giải quyết **đúng** từng vấn đề đã nêu, đồng thời chốt rõ ranh giới để hội đồng không hỏi lạc sang phần nhóm đã chủ động loại bỏ (như 4 tính năng bãi bỏ). |

### 2.2. Nhóm `DESIGN` (Template Slide 07–16)
| Hạng mục thiếu / lệch trong `SCANMS` | Template yêu cầu | Ý nghĩa thực sự (Vì sao hội đồng cần?) |
| :--- | :--- | :--- |
| **5. Thiếu Slide `08 State Machine`** | Sơ đồ vòng đời thực thể nghiệp vụ chính (ví dụ `SalesOrder` / `Commission` / `ExclusiveDeal`), nhấn mạnh **guard** và **chuyển trạng thái bị cấm**. | Chứng minh hệ thống kiểm soát chặt chẽ luồng trạng thái tài chính/đơn hàng, không thể nhảy cóc hay chi trả sai điều kiện. |
| **6. Slide `09 System Architecture` thiếu Architecture Decision & Trade-off** | Ngoài sơ đồ component/deployment, phải nêu **1 quyết định kiến trúc & sự đánh đổi**. | Cho thấy nhóm hiểu *tại sao* chọn kiến trúc đó (VD: chọn Modular Monolith + PostgreSQL `SELECT FOR UPDATE` thay vì Microservices để đảm bảo ACID cho sổ cái ví và phù hợp quy mô 4 người). |
| **7. Thiếu Slide `10 Technology Stack` dạng bảng** | Bảng `Group | Technology | Used for` — giải thích vai trò & lý do chọn những công nghệ **đã dùng thật**. | Khẳng định nhóm làm chủ stack kỹ thuật, chọn công nghệ vì bài toán chứ không nhồi buzzword. |
| **8. Thiếu Slide `11 UI/UX Design`** | **Screen flow** điều hướng theo vai trò + **màn hình thật / Figma** + **1 phản hồi người dùng đã làm thay đổi thiết kế**. | Chứng minh giao diện được tổ chức theo đúng tác vụ từng role và có quá trình cải tiến dựa trên trải nghiệm người dùng thật. |
| **9. Thiếu Slide `12 Sequence Diagram` (tùy chọn) & `13 Class Design`** | Sequence cho 1 tương tác cốt lõi (kèm nhánh lỗi) + Class diagram chỉ rõ **nơi đặt business rule trong code** (tên class khớp mã nguồn). | Kết nối giữa thiết kế và code thật; hội đồng kiểm tra xem rule nghiệp vụ có được đóng gói đúng tầng không. |
| **10. Thiếu Slide `14–15 Database Design (Conceptual & Logical)`** | Conceptual ERD (đọc quan hệ thành câu nghiệp vụ) + **1 bảng tiêu biểu từ logic → vật lý** nhấn mạnh `CHECK` / constraint bảo vệ business rule + bằng chứng migration. | `SCANMS` mới ghi con số `69 Tables · 38 Enums` ở Slide 20. Template cần thấy **cách DB tự bảo vệ dữ liệu** (ràng buộc `floorPrice`, status enum, unique key, lock) chứ không chỉ đếm số bảng. |
| **11. Slide `16 Traceability` thiếu cột `Screen` và `Class/Table`** | Bảng `Requirement | Screen | Class | Table | Tests` — đọc ngang từ trái sang phải. | Chứng minh tính nhất quán xuyên suốt: từ yêu cầu nghiệp vụ → giao diện → code → bảng DB → kiểm thử. |

### 2.3. Nhóm `RESEARCH` (Template Slide R1–R5 — Nếu đề tài có Research Component)
`SCANMS` có dùng **HuggingFace MiniLM ONNX** cho AI Collaborator Matching (xuất hiện trên Slide 9 & Slide 20) và thư mục template có `SEP490_Research_Component_Report_v2.docx`. Nếu đề tài có đăng ký phần Research Component, bộ slide hiện đang **thiếu toàn bộ 5 slide R1–R5**:
- **R1 `Research Question`:** Câu hỏi kỹ thuật `RQ-n` & các phương án so sánh (Baseline vs Alternatives).
- **R2 `Prior Work & Gap`:** So sánh các hướng tiếp cận sẵn có và hạn chế với bài toán của nhóm (có nguồn).
- **R3 `Evaluation Design`:** Dữ liệu, cách chia tập, metric và tiêu chí chọn chốt trước khi chạy để đảm bảo công bằng.
- **R4 `Results`:** Bảng kết quả mọi phương án (kể cả phương án kém hơn baseline) + chi phí chạy.
- **R5 `Research in the Product`:** Kết quả nghiên cứu nằm ở module nào, có test giữ chất lượng không và giới hạn của nó là gì.
*(Lưu ý: Nếu nhóm **không** đăng ký Research Component riêng, nên tránh nhấn mạnh thuật ngữ "AI/Research" như một đóng góp nghiên cứu mà chỉ trình bày như 1 feature tích hợp thư viện).*

### 2.4. Nhóm `DEMO` (Template Slide 17–20)
| Hạng mục thiếu trong `SCANMS` | Template yêu cầu | Ý nghĩa thực sự (Vì sao hội đồng cần?) |
| :--- | :--- | :--- |
| **12. Thiếu Slide `17 Demo Plan`** | Câu chuyện xuyên suốt khi demo (kết quả WF trước là đầu vào WF sau) + seed data + tài khoản demo + reset script + video dự phòng. | Giúp hội đồng theo dõi mạch demo không bị rời rạc và thấy sự chuẩn bị chuyên nghiệp, giảm rủi ro sự cố khi bảo vệ trực tiếp. |
| **13. Thiếu Slide `18–20 Demo WF-01..04`** | Slide dẫn ngay lúc demo live: `Trigger → Screen UI-xx → Rule BR-xx → Result`, kèm bảng `State before → State after` và **Exception cố ý làm sai**. | Trong lúc thành viên thao tác trên web/mobile, hội đồng nhìn slide để biết đang test màn nào, rule nào và **nhánh ngoại lệ hệ thống chặn** ra sao. |

### 2.5. Nhóm `PROOF` & `APPENDIX` (Template Slide 21–25)
| Hạng mục thiếu trong `SCANMS` | Template yêu cầu | Ý nghĩa thực sự (Vì sao hội đồng cần?) |
| :--- | :--- | :--- |
| **14. Thiếu Slide `21 Testing` chi tiết theo cấp độ** | Bảng `Test level | Evidence | Result` + Pass rate + % tự động trong CI + defect Critical/Major còn mở (lấy từ Test Statistics). | `SCANMS` Slide 20 mới nêu số lượng file test (`244 Backend Jest + 227 Web/Mobile`). Hội đồng cần **tỷ lệ Pass/Fail, mức độ phủ CI và tình trạng bug tồn đọng**. |
| **15. Thiếu Slide `22 Achievements`** | Bảng `Objective | Target | Result | Evidence` + nơi hệ thống đang chạy + repository tag. | Chứng minh nhóm đã hoàn thành các mục tiêu cam kết ban đầu (chủ động báo cáo nếu có mục tiêu chưa đạt). |
| **16. Thiếu Slide `23 Limitations & Next Steps`** | Bảng `Limitation | Effect | Next step` — nêu rõ tác động của từng hạn chế. | Thể hiện tư duy kỹ thuật chín chắn: chủ động nhận diện điểm yếu của sản phẩm và hướng khắc phục trước khi bị hội đồng chất vấn. |
| **17. Slide `24 Conclusion` đang quá chung chung** | 3 ý chốt (`Problem solved | Working product | Verified result`) + `Demo URL · Repository · Figma` để treo suốt phần Q&A. | Thay cho slide `Thank You / Q&A` trống trơn, giúp hội đồng luôn nhìn thấy thông tin cốt lõi & link kiểm chứng khi đặt câu hỏi. |
| **18. Thiếu Slide `25 Appendix` (Backup slides)** | Mục lục các backup slide ẩn (Schema đầy đủ, Activity diagram, Test Statistics...) chỉ mở khi được hỏi. | Chuẩn bị sẵn bằng chứng cho các câu hỏi sâu của hội đồng mà không làm loãng mạch trình bày chính. |

---

## PHẦN 3: DANH SÁCH ƯU TIÊN HÀNH ĐỘNG ĐỀ XUẤT

Nếu cần nâng cấp `FA26SE032_SCANMS_Defense_Slides.pptx` sát chuẩn nhất trước khi bảo vệ, nên ưu tiên theo thứ tự:
1. **Bắt buộc / Ưu tiên cao nhất:**
   - Sửa **Slide 4 / Slide 5**: Bổ sung **biểu đồ số liệu research thị trường thực tế có nguồn** (giống tinh thần Slide 4 của `4488`) và bảng `Problem → Solution → Expected Value` + `In scope / Out of scope`.
   - Bổ sung **Screenshot sản phẩm đang chạy** vào đầu bài (`Overview`) và **UI/UX Screen Flow**.
   - Bổ sung cụm **Proof cuối bài**: `Testing` (Pass rate/CI), `Achievements`, `Limitations & Next Steps`, và `Conclusion` có link Repo/Demo.
2. **Ưu tiên trung bình (tăng điểm thiết kế & demo):**
   - Thêm `Context`, `State Machine` (cho Order/Commission), `DB Logical Constraint` (1 bảng tiêu biểu + lock `SELECT FOR UPDATE`), `Demo Plan` & thẻ `Exception` khi demo 4 WF.
   - Bổ sung cột `Screen` và `Class/Table` vào bảng `Traceability` (Slide 16).
3. **Tùy chọn / Phụ lục:**
   - Chuẩn bị **Slide Appendix** (Backup slides) cho schema, class diagram, sequence diagram và thống kê test chi tiết.
   - Kiểm tra xem nhóm có đăng ký **Research Component** không; nếu có, bổ sung cụm `R1–R5` cho MiniLM ONNX.
