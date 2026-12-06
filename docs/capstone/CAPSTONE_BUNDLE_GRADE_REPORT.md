# FA26SE032 (SCANMS) — Full Capstone Deliverables Grade Report

- **Bundle Directory:** `C:\HW\CAPSTONE\docs\capstone\capstone\FA26SE032_Ho_So_Bao_Ve`
- **Evaluated At:** 2026-12-01 00:49:41
- **Files Graded:** 11 deliverables *(excluding Report 7 which scored 92.00/100 in `REPORT7_GRADE_AND_AUDIT.md`)*
- **Bundle Average Score:** **83.23 / 100.00**

## Summary Table

| Deliverable | Type | Guideline | Score | Status | Key Metrics |
| :--- | :--- | :--- | :---: | :---: | :--- |
| `FA26SE032_Report1_Project_Introduction.docx` | Report 1 (DOCX) | SEP490_Report1_Guideline | **87.00** | `PASS` | words=1215, tables=9, sections=6/8 |
| `FA26SE032_Report2_Project_Management_Plan.docx` | Report 2 (DOCX) | SEP490_Report2_Guideline | **72.00** | `WARN` | words=1164, tables=9, sections=4/9 |
| `FA26SE032_Report3_Software_Requirement_Specification.docx` | Report 3 (DOCX) | SEP490_Report3_Guideline | **82.00** | `WARN` | words=3483, tables=13, UCs=54, BRs=11 |
| `FA26SE032_Report4_Software_Design_Document.docx` | Report 4 (DOCX) | SEP490_Report4_Guideline + Prisma | **66.00** | `FAIL` | words=3034, active_models_ok=56/57, active_enums_ok=1/32 |
| `FA26SE032_Report5_Test_Documentation.docx` | Report 5 (DOCX) | SEP490_Report5_Guideline | **69.50** | `FAIL` | words=2554, tables=12, TC_refs=0 |
| `FA26SE032_Report6_Software_User_Guides.docx` | Report 6 (DOCX) | SEP490_Report6_Guideline | **69.50** | `FAIL` | words=1186, tables=7, sections=4/8 |
| `FA26SE032_Research_Component_Pilot.docx` | Research (DOCX) | SEP490_Research_Guideline | **100.00** | `PASS` | words=984, sections=6/6, raw_results=True |
| `FA26SE032_SCANMS_Defense_Slides.pptx` | Slides (PPTX + PDF) | SEP490_Presentation_Guideline | **96.50** | `PASS` | slides=25, pdf_pages=25, topics=9/10 |
| `FA26SE032_SCANMS_Test_Case.xlsx` | Test Cases (XLSX) | SEP490_Report5_Guideline (Workbook) | **85.00** | `PASS` | sheets=12, rows=389, IDs=170, status={'PASSED': 134, 'FAILED': 18, 'PENDING': 381} |
| `FA26SE032_SCANMS_Unit_Case.xlsx` | Unit Cases (XLSX) | SEP490_Report5_Guideline (Workbook) | **90.00** | `PASS` | sheets=39, rows=1312, IDs=216, status={'PASSED': 36, 'FAILED': 36} |
| `FA26SE032_SCANMS_SALES_COLLABORATOR_AFFILIATE_NETWORK_MANAGEMENT_ASS_MINHTTH5_real.docx` | Assessment / Extra (DOCX) | Project Identity & Cleanliness | **98.00** | `PASS` | words=1689, tables=3 |

## Detailed Findings per File

### [PASS] `FA26SE032_Report1_Project_Introduction.docx` — **87.00 / 100**
- Missing 'Record of Changes' table (required for standalone Report 1-6).
- Missing/renamed R1 headings: ['Existing Systems', 'Product Vision']

### [WARN] `FA26SE032_Report2_Project_Management_Plan.docx` — **72.00 / 100**
- Missing 'Record of Changes' table (required for standalone Report 1-6).
- Missing/renamed R2 headings: ['Management Approach', 'Quality Management', 'Responsibility Assignments', 'Communications', 'Configuration Management']

### [WARN] `FA26SE032_Report3_Software_Requirement_Specification.docx` — **82.00 / 100**
- Missing 'Record of Changes' table (required for standalone Report 1-6).
- Missing/renamed R3 headings: ['Product Overview', 'Non-Functional Requirements', 'Application Messages']

### [FAIL] `FA26SE032_Report4_Software_Design_Document.docx` — **66.00 / 100**
- Missing 'Record of Changes' table (required for standalone Report 1-6).
- Missing/renamed R4 headings: ['Database Design / ERD', 'Data Dictionary', 'Class Diagram', 'Sequence Diagram']
- Missing 1/57 active Prisma models in R4: ['Campaign']
- Missing 31/32 active Prisma enums in R4: ['KycStatus', 'ProductModerationStatus', 'SocialPlatform', 'SampleRequestStatus', 'AttributionMethod', 'AccessMethod', 'OrderStatus', 'ReturnRequestStatus', 'ReturnShipmentDirection', 'ReturnResolution']

### [FAIL] `FA26SE032_Report5_Test_Documentation.docx` — **69.50 / 100**
- Missing 'Record of Changes' table (required for standalone Report 1-6).
- Missing/renamed R5 headings: ['Scope of Testing', 'Test Strategy', 'Test Plan', 'Unit Test Summary']
- Few TC-xx identifiers referenced in R5 text (0).

### [FAIL] `FA26SE032_Report6_Software_User_Guides.docx` — **69.50 / 100**
- Missing 'Record of Changes' table (required for standalone Report 1-6).
- Missing/renamed R6 headings: ['User Manual', 'Customer Manual', 'Shop Manager Manual', 'Mobile Manual']
- Missing demo account credentials in Installation/Demo section.

### [PASS] `FA26SE032_Research_Component_Pilot.docx` — **100.00 / 100**
- No issues detected.

### [PASS] `FA26SE032_SCANMS_Defense_Slides.pptx` — **96.50 / 100**
- Missing slide topics per guideline: ['Research (R1-R5)']

### [PASS] `FA26SE032_SCANMS_Test_Case.xlsx` — **85.00 / 100**
- Workbook has 18 FAIL/FAILED cases.
- Workbook has 381 PENDING cases.

### [PASS] `FA26SE032_SCANMS_Unit_Case.xlsx` — **90.00 / 100**
- Workbook has 36 FAIL/FAILED cases.

### [PASS] `FA26SE032_SCANMS_SALES_COLLABORATOR_AFFILIATE_NETWORK_MANAGEMENT_ASS_MINHTTH5_real.docx` — **98.00 / 100**
- Non-exclusion mention of eliminated feature 'Media Hub' (1 hits).
