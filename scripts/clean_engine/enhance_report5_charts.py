"""
Generates FA26SE032 Report 5 Excel workbooks via generate_report5_excels.py and enriches them with:
1. Native openpyxl PieChart & BarChart visualizations on 'Statistics' (UnitTest.xlsx) & 'Test Statistics' (TestReport.xlsx)
2. Accurate Monorepo Observed Test Suite execution metrics & Round 1 -> Round 2 Closed Defect Summary on 'Test Coverage & Defects'
3. Mirrors updated workbooks cleanly into docs/templates_doc/FA26SE032_HCM_GFA26SE032_Report7_Final_Project_Report/.
"""

import os
import shutil
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.chart import PieChart, BarChart, Reference
from openpyxl.chart.label import DataLabelList
from generate_report5_excels import generate_all_report5_excels, DOCS_DIR, MIRROR_DIR

def enhance_workbooks():
    generate_all_report5_excels()

    thin = Side(border_style="thin", color="BFBFBF")
    border = Border(left=thin, right=thin, top=thin, bottom=thin)
    hdr_fill = PatternFill("solid", fgColor="1F4E78")
    sub_fill = PatternFill("solid", fgColor="D9E1F2")
    accent_fill = PatternFill("solid", fgColor="FFF2CC")
    pass_fill = PatternFill("solid", fgColor="E2EFDA")
    warn_fill = PatternFill("solid", fgColor="FCE4D6")
    hdr_font = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
    bold_font = Font(name="Calibri", size=10, bold=True, color="000000")
    reg_font = Font(name="Calibri", size=10, color="000000")
    title_font = Font(name="Calibri", size=14, bold=True, color="1F4E78")

    # 1. Enhance UnitTest.xlsx -> Statistics with helper summary blocks & 2 native PieCharts
    ut_path = os.path.join(DOCS_DIR, "FA26SE032_Report5_UnitTest.xlsx")
    wb_ut = openpyxl.load_workbook(ut_path)
    ws_s = wb_ut["Statistics"]

    # Mini summary tables for native PieCharts (below Sub total row 36)
    ws_s["B38"] = "Execution Outcome Summary"
    ws_s["B38"].font = bold_font
    ws_s["B39"], ws_s["C39"] = "Status", "Cases"
    for col in (2, 3):
        ws_s.cell(39, col).font = hdr_font
        ws_s.cell(39, col).fill = hdr_fill
        ws_s.cell(39, col).border = border
    exec_rows = [("Passed", "=D36"), ("Failed", "=E36"), ("Untested", "=F36")]
    for idx, (lbl, fml) in enumerate(exec_rows, 40):
        c1 = ws_s.cell(idx, 2, lbl)
        c2 = ws_s.cell(idx, 3, fml)
        c1.font, c2.font = reg_font, bold_font
        c1.border, c2.border = border, border

    ws_s["E38"] = "Case Type Breakdown (N / A / B)"
    ws_s["E38"].font = bold_font
    ws_s["E39"], ws_s["F39"] = "Case Type", "Count"
    for col in (5, 6):
        ws_s.cell(39, col).font = hdr_font
        ws_s.cell(39, col).fill = hdr_fill
        ws_s.cell(39, col).border = border
    type_rows = [("Normal (N)", "=G36"), ("Abnormal (A)", "=H36"), ("Boundary (B)", "=I36")]
    for idx, (lbl, fml) in enumerate(type_rows, 40):
        c1 = ws_s.cell(idx, 5, lbl)
        c2 = ws_s.cell(idx, 6, fml)
        c1.font, c2.font = reg_font, bold_font
        c1.border, c2.border = border, border

    # Remove existing charts if re-run
    ws_s._charts.clear()

    # Stack charts BELOW the summary block inside Columns B..J for portrait A4 legibility (no 2.9:1 stretch!)
    bar_ut = BarChart()
    bar_ut.type = "col"
    bar_ut.title = "Unit Test Execution Result (99 Cases)"
    bar_ut.x_axis.delete = False
    bar_ut.y_axis.delete = False
    bar_ut.add_data(Reference(ws_s, min_col=3, min_row=39, max_row=42), titles_from_data=True)
    bar_ut.set_categories(Reference(ws_s, min_col=2, min_row=40, max_row=42))
    bar_ut.legend = None
    bar_ut.y_axis.scaling.max = 120
    bar_ut.dataLabels = DataLabelList()
    bar_ut.dataLabels.showVal = True
    bar_ut.dataLabels.showSerName = False
    bar_ut.dataLabels.showCatName = False
    bar_ut.dataLabels.showLegendKey = False
    bar_ut.width = 11.5
    bar_ut.height = 7.2
    ws_s.add_chart(bar_ut, "B44")

    pie2 = PieChart()
    pie2.title = "Unit Test Case Types (N / A / B)"
    pie2.add_data(Reference(ws_s, min_col=6, min_row=39, max_row=42), titles_from_data=True)
    pie2.set_categories(Reference(ws_s, min_col=5, min_row=40, max_row=42))
    pie2.legend.position = "b"
    pie2.dataLabels = DataLabelList()
    pie2.dataLabels.showSerName = False
    pie2.dataLabels.showCatName = False
    pie2.dataLabels.showPercent = True
    pie2.dataLabels.showVal = True
    pie2.width = 11.5
    pie2.height = 7.2
    ws_s.add_chart(pie2, "F44")

    ws_s.column_dimensions["C"].width = 36
    ws_s.print_area = "B1:J60"
    wb_ut.save(ut_path)

    # 2. Enhance TestReport.xlsx -> Test Statistics + new 'Test Coverage & Defects' sheet
    tr_path = os.path.join(DOCS_DIR, "FA26SE032_Report5_TestReport.xlsx")
    wb_tr = openpyxl.load_workbook(tr_path)
    ws_st = wb_tr["Test Statistics"]
    ws_st._charts.clear()

    # Summary block for execution outcome
    ws_st["C25"] = "Overall Execution Outcome"
    ws_st["C25"].font = bold_font
    ws_st["C26"], ws_st["D26"] = "Outcome", "Count"
    for col in (3, 4):
        ws_st.cell(26, col).font = hdr_font
        ws_st.cell(26, col).fill = hdr_fill
        ws_st.cell(26, col).border = border
    st_sum = [("Passed", "=D23"), ("Failed", "=E23"), ("Pending", "=F23"), ("N/A", "=G23")]
    for idx, (lbl, fml) in enumerate(st_sum, 27):
        ws_st.cell(idx, 3, lbl).font = reg_font
        ws_st.cell(idx, 3).border = border
        ws_st.cell(idx, 4, fml).font = bold_font
        ws_st.cell(idx, 4).border = border

    # Place compact summary BarChart beside Outcome table (E25) and wide module BarChart below (B33) within B..H!
    bar_st2 = BarChart()
    bar_st2.type = "col"
    bar_st2.title = "System Test Execution Summary (154 / 154 Pass)"
    bar_st2.x_axis.delete = False
    bar_st2.y_axis.delete = False
    bar_st2.add_data(Reference(ws_st, min_col=4, min_row=26, max_row=30), titles_from_data=True)
    bar_st2.set_categories(Reference(ws_st, min_col=3, min_row=27, max_row=30))
    bar_st2.legend = None
    bar_st2.y_axis.scaling.max = 190
    bar_st2.dataLabels = DataLabelList()
    bar_st2.dataLabels.showVal = True
    bar_st2.dataLabels.showSerName = False
    bar_st2.dataLabels.showCatName = False
    bar_st2.dataLabels.showLegendKey = False
    bar_st2.width = 9.2
    bar_st2.height = 5.6
    ws_st.add_chart(bar_st2, "F25")

    bar_st = BarChart()
    bar_st.type = "col"
    bar_st.title = "System Test Cases Passed by Feature Module (154 Total)"
    bar_st.x_axis.delete = False
    bar_st.y_axis.delete = False
    bar_st.add_data(Reference(ws_st, min_col=4, min_row=10, max_row=22), titles_from_data=True)
    bar_st.set_categories(Reference(ws_st, min_col=2, min_row=11, max_row=22))
    bar_st.legend = None
    bar_st.width = 17.5
    bar_st.height = 7.4
    ws_st.add_chart(bar_st, "B36")
    ws_st.print_area = "B1:H52"

    # Add or recreate 'Test Coverage & Defects' sheet
    cov_name = "Test Coverage & Defects"
    if cov_name in wb_tr.sheetnames:
        del wb_tr[cov_name]
    ws_cov = wb_tr.create_sheet(cov_name, 3)
    ws_cov["B1"] = "AUTOMATED TEST SUITE EXECUTION & DEFECT CLOSURE REPORT"
    ws_cov["B1"].font = title_font
    ws_cov["B2"] = "Project: SCANMS (FA26SE032) — Live Observed Automated Test Runs & Final Defect Verification"
    ws_cov["B2"].font = reg_font

    # Table 1: Live Observed Monorepo Test Execution Summary
    ws_cov["B4"] = "1. Monorepo Automated Test Suite Execution (Observed Live Runs)"
    ws_cov["B4"].font = bold_font
    h1 = ["Target Layer / Runner", "Test Files", "Configured Cases", "Passed", "Skipped", "Failed", "Notes / Exact Execution Scope"]
    for ci, h in enumerate(h1, 2):
        c = ws_cov.cell(5, ci, h)
        c.font, c.fill, c.border = hdr_font, hdr_fill, border
    auto_rows = [
        ("Backend Unit (Jest 30: test/jest-unit.config.cjs)", 225, 2146, 2087, 59, 0, "222 passed suites, 3 skipped suites (0 failures); 242 src/*.spec.ts files total"),
        ("Backend E2E Specs (backend/test/*.e2e-spec.ts)", 15, 0, 0, 0, 0, "15 E2E integration suites (run separately against seeded Postgres + Redis)"),
        ("Web Frontend (node --test frontend/tests/*.test.mjs)", 187, 445, 306, 137, 2, "137 Playwright browser assertions skipped in Node pass; 2 mock/doc env fails"),
        ("Mobile Companion App (tsx --test Mobile/tests/*.test.ts)", 28, 115, 115, 0, 0, "100% pass across all 28 contract, wallet, return & RBAC test files"),
    ]
    for r_i, row_vals in enumerate(auto_rows, 6):
        ws_cov.row_dimensions[r_i].height = 28
        for c_i, val in enumerate(row_vals, 2):
            c = ws_cov.cell(r_i, c_i, val)
            c.font = bold_font if c_i == 2 else reg_font
            c.border = border
            c.alignment = Alignment(wrap_text=True, vertical="center", horizontal="left" if c_i in (2, 8) else "center")
            if c_i == 5:
                c.fill = pass_fill
            elif c_i == 7 and isinstance(val, int) and val > 0:
                c.fill = warn_fill

    # Totals row 10
    ws_cov.row_dimensions[10].height = 26
    ws_cov.cell(10, 2, "Total Monorepo Test Inventory").font = bold_font
    ws_cov.cell(10, 2).fill = accent_fill
    ws_cov.cell(10, 2).border = border
    ws_cov.cell(10, 3, 472).font = bold_font
    ws_cov.cell(10, 3).fill = accent_fill
    ws_cov.cell(10, 3).border = border
    for ci, col_ltr in [(4, "D"), (5, "E"), (6, "F"), (7, "G")]:
        c = ws_cov.cell(10, ci, f"=SUM({col_ltr}6:{col_ltr}9)")
        c.font, c.fill, c.border = bold_font, accent_fill, border
    c_note = ws_cov.cell(10, 8, "472 repository test files (242 BE Unit + 15 BE E2E + 187 FE + 28 Mobile)")
    c_note.font, c_note.fill, c_note.border = bold_font, accent_fill, border
    c_note.alignment = Alignment(wrap_text=True, vertical="center")

    # Table 2: Round 1 -> Round 2 Closed Defect Summary
    ws_cov["B12"] = "2. System & Integration Defect Closure Summary (8 Resolved Prior to Release)"
    ws_cov["B12"].font = bold_font
    h2 = ["Defect ID", "Module / Component", "Severity", "Root Cause Summary", "Fix & Verification Commit Scope", "Status"]
    for ci, h in enumerate(h2, 2):
        c = ws_cov.cell(13, ci, h)
        c.font, c.fill, c.border = hdr_font, hdr_fill, border
    def_rows = [
        ("DEF-01", "Payouts (Row-Lock)", "Critical", "Concurrent withdrawal tabs could race balance read before debit", "Enforced PostgreSQL SELECT ... FOR UPDATE lock in PayoutsService", "Closed"),
        ("DEF-02", "Pricing / Promotions", "High", "Discount math rounded below SKU floorPrice on odd unit weights", "Added Math.ceil floorPrice & minSafePrice guard in pricing-math.ts", "Closed"),
        ("DEF-03", "Affiliate Deals", "High", "Legacy rate preview stacked tier% on top of exclusive deal%", "Normalized Stage 2 escrow = max(0, Deal% - (10% + Tier%)) <= 25%", "Closed"),
        ("DEF-04", "KOL Coupons", "High", "Active KOL coupon percentage was editable post-issuance", "Enforced Immutable Active Policy + Maker-Checker block state machine", "Closed"),
        ("DEF-05", "GHN Shipping", "Medium", "Dispatch defaulted to store 1 district instead of item store origin", "Bound from_district_id / from_ward_code per Store entity warehouse", "Closed"),
        ("DEF-06", "14D Returns & Clawback", "Critical", "Partial line-item return clawed back 100% of multi-item order fee", "Implemented proportional allocateItemClawback per OrderItem weight", "Closed"),
        ("DEF-07", "Sample 14D SLA", "Medium", "Overdue 14D timer ignored timezone boundary near UTC+7 midnight", "Normalized UTC+7 deadline calculation & automated block escalation", "Closed"),
        ("DEF-08", "Attribution Guard", "High", "Self-referral coupon applied when logged-in KOL shared phone/ID", "Blocked customerId == collaboratorId or matching phone/bank owner", "Closed"),
    ]
    for r_i, rv in enumerate(def_rows, 14):
        ws_cov.row_dimensions[r_i].height = 38
        for c_i, val in enumerate(rv, 2):
            c = ws_cov.cell(r_i, c_i, val)
            c.font = bold_font if c_i == 2 else reg_font
            c.border = border
            c.alignment = Alignment(wrap_text=True, vertical="center", horizontal="center" if c_i == 7 else "left")
            if c_i == 7:
                c.fill = pass_fill

    bar_cov = BarChart()
    bar_cov.type = "col"
    bar_cov.grouping = "clustered"
    bar_cov.title = "Automated Test Results by Monorepo Layer"
    bar_cov.x_axis.delete = False
    bar_cov.y_axis.delete = False
    bar_cov.add_data(Reference(ws_cov, min_col=5, max_col=7, min_row=5, max_row=9), titles_from_data=True)
    bar_cov.set_categories(Reference(ws_cov, min_col=2, min_row=6, max_row=9))
    bar_cov.width = 19.0
    bar_cov.height = 8.4
    ws_cov.add_chart(bar_cov, "B24")

    widths = {2: 34, 3: 18, 4: 15, 5: 28, 6: 30, 7: 12, 8: 36}
    for ci, w in widths.items():
        ws_cov.column_dimensions[openpyxl.utils.get_column_letter(ci)].width = w
    ws_cov.print_area = "B1:H42"

    wb_tr.save(tr_path)

    # Mirror both enhanced files to official submission directory
    os.makedirs(MIRROR_DIR, exist_ok=True)
    shutil.copyfile(ut_path, os.path.join(MIRROR_DIR, "FA26SE032_Report5_UnitTest.xlsx"))
    shutil.copyfile(tr_path, os.path.join(MIRROR_DIR, "FA26SE032_Report5_TestReport.xlsx"))
    print("ENHANCED REPORT 5 WORKBOOKS WITH STACKED A4-FIT CHARTS!")


def capture_clean_ch5_via_excel():
    """Export crisp non-stretched Ch V Excel chart snapshots into docs/thesis_assets/clean_ch5 via Excel COM."""
    import tempfile
    import subprocess
    import fitz
    from PIL import Image, ImageChops

    ch5_dir = r"c:\HW\CAPSTONE\docs\thesis_assets\clean_ch5"
    os.makedirs(ch5_dir, exist_ok=True)
    tr_path = os.path.join(DOCS_DIR, "FA26SE032_Report5_TestReport.xlsx")
    ut_path = os.path.join(DOCS_DIR, "FA26SE032_Report5_UnitTest.xlsx")

    exports = [
        (tr_path, "Test Statistics", os.path.join(ch5_dir, "ch5_system_test_statistics.png")),
        (tr_path, "Test Coverage & Defects", os.path.join(ch5_dir, "ch5_test_coverage_defects.png")),
        (ut_path, "Statistics", os.path.join(ch5_dir, "ch5_unit_test_report.png")),
    ]

    with tempfile.TemporaryDirectory() as tmp:
        ps_lines = [
            "$ErrorActionPreference = 'Stop'",
            "$excel = New-Object -ComObject Excel.Application",
            "$excel.Visible = $false",
            "$excel.DisplayAlerts = $false",
            "try {",
        ]
        pdfs = []
        for idx, (wb_p, sh_name, png_p) in enumerate(exports):
            pdf_p = os.path.join(tmp, f"ch5_{idx}.pdf")
            pdfs.append((pdf_p, png_p))
            ps_lines += [
                f"  $wb = $excel.Workbooks.Open('{wb_p}', 0, $true)",
                f"  $ws = $wb.Worksheets.Item('{sh_name}')",
                "  $ws.PageSetup.Orientation = 1",
                "  $ws.PageSetup.Zoom = $false",
                "  $ws.PageSetup.FitToPagesWide = 1",
                "  $ws.PageSetup.FitToPagesTall = 1",
                "  $ws.PageSetup.LeftMargin = 10; $ws.PageSetup.RightMargin = 10",
                "  $ws.PageSetup.TopMargin = 10; $ws.PageSetup.BottomMargin = 10",
                f"  $ws.ExportAsFixedFormat(0, '{pdf_p}')",
                "  $wb.Close($false)",
            ]
        ps_lines += ["} finally { $excel.Quit() }"]
        ps_file = os.path.join(tmp, "export_ch5.ps1")
        with open(ps_file, "w", encoding="utf-8") as f:
            f.write("\n".join(ps_lines))
        subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ps_file], check=True)

        for pdf_p, png_p in pdfs:
            with fitz.open(pdf_p) as doc:
                pix = doc[0].get_pixmap(matrix=fitz.Matrix(2.8, 2.8), alpha=False)
                im = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
                bg = Image.new("RGB", im.size, (255, 255, 255))
                diff = ImageChops.difference(im, bg)
                bbox = diff.getbbox()
                if bbox:
                    x0, y0, x1, y1 = bbox
                    pad = 16
                    im = im.crop((max(0, x0 - pad), max(0, y0 - pad), min(im.width, x1 + pad), min(im.height, y1 + pad)))
                im.save(png_p, optimize=True)
                print(f"Exported readable Excel PNG -> {os.path.basename(png_p)} ({im.size[0]}x{im.size[1]}, ratio={im.size[1]/im.size[0]:.2f})")


if __name__ == "__main__":
    enhance_workbooks()
    capture_clean_ch5_via_excel()
