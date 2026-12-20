"""
Regenerates ALL SCANMS (FA26SE032) Thesis Diagrams (FPT 4488 & 3681 Compliant + A4 Print Scaled):
- 1 WBS & 16-Week Fall 2026 Sprint Gantt Chart (Chapter II)
- 1 Multi-Stage Colorful AGILE Cycle Diagram (Chapter II.2.1 — diagrams_extended.py)
- 1 System Context Diagram with 6 separate external integrations (Chapter III.1)
- 1 Overview Use Case + 5 Role Use Case Sub-Diagrams covering UC-01..UC-90 (Chapter III.2.2 — diagrams_extended.py)
- 5 Role-Based Screen Flow Diagrams covering Web & Mobile Role Tabs + nested modals (Chapter III.3.1.1)
- 5 Chen Conceptual ERDs + 5 Logical Crow's Foot ERDs covering 57/57 Active Entities (Chapter III.3.1.5 — diagrams_extended.py)
- 1 System Architecture Overview (arch_overview_pro.py) + 3 UML Package Diagrams (Web, Backend, Mobile) (Chapter IV.1)
- 9 Balanced Physical DB Schema Cluster Diagrams covering 57/57 SQL Tables (Chapter IV.2 — physical_erd_domains.py)
- 32 Action-Based Detailed Design Class & Unnumbered Sequence Diagrams (Chapter IV.3 — detailed_design_diagrams.py)
- 2 Monochrome Test Coverage & UAT Verification Charts (Chapter V)
"""

import os
from diag_svg_core import (
    esc, snap4, ceil4, svg_wrap, box, uml_package_box,
    ortho_arrow, legend_strip, render_svg_batch, FONT, MONO
)
from diagrams_extended import (
    make_agile_process_diagram, make_use_case_suite, make_conceptual_and_logical_erds
)
from detailed_design_diagrams import make_detailed_design_diagrams
from arch_overview_pro import make_overview_architecture_pro
from backend_packages_pro import build_all_be_packages

ARCH_DIR = r'c:\HW\CAPSTONE\docs\architecture'
DIAG_DIR = r'c:\HW\CAPSTONE\docs\diagrams'


# =====================================================================
# 1. WBS & 16-WEEK FALL 2026 GANTT CHART (Chapter II)
# =====================================================================
def make_wbs_gantt():
    w, h = 900, 608
    weeks = [f'W{i}' for i in range(1, 17)]
    tasks = [
        ('WBS-01', 'Charter, SRS & Scope Alignment', 'All 4', 1, 2, '#555555'),
        ('WBS-02', 'IAM, RBAC, Stores & eKYC Checker', 'Thắng', 2, 5, '#222222'),
        ('WBS-03', '2-Tier SKUs, MAP Floor & AI Match', 'Thịnh', 3, 7, '#444444'),
        ('WBS-04', 'Deal Chat & Deals (<=16% / >16%)', 'Thịnh', 5, 9, '#444444'),
        ('WBS-05', '14D Sample SLA, Smart Link & Coupon', 'Tuấn', 4, 9, '#666666'),
        ('WBS-06', 'Checkout, Anti-SelfRef & PayOS', 'Tuấn', 6, 10, '#666666'),
        ('WBS-07', 'GHN Multi-Warehouse & Webhooks', 'Quý', 6, 11, '#333333'),
        ('WBS-08', '14D Return Tribunal & Clawback', 'Quý', 8, 12, '#333333'),
        ('WBS-09', '2-Stage Settlement, Lock & 10% PIT', 'Thắng', 8, 13, '#111111'),
        ('WBS-10', 'Mobile Companion App (5 Roles)', 'Tuấn', 7, 13, '#666666'),
        ('WBS-11', 'KPI Escrow & Coupon Maker-Checker', 'All 4', 11, 13, '#222222'),
        ('WBS-12', 'Automated Tests, Staging & UAT', 'All 4', 12, 16, '#444444'),
    ]
    left_w = 408
    col_w = 28
    row_h = 40
    top_y = 60

    p = []
    p.append(f'<rect x="16" y="16" width="{w-32}" height="44" fill="#EFEFEF" stroke="#000000" stroke-width="1.2"/>')
    p.append(f'<text x="24" y="42" font-family="{FONT}" font-size="12" font-weight="700" fill="#000000">Work Package</text>')
    p.append(f'<text x="{left_w-32}" y="42" text-anchor="middle" font-family="{FONT}" font-size="11.5" font-weight="700" fill="#000000">Owner</text>')
    for i, wk in enumerate(weeks):
        gx = left_w + i * col_w
        p.append(f'<line x1="{gx}" y1="16" x2="{gx}" y2="{top_y + len(tasks)*row_h}" stroke="#CCCCCC" stroke-width="1"/>')
        p.append(f'<text x="{gx + col_w/2:g}" y="42" text-anchor="middle" font-family="{MONO}" font-size="10.5" font-weight="700" fill="#000000">{wk}</text>')

    for idx, (code, name, owner, s_wk, e_wk, col) in enumerate(tasks):
        ry = top_y + idx * row_h
        bg = '#FFFFFF' if idx % 2 == 0 else '#F8F8F8'
        p.append(f'<rect x="16" y="{ry}" width="{w-32}" height="{row_h}" fill="{bg}" stroke="#CCCCCC" stroke-width="0.9"/>')
        p.append(f'<text x="24" y="{ry+24}" font-family="{MONO}" font-size="11" font-weight="700" fill="#000000">{code}</text>')
        p.append(f'<text x="80" y="{ry+24}" font-family="{FONT}" font-size="11.5" fill="#000000">{esc(name)}</text>')
        p.append(f'<text x="{left_w-32}" y="{ry+24}" text-anchor="middle" font-family="{FONT}" font-size="11" fill="#222222">{esc(owner)}</text>')
        bx = left_w + (s_wk - 1) * col_w + 3
        bw = (e_wk - s_wk + 1) * col_w - 6
        p.append(f'<rect x="{bx}" y="{ry+8}" width="{bw}" height="24" rx="2" fill="{col}" stroke="#000000" stroke-width="0.8"/>')
        p.append(f'<text x="{bx+bw/2:g}" y="{ry+24}" text-anchor="middle" font-family="{MONO}" font-size="9.5" font-weight="700" fill="#FFFFFF">{s_wk}-{e_wk}</text>')

    p.append(f'<rect x="16" y="16" width="{w-32}" height="{44 + len(tasks)*row_h}" fill="none" stroke="#000000" stroke-width="1.25"/>')

    for m_wk, m_lbl in [(4, 'M1 (W4)'), (8, 'M2 (W8)'), (15, 'Defense (W15)')]:
        mx = snap4(left_w + (m_wk - 0.5) * col_w)
        y_end = top_y + len(tasks) * row_h
        p.append(f'<line x1="{mx}" y1="60" x2="{mx}" y2="{y_end + 18}" stroke="#000000" stroke-width="1.3" stroke-dasharray="5,4"/>')
        bw_m = ceil4(max(80, len(m_lbl) * 7.5 + 18))
        rx_m = snap4(mx - bw_m / 2)
        p.append(f'<rect x="{rx_m}" y="{y_end + 18}" width="{bw_m}" height="24" rx="2" fill="#EFEFEF" stroke="#000000" stroke-width="1"/>')
        p.append(f'<text x="{rx_m + bw_m/2:g}" y="{y_end + 34}" text-anchor="middle" font-family="{FONT}" font-size="11" font-weight="700" fill="#000000">{esc(m_lbl)}</text>')

    return svg_wrap(
        w, h, '\n'.join(p),
        title='SCANMS 16-Week Fall 2026 WBS & Sprint Gantt Schedule',
        desc='Compact A4 Gantt chart detailing twelve work packages across five core functional domains over sixteen weeks.',
        slug='scanms-wbs-gantt'
    )


# =====================================================================
# 2. SYSTEM CONTEXT DIAGRAM (4488 Img 3 Cardinal Style — Zero Crowding)
# =====================================================================
def make_context_diagram():
    w, h = 1080, 768
    cx, cy, rad = 472, 368, 114
    p = []

    def ext_box(x, y, bw, bh, title):
        x, y, bw, bh = snap4(x), snap4(y), snap4(bw), snap4(bh)
        lines = title.split('\n')
        lh = 16
        sy = y + (bh - len(lines) * lh) / 2 + 12
        out = [f'<rect x="{x}" y="{y}" width="{bw}" height="{bh}" rx="6" fill="#FFFFFF" stroke="#000000" stroke-width="1.3"/>']
        for i, ln in enumerate(lines):
            out.append(f'<text x="{x+bw/2:g}" y="{sy + i*lh:.1f}" text-anchor="middle" font-family="{FONT}" font-size="11.5" font-weight="700" fill="#000000">{esc(ln)}</text>')
        return '\n'.join(out)

    # TOP: System Admin (x=392..552, y=24..88) -> straight vertical arrows
    p.append(ortho_arrow([(444, 88), (444, 258)], 'Stores, Staff &\n>16% Deals', label_pos=(376, 172), font_size=11))
    p.append(ortho_arrow([(500, 258), (500, 88)], 'GL Ledger &\nAudit Logs', label_pos=(568, 172), font_size=11))

    # LEFT UPPER: Customer (x=20..188, y=260..328) -> straight horizontal arrows directly into circle rim
    p.append(ortho_arrow([(188, 280), (388, 280)], 'Orders, KOL Coupon\n& 14D Returns', label_pos=(278, 248), font_size=11))
    p.append(ortho_arrow([(368, 312), (188, 312)], 'Receipts, Tracking\n& Refunds', label_pos=(274, 338), font_size=11))

    # LEFT LOWER: Collaborator (x=20..188, y=408..476) -> straight horizontal arrows directly into circle rim
    p.append(ortho_arrow([(188, 424), (370, 424)], 'eKYC, Deals &\nPayout >=200k', label_pos=(274, 394), font_size=11))
    p.append(ortho_arrow([(388, 456), (188, 456)], 'Smart Links, QR,\nCoupons & Wallet', label_pos=(278, 484), font_size=11))

    # BOTTOM LEFT: Shop Manager (x=220..384, y=672..736) -> clean bus labels offset from vertical arrows
    p.append(ortho_arrow([(276, 672), (276, 548), (396, 548), (396, 460)], '2-Tier SKUs, <=16%\nDeals & GHN', label_pos=(276, 520), font_size=11))
    p.append(ortho_arrow([(420, 472), (420, 612), (332, 612), (332, 672)], 'AI Radar & Sample /\nReturn Queues', label_pos=(372, 588), font_size=11))

    # BOTTOM RIGHT-OF-CENTER: System Manager (x=500..664, y=672..736)
    p.append(ortho_arrow([(548, 672), (548, 536), (512, 536), (512, 476)], 'eKYC, SKU & 10%\nPIT Sign-Off', label_pos=(616, 546), font_size=11))
    p.append(ortho_arrow([(480, 482), (480, 612), (600, 612), (600, 672)], 'Disputes & Payout\nAudit Queues', label_pos=(566, 638), font_size=11))

    # RIGHT COLUMN: 6 Separate External Providers (`x=884..1056`, spaced every 114px vertically for 0 border collision!)
    # 1) PayOS / VietQR (y=44..100)
    p.append(ortho_arrow([(552, 284), (552, 200), (684, 200), (684, 62), (884, 62)], 'Create VietQR Link', label_pos=(784, 44), font_size=11))
    p.append(ortho_arrow([(884, 86), (708, 86), (708, 224), (566, 224), (566, 298)], 'PAID Webhook', dashed=True, label_pos=(792, 108), font_size=11))

    # 2) GHN Express API v2 (y=158..214)
    p.append(ortho_arrow([(574, 314), (732, 314), (732, 174), (884, 174)], 'Book Waybills', label_pos=(804, 156), font_size=11))
    p.append(ortho_arrow([(884, 198), (754, 198), (754, 330), (580, 330)], 'DELIVERED Sync', dashed=True, label_pos=(812, 222), font_size=11))

    # 3) BIDV / Napas 24/7 (y=272..328)
    p.append(ortho_arrow([(584, 346), (778, 346), (778, 288), (884, 288)], '90% Net Payout', label_pos=(826, 270), font_size=11))
    p.append(ortho_arrow([(884, 314), (798, 314), (798, 362), (586, 362)], 'Bank Receipt', dashed=True, label_pos=(834, 338), font_size=11))

    # 4) Email Service SMTP (y=388..444)
    p.append(ortho_arrow([(584, 394), (760, 394), (760, 416), (884, 416)], '6-Digit OTP & Alerts', label_pos=(818, 396), font_size=11))

    # 5) Cloudinary Storage (y=502..558)
    p.append(ortho_arrow([(574, 424), (720, 424), (720, 530), (884, 530)], 'eKYC, Chat & Proofs', label_pos=(800, 508), font_size=11))

    # 6) Google OAuth 2.0 (y=616..672)
    p.append(ortho_arrow([(556, 446), (684, 446), (684, 644), (884, 644)], 'OAuth Token Exchange', label_pos=(784, 622), font_size=11))

    # Central System Circle
    p.append(f'<circle cx="{cx}" cy="{cy}" r="{rad}" fill="#FFFFFF" stroke="#000000" stroke-width="1.65"/>')
    p.append(f'<text x="{cx}" y="{cy-22}" text-anchor="middle" font-family="{FONT}" font-size="13.5" font-weight="700" fill="#000000">Sales Collaborator &amp;</text>')
    p.append(f'<text x="{cx}" y="{cy-2}" text-anchor="middle" font-family="{FONT}" font-size="13.5" font-weight="700" fill="#000000">Affiliate Network</text>')
    p.append(f'<text x="{cx}" y="{cy+18}" text-anchor="middle" font-family="{FONT}" font-size="13.5" font-weight="700" fill="#000000">Management System</text>')
    p.append(f'<text x="{cx}" y="{cy+38}" text-anchor="middle" font-family="{FONT}" font-size="12.5" font-weight="700" fill="#222222">(SCANMS)</text>')

    p.append(ext_box(392, 24, 160, 64, 'System Admin'))
    p.append(ext_box(20, 260, 168, 68, 'Customer'))
    p.append(ext_box(20, 408, 168, 68, 'Collaborator\n(KOL / KOC)'))
    p.append(ext_box(220, 672, 164, 64, 'Shop Manager'))
    p.append(ext_box(500, 672, 164, 64, 'System Manager'))

    p.append(ext_box(884, 44, 172, 56, 'PayOS / VietQR\nPayment Gateway'))
    p.append(ext_box(884, 158, 172, 56, 'GHN Express\nAPI v2'))
    p.append(ext_box(884, 272, 172, 56, 'BIDV / Napas 24/7\nPayout Adapter'))
    p.append(ext_box(884, 388, 172, 56, 'Email Service\n(SMTP / Nodemailer)'))
    p.append(ext_box(884, 502, 172, 56, 'Cloudinary\nMedia Storage'))
    p.append(ext_box(884, 616, 172, 56, 'Google\nOAuth 2.0'))

    return svg_wrap(
        w, h, '\n'.join(p),
        title='SCANMS System Context Diagram',
        desc='Clean cardinal system context diagram showing SCANMS exchanging data with five roles and six separate external gateways.',
        slug='scanms-context-diagram'
    )


# =====================================================================
# 3. 5 ROLE-BASED SCREEN FLOW DIAGRAMS (4488 Imgs 8 & 9 Style)
# =====================================================================
def _screen_node(x, y, w, h, title, nested=None, entry=False, modal=False):
    x, y, w, h = snap4(x), snap4(y), snap4(w), snap4(h)
    fill = '#EFEFEF' if entry else '#FFFFFF'
    dash = ' stroke-dasharray="5,4"' if modal else ''
    out = [f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="4" fill="{fill}" stroke="#000000" stroke-width="1.2"{dash}/>']
    tlines = title.split('\n')
    if nested:
        sy = y + 18
        for ti, ln in enumerate(tlines):
            out.append(f'<text x="{x + w/2:g}" y="{sy + ti*14}" text-anchor="middle" font-family="{FONT}" font-size="10.5" font-weight="700" fill="#000000">{esc(ln)}</text>')
        nh = 26
        ny0 = y + 16 + len(tlines) * 14 + 6
        for idx, nlbl in enumerate(nested):
            ny = ny0 + idx * (nh + 6)
            nw = w - 20
            out.append(f'<rect x="{x + 10}" y="{ny}" width="{nw}" height="{nh}" rx="3" fill="#FAFAFA" stroke="#334155" stroke-width="1.0"/>')
            out.append(f'<text x="{x + 10 + nw/2:g}" y="{ny + 17}" text-anchor="middle" font-family="{FONT}" font-size="10" fill="#111111">{esc(nlbl)}</text>')
    else:
        sy = y + (h - len(tlines) * 14) / 2 + 11
        for i, ln in enumerate(tlines):
            out.append(f'<text x="{x + w/2:g}" y="{sy + i*14:.1f}" text-anchor="middle" font-family="{FONT}" font-size="10.5" font-weight="600" fill="#000000">{esc(ln)}</text>')
    return '\n'.join(out)


def _draw_role_flow(fname, title, role_desc, rows, footer_mobile, width=900):
    """
    rows: [(y, main_w, main_h, main_title, nested_list_or_none, children:[(x, title, is_modal, nested)])]
    """
    p = []
    # Entry column: Home / Login -> Register / Forgot Password -> Role Shell Trunk
    trunk_x = 188
    p.append(ortho_arrow([(88, 128), (88, 92)], marker_end='url(#arrow)'))
    p.append(ortho_arrow([(88, 184), (88, 220)], marker_end='url(#arrow)'))
    p.append(ortho_arrow([(156, 156), (trunk_x, 156)], marker_end='url(#arrow)'))

    max_y = max(r[0] + r[2] for r in rows) + 76
    first_row_cy = snap4(rows[0][0] + rows[0][2] / 2)
    last_row_cy = snap4(rows[-1][0] + rows[-1][2] / 2)
    trunk_top = min(156, first_row_cy)
    trunk_bot = max(156, last_row_cy)
    p.append(f'<line x1="{trunk_x}" y1="{trunk_top}" x2="{trunk_x}" y2="{trunk_bot}" stroke="#000000" stroke-width="1.2"/>')

    for ry, mw, mh, mtitle, mnested, children in rows:
        cy = snap4(ry + mh / 2)
        p.append(ortho_arrow([(trunk_x, cy), (224, cy)], marker_end='url(#arrow)'))
        prev_right = 224 + mw
        for cx, ctitle, is_mod, cnested, cw, ch in children:
            c_cy = snap4(ry + ch / 2) if ch == mh else snap4(ry + mh / 2)
            p.append(ortho_arrow([(prev_right, c_cy), (cx, c_cy)], dashed=is_mod, marker_end='url(#arrow)'))
            prev_right = cx + cw

    # Entry boxes
    p.append(_screen_node(20, 36, 136, 56, 'Forgot Password\n& Email OTP', modal=True))
    p.append(_screen_node(20, 128, 136, 56, 'Login Screen\n(Web & Mobile)', entry=True))
    p.append(_screen_node(20, 220, 136, 56, 'Register &\nOTP Verify', entry=True))
    p.append(_screen_node(20, 304, 136, 68, f'Mobile App Shell\n({footer_mobile})', nested=['Bottom Tab Nav']))

    # Main role row screens & children
    for ry, mw, mh, mtitle, mnested, children in rows:
        p.append(_screen_node(224, ry, mw, mh, mtitle, nested=mnested))
        for cx, ctitle, is_mod, cnested, cw, ch in children:
            p.append(_screen_node(cx, ry, cw, ch, ctitle, nested=cnested, modal=is_mod))

    leg_y = ceil4(max_y - 36)
    p.append(legend_strip(width, leg_y, [
        ('entity', 'Shaded = Auth Entry'),
        ('solid_arrow', 'Primary Navigation'),
        ('dashed_arrow', 'Dashed = Modal / Sheet'),
    ]))
    return svg_wrap(w=width, h=ceil4(leg_y + 44), body='\n'.join(p), title=title, desc=role_desc, slug=fname.lower().replace('.png', ''))


def make_screen_flows():
    tasks = []
    f1 = _draw_role_flow(
        'SCANMS_FLOW_01_CUSTOMER.png',
        'Role Screen Flow 1 — Customer Portal & Mobile Companion',
        'Customer screen flow across Storefront, Product Variants, Cart, PayOS Checkout, GHN Tracking, 14D Returns, Wallet & eKYC Upgrade.',
        [
            (32,  196, 108, 'Storefront & Brand Stores\n(/ , /stores)', ['Category & Search Filter'],
             [(460, 'Product Detail\n(/product/:id)', False, ['2-Tier Variant & Reviews'], 196, 108),
              (692, 'Wishlist & Cart\n(/wishlist, /cart)', False, ['Variant Qty Editor'], 188, 108)]),
            (164, 196, 108, 'Authenticated Checkout\n(/checkout)', ['Address & KOL Coupon'],
             [(460, 'PayOS VietQR Modal', True, ['Live Poll / COD Select'], 196, 108),
              (692, 'Order Confirmation\n(/customer/orders)', False, ['Receipt Snapshot'], 188, 108)]),
            (296, 196, 108, 'Order History\n(/customer/orders)', ['Status Filter Tabs'],
             [(460, 'Order Detail\n(/orders/:orderId)', False, ['GHN Parcel Timeline'], 196, 108),
              (692, '14D Return / Exchange\n& Review Modal', True, ['Unboxing Video Proof'], 188, 108)]),
            (428, 196, 92,  'Customer Wallet & Bank\n(/customer/wallet)', ['Top-Up / Refund Credit'],
             [(460, 'Address Book & Profile\n(/profile)', False, None, 196, 92),
              (692, 'KOL eKYC Upgrade\n(/customer/upgrade)', False, None, 188, 92)]),
        ],
        '5 Customer Tabs',
    )
    f2 = _draw_role_flow(
        'SCANMS_FLOW_02_COLLABORATOR.png',
        'Role Screen Flow 2 — Collaborator (KOL / KOC) Web & Mobile Studio',
        'Collaborator workflow across Overview, eKYC/Tiers, Realtime Chat, Deals, Samples SLA, Links/QR, Vanity Coupons & 4-Basket Wallet.',
        [
            (32,  204, 100, 'KOL Overview\n(/collaborator/dashboard)', ['Tier Badge & KPI Chart'],
             [(460, 'Profile, eKYC & Tiers\n(/profile, /tiers)', False, ['CCCD & Bank Proof'], 196, 100),
              (688, 'Social Channels\n(TikTok / FB / YT)', True, None, 196, 100)]),
            (156, 204, 108, 'Deal Negotiation & Chat\n(/collaborator/collaboration)', ['Filter Pending/Active'],
             [(460, 'Socket.IO Deal Chat', False, ['File Attach & Deal Card'], 196, 108),
              (688, 'Propose / Counter Deal\nModal (targetOrders)', True, ['<=16% / >16% Routing'], 196, 108)]),
            (288, 204, 108, '0 VND Samples & SLA\n(/collaborator/samples)', ['14D Countdown Badge'],
             [(460, 'Submit Review Video\nURL Modal', True, None, 196, 108),
              (688, 'Smart Links & Dynamic\nQR (/links)', False, ['Sign /r/:code & Export QR'], 196, 108)]),
            (420, 204, 108, 'KOL Vanity Coupons\n(/collaborator/coupons)', ['1 Active Code / Store'],
             [(460, '4-Basket Wallet\n(/collaborator/wallet)', False, ['Avail/14D/KPI/Locked'], 196, 108),
              (688, 'Withdraw >= 200k\nModal (10% PIT)', True, None, 196, 108)]),
        ],
        '5 KOL Tabs',
    )
    f3 = _draw_role_flow(
        'SCANMS_FLOW_03_SHOP_MANAGER.png',
        'Role Screen Flow 3 — Shop Manager (In-House Brand Store Desk)',
        'Shop Manager navigation across Store Settings, 2-Tier Products & FloorPrice, Price Promos, AI Radar, Deals/Coupons & GHN Dispatch.',
        [
            (32,  196, 108, 'Store Dashboard & Settings\n(/merchant/settings)', ['Locked Category & GHN'],
             [(460, 'Product Catalog\n(/merchant/products)', False, ['2-Tier SKU Matrix'], 196, 108),
              (692, 'FloorPrice & Promo\nModal (proposed>=floor)', True, None, 188, 108)]),
            (164, 196, 108, 'AI KOC Matchmaking Radar\n(/merchant/kol-recommendations)', ['4-Axis Weight Tuning'],
             [(460, 'Shop KOL Hub & Chat\n(/merchant/kol-hub)', False, ['Invite & Deal History'], 196, 108),
              (692, 'Review Deal <=16% or\nEscalate >16% Modal', True, None, 188, 108)]),
            (296, 196, 100, 'KOL Coupons & Rewards\n(/merchant/promotions)', ['Approve <=10% / Request Block'],
             [(460, 'Store Orders Desk\n(/merchant/orders)', False, ['GHN Waybill Print'], 196, 100),
              (692, 'Return Initial Review\n& 1-1 Exchange Modal', True, None, 188, 100)]),
            (420, 196, 96,  '0 VND Sample Requests\n(/merchant/sample-requests)', ['Quota & SLA Queue'],
             [(460, 'Dispatch GHN Sample\nModal', True, None, 196, 96),
              (692, 'Verify Video / Revision\nModal', True, None, 188, 96)]),
        ],
        '5 Shop Tabs',
    )
    f4 = _draw_role_flow(
        'SCANMS_FLOW_04_SYSTEM_MANAGER.png',
        'Role Screen Flow 4 — System Manager Compliance & Financial Desk',
        'System Manager navigation across Maker-Checker eKYC Queue, SKU/Price Moderation, 14D Return Arbitration, Coupon Blocks & 10% PIT Payouts.',
        [
            (32,  196, 108, 'eKYC Audit Queue\n(/admin/kyc-approval)', ['Status & Date Filter'],
             [(460, '3-Col eKYC Inspection\nModal', True, ['CCCD, Bank & Social Proof'], 196, 108),
              (692, 'Approve / Reject eKYC\nConfirmation', True, None, 188, 108)]),
            (164, 196, 108, 'Product & Promo Moderation\n(/admin/product-moderation)', ['FloorPrice & Duplicate Guard'],
             [(460, 'Coupon Suspension Queue\n(/admin/affiliate-oversight)', False, ['Verify Abuse Evidence'], 196, 108),
              (692, 'Approve / Reject Block\nModal', True, None, 188, 108)]),
            (296, 196, 108, 'Return & Sample Arbitration\n(/admin/arbitration)', ['Escalated Disputes'],
             [(460, 'Ruling: 1-1 Exchange\n(Preserve Pay) Modal', True, None, 196, 108),
              (692, 'Ruling: Refund & Atomic\nClawback Modal', True, None, 188, 108)]),
            (428, 196, 96,  'Daily Payout Audit\n(/admin/payouts)', ['Flat 10% PIT Deduct'],
             [(460, 'BIDV Sandbox Batch &\nReceipt Modal', True, None, 196, 96),
              (692, 'Reject & Refund Balance\nModal', True, None, 188, 96)]),
        ],
        '4 Ops Tabs',
    )
    f5 = _draw_role_flow(
        'SCANMS_FLOW_05_SYSTEM_ADMIN.png',
        'Role Screen Flow 5 — System Admin Executive & Escalation Console',
        'System Admin navigation across Analytics, In-House Store & Staff Provisioning, VIP >16% Deal & >10% Coupon Escalations, Tiers & Audit.',
        [
            (32,  196, 108, 'Executive Analytics\n(/admin/analytics)', ['GMV & Conversion Radar'],
             [(460, 'Corporate Stores & Staff\n(/admin/personnel)', False, ['4 In-House Divisions'], 196, 108),
              (692, 'Create Store / Internal\nStaff Account Modal', True, None, 188, 108)]),
            (164, 196, 108, 'VIP Escalations Console\n(/admin/vip-exceptions)', ['Filter >16% Deals / >10% Cpn'],
             [(460, 'Approve / Reject >16%–25%\nExclusive Deal Modal', True, None, 196, 108),
              (692, 'Approve / Reject >10%–20%\nKOL Coupon Modal', True, None, 188, 108)]),
            (296, 196, 100, 'Tier & Milestone Rules\n(/admin/commission-rules)', ['Bronze..Diamond / FR-09'],
             [(460, 'Executive Financial\nLedger (/admin/finance)', False, ['4-Basket Escrow & GL'], 196, 100),
              (692, 'Reconciliation & Tax\nExport Modal', True, None, 188, 100)]),
            (420, 196, 96,  'AI Fraud Sentinel\n(/admin/security-audit)', ['Click-Flood & Self-Ref'],
             [(460, 'Adjudicate Fraud Incident\nModal', True, None, 196, 96),
              (692, 'Immutable AuditLog\nCSV Export', False, None, 188, 96)]),
        ],
        '5 Admin Tabs',
    )

    for fn, s in [
        ('SCANMS_FLOW_01_CUSTOMER.png', f1),
        ('SCANMS_FLOW_02_COLLABORATOR.png', f2),
        ('SCANMS_FLOW_03_SHOP_MANAGER.png', f3),
        ('SCANMS_FLOW_04_SYSTEM_MANAGER.png', f4),
        ('SCANMS_FLOW_05_SYSTEM_ADMIN.png', f5),
    ]:
        tasks.append((s, os.path.join(DIAG_DIR, fn)))
    return tasks


# =====================================================================
# 4. SYSTEM OVERVIEW ARCHITECTURE & 3 TRUE UML PACKAGE DIAGRAMS
# =====================================================================
def make_arch_and_packages():
    tasks = []
    arch_svg = make_overview_architecture_pro()
    tasks.append((arch_svg, os.path.join(ARCH_DIR, 'SCANMS_OVERVIEW_ARCHITECTURE.png')))
    tasks.append((arch_svg, os.path.join(DIAG_DIR, 'SCANMS_OVERVIEW_ARCHITECTURE.png')))

    # Web Application Package Diagram (10 real frontend/src/pages modules + shared)
    w, h = 880, 560
    p = []
    p.append(uml_package_box(16, 16, 848, 528, 'frontend', tab_w=140, font_size=12))
    p.append(uml_package_box(32, 68, 112, 76, 'public', tab_w=64, label_in_body=True, font_size=11.5))
    p.append(uml_package_box(32, 168, 112, 76, 'tests', tab_w=64, label_in_body=True, font_size=11.5))
    p.append(uml_package_box(32, 268, 112, 76, 'scripts', tab_w=64, label_in_body=True, font_size=11.5))
    p.append(uml_package_box(168, 56, 680, 472, 'src', tab_w=104, font_size=12))
    p.append(uml_package_box(188, 104, 240, 72, 'routes (AppRoutes)', tab_w=120, label_in_body=True, font_size=11.5))
    p.append(uml_package_box(188, 200, 240, 220, 'pages (10 domains)', tab_w=132, font_size=11.5))
    web_pages = [
        (200, 232, 'public / customer'), (312, 232, 'collaborator'),
        (200, 292, 'merchant / admin'),  (312, 292, 'auth / chat'),
        (200, 352, 'dashboard / returns'), (312, 352, 'shared'),
    ]
    for wx, wy, wl in web_pages:
        p.append(uml_package_box(wx, wy, 104, 52, wl, tab_w=40, tab_h=14, label_in_body=True, font_size=10.5))
    p.append(uml_package_box(188, 444, 240, 68, 'context', tab_w=72, label_in_body=True, font_size=11.5))
    p.append(uml_package_box(468, 104, 360, 408, 'shared & utility packages', tab_w=188, font_size=11.5))
    shared_web = [
        (488, 152, 'components'), (664, 152, 'services'),
        (488, 240, 'hooks'),      (664, 240, 'validations'),
        (488, 328, 'types'),      (664, 328, 'utils'),
        (488, 416, 'config'),     (664, 416, 'assets'),
    ]
    for sx, sy, sl in shared_web:
        p.append(uml_package_box(sx, sy, 148, 72, sl, tab_w=64, label_in_body=True, font_size=11.5))
    p.append(ortho_arrow([(168, 108), (144, 108)], '«use»', dashed=True, marker_end='url(#arrow-open)', font_size=10))
    p.append(ortho_arrow([(308, 176), (308, 200)], dashed=True, marker_end='url(#arrow-open)'))
    p.append(ortho_arrow([(308, 420), (308, 444)], dashed=True, marker_end='url(#arrow-open)'))
    p.append(ortho_arrow([(428, 308), (468, 308)], '«use»', dashed=True, marker_end='url(#arrow-open)', font_size=10))
    p.append(ortho_arrow([(428, 476), (448, 476), (448, 360), (468, 360)], dashed=True, marker_end='url(#arrow-open)'))
    tasks.append((svg_wrap(
        w, h, '\n'.join(p),
        title='SCANMS Web Application Package Diagram',
        desc='UML package diagram of the React web application covering routes, 10 page groups, context, and shared service modules.',
        slug='scanms-package-web'
    ), os.path.join(DIAG_DIR, 'SCANMS_PACKAGE_WEB.png')))

    # Backend Server Package Diagram (`w=880, h=588`, exact 27 active NestJS modules + core/common!)
    w, h = 880, 588
    p = []
    p.append(uml_package_box(16, 16, 848, 556, 'backend', tab_w=140, font_size=12))
    p.append(uml_package_box(32, 68, 112, 76, 'prisma', tab_w=64, label_in_body=True, font_size=11.5))
    p.append(uml_package_box(32, 168, 112, 76, 'test', tab_w=64, label_in_body=True, font_size=11.5))
    p.append(uml_package_box(32, 268, 112, 76, 'scripts', tab_w=64, label_in_body=True, font_size=11.5))
    p.append(uml_package_box(168, 56, 680, 500, 'src', tab_w=104, font_size=12))
    p.append(uml_package_box(188, 100, 444, 440, 'modules (27 active domain modules)', tab_w=248, font_size=11.5))
    be_mods = [
        (200, 136, 'auth / users'),       (344, 136, 'kyc / social'),       (488, 136, 'stores / tiers'),
        (200, 212, 'products / pricing'), (344, 212, 'ai / chat'),          (488, 212, 'audit / notify'),
        (200, 288, 'affiliate-deals'),    (344, 288, 'coupons / links'),    (488, 288, 'samples'),
        (200, 364, 'customer / checkout'),(344, 364, 'orders (+norm.)'),    (488, 364, 'shipping / returns'),
        (200, 440, 'commissions / rules'),(344, 440, 'wallets / payouts'),  (488, 440, 'mobile / dashboard'),
    ]
    for mx, my, ml in be_mods:
        p.append(uml_package_box(mx, my, 132, 64, ml, tab_w=48, tab_h=16, label_in_body=True, font_size=11))
    p.append(uml_package_box(660, 100, 172, 440, 'core & common', tab_w=120, font_size=11.5))
    be_core = [
        (676, 148, 'database (Prisma)'),
        (676, 244, 'cache (Redis)'),
        (676, 340, 'cloudinary / onnx'),
        (676, 436, 'config & guards'),
    ]
    for cx, cy, cl in be_core:
        p.append(uml_package_box(cx, cy, 140, 76, cl, tab_w=52, tab_h=16, label_in_body=True, font_size=11))
    p.append(ortho_arrow([(168, 108), (144, 108)], '«use»', dashed=True, marker_end='url(#arrow-open)', font_size=10))
    p.append(ortho_arrow([(632, 320), (660, 320)], '«use»', dashed=True, marker_end='url(#arrow-open)', font_size=10))
    tasks.append((svg_wrap(
        w, h, '\n'.join(p),
        title='SCANMS Backend Server Package Diagram',
        desc='UML package diagram of the NestJS modular monolith backend covering all 27 active domain modules.',
        slug='scanms-package-backend'
    ), os.path.join(DIAG_DIR, 'SCANMS_PACKAGE_BACKEND.png')))
    tasks.extend(build_all_be_packages())

    # Mobile Application Package Diagram (27 active Expo feature modules + 5 role tabs)
    w, h = 880, 556
    p = []
    p.append(uml_package_box(16, 16, 848, 524, 'Mobile', tab_w=140, font_size=12))
    p.append(uml_package_box(32, 68, 112, 76, 'assets', tab_w=64, label_in_body=True, font_size=11.5))
    p.append(uml_package_box(32, 168, 112, 76, 'tests', tab_w=64, label_in_body=True, font_size=11.5))
    p.append(uml_package_box(32, 268, 112, 76, 'scripts', tab_w=64, label_in_body=True, font_size=11.5))
    p.append(uml_package_box(168, 56, 680, 468, 'src', tab_w=104, font_size=12))
    p.append(uml_package_box(188, 104, 240, 212, 'features (27 modules)', tab_w=148, font_size=11.5))
    mob_feats = [
        (200, 136, 'auth / workspace'),  (312, 136, 'catalog / cart'),
        (200, 196, 'deals / coupons'),   (312, 196, 'chat / samples'),
        (200, 256, 'orders / returns'),  (312, 256, 'wallets / payouts'),
    ]
    for fx, fy, fl in mob_feats:
        p.append(uml_package_box(fx, fy, 104, 52, fl, tab_w=40, tab_h=14, label_in_body=True, font_size=10.5))
    p.append(uml_package_box(188, 344, 240, 68, 'app (Expo Entry)', tab_w=112, label_in_body=True, font_size=11.5))
    p.append(uml_package_box(188, 436, 240, 68, 'navigation (role-tabs)', tab_w=148, label_in_body=True, font_size=11.5))
    p.append(uml_package_box(468, 104, 360, 400, 'shared & utility packages', tab_w=188, font_size=11.5))
    shared_mob = [
        (488, 152, 'components'),    (664, 152, 'services'),
        (488, 244, 'hooks'),         (664, 244, 'theme'),
        (488, 336, 'config & types'),(664, 336, 'utils'),
    ]
    for sx, sy, sl in shared_mob:
        p.append(uml_package_box(sx, sy, 148, 76, sl, tab_w=64, label_in_body=True, font_size=11.5))
    p.append(ortho_arrow([(168, 108), (144, 108)], '«use»', dashed=True, marker_end='url(#arrow-open)', font_size=10))
    p.append(ortho_arrow([(308, 316), (308, 344)], dashed=True, marker_end='url(#arrow-open)'))
    p.append(ortho_arrow([(188, 470), (176, 470), (176, 208), (188, 208)], dashed=True, marker_end='url(#arrow-open)'))
    p.append(ortho_arrow([(428, 208), (468, 208)], '«use»', dashed=True, marker_end='url(#arrow-open)', font_size=10))
    p.append(ortho_arrow([(428, 470), (448, 470), (448, 300), (468, 300)], dashed=True, marker_end='url(#arrow-open)'))
    tasks.append((svg_wrap(
        w, h, '\n'.join(p),
        title='SCANMS Mobile Application Package Diagram',
        desc='UML package diagram of the Expo React Native mobile companion application across 27 active feature modules and 5 role tabs.',
        slug='scanms-package-mobile'
    ), os.path.join(DIAG_DIR, 'SCANMS_PACKAGE_MOBILE.png')))
    return tasks


# =====================================================================
# 5. TEST COVERAGE CHARTS (Chapter V — 100% Real Report 5 Metrics)
# =====================================================================
def make_test_charts():
    tasks = []
    w, h = 900, 420
    p = []
    suites = [
        ('Auth, eKYC, Stores & RBAC (MOD-01)', 24, 24),
        ('2-Tier SKU, FloorPrice & Deals (MOD-02)', 30, 30),
        ('14D Samples, Links & Checkout (MOD-03)', 30, 30),
        ('GHN Fulfillment & 14D Returns (MOD-04)', 28, 28),
        ('Settlement, Lock & 10% PIT (MOD-05)', 24, 24),
        ('Platform Security & Ledger (PLAT)', 18, 18),
    ]
    p.append(f'<rect x="20" y="20" width="{w-40}" height="38" fill="#EFEFEF" stroke="#000000" stroke-width="1.2"/>')
    p.append(f'<text x="32" y="44" font-family="{FONT}" font-size="12" font-weight="700" fill="#000000">System Test Module (154 Real Cases)</text>')
    p.append(f'<text x="740" y="44" text-anchor="middle" font-family="{FONT}" font-size="11.5" font-weight="700" fill="#000000">Pass / Total</text>')
    for idx, (lbl, ps, tot) in enumerate(suites):
        ry = 58 + idx * 50
        p.append(f'<rect x="20" y="{ry}" width="{w-40}" height="50" fill="{"#FFFFFF" if idx%2==0 else "#F8F8F8"}" stroke="#CCCCCC" stroke-width="0.9"/>')
        p.append(f'<text x="32" y="{ry+30}" font-family="{FONT}" font-size="11.5" font-weight="600" fill="#000000">{esc(lbl)}</text>')
        bw = int((ps / 32.0) * 260)
        p.append(f'<rect x="408" y="{ry+14}" width="260" height="22" rx="2" fill="#E5E7EB" stroke="#000000" stroke-width="0.8"/>')
        p.append(f'<rect x="408" y="{ry+14}" width="{bw}" height="22" rx="2" fill="#222222"/>')
        p.append(f'<text x="740" y="{ry+30}" text-anchor="middle" font-family="{MONO}" font-size="11" font-weight="700" fill="#000000">{ps} / {tot} PASS</text>')
    p.append(f'<rect x="20" y="20" width="{w-40}" height="{38 + len(suites)*50}" fill="none" stroke="#000000" stroke-width="1.25"/>')
    p.append(f'<text x="450" y="394" text-anchor="middle" font-family="{FONT}" font-size="11.5" font-weight="700" fill="#111111">Verified Against Report5_System_Testing_Workbook (154 / 154 Passed · 0 Failed)</text>')
    tasks.append((svg_wrap(
        w, h, '\n'.join(p),
        title='SCANMS System Test Execution Breakdown (154 Cases)',
        desc='Pass-rate bar breakdown across all six verification modules in Report5_System_Testing_Workbook.',
        slug='scanms-test-breakdown'
    ), os.path.join(DIAG_DIR, 'SCANMS_TEST_BREAKDOWN_BAR.png')))

    # UAT Matrix
    w, h = 920, 396
    p = []
    wfs = [
        ('MOD-01', 'Store Provisioning, Staff & eKYC Maker-Checker', 'Thắng', 'F-01..04', '24/24 PASS'),
        ('MOD-02', '2-Tier Catalog, FloorPrice, AI Match & Deals', 'Thịnh', 'F-05..09', '30/30 PASS'),
        ('MOD-03', '14D Samples, Links/QR, KOL Coupons & Checkout', 'Tuấn', 'F-10..13', '30/30 PASS'),
        ('MOD-04', 'GHN Multi-Warehouse & 14D Dual-Path Returns', 'Quý', 'F-14..18', '28/28 PASS'),
        ('MOD-05', '2-Stage Settlement, Row-Lock Payout & 10% PIT', 'Thắng', 'F-19..22', '24/24 PASS'),
        ('PLAT',   'Platform Guards, Audit, Security & Performance', 'All 4', 'F-23..30', '18/18 PASS'),
    ]
    p.append(f'<rect x="16" y="16" width="{w-32}" height="38" fill="#222222" stroke="#000000" stroke-width="1.2"/>')
    for hx, ht in [(28, 'Module'), (104, 'Verification Scope'), (488, 'Owner'), (592, 'FRs'), (728, '154 System TCs')]:
        p.append(f'<text x="{hx}" y="40" font-family="{FONT}" font-size="11.5" font-weight="700" fill="#FFFFFF">{ht}</text>')
    for idx, (wf, sc, ow, fr, res) in enumerate(wfs):
        ry = 54 + idx * 46
        p.append(f'<rect x="16" y="{ry}" width="{w-32}" height="46" fill="{"#FFFFFF" if idx%2==0 else "#F6F6F6"}" stroke="#000000" stroke-width="0.9"/>')
        p.append(f'<text x="28" y="{ry+28}" font-family="{MONO}" font-size="11" font-weight="700" fill="#000000">{wf}</text>')
        p.append(f'<text x="104" y="{ry+28}" font-family="{FONT}" font-size="11" fill="#000000">{esc(sc)}</text>')
        p.append(f'<text x="488" y="{ry+28}" font-family="{FONT}" font-size="11" fill="#111111">{esc(ow)}</text>')
        p.append(f'<text x="592" y="{ry+28}" font-family="{MONO}" font-size="10.5" font-weight="700" fill="#000000">{fr}</text>')
        p.append(f'<rect x="724" y="{ry+11}" width="144" height="24" fill="#EFEFEF" stroke="#000000" stroke-width="0.9"/>')
        p.append(f'<text x="796" y="{ry+27}" text-anchor="middle" font-family="{MONO}" font-size="10.5" font-weight="700" fill="#000000">{res}</text>')
    ty = 54 + len(wfs) * 46
    p.append(f'<rect x="16" y="{ty}" width="{w-32}" height="38" fill="#EFEFEF" stroke="#000000" stroke-width="1.2"/>')
    p.append(f'<text x="28" y="{ty+24}" font-family="{FONT}" font-size="11" font-weight="700" fill="#000000">TOTAL</text>')
    p.append(f'<text x="104" y="{ty+24}" font-family="{FONT}" font-size="11" font-weight="700" fill="#000000">All 5 Functional Domains &amp; Guards (100% Pass Rate)</text>')
    p.append(f'<text x="592" y="{ty+24}" font-family="{MONO}" font-size="10.5" font-weight="700" fill="#000000">30 / 30 FRs</text>')
    p.append(f'<text x="796" y="{ty+24}" text-anchor="middle" font-family="{MONO}" font-size="10.5" font-weight="700" fill="#000000">154 / 154 PASS</text>')
    tasks.append((svg_wrap(
        w, h, '\n'.join(p),
        title='SCANMS UAT Workflow Verification Matrix (154 System TCs)',
        desc='Traceability matrix showing 154 passed system test cases across all five functional domains and 30 requirements.',
        slug='scanms-uat-workflow-matrix'
    ), os.path.join(DIAG_DIR, 'SCANMS_UAT_WORKFLOW_MATRIX.png')))
    return tasks


def collect_all_diagram_tasks():
    all_tasks = []
    all_tasks.append((make_wbs_gantt(), os.path.join(DIAG_DIR, 'SCANMS_WBS_GANTT_SCHEDULE.png')))
    all_tasks.append((make_agile_process_diagram(), os.path.join(DIAG_DIR, 'SCANMS_AGILE_SCRUM_PROCESS.png')))
    all_tasks.append((make_context_diagram(), os.path.join(ARCH_DIR, 'SCANMS_CONTEXT_DIAGRAM.png')))
    all_tasks.append((make_context_diagram(), os.path.join(DIAG_DIR, 'SCANMS_CONTEXT_DIAGRAM.png')))
    all_tasks.extend(make_use_case_suite())
    all_tasks.extend(make_screen_flows())
    all_tasks.extend(make_conceptual_and_logical_erds())
    all_tasks.extend(make_arch_and_packages())
    all_tasks.extend(make_detailed_design_diagrams())
    all_tasks.extend(make_test_charts())
    return all_tasks


def main():
    all_tasks = collect_all_diagram_tasks()
    print(f'Rendering {len(all_tasks)} FPT 4488/3681 SVG diagrams to crisp PNGs...')
    render_svg_batch(all_tasks)
    print('ALL DIAGRAMS RENDERED SUCCESSFULLY!')


if __name__ == '__main__':
    main()
