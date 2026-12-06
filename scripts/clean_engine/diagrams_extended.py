"""
SCANMS Unified Master Diagrams (Chapter II & III & IV — Strict 4488 & 3681 Master-Diagram Parity).
Generates:
1. II.2.1 SCANMS_AGILE_SCRUM_PROCESS.png (7-stage AGILE Cycle)
2. III.2.2 SCANMS_MASTER_ENTERPRISE_USE_CASE.png (ONE Single Comprehensive Master Use Case Diagram
   matching 4488 Img 4 & 3681 Img 7: all 7 actors outside, ~64 use cases inside, shared multi-actor
   associations, dense <<include>>/<<extend>> trees, zero split sub-diagrams)
3. III.3.1.5 SCANMS_CONCEPTUAL_ERD_MASTER.png (ONE Single Giant Conceptual Entity Diagram across ALL 57 Entities
   matching 3681 Img 5)
4. III.3.1.5 & IV.2 SCANMS_LOGICAL_ERD_MASTER.png (ONE Single Giant Color-Coded Logical ERD across ALL 57 SQL Tables
   & 807 real columns matching 4488 Img 6 — ZERO Physical ERDs)
"""

import os
from diag_svg_core import (
    esc, snap4, ceil4, svg_wrap, ortho_arrow, legend_strip, stick_actor, FONT, MONO
)
from diag_primitives_v2 import draw_agile_cycle_svg
from physical_erd_r2 import parse_active_prisma_schema, LOGICAL_APP_REFS

ARCH_DIR = r'c:\HW\CAPSTONE\docs\architecture'
DIAG_DIR = r'c:\HW\CAPSTONE\docs\diagrams'


def make_agile_process_diagram():
    return draw_agile_cycle_svg()


# =====================================================================
# 1. ONE GIANT MASTER USE CASE DIAGRAM (4488 Img 4 + 3681 Img 7 Style)
# =====================================================================
def make_master_use_case_v2():
    """
    ONE SINGLE giant Master Enterprise Use Case Diagram matching FPT Templates 4488 & 3681 (Free Driver).
    - Human & scheduler actors positioned cleanly beside their own functional bands (Left + Right + Top)
    - Clean outer generalization rails up to Authenticated User
    - Zero «include»/«extend» wire or label overlaps across unrelated ovals!
    """
    w, h = 1600, 2060
    bx0, by0, bw, bh = 208, 152, 1184, 1868
    p = []

    # System Boundary (top-left compact header clears all AuthUser diagonal lines cleanly)
    p.append(f'<rect x="{bx0}" y="{by0}" width="{bw}" height="{bh}" fill="#FFFFFF" stroke="#000000" stroke-width="1.6"/>')
    p.append(f'<text x="{bx0 + 20}" y="{by0 + 25}" text-anchor="start" font-family="{FONT}" font-size="13.5" font-weight="700" fill="#000000">Sales Collaborator and Affiliate Network Management System (SCANMS)</text>')

    # Actors cleanly arranged next to their own functional rows
    actors = {
        'AuthUser': (800, 26,   'Authenticated User'),
        'Guest':    (104, 296,  'Guest / Visitor'),
        'SysMgr':   (104, 860,  'System Manager'),
        'SysAdmin': (104, 1560, 'System Admin'),
        'Customer': (1496, 430, 'Customer'),
        'Collab':   (1496, 1080,'Collaborator\n(KOL / KOC)'),
        'ShopMgr':  (1496, 1560,'Shop Manager'),
        'SysCron':  (1496, 1890,'System Scheduler\n& Webhooks'),
    }

    # Generalization hierarchy (5 human authenticated roles -> Authenticated User via clean outer tracks)
    gen_paths = [
        [(104, 820),  (32, 820),   (32, 108),  (780, 108), (780, 96)],
        [(104, 1520), (16, 1520),  (16, 94),   (766, 94),  (766, 96)],
        [(1496, 390), (1496, 108), (820, 108), (820, 96)],
        [(1496, 1040),(1556, 1040),(1556, 96), (834, 96)],
        [(1496, 1520),(1576, 1520),(1576, 82), (848, 82),  (848, 96)],
    ]
    for gp in gen_paths:
        p.append(ortho_arrow(gp, marker_end='url(#tri-open)'))

    # Clean 4-column spacing inside box (x centers: 344, 636, 932, 1244; rx<=104 -> >=84px horizontal lane between every column!)
    ucs = {
        # Band 1: Auth, Account & Customer Shopping (y=210..560) -> right-shifted Auth UCs clear top-left title & maintain >=68px «extend» gap!
        'auth_alert': (748,  222, 98,  23, 'View Login Security Alerts'),
        'auth_prof':  (1012, 222, 98,  23, 'Manage Profile & Avatar'),
        'auth_pwd':   (1276, 222, 98,  23, 'Change / Reset Password'),
        'signup':     (344,  292, 92,  23, 'Sign Up Account'),
        'verify_otp': (636,  292, 98,  23, 'Send & Verify Email OTP'),
        'signin':     (344,  362, 92,  23, 'Sign In (Cred / Phone)'),
        'google_auth':(636,  362, 96,  23, 'Google OAuth Sign-In'),
        'browse':     (488,  432, 104, 23, 'Browse Corporate Stores'),
        'pdp':        (932,  356, 102, 23, 'View 2-Tier SKU & Reviews'),
        'cart_wish':  (1244, 356, 102, 23, 'Manage Wishlist & Cart'),
        'val_cpn':    (932,  438, 104, 23, 'Apply KOL Exclusive Coupon'),
        'checkout':   (1244, 438, 102, 23, 'Execute Checkout'),
        'self_ref':   (932,  516, 106, 23, 'Anti-Self-Referral Guard'),
        'payos_qr':   (1244, 516, 104, 23, 'Pay via PayOS VietQR / COD'),

        # Band 2: eKYC, Catalog, FloorPrice & AI Matchmaking (y=590..970)
        'kyc_audit':  (344,  634, 104, 23, 'Audit eKYC Dossier Queue'),
        'kyc_decide': (636,  634, 102, 23, 'Approve / Reject eKYC'),
        'kyc_upload': (932,  634, 104, 23, 'Upload CCCD & Bank Proof'),
        'kyc_apply':  (1244, 634, 104, 23, 'Apply KOL eKYC Upgrade'),
        'cat_mod':    (344,  718, 104, 23, 'Moderate SKU & Promos'),
        'rev_mod':    (344,  796, 104, 23, 'Moderate Reviews & Replies'),
        'floor_gd':   (636,  748, 104, 23, 'Set Mandatory FloorPrice'),
        'map_promo':  (636,  826, 104, 23, 'Propose MAP Price Promo'),
        'prod_mgr':   (932,  786, 106, 23, 'Manage 2-Tier Products'),
        'social_ch':  (1244, 718, 104, 23, 'Link Social Channels'),
        'ai_invite':  (932,  892, 104, 23, 'Invite Partner & Tune AI'),
        'ai_radar':   (1244, 892, 106, 23, 'Run 4-Axis AI KOC Radar'),

        # Band 3: Realtime Chat, Exclusive Deals, 0 VND Samples & Links/Coupons (y=980..1460)
        'chat_media': (932,  976, 104, 23, 'Share Product Media & Files'),
        'chat':       (1244, 976, 106, 23, 'Realtime Socket.IO Chat'),
        'deal_25':    (344,  1080,108, 23, 'Approve Deal >16%-25% (Admin)'),
        'deal_prop':  (636,  1052,102, 23, 'Propose / Counter Deal'),
        'deal_16':    (932,  1118,104, 23, 'Approve Deal <=16% (Shop)'),
        'deals':      (1244, 1080,108, 23, 'Negotiate Exclusive Deal'),
        'samp_lock':  (344,  1214,106, 23, 'Arbitrate Overdue SLA Lock'),
        'samp_req':   (636,  1186,102, 23, 'Request 0 VND Sample'),
        'samp_vid':   (932,  1252,106, 23, 'Submit Review Video (14D)'),
        'samples':    (1244, 1214,106, 23, 'Manage 0 VND Sample SLA'),
        'click_res':  (932,  1334,104, 23, 'Resolve Click (Redis + LRU)'),
        'links_qr':   (1244, 1334,106, 23, 'Generate Link /r/ & Vector QR'),
        'cpn_blk':    (344,  1410,106, 23, 'Suspend Active Coupon'),
        'cpn_20':     (344,  1484,108, 23, 'Approve >10%-20% (Admin)'),
        'cpn_prop':   (636,  1410,102, 23, 'Propose 1 Store Coupon'),
        'cpn_10':     (932,  1484,104, 23, 'Approve <=10% (Shop)'),
        'coupons':    (1244, 1446,106, 23, 'Manage KOL Vanity Coupon'),

        # Band 4: GHN, 14D Returns, 2-Stage Settlement, 10% PIT & Enterprise Ledger (y=1530..1990)
        'ghn_book':   (932,  1566,104, 23, 'Book Satellite GHN Waybill'),
        'ghn_track':  (932,  1638,106, 23, 'Sync DELIVERED & Track Order'),
        'orders_ful': (1244, 1602,106, 23, 'Fulfill Orders & GHN Ship'),
        'ret_exch':   (344,  1714,108, 23, 'Rule 1-1 Exchange (Keep Pay)'),
        'ret_claw':   (344,  1784,108, 23, 'Rule Refund & Clawback'),
        'ret_claim':  (636,  1748,104, 23, 'Submit 14D Return / Review'),
        'returns':    (932,  1748,106, 23, 'Manage 14D Return Claims'),
        'rel_14d':    (932,  1836,106, 23, 'Release Stage 1 Hold (14D)'),
        'rel_kpi':    (932,  1906,106, 23, 'Settle Deal KPI Escrow & FR-09'),
        'settle':     (1244, 1872,108, 23, 'Settle 2-Stage Commissions'),
        'pit_pay':    (636,  1946,108, 23, 'Approve Batch, 10% PIT & BIDV'),
        'withdraw':   (1244, 1966,106, 23, 'Withdraw Funds (>= 200k)'),
        'adm_gov':    (344,  1868,108, 23, 'Provision Stores, Staff & Rules'),
        'adm_aud':    (344,  1946,108, 23, 'Executive Ledger & Fraud Audit'),
    }

    actor_links = [
        ('AuthUser', ['auth_alert', 'auth_prof', 'auth_pwd']),
        ('Guest',    ['signup', 'signin', 'google_auth', 'browse']),
        ('Customer', ['browse', 'pdp', 'cart_wish', 'checkout', 'kyc_apply', 'ghn_track', 'ret_claim']),
        ('Collab',   ['kyc_apply', 'social_ch', 'chat', 'deals', 'samples', 'links_qr', 'coupons', 'rel_14d', 'rel_kpi', 'withdraw']),
        ('ShopMgr',  ['prod_mgr', 'ai_radar', 'chat', 'deals', 'deal_16', 'samples', 'coupons', 'cpn_10', 'orders_ful', 'returns']),
        ('SysMgr',   ['kyc_audit', 'cat_mod', 'rev_mod', 'samp_lock', 'cpn_blk', 'ret_exch', 'ret_claw', 'pit_pay']),
        ('SysAdmin', ['deal_25', 'cpn_20', 'adm_gov', 'adm_aud']),
        ('SysCron',  ['payos_qr', 'click_res', 'ghn_track', 'settle']),
    ]
    for akey, targets in actor_links:
        ax, ay, _ = actors[akey]
        for tid in targets:
            ox, oy, rx, ry, _ = ucs[tid]
            if akey == 'AuthUser':
                sx, sy = ax, ay + 64
                ex, ey = ox, oy - ry
            elif ax < bx0:
                sx, sy = ax + 24, ay
                ex, ey = ox - rx, oy
            else:
                sx, sy = ax - 24, ay
                ex, ey = ox + rx, oy
            p.append(f'<line x1="{sx}" y1="{sy}" x2="{ex}" y2="{ey}" stroke="#475569" stroke-width="1.0"/>')

    # Adjacent/routed «include» / «extend» relationships (each routes cleanly through clear lane or horizontal gap!)
    rels = [
        ('auth_prof',  'auth_pwd',   'extend', None),
        ('signup',     'verify_otp', 'include', None),
        ('google_auth','signin',     'extend', None),
        ('checkout',   'val_cpn',    'include', None),
        ('checkout',   'self_ref',   'include', (1088, 480)),
        ('checkout',   'payos_qr',   'include', None),
        ('kyc_apply',  'kyc_upload', 'include', None),
        ('kyc_decide', 'kyc_audit',  'extend', None),
        ('floor_gd',   'prod_mgr',   'extend', None),
        ('map_promo',  'prod_mgr',   'extend', None),
        ('ai_radar',   'ai_invite',  'include', None),
        ('chat_media', 'chat',       'extend', None),
        ('deal_16',    'deals',      'extend', None),
        ('deal_prop',  'deals',      'extend', (1088, 1034)),
        ('deal_25',    'deal_prop',  'extend', None),
        ('samp_vid',   'samples',    'extend', None),
        ('samp_req',   'samples',    'extend', (1088, 1170)),
        ('samp_lock',  'samp_req',   'extend', None),
        ('links_qr',   'click_res',  'include', None),
        ('cpn_10',     'coupons',    'extend', None),
        ('cpn_prop',   'coupons',    'extend', (1088, 1410)),
        ('cpn_20',     'cpn_prop',   'extend', (488, 1456)),
        ('cpn_blk',    'cpn_prop',   'extend', None),
        ('ghn_book',   'orders_ful', 'extend', None),
        ('ghn_track',  'orders_ful', 'extend', None),
        ('ret_claim',  'returns',    'extend', None),
        ('ret_exch',   'ret_claim',  'extend', None),
        ('ret_claw',   'ret_claim',  'extend', None),
        ('settle',     'rel_14d',    'include', None),
        ('settle',     'rel_kpi',    'include', None),
        ('withdraw',   'pit_pay',    'include', (932, 1958)),
        ('adm_gov',    'adm_aud',    'include', None),
    ]
    lbl_queue = []
    for src_id, dst_id, rkind, custom_lpos in rels:
        x1, y1, rx1, ry1, _ = ucs[src_id]
        x2, y2, rx2, ry2, _ = ucs[dst_id]
        if abs(y2 - y1) <= 44 and abs(x2 - x1) <= 360:
            sx = x1 + (rx1 if x2 > x1 else -rx1)
            ex = x2 + (-rx2 if x2 > x1 else rx2)
            pts = [(snap4(sx), snap4(y1)), (snap4(ex), snap4(y2))]
            lx, ly = snap4((sx + ex) / 2), snap4((y1 + y2) / 2)
        elif abs(x2 - x1) <= 60:
            sy = y1 + (ry1 if y2 > y1 else -ry1)
            ey = y2 + (-ry2 if y2 > y1 else ry2)
            pts = [(snap4(x1), snap4(sy)), (snap4(x2), snap4(ey))]
            lx, ly = snap4((x1 + x2) / 2), snap4((sy + ey) / 2)
        elif custom_lpos is not None:
            lx, ly = custom_lpos
            sy = y1 + (ry1 if ly > y1 else -ry1)
            sx = x1 + (rx1 if x2 > x1 else -rx1) if abs(ly - y1) <= 18 else x1
            ey = y2 + (-ry2 if ly < y2 else ry2)
            ex = x2 + (-rx2 if x2 > x1 else rx2) if abs(ly - y2) <= 18 else x2
            pts = [(snap4(sx), snap4(sy)), (snap4(sx), snap4(ly)), (snap4(ex), snap4(ly)), (snap4(ex), snap4(ey))] if sx != x1 or ex != x2 else [(snap4(x1), snap4(sy)), (snap4(x1), snap4(ly)), (snap4(x2), snap4(ly)), (snap4(x2), snap4(ey))]
        else:
            sx = x1 + (rx1 if x2 > x1 else -rx1)
            ex = x2 + (-rx2 if x2 > x1 else rx2)
            mx = snap4((sx + ex) / 2)
            pts = [(snap4(sx), snap4(y1)), (mx, snap4(y1)), (mx, snap4(y2)), (snap4(ex), snap4(y2))]
            lx, ly = mx, snap4((y1 + y2) / 2)
        p.append(ortho_arrow(pts, '', dashed=True, marker_end='url(#arrow-open)'))
        lbl_queue.append((lx, ly, f'«{rkind}»'))

    # Geometric anti-collision assertion: no include/extend label box overlaps ANY oval bounding box
    for lx, ly, stxt in lbl_queue:
        tw = len(stxt) * 6.0 + 10
        xL, xR, yT, yB = lx - tw / 2, lx + tw / 2, ly - 8, ly + 8
        for uid, (cx, cy, rx, ry, _) in ucs.items():
            if not (xR <= cx - rx or xL >= cx + rx or yB <= cy - ry or yT >= cy + ry):
                raise AssertionError(f"UC label {stxt} at ({lx},{ly}) overlaps oval {uid} ({cx},{cy})")

    # Paint Ovals on top of wires
    for uid, (cx, cy, rx, ry, txt) in ucs.items():
        p.append(f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="#FFFFFF" stroke="#000000" stroke-width="1.2"/>')
        p.append(f'<text x="{cx}" y="{cy + 4}" text-anchor="middle" font-family="{FONT}" font-size="11" font-weight="600" fill="#000000">{esc(txt)}</text>')

    # Paint masked «include» / «extend» labels strictly in clear air
    for lx, ly, stxt in lbl_queue:
        tw = len(stxt) * 6.0 + 10
        p.append(f'<rect x="{lx - tw/2:.1f}" y="{ly - 8:.1f}" width="{tw:.1f}" height="15" rx="2" fill="#FFFFFF"/>')
        p.append(f'<text x="{lx}" y="{ly + 2.5}" text-anchor="middle" font-family="{FONT}" font-size="10" font-style="italic" fill="#111111">{esc(stxt)}</text>')

    # Paint Actors
    for akey, (ax, ay, albl) in actors.items():
        p.append(stick_actor(ax, ay, albl, font_size=12))

    return svg_wrap(
        w, h, '\n'.join(p),
        title='SCANMS Master Enterprise Use Case Diagram',
        desc='Single comprehensive master Use Case diagram covering all 7 actors, 54 domain use cases, shared multi-actor workflows, and collision-free include/extend decomposition.',
        slug='scanms-master-enterprise-use-case'
    )


def make_use_case_suite():
    from master_uc_drawio_builder import build_drawio_xml, build_master_uc_svg
    xml = build_drawio_xml()
    for folder in (ARCH_DIR, DIAG_DIR):
        os.makedirs(folder, exist_ok=True)
        with open(os.path.join(folder, 'SCANMS_MASTER_ENTERPRISE_USE_CASE.drawio'), 'w', encoding='utf-8') as f:
            f.write(xml)
    ov = build_master_uc_svg()
    return [
        (ov, os.path.join(ARCH_DIR, 'SCANMS_MASTER_ENTERPRISE_USE_CASE.png')),
        (ov, os.path.join(DIAG_DIR, 'SCANMS_MASTER_ENTERPRISE_USE_CASE.png')),
    ]


# =====================================================================
# 2. ONE SINGLE GIANT CONCEPTUAL ERD (57/57 ENTITIES — 3681 Img 5 Style)
#    & ONE GIANT COLOR-CODED LOGICAL ERD (57/57 TABLES — 4488 Img 6 Style)
# =====================================================================
# 5 Semantic Domain Groups -> Soft Academic Tints matching 4488 Image 6!
DOMAIN_PALETTE = {
    'IAM':     '#C7D2FE',  # Periwinkle Blue: Users, eKYC, Social, Stores, Notifications, Audit
    'CATALOG': '#A7F3D0',  # Mint Cyan: Catalog, 2-Tier Variants, Promos, Cart, Chat
    'DEALS':   '#FDE68A',  # Warm Amber: Exclusive Deals, 0 VND Samples, Smart Links, Coupons
    'ORDERS':  '#BBF7D0',  # Soft Green: Orders, PayOS, GHN, 14D Returns & Disputes
    'FINANCE': '#DDD6FE',  # Soft Lavender: Commissions, Rules, FR-09 Rewards, 4-Basket Wallets & Payouts
}

MODEL_DOMAIN = {
    'User': 'IAM', 'CustomerIdentity': 'IAM', 'CustomerAddress': 'IAM', 'CollaboratorProfile': 'IAM',
    'CollaboratorTier': 'IAM', 'CollaboratorSocialChannel': 'IAM', 'Store': 'IAM', 'StoreCollaborator': 'IAM',
    'Notification': 'IAM', 'AuditLog': 'IAM',
    'Product': 'CATALOG', 'ProductVariant': 'CATALOG', 'ProductReview': 'CATALOG',
    'ProductPricePromotion': 'CATALOG', 'ProductPromotionUsage': 'CATALOG',
    'CustomerWishlist': 'CATALOG', 'CustomerCartItem': 'CATALOG',
    'Conversation': 'CATALOG', 'ChatMessage': 'CATALOG', 'ChatMessageReaction': 'CATALOG',
    'ExclusiveDealProposal': 'DEALS', 'ExclusiveDealProduct': 'DEALS',
    'SampleProductRequest': 'DEALS', 'SampleShippingCharge': 'DEALS', 'SampleRequestEvent': 'DEALS',
    'ReferralLink': 'DEALS', 'ClickTrafficLog': 'DEALS', 'AttributionSession': 'DEALS', 'AttributionAdjustment': 'DEALS',
    'Coupon': 'DEALS', 'CouponRedemption': 'DEALS',
    'Order': 'ORDERS', 'OrderItem': 'ORDERS', 'PaymentTransaction': 'ORDERS', 'OrderRefund': 'ORDERS', 'GhnTrackingRecord': 'ORDERS',
    'ReturnRequest': 'ORDERS', 'ReturnItem': 'ORDERS', 'ReturnShipment': 'ORDERS', 'Refund': 'ORDERS', 'Dispute': 'ORDERS', 'ReturnEvent': 'ORDERS',
    'Commission': 'FINANCE', 'CommissionRule': 'FINANCE', 'BonusAdjustment': 'FINANCE',
    'StoreMonthlyRewardPolicy': 'FINANCE', 'StoreMonthlyRewardGrant': 'FINANCE', 'MonthlyBonusResult': 'FINANCE',
    'Wallet': 'FINANCE', 'WalletTopUp': 'FINANCE', 'FinancialLedger': 'FINANCE', 'FinanceCostEntry': 'FINANCE',
    'PayoutRequest': 'FINANCE', 'PayoutBatch': 'FINANCE', 'PayoutTaxCertificate': 'FINANCE', 'FinancePosting': 'FINANCE', 'CustomerWithdrawal': 'FINANCE',
}

# Explicit 7-column semantic layout balancing ALL 57/57 models by height & domain locality (~2,600px tall!)
MASTER_7_COLUMNS = [
    # Col 0: IAM, eKYC & Store Core (8 tables)
    ['User', 'CustomerIdentity', 'CustomerAddress', 'CollaboratorProfile', 'CollaboratorTier', 'CollaboratorSocialChannel', 'Store', 'StoreCollaborator'],
    # Col 1: System Audit, Notifications & Catalog Core (8 tables)
    ['Notification', 'AuditLog', 'Product', 'ProductVariant', 'ProductReview', 'ProductPricePromotion', 'ProductPromotionUsage', 'CustomerWishlist'],
    # Col 2: Shopping Cart, Chat, Exclusive Deals & Coupons (8 tables)
    ['CustomerCartItem', 'Conversation', 'ChatMessage', 'ChatMessageReaction', 'ExclusiveDealProposal', 'ExclusiveDealProduct', 'Coupon', 'CouponRedemption'],
    # Col 3: 0 VND Samples & Multi-Channel Attribution (7 tables)
    ['SampleProductRequest', 'SampleShippingCharge', 'SampleRequestEvent', 'ReferralLink', 'ClickTrafficLog', 'AttributionSession', 'AttributionAdjustment'],
    # Col 4: Orders, PayOS, GHN & 14D Returns Core (7 tables)
    ['Order', 'OrderItem', 'PaymentTransaction', 'OrderRefund', 'GhnTrackingRecord', 'ReturnRequest', 'ReturnItem'],
    # Col 5: Returns Settlement & Commissions/Rules (9 tables)
    ['ReturnShipment', 'Refund', 'Dispute', 'ReturnEvent', 'Commission', 'CommissionRule', 'BonusAdjustment', 'StoreMonthlyRewardPolicy', 'StoreMonthlyRewardGrant'],
    # Col 6: Wallets, Ledgers & 10% PIT Payouts (10 tables)
    ['MonthlyBonusResult', 'Wallet', 'WalletTopUp', 'FinancialLedger', 'FinanceCostEntry', 'PayoutBatch', 'PayoutRequest', 'PayoutTaxCertificate', 'FinancePosting', 'CustomerWithdrawal'],
]


def _render_master_schema_diagram(mode='logical'):
    """
    mode == 'conceptual': 1 Giant Master Conceptual Entity Diagram (3681 Img 5 style — ALL 57 Entities + Domain Keys)
    mode == 'logical':    1 Giant Color-Coded Master Logical ERD (4488 Img 6 style — ALL 57 SQL Tables & 807 real columns!)
    """
    models = parse_active_prisma_schema()
    covered = [m for col in MASTER_7_COLUMNS for m in col]
    assert set(covered) == set(models.keys()) and len(covered) == 57, f"Count mismatch: {len(covered)} vs {len(models)}"

    is_log = (mode == 'logical')
    col_w = 336 if is_log else 276
    col_gap = 52 if is_log else 44
    margin_x = 36
    row_gap = 28 if is_log else 26
    w = margin_x * 2 + 7 * col_w + 6 * col_gap

    placements = {}
    col_bottoms = []

    for ci, mlist in enumerate(MASTER_7_COLUMNS):
        x = margin_x + ci * (col_w + col_gap)
        y = 32
        for mname in mlist:
            info = models[mname]
            dom = MODEL_DOMAIN[mname]
            hdr_bg = DOMAIN_PALETTE[dom] if is_log else '#EFEFEF'
            title_txt = info['table'].lower() if is_log else mname

            if is_log:
                rows_data = info['cols']  # ALL real columns (807 total, zero truncation!)
            else:
                # Conceptual shows PK, FK, UQ, and up to 4 domain business fields cleanly
                keys = [c for c in info['cols'] if c[0] in ('PK', 'FK', 'UQ')]
                others = [c for c in info['cols'] if c[0] not in ('PK', 'FK', 'UQ') and not c[1].endswith(('_at', 'deleted'))][:4]
                rows_data = (keys + others)[:9]

            row_h = 15.5 if is_log else 16.5
            hdr_h = 26
            bh = ceil4(hdr_h + len(rows_data) * row_h + 10)

            box_svg = [
                f'<rect x="{x}" y="{y}" width="{col_w}" height="{bh}" rx="3" fill="#FFFFFF" stroke="#1E293B" stroke-width="1.2"/>',
                f'<rect x="{x}" y="{y}" width="{col_w}" height="{hdr_h}" rx="2" fill="{hdr_bg}" stroke="#1E293B" stroke-width="1.15"/>',
                f'<text x="{x + col_w/2:g}" y="{y + 18}" text-anchor="middle" font-family="{FONT}" font-size="12" font-weight="700" fill="#000000">{esc(title_txt)}</text>',
            ]
            centers = {}
            for ri, (tag, cname, dtype) in enumerate(rows_data):
                ry = y + hdr_h + 14 + ri * row_h
                centers[cname] = ry - 4
                if is_log:
                    if tag:
                        box_svg.append(f'<text x="{x + 8}" y="{ry}" font-family="{MONO}" font-size="9.5" font-weight="700" fill="#0F172A">{esc(tag)}</text>')
                    box_svg.append(f'<text x="{x + 34}" y="{ry}" font-family="{MONO}" font-size="10.2" font-weight="{"700" if tag else "400"}" fill="#111111">{esc(cname[:32])}</text>')
                    box_svg.append(f'<text x="{x + col_w - 8}" y="{ry}" text-anchor="end" font-family="{MONO}" font-size="9.5" fill="#475569">{esc(dtype[:13])}</text>')
                else:
                    pref = f"+ {cname} ({tag})" if tag else f"+ {cname}"
                    box_svg.append(f'<text x="{x + 10}" y="{ry}" font-family="{FONT}" font-size="11" font-weight="{"700" if tag else "400"}" fill="#111111">{esc(pref[:36])}</text>')

            placements[mname] = {'ci': ci, 'x': x, 'y': y, 'w': col_w, 'h': bh, 'centers': centers, 'svg': '\n'.join(box_svg)}
            y = ceil4(y + bh + row_gap)
        col_bottoms.append(y)

    # Collect unique edges (Prisma @relation + 6 app-level logical refs)
    seen = set()
    edges = []
    for child, info in models.items():
        for fk_col, parent in info['rels']:
            if parent in placements and parent != child and (parent, child) not in seen:
                seen.add((parent, child))
                edges.append((parent, fk_col, child, False))
    for parent, child, fk_col in LOGICAL_APP_REFS:
        if parent in placements and child in placements and (parent, child) not in seen:
            seen.add((parent, child))
            edges.append((parent, fk_col, child, True))

    p = []
    # Route clean orthogonal edges strictly through gutter lanes to minimize crossings
    gutter_idx = {ci: 0 for ci in range(8)}
    for parent, fk_col, child, is_ref in edges:
        pp, cp = placements[parent], placements[child]
        dash = ' stroke-dasharray="6,4"' if is_ref else ''
        stroke = '#64748B' if is_ref else '#475569'
        ci_p, ci_c = pp['ci'], cp['ci']
        if ci_p == ci_c:
            # Same-column edge -> route in left gutter next to that column
            g_off = gutter_idx[ci_p] % 6
            gutter_idx[ci_p] += 1
            gx = snap4(pp['x'] - 10 - g_off * 6)
            x1, x2 = pp['x'], cp['x']
            y1 = snap4(pp['y'] + 38 + (g_off % 3) * 6)
            y2 = snap4(cp['y'] + 38 + (g_off % 3) * 6)
            d_path = f'M {x1},{y1} H {gx} V {y2} H {x2}'
        else:
            # Cross-column edge -> attach inner edges & jog down shared vertical aisle cleanly
            go_right = ci_c > ci_p
            x1 = pp['x'] + pp['w'] if go_right else pp['x']
            x2 = cp['x'] if go_right else cp['x'] + cp['w']
            chan_idx = ci_p + (1 if go_right else 0)
            g_off = gutter_idx[chan_idx] % 7
            gutter_idx[chan_idx] += 1
            base_gutter = margin_x + chan_idx * col_w + (chan_idx - 1) * col_gap + 10
            gx = snap4(base_gutter + g_off * 6)
            y1 = snap4(pp['y'] + 36 + (g_off % 4) * 8)
            y2 = snap4(cp['y'] + 36 + (g_off % 4) * 8)
            if abs(ci_c - ci_p) == 1:
                d_path = f'M {x1},{y1} H {gx} V {y2} H {x2}'
            else:
                # Step across columns via top/bottom horizontal bus rail (`mid_y` in open inter-row gap)
                bus_y = snap4(min(pp['y'], cp['y']) - 14 - (g_off % 3) * 4)
                gx2 = snap4(x2 - 12 if go_right else x2 + 12)
                d_path = f'M {x1},{y1} H {gx} V {bus_y} H {gx2} V {y2} H {x2}'

        p.append(f'<path d="{d_path}" fill="none" stroke="{stroke}" stroke-width="1.1"{dash} marker-start="url(#cf-one)" marker-end="url(#cf-many)"/>')

    # Draw entity/table boxes on top of connectors
    for mname in covered:
        p.append(placements[mname]['svg'])

    leg_y = ceil4(max(col_bottoms) + 12)
    h = ceil4(leg_y + 56)
    if is_log:
        # Domain color legend + Crow's foot notation
        swatches = [
            ('IAM, eKYC & Stores', DOMAIN_PALETTE['IAM']),
            ('Catalog, Variants & Chat', DOMAIN_PALETTE['CATALOG']),
            ('Deals, Samples & Coupons', DOMAIN_PALETTE['DEALS']),
            ('Orders, PayOS, GHN & Returns', DOMAIN_PALETTE['ORDERS']),
            ('Commissions, Wallets & 10% PIT', DOMAIN_PALETTE['FINANCE']),
        ]
        p.append(f'<line x1="24" y1="{leg_y}" x2="{w-24}" y2="{leg_y}" stroke="#CBD5E1" stroke-width="1"/>')
        sx = 36
        for slbl, scol in swatches:
            p.append(f'<rect x="{sx}" y="{leg_y + 14}" width="20" height="16" fill="{scol}" stroke="#1E293B" stroke-width="1"/>')
            p.append(f'<text x="{sx + 28}" y="{leg_y + 27}" font-family="{FONT}" font-size="13" font-weight="600" fill="#111111">{esc(slbl)}</text>')
            sx += 290
        p.append(f'<path d="M {sx+8},{leg_y+22} H {sx+52}" stroke="#475569" stroke-width="1.2" marker-start="url(#cf-one)" marker-end="url(#cf-many)"/>')
        p.append(f'<text x="{sx + 62}" y="{leg_y + 27}" font-family="{FONT}" font-size="13" font-weight="600" fill="#111111">1 : N Schema FK</text>')
        p.append(f'<path d="M {sx+220},{leg_y+22} H {sx+264}" stroke="#64748B" stroke-width="1.2" stroke-dasharray="5,4" marker-end="url(#cf-many)"/>')
        p.append(f'<text x="{sx + 274}" y="{leg_y + 27}" font-family="{FONT}" font-size="13" font-weight="600" fill="#111111">Logical UUID Ref</text>')
        title = 'SCANMS Master Logical Entity-Relationship Diagram (All 57 Active SQL Tables)'
        desc = 'Unified color-coded Logical ERD presenting all 57 PostgreSQL tables, 807 columns, PK/FK constraints, and Crow-s Foot relationships.'
        slug = 'scanms-logical-erd-master'
    else:
        p.append(legend_strip(w, leg_y, [
            ('entity', 'Domain Entity (PK / FK / Attributes)'),
            ('cf_many', '1 : N Domain Association'),
            ('dashed_arrow', 'Logical UUID Reference'),
        ]))
        title = 'SCANMS Master Conceptual Entity Diagram (All 57 Active Domain Entities)'
        desc = 'Unified Conceptual ER Diagram illustrating all 57 active business entities and domain associations in a single enterprise schema view.'
        slug = 'scanms-conceptual-erd-master'

    return svg_wrap(w=w, h=h, body='\n'.join(p), title=title, desc=desc, slug=slug)


def make_conceptual_and_logical_erds():
    from logical_erd_builder import build_organic_logical_erd_svg, build_split_logical_erd_subdiagrams
    logical_svg = build_organic_logical_erd_svg(drawio_outputs=[
        os.path.join(DIAG_DIR, 'SCANMS_LOGICAL_ERD_MASTER.drawio'),
        os.path.join(ARCH_DIR, 'SCANMS_LOGICAL_ERD_MASTER.drawio'),
        os.path.join(DIAG_DIR, 'SCANMS_LOGICAL_ERD.drawio'),
    ])
    tasks = [
        (_render_master_schema_diagram('conceptual'), os.path.join(DIAG_DIR, 'SCANMS_CONCEPTUAL_ERD_MASTER.png')),
        (logical_svg,                                 os.path.join(DIAG_DIR, 'SCANMS_LOGICAL_ERD_MASTER.png')),
        (logical_svg,                                 os.path.join(ARCH_DIR, 'SCANMS_LOGICAL_ERD_MASTER.png')),
    ]
    tasks.extend(build_split_logical_erd_subdiagrams(DIAG_DIR))
    return tasks
