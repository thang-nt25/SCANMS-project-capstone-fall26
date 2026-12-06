# SEP490 Report 7 — Automated Grade & Codebase Verification Report

- **Target DOCX:** `C:\HW\CAPSTONE\docs\capstone\capstone\FA26SE032_Ho_So_Bao_Ve\FA26SE032_SCANMS_Report7_Final_Project_Report_Official.docx`
- **Target PDF:** `C:\HW\CAPSTONE\docs\capstone\capstone\FA26SE032_Ho_So_Bao_Ve\FA26SE032_SCANMS_Report7_Final_Project_Report_Official.pdf`
- **Evaluated At:** 2026-12-04 23:33:22
- **Total Score:** **89.00 / 100.00** (89.0%) — **B+ (Good)**

## Score Breakdown

| Category | Criterion | Score | Max | Status | Summary |
| :--- | :--- | :---: | :---: | :---: | :--- |
| 1. Guideline Structure & Format | Mandatory Report 7 sections & chapter order (Abstract, I–VIII, References) | **10.00** | 10 | `PASS` | Found 10/10 mandatory sections; H1 count=11; In order=True |
| 1. Guideline Structure & Format | Abstract quality (4 elements, ~half page, no citations, has numbers) | **5.00** | 5 | `PASS` | Word count=166, has_numbers=True, has_citation=False |
| 1. Guideline Structure & Format | Template cleanliness (no <<Sample>>, no blue guide text, no broken xrefs, no leftover Record of Changes) | **8.00** | 8 | `PASS` | markers=0, broken_xrefs=0, blue_text=0, leftover_RoC=0 |
| 1. Guideline Structure & Format | Figure & Table numbering continuity (no duplicates) | **7.00** | 7 | `PASS` | Figures=286 (dups=0), Tables=5 (dups=0) |
| 2. Cross-Chapter Consistency | Identifier series (OBJ, WF, BR, UC, FR, NFR, UI, ADR, TC) & Traceability Matrix | **6.00** | 15 | `FAIL` | IDs: OBJ=4, WF=4, BR=12, UC=43, FR=1, NFR=2, UI=0, ADR=0, TC=12; Traceability=False |
| 2. Cross-Chapter Consistency | PDF & DOCX export parity & freshness | **10.00** | 10 | `PASS` | PDF pages=380, mtime_diff(docx-pdf)=-0.01h |
| 3. Codebase Ground Truth | Database Schema parity (Active Prisma models & enums vs SDD Data Dictionary) | **15.00** | 15 | `PASS` | Active scope: 57 models (ignored 13 legacy), 32 enums (ignored 8 legacy). Missing in doc: 0 models, 0 enums. |
| 3. Codebase Ground Truth | Codebase stack, 5 roles, team ownership & Git HEAD sync | **15.00** | 15 | `PASS` | BE TS files=620, FE pages=88, Mobile TSX=575, Git HEAD=2205f39a (in doc=True) |
| 3. Codebase Ground Truth | SCANMS Post-Review 2 Governance (no eliminated features, 4 WFs, 2-stage 10%+Tier / <=16% / <=25%, 10% PIT) | **13.00** | 15 | `PASS` | Invariants OK=5/5; Eliminated-term hits=1 |

## Detailed Findings & Action Items

### [FAIL] Identifier series (OBJ, WF, BR, UC, FR, NFR, UI, ADR, TC) & Traceability Matrix
- Missing identifier series: UI, ADR
- Traceability matrix table (BR -> UC -> FR -> UI -> Class/Service -> Entity -> TC) not clearly detected.
- Objectives appearing only once (not cross-referenced in VIII.1): ['OBJ-01', 'OBJ-02', 'OBJ-03', 'OBJ-04']

### [PASS] SCANMS Post-Review 2 Governance (no eliminated features, 4 WFs, 2-stage 10%+Tier / <=16% / <=25%, 10% PIT)
- Potential references to eliminated features (verify if only in Exclusions): ['Voucher sàn / Platform Voucher (2 hits)']
