import os
from PIL import Image
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
from pptx.oxml.ns import qn
from pptx.oxml import parse_xml

BASE = r"c:\HW\CAPSTONE\docs\capstone"
ASSETS = os.path.join(BASE, "presentation_assets")
R7 = os.path.join(ASSETS, "r7_figures")
OUT_PPTX = os.path.join(BASE, "FA26SE032_SCANMS_Presentation.pptx")

# Exact SEP490 Presentation Template Palette (original colors preserved)
COL_BG = RGBColor(0xFF, 0xFF, 0xFF)
COL_CARD = RGBColor(0xFF, 0xF0, 0xDF)
COL_ACCENT = RGBColor(0xC2, 0x4D, 0x08)
COL_INK = RGBColor(0x1C, 0x19, 0x17)
COL_MUTED = RGBColor(0x57, 0x53, 0x4E)
COL_BORDER = RGBColor(0xE7, 0xD5, 0xC0)
COL_WHITE = RGBColor(0xFF, 0xFF, 0xFF)
FONT = "Calibri"

prs = Presentation()
prs.slide_width = Inches(13.333)
prs.slide_height = Inches(7.5)
BLANK = prs.slide_layouts[6]


def new_slide(kicker, title, num, notes=""):
    s = prs.slides.add_slide(BLANK)
    fill = s.background.fill
    fill.solid()
    fill.fore_color.rgb = COL_BG

    tb = s.shapes.add_textbox(Inches(0.60), Inches(0.42), Inches(11.00), Inches(0.30))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    r = tf.paragraphs[0].add_run()
    r.text = kicker
    r.font.name = FONT
    r.font.size = Pt(12)
    r.font.bold = True
    r.font.color.rgb = COL_ACCENT

    tb2 = s.shapes.add_textbox(Inches(0.60), Inches(0.76), Inches(12.13), Inches(1.05))
    tf2 = tb2.text_frame
    tf2.word_wrap = True
    tf2.margin_left = tf2.margin_right = tf2.margin_top = tf2.margin_bottom = 0
    r2 = tf2.paragraphs[0].add_run()
    r2.text = title
    r2.font.name = FONT
    r2.font.size = Pt(26.5 if len(title) > 74 else 29)
    r2.font.bold = True
    r2.font.color.rgb = COL_INK

    tb3 = s.shapes.add_textbox(Inches(11.80), Inches(7.00), Inches(0.95), Inches(0.30))
    tf3 = tb3.text_frame
    tf3.margin_left = tf3.margin_right = tf3.margin_top = tf3.margin_bottom = 0
    p3 = tf3.paragraphs[0]
    p3.alignment = PP_ALIGN.RIGHT
    r3 = p3.add_run()
    r3.text = str(num)
    r3.font.name = FONT
    r3.font.size = Pt(11)
    r3.font.color.rgb = COL_MUTED

    if notes:
        s.notes_slide.notes_text_frame.text = notes
    return s


def add_card(slide, x, y, w, h, title=None, lines=None, fill_rgb=COL_CARD, border_rgb=None,
             title_size=17, body_size=13.5, title_color=COL_ACCENT):
    sh = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(x), Inches(y), Inches(w), Inches(h))
    sh.adjustments[0] = 0.06
    sh.fill.solid()
    sh.fill.fore_color.rgb = fill_rgb
    if border_rgb:
        sh.line.color.rgb = border_rgb
        sh.line.width = Pt(1.1)
    else:
        sh.line.fill.background()

    pad = 0.22
    cur_y = y + 0.20
    if title:
        tb = slide.shapes.add_textbox(Inches(x + pad), Inches(cur_y), Inches(w - 2 * pad), Inches(0.58))
        tf = tb.text_frame
        tf.word_wrap = True
        tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
        r = tf.paragraphs[0].add_run()
        r.text = title
        r.font.name = FONT
        r.font.size = Pt(title_size)
        r.font.bold = True
        r.font.color.rgb = title_color
        cur_y += 0.58

    if lines:
        tb = slide.shapes.add_textbox(Inches(x + pad), Inches(cur_y), Inches(w - 2 * pad), Inches(y + h - cur_y - 0.14))
        tf = tb.text_frame
        tf.word_wrap = True
        tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
        for idx, line in enumerate(lines):
            p = tf.paragraphs[0] if idx == 0 else tf.add_paragraph()
            p.space_after = Pt(6.5)
            if isinstance(line, tuple):
                lbl, val = line
                r1 = p.add_run()
                r1.text = lbl
                r1.font.name = FONT
                r1.font.size = Pt(body_size)
                r1.font.bold = True
                r1.font.color.rgb = COL_INK
                r2 = p.add_run()
                r2.text = val
                r2.font.name = FONT
                r2.font.size = Pt(body_size)
                r2.font.color.rgb = COL_INK
            else:
                r = p.add_run()
                r.text = line
                r.font.name = FONT
                r.font.size = Pt(body_size)
                r.font.color.rgb = COL_INK
    return sh


def add_flow_boxes(slide, items, y=2.15, h=1.65, font_size=14.5):
    n = len(items)
    total_w = 12.13
    gap = 0.40
    box_w = (total_w - gap * (n - 1)) / n
    for i, item in enumerate(items):
        bx = 0.60 + i * (box_w + gap)
        sh = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(bx), Inches(y), Inches(box_w), Inches(h))
        sh.adjustments[0] = 0.08
        sh.fill.solid()
        sh.fill.fore_color.rgb = COL_CARD
        sh.line.fill.background()

        tb = slide.shapes.add_textbox(Inches(bx + 0.15), Inches(y + 0.12), Inches(box_w - 0.30), Inches(h - 0.24))
        tf = tb.text_frame
        tf.word_wrap = True
        tf.vertical_anchor = MSO_ANCHOR.MIDDLE
        tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
        if isinstance(item, tuple):
            head, body = item
            p0 = tf.paragraphs[0]
            p0.alignment = PP_ALIGN.CENTER
            p0.space_after = Pt(4)
            r0 = p0.add_run()
            r0.text = head
            r0.font.name = FONT
            r0.font.size = Pt(font_size)
            r0.font.bold = True
            r0.font.color.rgb = COL_ACCENT
            p1 = tf.add_paragraph()
            p1.alignment = PP_ALIGN.CENTER
            r1 = p1.add_run()
            r1.text = body
            r1.font.name = FONT
            r1.font.size = Pt(font_size - 1)
            r1.font.color.rgb = COL_INK
        else:
            p0 = tf.paragraphs[0]
            p0.alignment = PP_ALIGN.CENTER
            r0 = p0.add_run()
            r0.text = item
            r0.font.name = FONT
            r0.font.size = Pt(font_size)
            r0.font.color.rgb = COL_INK

        if i < n - 1:
            ax = bx + box_w + 0.06
            ay = y + h / 2 - 0.11
            arr = slide.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, Inches(ax), Inches(ay), Inches(gap - 0.12), Inches(0.22))
            arr.fill.solid()
            arr.fill.fore_color.rgb = COL_MUTED
            arr.line.fill.background()


def add_text(slide, x, y, w, h, lines, size=14.5, color=COL_INK, bold=False, space_after=8):
    tb = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = tf.margin_top = tf.margin_bottom = 0
    if isinstance(lines, str):
        lines = [lines]
    for i, ln in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.space_after = Pt(space_after)
        if isinstance(ln, tuple):
            lbl, val = ln
            r1 = p.add_run()
            r1.text = lbl
            r1.font.name = FONT
            r1.font.size = Pt(size)
            r1.font.bold = True
            r1.font.color.rgb = COL_ACCENT if color == COL_INK else color
            r2 = p.add_run()
            r2.text = val
            r2.font.name = FONT
            r2.font.size = Pt(size)
            r2.font.bold = bold
            r2.font.color.rgb = color
        else:
            r = p.add_run()
            r.text = ln
            r.font.name = FONT
            r.font.size = Pt(size)
            r.font.bold = bold
            r.font.color.rgb = color
    return tb


def set_cell_border(cell, border_color="E7D5C0", width="9525"):
    tcPr = cell._tc.get_or_add_tcPr()
    for edge in ("lnL", "lnR", "lnT"):
        el = tcPr.find(qn(f"a:{edge}"))
        if el is not None:
            tcPr.remove(el)
        tcPr.append(parse_xml(f'<a:{edge} xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:noFill/></a:{edge}>'))
    elB = tcPr.find(qn("a:lnB"))
    if elB is not None:
        tcPr.remove(elB)
    tcPr.append(parse_xml(
        f'<a:lnB xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" w="{width}">'
        f'<a:solidFill><a:srgbClr val="{border_color}"/></a:solidFill></a:lnB>'
    ))


def add_table(slide, x, y, w, col_widths, headers, rows, font_size=13, row_h=0.52, kv_mode=False):
    n_rows = len(rows) + (0 if kv_mode else 1)
    n_cols = len(col_widths)
    tbl_shape = slide.shapes.add_table(n_rows, n_cols, Inches(x), Inches(y), Inches(w), Inches(row_h * n_rows))
    tbl = tbl_shape.table
    for ci, cw in enumerate(col_widths):
        tbl.columns[ci].width = Inches(cw)

    def style_cell(cell, txt, is_hdr=False, is_kv_key=False):
        cell.fill.solid()
        cell.fill.fore_color.rgb = COL_CARD if (is_hdr or is_kv_key) else COL_WHITE
        cell.vertical_anchor = MSO_ANCHOR.MIDDLE
        cell.margin_left = Inches(0.13)
        cell.margin_right = Inches(0.13)
        cell.margin_top = Inches(0.07)
        cell.margin_bottom = Inches(0.07)
        set_cell_border(cell, "E7D5C0" if not is_hdr else "D6BFA6")
        tf = cell.text_frame
        tf.word_wrap = True
        r = tf.paragraphs[0].add_run()
        r.text = txt
        r.font.name = FONT
        r.font.size = Pt(font_size)
        r.font.bold = is_hdr or is_kv_key
        r.font.color.rgb = COL_ACCENT if (is_hdr or is_kv_key) else COL_INK

    r_offset = 0
    if not kv_mode and headers:
        for ci, htxt in enumerate(headers):
            style_cell(tbl.cell(0, ci), htxt, is_hdr=True)
        r_offset = 1

    for ri, rdata in enumerate(rows):
        for ci, val in enumerate(rdata):
            style_cell(tbl.cell(ri + r_offset, ci), val, is_kv_key=(kv_mode and ci == 0))
    return tbl_shape


def add_image_fit(slide, img_path, x, y, max_w, max_h, border_rgb=None):
    with Image.open(img_path) as im:
        iw, ih = im.size
    aspect = iw / ih
    box_aspect = max_w / max_h
    if aspect > box_aspect:
        w = max_w
        h = max_w / aspect
    else:
        h = max_h
        w = max_h * aspect
    ox = x + (max_w - w) / 2
    oy = y + (max_h - h) / 2
    if border_rgb:
        frame = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(ox - 0.04), Inches(oy - 0.04), Inches(w + 0.08), Inches(h + 0.08))
        frame.adjustments[0] = 0.02
        frame.fill.solid()
        frame.fill.fore_color.rgb = COL_WHITE
        frame.line.color.rgb = border_rgb
        frame.line.width = Pt(1.0)
    slide.shapes.add_picture(img_path, Inches(ox), Inches(oy), width=Inches(w), height=Inches(h))


# ==============================================================================
# PART 1: PROBLEM (01 - 06)
# ==============================================================================

# 01 Overview (Latest Report 7 Web 4-Bucket Wallet + Expo Mobile Companion!)
s = new_slide(
    "PROBLEM  ·  01  Overview",
    "SCANMS governs an enterprise's multi-brand collaborator network from eKYC to 10% PIT payout",
    "01",
    "Một câu: SCANMS là hệ thống quản lý đội ngũ cộng tác viên bán hàng và tiếp thị liên kết nội bộ cho doanh nghiệp đa nhãn hàng. Chỉ vào 2 ảnh thật mới nhất từ Report 7 (Web 4 giỏ tiền + Mobile Expo đồng bộ số dư 1.851.000₫). Nêu tên nhóm FA26SE032 (Thắng, Thịnh, Quý, Tuấn) và GVHD ThS. Tôn Thất Hoàng Minh."
)
add_image_fit(s, os.path.join(R7, "fig237_web_kol_4bucket_wallet.png"), 0.60, 2.05, 5.55, 4.55, border_rgb=COL_BORDER)
add_image_fit(s, os.path.join(R7, "fig274_mobile_kol_overview.png"), 6.28, 2.05, 1.85, 4.55, border_rgb=COL_BORDER)
add_text(s, 8.40, 2.05, 4.35, 4.65, [
    ("Vietnamese Title: ", "Hệ thống quản lý đội ngũ cộng tác viên bán hàng và tiếp thị liên kết"),
    ("Platforms: ", "Web SPA (5 roles · 88 pages) & Expo Mobile Companion (46 screens)"),
    ("Target Users: ", "Enterprise owning 4 internal stores & external KOLs / KOCs"),
    ("Team: ", "FA26SE032 · Thắng (Leader), Thịnh, Quý, Tuấn · Fall 2026"),
    ("Supervisor: ", "ThS. Tôn Thất Hoàng Minh"),
    ("Repository: ", "github.com/thang-nt25/SCANMS-project-capstone-fall26"),
    ("Deployment: ", "Ubuntu VPS · Docker Compose (Caddy 2 + Nginx + NestJS + Supabase)"),
], size=14.5, space_after=10)

# 02 Context
s = new_slide(
    "PROBLEM  ·  02  Context",
    "Multi-brand D2C enterprises today run creator campaigns across marketplaces, chat apps and spreadsheets",
    "02",
    "Kể bối cảnh và cách vận hành hiện nay của doanh nghiệp đa nhãn hàng khi làm việc với cộng tác viên/KOC. Chưa nói vấn đề, chưa nói giải pháp."
)
add_flow_boxes(s, [
    ("Recruit", "Brand team recruits KOLs via Zalo and spreadsheets"),
    ("Sample & Rate", "Shop ships free samples and negotiates rates ad hoc"),
    ("Convert", "Orders route through open marketplaces (Shopee / TikTok)"),
    ("Reconcile", "Accountant reconciles returns and payouts manually"),
], y=2.50, h=1.65, font_size=15)
add_text(s, 0.60, 4.80, 12.13, 0.90,
         "4 internal brand stores (Sora Skincare, Aura Activewear, GreenBio Health, Lumière Smart Living) · external KOL/KOC network · no shared view of floor prices, sample SLAs or return clawbacks",
         size=15.5, color=COL_MUTED)

# 03 Problem
s = new_slide(
    "PROBLEM  ·  03  Problem",
    "Open marketplaces, unguarded discounts and manual reconciliation hurt brand margin and creator trust",
    "03",
    "Mỗi vấn đề nêu nguyên nhân, hậu quả và nguồn đối chiếu từ Report 7 §I.2–I.3 (Shopee Affiliate, TikTok Shop Creator Center, Ecomobi Passio). Không mô tả giải pháp ở slide này."
)
w3 = (12.13 - 0.64) / 3
add_card(s, 0.60, 2.00, w3, 4.75, "PB-01  Margin & fee erosion", [
    ("Cause: ", "External marketplace brokerage plus unguarded stacking of vouchers and commissions."),
    ("Impact: ", "Net prices drop below SKU floor cost; abrupt partner exits abandon active deals & coupons."),
    ("Evidence: ", "Report 7 §I.3 benchmark: Shopee Affiliate & Ecomobi Passio lack SKU floor-price guards."),
], title_size=16.5, body_size=14)
add_card(s, 0.60 + w3 + 0.32, 2.00, w3, 4.75, "PB-02  Fraud & sample loss", [
    ("Cause: ", "Cookie-only attribution without identity cross-checks; free samples tracked in chat."),
    ("Impact: ", "Self-referral abuse goes undetected; unreviewed 0₫ samples cause unrecovered inventory loss."),
    ("Evidence: ", "Report 7 §I.2–I.3 & Review 2 Risk Audit (R1, R3): no automated 14D sample SLA lock."),
], title_size=16.5, body_size=14)
add_card(s, 0.60 + 2 * (w3 + 0.32), 2.00, w3, 4.75, "PB-03  Slow, unfair settlement", [
    ("Cause: ", "No 14-day return quarantine and no split between courier damage and customer refunds."),
    ("Impact: ", "Long payout cycles; missed refund clawbacks or unfair penalties on 1-to-1 exchanges."),
    ("Evidence: ", "Report 7 §I.3: Shopee 30–45d payout cycles; TikTok Shop lacks exchange-vs-refund split."),
], title_size=16.5, body_size=14)

# 04 Proposed Solution (Table + Scope, aligned with BR-01..BR-21)
s = new_slide(
    "PROBLEM  ·  04  Proposed Solution",
    "SCANMS replaces marketplace intermediaries with one in-house, rule-enforced affiliate ledger",
    "04",
    "Đọc bảng theo từng hàng: vấn đề → giải pháp có mã BR chuẩn của Defense Slides/Report 7 → giá trị. Nêu rõ phạm vi demo (WF-01..WF-04) và 4 tính năng cũ đã bãi bỏ."
)
add_table(s, 0.60, 1.98, 12.13, [3.05, 5.65, 3.43],
          ["Problem", "Solution in SCANMS", "Expected value"],
          [
              ["PB-01 Margin & fee erosion", "4 in-house stores (BR-01), MAP floorPrice (BR-06), non-stacking ≤25% deals (BR-08/09) & 4-blocker exit (BR-21)", "0% marketplace fee; 0 below-floor orders; clean partner exits"],
              ["PB-02 Fraud & sample loss", "Maker-Checker eKYC (BR-01), 14D sample SLA (BR-10), 30D cookie (BR-11) & anti-self-referral (BR-12)", "0₫ credited to self-orders; overdue borrowers locked"],
              ["PB-03 Slow, unfair settlement", "GHN lock (BR-13), 14D 1-1 Exchange vs Refund clawback (BR-14a/b), 2-stage escrow (BR-17) & 10% PIT (BR-19/20)", "14-day predictable release; 100% auditable ledger"],
          ], font_size=13.5, row_h=0.82)
add_text(s, 0.60, 5.45, 12.13, 1.20, [
    ("In scope: ", "WF-01 to WF-04 across Web SPA & Expo Mobile Companion (4 internal stores · 22 BRs · 30 FEs)."),
    ("Out of scope: ", "Open third-party shop registration, legacy retail/platform vouchers, static Media Hub, live interbank mTLS (sandboxed via PayOS, GHN, BIDV)."),
], size=14.5, color=COL_MUTED, space_after=6)

# 05 Main Actors (Official Report 7 Figure 2 Context Diagram + Concise Role Matrix!)
s = new_slide(
    "PROBLEM  ·  05  Main Actors",
    "Five RBAC roles and six external services interact with SCANMS",
    "05",
    "Chỉ vào System Context Diagram (Figure 2 trong Report 7) bên trái: phân định rạch ròi 3 vai trò Nội bộ (System Admin, System Manager, Shop Manager — không rút tiền) với Đối tác KOL/KOC bên ngoài, Khách mua hàng xác thực và 6 dịch vụ ngoại vi."
)
add_image_fit(s, os.path.join(R7, "fig002_context_diagram.png"), 0.55, 1.98, 7.25, 4.82, border_rgb=COL_BORDER)
add_text(s, 8.05, 1.98, 4.70, 4.85, [
    ("SYSTEM_ADMIN (Internal): ", "Provision 4 stores & staff (BR-01), approve Deals >16%–25% (BR-08) & Coupons >10%–20%, audit Executive Ledger."),
    ("SYSTEM_MANAGER (Internal): ", "Maker-Checker eKYC (BR-01), thin-margin review, 14D return/sample arbitration (BR-14), disburse payouts −10% PIT (BR-19)."),
    ("SHOP_MANAGER (Internal): ", "Category-locked 2-tier SKUs & floorPrice (BR-06), Deals ≤16% via Chat, GHN & 0₫ samples (no withdrawal rights)."),
    ("COLLABORATOR (External): ", "eKYC (Bronze 10%), 2-way Deals, 14D Samples, Smart Link/QR/Vanity Coupon, 4-bucket wallet & withdraw (Web + Mobile)."),
    ("CUSTOMER (Authenticated): ", "1P storefront checkout via KOL Coupon/Link, PayOS/COD, live GHN tracking & 14D exchange/refund."),
], size=12.8, space_after=9)

# 06 Main Features (4 Locked Workflows — Merged Old 1+2 -> WF-01 · Thắng, Thịnh, Quý, Tuấn)
s = new_slide(
    "PROBLEM  ·  06  Main Features",
    "Four integrated workflows carry the entire partner-to-payout lifecycle",
    "06",
    "Mỗi workflow một câu từ Trigger tới Result. Đã gộp Flow 1 + Flow 2 cũ thành WF-01 và giữ đúng phân công 1 Sole Owner / Workflow: WF-01 Thắng, WF-02 Thịnh, WF-03 Quý, WF-04 Tuấn — chính là 4 workflow demo ở slide 18–20b."
)
w4 = (12.13 - 0.72) / 4
wfs = [
    ("WF-01  Onboard & Deals", "Owner: Nguyễn Thành Thắng", "Admin · Sys Mgr · Shop · KOL",
     "Trigger: Store/eKYC setup, SKU floor & Deal",
     "Result: Bronze 10%, MAP floor, ≤25% Deal, NHISORA26 & 4-blocker exit (BR-01/06/08/09/21)"),
    ("WF-02  Sample & Order", "Owner: Phan Xuân Thịnh", "KOL · Shop Mgr · Customer",
     "Trigger: 0₫ Sample request or /r/:code click",
     "Result: 14D Sample SLA, 30D cookie & anti-self-buy 1P order (BR-10/11/12)"),
    ("WF-03  GHN & 14D Return", "Owner: Nguyễn Phú Quý", "Shop Mgr · GHN · Sys Mgr",
     "Trigger: Paid order confirm or return ≤14d",
     "Result: Locked GHN waybill & 14D 1-1 Exchange vs Clawback (BR-13/14a/b)"),
    ("WF-04  Escrow & Payout", "Owner: Nguyễn Đình Tuấn", "Scheduler · KOL · Finance",
     "Trigger: Clean order ≥14d / KPI / Withdraw ≥200k",
     "Result: 2-stage release, row-locked −10% PIT payout & Executive Ledger (BR-17/19/20)"),
]
for idx, (t, own, act, trg, res) in enumerate(wfs):
    add_card(s, 0.60 + idx * (w4 + 0.24), 2.00, w4, 4.75, t, [
        (own, ""),
        ("Actors: ", act),
        ("", trg),
        ("", res),
    ], title_size=15.5, body_size=12.8)

# ==============================================================================
# PART 2: DESIGN (07 - 16, streamlined: optional 12 & 14 moved to Appendix)
# ==============================================================================

# 07 Business Flow
s = new_slide(
    "DESIGN  ·  07  Business Flow",
    "Every order passes governance, attribution, 14-day return and two-stage escrow gates",
    "07",
    "Sơ đồ rút gọn duy nhất cho toàn hệ thống khớp 1-1 với 4 workflow (WF-01 → WF-04); swimlane activity diagram đầy đủ nằm ở Report 7 và phụ lục. Đi từ trái sang phải, chỉ vào mã BR tại mỗi điểm rẽ."
)
add_flow_boxes(s, [
    ("WF-01 · Govern & Deal", "4 stores & eKYC (BR-01); MAP floor (BR-06); Deal ≤16%/>16% (BR-08); Coupon & Exit (BR-09/21)"),
    ("WF-02 · Sample & 1P", "0₫ Sample 14D SLA (BR-10); 30D Cookie & Vanity Coupon (BR-11); Anti-self-buy = 0₫ (BR-12)"),
    ("WF-03 · GHN & 14D", "Locked GHN waybill (BR-13); 14D 1-1 Exchange keep 100% vs Refund Clawback (BR-14a/b)"),
    ("WF-04 · Escrow & PIT", "Stage 1 (10%+Tier) @14d & Stage 2 Diff @KPI (BR-17); Row-lock −10% PIT payout (BR-19/20)"),
], y=2.20, h=2.05, font_size=13.5)
add_text(s, 0.60, 4.68, 12.13, 1.75, [
    ("Exception paths: ", "Blocked or reversed when price < floorPrice (BR-06), Deal > 25% cap (BR-08), partner exits with active blockers (BR-21), customerId == KOL (BR-12 → 0₫), Refund approved ≤14d (BR-14b → Clawback), or withdrawal < 200,000₫ / concurrent over-debit (BR-20)."),
    ("Full diagrams: ", "Swimlane activity diagrams & recurring/event background jobs are in Report 7 §III and Appendix A2."),
], size=14.2, color=COL_MUTED, space_after=10)

# 08 State Machine (Exact Prisma Enums + Official BR-08 / BR-14b / BR-17)
s = new_slide(
    "DESIGN  ·  08  State Machine",
    "Deals and two-stage commissions block illegal state jumps with explicit BR guards",
    "08",
    "Đi theo vòng đời 2 thực thể cốt lõi khớp đúng enum thật trong schema.prisma (ExclusiveDealStatus, CommissionStatus, DealBonusStatus). Nhấn mạnh các chuyển trạng thái bị cấm màu đỏ."
)
add_image_fit(s, os.path.join(ASSETS, "08_state_machine.png"), 0.60, 1.98, 12.13, 4.78)

# 09 System Architecture (Official Report 7 Figure 128: System Architecture Overview!)
s = new_slide(
    "DESIGN  ·  09  System Architecture",
    "Caddy, Nginx SPA, NestJS monolith and Redis run on Ubuntu VPS backed by Supabase PostgreSQL",
    "09",
    "Hình gốc Figure 128 từ Report 7 (SCANMS System Architecture Overview): đi theo luồng Web/Expo Mobile → Caddy 2 (HTTPS/TLS 1.3 + WSS) → Nginx SPA & NestJS (WS + MiniLM ONNX AI) → Redis & Supabase PostgreSQL + 7 dịch vụ ngoại vi. Đọc rõ 2 quyết định kiến trúc ADR-01 và ADR-02 cùng đánh đổi."
)
add_image_fit(s, os.path.join(R7, "fig128_system_architecture_overview.png"), 0.55, 1.98, 8.25, 4.72, border_rgb=COL_BORDER)
add_text(s, 9.05, 2.00, 3.70, 4.70, [
    ("Deployment: ", "Ubuntu VPS via Docker Compose (Caddy 2 TLS/WSS proxy, Nginx SPA, NestJS API, Redis 7) + Supabase Cloud PostgreSQL + Expo Mobile."),
    ("ADR-01 Modular Monolith: ", "Single PostgreSQL guarantees ACID row locks (SELECT FOR UPDATE, pg_advisory_xact_lock) across orders, escrow & payouts. Trade-off: vertical scaling ceiling acceptable for corporate D2C traffic."),
    ("ADR-02 Redis 50ms LRU Failover: ", "Automatic in-memory LRU fallback stops HTTP 500s on /r/:shortCode redirects during Redis outage (DEF-07)."),
], size=13.5, space_after=11)

# 10 Technology Stack
s = new_slide(
    "DESIGN  ·  10  Technology Stack",
    "Each layer uses one verified technology matched to the repository and deployment",
    "10",
    "Đi nhanh từng nhóm, chỉ dừng ở công nghệ quan trọng (NestJS + Prisma/Supabase PostgreSQL row locks, Caddy 2 + Nginx, MiniLM ONNX AI, Redis LRU failover). 100% khớp package.json và Report 7."
)
add_table(s, 0.60, 1.98, 12.13, [2.15, 4.55, 5.43],
          ["Group", "Technology", "Used for"],
          [
              ["Web Client", "React 19.2, Vite 8.1, Tailwind CSS 4.3, TanStack Query 5, Nginx", "5-role SPA (88 pages), Warm Sand UI, static bundle & cached tabs"],
              ["Mobile App", "React Native 0.88, Expo SDK 58, TypeScript 6", "Unified 5-role Mobile Companion (46 active screens)"],
              ["Backend & AI", "NestJS 11, TypeScript 5.7, Socket.IO 4.8, Argon2id, MiniLM ONNX", "27 modules, 40 controllers, deal chat, RBAC, semantic AI matching"],
              ["Data & Cache", "PostgreSQL 15 (Supabase), Prisma 7.10 (92 migrations), Redis 7", "57 active tables, ACID ledger, row/advisory locks & LRU failover"],
              ["Infra & Gateways", "Ubuntu VPS, Docker Compose, Caddy 2, GHN v2, PayOS, BIDV, GitHub Actions", "TLS 1.3/WSS proxy, webhooks, VietQR, Napas sandbox & CI tests"],
          ], font_size=13.5, row_h=0.72)

# 11 UI/UX Design (Official Report 7 Figure 5 Screen Flow Diagram!)
s = new_slide(
    "DESIGN  ·  11  UI/UX Design",
    "Each role navigates a dedicated workspace with standardized empty, loading and error states",
    "11",
    "Hình gốc Figure 5 từ Report 7 (Collaborator Role Screen Flow Diagram cho cả Web & Mobile). Trình bày luồng điều hướng rõ ràng (nét liền = chuyển trang, nét đứt = modal/sheet), và nêu rõ thay đổi UI sau Review 2 (tách ví KOL thành 4 giỏ tiền minh bạch)."
)
add_image_fit(s, os.path.join(R7, "fig005_kol_screen_flow.png"), 0.55, 1.98, 8.20, 4.72, border_rgb=COL_BORDER)
add_text(s, 9.00, 2.00, 3.75, 4.70, [
    ("5 Role Screen Flows: ", "Documented in Report 7 Figures 4–8 (Customer, Collaborator, Shop Manager, System Manager, System Admin)."),
    ("Design system: ", "Warm Sand & Brand Gold tokens with tabular-nums currency alignment across Web & Expo Mobile."),
    ("Standardized states: ", "Every list implements Empty (CTA), Loading (skeleton), and Error (inline BR-xx red banner / 403)."),
    ("Feedback-driven change: ", "Upgraded KOL Wallet from 2 totals to 4 segregated buckets (Figure 237) and isolated TanStack Query caches to stop tab flicker."),
], size=13.5, space_after=11)

# (Optional Slide 12 Sequence Diagram moved to Appendix A7 to keep Design concise)

# 13 Class Design (Official Report 7 Figure 200 UML Class Diagram + Domain BR Map!)
s = new_slide(
    "DESIGN  ·  13  Class Design",
    "Business rules live in NestJS domain services backed by typed DTOs and Prisma entities",
    "13",
    "Trái: Hình UML Class Diagram gốc Figure 200 từ Report 7 (PayoutsController → PayoutsService → WalletsService → PayoutRequest & PayoutStatus). Phải: Ánh xạ toàn bộ các NestJS service thật trong backend/src/ giữ các quy tắc BR-01..BR-21."
)
add_image_fit(s, os.path.join(R7, "fig200_class_withdrawal.png"), 0.55, 1.98, 7.65, 4.75, border_rgb=COL_BORDER)
add_text(s, 8.45, 2.00, 4.30, 4.70, [
    ("Core Domain Services (backend/src/):", ""),
    ("BR-01 · KycService: ", "reviewKyc(), reviewKolApplication()"),
    ("BR-06 · PricingService: ", "setFloor(), review() + pricing-policy.ts"),
    ("BR-08/21 · AffiliateDealsService: ", "createProposal(), approveProposal(), 4-blocker exit"),
    ("BR-09/10 · Coupons & Samples: ", "normalizeAndValidateCode(), approveRequest()"),
    ("BR-11/12 · OrdersService: ", "30D attribution + self-referral.ts (0₫)"),
    ("BR-14a/b · ReturnService: ", "assessLiability() + return-state.machine.ts"),
    ("BR-17 · CommissionCalculator: ", "calculateOrderCommission() + splitCommissionFunding()"),
    ("BR-19/20 · Payouts/Wallets/Tax: ", "createWithdrawal(), FOR UPDATE, calculateTax()"),
], size=12.8, space_after=7)

# (Optional Slide 14 Conceptual ERD moved to Appendix A1 to keep Design concise)

# 15 Database Design - Logical (Table spec + Report 7 Figure 18 reference & Real SQL Triggers)
s = new_slide(
    "DESIGN  ·  15  Database Design – Logical",
    "PostgreSQL constraints and immutable triggers enforce ledger rules below the API",
    "15",
    "Bảng tiêu biểu commissions khớp 100% Figure 18 trong Report 7 và schema.prisma thật; nhấn mạnh UNIQUE(order_id, collaborator_id), enum kiểm soát trạng thái và các trigger SQL cấm UPDATE/DELETE/TRUNCATE trên sổ cái."
)
add_table(s, 0.60, 1.98, 12.13, [3.35, 2.65, 6.13],
          ["commissions · PostgreSQL 15", "Type", "Constraint"],
          [
              ["id", "uuid", "PK (gen_random_uuid())"],
              ["order_id · collaborator_id", "uuid · uuid", "FK → orders, users · UNIQUE(order_id, collaborator_id)"],
              ["base_commission_rate · amount", "decimal(5,2) · decimal(15,2)", "Stage 1 snapshot (10% + Tier%), unlocks after available_at (+14d)"],
              ["deal_bonus_rate · deal_bonus_status", "decimal(5,2) · DealBonusStatus", "ENUM: NONE | PENDING_KPI | QUALIFIED | FORFEITED | CLAWED_BACK"],
              ["status", "CommissionStatus", "ENUM: PENDING | APPROVED | PAID | REVERSED"],
          ], font_size=13.5, row_h=0.60)
add_text(s, 0.60, 5.72, 12.13, 1.00,
         "DB-level guards (92 Prisma migrations): CHECK(pending_balance >= 0), exclusive_deal_kpi_target_check, payouts_approval_proof_check, and BEFORE UPDATE/DELETE/TRUNCATE triggers on financial_ledgers & finance_postings (Logical ERD Figure 18–19 in Appendix A1).",
         size=13.8, color=COL_MUTED)

# 16 Traceability
s = new_slide(
    "DESIGN  ·  16  Traceability",
    "Every core rule traces from screen to service class, database table and test suite",
    "16",
    "Đọc trọn vẹn 1 hàng từ trái sang phải (khớp 1-1 với 4 workflow WF-01..WF-04) để chứng minh SRS, SDD, mã nguồn và Report 5 nhất quán 100%."
)
add_table(s, 0.60, 1.98, 12.13, [2.55, 2.40, 2.55, 2.40, 2.23],
          ["WF & Rules (BR)", "Screen", "Class", "Table", "Tests"],
          [
              ["WF-01 · BR-01 Stores & eKYC", "/admin/personnel, /admin/kyc-approval", "StoresService, KycService, RolesGuard", "stores, users, social_channels", "TC-STORE (12), TC-KYC (12), UT02/04"],
              ["WF-01 · BR-06/08/09/21 Floor, Deal & Coupon", "/merchant/products, /kol-hub, /admin/deals", "PricingService, AffiliateDealsService, Coupons", "product_variants, exclusive_deal_proposals, coupons", "TC-PROD (14), TC-DEAL (14), TC-MKT (14)"],
              ["WF-02 · BR-10/11/12 Sample & 1P Order", "/collaborator/samples, /marketing, /checkout", "SamplesService, OrdersService, self-referral.ts", "sample_product_requests, orders, click_events", "TC-SAMPLE (10), TC-ORD (14)"],
              ["WF-03 · BR-13/14a/b GHN & 14D Return", "/merchant/orders, /arbitration", "GhnService, ReturnService, return-state.machine", "orders, return_requests, commissions", "TC-RET (12), TC-ORD (14)"],
              ["WF-04 · BR-17/19/20 2-Stage & 10% PIT", "/collaborator/wallet, /admin/payouts, /finance", "CommissionCalculator, PayoutsService, Wallets", "commissions, payout_requests, finance_postings", "TC-FIN (14), TC-SEC (14)"],
          ], font_size=12.2, row_h=0.72)

# ==============================================================================
# PART 3: DEMO (17 - 20b) — 4 Locked Workflows (Merged Old 1+2 -> WF-01)
# ==============================================================================

# 17 Demo Plan
s = new_slide(
    "DEMO  ·  17  Demo Plan",
    "One KOL partnership and order travel across all four live workflows",
    "17",
    "Kể câu chuyện liên hoàn 4 workflow (gộp Flow 1+2 cũ thành WF-01; kết quả WF trước là đầu vào WF sau). Người sở hữu workflow trực tiếp demo; người thao tác tách riêng người thuyết minh. Có script reset DB sạch và video dự phòng."
)
add_flow_boxes(s, [
    ("WF-01 · Thắng", "4 Stores & eKYC (Bronze 10%) + MAP Floor, 18% Deal, NHISORA26 & Exit Guard"),
    ("WF-02 · Thịnh", "0₫ Sample (14D SLA) & 1P Order Attribution (30D Cookie, Anti-Self-Buy)"),
    ("WF-03 · Quý", "GHN Waybill Lock & 14D Return Arbitration (1-1 Exchange vs Clawback)"),
    ("WF-04 · Tuấn", "2-Stage Escrow Release, 200k Payout (−10% PIT) & CEO Ledger"),
], y=2.30, h=1.95, font_size=13.5)
add_text(s, 0.60, 4.85, 12.13, 1.30, [
    ("Seed & Reset: ", "backend/prisma/seed-runner.cjs (password injected via SCANMS_SEED_PASSWORD — no hardcoded secrets)."),
    ("Demo Accounts: ", "admin@seed.scanms.test · manager@seed.scanms.test · shop01@seed.scanms.test · kol.bronze@scanms.vn · customer01@seed.scanms.test · Live Web + Expo Mobile · Backup MP4 ready."),
], size=14.2, color=COL_MUTED, space_after=8)

# 18 Demo WF-01 (Thắng — Merged Old Flow 1 + Old Flow 2)
s = new_slide(
    "DEMO  ·  18  Demo WF-01  (Owner: Nguyễn Thành Thắng)",
    "WF-01: Provision stores, verify eKYC, govern SKU floor, approve 18% deal and issue coupon",
    "18",
    "Nguyễn Thành Thắng demo trực tiếp bằng tài khoản SYSTEM_ADMIN, SYSTEM_MANAGER, SHOP_MANAGER và COLLABORATOR (gộp Flow 1 + Flow 2 cũ). Cố ý thử tự đăng ký Shop trái phép (BR-01), nhập giá 180k < floorPrice 200k (BR-06), mã cấm 'ADMIN' (BR-09) và kết thúc hợp tác khi còn blocker (BR-21)."
)
add_flow_boxes(s, [
    ("Trigger", "Store/eKYC setup & SKU / AI Radar"),
    ("Screens", "/admin/personnel · /kyc · /products · /kol-hub"),
    ("Rules", "BR-01 · BR-06 Floor · BR-08 >16% · BR-09/21"),
    ("Result", "Bronze 10%, 18% Deal & NHISORA26 live"),
], y=1.98, h=1.35, font_size=13.5)
add_table(s, 0.60, 3.82, 12.13, [2.10, 10.03], None, [
    ["State", "KycStatus: UNVERIFIED → VERIFIED (Bronze 10%)  ·  Deal: PENDING → PENDING_ADMIN (>16%) → APPROVED  ·  Coupon NHISORA26: ACTIVE"],
    ["Exception", "Public Shop signup blocked (BR-01); price 180k < floorPrice 200k refused 400 (BR-06); End Cooperation blocked by 4-Blocker Guard (BR-21)"],
    ["Evidence", "Sora Skincare store · Verified KOL · Approved 18% Deal · Coupon NHISORA26 (−15%, cap 50k) · TC-STORE, TC-KYC, TC-PROD, TC-DEAL, TC-MKT"],
], font_size=13.3, row_h=0.72, kv_mode=True)

# 19 Demo WF-02 (Thịnh — Old Flow 3: 0 VND Samples & 1P Order Attribution)
s = new_slide(
    "DEMO  ·  19  Demo WF-02  (Owner: Phan Xuân Thịnh)",
    "WF-02: Fulfill 0 VND sample under 14D SLA and attribute 1P order with anti-self-buy guard",
    "19",
    "Phan Xuân Thịnh demo trực tiếp bằng tài khoản COLLABORATOR, SHOP_MANAGER và CUSTOMER (Flow 3 cũ). Đi luồng mượn mẫu 0₫ + nộp link review SLA 14 ngày (BR-10), khách bấm /r/:code áp mã NHISORA26 (BR-11), rồi cố ý để KOL tự đặt mua để thấy hoa hồng bị khóa về 0₫ và ghi nhận Fraud (BR-12)."
)
add_flow_boxes(s, [
    ("Trigger", "0₫ Sample request & /r/:code click"),
    ("Screens", "/collaborator/samples · /marketing · /checkout"),
    ("Rules", "BR-10 14D SLA · BR-11 30D · BR-12 Self-Buy"),
    ("Result", "Sample reviewed · Paid 1P order attributed"),
], y=1.98, h=1.35, font_size=13.5)
add_table(s, 0.60, 3.82, 12.13, [2.10, 10.03], None, [
    ["State", "Sample: REQUESTED → SHIPPED → DELIVERED (14D SLA) → COMPLETED  ·  Order: PAID with 30D cookie & NHISORA26 attribution"],
    ["Exception", "Overdue unreviewed sample locks future sample requests (BR-10); KOL self-purchase strips commission to 0₫ & logs Fraud (BR-12)"],
    ["Evidence", "Sample SEED-001 + submitted TikTok/YouTube review URL · Attributed Order + PayOS VietQR receipt · TC-SAMPLE (10), TC-ORD (14)"],
], font_size=13.3, row_h=0.72, kv_mode=True)

# 20 Demo WF-03 (Quý — Old Flow 4: GHN Delivery & 14D Return Arbitration)
s = new_slide(
    "DEMO  ·  20  Demo WF-03  (Owner: Nguyễn Phú Quý)",
    "WF-03: Ship via locked GHN waybill and arbitrate 14D returns (exchange vs clawback)",
    "20",
    "Nguyễn Phú Quý demo trực tiếp bằng tài khoản SHOP_MANAGER, CUSTOMER và SYSTEM_MANAGER (Flow 4 cũ). Tạo vận đơn GHN chống trùng (BR-13), nhận hàng mở đồng hồ 14 ngày, so sánh Đổi 1-1 giữ 100% thù lao (BR-14a) với Hoàn tiền kích hoạt Clawback Pro-rata về 0₫ (BR-14b)."
)
add_flow_boxes(s, [
    ("Trigger", "Paid order confirm & return claim ≤14d"),
    ("Screens", "/merchant/orders · /orders · /arbitration"),
    ("Rules", "BR-13 GHN Lock · BR-14 Video · BR-14a/b"),
    ("Result", "GHN delivered · Exchange vs Clawback"),
], y=1.98, h=1.35, font_size=13.8)
add_table(s, 0.60, 3.82, 12.13, [2.10, 10.03], None, [
    ["State", "Order: PAID → SHIPPING (GHN pg_advisory_lock) → DELIVERED (14D clock)  ·  Return: 1-1 Exchange (keep 100%) vs Refund (CLAWED_BACK)"],
    ["Exception", "Duplicate GHN print blocked (BR-13); Return claim without unboxing video refused (BR-14); Refund ≤14d executes Pro-rata Clawback to 0₫ (BR-14b)"],
    ["Evidence", "GHN waybill (e.g. LYUUEC) · Return #DH-2026-471A9F05 (54,000₫ pro-rata clawback badge) · TC-ORD (14), TC-RET (12)"],
], font_size=13.3, row_h=0.72, kv_mode=True)

# 20b Demo WF-04 (Tuấn)
s = new_slide(
    "DEMO  ·  20b  Demo WF-04  (Owner: Nguyễn Đình Tuấn)",
    "WF-04: Two-stage escrow settles into a row-locked 10% PIT payout and executive ledger",
    "20b",
    "Nguyễn Đình Tuấn demo trực tiếp bằng tài khoản COLLABORATOR, SYSTEM_MANAGER và SYSTEM_ADMIN. Cố ý nhập rút 50k (<200k tối thiểu — BR-20) để thấy chặn đỏ, rồi rút 200k bóc tách -20k thuế TNCN (BR-19), duyệt UNC và đối soát Executive Ledger."
)
add_flow_boxes(s, [
    ("Trigger", "Clean order ≥14d · KPI · Withdraw ≥200k"),
    ("Screens", "/collaborator/wallet · /admin/payouts · /finance"),
    ("Rules", "BR-17 Non-Stack · BR-19 PIT · BR-20 Lock"),
    ("Result", "180k net paid · Ledger reconciled"),
], y=1.98, h=1.35, font_size=14)
add_table(s, 0.60, 3.82, 12.13, [2.10, 10.03], None, [
    ["State", "Commission: PENDING → APPROVED (10%+Tier) & PENDING_KPI → QUALIFIED (Diff)  ·  Payout: PENDING → APPROVED (90% net, 10% PIT)"],
    ["Exception", "Withdrawal 50,000₫ (< 200,000₫ min) blocked inline (BR-20); 20 parallel withdrawal calls serialized with 0 negative balance (DEF-04)"],
    ["Evidence", "4-bucket KOL wallet (Figure 237) · 200k gross − 20k PIT = 180k net · Payout + UNC (Figure 257/263) · TC-FIN (14), TC-SEC (14)"],
], font_size=13.5, row_h=0.72, kv_mode=True)

# ==============================================================================
# PART 4: PROOF (21 - 24)
# ==============================================================================

# 21 Testing (Official Report 7 Figure 206 Test Statistics + Honest CI/Local Summary!)
s = new_slide(
    "PROOF  ·  21  Testing",
    "Formal suites pass 100% after closing eight Round-1 defects; CI guards unit tests and builds",
    "21",
    "Trái: Ảnh gốc Figure 206 từ Report 7 (154/154 System Test qua 12 module). Phải: Tóm tắt trung thực từng test level khớp Report 5, Report 7 và .github/workflows/ci.yml (nêu rõ 2 env fail trên Web local và 0 lỗi Critical/Major)."
)
add_image_fit(s, os.path.join(R7, "fig206_system_test_stats.png"), 0.55, 1.98, 7.15, 4.72, border_rgb=COL_BORDER)
add_table(s, 7.95, 1.98, 4.78, [1.55, 3.23],
          ["Level", "Verified Result & Scope"],
          [
              ["Unit (CI)", "99/99 formal (UT01–24) · 2,087/2,146 Jest (0 fail, ci.yml)"],
              ["Integration", "15 backend E2E specs + 20-call row-lock stress (local DB)"],
              ["System", "154/154 pass across 12 modules · 8/8 R1 defects closed"],
              ["Web & Mobile", "115/115 Mobile pass · Web: 306 pass, 137 skip, 2 env fail"],
              ["UAT (4 WFs)", "WF-01..WF-04 main & exception pass on Web + Mobile"],
          ], font_size=11.8, row_h=0.64)
add_text(s, 7.95, 5.95, 4.78, 0.78,
         "100% formal pass (253/253) · 0 open Critical/Major · 2 Web fails are headless env-only (Appendix A5)",
         size=12.5, color=COL_ACCENT, bold=True)

# 22 Achievements
s = new_slide(
    "PROOF  ·  22  Achievements",
    "Every committed Report 7 objective is verified against code and test evidence",
    "22",
    "Đọc từng mục tiêu cam kết trong Report 7 §II.1.2 đối chiếu với kết quả đo được và minh chứng có nguồn rõ ràng."
)
add_table(s, 0.60, 1.98, 12.13, [3.10, 2.95, 3.25, 2.83],
          ["Report 7 Objective (§II.1.2)", "Target", "Result", "Evidence"],
          [
              ["On-schedule Web, API & Mobile delivery", "Deliver full monorepo (Sep–Dec 2026)", "Met: 88 Web + 46 Mobile screens, 27 modules, 57 active tables", "Git repo · Ubuntu VPS Docker"],
              ["Feature & Business Rule coverage", "30 features (FE-01..30) & 22 BRs under 5-role RBAC", "Met: 100% implemented across 40 REST controllers", "Report 7 §III–V & Traceability"],
              ["Accounting & margin accuracy", "100% accuracy: floorPrice, ≤25% 2-stage, Clawback, 10% PIT", "Met: DB triggers, row locks & non-stacking policy", "TC-PROD, TC-FIN, TC-SEC (100%)"],
              ["Final release quality gate", "100% regression pass, 0 open Critical/High defects", "Met: 253/253 formal pass, 8/8 Round-1 defects closed", "Report 5 Workbook & CI"],
          ], font_size=13, row_h=0.78)
add_text(s, 0.60, 5.98, 12.13, 0.55,
         "Ubuntu VPS + Docker Compose (Caddy 2 / Nginx / NestJS / Supabase)  ·  github.com/thang-nt25/SCANMS-project-capstone-fall26",
         size=14.5, color=COL_MUTED)

# 23 Limitations & Next Steps
s = new_slide(
    "PROOF  ·  23  Limitations & Next Steps",
    "Four scoped limitations remain, each with a concrete production path",
    "23",
    "Chủ động nêu giới hạn trích từ Report 7 §I.6.2 (LI-01..LI-06) trước khi bị hỏi: tác động thực tế và bước tiếp theo cụ thể."
)
add_table(s, 0.60, 1.98, 12.13, [3.55, 4.15, 4.43],
          ["Limitation (Report 7 §I.6.2)", "Effect", "Next step"],
          [
              ["BIDV / Napas 24/7 runs in sandbox (LI-03)", "Accountant attaches UNC bank bill; no live commercial mTLS transfer", "Integrate licensed corporate bank Host-to-Host API post-KYC"],
              ["Domestic VND & GHN carrier only (LI-01/02)", "Limits cross-border brand expansion and multi-carrier shipping", "Abstract FX & carrier adapter ports for multi-carrier rollout"],
              ["Manual Shop audit of sample review URLs (LI-06)", "14D sample video verification requires Shop Manager inspection", "Connect TikTok / YouTube Creator APIs for automated proof checks"],
              ["Online-only sync & local-only E2E CI (LI-05)", "Mobile requires active network; E2E/Web tests run outside GitHub CI", "Add Expo offline read cache & extend ci.yml with Postgres E2E job"],
          ], font_size=13.5, row_h=0.78)

# 24 Conclusion
s = new_slide(
    "PROOF  ·  24  Conclusion",
    "SCANMS turns fragmented creator selling into one audited, enterprise-owned affiliate system",
    "24",
    "Ba câu chốt, cảm ơn Hội đồng và GVHD, mời Hội đồng đặt câu hỏi. Giữ nguyên slide này trên màn hình trong suốt phần Q&A."
)
w3 = (12.13 - 0.64) / 3
add_card(s, 0.60, 2.05, w3, 3.25, "Problem solved", [
    "In-house 4-store governance (no open marketplace fees)",
    "Mandatory floorPrice, ≤25% cap & 4-blocker exit",
    "14-day 1-1 Exchange vs Refund Clawback",
], title_size=18, body_size=14.2)
add_card(s, 0.60 + w3 + 0.32, 2.05, w3, 3.25, "Working product", [
    "WF-01 to WF-04 live across Web SPA & Expo Mobile",
    "27 NestJS modules · 57 active Postgres tables",
    "Ubuntu VPS Docker + deterministic seed & reset",
], title_size=18, body_size=14.2)
add_card(s, 0.60 + 2 * (w3 + 0.32), 2.05, w3, 3.25, "Verified result", [
    "253/253 formal Report 5 test cases pass (100%)",
    "2,087 Jest unit tests pass in CI · 0 open Critical/High",
    "DB triggers & row locks guard every VND",
], title_size=18, body_size=14.2)
add_text(s, 0.60, 5.75, 12.13, 0.55,
         "Repository: github.com/thang-nt25/SCANMS-project-capstone-fall26   ·   Report 7: docs/FA26SE032_HCM_GFA26SE032_Report7_Final_Project_Report/",
         size=14.5, color=COL_MUTED)

# ==============================================================================
# PART 5: APPENDIX (25 Index + A1 - A6 Official Visual Backup Slides)
# ==============================================================================

# 25 Appendix Index
s = new_slide(
    "APPENDIX  ·  25  Appendix",
    "Backup slides, opened only when asked",
    "25",
    "Không trình chiếu. Mỗi slide phụ lục dùng trực tiếp hình ảnh gốc từ Report 7 và Defense Slides để trả lời ngay khi hội đồng hỏi sâu (gồm cả 2 mục tùy chọn Conceptual ERD và Sequence Diagram chuyển từ phần Design)."
)
add_table(s, 0.60, 1.98, 12.13, [3.35, 6.28, 2.50],
          ["Backup slide", "Opens when the council asks about", "Owner"],
          [
              ["A1 Full ERD (Fig. 9 & 18) & DB Triggers", "Master 57-entity Conceptual ERD, Logical commissions schema & SQL triggers", "Nguyễn Thành Thắng"],
              ["A2 Architecture Detail & Background Jobs", "Multi-tier Ubuntu VPS/Caddy/MiniLM ONNX diagram & 6 recurring/event jobs", "Nguyễn Đình Tuấn"],
              ["A3 Commission Ceiling Chart & Aux Flows", "25% Cap chart, 1M₫ non-stacking example, FR-09, Live +2% & Sponsorships", "Nguyễn Đình Tuấn"],
              ["A4 Review 2 (9/9) & Guarded Exit (BR-21)", "How all 9 Review 2 comments, 4 abolished modules & 4-blocker exit work", "Nguyễn Thành Thắng"],
              ["A5 Coverage & 8 Closed Defects (Fig. 207)", "Monorepo test coverage chart & all 8 Round-1 closed defects (DEF-01..08)", "Nguyễn Phú Quý"],
              ["A6 Latest Web & Mobile Screens (Report 7)", "Executive Ledger, Shop KOL Hub & Mobile Deal Chat (Figures 245, 263, 279)", "Phan Xuân Thịnh"],
              ["A7 Sequence Diagram – Withdrawal (Fig. 201)", "Row-locked withdrawal BR-20 transaction, alt Invalid branch & 10% PIT preview", "Nguyễn Đình Tuấn"],
          ], font_size=12.6, row_h=0.58)

# A1 Full Conceptual ERD (Figure 9) & Logical Commissions (Figure 18)
s = new_slide(
    "APPENDIX  ·  A1  Full Conceptual & Logical ERD (Report 7 Fig. 9 & 18)",
    "Master 57-entity Conceptual ERD and Logical Commission schema",
    "A1",
    "Phụ lục A1 (Thắng phụ trách): Hình gốc Figure 9 (57 thực thể) và Figure 18 (Logical ERD Commissions) từ Report 7."
)
add_image_fit(s, os.path.join(R7, "fig009_conceptual_erd.png"), 0.55, 1.95, 6.20, 4.65, border_rgb=COL_BORDER)
add_image_fit(s, os.path.join(R7, "fig018_logical_erd_commissions.png"), 6.95, 1.95, 5.80, 4.65, border_rgb=COL_BORDER)
add_text(s, 0.55, 6.68, 12.20, 0.35,
         "Immutable SQL triggers: financial_ledgers_no_update_delete · financial_ledgers_no_truncate · finance_postings_immutable (92 Prisma migrations)",
         size=12.5, color=COL_MUTED)

# A2 Detailed Architecture (old_s09) & 6 Recurring / Event Background Jobs
s = new_slide(
    "APPENDIX  ·  A2  Multi-Tier Architecture & Background Jobs",
    "Ubuntu VPS / Caddy 2 / MiniLM ONNX topology and six background workers",
    "A2",
    "Phụ lục A2 (Tuấn phụ trách): Hình kiến trúc Multi-Tier Modular Monolith (Slide 9 cũ) + 6 recurring/event-driven background jobs."
)
add_image_fit(s, os.path.join(R7, "old_s09_architecture_overview.png"), 0.55, 1.98, 7.65, 4.70, border_rgb=COL_BORDER)
add_text(s, 8.45, 2.00, 4.30, 4.70, [
    ("1. Commission Reconciler (1m): ", "Releases Stage 1 (10%+Tier) past 14d."),
    ("2. Deal KPI Settlement (02:00): ", "Releases or forfeits Stage 2 KPI escrow."),
    ("3. Return & Inspection SLA (1/10m): ", "Enforces 14D buyer & 48h Shop SLAs."),
    ("4. Sample 14D SLA Watch: ", "Reminds & locks overdue borrowers."),
    ("5. PayOS Poller (60s + HMAC): ", "Confirms VietQR checkouts & top-ups."),
    ("6. Order Receipt Queue (5s): ", "Dispatches queued email receipts."),
], size=13.2, space_after=9)

# A3 Governance & Commission Ceiling Chart (old_s05) + Worked 1M₫ Math + Auxiliary
s = new_slide(
    "APPENDIX  ·  A3  Commission Ceiling, Worked Math & Auxiliary Flows",
    "25% hard cap non-stacking math (1,000,000₫ · Gold +2% · 18% Deal) and auxiliary features",
    "A3",
    "Phụ lục A3 (Tuấn phụ trách): Biểu đồ Governance & 25% Ceiling từ Defense Slides cũ + bảng ví dụ 1.000.000₫ (120k + 60k = 180k, không phải 200k) và 3 tính năng phụ trợ."
)
add_image_fit(s, os.path.join(R7, "old_s05_governance_commission_chart.png"), 0.55, 1.95, 12.20, 2.55, border_rgb=COL_BORDER)
add_table(s, 0.55, 4.62, 12.20, [2.55, 3.85, 1.85, 3.95],
          ["Stage / Bucket", "Formula (Non-Stacking)", "Amount", "Rule"],
          [
              ["Stage 1 (14D Hold)", "10% Base (100k) + 2% Gold (20k)", "120,000 ₫", "Unlocks 14d post-DELIVERED (BR-17)"],
              ["Stage 2 (KPI Diff)", "18% Deal − (10% + 2% Gold) = 6%", "60,000 ₫", "Unlocks on 100% targetOrders; else FORFEITED"],
              ["Total & 10% PIT", "180k gross − 18k PIT (10%) = 162k net", "162,000 ₫", "Aux: FR-09 Milestone · Live +2% (≤25%) · Sponsorships"],
          ], font_size=12.5, row_h=0.50)

# A4 Review 2 (9/9) Resolution & 4-Blocker Guarded Cooperation Exit (BR-21)
s = new_slide(
    "APPENDIX  ·  A4  Review 2 (9/9) Resolution & Guarded Exit (BR-21)",
    "All nine Review 2 comments resolved; four legacy modules abolished; BR-21 exit guard enforced",
    "A4",
    "Phụ lục A4 (Thắng phụ trách): Giải trình 9/9 nhận xét Review 2, 4 chức năng bãi bỏ và chốt chặn BR-21 (4-Blocker Guarded Cooperation Exit)."
)
add_table(s, 0.60, 1.98, 12.13, [3.55, 8.58],
          ["Governance Area", "Implemented Resolution in Final System"],
          [
              ["In-House Model & 4 Abolished Scopes", "4 corporate stores only (Admin-created). Removed open shop signup, StoreWallet payouts, static Media Hub, legacy mass promos & platform/public vouchers."],
              ["Guarded Cooperation Exit (BR-21)", "Ending Shop–KOL cooperation runs a 4-blocker precheck: active deals, pending KPI escrow, open 0₫ samples & active vanity coupons."],
              ["Commission & 14-Day Alignment", "Non-stacking 2-stage formula (≤25% cap); unified 14-day hold matching return warranty; fixed DEF-05 Stage 2 tier subtraction."],
              ["4 Integrated Workflows (1 Owner)", "WF-01 (Thắng) · WF-02 (Thịnh) · WF-03 (Quý) · WF-04 (Tuấn) — eKYC and Payouts integrated end-to-end."],
              ["Legacy Code Note (Transparent)", "Deprecated KycService shop-upgrade methods & legacy enums remain isolated from active routes and scheduled for final cleanup."],
          ], font_size=12.8, row_h=0.74)

# A5 Automated Coverage & 8 Closed Defects (Official Report 7 Figure 207!)
s = new_slide(
    "APPENDIX  ·  A5  Coverage & Closed Round-1 Defects (Report 7 Fig. 207)",
    "Monorepo automated test coverage and all eight Round-1 defects closed in Round 2",
    "A5",
    "Phụ lục A5 (Quý phụ trách): Hình gốc Figure 207 từ Report 7 minh chứng chi tiết độ phủ kiểm thử tự động và toàn bộ 8 lỗi Round 1 (DEF-01..DEF-08) đã đóng."
)
add_image_fit(s, os.path.join(R7, "fig207_automated_coverage_defects.png"), 0.55, 1.95, 12.20, 4.90, border_rgb=COL_BORDER)

# A6 Latest Web & Mobile Screens from Report 7 (Figures 245, 263, 279)
s = new_slide(
    "APPENDIX  ·  A6  Latest Web & Mobile Screens (Report 7 Fig. 245, 263, 279)",
    "Shop KOL Hub Chat, Executive Payout/Ledger Console and Mobile Negotiation Thread",
    "A6",
    "Phụ lục A6 (Thịnh phụ trách): Bộ 3 ảnh thật mới nhất từ Report 7 (KOL Hub Chat, Trung tâm Quyết toán & Thuế 10% TNCN, và ứng dụng Mobile Expo SDK 58)."
)
add_image_fit(s, os.path.join(R7, "fig245_web_shop_kol_hub.png"), 0.55, 2.00, 4.95, 4.15, border_rgb=COL_BORDER)
add_image_fit(s, os.path.join(R7, "fig263_web_exec_ledger.png"), 5.65, 2.00, 4.95, 4.15, border_rgb=COL_BORDER)
add_image_fit(s, os.path.join(R7, "fig279_mobile_chat_deal_card.png"), 10.75, 2.00, 2.00, 4.15, border_rgb=COL_BORDER)
add_text(s, 0.55, 6.28, 12.20, 0.55,
         "Left: Shop Manager KOL Hub & Realtime Deal Chat (Fig. 245)  ·  Center: Admin Payout & 10% PIT Console (Fig. 263)  ·  Right: Expo Mobile Deal Card (Fig. 279)",
         size=13, color=COL_MUTED)

# A7 Sequence Diagram (Optional Guideline Slide 12 — moved from Design to Appendix)
s = new_slide(
    "APPENDIX  ·  A7  Sequence Diagram – Row-Locked Withdrawal (Report 7 Fig. 201)",
    "Row-locked withdrawal checks BR-20 inside the transaction and previews 10% PIT",
    "A7",
    "Phụ lục A7 (Tuấn phụ trách): Hình UML 2.5 gốc Figure 201 từ Report 7 (Submit Row-Locked Withdrawal >= 200,000 VND). Chuyển từ slide 12 tùy chọn sang phụ lục để tinh gọn phần Design."
)
add_image_fit(s, os.path.join(R7, "fig201_seq_withdrawal.png"), 0.55, 1.98, 8.20, 4.75, border_rgb=COL_BORDER)
add_text(s, 9.00, 2.02, 3.75, 4.65, [
    ("Concurrency guard (BR-20): ", "WalletsService acquires SELECT ... FOR UPDATE, serializing 20 parallel withdrawal requests with 0 negative balance (DEF-04)."),
    ("Error branch (alt Invalid): ", "Amounts < 200,000₫ or exceeding availableBalance roll back cleanly and return HTTP 400."),
    ("10% PIT & Proof (BR-19): ", "PayoutTaxService.calculateTax() withholds flat 10% PIT; admin-payouts.controller.ts enforces UNC receipt proof before APPROVED."),
], size=13.8, space_after=13)

prs.save(OUT_PPTX)
print(f"Saved {OUT_PPTX} with {len(prs.slides)} slides.")
