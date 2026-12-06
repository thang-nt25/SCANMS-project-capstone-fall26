"""
SCANMS Clean SVG Diagram Primitives V2 (FPT 4488 & 3681 Compliant).
Enforces:
- Agile Multi-Stage Cycle (4488/3681 Style)
- Conceptual Chen ERD with Diamonds & Cardinality Labels (4488 p296 Style)
- Clean UML Class Diagrams (3681 Img 13 Style — 0 <<controller>>/<<service>>/<<dto>> noise, <<enumeration>> ONLY on enums)
- Clean UML Sequence Diagrams (3681 Img 12 Style — Top-left pentagon title, Browser/Mobile client lifeline, ZERO arrow numbers, full dashed returns, ALT frames, X termination)
"""

import math
from diag_svg_core import (
    esc, snap4, ceil4, svg_wrap, ortho_arrow, legend_strip, stick_actor, FONT, MONO
)


def _text_w(txt, font_size=11.0, mono=False):
    coeff = 0.62 if mono else 0.56
    return max(18, len(str(txt)) * font_size * coeff)


def _mask_text(x, y, txt, font_size=11.0, bold=False, italic=False, anchor='middle', mono=False, fill='#000000', pad_x=4):
    fam = MONO if mono else FONT
    tw = _text_w(txt, font_size=font_size, mono=mono) + pad_x * 2
    th = ceil4(font_size + 4)
    if anchor == 'middle':
        rx = x - tw / 2
    elif anchor == 'start':
        rx = x - pad_x
    else:
        rx = x - tw + pad_x
    ry = y - font_size + 1
    fw = ' font-weight="700"' if bold else ''
    fs = ' font-style="italic"' if italic else ''
    return (
        f'<rect x="{rx:.1f}" y="{ry:.1f}" width="{tw:.1f}" height="{th}" fill="#FFFFFF"/>'
        f'<text x="{x:g}" y="{y:g}" text-anchor="{anchor}" font-family="{fam}" font-size="{font_size}"{fw}{fs} fill="{fill}">{esc(txt)}</text>'
    )


# =====================================================================
# 1. AGILE ITERATIVE PROCESS DIAGRAM (4488 / 3681 Img 2 Style)
# =====================================================================
def draw_agile_cycle_svg():
    w, h = 880, 592
    cx, cy = 448, 308
    p = []

    # Top title
    p.append(f'<text x="{cx}" y="68" text-anchor="middle" font-family="{FONT}" font-size="44" font-weight="800" letter-spacing="2" fill="#8FA3C7">AGILE</text>')

    # Center light-slate gear with clean green verification tick (exact 4488 Img 2 motif)
    teeth = 12
    r_out, r_in, r_hole = 82, 64, 44
    pts = []
    for i in range(teeth):
        a0 = (2 * math.pi * i) / teeth
        a1 = a0 + (2 * math.pi) / (teeth * 4.2)
        a2 = a0 + (2 * math.pi) / (teeth * 1.9)
        a3 = a0 + (2 * math.pi) / (teeth * 1.35)
        for rad, ang in [(r_in, a0), (r_out, a1), (r_out, a2), (r_in, a3)]:
            pts.append(f'{cx + rad * math.cos(ang):.1f},{cy + rad * math.sin(ang):.1f}')
    p.append(f'<polygon points="{" ".join(pts)}" fill="#D3DCEB"/>')
    p.append(f'<circle cx="{cx}" cy="{cy}" r="{r_hole}" fill="#FFFFFF"/>')
    p.append(f'<path d="M {cx-24},{cy+4} L {cx-6},{cy+24} L {cx+28},{cy-20}" fill="none" stroke="#10B981" stroke-width="14" stroke-linecap="butt" stroke-linejoin="miter"/>')

    # Outer thick circular band geometry (inner R=126, outer R=174 -> mid R=150, thick=48)
    # 1) Plan (Orange horizontal arrow on bottom-left)
    p.append(
        f'<polygon points="96,432 250,432 250,408 308,456 250,504 250,480 96,480" fill="#F99D38"/>'
    )

    # 2) Red declining arc (Deploy -> Review) on left half + bottom tail
    # Outer arc radius 172, inner arc radius 124
    # From ~262 deg (top-left gap near arrow tip) counter-clockwise down to ~134 deg (chevron notch bottom-left)
    p.append(
        f'<path d="M 432,138 A 172,172 0 0 0 280,418 L 328,418 A 124,124 0 0 1 404,192 Z" fill="#F05252"/>'
    )

    # 3) Launch (Red horizontal exit arrow bottom-right)
    p.append(
        f'<polygon points="552,432 696,432 696,408 756,456 696,504 696,480 552,480" fill="#F05252"/>'
    )

    # 4) Blue bottom-right sweep (Design -> Develop -> Test) with arrowhead pointing top-left into Deploy
    # Blue enters from chevron notch at left (~x=320..360, y=432..480), sweeps right and up around cy=308
    p.append(
        f'<path d="M 294,432 L 322,456 L 294,480 L 448,480 A 172,172 0 0 0 492,142 L 502,118 L 434,146 L 478,200 L 486,184 A 124,124 0 0 1 448,432 Z" fill="#4669F2"/>'
    )

    # Clean thin leader callout stems + white dots + slate labels matching Img 2
    callouts = [
        # (dot_x, dot_y, elbow_x, elbow_y, text_x, text_y, anchor, label, sub)
        (178, 456, 178, 520, 178, 540, 'middle', 'Plan', 'Backlog & SRS Scope'),
        (434, 456, 434, 520, 434, 540, 'middle', 'Design', 'ERD, API & Flows'),
        (660, 456, 660, 520, 660, 540, 'middle', 'Launch', 'UAT & Deployment'),
        (596, 366, 646, 344, 660, 344, 'start', 'Develop', 'Backend, Web & Mobile'),
        (560, 224, 620, 196, 634, 196, 'start', 'Test', 'Unit, API & Playwright'),
        (338, 222, 272, 196, 258, 196, 'end', 'Deploy', 'Docker & VPS Sync'),
        (308, 356, 250, 336, 236, 336, 'end', 'Review', 'Supervisor & Sprint QA'),
    ]
    for dx, dy, ex, ey, tx, ty, anc, lbl, sub in callouts:
        p.append(f'<polyline points="{dx},{dy} {ex},{ey} {tx},{ey}" fill="none" stroke="#CBD5E1" stroke-width="1.5"/>')
        p.append(f'<circle cx="{dx}" cy="{dy}" r="4.5" fill="#FFFFFF" stroke="#94A3B8" stroke-width="1.2"/>')
        ly = ty - 2 if anc in ('start', 'end') else ty
        p.append(f'<text x="{tx}" y="{ly}" text-anchor="{anc}" font-family="{FONT}" font-size="18" font-weight="700" fill="#5D749E">{esc(lbl)}</text>')
        p.append(f'<text x="{tx}" y="{ly + 16}" text-anchor="{anc}" font-family="{FONT}" font-size="11.5" fill="#64748B">{esc(sub)}</text>')

    return svg_wrap(
        w, h, '\n'.join(p),
        title='SCANMS Agile Iterative Development Process',
        desc='Seven-stage Agile development lifecycle (Plan, Design, Develop, Test, Deploy, Review, Launch) governing SCANMS iterative sprints.',
        slug='scanms-agile-scrum-process'
    )


# =====================================================================
# 2. CHEN CONCEPTUAL ERD (Rectangle Entities + Diamond Relationships)
# =====================================================================
def render_chen_conceptual_sheet(title, desc, slug, nodes, rels, width=920):
    """
    nodes: [(id, cx, cy, label, bw, bh)]
    rels:  [(src_id, dst_id, verb, card1, card2, dx, dy)]
    """
    n_map = {nid: (cx, cy, lbl, bw, bh) for nid, cx, cy, lbl, bw, bh in nodes}
    max_y = max(cy + bh / 2 for _, _, cy, _, _, bh in nodes)
    if rels:
        max_y = max(max_y, max(dy + 28 for *_, dx, dy in rels))
    leg_y = ceil4(max_y + 24)
    h = ceil4(leg_y + 52)
    p = []

    def _edge_pt(cx1, cy1, bw1, bh1, cx2, cy2):
        # Orthogonal attachment side based on dominant displacement
        dx, dy = cx2 - cx1, cy2 - cy1
        if abs(dx) >= abs(dy):
            return (cx1 + (bw1 / 2 if dx > 0 else -bw1 / 2), cy1), 'H'
        return (cx1, cy1 + (bh1 / 2 if dy > 0 else -bh1 / 2)), 'V'

    def _card_pos(ex, ey, cx_to, cy_to, orient):
        if orient == 'H':
            sx = ex + (16 if cx_to > ex else -16)
            return sx, ey - 8
        sy = ey + (16 if cy_to > ey else -10)
        return ex + 14, sy

    # Pass 1: orthogonal connecting legs (drawn behind shapes)
    card_labels = []
    diamonds = []
    dw, dh = 120, 50
    for item in rels:
        s_id, d_id, verb, c1, c2, dx, dy = item
        scx, scy, _, sbw, sbh = n_map[s_id]
        dcx, dcy, _, dbw, dbh = n_map[d_id]

        (sx, sy), s_or = _edge_pt(scx, scy, sbw, sbh, dx, dy)
        (ex, ey), d_or = _edge_pt(dcx, dcy, dbw, dbh, dx, dy)

        # Diamond attachment vertices (left/right or top/bottom)
        if abs(sx - dx) >= abs(sy - dy):
            dsx = dx + (-dw / 2 if sx < dx else dw / 2)
            dsy = dy
        else:
            dsx = dx
            dsy = dy + (-dh / 2 if sy < dy else dh / 2)

        if abs(ex - dx) >= abs(ey - dy):
            dex = dx + (-dw / 2 if ex < dx else dw / 2)
            dey = dy
        else:
            dex = dx
            dey = dy + (-dh / 2 if ey < dy else dh / 2)

        if sx == dsx or sy == dsy:
            p.append(f'<line x1="{sx:g}" y1="{sy:g}" x2="{dsx:g}" y2="{dsy:g}" stroke="#000000" stroke-width="1.25"/>')
        else:
            mx = snap4((sx + dsx) / 2) if s_or == 'H' else sx
            my = sy if s_or == 'H' else snap4((sy + dsy) / 2)
            p.append(f'<path d="M {sx:g},{sy:g} L {mx:g},{my:g} L {dsx:g},{dsy:g}" fill="none" stroke="#000000" stroke-width="1.25"/>')

        if ex == dex or ey == dey:
            p.append(f'<line x1="{dex:g}" y1="{dey:g}" x2="{ex:g}" y2="{ey:g}" stroke="#000000" stroke-width="1.25"/>')
        else:
            mx = snap4((dex + ex) / 2) if d_or == 'H' else ex
            my = ey if d_or == 'H' else snap4((dey + ey) / 2)
            p.append(f'<path d="M {dex:g},{dey:g} L {mx:g},{my:g} L {ex:g},{ey:g}" fill="none" stroke="#000000" stroke-width="1.25"/>')

        c1x, c1y = _card_pos(sx, sy, dsx, dsy, s_or)
        c2x, c2y = _card_pos(ex, ey, dex, dey, d_or)
        if c1:
            card_labels.append((c1x, c1y, c1))
        if c2:
            card_labels.append((c2x, c2y, c2))
        diamonds.append((dx, dy, verb))

    # Pass 2: Diamonds
    for dx, dy, verb in diamonds:
        pts = f'{dx:g},{dy - dh/2:g} {dx + dw/2:g},{dy:g} {dx:g},{dy + dh/2:g} {dx - dw/2:g},{dy:g}'
        p.append(f'<polygon points="{pts}" fill="#FFFFFF" stroke="#000000" stroke-width="1.25"/>')
        lines = verb.split('\n')
        sy = dy - (len(lines) - 1) * 6 + 4
        for li, ln in enumerate(lines):
            p.append(f'<text x="{dx:g}" y="{sy + li*12:.1f}" text-anchor="middle" font-family="{FONT}" font-size="10.5" font-weight="600" fill="#000000">{esc(ln)}</text>')

    # Pass 3: Entity Rectangles
    for nid, cx, cy, lbl, bw, bh in nodes:
        rx, ry = snap4(cx - bw / 2), snap4(cy - bh / 2)
        p.append(f'<rect x="{rx}" y="{ry}" width="{bw}" height="{bh}" rx="3" fill="#EFEFEF" stroke="#000000" stroke-width="1.4"/>')
        lines = lbl.split('\n')
        sy = ry + (bh - len(lines) * 14) / 2 + 11
        for li, ln in enumerate(lines):
            p.append(f'<text x="{rx + bw/2:g}" y="{sy + li*14:.1f}" text-anchor="middle" font-family="{FONT}" font-size="11.5" font-weight="700" fill="#000000">{esc(ln)}</text>')

    # Pass 4: Cardinality labels cleanly above wires
    for lx, ly, txt in card_labels:
        p.append(_mask_text(lx, ly, txt, font_size=10.5, bold=True))

    p.append(legend_strip(width, leg_y, [
        ('entity', 'Conceptual Entity (Rectangle)'),
        ('diamond', 'Relationship Verb (Diamond)'),
        ('card', 'Cardinality (1, N, M)'),
    ]))
    return svg_wrap(w=width, h=h, body='\n'.join(p), title=title, desc=desc, slug=slug)


# =====================================================================
# 3. CLEAN UML CLASS DIAGRAM (3681 Img 13 Style — Zero <<>> Class Noise)
# =====================================================================
def draw_uml_class_diagram(title, desc, slug, boxes, edges, width=880):
    """
    boxes: list of dicts {
      id, x, y, w, name,
      kind: 'class' | 'enum' | 'interface',  # ONLY enum/interface render guillemets!
      attrs: list[str],
      methods: list[str]
    }
    edges: list of dicts {
      pts: [(x,y), ...],
      kind: 'use' | 'implements' | 'assoc' | 'comp',
      label: str (default 'Use' / 'Implements' / ''),
      label_pos: (lx, ly) | None,
      c1: str | None, c1_pos: (x,y) | None,
      c2: str | None, c2_pos: (x,y) | None
    }
    """
    p = []
    # Draw edges FIRST so boxes cover endpoints cleanly
    edge_labels = []
    for e in edges:
        pts = e['pts']
        kind = e.get('kind', 'use')
        dashed = kind in ('use', 'implements')
        m_end = None
        m_start = None
        if kind == 'use':
            m_end = 'url(#arrow-open)'
        elif kind == 'implements':
            m_end = 'url(#tri-open)'
        elif kind == 'comp':
            m_start = 'url(#diamond-filled)'
            m_end = 'url(#arrow-open)'
        p.append(ortho_arrow(pts, label='', dashed=dashed, marker_start=m_start, marker_end=m_end))
        lbl = e.get('label')
        if lbl is None:
            lbl = 'Use' if kind == 'use' else ('Implements' if kind == 'implements' else '')
        if lbl:
            if e.get('label_pos'):
                lx, ly = e['label_pos']
            else:
                # Midpoint along longest segment
                best_i, best_d = 0, -1
                for i in range(len(pts) - 1):
                    d = abs(pts[i+1][0] - pts[i][0]) + abs(pts[i+1][1] - pts[i][1])
                    if d > best_d:
                        best_d, best_i = d, i
                lx = (pts[best_i][0] + pts[best_i+1][0]) / 2
                ly = (pts[best_i][1] + pts[best_i+1][1]) / 2 + 4
            edge_labels.append((lx, ly, lbl, False))
        if e.get('c1') and e.get('c1_pos'):
            edge_labels.append((e['c1_pos'][0], e['c1_pos'][1], e['c1'], True))
        if e.get('c2') and e.get('c2_pos'):
            edge_labels.append((e['c2_pos'][0], e['c2_pos'][1], e['c2'], True))

    max_y = 100
    for b in boxes:
        bx, by, bw = snap4(b['x']), snap4(b['y']), snap4(b['w'])
        kind = b.get('kind', 'class')
        attrs = b.get('attrs') or []
        methods = b.get('methods') or []
        has_stereo = kind in ('enum', 'interface')
        hdr_h = 38 if has_stereo else 26
        attr_h = ceil4(max(18, len(attrs) * 16 + 10))
        show_meth_comp = (kind != 'enum') or bool(methods)
        meth_h = ceil4(max(18, len(methods) * 16 + 10)) if show_meth_comp else 0
        total_h = hdr_h + attr_h + meth_h
        max_y = max(max_y, by + total_h)

        hdr_fill = '#F4F4F5' if kind == 'class' else '#EFEFEF'
        p.append(f'<rect x="{bx}" y="{by}" width="{bw}" height="{total_h}" fill="#FFFFFF" stroke="#000000" stroke-width="1.35"/>')
        p.append(f'<rect x="{bx}" y="{by}" width="{bw}" height="{hdr_h}" fill="{hdr_fill}" stroke="#000000" stroke-width="1.25"/>')
        if kind == 'enum':
            p.append(f'<text x="{bx+bw/2:g}" y="{by+14}" text-anchor="middle" font-family="{FONT}" font-size="10.5" font-style="italic" fill="#333333">«enumeration»</text>')
            p.append(f'<text x="{bx+bw/2:g}" y="{by+30}" text-anchor="middle" font-family="{FONT}" font-size="12" font-weight="700" fill="#000000">{esc(b["name"])}</text>')
        elif kind == 'interface':
            p.append(f'<text x="{bx+bw/2:g}" y="{by+14}" text-anchor="middle" font-family="{FONT}" font-size="10.5" font-style="italic" fill="#333333">«interface»</text>')
            p.append(f'<text x="{bx+bw/2:g}" y="{by+30}" text-anchor="middle" font-family="{FONT}" font-size="12" font-weight="700" fill="#000000">{esc(b["name"])}</text>')
        else:
            p.append(f'<text x="{bx+bw/2:g}" y="{by+17}" text-anchor="middle" font-family="{FONT}" font-size="12" font-weight="700" fill="#000000">{esc(b["name"])}</text>')

        ay = by + hdr_h
        for i, a in enumerate(attrs):
            p.append(f'<text x="{bx+8}" y="{ay + 15 + i*16}" font-family="{FONT}" font-size="10.5" fill="#111111">{esc(a)}</text>')

        if show_meth_comp:
            my = ay + attr_h
            p.append(f'<line x1="{bx}" y1="{my}" x2="{bx+bw}" y2="{my}" stroke="#000000" stroke-width="1.05"/>')
            for i, m in enumerate(methods):
                p.append(f'<text x="{bx+8}" y="{my + 15 + i*16}" font-family="{FONT}" font-size="10.5" fill="#000000">{esc(m)}</text>')

    # Paint connector labels & multiplicities on top of wires cleanly
    for lx, ly, txt, is_bold in edge_labels:
        p.append(_mask_text(lx, ly, txt, font_size=10.5, bold=is_bold))

    leg_y = ceil4(max_y + 18)
    h = ceil4(leg_y + 44)
    has_impl = any(e.get('kind') == 'implements' for e in edges)
    leg_items = [('dashed_arrow', 'Use Dependency')]
    if has_impl:
        leg_items.append(('impl', 'Implements Interface'))
    leg_items.append(('solid_arrow', 'Association (1 — 1..*)'))
    p.append(legend_strip(width, leg_y, leg_items))
    return svg_wrap(w=width, h=h, body='\n'.join(p), title=title, desc=desc, slug=slug)


# =====================================================================
# 4. CLEAN UML SEQUENCE DIAGRAM (3681 Img 12 + Zero Arrow Numbers)
# =====================================================================
def draw_uml_sequence_diagram(title, desc, slug, participants, steps, frames=None, width=880):
    """
    participants: [(pid, label, is_stick, terminate_x)]
    steps: [(src, dst, text_or_lines, is_dashed, is_self)]  # NO numbers prepended!
    frames: [{'kind': 'alt'|'opt'|'loop', 'branches': [(step_idx, guard_label), ...], 'end_idx': int}]
    """
    n_p = len(participants)
    margin_x = 40
    usable_w = width - 2 * margin_x
    col_step = usable_w / max(1, n_p - 1) if n_p > 1 else usable_w
    px_map = {}
    box_w_map = {}

    for idx, (pid, lbl, is_stick, _) in enumerate(participants):
        cx = snap4(margin_x + 48 + idx * ((usable_w - 96) / max(1, n_p - 1)))
        px_map[pid] = cx
        lines = lbl.split('\n')
        max_len = max(len(l) for l in lines)
        bw = ceil4(max(86, min(140, max_len * 6.8 + 16)))
        box_w_map[pid] = bw

    # Ensure adjacent participant header boxes don't overlap
    if n_p > 1:
        # Spread horizontally if needed cleanly across width
        avail_centers = [snap4(68 + idx * ((width - 136) / (n_p - 1))) for idx in range(n_p)]
        for idx, (pid, lbl, _, _) in enumerate(participants):
            px_map[pid] = avail_centers[idx]

    # Pre-compute step y coordinates with clean clearance below top headers (`header bottom = 92`)
    cur_y = 144
    step_y = []
    step_is_mult = []
    for s_idx, (src, dst, txt, is_dashed, is_self) in enumerate(steps):
        # Extra headroom if a frame branch starts right at this step
        if frames:
            for fr in frames:
                for b_idx, (bi, _) in enumerate(fr.get('branches', [])):
                    if bi == s_idx:
                        cur_y += 28 if b_idx == 0 else 22
        step_y.append(cur_y)
        lines = str(txt).split('\n')
        gap = 42 if is_self else (36 + (len(lines) - 1) * 14)
        cur_y += gap

    end_lifeline_y = ceil4(cur_y + 30)
    total_h = ceil4(end_lifeline_y + 24)
    p = []

    # Outer frame matching 3681 Img 12
    p.append(f'<rect x="8" y="8" width="{width-16}" height="{total_h-16}" fill="#FFFFFF" stroke="#000000" stroke-width="1.25"/>')

    # Top-left pentagon Title badge
    tw_badge = ceil4(max(136, _text_w(title, 11.5) + 28))
    bh_badge = 28
    p.append(
        f'<polygon points="8,8 {8+tw_badge},8 {8+tw_badge},{8+bh_badge-10} {8+tw_badge-10},{8+bh_badge} 8,{8+bh_badge}" '
        f'fill="#FFFFFF" stroke="#000000" stroke-width="1.2"/>'
    )
    p.append(f'<text x="18" y="26" font-family="{FONT}" font-size="11.5" font-weight="700" fill="#000000">{esc(title)}</text>')

    # Combined fragment frames (ALT / OPT / LOOP) drawn behind arrows & bars; guards drawn AFTER bars!
    guard_labels = []
    if frames:
        for fr in frames:
            brs = fr.get('branches', [])
            if not brs:
                continue
            s_start = brs[0][0]
            s_end = fr.get('end_idx', len(steps) - 1)
            used_px = [px_map[steps[si][k]] for si in range(s_start, s_end + 1) for k in (0, 1)]
            min_used = min(used_px)
            # If Actor 'A' is outside frame (e.g., min_used is 'UI'), nest frame left wall cleanly in aisle between A and UI!
            fx0 = snap4(max(24, (px_map['A'] + 18) if ('A' in px_map and min_used > px_map['A'] + 60) else (min_used - 44)))
            fx1 = snap4(min(width - 20, max(used_px) + 40))
            y_top = snap4(step_y[s_start] - 32)
            y_bot = snap4(step_y[s_end] + 24)
            p.append(f'<rect x="{fx0}" y="{y_top}" width="{fx1 - fx0}" height="{y_bot - y_top}" fill="none" stroke="#000000" stroke-width="1.15"/>')
            kind_lbl = fr.get('kind', 'alt')
            kw_w = 42
            p.append(f'<polygon points="{fx0},{y_top} {fx0+kw_w},{y_top} {fx0+kw_w},{y_top+14} {fx0+kw_w-8},{y_top+20} {fx0},{y_top+20}" fill="#FFFFFF" stroke="#000000" stroke-width="1.1"/>')
            p.append(f'<text x="{fx0+8}" y="{y_top+14}" font-family="{FONT}" font-size="10.5" font-weight="700" fill="#000000">{esc(kind_lbl)}</text>')
            for bi, (s_idx, guard) in enumerate(brs):
                gy = snap4(step_y[s_idx] - 18) if bi > 0 else snap4(y_top + 32)
                if bi > 0:
                    p.append(f'<line x1="{fx0}" y1="{step_y[s_idx] - 26}" x2="{fx1}" y2="{step_y[s_idx] - 26}" stroke="#000000" stroke-width="1.0" stroke-dasharray="5,4"/>')
                guard_labels.append((fx0 + 8, gy, guard))

    # Vertical dashed lifelines
    for pid, lbl, is_stick, term_x in participants:
        cx = px_map[pid]
        top_line_y = 104 if is_stick else 92
        p.append(f'<line x1="{cx}" y1="{top_line_y}" x2="{cx}" y2="{end_lifeline_y}" stroke="#222222" stroke-width="1.1" stroke-dasharray="4,4"/>')
        if term_x and not is_stick:
            p.append(f'<path d="M {cx-8},{end_lifeline_y-8} L {cx+8},{end_lifeline_y+8} M {cx+8},{end_lifeline_y-8} L {cx-8},{end_lifeline_y+8}" stroke="#000000" stroke-width="1.2"/>')

    # Activation bars on non-actor participants (span first interaction to last return on each lifeline)
    first_use, last_use = {}, {}
    for idx, (src, dst, _, _, is_self) in enumerate(steps):
        y = step_y[idx]
        for pid in (src, dst):
            if pid not in first_use:
                first_use[pid] = y
            last_use[pid] = y + (22 if is_self else 0)
    for pid, lbl, is_stick, _ in participants:
        if not is_stick and pid in first_use:
            cx = px_map[pid]
            ay0 = first_use[pid] - 4
            ay1 = max(ay0 + 22, last_use[pid] + 8)
            p.append(f'<rect x="{cx-5}" y="{ay0}" width="10" height="{ay1 - ay0}" fill="#FFFFFF" stroke="#000000" stroke-width="1.1"/>')

    # Guard labels rendered AFTER activation bars so text is never clipped!
    for gx, gy, glbl in guard_labels:
        p.append(_mask_text(gx, gy, glbl, font_size=10, bold=True, anchor='start', fill='#111111'))

    # Participant Headers (Stick actor or sharp box)
    for pid, lbl, is_stick, _ in participants:
        cx = px_map[pid]
        if is_stick:
            p.append(stick_actor(cx, 64, lbl, font_size=10.5))
        else:
            bw = box_w_map[pid]
            lines = lbl.split('\n')
            bh = 40 if len(lines) > 1 else 34
            by = 54
            p.append(f'<rect x="{cx - bw/2:g}" y="{by}" width="{bw}" height="{bh}" fill="#FFFFFF" stroke="#000000" stroke-width="1.2"/>')
            sy = by + (bh - len(lines) * 13) / 2 + 10
            for li, ln in enumerate(lines):
                p.append(f'<text x="{cx:g}" y="{sy + li*13:.1f}" text-anchor="middle" font-family="{FONT}" font-size="10.5" font-weight="600" fill="#000000">{esc(ln)}</text>')

    # Messages (ZERO arrow numbers!)
    for idx, (src, dst, txt, is_dashed, is_self) in enumerate(steps):
        y = step_y[idx]
        x1, x2 = px_map[src], px_map[dst]
        lines = str(txt).split('\n')
        if is_self or src == dst:
            p.append(
                f'<path d="M {x1+5},{y} H {x1+38} V {y+20} H {x1+7}" fill="none" stroke="#000000" stroke-width="1.15" marker-end="url(#arrow)"/>'
            )
            for li, ln in enumerate(lines):
                p.append(_mask_text(x1 + 44, y + 6 + li * 13, ln, font_size=10.5, anchor='start'))
        else:
            sx = x1 + (5 if x2 > x1 else -5)
            dx = x2 - (6 if x2 > x1 else -6)
            dash = ' stroke-dasharray="5,4"' if is_dashed else ''
            mend = 'url(#arrow-open)' if is_dashed else 'url(#arrow)'
            p.append(f'<line x1="{sx:g}" y1="{y}" x2="{dx:g}" y2="{y}" stroke="#000000" stroke-width="1.2"{dash} marker-end="{mend}"/>')
            mx = (x1 + x2) / 2
            base_ly = y - 6 - (len(lines) - 1) * 13
            for li, ln in enumerate(lines):
                p.append(_mask_text(mx, base_ly + li * 13, ln, font_size=10.5, anchor='middle'))

    return svg_wrap(w=width, h=total_h, body='\n'.join(p), title=title, desc=desc, slug=slug)
