# SEP490 Presentation Guideline (Hướng Dẫn Trình Bày Bảo Vệ)

> **Áp dụng cho:** Đồ án tốt nghiệp SEP490 (FPT University)  
> **Template đi kèm:** [SEP490_Presentation_Template.pptx](file:///c:/HW/CAPSTONE/docs/capstone/template/SEP490_Presentation_Template.pptx)  
> **Sample đi kèm:** [SEP490_Presentation_Sample.pptx](file:///c:/HW/CAPSTONE/docs/capstone/sample/SEP490_Presentation_Sample.pptx)

Slide là công cụ tổng quan cho buổi bảo vệ: chọn điều hội đồng cần thấy, còn chi tiết nằm trong report và phụ lục. Phần thiết kế trình bày toàn hệ thống; phần demo đi theo từng workflow.

Template có đủ các slide, kể cả nhóm slide Research, với chỗ điền và hướng dẫn trong phần ghi chú của từng slide. Sample là bộ slide điền theo ví dụ PRMS; số liệu là giả định.

---

## 1. Nguyên Tắc Soạn Slide

- **Một slide, một ý:** Tiêu đề là câu kết luận của slide. Mọi thứ còn lại trên slide chỉ để chứng minh câu đó.
- **Viết ngắn:** Dùng cụm từ ngắn, một bảng gọn hoặc một hình. Câu đầy đủ dành cho lời nói, không dành cho slide.
- **Hạn chế số đếm:** Không dựng slide quanh kiểu *"ba lý do"*, *"năm bước"*, và không đánh số các ý khi thứ tự không mang nghĩa. Con số chỉ xuất hiện khi là số đo có nguồn.
- **Hình rút gọn:** Sơ đồ trên slide là bản rút gọn của sơ đồ trong report, đọc được từ cuối phòng. Bản đầy đủ để ở phụ lục.
- **Có minh chứng:** Mỗi khẳng định đi kèm số đo, ảnh sản phẩm, link demo hoặc test report.
- **Thiết kế tổng thể, demo theo workflow:** Phần Design nói về toàn hệ thống. Chi tiết từng workflow chỉ xuất hiện khi demo.

---

## 2. Cấu Trúc Bốn Phần

| Phần | Trả lời câu hỏi | Slide | Thời lượng gợi ý |
| :--- | :--- | :---: | :--- |
| **Problem** | Tại sao làm, làm gì? | `01–06` | Khoảng một phần năm |
| **Design** | Hệ thống được xây thế nào? | `07–16` | Khoảng một phần ba |
| **Demo** | Từng workflow chạy thật ra sao? | `17–20` *(mở rộng `20b` nếu có 4 WF)* | Khoảng một phần ba, nhiều nhất |
| **Proof** | Chứng minh được gì? | `21–24` | Phần còn lại |

> **Khi thiếu thời gian:** gộp Context với Problem, gộp hai slide Database, đưa Sequence Diagram vào phụ lục và demo ít workflow hơn. **Không cắt phần demo để giữ slide thiết kế.**

---

## 3. Danh Mục Slide

Tên và thứ tự slide trùng với các dòng *"Dùng cho slide"* trong guideline của từng report. Mỗi slide trả lời một câu hỏi của hội đồng.

| Slide | Hội đồng muốn biết | Trên slide | Minh chứng, hình | Lấy từ |
| :--- | :--- | :--- | :--- | :--- |
| **01 Overview** | Đây là sản phẩm gì, cho ai, đã chạy được chưa? | Tên sản phẩm; một câu nêu giá trị; nhóm và người hướng dẫn | Ảnh hoặc GIF sản phẩm đang chạy | Report 1 mục 1, 4 |
| **02 Context** | Công việc hiện được thực hiện ra sao? | Quy trình hiện tại, người liên quan, công cụ đang dùng | Mô tả hoặc số liệu hiện trạng | Report 1 mục 3 |
| **03 Problem** | Vấn đề có thật không, gây hậu quả gì? | Vấn đề `PB-xx` với nguyên nhân và hậu quả đo được | Số liệu hoặc trích dẫn khảo sát, có nguồn | Report 1 mục 3 |
| **04 Proposed Solution** | Giải pháp có trúng vấn đề không, phạm vi tới đâu? | Vấn đề → giải pháp → giá trị; phần trong và ngoài phạm vi | Bảng ánh xạ vấn đề với giải pháp | Report 1 mục 4, 5 |
| **05 Main Actors** | Ai dùng hệ thống, mỗi vai trò được làm gì? | Actor, họ là ai, quyền chính | Khớp phân quyền thật và context diagram | Report 3 mục 2 |
| **06 Main Features** | Hệ thống làm được gì, workflow nào quan trọng? | Các workflow lõi `WF-xx`: actor, trigger, kết quả | Chính là các workflow sẽ demo | Report 1 mục 5 |
| **07 Business Flow** | Nghiệp vụ vận hành thế nào, ai làm gì? | Luồng rút gọn qua các actor; mã BR tại điểm rẽ | Activity diagram, bản rút gọn | Report 3 mục 4.1 |
| **08 State Machine** | Thực thể chính đi qua trạng thái nào, chuyển nào bị cấm? | Trạng thái, event, guard có mã BR | State machine diagram | Report 3 mục 4.4 |
| **09 System Architecture** | Hệ thống gồm khối nào, chạy ở đâu, vì sao? | Các component và giao thức; nơi triển khai; một quyết định kiến trúc và đánh đổi của nó | Component diagram, deployment diagram, ADR | Report 4 mục 1.1–1.3 |
| **10 Technology Stack** | Dùng công nghệ nào, mỗi thứ để làm gì? | Công nghệ theo nhóm, mỗi công nghệ một vai trò | Khớp mã nguồn và môi trường thật | Report 4 mục 1.4 |
| **11 UI/UX Design** | Giao diện được tổ chức thế nào? | Điều hướng theo vai trò; màn hình tiêu biểu; trạng thái empty, loading, error | Screen flow, Figma | Report 3 mục 5; Report 4 mục 3.5 |
| **12 Sequence Diagram** *(tùy chọn)* | Bên trong hệ thống diễn ra những gì? | Một tương tác tiêu biểu, có nhánh lỗi theo BR | Sequence diagram | Report 4 mục 3.2 |
| **13 Class Design** | Business rule nằm ở class nào? | Class lõi và nơi đặt từng BR | Class diagram, tên khớp mã nguồn | Report 4 mục 3.1 |
| **14 Database Design – Conceptual** *(tùy chọn)* | Dữ liệu nghiệp vụ gồm thực thể nào? | Thực thể và quan hệ, đọc được thành câu | ERD mức khái niệm | Report 4 mục 2.1 |
| **15 Database Design – Logical** | Dữ liệu được hiện thực và bảo vệ ra sao? | Một bảng tiêu biểu: cột, kiểu, ràng buộc | File migration hoặc schema thật | Report 4 mục 2.2–2.3 |
| **16 Traceability** | Các bản thiết kế có khớp nhau không? | Yêu cầu → màn hình → class → bảng → test | Ma trận truy vết | Report 4 mục 4; Report 5 mục 7 |
| **17 Demo Plan** | Sắp xem workflow nào, theo thứ tự nào? | Câu chuyện nối các workflow; dữ liệu và tài khoản demo | Seed data, script reset, video dự phòng | Report 6 mục 2.3 |
| **18–20 Demo WF-xx** | Workflow có chạy thật, đúng nghiệp vụ, xử lý lỗi đúng không? | Trigger → các bước → kết quả; trạng thái trước và sau; một ngoại lệ | Chạy trực tiếp; mã bản ghi, trạng thái mới, test case liên quan | Kịch bản demo (sheet Demo Scenarios) |
| **21 Testing** | Làm sao biết hệ thống chạy đúng? | Kết quả theo test level; lần chạy; defect còn mở và lý do | Bảng ngưỡng, test report, link CI | Report 5 mục 3–4; trang Testing |
| **22 Achievements** | Đã đạt được gì so với cam kết? | Mục tiêu `OBJ-xx`, kết quả đo, minh chứng | Số đo có nguồn; link repo và bản chạy | Report 7 mục VIII.1 |
| **23 Limitations & Next Steps** | Sản phẩm chưa làm được gì, ảnh hưởng thế nào? | Giới hạn, tác động, bước tiếp theo | Nối với kết quả test và mục tiêu | Report 7 mục VIII.2 |
| **24 Conclusion** | Nên nhớ điều gì sau buổi bảo vệ? | Vấn đề đã giải quyết; sản phẩm chạy được; kết quả đã kiểm chứng | Link demo, repo, Figma | — |
| **25 Appendix** *(không chiếu)* | Khi bị hỏi sâu, có sẵn minh chứng không? | Slide dự phòng, mỗi slide cho một câu hỏi dự kiến | Sơ đồ đầy đủ, test case, schema, video dự phòng | Report 3–5 |

---

## 4. Khi Đề Tài Có Phần Nghiên Cứu (Research Component)

Đề tài có **Research Component Report** thêm một nhóm slide Research, đặt sau slide `16 Traceability` và trước phần Demo; thời lượng lấy từ phần Design. Kết quả nghiên cứu xuất hiện lại ở slide `21–23`, và phần demo có bước dùng module được nghiên cứu. **Đề tài không có phần nghiên cứu thì bỏ nhóm slide này.**

| Slide | Hội đồng muốn biết | Trên slide | Minh chứng, hình | Lấy từ |
| :--- | :--- | :--- | :--- | :--- |
| **R1 Research Question** | Câu hỏi kỹ thuật nào cần bằng chứng, và nó ảnh hưởng gì tới sản phẩm? | Câu hỏi `RQ-n`: các phương án được so sánh, metric, bối cảnh; module liên quan | Ngưỡng chấp nhận ở NFR hoặc `AI-xx` của Report 3 | Research Component Report phần 1 |
| **R2 Prior Work & Gap** | Đã có những cách làm nào, vì sao chưa đủ cho bài toán này? | Các phương án đã có, điểm mạnh và hạn chế với bài toán của đề tài | Bảng so sánh có nguồn | Phần 3 |
| **R3 Evaluation Design** | So sánh cái gì với cái gì, đo bằng gì? | Dữ liệu, cách chia tập, baseline, metric, tiêu chí chọn chốt trước khi chạy | Flowchart thiết kế đánh giá, bản rút gọn | Phần 4 |
| **R4 Results** | Kết quả so với baseline ra sao? | Bảng kết quả của các phương án và phương án được chọn; nêu cả kết quả không tốt | File kết quả gốc; thực nghiệm chạy lại được bằng một lệnh | Phần 5 |
| **R5 Research in the Product** | Kết quả nghiên cứu nằm ở đâu trong sản phẩm? | Module dùng phương án được chọn; quyết định kiến trúc; test giữ kết quả; giới hạn | ADR, test case, bước demo có module này | Phần 6; Report 4 mục 1.3 |

Mỗi câu hỏi nghiên cứu đi hết một chuỗi: câu hỏi, phương án, metric, kết quả so với baseline, vị trí trong sản phẩm. Slide Research trả lời *"đóng góp là gì, đo bằng gì, so với cái gì"*, không liệt kê tính năng.

---

## 5. Quy Tắc Demo

- Chạy trực tiếp trên bản đã triển khai; video chỉ là phương án dự phòng.
- Các workflow nối thành một câu chuyện: kết quả của workflow trước là đầu vào của workflow sau.
- Mỗi workflow đi luồng chính, rồi cố ý làm sai một lần để thấy hệ thống xử lý ngoại lệ.
- Dữ liệu mẫu nạp bằng script và reset được; mỗi vai trò có một tài khoản demo.
- Người sở hữu workflow là người demo workflow đó; người thao tác khác người thuyết minh.
- Mỗi slide demo ghi minh chứng: mã bản ghi, trạng thái mới, test case liên quan.

---

## 6. Checklist Trước Buổi Bảo Vệ

- [ ] Mỗi slide có tiêu đề là một câu kết luận và chỉ mang một ý.
- [ ] Vấn đề có số liệu và nguồn; mỗi vấn đề có giải pháp tương ứng.
- [ ] Luồng nghiệp vụ, state machine, giao diện, class và cơ sở dữ liệu trên slide khớp nhau và khớp mã nguồn.
- [ ] Mỗi yêu cầu chính nối được tới màn hình, class, bảng và test.
- [ ] Các workflow demo có trigger, kết quả và một nhánh ngoại lệ; đã chạy thử trên bản triển khai.
- [ ] Seed data, tài khoản theo vai trò, script reset và video dự phòng đã sẵn sàng.
- [ ] Số liệu kiểm thử trên slide khớp Report 5 và workbook Test Cases.
- [ ] Kết quả và giới hạn được phát biểu có số đo và minh chứng.
- [ ] Slide phụ lục có người phụ trách và mở được ngay khi bị hỏi.
