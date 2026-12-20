"""
Icon-First System Architecture Overview for SCANMS (FA26SE032)
Matches the exact minimalist, icon-centric visual style of FPT capstone reference template 4488,
while staying 100% faithful to SCANMS's REAL codebase & production VPS/Supabase topology:
  - Left Clients (2 real channels — ZERO fake 2nd mobile app, Web separate from Expo):
      1. Browser -> Web App (5 Roles, scanms.io.vn)
      2. Expo -> Mobile App (1 Unified React Native App for all 5 Roles)
  - Top Third parties: 7 real external brand logos (GHN, Cloudinary, payOS, VietQR, Gmail, Google OAuth, BIDV)
  - Center Ubuntu VPS (4 real Docker containers with Docker whale badges):
      1. Reverse Proxy (Caddy)
      2. Backend Server (NestJS + Socket.IO + HuggingFace ONNX)
      3. Web Frontend (Nginx + React + Vite)
      4. Cache (Redis)
  - Right External Managed Cloud (outside VPS):
      Database (Supabase + PostgreSQL)
"""

import re
from pathlib import Path
from diag_svg_core import esc, snap4, svg_wrap, ortho_arrow, FONT

ICON_DIR = Path(r"c:\HW\CAPSTONE\scripts\clean_engine\icons")


def _embed_icon(slug, x, y, size, fill_override=None):
    fp = ICON_DIR / f"{slug}.svg"
    if not fp.exists():
        return ""
    raw = fp.read_text(encoding="utf-8")
    pm = re.search(r'<path[^>]*\bd="([^"]+)"', raw)
    if not pm:
        return ""
    d_path = pm.group(1)
    if fill_override:
        fill = fill_override
    else:
        fm = re.search(r'fill="(#[0-9A-Fa-f]{3,6})"', raw)
        fill = fm.group(1) if fm else "#111111"
    scale = size / 24.0
    return f'<g transform="translate({x:g},{y:g}) scale({scale:.4f})"><path d="{d_path}" fill="{fill}"/></g>'


def _browser_icon(x, y, size=48):
    """Crisp oversized Web Browser vector icon."""
    s = size
    return (
        f'<g transform="translate({x:g},{y:g})">'
        f'<rect x="2" y="5" width="{s-4}" height="{s-10}" rx="5" fill="#FFFFFF" stroke="#2563EB" stroke-width="2.4"/>'
        f'<line x1="2" y1="16" x2="{s-2}" y2="16" stroke="#2563EB" stroke-width="1.8"/>'
        f'<circle cx="9" cy="10.5" r="2" fill="#EF4444"/>'
        f'<circle cx="15.5" cy="10.5" r="2" fill="#F59E0B"/>'
        f'<circle cx="22" cy="10.5" r="2" fill="#10B981"/>'
        f'<circle cx="{s/2:g}" cy="{s/2+5:g}" r="{s*0.18:g}" fill="none" stroke="#1D4ED8" stroke-width="1.8"/>'
        f'<ellipse cx="{s/2:g}" cy="{s/2+5:g}" rx="{s*0.09:g}" ry="{s*0.18:g}" fill="none" stroke="#1D4ED8" stroke-width="1.3"/>'
        f'<line x1="{s/2 - s*0.18:g}" y1="{s/2+5:g}" x2="{s/2 + s*0.18:g}" y2="{s/2+5:g}" stroke="#1D4ED8" stroke-width="1.4"/>'
        f'</g>'
    )


def _docker_badge(x, y, size=20):
    return _embed_icon("docker", x, y, size, "#2496ED")


def _icon_card(x, y, w, h, label, icons=(), brand_text=None, brand_color="#111111", docker=True, custom_icon=None):
    """Minimalist icon-first node card (big crisp icon(s) + 1 short title, just like template 4488)."""
    x, y, w, h = snap4(x), snap4(y), snap4(w), snap4(h)
    out = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="3" fill="#FFFFFF" stroke="#222222" stroke-width="1.3"/>']
    if docker:
        out.append(_docker_badge(x + w - 28, y + 6, 20))

    # Reserve bottom 28px for the clean 1-line role label
    content_h = h - 30
    cy = y + content_h / 2

    if custom_icon == "browser":
        sz = 46
        out.append(_browser_icon(x + (w - sz) / 2, cy - sz / 2 - 2, sz))
    elif len(icons) == 1 and brand_text:
        sz = 36
        out.append(_embed_icon(icons[0], x + (w - sz) / 2, y + 14, sz))
        out.append(
            f'<text x="{x + w / 2:g}" y="{y + 14 + sz + 17:.1f}" text-anchor="middle" '
            f'font-family="{FONT}" font-size="12.5" font-weight="700" fill="{brand_color}">{esc(brand_text)}</text>'
        )
    elif len(icons) == 1:
        sz = 44
        out.append(_embed_icon(icons[0], x + (w - sz) / 2, cy - sz / 2, sz))
    elif len(icons) == 2:
        sz = 34
        gap = 14
        tot = 2 * sz + gap
        ix0 = x + (w - tot) / 2
        iy = y + 18 if brand_text else (cy - sz / 2)
        out.append(_embed_icon(icons[0], ix0, iy, sz))
        out.append(_embed_icon(icons[1], ix0 + sz + gap, iy, sz))
        if brand_text:
            out.append(
                f'<text x="{x + w / 2:g}" y="{iy + sz + 17:.1f}" text-anchor="middle" '
                f'font-family="{FONT}" font-size="11.5" font-weight="700" fill="{brand_color}">{esc(brand_text)}</text>'
            )
    elif len(icons) == 3:
        sz = 28
        gap = 12
        tot = 3 * sz + 2 * gap
        ix0 = x + (w - tot) / 2
        iy = y + 24 if brand_text else (cy - sz / 2)
        for idx, sl in enumerate(icons):
            out.append(_embed_icon(sl, ix0 + idx * (sz + gap), iy, sz))
        if brand_text:
            out.append(
                f'<text x="{x + w / 2:g}" y="{iy + sz + 17:.1f}" text-anchor="middle" '
                f'font-family="{FONT}" font-size="11" font-weight="700" fill="{brand_color}">{esc(brand_text)}</text>'
            )

    out.append(
        f'<text x="{x + w / 2:g}" y="{y + h - 10:.1f}" text-anchor="middle" '
        f'font-family="{FONT}" font-size="12.5" font-weight="700" fill="#111111">{esc(label)}</text>'
    )
    return "\n".join(out)


def _third_party_logos():
    """Compact borderless brand logos row inside Third parties box (x=216..732, vw=920)."""
    p = []
    # 7 evenly spaced logos across x=228..720 (center pitch ~71px)
    # 1. GHN
    p.append('<rect x="230" y="34" width="26" height="24" rx="5" fill="#FF6600"/>')
    p.append(f'<text x="243" y="50" text-anchor="middle" font-family="{FONT}" font-size="10.5" font-weight="800" fill="#FFFFFF">GHN</text>')
    p.append(f'<text x="256" y="76" text-anchor="middle" font-family="{FONT}" font-size="11.5" font-weight="800" fill="#00467F">GHN</text>')

    # 2. Cloudinary
    p.append(_embed_icon("cloudinary", 306, 30, 28))
    p.append(f'<text x="320" y="76" text-anchor="middle" font-family="{FONT}" font-size="11.5" font-weight="700" fill="#3448C5">Cloudinary</text>')

    # 3. payOS
    p.append(f'<text x="392" y="54" text-anchor="middle" font-family="{FONT}" font-size="16" font-weight="800" fill="#5B46F6">payOS</text>')
    p.append(f'<text x="392" y="76" text-anchor="middle" font-family="{FONT}" font-size="10.5" font-weight="700" fill="#444444">CASSO</text>')

    # 4. VietQR
    p.append(f'<text x="454" y="54" text-anchor="end" font-family="{FONT}" font-size="17" font-weight="900" fill="#B91C1C">V</text>')
    p.append(f'<text x="455" y="54" text-anchor="start" font-family="{FONT}" font-size="13.5" font-weight="800" fill="#1E3A5F">IETQR</text>')
    p.append(f'<text x="466" y="76" text-anchor="middle" font-family="{FONT}" font-size="11" font-weight="700" fill="#1E3A5F">QR Bank</text>')

    # 5. Gmail
    p.append(_embed_icon("gmail", 522, 32, 26))
    p.append(f'<text x="535" y="76" text-anchor="middle" font-family="{FONT}" font-size="11.5" font-weight="700" fill="#333333">SMTP/Mail</text>')

    # 6. Google OAuth
    p.append(_embed_icon("google", 594, 32, 26))
    p.append(f'<text x="607" y="76" text-anchor="middle" font-family="{FONT}" font-size="11.5" font-weight="700" fill="#333333">OAuth 2.0</text>')

    # 7. BIDV
    p.append('<rect x="652" y="34" width="58" height="24" rx="4" fill="#006B68"/>')
    p.append(f'<text x="681" y="51" text-anchor="middle" font-family="{FONT}" font-size="12.5" font-weight="800" fill="#FFFFFF">BIDV</text>')
    p.append(f'<text x="681" y="76" text-anchor="middle" font-family="{FONT}" font-size="11" font-weight="700" fill="#006B68">Napas</text>')
    return "\n".join(p)


def make_overview_architecture_pro():
    """Compact A4-readable (`vw=920` -> >=5.8pt text on A4!) System Architecture SVG matching 4488 style."""
    w, h = 920, 568
    p = []

    # Outer containers
    p.append('<rect x="216" y="16" width="516" height="88" fill="#FFFFFF" stroke="#222222" stroke-width="1.35"/>')
    p.append(f'<text x="724" y="97" text-anchor="end" font-family="{FONT}" font-size="11" font-weight="700" fill="#222222">Third parties</text>')

    p.append('<rect x="16" y="148" width="148" height="176" fill="#FFFFFF" stroke="#222222" stroke-width="1.35"/>')
    p.append(f'<text x="90" y="172" text-anchor="middle" font-family="{FONT}" font-size="14.5" font-weight="700" fill="#111111">Web Browser</text>')

    p.append('<rect x="16" y="352" width="148" height="196" fill="#FFFFFF" stroke="#222222" stroke-width="1.35"/>')
    p.append(_embed_icon("expo", 48, 366, 20))
    p.append(f'<text x="74" y="383" font-family="{FONT}" font-size="15.5" font-weight="700" fill="#111111">Expo</text>')

    p.append('<rect x="216" y="148" width="516" height="400" fill="#FFFFFF" stroke="#222222" stroke-width="1.45"/>')
    p.append(_embed_icon("ubuntu", 228, 158, 22))
    p.append(f'<text x="256" y="175" font-family="{FONT}" font-size="14" font-weight="700" fill="#E95420">Ubuntu VPS</text>')

    p.append('<rect x="768" y="148" width="136" height="184" fill="#FAFAFA" stroke="#444444" stroke-width="1.25" stroke-dasharray="6,4"/>')
    p.append(f'<text x="836" y="172" text-anchor="middle" font-family="{FONT}" font-size="12" font-weight="700" fill="#16A34A">Supabase Cloud</text>')

    # Orthogonal connectors with large A4-readable `request`/`response` labels (12px)
    # Web App (x=152, y=244/268) <-> Reverse Proxy (x=232, y=244/268)
    p.append(ortho_arrow([(152, 244), (232, 244)], 'HTTPS/WS', label_pos=(192, 232), font_size=11.5))
    p.append(ortho_arrow([(232, 268), (152, 268)], 'response', dashed=True, label_pos=(192, 286), font_size=11.5))

    # Mobile App (x=152, y=456/484) <-> Reverse Proxy (bottom x=272/300, y=316)
    p.append(ortho_arrow([(152, 456), (272, 456), (272, 316)], 'HTTPS', label_pos=(192, 444), font_size=11.5))
    p.append(ortho_arrow([(300, 316), (300, 484), (152, 484)], 'JSON', dashed=True, label_pos=(192, 502), font_size=11.5))

    # Reverse Proxy (x=352, y=244/268) <-> Backend Server (x=428, y=244/268)
    p.append(ortho_arrow([(352, 244), (428, 244)], 'API / WS', label_pos=(390, 232), font_size=11.5))
    p.append(ortho_arrow([(428, 268), (352, 268)], 'response', dashed=True, label_pos=(390, 286), font_size=11.5))

    # Reverse Proxy (bottom x=328/344) <-> Web Frontend (Nginx serves static SPA bundle; browser calls Backend directly via Caddy)
    p.append(ortho_arrow([(328, 316), (328, 444), (428, 444)], 'GET SPA', label_pos=(384, 432), font_size=11.5))
    p.append(ortho_arrow([(428, 472), (344, 472), (344, 316)], 'bundle', dashed=True, label_pos=(384, 490), font_size=11.5))

    # Backend Server <-> Third parties
    p.append(ortho_arrow([(484, 192), (484, 104)], 'HTTPS / REST', label_pos=(440, 134), font_size=11))
    p.append(ortho_arrow([(524, 104), (524, 192)], 'JSON', dashed=True, label_pos=(556, 134), font_size=11))

    # Backend Server <-> Supabase Cloud Database
    p.append(ortho_arrow([(580, 244), (780, 244)], 'SQL / TLS', label_pos=(664, 232), font_size=11.5))
    p.append(ortho_arrow([(780, 268), (580, 268)], 'rows', dashed=True, label_pos=(618, 286), font_size=11.5))

    # Backend Server <-> Redis Cache (clean orthogonal wires & non-overlapping labels)
    p.append(ortho_arrow([(580, 312), (624, 312), (624, 396)], 'cmd', label_pos=(596, 360), font_size=11.5))
    p.append(ortho_arrow([(676, 396), (676, 292), (580, 292)], 'hit/miss', dashed=True, label_pos=(704, 356), font_size=11.5))

    p.append(_third_party_logos())

    p.append(_icon_card(28, 188, 124, 124, "Web App", custom_icon="browser", docker=False))
    p.append(_icon_card(28, 400, 124, 132, "Mobile App", icons=("react",), brand_text="React Native", brand_color="#00A8D6", docker=False))

    p.append(_icon_card(232, 192, 120, 124, "Reverse Proxy", icons=("caddy",), brand_text="Caddy", brand_color="#1F88C0", docker=True))
    p.append(_icon_card(428, 192, 152, 124, "Backend Server", icons=("nestjs", "socketdotio", "huggingface"), brand_text="NestJS · WS · AI", brand_color="#C81E4C", docker=True))
    p.append(_icon_card(428, 396, 152, 132, "Web Frontend", icons=("nginx", "react", "vite"), brand_text="Nginx · React · Vite", brand_color="#111111", docker=True))
    p.append(_icon_card(600, 396, 116, 132, "Cache", icons=("redis",), brand_text="Redis", brand_color="#DC382D", docker=True))

    p.append(_icon_card(780, 188, 112, 128, "Database", icons=("supabase", "postgresql"), brand_text="PostgreSQL", brand_color="#336791", docker=False))

    return svg_wrap(
        w, h, "\n".join(p),
        title="SCANMS System Architecture Overview",
        desc="Compact A4 icon-first system architecture showing Web Browser and unified Expo React Native Mobile App connecting through Caddy reverse proxy on Ubuntu VPS Docker host, Redis cache, external Supabase PostgreSQL database, and seven third-party integrations.",
        slug="scanms-overview-architecture-pro"
    )
