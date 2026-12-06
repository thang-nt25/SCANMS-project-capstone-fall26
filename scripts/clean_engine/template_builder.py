r"""
Official FPT University Capstone Thesis Template Engine (V4 — 100% Template Parity).
Strictly enforces:
- Pure English Word Styles: Heading 1..5 (inherited outlineLvl; TOC \o "1-3" renders H1-H3 cleanly!)
- Native Word <w:numPr> bullet lists (numId="28" from FPT 8572 numbering.xml: ilvl 0='•', ilvl 1='o', ilvl 2='▪') — ZERO fake '•  ' strings!
- ZERO 'Table X:' captions above tables (exact parity with FPT graduated samples 4488 & 8572!)
- Real Word SEQ Figure fields starting at Figure 1 below figures (exact parity with FPT 8572!)
- Strict A4 Printable Width Guard: EVERY table auto-scaled <= 6.20 inches with fixed layout (ZERO overflow!)
- Uniform Calibri font, Heading 1 #C00000 16pt Bold, Heading 2-5 #000000 Bold, #FFE8E1 Table Headers
"""

import os
import re
import docx
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import parse_xml
from docx.oxml.ns import nsdecls

MAX_TABLE_WIDTH_IN = 6.20  # A4 (8.27") - Left (1.00") - Right (0.98") = 6.29" printable width
FPT_BULLET_NUM_ID = 28     # Native 3-level bullet definition in base_fpt_template.docx (from 8572)


class TemplateBuilder:
    def __init__(self, doc_path):
        self.doc_path = doc_path
        self.doc = docx.Document(doc_path)
        self.table_counter = 1   # Definition and Acronyms table in base_fpt_template.docx
        self.figure_counter = 0  # First figure added becomes Figure 1

    def add_page_break(self):
        p = self.doc.add_paragraph()
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        p.add_run().add_break(docx.enum.text.WD_BREAK.PAGE)
        return p

    def _add_heading_internal(self, text, level, pt_size, rgb_color, space_before, space_after):
        style_name = f'Heading {level}'
        p = self.doc.add_paragraph(style=style_name)
        p.paragraph_format.space_before = Pt(space_before)
        p.paragraph_format.space_after = Pt(space_after)
        p.paragraph_format.keep_with_next = True

        run = p.add_run(text)
        run.font.name = 'Calibri'
        run.font.size = Pt(pt_size)
        run.font.bold = True
        run.font.italic = False
        run.font.color.rgb = rgb_color
        return p

    def add_heading_1(self, text):
        return self._add_heading_internal(text, 1, 16, RGBColor(0xC0, 0x00, 0x00), 14, 6)

    def add_heading_2(self, text):
        return self._add_heading_internal(text, 2, 13, RGBColor(0x00, 0x00, 0x00), 10, 4)

    def add_heading_3(self, text):
        return self._add_heading_internal(text, 3, 12, RGBColor(0x00, 0x00, 0x00), 8, 3)

    def add_heading_4(self, text):
        return self._add_heading_internal(text, 4, 11, RGBColor(0x00, 0x00, 0x00), 6, 2)

    def add_heading_5(self, text):
        return self._add_heading_internal(text, 5, 10.5, RGBColor(0x00, 0x00, 0x00), 5, 2)

    def add_paragraph(self, text, bold_prefix=None, italic=False, bold=False, space_after=6, keep_with_next=False):
        p = self.doc.add_paragraph()
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(space_after)
        p.paragraph_format.line_spacing = 1.15
        p.paragraph_format.keep_with_next = keep_with_next
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY

        if bold_prefix:
            prefix_clean = bold_prefix.strip()
            if prefix_clean:
                r_pre = p.add_run(prefix_clean + " ")
                r_pre.font.name = 'Calibri'
                r_pre.font.size = Pt(11)
                r_pre.font.bold = True
                r_pre.font.color.rgb = RGBColor(0x00, 0x00, 0x00)

        if text:
            r_text = p.add_run(text)
            r_text.font.name = 'Calibri'
            r_text.font.size = Pt(11)
            r_text.font.bold = bold
            r_text.font.italic = italic
            r_text.font.color.rgb = RGBColor(0x00, 0x00, 0x00)
        return p

    def add_subheading_label(self, text):
        """Bold standalone sub-label matching FPT 8572 ('Brief Description', 'Overall Objectives', 'Quality', etc.)."""
        p = self.doc.add_paragraph()
        p.paragraph_format.space_before = Pt(4)
        p.paragraph_format.space_after = Pt(2)
        p.paragraph_format.keep_with_next = True
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        r = p.add_run(text)
        r.font.name = 'Calibri'
        r.font.size = Pt(11)
        r.font.bold = True
        r.font.color.rgb = RGBColor(0x00, 0x00, 0x00)
        return p

    def add_code_block(self, code_text):
        p = self.doc.add_paragraph()
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(6)
        p.paragraph_format.left_indent = Inches(0.2)
        p.paragraph_format.line_spacing = 1.08
        pPr = p._p.get_or_add_pPr()
        pPr.append(parse_xml(f'<w:shd {nsdecls("w")} w:val="clear" w:color="auto" w:fill="F6F6F6"/>'))
        pPr.append(parse_xml(
            f'<w:pBdr {nsdecls("w")}>'
            f'<w:left w:val="single" w:sz="8" w:space="6" w:color="888888"/>'
            f'</w:pBdr>'
        ))
        r = p.add_run(code_text)
        r.font.name = 'Consolas'
        r.font.size = Pt(9.5)
        r.font.color.rgb = RGBColor(0x1A, 0x1A, 0x1A)
        return p

    def add_bullet(self, text, bold_prefix=None, level=0):
        """Genuine Word <w:numPr> bullet list item (ilvl=0 '•', ilvl=1 'o', ilvl=2 '▪')."""
        p = self.doc.add_paragraph()
        p.paragraph_format.space_before = Pt(1)
        p.paragraph_format.space_after = Pt(3)
        p.paragraph_format.line_spacing = 1.15
        p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY

        ilvl = max(0, min(2, int(level)))
        pPr = p._p.get_or_add_pPr()
        pPr.append(parse_xml(
            f'<w:numPr {nsdecls("w")}>'
            f'<w:ilvl w:val="{ilvl}"/>'
            f'<w:numId w:val="{FPT_BULLET_NUM_ID}"/>'
            f'</w:numPr>'
        ))

        if bold_prefix:
            cp = bold_prefix.lstrip("•").strip()
            cp = re.sub(r'^\d+\.\s*', '', cp)
            if cp:
                r_pre = p.add_run(cp + " ")
                r_pre.font.name = 'Calibri'
                r_pre.font.size = Pt(11)
                r_pre.font.bold = True
                r_pre.font.color.rgb = RGBColor(0x00, 0x00, 0x00)

        r_text = p.add_run(text)
        r_text.font.name = 'Calibri'
        r_text.font.size = Pt(11)
        r_text.font.color.rgb = RGBColor(0x00, 0x00, 0x00)
        return p

    def _add_seq_caption(self, label, counter_val, caption_title, align, italic_title, space_before, space_after, keep_next):
        p = self.doc.add_paragraph()
        p.paragraph_format.space_before = Pt(space_before)
        p.paragraph_format.space_after = Pt(space_after)
        p.paragraph_format.keep_with_next = keep_next
        p.alignment = align

        r1 = p.add_run(f"{label} ")
        r1.font.name = 'Calibri'
        r1.font.size = Pt(10)
        r1.font.bold = True
        r1.font.italic = italic_title
        r1.font.color.rgb = RGBColor(0x00, 0x00, 0x00)

        rb = p.add_run()
        rb._r.append(parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="begin"/>'))
        ri = p.add_run()
        ri._r.append(parse_xml(f'<w:instrText {nsdecls("w")} xml:space="preserve"> SEQ {label} \\* ARABIC </w:instrText>'))
        rs = p.add_run()
        rs._r.append(parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="separate"/>'))
        rn = p.add_run(str(counter_val))
        rn.font.name = 'Calibri'
        rn.font.size = Pt(10)
        rn.font.bold = True
        rn.font.italic = italic_title
        rn.font.color.rgb = RGBColor(0x00, 0x00, 0x00)
        re_ = p.add_run()
        re_._r.append(parse_xml(f'<w:fldChar {nsdecls("w")} w:fldCharType="end"/>'))

        r2 = p.add_run(f": {caption_title}")
        r2.font.name = 'Calibri'
        r2.font.size = Pt(10)
        r2.font.bold = not italic_title
        r2.font.italic = italic_title
        r2.font.color.rgb = RGBColor(0x00, 0x00, 0x00)
        return p

    def add_table_caption(self, caption_title):
        """No-op for text output: FPT Report 7 templates (4488 & 8572) never print 'Table X:' captions above tables."""
        return self.table_counter

    def next_figure_number(self):
        return self.figure_counter + 1

    def add_table(self, headers, rows, col_widths=None, font_size=9.5, bold_row_indices=None, shade_row_indices=None):
        self.table_counter += 1
        bold_rows = set(bold_row_indices or ())
        shade_rows = set(shade_row_indices or ())

        num_cols = len(headers)
        if col_widths and len(col_widths) == num_cols:
            total_w = sum(col_widths)
            if total_w > MAX_TABLE_WIDTH_IN:
                scale = MAX_TABLE_WIDTH_IN / total_w
                norm_widths = [round(w * scale, 3) for w in col_widths]
            else:
                norm_widths = list(col_widths)
        else:
            norm_widths = [round(MAX_TABLE_WIDTH_IN / num_cols, 3)] * num_cols

        total_dxa = sum(int(round(w * 1440)) for w in norm_widths)
        tbl = self.doc.add_table(rows=len(rows) + 1, cols=num_cols)
        tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
        tbl.autofit = False

        tblPr = tbl._tbl.tblPr
        tblPr.append(parse_xml(f'<w:tblW {nsdecls("w")} w:w="{total_dxa}" w:type="dxa"/>'))
        tblPr.append(parse_xml(f'<w:tblLayout {nsdecls("w")} w:type="fixed"/>'))
        tblPr.append(parse_xml(
            f'<w:tblBorders {nsdecls("w")}>'
            f'  <w:top w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/>'
            f'  <w:left w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/>'
            f'  <w:bottom w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/>'
            f'  <w:right w:val="single" w:sz="4" w:space="0" w:color="CCCCCC"/>'
            f'  <w:insideH w:val="single" w:sz="4" w:space="0" w:color="E0E0E0"/>'
            f'  <w:insideV w:val="single" w:sz="4" w:space="0" w:color="E0E0E0"/>'
            f'</w:tblBorders>'
        ))

        tblGrid = tbl._tbl.tblGrid
        if tblGrid is not None:
            for gc, w_in in zip(tblGrid.findall('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}gridCol'), norm_widths):
                gc.set('{http://schemas.openxmlformats.org/wordprocessingml/2006/main}w', str(int(round(w_in * 1440))))

        # Header Row (#FFE8E1 matching FPT Report 7 templates)
        hdr_row = tbl.rows[0]
        trPr = hdr_row._tr.get_or_add_trPr()
        trPr.append(parse_xml(f'<w:tblHeader {nsdecls("w")}/>'))
        trPr.append(parse_xml(f'<w:cantSplit {nsdecls("w")}/>'))

        for c_idx, h_text in enumerate(headers):
            cell = hdr_row.cells[c_idx]
            cell.text = ""
            tcPr = cell._tc.get_or_add_tcPr()
            tcPr.append(parse_xml(f'<w:tcW {nsdecls("w")} w:w="{int(round(norm_widths[c_idx]*1440))}" w:type="dxa"/>'))
            tcPr.append(parse_xml(f'<w:shd {nsdecls("w")} w:fill="FFE8E1"/>'))
            tcPr.append(parse_xml(f'<w:tcMar {nsdecls("w")}><w:top w:w="90" w:type="dxa"/><w:bottom w:w="90" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tcMar>'))

            p = cell.paragraphs[0]
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            r = p.add_run(str(h_text))
            r.font.name = 'Calibri'
            r.font.size = Pt(font_size + 0.5)
            r.font.bold = True
            r.font.color.rgb = RGBColor(0x00, 0x00, 0x00)

        # Data Rows
        center_tokens = {'X', '-', 'D', 'R', 'S', 'I', 'PK', 'FK', 'UQ', 'Yes', 'No', 'Pass', 'Fail', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'High', 'Medium', 'Low'}
        for r_idx, row_data in enumerate(rows):
            row = tbl.rows[r_idx + 1]
            row._tr.get_or_add_trPr().append(parse_xml(f'<w:cantSplit {nsdecls("w")}/>'))
            is_bold_row = r_idx in bold_rows
            is_shade_row = r_idx in shade_rows
            for c_idx in range(num_cols):
                raw_val = row_data[c_idx] if c_idx < len(row_data) else ""
                cell = row.cells[c_idx]
                cell.text = ""
                tcPr = cell._tc.get_or_add_tcPr()
                tcPr.append(parse_xml(f'<w:tcW {nsdecls("w")} w:w="{int(round(norm_widths[c_idx]*1440))}" w:type="dxa"/>'))
                if is_shade_row:
                    tcPr.append(parse_xml(f'<w:shd {nsdecls("w")} w:fill="F6F6F6"/>'))
                tcPr.append(parse_xml(f'<w:tcMar {nsdecls("w")}><w:top w:w="65" w:type="dxa"/><w:bottom w:w="65" w:type="dxa"/><w:left w:w="95" w:type="dxa"/><w:right w:w="95" w:type="dxa"/></w:tcMar>'))

                p = cell.paragraphs[0]
                p.paragraph_format.space_before = Pt(0)
                p.paragraph_format.space_after = Pt(0)
                p.paragraph_format.line_spacing = 1.05

                if isinstance(raw_val, dict) and "images" in raw_val:
                    imgs = [ip for ip in raw_val.get("images", []) if ip and os.path.exists(ip)]
                    cap = str(raw_val.get("caption", "")).strip()
                    max_col_in = max(0.75, norm_widths[c_idx] - 0.14)
                    if imgs:
                        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                        for img_i, ip in enumerate(imgs):
                            cur_p = p if img_i == 0 else cell.add_paragraph()
                            cur_p.paragraph_format.space_before = Pt(2 if img_i > 0 else 0)
                            cur_p.paragraph_format.space_after = Pt(2)
                            cur_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                            cur_p.add_run().add_picture(ip, width=Inches(max_col_in))
                        if cap:
                            cp = cell.add_paragraph()
                            cp.paragraph_format.space_before = Pt(1)
                            cp.paragraph_format.space_after = Pt(0)
                            cp.alignment = WD_ALIGN_PARAGRAPH.CENTER
                            rc = cp.add_run(cap)
                            rc.font.name = 'Calibri'
                            rc.font.size = Pt(max(7.5, font_size - 1.5))
                            rc.font.italic = True
                            rc.font.color.rgb = RGBColor(0x33, 0x33, 0x33)
                    else:
                        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                        r = p.add_run(cap or "-")
                        r.font.name = 'Calibri'
                        r.font.size = Pt(font_size)
                        r.font.color.rgb = RGBColor(0x00, 0x00, 0x00)
                else:
                    val_str = str(raw_val)
                    vs = val_str.strip()
                    if (c_idx == 0 and len(vs) <= 10) or vs in center_tokens:
                        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    else:
                        p.alignment = WD_ALIGN_PARAGRAPH.LEFT

                    r = p.add_run(val_str)
                    r.font.name = 'Calibri'
                    r.font.size = Pt(font_size)
                    r.font.color.rgb = RGBColor(0x00, 0x00, 0x00)
                    if is_bold_row or vs in ('Pass', 'Total', 'Sub total'):
                        r.font.bold = True

        p_spacer = self.doc.add_paragraph()
        p_spacer.paragraph_format.space_before = Pt(0)
        p_spacer.paragraph_format.space_after = Pt(4)
        return tbl

    def add_figure(self, image_path, caption_title, width_inches=6.1, max_height_inches=8.3):
        if not image_path or not os.path.exists(image_path):
            print(f"[WARN] Missing image skipped: {image_path}")
            return None

        width_inches = min(width_inches, MAX_TABLE_WIDTH_IN)
        try:
            from PIL import Image
            with Image.open(image_path) as im:
                pw, ph = im.size
            if pw > 0 and ph > 0:
                est_h = width_inches * (ph / pw)
                if est_h > max_height_inches:
                    width_inches = round(max_height_inches * (pw / ph), 3)
        except Exception:
            pass
        p_img = self.doc.add_paragraph()
        p_img.paragraph_format.space_before = Pt(6)
        p_img.paragraph_format.space_after = Pt(2)
        p_img.paragraph_format.keep_with_next = True
        p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER

        run_img = p_img.add_run()
        run_img.add_picture(image_path, width=Inches(width_inches))

        self.figure_counter += 1
        self._add_seq_caption("Figure", self.figure_counter, caption_title, WD_ALIGN_PARAGRAPH.CENTER, True, 2, 8, False)
        return self.figure_counter

    def save(self, output_path):
        self.doc.save(output_path)
        print(f"Document saved to {output_path} ({self.table_counter} tables, {self.figure_counter} figures)")
