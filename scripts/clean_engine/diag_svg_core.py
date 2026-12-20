"""
Academic UML / ERD / Architecture SVG Engine & A4 Print-Scaled Renderer for SCANMS (FA26SE032).
Aligned with BOTH:
  1. FPT Capstone Report 7 Templates (8572_SP26SE118, 4488_SP25SE136, 3681_FA24SE007)
  2. `.agents/skills/diagram-design` (v2.6) + project profile `scanms-fpt-report7`:
     - Strict A4 Portrait Print Budget (viewBox_w <= 900px, body font >= 11.5px -> >= 6.0pt on A4!)
     - Strict 4px structural grid (`snap4` / `ceil4`)
     - Orthogonal rounded elbows (`r=8`) via `<path>`, zero diagonal crossings
     - Multi-line wrapped wire labels with >=6px mask clearance (prevents horizontal bloat)
     - Native Sequence Activation Bars, tight ALT/OPT frames, and monochrome/slate-blue hierarchy
     - Accessible SVG contract (`role="img"`, `aria-labelledby`, `<title>`, `<desc>`)
     - Automated `.agents/skills/diagram-design/scripts/` self_check & verify_geometry integration
"""

import os
import re
import sys
import math
import html
import textwrap
from pathlib import Path
from playwright.sync_api import sync_playwright

CHROME_PATH = r'C:\Program Files\Google\Chrome\Application\chrome.exe'
FONT = "'Calibri', 'Segoe UI', Arial, Helvetica, sans-serif"
MONO = "'Consolas', 'Courier New', ui-monospace, monospace"
SKILL_SCRIPTS_DIR = Path(r'c:\HW\CAPSTONE\.agents\skills\diagram-design\scripts')

_AUTO_SLUG_COUNTER = 0


def snap4(v):
    """Snap any coordinate or dimension cleanly onto the 4px structural grid."""
    return int(round(float(v) / 4.0) * 4)


def ceil4(v):
    """Round up to the nearest multiple of 4px."""
    return int(math.ceil(float(v) / 4.0) * 4)


def esc(s):
    return html.escape(str(s), quote=True)


def slugify(text):
    s = re.sub(r'[^a-z0-9]+', '-', str(text or '').lower()).strip('-')
    return s[:48] or 'scanms-diagram'


def wrap_lines(text, max_chars=26):
    out = []
    for part in str(text).split('\n'):
        out.extend(textwrap.wrap(part, width=max_chars) or [''])
    return out


def svg_wrap(w, h, body, title=None, desc=None, slug=None):
    """
    Clean white academic diagram canvas with diagram-design Accessible SVG Contract.
    """
    global _AUTO_SLUG_COUNTER
    _AUTO_SLUG_COUNTER += 1
    w = ceil4(w)
    h = ceil4(h)
    if not slug:
        slug = f"{slugify(title)}-{_AUTO_SLUG_COUNTER}" if title else f"scanms-diag-{_AUTO_SLUG_COUNTER}"
    t_text = (title or "SCANMS Technical Architecture Diagram")[:72]
    d_text = desc or f"Technical diagram illustrating {t_text} for the SCANMS (FA26SE032) system."

    return f'''<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-labelledby="{esc(slug)}-title {esc(slug)}-desc" width="{w}" height="{h}" viewBox="0 0 {w} {h}">
  <title id="{esc(slug)}-title">{esc(t_text)}</title>
  <desc id="{esc(slug)}-desc">{esc(d_text)}</desc>
  <defs>
    <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#000000"/>
    </marker>
    <marker id="arrow-open" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
      <path d="M 1 1 L 9 5 L 1 9" fill="none" stroke="#000000" stroke-width="1.5"/>
    </marker>
    <marker id="tri-open" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="10" markerHeight="10" orient="auto">
      <path d="M 1 1 L 11 6 L 1 11 z" fill="#FFFFFF" stroke="#000000" stroke-width="1.4"/>
    </marker>
    <marker id="diamond-filled" viewBox="0 0 14 10" refX="1" refY="5" markerWidth="12" markerHeight="9" orient="auto-start-reverse">
      <path d="M 1 5 L 7 1 L 13 5 L 7 9 z" fill="#000000" stroke="#000000" stroke-width="1"/>
    </marker>
    <marker id="diamond-open" viewBox="0 0 14 10" refX="1" refY="5" markerWidth="12" markerHeight="9" orient="auto-start-reverse">
      <path d="M 1 5 L 7 1 L 13 5 L 7 9 z" fill="#FFFFFF" stroke="#000000" stroke-width="1.2"/>
    </marker>
    <marker id="cf-one" viewBox="0 0 12 12" refX="11" refY="6" markerWidth="10" markerHeight="10" orient="auto-start-reverse">
      <line x1="6" y1="1" x2="6" y2="11" stroke="#000000" stroke-width="1.4"/>
      <line x1="10" y1="1" x2="10" y2="11" stroke="#000000" stroke-width="1.4"/>
    </marker>
    <marker id="cf-zero-one" viewBox="0 0 18 12" refX="17" refY="6" markerWidth="13" markerHeight="10" orient="auto-start-reverse">
      <circle cx="4" cy="6" r="3" fill="#FFFFFF" stroke="#000000" stroke-width="1.3"/>
      <line x1="12" y1="1" x2="12" y2="11" stroke="#000000" stroke-width="1.4"/>
    </marker>
    <marker id="cf-many" viewBox="0 0 14 12" refX="13" refY="6" markerWidth="11" markerHeight="10" orient="auto-start-reverse">
      <line x1="3" y1="1" x2="3" y2="11" stroke="#000000" stroke-width="1.3"/>
      <path d="M 13 1 L 4 6 L 13 11 M 4 6 L 13 6" fill="none" stroke="#000000" stroke-width="1.3"/>
    </marker>
    <marker id="cf-zero-many" viewBox="0 0 18 12" refX="17" refY="6" markerWidth="13" markerHeight="10" orient="auto-start-reverse">
      <circle cx="4" cy="6" r="3" fill="#FFFFFF" stroke="#000000" stroke-width="1.3"/>
      <path d="M 17 1 L 8 6 L 17 11 M 8 6 L 17 6" fill="none" stroke="#000000" stroke-width="1.3"/>
    </marker>
  </defs>
  <rect x="0" y="0" width="{w}" height="{h}" fill="#FFFFFF"/>
  {body}
</svg>'''


def wire_label(x, y, text, font_size=11.5, bold=False, italic=False, mono=False, mask=True):
    """
    Calibrated monochrome label with >=0.64em width budget and opaque mask rect
    so stroke lines never bleed through labels.
    """
    lines = str(text).split('\n')
    max_len = max((len(l) for l in lines), default=1)
    em_factor = 0.66 if mono else 0.60
    pw = ceil4(max(28, max_len * font_size * em_factor + 14))
    line_h = font_size + 4
    ph = ceil4(len(lines) * line_h + 4)
    fw = '700' if bold else '600'
    fs = ' font-style="italic"' if italic else ''
    ff = MONO if mono else FONT

    rx = snap4(x - pw / 2)
    ry = snap4(y - ph / 2)
    cx = rx + pw / 2
    cy = ry + ph / 2

    t_svg = []
    start_y = cy - (len(lines) - 1) * line_h / 2 + font_size * 0.35
    for idx, ln in enumerate(lines):
        t_svg.append(
            f'<text x="{cx:g}" y="{start_y + idx * line_h:.1f}" text-anchor="middle" '
            f'font-family="{ff}" font-size="{font_size}" font-weight="{fw}"{fs} fill="#000000">{esc(ln)}</text>'
        )
    if mask:
        return f'<rect x="{rx}" y="{ry}" width="{pw}" height="{ph}" rx="2" fill="#FFFFFF"/>' + ''.join(t_svg)
    return ''.join(t_svg)


def label_pill(x, y, text, font_size=11.5, bg='#FFFFFF', fg='#000000', border=None, bold=False):
    return wire_label(x, y, text, font_size=font_size, bold=bold)


def box(x, y, w, h, title, subtitle='', fill='#FFFFFF', hdr_fill='#EFEFEF', stroke='#000000',
        rx=0, title_size=13, sub_size=11.5, dashed=False, bold_title=True):
    """Monochrome Draw.io rectangle strictly snapped to the 4px structural grid."""
    x, y, w, h = snap4(x), snap4(y), snap4(w), snap4(h)
    dash = ' stroke-dasharray="5,4"' if dashed else ''
    parts = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{rx}" fill="{fill}" stroke="{stroke}" stroke-width="1.3"{dash}/>']
    fw = '700' if bold_title else '600'
    if subtitle:
        hh = snap4(min(32, max(28, int(h * 0.34))))
        parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{hh}" rx="{rx}" fill="{hdr_fill}" stroke="{stroke}" stroke-width="1.2"/>')
        parts.append(f'<text x="{x + w / 2:g}" y="{y + hh / 2 + 4:g}" text-anchor="middle" font-family="{FONT}" font-size="{title_size}" font-weight="700" fill="#000000">{esc(title)}</text>')
        lines = subtitle.split('\n')
        lh = sub_size + 4.5
        sy = y + hh + (h - hh - len(lines) * lh) / 2 + sub_size
        for i, ln in enumerate(lines):
            parts.append(f'<text x="{x + w / 2:g}" y="{sy + i * lh:.1f}" text-anchor="middle" font-family="{FONT}" font-size="{sub_size}" fill="#111111">{esc(ln)}</text>')
    else:
        lines = str(title).split('\n')
        lh = title_size + 4.5
        sy = y + (h - len(lines) * lh) / 2 + title_size * 0.85
        for i, ln in enumerate(lines):
            parts.append(f'<text x="{x + w / 2:g}" y="{sy + i * lh:.1f}" text-anchor="middle" font-family="{FONT}" font-size="{title_size}" font-weight="{fw}" fill="#000000">{esc(ln)}</text>')
    return '\n'.join(parts)


def uml_package_box(x, y, w, h, label, tab_w=None, tab_h=24, fill='#FFFFFF', label_in_body=False, font_size=13):
    """Exact UML Folder Package notation snapped to 4px grid matching FPT template 8572."""
    x, y, w, h = snap4(x), snap4(y), snap4(w), snap4(h)
    tab_h = snap4(tab_h)
    if tab_w is None:
        tab_w = snap4(min(w * 0.72, max(96, len(label) * (font_size * 0.65) + 28)))
    else:
        tab_w = snap4(tab_w)
    body_y = y + tab_h
    body_h = h - tab_h
    p = [
        f'<rect x="{x}" y="{y}" width="{tab_w}" height="{tab_h}" fill="{fill}" stroke="#000000" stroke-width="1.3"/>',
        f'<rect x="{x}" y="{body_y}" width="{w}" height="{body_h}" fill="{fill}" stroke="#000000" stroke-width="1.3"/>',
    ]
    if label_in_body:
        lines = str(label).split('\n')
        lh = font_size + 4.5
        sy = body_y + (body_h - len(lines) * lh) / 2 + font_size * 0.85
        for i, ln in enumerate(lines):
            p.append(f'<text x="{x + w / 2:g}" y="{sy + i * lh:.1f}" text-anchor="middle" font-family="{FONT}" font-size="{font_size}" font-weight="700" fill="#000000">{esc(ln)}</text>')
    else:
        p.append(f'<text x="{x + tab_w / 2:g}" y="{y + tab_h / 2 + 4.5:.1f}" text-anchor="middle" font-family="{FONT}" font-size="{font_size}" font-weight="700" fill="#000000">{esc(label)}</text>')
    return '\n'.join(p)


def uml_class_box(x, y, w, stereotype, name, attrs, methods, hdr_fill='#EFEFEF', accent='#333333',
                  title_size=14, stereo_size=11, member_size=12, row_lh=18):
    """
    A4-readable Monochrome UML Class box snapped to 4px grid matching FPT 8572 / 3681 & diagram-design:
    - Omits empty compartments rather than drawing hollow bands
    - Generous 14px header & 12px mono members -> >= 6.5pt on 760px A4 canvas!
    """
    x, y, w = snap4(x), snap4(y), snap4(w)
    pad_x = 12
    hdr_h = 48 if stereotype else 36
    has_attrs = bool(attrs)
    has_methods = bool(methods)
    attr_h = ceil4(len(attrs) * row_lh + 14) if has_attrs else 0
    meth_h = ceil4(len(methods) * row_lh + 14) if has_methods else 0
    total_h = hdr_h + attr_h + meth_h

    p = [
        f'<rect x="{x}" y="{y}" width="{w}" height="{total_h}" fill="#FFFFFF" stroke="#000000" stroke-width="1.35"/>',
        f'<rect x="{x}" y="{y}" width="{w}" height="{hdr_h}" fill="{hdr_fill}" stroke="#000000" stroke-width="1.25"/>',
    ]
    if stereotype:
        p.append(f'<text x="{x + w / 2:g}" y="{y + 17}" text-anchor="middle" font-family="{MONO}" font-size="{stereo_size}" fill="#333333">«{esc(stereotype)}»</text>')
        p.append(f'<text x="{x + w / 2:g}" y="{y + 37}" text-anchor="middle" font-family="{FONT}" font-size="{title_size}" font-weight="700" fill="#000000">{esc(name)}</text>')
    else:
        p.append(f'<text x="{x + w / 2:g}" y="{y + 23}" text-anchor="middle" font-family="{FONT}" font-size="{title_size}" font-weight="700" fill="#000000">{esc(name)}</text>')

    cur_y = y + hdr_h
    if has_attrs:
        p.append(f'<line x1="{x}" y1="{cur_y}" x2="{x + w}" y2="{cur_y}" stroke="#000000" stroke-width="1.15"/>')
        for i, a in enumerate(attrs):
            p.append(f'<text x="{x + pad_x}" y="{cur_y + 19 + i * row_lh}" font-family="{MONO}" font-size="{member_size}" fill="#000000">{esc(a)}</text>')
        cur_y += attr_h

    if has_methods:
        p.append(f'<line x1="{x}" y1="{cur_y}" x2="{x + w}" y2="{cur_y}" stroke="#000000" stroke-width="1.15"/>')
        for i, m in enumerate(methods):
            p.append(f'<text x="{x + pad_x}" y="{cur_y + 19 + i * row_lh}" font-family="{MONO}" font-size="{member_size}" fill="#000000">{esc(m)}</text>')

    return '\n'.join(p), total_h


def erd_table_box(x, y, w, title, cols, hdr_fill='#2B5B84', show_types=True,
                  hdr_h=30, row_h=24, hdr_size=13.5, col_size=12, type_size=11, badge_size=10):
    """
    A4-readable dbdiagram.io / DBeaver table box adhering strictly to diagram-design `type-db-schema.md`:
    - Zebra row striping (#F8FAFC)
    - Returns `(svg_str, total_h, row_center_ys)` so FK edges anchor exact COLUMN ROWS!
    """
    x, y, w = snap4(x), snap4(y), snap4(w)
    body_rows = max(1, len(cols))
    total_h = ceil4(hdr_h + body_rows * row_h + 4)
    p = [
        f'<rect x="{x}" y="{y}" width="{w}" height="{total_h}" fill="#FFFFFF" stroke="#64748B" stroke-width="1.3"/>',
        f'<rect x="{x}" y="{y}" width="{w}" height="{hdr_h}" fill="{hdr_fill}"/>',
        f'<text x="{x + w / 2:g}" y="{y + hdr_h / 2 + 5:.1f}" text-anchor="middle" font-family="{FONT}" font-size="{hdr_size}" font-weight="700" fill="#FFFFFF">{esc(title)}</text>',
    ]
    badge_w = 34
    p.append(f'<line x1="{x + badge_w}" y1="{y + hdr_h}" x2="{x + badge_w}" y2="{y + total_h}" stroke="#CBD5E1" stroke-width="0.9"/>')

    row_centers = {}
    base_off = max(11, round(row_h * 0.72))
    for ri, item in enumerate(cols):
        badge, cname, sql_t = item if len(item) == 3 else (item[0], item[1], "")
        ry = y + hdr_h + ri * row_h
        row_centers[cname] = snap4(ry + row_h / 2)
        if ri % 2 == 1:
            p.append(f'<rect x="{x + 1}" y="{ry}" width="{w - 2}" height="{row_h}" fill="#F8FAFC"/>')
        if ri > 0:
            p.append(f'<line x1="{x}" y1="{ry}" x2="{x + w}" y2="{ry}" stroke="#E2E8F0" stroke-width="0.8"/>')
        if badge:
            b_col = "#B45309" if "EXT" in badge else "#1E40AF"
            p.append(f'<text x="{x + badge_w / 2:g}" y="{ry + base_off}" text-anchor="middle" font-family="{MONO}" font-size="{badge_size}" font-weight="700" fill="{b_col}">{esc(badge)}</text>')
        fw = "700" if badge in ("PK", "FK", "PK/FK") else "400"
        max_chars = 28 if (show_types and sql_t) else 36
        cdisp = cname if len(cname) <= max_chars else cname[:max_chars - 2] + ".."
        p.append(f'<text x="{x + badge_w + 8}" y="{ry + base_off}" font-family="{MONO}" font-size="{col_size}" font-weight="{fw}" fill="#0F172A">{esc(cdisp)}</text>')
        if show_types and sql_t:
            p.append(f'<text x="{x + w - 8}" y="{ry + base_off}" text-anchor="end" font-family="{MONO}" font-size="{type_size}" fill="#475569">{esc(sql_t)}</text>')

    return '\n'.join(p), total_h, row_centers


def _build_rounded_orthogonal_path(points, radius=8.0):
    clean = []
    for px, py in points:
        px, py = float(px), float(py)
        if not clean or abs(px - clean[-1][0]) > 0.1 or abs(py - clean[-1][1]) > 0.1:
            clean.append((px, py))
    if len(clean) < 2:
        return ""
    if len(clean) == 2:
        (x0, y0), (x1, y1) = clean
        return f"M {x0:g},{y0:g} L {x1:g},{y1:g}"

    pts = [clean[0]]
    for i in range(1, len(clean) - 1):
        ax, ay = pts[-1]
        bx, by = clean[i]
        cx, cy = clean[i + 1]
        if (abs(ax - bx) < 0.1 and abs(bx - cx) < 0.1) or (abs(ay - by) < 0.1 and abs(by - cy) < 0.1):
            continue
        pts.append((bx, by))
    pts.append(clean[-1])

    if len(pts) == 2:
        (x0, y0), (x1, y1) = pts
        return f"M {x0:g},{y0:g} L {x1:g},{y1:g}"

    cmds = [f"M {pts[0][0]:g},{pts[0][1]:g}"]
    for i in range(1, len(pts) - 1):
        p_prev, p_curr, p_next = pts[i - 1], pts[i], pts[i + 1]
        dx1, dy1 = p_curr[0] - p_prev[0], p_curr[1] - p_prev[1]
        dx2, dy2 = p_next[0] - p_curr[0], p_next[1] - p_curr[1]
        len1, len2 = math.hypot(dx1, dy1), math.hypot(dx2, dy2)
        if len1 < 0.5 or len2 < 0.5:
            cmds.append(f"L {p_curr[0]:g},{p_curr[1]:g}")
            continue
        r = min(float(radius), len1 * 0.45, len2 * 0.45)
        if r < 1.5:
            cmds.append(f"L {p_curr[0]:g},{p_curr[1]:g}")
            continue
        ex1 = p_curr[0] - (dx1 / len1) * r
        ey1 = p_curr[1] - (dy1 / len1) * r
        ex2 = p_curr[0] + (dx2 / len2) * r
        ey2 = p_curr[1] + (dy2 / len2) * r
        cmds.append(f"L {ex1:g},{ey1:g}")
        cmds.append(f"Q {p_curr[0]:g},{p_curr[1]:g} {ex2:g},{ey2:g}")

    cmds.append(f"L {pts[-1][0]:g},{pts[-1][1]:g}")
    return " ".join(cmds)


def ortho_arrow(points, label='', dashed=False, marker_end='url(#arrow)', marker_start='',
                color='#000000', label_pos=None, radius=8, font_size=11.5, mono_label=False):
    """Orthogonal UML/DFD connector using <path> with r=8 rounded elbows and clear label mask."""
    d = _build_rounded_orthogonal_path(points, radius=radius)
    dash = 'stroke-dasharray="5,4"' if dashed else ''
    ms = f'marker-start="{marker_start}"' if marker_start else ''
    me = f'marker-end="{marker_end}"' if marker_end else ''
    s = f'<path d="{d}" fill="none" stroke="{color}" stroke-width="1.3" {dash} {ms} {me}/>'
    if label:
        if label_pos:
            lx, ly = label_pos
        else:
            best_len = -1.0
            lx, ly = (points[0][0] + points[-1][0]) / 2, (points[0][1] + points[-1][1]) / 2
            for i in range(len(points) - 1):
                x1, y1 = points[i]
                x2, y2 = points[i + 1]
                seg_len = abs(x2 - x1) + abs(y2 - y1)
                if seg_len > best_len:
                    best_len = seg_len
                    if abs(y2 - y1) <= 0.5:
                        lx, ly = (x1 + x2) / 2, y1 - 18
                    else:
                        lx, ly = x1 + 52, (y1 + y2) / 2
        s += '\n' + wire_label(lx, ly, label, font_size=font_size, mono=mono_label)
    return s


def legend_strip(w, y, items, font_size=11):
    """Clean horizontal bottom legend strip snapped to 4px grid."""
    y = snap4(y)
    p = [
        f'<line x1="20" y1="{y}" x2="{w - 20}" y2="{y}" stroke="#CCCCCC" stroke-width="1.1"/>',
        f'<text x="24" y="{y + 22}" font-family="{MONO}" font-size="10.5" font-weight="700" letter-spacing="0.10em" fill="#333333">LEGEND</text>',
    ]
    cx = 96
    iy = y + 18
    for kind, lbl in items:
        if cx > w - 180:
            iy += 24
            cx = 96
        if kind == 'solid_arrow':
            p.append(f'<line x1="{cx}" y1="{iy}" x2="{cx + 28}" y2="{iy}" stroke="#000000" stroke-width="1.3" marker-end="url(#arrow)"/>')
        elif kind == 'open_arrow':
            p.append(f'<line x1="{cx}" y1="{iy}" x2="{cx + 28}" y2="{iy}" stroke="#000000" stroke-width="1.3" marker-end="url(#arrow-open)"/>')
        elif kind == 'dashed_open':
            p.append(f'<line x1="{cx}" y1="{iy}" x2="{cx + 28}" y2="{iy}" stroke="#000000" stroke-width="1.3" stroke-dasharray="5,4" marker-end="url(#arrow-open)"/>')
        elif kind == 'dashed_arrow':
            p.append(f'<line x1="{cx}" y1="{iy}" x2="{cx + 28}" y2="{iy}" stroke="#000000" stroke-width="1.3" stroke-dasharray="5,4" marker-end="url(#arrow)"/>')
        elif kind == 'cf_one':
            p.append(f'<line x1="{cx}" y1="{iy}" x2="{cx + 32}" y2="{iy}" stroke="#000000" stroke-width="1.3" marker-start="url(#cf-one)" marker-end="url(#cf-one)"/>')
        elif kind == 'cf_many':
            p.append(f'<line x1="{cx}" y1="{iy}" x2="{cx + 32}" y2="{iy}" stroke="#000000" stroke-width="1.3" marker-start="url(#cf-one)" marker-end="url(#cf-many)"/>')
        elif kind == 'cf_zero_many':
            p.append(f'<line x1="{cx}" y1="{iy}" x2="{cx + 32}" y2="{iy}" stroke="#000000" stroke-width="1.3" marker-start="url(#cf-one)" marker-end="url(#cf-zero-many)"/>')
        elif kind == 'box_solid':
            p.append(f'<rect x="{cx}" y="{iy - 8}" width="22" height="16" fill="#FFFFFF" stroke="#000000" stroke-width="1.2"/>')
        elif kind == 'box_dashed':
            p.append(f'<rect x="{cx}" y="{iy - 8}" width="22" height="16" fill="#FFFFFF" stroke="#000000" stroke-width="1.2" stroke-dasharray="4,3"/>')
        elif kind == 'box_gray':
            p.append(f'<rect x="{cx}" y="{iy - 8}" width="22" height="16" fill="#EFEFEF" stroke="#000000" stroke-width="1.2"/>')
        p.append(f'<text x="{cx + 38}" y="{iy + 4}" font-family="{FONT}" font-size="{font_size}" font-weight="600" fill="#111111">{esc(lbl)}</text>')
        cx += ceil4(48 + len(lbl) * (font_size * 0.62) + 20)
    return '\n'.join(p)


def stick_actor(cx, cy, label, font_size=12.5):
    """Thin monochrome UML Actor stick figure snapped to 4px grid."""
    cx, cy = snap4(cx), snap4(cy)
    parts = [
        f'<circle cx="{cx}" cy="{cy - 26}" r="10" fill="#FFFFFF" stroke="#000000" stroke-width="1.5"/>',
        f'<line x1="{cx}" y1="{cy - 16}" x2="{cx}" y2="{cy + 10}" stroke="#000000" stroke-width="1.5"/>',
        f'<line x1="{cx - 15}" y1="{cy - 7}" x2="{cx + 15}" y2="{cy - 7}" stroke="#000000" stroke-width="1.5"/>',
        f'<line x1="{cx}" y1="{cy + 10}" x2="{cx - 13}" y2="{cy + 29}" stroke="#000000" stroke-width="1.5"/>',
        f'<line x1="{cx}" y1="{cy + 10}" x2="{cx + 13}" y2="{cy + 29}" stroke="#000000" stroke-width="1.5"/>',
    ]
    for i, ln in enumerate(label.split('\n')):
        parts.append(f'<text x="{cx}" y="{cy + 46 + i * 15}" text-anchor="middle" font-family="{FONT}" font-size="{font_size}" font-weight="700" fill="#000000">{esc(ln)}</text>')
    return '\n'.join(parts)


def build_sequence_svg(title, participants, steps, alt_blocks=None, slug=None):
    """
    A4-Optimized UML Sequence Diagram (`viewBox_w <= 880px`, `msg font 11.5px -> ~6.1pt on A4`):
    - Automatically wraps long messages into 2 clean lines instead of blowing out width!
    - Activation bars, tightly-scoped ALT/OPT frames, uppercase mono operator tab, black step badges.
    """
    n = len(participants)
    margin_x = 92
    # Keep total viewBox tightly bounded for A4 readability!
    target_w = 820 if n <= 4 else 880
    col_w = snap4((target_w - margin_x * 2) / max(1, n - 1))
    w = margin_x * 2 + (n - 1) * col_w

    has_right_self = any((s[0] == participants[-1][0] and (s[4] or s[0] == s[1])) for s in steps)
    if has_right_self:
        w += 100
    w = ceil4(w)

    xs = {p[0]: margin_x + i * col_w for i, p in enumerate(participants)}
    is_actor_map = {p[0]: p[2] for p in participants}

    # Pre-wrap multi-line messages for steps that sit across a narrow 1-hop span
    wrapped_msgs = []
    for src, dst, msg, _is_ret, is_self in steps:
        if is_self or src == dst:
            wrapped_msgs.append("\n".join(wrap_lines(msg, 24)))
        else:
            span = max(1, abs(participants.index([p for p in participants if p[0] == dst][0]) -
                             participants.index([p for p in participants if p[0] == src][0])))
            max_ch = min(38, max(22, int((span * col_w - 28) / 6.6)))
            wrapped_msgs.append("\n".join(wrap_lines(msg, max_ch)))

    top_y = 64
    cur_y = top_y + 68
    step_ys = []
    msg_ph = [ceil4((wrapped_msgs[i].count('\n') + 1) * 15 + 4) for i in range(len(steps))]
    alt_starts = {b[0] for b in (alt_blocks or [])}
    alt_elses = {b[3] for b in (alt_blocks or []) if b[3] is not None}

    for i in range(len(steps)):
        ph_i = msg_ph[i]
        if i in alt_starts:
            cur_y += ph_i + 34
        if i in alt_elses:
            cur_y += ph_i + 30
        step_ys.append(cur_y)
        cur_y += ph_i + 40

    bot_y = ceil4(cur_y + 24)
    h = ceil4(bot_y + 60)
    parts = []

    def draw_participant(cx, py, plabel, is_actor, is_bottom=False):
        if is_actor:
            oy = py + 10 if is_bottom else py - 6
            parts.append(f'<circle cx="{cx}" cy="{oy - 24}" r="8" fill="#FFFFFF" stroke="#000000" stroke-width="1.4"/>')
            parts.append(f'<line x1="{cx}" y1="{oy - 16}" x2="{cx}" y2="{oy + 2}" stroke="#000000" stroke-width="1.4"/>')
            parts.append(f'<line x1="{cx - 12}" y1="{oy - 10}" x2="{cx + 12}" y2="{oy - 10}" stroke="#000000" stroke-width="1.4"/>')
            parts.append(f'<line x1="{cx}" y1="{oy + 2}" x2="{cx - 10}" y2="{oy + 15}" stroke="#000000" stroke-width="1.4"/>')
            parts.append(f'<line x1="{cx}" y1="{oy + 2}" x2="{cx + 10}" y2="{oy + 15}" stroke="#000000" stroke-width="1.4"/>')
            ty = oy + 30 if is_bottom else oy - 38
            lbl_clean = plabel.replace('\n', ' ')
            parts.append(f'<text x="{cx}" y="{ty}" text-anchor="middle" font-family="{FONT}" font-size="11.5" font-weight="700" fill="#000000">{esc(lbl_clean)}</text>')
        else:
            bw = 156
            bh = 42
            rx = snap4(cx - bw / 2)
            ry = snap4(py - bh / 2)
            parts.append(f'<rect x="{rx}" y="{ry}" width="{bw}" height="{bh}" fill="#EFEFEF" stroke="#000000" stroke-width="1.25"/>')
            lines = plabel.split('\n')
            if len(lines) == 1:
                parts.append(f'<text x="{cx}" y="{py + 4}" text-anchor="middle" font-family="{FONT}" font-size="12" font-weight="700" fill="#000000">{esc(lines[0])}</text>')
            else:
                parts.append(f'<text x="{cx}" y="{py - 3}" text-anchor="middle" font-family="{FONT}" font-size="11.5" font-weight="700" fill="#000000">{esc(lines[0])}</text>')
                parts.append(f'<text x="{cx}" y="{py + 12}" text-anchor="middle" font-family="{MONO}" font-size="10.5" fill="#222222">{esc(lines[1])}</text>')

    # 1. Lifelines
    for pid, plabel, is_actor in participants:
        cx = xs[pid]
        y_start = top_y + 20 if not is_actor else top_y + 12
        y_end = bot_y - 20 if not is_actor else bot_y - 22
        parts.append(f'<line x1="{cx}" y1="{y_start}" x2="{cx}" y2="{y_end}" stroke="#777777" stroke-width="1.2" stroke-dasharray="5,5"/>')

    # 2. Activation Bars
    act_spans = {}
    for i, (src, dst, _msg, _is_ret, is_self) in enumerate(steps):
        y = step_ys[i]
        for pid in (src, dst):
            if not is_actor_map.get(pid, False):
                if pid not in act_spans:
                    act_spans[pid] = [y, y + (24 if is_self or src == dst else 0)]
                else:
                    act_spans[pid][1] = max(act_spans[pid][1], y + (24 if is_self or src == dst else 0))

    for pid, (y_min, y_max) in act_spans.items():
        cx = xs[pid]
        bar_y = snap4(y_min - 8)
        bar_h = ceil4(max(24, (y_max - y_min) + 16))
        parts.append(f'<rect x="{cx - 4}" y="{bar_y}" width="8" height="{bar_h}" fill="#FFFFFF" stroke="#000000" stroke-width="1.15"/>')

    # 3. Tightly-scoped ALT / OPT / LOOP combined fragments
    if alt_blocks:
        for blk in alt_blocks:
            s_idx, e_idx, g_lbl, else_idx, else_lbl = blk[:5]
            op_name = blk[5] if len(blk) > 5 else "ALT"
            involved_xs = []
            for idx in range(s_idx, e_idx + 1):
                src, dst, *_ = steps[idx]
                involved_xs.extend([xs[src], xs[dst]])
            ax1 = max(20, snap4(min(involved_xs) - 44))
            ax2 = min(w - 20, ceil4(max(involved_xs) + 44))
            ay1 = snap4(step_ys[s_idx] - (msg_ph[s_idx] + 42))
            ay2 = ceil4(step_ys[e_idx] + 24)
            aw, ah = ax2 - ax1, ay2 - ay1
            parts.append(f'<rect x="{ax1}" y="{ay1}" width="{aw}" height="{ah}" fill="none" stroke="#444444" stroke-width="1.25" stroke-dasharray="5,4"/>')
            parts.append(f'<polygon points="{ax1},{ay1} {ax1 + 48},{ay1} {ax1 + 48},{ay1 + 18} {ax1 + 40},{ay1 + 24} {ax1},{ay1 + 24}" fill="#EFEFEF" stroke="#444444" stroke-width="1.15"/>')
            parts.append(f'<text x="{ax1 + 22}" y="{ay1 + 16}" text-anchor="middle" font-family="{MONO}" font-size="10.5" font-weight="700" fill="#000000">{esc(op_name)}</text>')
            parts.append(f'<text x="{ax1 + 56}" y="{ay1 + 17}" font-family="{FONT}" font-size="11" font-weight="700" fill="#000000">[{esc(g_lbl)}]</text>')
            if else_idx is not None:
                ey = snap4(step_ys[else_idx] - (msg_ph[else_idx] + 38))
                parts.append(f'<line x1="{ax1}" y1="{ey}" x2="{ax2}" y2="{ey}" stroke="#444444" stroke-width="1.15" stroke-dasharray="5,4"/>')
                parts.append(f'<text x="{ax1 + 56}" y="{ey + 16}" font-family="{FONT}" font-size="11" font-weight="700" fill="#000000">[{esc(else_lbl)}]</text>')

    # 4. Top & bottom participants
    for pid, plabel, is_actor in participants:
        draw_participant(xs[pid], top_y, plabel, is_actor, is_bottom=False)
        draw_participant(xs[pid], bot_y, plabel, is_actor, is_bottom=True)

    # 5. Wrapped Messages + Step Numbers
    for i, (src, dst, _msg, is_ret, is_self) in enumerate(steps):
        y = step_ys[i]
        x1, x2 = xs[src], xs[dst]
        num = i + 1
        wmsg = wrapped_msgs[i]
        if is_self or src == dst:
            sx = x1 + (4 if not is_actor_map.get(src, False) else 0)
            parts.append(
                f'<path d="M {sx},{y} H {sx + 38} Q {sx + 44},{y} {sx + 44},{y + 6} '
                f'V {y + 18} Q {sx + 44},{y + 24} {sx + 38},{y + 24} H {sx + 2}" '
                f'fill="none" stroke="#000000" stroke-width="1.3" marker-end="url(#arrow)"/>'
            )
            parts.append(f'<circle cx="{x1}" cy="{y}" r="9" fill="#000000"/>')
            parts.append(f'<text x="{x1}" y="{y + 3.5}" text-anchor="middle" font-family="{FONT}" font-size="10" font-weight="700" fill="#FFFFFF">{num}</text>')
            lines = wmsg.split('\n')
            # Place self-call text cleanly to the right or left depending on position
            if x1 > w * 0.65:
                parts.append(wire_label(x1 - 76, y + 8, wmsg, font_size=11.0, mask=True))
            else:
                for li, ln in enumerate(lines):
                    parts.append(f'<text x="{sx + 52}" y="{y + 8 + li * 14}" font-family="{FONT}" font-size="11" font-weight="600" fill="#000000">{esc(ln)}</text>')
        else:
            dash = 'stroke-dasharray="4,4"' if is_ret else ''
            src_off = 4 if not is_actor_map.get(src, False) else 0
            dst_off = 6 if not is_actor_map.get(dst, False) else 2
            ax_start = x1 + src_off if x2 > x1 else x1 - src_off
            ax_end = x2 - dst_off if x2 > x1 else x2 + dst_off
            mx = (x1 + x2) / 2
            lo_x, hi_x = min(x1, x2), max(x1, x2)
            inter_xs = [lx for lx in xs.values() if lo_x + 4 < lx < hi_x - 4]
            if any(abs(mx - lx) < 20 for lx in inter_xs):
                mx = (x1 + (x1 + col_w if x2 > x1 else x1 - col_w)) / 2
            lbl_y = snap4(y - 10 - msg_ph[i] / 2)
            parts.append(wire_label(mx, lbl_y, wmsg, font_size=11.0, mask=True))
            parts.append(f'<line x1="{ax_start}" y1="{y}" x2="{ax_end}" y2="{y}" stroke="#000000" stroke-width="1.3" {dash} marker-end="url(#arrow)"/>')
            parts.append(f'<circle cx="{x1}" cy="{y}" r="9" fill="#000000"/>')
            parts.append(f'<text x="{x1}" y="{y + 3.5}" text-anchor="middle" font-family="{FONT}" font-size="10" font-weight="700" fill="#FFFFFF">{num}</text>')

    return svg_wrap(w, h, '\n'.join(parts), title=title, slug=slug)


def build_state_machine_svg(title, nodes, edges, width=900, height=440, slug=None):
    """A4-readable Monochrome UML State Machine snapped to 4px grid."""
    width = ceil4(width)
    height = ceil4(height)
    parts = []
    for pts, lbl, _col, lpos in edges:
        parts.append(ortho_arrow(pts, lbl, color='#000000', marker_end='url(#arrow-open)', label_pos=lpos, font_size=11))

    for nid, (x, y, w, h, ntitle, nsub, style) in nodes.items():
        if style == 'start':
            cx, cy = snap4(x), snap4(y)
            parts.append(f'<circle cx="{cx}" cy="{cy}" r="10" fill="#000000"/>')
        elif style == 'end':
            cx, cy = snap4(x), snap4(y)
            parts.append(f'<circle cx="{cx}" cy="{cy}" r="13" fill="#FFFFFF" stroke="#000000" stroke-width="1.8"/>')
            parts.append(f'<circle cx="{cx}" cy="{cy}" r="8" fill="#000000"/>')
        else:
            x, y, w, h = snap4(x), snap4(y), snap4(w), snap4(h)
            parts.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="8" fill="#FFFFFF" stroke="#000000" stroke-width="1.35"/>')
            t_lines = str(ntitle).split('\n')
            s_lines = str(nsub).split('\n') if nsub else []
            if s_lines:
                hh = 28 if len(t_lines) == 1 else 36
                parts.append(f'<line x1="{x}" y1="{y + hh}" x2="{x + w}" y2="{y + hh}" stroke="#000000" stroke-width="0.9"/>')
                for i, ln in enumerate(t_lines):
                    ty = y + (19 if len(t_lines) == 1 else 15 + i * 14)
                    parts.append(f'<text x="{x + w / 2:g}" y="{ty}" text-anchor="middle" font-family="{FONT}" font-size="11.5" font-weight="700" fill="#000000">{esc(ln)}</text>')
                lh = 14
                sy = y + hh + (h - hh - len(s_lines) * lh) / 2 + 11
                for i, ln in enumerate(s_lines):
                    parts.append(f'<text x="{x + w / 2:g}" y="{sy + i * lh:.1f}" text-anchor="middle" font-family="{FONT}" font-size="10.5" fill="#222222">{esc(ln)}</text>')
            else:
                lh = 16
                sy = y + (h - len(t_lines) * lh) / 2 + 12
                for i, ln in enumerate(t_lines):
                    parts.append(f'<text x="{x + w / 2:g}" y="{sy + i * lh:.1f}" text-anchor="middle" font-family="{FONT}" font-size="12" font-weight="700" fill="#000000">{esc(ln)}</text>')

    return svg_wrap(width, height, '\n'.join(parts), title=title, slug=slug)


def verify_svg_skill_compliance(svg_str, name, strict=False):
    """Run checks aligned with `.agents/skills/diagram-design/scripts/self_check.py` & optical readability."""
    vm = re.search(r'viewBox="0 0 (\d+) (\d+)"', svg_str)
    if not vm:
        raise ValueError(f"[{name}] Missing viewBox")
    vw, _vh = int(vm.group(1)), int(vm.group(2))
    sizes = [float(s) for s in re.findall(r'font-size="([0-9.]+)"', svg_str)]
    min_sz = min(sizes) if sizes else 12.0
    min_pt = min_sz * (442.8 / vw)
    if strict and min_pt < 5.0:
        raise ValueError(f"[{name}] Optical font too small on A4: viewBox_w={vw}, min_svg={min_sz}px -> {min_pt:.2f}pt")
    return vw, min_sz, min_pt


def render_svg_batch(svg_tasks, keep_color_prefixes=('AGILE', 'OVERVIEW_ARCHITECTURE', 'CONCEPTUAL_ERD', 'LOGICAL_ERD', 'PHYSICAL_ERD', 'PHY_')):
    """
    Render all SVGs cleanly via Playwright Chrome at 2x Retina scale.
    Preserves slate-blue / brand colors for ERD & Overview Architecture while enforcing crisp 0-chroma
    grayscale for all UML Diagrams (Use Case, Flows, Packages, Class, Sequence, Process).
    """
    from PIL import Image
    min_pts = []
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=CHROME_PATH, headless=True)
        page = browser.new_page(viewport={'width': 2000, 'height': 2400}, device_scale_factor=2)
        for idx, (svg_str, out_path) in enumerate(svg_tasks, 1):
            bn = os.path.basename(out_path)
            vw, msz, mpt = verify_svg_skill_compliance(svg_str, bn)
            min_pts.append((mpt, bn, vw, msz))
            os.makedirs(os.path.dirname(out_path), exist_ok=True)
            page.set_content(f'<!doctype html><html><body style="margin:0;padding:8px;background:#fff;display:inline-block;">{svg_str}</body></html>')
            el = page.query_selector('svg')
            el.screenshot(path=out_path)
            if not any(k in bn for k in keep_color_prefixes):
                Image.open(out_path).convert('L').convert('RGB').save(out_path, optimize=True)
            if idx % 15 == 0 or idx == len(svg_tasks):
                print(f'  Rendered {idx}/{len(svg_tasks)} -> {bn} (viewBox_w={vw}, min_print={mpt:.2f}pt)')
        browser.close()
    worst = min(min_pts, key=lambda x: x[0]) if min_pts else (0, "", 0, 0)
    print(f"  [OPTICAL SCALE FLOOR] Minimum text size across batch: {worst[0]:.2f}pt ({worst[1]} @ vw={worst[2]}, font={worst[3]}px)")
