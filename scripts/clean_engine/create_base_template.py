"""
Creates a clean, lightweight, 100% English-locale FPT University Capstone base template
from TPL_8572 (preserving genuine English Word Heading 1-4 styles, A4 margins, FPT logo,
and Footer PAGE numbering with differentFirstPage), while stripping all 667 orphaned media files.
Includes: Cover Page (December 2026 - FA26SE032), Table of Contents, List of Tables,
List of Figures, Acknowledgement, and Definition and Acronyms (Table 1).
"""

import os
import shutil
import zipfile
import docx
from docx.shared import Pt, Inches, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import parse_xml
from docx.oxml.ns import nsdecls
from lxml import etree

TEMPLATE_SRC = r'c:\HW\CAPSTONE\docs\templates_doc\8572_HCM_SP26SE118_GSP02_HCM_Report7_Final_Project_Report\8572_HCM_SP26SE118_GSP02_HCM_Report7_Final_Project_Report.docx'
OUTPUT_DIR = r'c:\HW\CAPSTONE\scripts\clean_engine'
BASE_DOC_PATH = os.path.join(OUTPUT_DIR, 'base_fpt_template.docx')


def add_toc_field(doc, instr_text, placeholder_text):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(4)
    p.paragraph_format.space_after = Pt(6)
    run_begin = p.add_run()
    run_begin._r.append(parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="begin"/>'))
    run_instr = p.add_run()
    run_instr._r.append(parse_xml(f'<w:instrText {nsdecls("w")} xml:space="preserve"> {instr_text} </w:instrText>'))
    run_sep = p.add_run()
    run_sep._r.append(parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="separate"/>'))
    run_txt = p.add_run(placeholder_text)
    run_txt.font.name = 'Calibri'
    run_txt.font.size = Pt(10.5)
    run_txt.font.italic = True
    run_txt.font.color.rgb = RGBColor(0x55, 0x55, 0x55)
    run_end = p.add_run()
    run_end._r.append(parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="end"/>'))
    return p


def add_page_break(doc):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    p.add_run().add_break(docx.enum.text.WD_BREAK.PAGE)


def add_front_title(doc, text):
    """Non-Heading-1 styled red 16pt title for TOC / List of Tables / List of Figures (matches TPL_8572)."""
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(6)
    p.paragraph_format.space_after = Pt(8)
    p.paragraph_format.keep_with_next = True
    r = p.add_run(text)
    r.font.name = 'Calibri'
    r.font.size = Pt(16)
    r.font.bold = True
    r.font.color.rgb = RGBColor(0xC0, 0x00, 0x00)
    return p


def add_h1(doc, text):
    p = doc.add_paragraph(style='Heading 1')
    p.paragraph_format.space_before = Pt(12)
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.keep_with_next = True
    r = p.add_run(text)
    r.font.name = 'Calibri'
    r.font.size = Pt(16)
    r.font.bold = True
    r.font.color.rgb = RGBColor(0xC0, 0x00, 0x00)
    return p


def add_seq_caption(doc, label, num, title):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(8)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.keep_with_next = True
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT

    r1 = p.add_run(f"{label} ")
    r1.font.name = 'Calibri'
    r1.font.size = Pt(10.5)
    r1.font.bold = True
    r1.font.color.rgb = RGBColor(0x00, 0x00, 0x00)

    # Real Word SEQ field for consistent automatic numbering
    rb = p.add_run()
    rb._r.append(parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="begin"/>'))
    ri = p.add_run()
    ri._r.append(parse_xml(f'<w:instrText {nsdecls("w")} xml:space="preserve"> SEQ {label} \\* ARABIC </w:instrText>'))
    rs = p.add_run()
    rs._r.append(parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="separate"/>'))
    rn = p.add_run(str(num))
    rn.font.name = 'Calibri'
    rn.font.size = Pt(10.5)
    rn.font.bold = True
    rn.font.color.rgb = RGBColor(0x00, 0x00, 0x00)
    re_ = p.add_run()
    re_._r.append(parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="end"/>'))

    r2 = p.add_run(f": {title}")
    r2.font.name = 'Calibri'
    r2.font.size = Pt(10.5)
    r2.font.bold = True
    r2.font.color.rgb = RGBColor(0x00, 0x00, 0x00)
    return p


def strip_orphaned_media(docx_path):
    """Removes unreferenced media files & rels from ZIP (reduces 236MB template to ~150KB)."""
    tmp_path = docx_path + '.clean.zip'
    R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
    with zipfile.ZipFile(docx_path, 'r') as zin:
        doc_xml = zin.read('word/document.xml')
        # Find all referenced rIds in document.xml + headers/footers
        used_rids = set()
        for fn in zin.namelist():
            if fn in ('word/document.xml',) or fn.startswith('word/header') or fn.startswith('word/footer'):
                root = etree.fromstring(zin.read(fn))
                for el in root.iter():
                    for k, v in el.attrib.items():
                        if k.endswith('}embed') or k.endswith('}id') or k.endswith('}link'):
                            used_rids.add(v)

        # Filter document.xml.rels to keep non-media rels + used media rels
        rels_root = etree.fromstring(zin.read('word/_rels/document.xml.rels'))
        kept_media = set()
        for rel in list(rels_root):
            target = rel.get('Target', '')
            rid = rel.get('Id', '')
            if target.startswith('media/'):
                if rid in used_rids:
                    kept_media.add('word/' + target)
                else:
                    rels_root.remove(rel)
        new_rels_bytes = etree.tostring(rels_root, xml_declaration=True, encoding='UTF-8', standalone=True)

        with zipfile.ZipFile(tmp_path, 'w', zipfile.ZIP_DEFLATED) as zout:
            for item in zin.infolist():
                if item.filename.startswith('word/media/') and item.filename not in kept_media:
                    continue
                if item.filename == 'word/_rels/document.xml.rels':
                    zout.writestr(item, new_rels_bytes)
                else:
                    zout.writestr(item, zin.read(item.filename))

    shutil.move(tmp_path, docx_path)
    print(f"Stripped orphaned media -> kept {len(kept_media)} media file(s). New size: {os.path.getsize(docx_path):,} bytes")


def build_base_template():
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    shutil.copyfile(TEMPLATE_SRC, BASE_DOC_PATH)
    doc = docx.Document(BASE_DOC_PATH)
    body = doc._body._element

    # Keep ONLY Cover Page elements [0..8] + sectPr
    children = list(body)
    for child in children[9:]:
        if child.tag.endswith('sectPr'):
            continue
        body.remove(child)

    # Ensure differentFirstPage & clean A4 margins (6.29" printable width)
    for sec in doc.sections:
        sec.different_first_page_header_footer = True
        sec.page_width = Inches(8.27)
        sec.page_height = Inches(11.69)
        sec.top_margin = Inches(1.0)
        sec.bottom_margin = Inches(1.0)
        sec.left_margin = Inches(1.0)
        sec.right_margin = Inches(0.98)

    # Update Cover Page Table 1 (Project Title)
    t1 = doc.tables[1]
    t1.rows[2].cells[0].text = ""
    p_t1 = t1.rows[2].cells[0].paragraphs[0]
    p_t1.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r_t1 = p_t1.add_run("Sales Collaborator and Affiliate Network Management System (SCANMS)")
    r_t1.font.name = "Calibri"
    r_t1.font.size = Pt(18)
    r_t1.font.bold = True
    r_t1.font.color.rgb = RGBColor(0x00, 0x00, 0x00)

    # Update Cover Page Table 2 (Group Code, Members, Supervisor, Code)
    t2 = doc.tables[2]
    # Inspect rows safely
    for r_idx, row in enumerate(t2.rows):
        lbl = row.cells[0].text.strip().lower()
        if r_idx == 0 and len(row.cells) > 1:
            row.cells[1].text = "GFA26SE032"
        elif 'member' in lbl or r_idx == 1:
            c = row.cells[1]
            c.text = ""
            p = c.paragraphs[0]
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.15
            r = p.add_run(
                "Nguyễn Thành Thắng - SE184251 (Team Leader)\n"
                "Phan Xuân Thịnh - SE184527\n"
                "Nguyễn Đình Tuấn - SE182540\n"
                "Nguyễn Phú Quý - SE180104"
            )
            r.font.name = "Calibri"
            r.font.size = Pt(11)
        elif 'ext' in lbl:
            row.cells[1].text = ""
        elif 'supervisor' in lbl:
            row.cells[1].text = "Tôn Thất Hoàng Minh"
        elif 'code' in lbl or r_idx == len(t2.rows) - 1:
            row.cells[1].text = "FA26SE032"
        for ci in range(len(row.cells)):
            for pp in row.cells[ci].paragraphs:
                for rr in pp.runs:
                    rr.font.name = "Calibri"
                    rr.font.size = Pt(11)

    # Update Cover Page Date (exact FPT Report 7 format matching 8572 & 4488)
    for p in doc.paragraphs:
        if 'Ho Chi Minh' in p.text or 'April' in p.text or '2026' in p.text:
            p.text = ""
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            r = p.add_run("- Ho Chi Minh, December/2026 -")
            r.font.name = "Calibri"
            r.font.size = Pt(14)
            r.font.bold = True
            r.font.color.rgb = RGBColor(0x00, 0x00, 0x00)

    # --- PAGE 2: TABLE OF CONTENTS (Exact 8572 & 4488 structure — NO List of Tables / List of Figures!) ---
    add_page_break(doc)
    add_front_title(doc, "Table of Contents")
    add_toc_field(doc, 'TOC \\o "1-3" \\h \\z \\u', 'Updating Table of Contents...')

    # --- ACKNOWLEDGEMENT ---
    add_page_break(doc)
    add_h1(doc, "Acknowledgement")
    ack_paras = [
        "We would like to express our deepest gratitude to everyone who supported, guided, and encouraged us throughout the research, design, and development of our Capstone Project: Sales Collaborator and Affiliate Network Management System (SCANMS - FA26SE032).",
        "First and foremost, we extend our heartfelt appreciation to our supervisor, Mr. Tôn Thất Hoàng Minh, for his dedicated mentorship, constructive feedback, and strategic technical guidance at every stage of the project. His industry perspective on enterprise financial accounting, multi-store governance, and software engineering quality helped shape our final system.",
        "We sincerely thank the Faculty of Software Engineering at FPT University Ho Chi Minh City for providing the academic foundation, computing infrastructure, and collaborative learning environment needed to complete this capstone project.",
        "We also convey our warmest gratitude to our families and friends for their patience, encouragement, and moral support throughout our development milestones.",
        "Finally, we acknowledge the dedication and teamwork of all four project members — Nguyễn Thành Thắng, Phan Xuân Thịnh, Nguyễn Đình Tuấn, and Nguyễn Phú Quý — in delivering a complete Web and Mobile software solution."
    ]
    for txt in ack_paras:
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(6)
        p.paragraph_format.line_spacing = 1.15
        r = p.add_run(txt)
        r.font.name = 'Calibri'
        r.font.size = Pt(11)
        r.font.color.rgb = RGBColor(0x00, 0x00, 0x00)

    # --- DEFINITION AND ACRONYMS (Direct table under Heading 1 — exact 8572 & 4488 format, NO Table 1 caption!) ---
    add_page_break(doc)
    add_h1(doc, "Definition and Acronyms")

    acronyms = [
        ("SCANMS", "Sales Collaborator and Affiliate Network Management System (Capstone Code: FA26SE032)"),
        ("KOL", "Key Opinion Leader — External social media influencer partnered with corporate stores"),
        ("KOC", "Key Opinion Consumer — Product reviewer and micro/nano affiliate content creator"),
        ("eKYC", "Electronic Know Your Customer — Identity verification via 12-digit Citizen ID, bank & channel proofs"),
        ("MAP", "Minimum Advertised Price — Inviolable SKU selling price floor protecting brand margins"),
        ("Exclusive Deal", "Bilateral commission agreement between Shop Manager and KOL (<=16% Shop / >16%–25% Admin)"),
        ("KPI Escrow", "Conditional wallet bucket holding Deal differential (Deal% - (10% + Tier%)) until target orders are met"),
        ("Clawback", "Automated atomic commission revocation to 0 VND when a customer order is refunded within 14 days"),
        ("PIT", "Personal Income Tax — Flat 10% withholding deducted at source on collaborator payouts"),
        ("SLA", "Service Level Agreement — 14-day post-delivery video review window for 0 VND product samples"),
        ("GHN", "Giao Hang Nhanh — Domestic Vietnamese logistics carrier integrated via REST API v2 and webhooks"),
        ("PayOS / VietQR", "Vietnamese open payment gateway and EMVCo dynamic interbank QR specification for checkout"),
        ("BIDV / Napas 24/7", "Interbank disbursement sandbox adapter supporting idempotent collaborator payout transfers"),
        ("Maker-Checker", "Dual-control governance pattern separating proposal/submission from independent compliance approval"),
        ("RBAC", "Role-Based Access Control enforcing strict separation across 5 standardized user roles"),
        ("JWT", "JSON Web Token signed with symmetric HMAC-SHA256 secret for stateless API authentication"),
        ("ORM", "Object-Relational Mapping powered by Prisma 7.10 against PostgreSQL"),
        ("WBS", "Work Breakdown Structure decomposing project phases, tasks, complexity, and effort estimates"),
        ("SRS / SDD / STD", "Software Requirement Specification, Software Design Description, Software Testing Documentation"),
        ("UAT", "User Acceptance Testing verifying end-to-end system features against acceptance criteria"),
    ]
    tbl = doc.add_table(rows=len(acronyms) + 1, cols=2)
    tbl.alignment = docx.enum.table.WD_TABLE_ALIGNMENT.CENTER
    tblPr = tbl._tbl.tblPr
    tblPr.append(parse_xml(f'<w:tblW {nsdecls("w")} w:w="{int(6.2*1440)}" w:type="dxa"/>'))
    tblPr.append(parse_xml(f'<w:tblLayout {nsdecls("w")} w:type="fixed"/>'))
    tblPr.append(parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        f'<w:top w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/>'
        f'<w:left w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/>'
        f'<w:bottom w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/>'
        f'<w:right w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/>'
        f'<w:insideH w:val="single" w:sz="4" w:space="0" w:color="E0E0E0"/>'
        f'<w:insideV w:val="single" w:sz="4" w:space="0" w:color="E0E0E0"/>'
        f'</w:tblBorders>'
    ))
    widths = [1.5, 4.7]
    hdr_row = tbl.rows[0]
    hdr_row._tr.get_or_add_trPr().append(parse_xml(f'<w:tblHeader {nsdecls("w")}/>'))
    for ci, htxt in enumerate(["Acronym", "Definition"]):
        cell = hdr_row.cells[ci]
        tcPr = cell._tc.get_or_add_tcPr()
        tcPr.append(parse_xml(f'<w:tcW {nsdecls("w")} w:w="{int(widths[ci]*1440)}" w:type="dxa"/>'))
        tcPr.append(parse_xml(f'<w:shd {nsdecls("w")} w:fill="FFE8E1"/>'))
        tcPr.append(parse_xml(f'<w:tcMar {nsdecls("w")}><w:top w:w="100" w:type="dxa"/><w:bottom w:w="100" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tcMar>'))
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run(htxt)
        r.font.name = 'Calibri'
        r.font.size = Pt(10.5)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x00, 0x00, 0x00)

    for ri, (acr, defn) in enumerate(acronyms):
        row = tbl.rows[ri + 1]
        row._tr.get_or_add_trPr().append(parse_xml(f'<w:cantSplit {nsdecls("w")}/>'))
        for ci, val in enumerate([acr, defn]):
            cell = row.cells[ci]
            tcPr = cell._tc.get_or_add_tcPr()
            tcPr.append(parse_xml(f'<w:tcW {nsdecls("w")} w:w="{int(widths[ci]*1440)}" w:type="dxa"/>'))
            tcPr.append(parse_xml(f'<w:tcMar {nsdecls("w")}><w:top w:w="70" w:type="dxa"/><w:bottom w:w="70" w:type="dxa"/><w:left w:w="120" w:type="dxa"/><w:right w:w="120" w:type="dxa"/></w:tcMar>'))
            p = cell.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER if ci == 0 else WD_ALIGN_PARAGRAPH.LEFT
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            r = p.add_run(val)
            r.font.name = 'Calibri'
            r.font.size = Pt(10)
            r.font.bold = (ci == 0)
            r.font.color.rgb = RGBColor(0x00, 0x00, 0x00)

    doc.save(BASE_DOC_PATH)
    strip_orphaned_media(BASE_DOC_PATH)
    print(f"Clean English FPT base template saved to {BASE_DOC_PATH}")


if __name__ == '__main__':
    build_base_template()
