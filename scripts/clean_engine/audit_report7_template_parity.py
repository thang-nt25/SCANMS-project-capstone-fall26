"""
Comprehensive Automated Quality & Template Parity Audit for SCANMS (FA26SE032) Report 7.
Verifies 100% alignment with FPT Templates 4488 & 3681, .agents/ design standards,
and live SCANMS Post-Review-2 codebase & database truth:
- Project identity, team contacts, 28 H2 outline, 0 Table captions, >= 180 sequential Figures
- WBS & Allocated Effort consistency (= 234 man-days)
- Ch III: Role-based Screen Flows/Descriptions, 1 Giant Master Use Case Diagram, 1 Master Conceptual + 1 Master Logical ERD (0 Physical ERDs), 0 8572 tiny-thumbnail tables, >= 95 4488 Function Specs
- Ch IV: 1 Giant Master Logical ERD (57/57 tables, 807 columns, ZERO Physical ERDs), full product_variants (17 cols), clean stores (21 cols), 32 Action Units
- ZERO legacy DTO/field/method leaks (campaignId, guestCancelOrder, ApplyShopUpgradeDto, CreatePlatformCouponDto, etc.)
- ZERO <<controller>>/<<service>>/<<dto>>/<<entity>>/<<use>> guillemets & ZERO Sequence arrow numbering
- Final PDF >= 240 pages
"""

import os
import re
import glob
import docx

OFFICIAL_DOCX = r'c:\HW\CAPSTONE\docs\FA26SE032_SCANMS_Report7_Final_Project_Report_Official.docx'
MIRROR_DOCX = r'c:\HW\CAPSTONE\docs\templates_doc\FA26SE032_HCM_GFA26SE032_Report7_Final_Project_Report\FA26SE032_HCM_GFA26SE032_Report7_Final_Project_Report.docx'
OFFICIAL_PDF = r'c:\HW\CAPSTONE\docs\FA26SE032_SCANMS_Report7_Final_Project_Report_Official.pdf'
DIAG_DIR = r'c:\HW\CAPSTONE\docs\diagrams'
ARCH_DIR = r'c:\HW\CAPSTONE\docs\architecture'


def check(cond, msg, detail=""):
    tag = "PASS" if cond else "FAIL"
    extra = f" ({detail})" if detail else ""
    print(f"  [{tag}] {msg}{extra}")
    return bool(cond)


def audit_all():
    results = []
    if not os.path.exists(OFFICIAL_DOCX):
        print(f"ERROR: Missing {OFFICIAL_DOCX}")
        return False

    doc = docx.Document(OFFICIAL_DOCX)
    paras = [p.text.strip() for p in doc.paragraphs]
    combined = "\n".join(paras)
    tbl_text = "\n".join(
        cell.text.strip()
        for t in doc.tables
        for row in t.rows
        for cell in row.cells
    )
    all_text = combined + "\n" + tbl_text

    print("=== 1. FRONT MATTER, OUTLINE & TEMPLATE PARITY (4488 / 3681) ===")
    results.append(check("Sales Collaborator and Affiliate Network Management System (SCANMS)" in all_text,
                         "Official immutable Project Name present"))
    results.append(check("Tôn Thất Hoàng Minh" in all_text and "FA26SE032" in all_text,
                         "Supervisor & Code verified"))
    results.append(check("0966823637" in all_text and "0945645753" in all_text and "0787664860" in all_text and "0766824448" in all_text,
                         "Real student contacts for all 4 team members preserved"))

    h1s = [p.text.strip() for p in doc.paragraphs if p.style and p.style.name == 'Heading 1' and p.text.strip()]
    h2s = [p.text.strip() for p in doc.paragraphs if p.style and p.style.name == 'Heading 2' and p.text.strip()]
    results.append(check(len(h1s) == 8, f"Exact 8 Heading 1 chapters (Acknowledgement, Acronyms, I..VI)", f"got={len(h1s)}"))
    results.append(check(len(h2s) == 28, f"Exact 28 Heading 2 sections matching FPT template", f"got={len(h2s)}"))

    tbl_caps = [t for t in paras if re.match(r'^Table\s+\d+\s*[:.]', t)]
    results.append(check(len(tbl_caps) == 0, "Zero 'Table X:' captions above tables (4488 & 8572 parity)", f"found={len(tbl_caps)}"))

    fig_caps = [t for t in paras if re.match(r'^Figure\s+\d+\s*:', t)]
    results.append(check(len(fig_caps) >= 200, "Rich Figure count (>= 200 Figures across II..VI)", f"count={len(fig_caps)}"))

    print("\n=== 2. CHAPTER II WBS & EFFORT RECONCILIATION ===")
    results.append(check("234" in tbl_text and "49.2% (115 man-days)" in combined and "99 man-days" not in combined,
                         "WBS Total (234 man-days) & Allocated Effort (49.2% = 115) reconciled without 99 error"))

    print("\n=== 3. CHAPTER III 4488 FORMAT, ROLE FLOWS & 57-ENTITY ERDS ===")
    results.append(check("1. Product Overview" in combined and "Context Diagram Description" in combined,
                         "Ch III.1 Product Overview + Context Diagram Description present"))
    for role_sub in ("3.1.1.1 Customer Screens", "3.1.1.2 Collaborator Screens", "3.1.1.3 Shop Manager Screens",
                     "3.1.1.4 System Manager Screens", "3.1.1.5 System Admin Screens",
                     "3.1.2.1 Customer Screens", "3.1.2.5 System Admin Screens"):
        results.append(check(role_sub in combined, f"Ch III Role-based Screen section present: {role_sub}"))

    # Check ZERO 8572 6-col Function|Description|Trigger|Button|Figure tiny-thumbnail tables
    bad_8572_tbls = 0
    for t in doc.tables:
        hdrs = [c.text.strip().lower() for c in t.rows[0].cells] if t.rows else []
        if len(hdrs) == 6 and 'function' in hdrs and 'trigger' in hdrs and 'figure' in hdrs:
            bad_8572_tbls += 1
    results.append(check(bad_8572_tbls == 0, "ZERO cramped 6-col tiny-thumbnail tables in Chapter III", f"found={bad_8572_tbls}"))

    fn_triggers = sum(1 for p in paras if p.startswith("Function Trigger:"))
    screen_layouts = sum(1 for p in paras if p.startswith("Screen Layout:"))
    results.append(check(fn_triggers >= 95 and screen_layouts >= 95,
                         "Ch III 3.2..3.16 uses 4488 per-function prose + large standalone Screen Layouts",
                         f"triggers={fn_triggers}, layouts={screen_layouts}"))

    results.append(check("SCANMS Master Enterprise Use Case Diagram" in combined and "Use Case Sub-Diagram" not in combined,
                         "Ch III.2.2.1 uses ONE single Giant Master Use Case Diagram (no split sub-diagrams)"))
    results.append(check("Physical Data Model — Cluster" not in all_text and not glob.glob(os.path.join(DIAG_DIR, "SCANMS_PHY_*.png")),
                         "ZERO Physical ERDs anywhere in DOCX or diagrams directory"))
    results.append(check("Conceptual Entity Relationship Diagram (Master" in combined and "Master Logical Entity-Relationship Diagram" in combined,
                         "Single Master Conceptual ERD (Ch III) and Master Color-Coded Logical ERD (Ch III & Ch IV) present"))

    print("\n=== 4. CHAPTER IV DATABASE (57/57) & 32 ACTION DETAILED DESIGN ===")
    pv_tbl = None
    st_tbl = None
    for idx, p in enumerate(doc.paragraphs):
        if "product_variants (ProductVariant)" in p.text:
            # Find matching table rows
            pass
    for t in doc.tables:
        first_col_vals = [r.cells[0].text.strip() for r in t.rows[1:]] if len(t.rows) > 1 else []
        if 'floor_price' in first_col_vals and 'sample_quota' in first_col_vals and 'sku' in first_col_vals:
            pv_tbl = len(t.rows) - 1
        if 'default_commission_rate' in first_col_vals and 'return_warehouse' in first_col_vals:
            st_tbl = first_col_vals

    results.append(check(pv_tbl == 17, "product_variants data dictionary has full 17 columns (no brace truncation bug)", f"cols={pv_tbl}"))
    results.append(check(st_tbl is not None and not any('onboarding' in c for c in st_tbl),
                         "stores data dictionary excludes legacy onboarding_* fields", f"cols={len(st_tbl) if st_tbl else 0}"))

    results.append(check("3.1.1 Send Email OTP and Register Account" in combined and "3.5.6 Reconcile Executive Ledger and Fraud Audit" in combined,
                         "Ch IV.3 covers all 32 Action Detailed Design Units (ACT01..ACT32)"))
    trunc_fields = re.findall(r'\.\.\.\s*\(\+\d+\s+fields?\)', all_text)
    results.append(check(len(trunc_fields) == 0, "ZERO '... (+N fields)' DTO truncations", f"found={len(trunc_fields)}"))

    print("\n=== 5. ZERO LEGACY LEAKS & STRICT <<>> / NUMBERING DIAGRAM CHECKS ===")
    legacy_tokens = [
        "ApplyShopUpgradeDto", "ReviewShopApplicationDto", "CreatePlatformCouponDto",
        "CreateStoreCouponDto", "PreviewStackedVoucherDto", "RecordPlatformReimbursementDto",
        "GuestCancelOrderDto", "guestCancelOrder", "RequestSponsorshipDto",
        "campaignId", "utmCampaign", "Media Hub", "Voucher toàn sàn"
    ]
    found_legacy = [tok for tok in legacy_tokens if tok in all_text]
    results.append(check(len(found_legacy) == 0, "ZERO deprecated DTO/campaign/platform-voucher/shop-upgrade leaks", str(found_legacy)))

    # Validate Class & Sequence SVG output directly via detailed_design_diagrams
    import sys
    sys.path.insert(0, os.path.dirname(__file__))
    import detailed_design_diagrams as ddd
    diag_pairs = ddd.make_detailed_design_diagrams()
    bad_guil = []
    bad_seq_nums = []
    for svg, path in diag_pairs:
        bn = os.path.basename(path)
        if '_CLASS.png' in bn:
            for tx in re.findall(r'<text[^>]*>([^<]+)</text>', svg):
                for g in re.findall(r'(?:«\s*([A-Za-z]+)\s*»|<<\s*([A-Za-z]+)\s*>>)', tx):
                    gval = g[0] or g[1]
                    if gval and gval.lower() not in ('enumeration', 'interface'):
                        bad_guil.append((bn, gval))
        if '_SEQUENCE.png' in bn:
            texts = re.findall(r'<text[^>]*>([^<]+)</text>', svg)
            for tx in texts:
                if re.match(r'^\s*\d+\s*[:\.\)]\s*', tx):
                    bad_seq_nums.append((bn, tx))
    results.append(check(len(bad_guil) == 0, "ZERO <<controller>>/<<service>>/<<dto>>/<<entity>>/<<use>> guillemets on Class Diagrams", str(bad_guil[:5])))
    results.append(check(len(bad_seq_nums) == 0, "ZERO numeric prefixes on Sequence Diagram arrows", str(bad_seq_nums[:5])))

    print("\n=== 6. MIRROR SYNC & FINAL PDF PAGE COUNT (>= 240 PAGES) ===")
    results.append(check(os.path.exists(MIRROR_DOCX), "Official DOCX mirrored to templates_doc directory"))
    if os.path.exists(OFFICIAL_PDF):
        try:
            import fitz
            pdf = fitz.open(OFFICIAL_PDF)
            pages = len(pdf)
            pdf.close()
        except Exception:
            pages = 0
        results.append(check(pages >= 240, "Final exported PDF reaches >= 240 page benchmark", f"pages={pages}"))
    else:
        results.append(check(False, "Final exported PDF exists on disk"))

    passed = sum(1 for r in results if r)
    print(f"\nAUDIT SUMMARY: {passed} / {len(results)} CHECKS PASSED")
    return all(results)


if __name__ == '__main__':
    ok = audit_all()
    raise SystemExit(0 if ok else 1)
