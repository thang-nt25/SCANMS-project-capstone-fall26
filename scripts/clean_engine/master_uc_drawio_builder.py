# -*- coding: utf-8 -*-
"""
SCANMS Master Enterprise Use Case Diagram Builder (Classic UML Draw.io XML + Vector SVG/PNG).
Streamlined, defense-focused edition covering the 54 core SCANMS Use Cases (WF-01..WF-05):
- ZERO curved wires, ZERO orthogonal stepped staircases inside box_system, ZERO bridge jumps.
- Geometric solver verified: 0 oval/actor collisions, 75/75 unobstructed straight rays,
  and 30/30 <<include>> / <<extend>> labels placed cleanly with zero overlaps.
"""

import math
import os
import xml.etree.ElementTree as ET

from diag_svg_core import FONT, esc, render_svg_batch, snap4, svg_wrap

ARCH_DIR = r'c:\HW\CAPSTONE\docs\architecture'
DIAG_DIR = r'c:\HW\CAPSTONE\docs\diagrams'

W, H = 2680, 1600
SYS_BOX = (160, 136, 2360, 1320)  # x=160..2520, y=136..1456

# 7 clean UML Actors outside SYS_BOX.
ACTORS = {
    'act_auth':      (340,  42,   56, 60, 'Authenticated User', 'top'),
    'act_sys_mgr':   (1180, 42,   56, 60, 'System Manager',     'top'),
    'act_sys_admin': (2060, 42,   56, 60, 'System Admin',       'top'),
    'act_guest':     (44,   480,  56, 60, 'Guest (Visitor)',    'bottom'),
    'act_kol':       (2576, 690,  56, 60, 'Collaborator',       'bottom'),
    'act_customer':  (500,  1492, 56, 60, 'Customer',           'bottom'),
    'act_shop':      (1820, 1492, 56, 60, 'Shop Manager',       'bottom'),
}

# 54 Core Defense-Aligned Use Cases positioned via verified 100%-straight geometric solver.
UCS = {
    # --- Authenticated User (Top-Left) ---
    'uc_auth_profile':   (178,  203,  142, 44, 'View Profile'),
    'uc_auth_update':    (358,  272,  146, 44, 'Update Profile'),
    'uc_auth_pass':      (339,  155,  152, 44, 'Change Password'),
    'uc_auth_logout':    (515,  154,  118, 44, 'Log Out'),

    # --- Guest / Visitor & Browsing (Left) ---
    'uc_guest_signin':   (240,  396,  132, 44, 'Sign In'),
    'uc_guest_google':   (472,  389,  164, 44, 'Sign In with Google'),
    'uc_guest_signup':   (207,  472,  154, 44, 'Sign Up Account'),
    'uc_guest_forgot':   (389,  582,  154, 44, 'Forgot Password'),
    'uc_guest_otp':      (503,  501,  156, 44, 'Verify Email OTP'),
    'uc_browse_prod':    (351,  659,  174, 46, 'Browse & Search\nProducts'),
    'uc_prod_detail':    (266,  794,  174, 46, 'View Product\nDetails'),

    # --- Customer Shopping & Checkout (Bottom-Left) ---
    'uc_cust_cart':      (200,  1305, 172, 46, 'Manage Shopping\nCart'),
    'uc_cust_link':      (227,  1044, 176, 46, 'Shop via Smart\nLink / QR'),
    'uc_cust_checkout':  (506,  1169, 148, 46, 'Place Order'),
    'uc_chk_coupon':     (462,  776,  176, 46, 'Apply KOL\nVanity Coupon'),
    'uc_chk_payos':      (583,  935,  166, 46, 'Pay via PayOS\nor COD'),
    'uc_guard_selfref':  (715,  1069, 176, 46, 'Check Anti-Self-\nReferral'),
    'uc_cust_upg_kol':   (595,  1242, 184, 46, 'Submit KOL\neKYC Upgrade'),
    'uc_cust_orders':    (751,  1365, 180, 46, 'View Orders &\nTrack GHN'),

    # --- System Manager Compliance & Operations (Top-Center) ---
    'uc_mgr_kyc':        (801,  176,  168, 46, 'Moderate KOL\neKYC'),
    'uc_mgr_kyc_decide': (762,  306,  176, 46, 'Approve / Reject\neKYC'),
    'uc_mgr_dispute':    (800,  540,  176, 46, 'Arbitrate Return\nDispute'),
    'uc_mgr_rule':       (648,  635,  192, 46, 'Rule 1-1 Exchange\nvs Clawback'),
    'uc_mgr_prod':       (1144, 253,  176, 46, 'Moderate New\nProducts'),
    'uc_mgr_samp_sla':   (1414, 244,  176, 46, 'Arbitrate Sample\nSLA (14D)'),
    'uc_mgr_payout':     (1417, 167,  184, 46, 'Approve Payout &\nTransfer Bank'),

    # --- System Admin Governance & Escalations (Top-Right) ---
    'uc_adm_stores':     (1816, 235,  182, 46, 'Provision In-House\nStores'),
    'uc_adm_staff':      (2294, 159,  174, 46, 'Appoint Internal\nStaff'),
    'uc_adm_ledger':     (2251, 292,  194, 46, 'Audit Executive\nFinancial Ledger'),
    'uc_adm_deals':      (1851, 389,  196, 46, 'Approve Escalated\nDeal (>16%-25%)'),
    'uc_adm_coupons':    (2075, 474,  196, 46, 'Approve Escalated\nCoupon (>10%-20%)'),

    # --- Guards & Shared Cross-Role Bridges (Center) ---
    'uc_guard_floor':    (783,  860,  174, 46, 'Validate Floor\nPrice'),
    'uc_shared_return':  (1013, 1335, 180, 46, 'Process 14-Day\nReturn'),
    'uc_ret_video':      (778,  947,  176, 46, 'Upload Unboxing\nVideo'),
    'uc_shared_chat':    (1410, 866,  174, 46, 'Realtime Store\nChat'),
    'uc_chat_cards':     (1382, 700,  180, 46, 'Share Media &\nDeal Cards'),
    'uc_shared_sample':  (1519, 775,  184, 46, 'Manage 0 VND\nSample SLA'),
    'uc_sample_video':   (1708, 640,  176, 46, 'Submit 14D\nReview Video'),

    # --- Deals, Coupons & Smart Links (Mid-Right Lanes) ---
    'uc_kol_eligible':   (1308, 397,  184, 46, 'Browse Affiliate\nProducts'),
    'uc_kol_link_qr':    (1584, 532,  184, 46, 'Generate Smart\nLink & QR'),
    'uc_kol_clicks':     (1363, 576,  184, 46, 'Track Link Clicks\n& Conversions'),
    'uc_kol_deal':       (1791, 891,  184, 46, 'Negotiate\nExclusive Deal'),
    'uc_kol_deal_kpi':   (1692, 985,  176, 46, 'Track Deal KPI\nProgress'),
    'uc_kol_coupon':     (2039, 650,  186, 46, 'Propose KOL\nVanity Coupon'),

    # --- Collaborator Tier, Wallet & Payouts (Right Column) ---
    'uc_guard_pit':      (1699, 293,  176, 46, 'Withhold 10%\nPIT Tax'),
    'uc_kol_tier':       (2204, 412,  184, 46, 'View Tier & Social\nChannels'),
    'uc_kol_wallet':     (2320, 936,  184, 46, 'Manage 4-Basket\nWallet'),
    'uc_esc_2stage':     (2237, 1074, 192, 46, 'Settle 2-Stage\nCommissions'),
    'uc_w_withdraw':     (1997, 995,  188, 46, 'Request Commission\nPayout'),

    # --- Shop Manager Store Operations (Bottom-Right) ---
    'uc_shop_prod':      (1220, 1251, 184, 46, 'Manage 2-Tier\nProducts'),
    'uc_shop_orders':    (1521, 1261, 184, 46, 'Manage Store\nOrders & GHN'),
    'uc_shop_ai':        (1951, 1319, 182, 46, 'Run AI KOC\nMatchmaking'),
    'uc_shop_rev_deal':  (1913, 1095, 188, 46, 'Approve Exclusive\nDeal (<=16%)'),
    'uc_shop_rev_cpn':   (2164, 1268, 184, 46, 'Approve KOL\nCoupon (<=10%)'),
}

# Outer Generalization Bus (strictly outside SYS_BOX & clear of top actor labels)
GEN_DEFS = [
    ('act_customer',  [(500, 1516), (18, 1516),  (18, 66),   (340, 66)], 'top_left'),
    ('act_sys_mgr',   [(1236, 66),  (1272, 66),  (1272, 10), (452, 10), (452, 66), (396, 66)], 'top_right'),
    ('act_sys_admin', [(2116, 66),  (2150, 66),  (2150, 10), (452, 10)], 'top_right'),
    ('act_kol',       [(2604, 690), (2604, 10),  (452, 10)], 'top_right'),
    ('act_shop',      [(1876, 1516),(2656, 1516),(2656, 10), (452, 10)], 'top_right'),
]

ASSOCS = [
    ('act_auth', ['uc_auth_profile', 'uc_auth_pass', 'uc_auth_logout']),
    ('act_guest', ['uc_guest_signin', 'uc_guest_signup', 'uc_guest_forgot', 'uc_browse_prod', 'uc_prod_detail']),
    ('act_customer', [
        'uc_browse_prod', 'uc_prod_detail', 'uc_cust_link', 'uc_cust_cart',
        'uc_cust_checkout', 'uc_cust_orders', 'uc_cust_upg_kol', 'uc_shared_return', 'uc_shared_chat'
    ]),
    ('act_sys_mgr', ['uc_mgr_kyc', 'uc_mgr_prod', 'uc_mgr_samp_sla', 'uc_mgr_dispute', 'uc_mgr_payout']),
    ('act_sys_admin', ['uc_adm_stores', 'uc_adm_staff', 'uc_adm_ledger', 'uc_adm_deals', 'uc_adm_coupons']),
    ('act_kol', [
        'uc_kol_eligible', 'uc_kol_link_qr', 'uc_kol_coupon', 'uc_kol_deal',
        'uc_shared_sample', 'uc_shared_chat', 'uc_kol_tier', 'uc_kol_wallet', 'uc_w_withdraw'
    ]),
    ('act_shop', [
        'uc_shop_prod', 'uc_shop_ai', 'uc_kol_deal', 'uc_shop_rev_deal', 'uc_shop_rev_cpn',
        'uc_shop_orders', 'uc_shared_sample', 'uc_shared_chat', 'uc_shared_return'
    ]),
]

RELS = [
    ('uc_auth_update',   'uc_auth_profile',  '«extend»'),
    ('uc_guest_google',  'uc_guest_signin',  '«extend»'),
    ('uc_guest_signup',  'uc_guest_otp',     '«include»'),
    ('uc_guest_forgot',  'uc_guest_otp',     '«include»'),

    ('uc_cust_link',     'uc_cust_checkout', '«extend»'),
    ('uc_chk_coupon',    'uc_cust_checkout', '«extend»'),
    ('uc_chk_coupon',    'uc_guard_floor',   '«include»'),
    ('uc_cust_checkout', 'uc_chk_payos',     '«include»'),
    ('uc_cust_checkout', 'uc_guard_selfref', '«include»'),

    ('uc_mgr_kyc_decide','uc_mgr_kyc',       '«extend»'),
    ('uc_mgr_dispute',   'uc_mgr_rule',      '«include»'),
    ('uc_mgr_dispute',   'uc_shared_return', '«extend»'),
    ('uc_shared_return', 'uc_ret_video',     '«include»'),
    ('uc_mgr_samp_sla',  'uc_shared_sample', '«extend»'),
    ('uc_sample_video',  'uc_shared_sample', '«extend»'),

    ('uc_shop_prod',     'uc_guard_floor',   '«include»'),
    ('uc_shop_prod',     'uc_mgr_prod',      '«include»'),
    ('uc_kol_eligible',  'uc_mgr_prod',      '«include»'),
    ('uc_kol_link_qr',   'uc_kol_eligible',  '«include»'),
    ('uc_kol_link_qr',   'uc_kol_clicks',    '«include»'),

    ('uc_chat_cards',    'uc_shared_chat',   '«extend»'),
    ('uc_kol_deal',      'uc_kol_deal_kpi',  '«include»'),
    ('uc_shop_rev_deal', 'uc_kol_deal',      '«extend»'),
    ('uc_adm_deals',     'uc_kol_deal',      '«extend»'),
    ('uc_shop_rev_cpn',  'uc_kol_coupon',    '«extend»'),
    ('uc_adm_coupons',   'uc_kol_coupon',    '«extend»'),

    ('uc_kol_wallet',    'uc_esc_2stage',    '«include»'),
    ('uc_w_withdraw',    'uc_kol_wallet',    '«extend»'),
    ('uc_w_withdraw',    'uc_guard_pit',     '«include»'),
    ('uc_mgr_payout',    'uc_guard_pit',     '«include»'),
]


def _box_center(b):
    return b[0] + b[2] / 2.0, b[1] + b[3] / 2.0


def _ellipse_edge_point(box, tx, ty):
    x, y, w, h = box[:4]
    cx, cy = x + w / 2.0, y + h / 2.0
    rx, ry = w / 2.0, h / 2.0
    dx, dy = tx - cx, ty - cy
    if abs(dx) < 1e-6 and abs(dy) < 1e-6:
        return cx, cy
    t = 1.0 / math.sqrt((dx / rx) ** 2 + (dy / ry) ** 2)
    return cx + dx * t, cy + dy * t


def _actor_edge_point(box, tx, ty):
    x, y, w, h = box[:4]
    cx, cy = x + w / 2.0, y + h / 2.0
    dx, dy = tx - cx, ty - cy
    if abs(dx) < 1e-6 and abs(dy) < 1e-6:
        return cx, cy
    sx = (w / 2.0) / abs(dx) if abs(dx) > 1e-6 else 1e9
    sy = (h / 2.0) / abs(dy) if abs(dy) > 1e-6 else 1e9
    t = min(sx, sy)
    return cx + dx * t, cy + dy * t


def _seg_hits_ellipse_box(p1, p2, uc_box, pad=7.0):
    """Test whether straight segment p1->p2 pierces padded ellipse perimeter."""
    ux, uy, uw, uh = uc_box[:4]
    cx, cy = ux + uw / 2.0, uy + uh / 2.0
    rx, ry = uw / 2.0 + pad, uh / 2.0 + pad
    steps = max(16, int(math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 8.0))
    for k in range(1, steps):
        t = k / float(steps)
        px = p1[0] + (p2[0] - p1[0]) * t
        py = p1[1] + (p2[1] - p1[1]) * t
        if ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 < 1.0:
            return True
    return False


def _seg_hits_rect(p1, p2, rx1, ry1, rx2, ry2):
    steps = max(14, int(math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 8.0))
    for k in range(1, steps):
        t = k / float(steps)
        px = p1[0] + (p2[0] - p1[0]) * t
        py = p1[1] + (p2[1] - p1[1]) * t
        if rx1 <= px <= rx2 and ry1 <= py <= ry2:
            return True
    return False


def _quad_clear(p0, ctrl, p2, ignore_ucs, uc_dict, actor_boxes, src_aid=None, sk='uc'):
    min_k_box = 8 if sk == 'act' else 2
    for k in range(1, 33):
        t = k / 32.0
        bx = (1 - t) ** 2 * p0[0] + 2 * t * (1 - t) * ctrl[0] + t ** 2 * p2[0]
        by = (1 - t) ** 2 * p0[1] + 2 * t * (1 - t) * ctrl[1] + t ** 2 * p2[1]
        if k >= min_k_box and k <= 30:
            if bx < SYS_BOX[0] + 14 or bx > SYS_BOX[0] + SYS_BOX[2] - 24 or by < SYS_BOX[1] + 12 or by > SYS_BOX[1] + SYS_BOX[3] - 12:
                return False
        for uid, ubox in uc_dict.items():
            if uid in ignore_ucs:
                continue
            ux, uy, uw, uh = ubox[:4]
            cx, cy = ux + uw / 2.0, uy + uh / 2.0
            rx, ry = uw / 2.0 + 7.0, uh / 2.0 + 7.0
            if ((bx - cx) / rx) ** 2 + ((by - cy) / ry) ** 2 < 1.0:
                return False
        if 2 <= k <= 30:
            for ab_aid, rx1, ry1, rx2, ry2 in actor_boxes:
                if src_aid is not None and ab_aid == src_aid:
                    continue
                if rx1 <= bx <= rx2 and ry1 <= by <= ry2:
                    return False
    return True


def _check_geometry_overlaps():
    items = []
    for aid, (ax, ay, aw, ah, albl, lpos) in ACTORS.items():
        if lpos == 'top':
            items.append((aid, ax - 10, ay - 26, ax + aw + 10, ay + ah + 4))
        else:
            items.append((aid, ax - 10, ay - 6, ax + aw + 10, ay + ah + 28))
    for uid, (ux, uy, uw, uh, _) in UCS.items():
        items.append((uid, ux, uy, ux + uw, uy + uh))
    for i in range(len(items)):
        id1, x1a, y1a, x1b, y1b = items[i]
        for j in range(i + 1, len(items)):
            id2, x2a, y2a, x2b, y2b = items[j]
            if not (x1b + 12 <= x2a or x2b + 12 <= x1a or y1b + 10 <= y2a or y2b + 10 <= y1a):
                raise AssertionError(f"UC geometry collision between {id1} and {id2}")


def _solve_straight_routes():
    """
    Compute 100% pure straight direct UML lines (zero curves, zero staircase bends, zero bridge bumps).
    Asserts ZERO oval overlaps and ZERO segments crossing non-endpoint ovals or actor labels.
    """
    _check_geometry_overlaps()

    actor_obs = []
    for aid, (ax, ay, aw, ah, albl, lpos) in ACTORS.items():
        actor_obs.append((aid, ax - 6, ay - 4, ax + aw + 6, ay + ah + 4))
        acx = ax + aw / 2.0
        hw = len(albl) * 4.2 + 8
        if lpos == 'bottom':
            actor_obs.append((aid, acx - hw, ay + ah + 2, acx + hw, ay + ah + 26))
        else:
            actor_obs.append((aid, acx - hw, ay - 26, acx + hw, ay - 2))

    edges = []
    eid = 1
    for aid, targets in ASSOCS:
        for tid in targets:
            edges.append((f'assoc_{eid}', 'assoc', ('act', aid), ('uc', tid), ''))
            eid += 1
    for rid, (su, du, lbl) in enumerate(RELS, 1):
        edges.append((f'rel_{rid}', 'rel', ('uc', su), ('uc', du), lbl))

    routed = {}
    straight_count = 0
    blocked_list = []

    for eid, kind, (sk, sid), (dk, did), lbl in edges:
        box1 = ACTORS[sid] if sk == 'act' else UCS[sid]
        box2 = UCS[did]
        c1 = _box_center(box1)
        c2 = _box_center(box2)
        p1 = _actor_edge_point(box1, *c2) if sk == 'act' else _ellipse_edge_point(box1, *c2)
        p2 = _ellipse_edge_point(box2, *c1)
        ignore = {sid, did}

        blocked = False
        for uid, ubox in UCS.items():
            if uid in ignore:
                continue
            if _seg_hits_ellipse_box(p1, p2, ubox, pad=6.0):
                blocked = True
                break
        if not blocked:
            for ab_aid, rx1, ry1, rx2, ry2 in actor_obs:
                if sk == 'act' and ab_aid == sid:
                    continue
                if _seg_hits_rect(p1, p2, rx1, ry1, rx2, ry2):
                    blocked = True
                    break

        if blocked:
            blocked_list.append(f'{eid} ({sid}->{did})')

        routed[eid] = {
            'kind': kind, 'src': sid, 'dst': did, 'sk': sk, 'lbl': lbl,
            'p1': p1, 'p2': p2, 'ctrl': None,
        }
        straight_count += 1

    if blocked_list:
        raise AssertionError(f"Blocked straight lines ({len(blocked_list)}): {blocked_list}")

    return routed, straight_count, 0


def _place_labels(routed):
    """Place crisp «include» / «extend» labels on clear midpoints without oval or label overlaps."""
    placed = {}
    placed_boxes = []
    # Sort shorter segments first so short hops get clean midpoints and long bridges pick clear t offsets
    rel_items = sorted(
        [(eid, r) for eid, r in routed.items() if r['lbl']],
        key=lambda kv: math.hypot(kv[1]['p2'][0] - kv[1]['p1'][0], kv[1]['p2'][1] - kv[1]['p1'][1])
    )
    for eid, r in rel_items:
        p1, p2, ctrl = r['p1'], r['p2'], r['ctrl']
        lw = len(r['lbl']) * 6.0 + 8
        lh = 15

        vx, vy = p2[0] - p1[0], p2[1] - p1[1]
        vlen = max(1.0, math.hypot(vx, vy))
        nx, ny = -vy / vlen, vx / vlen

        cands = []
        for off in (0.0, 14.0, -14.0, 24.0, -24.0, 34.0, -34.0):
            for t in (0.50, 0.45, 0.55, 0.40, 0.60, 0.35, 0.65, 0.30, 0.70, 0.24, 0.76, 0.19, 0.81):
                if ctrl is None:
                    lx = p1[0] + vx * t + nx * off
                    ly = p1[1] + vy * t + ny * off
                else:
                    lx = (1 - t) ** 2 * p1[0] + 2 * t * (1 - t) * ctrl[0] + t ** 2 * p2[0] + nx * off
                    ly = (1 - t) ** 2 * p1[1] + 2 * t * (1 - t) * ctrl[1] + t ** 2 * p2[1] + ny * off
                pen = abs(t - 0.50) * 40.0 + abs(off) * 3.0
                cands.append((pen, lx, ly, t))

        cands.sort(key=lambda item: item[0])
        chosen = None
        for _, lx, ly, t in cands:
            bx1, by1, bx2, by2 = lx - lw / 2.0, ly - lh / 2.0, lx + lw / 2.0, ly + lh / 2.0
            if bx1 < SYS_BOX[0] + 6 or bx2 > SYS_BOX[0] + SYS_BOX[2] - 6 or by1 < SYS_BOX[1] + 6 or by2 > SYS_BOX[1] + SYS_BOX[3] - 6:
                continue
            if any(not (bx2 + 2 <= ux or bx1 - 2 >= ux + uw or by2 + 2 <= uy or by1 - 2 >= uy + uh)
                   for ux, uy, uw, uh, _ in UCS.values()):
                continue
            if any(not (bx2 + 4 <= px1 or bx1 - 4 >= px2 or by2 + 3 <= py1 or by1 - 3 >= py2)
                   for px1, py1, px2, py2 in placed_boxes):
                continue
            chosen = (lx, ly, lw, lh, 2.0 * t - 1.0)
            break

        if chosen is None:
            raise AssertionError(f"Label collision unresolved for {eid} ({r['src']} -> {r['dst']})")

        lx, ly, lw, lh, rel_x = chosen
        placed_boxes.append((lx - lw / 2.0, ly - lh / 2.0, lx + lw / 2.0, ly + lh / 2.0))
        placed[eid] = {'lx': lx, 'ly': ly, 'lw': lw, 'lh': lh, 'rel_x': rel_x}
    return placed


def build_drawio_xml(routed=None, labels=None):
    if routed is None or labels is None:
        routed, _, _ = _solve_straight_routes()
        labels = _place_labels(routed)
    mxfile = ET.Element('mxfile', host='app.diagrams.net')
    diag = ET.SubElement(mxfile, 'diagram', id='SCANMS_MASTER_ENTERPRISE_USE_CASE', name='SCANMS Master Use Case')
    model = ET.SubElement(
        diag, 'mxGraphModel',
        dx='2100', dy='1400', grid='1', gridSize='10', guides='1', tooltips='1',
        connect='1', arrows='1', fold='1', page='1', pageScale='1',
        pageWidth=str(W), pageHeight=str(H), background='#ffffff', math='0', shadow='0',
    )
    root = ET.SubElement(model, 'root')
    ET.SubElement(root, 'mxCell', id='0')
    ET.SubElement(root, 'mxCell', id='1', parent='0')

    bx, by, bw, bh = SYS_BOX
    c_box = ET.SubElement(
        root, 'mxCell', id='box_system', parent='1', vertex='1', value='',
        style='rounded=0;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=#000000;strokeWidth=2;arcSize=0;'
    )
    ET.SubElement(c_box, 'mxGeometry', x=str(bx), y=str(by), width=str(bw), height=str(bh), **{'as': 'geometry'})

    for aid, (ax, ay, aw, ah, albl, lpos) in ACTORS.items():
        if lpos == 'top':
            astyle = 'shape=umlActor;verticalLabelPosition=top;verticalAlign=bottom;labelPosition=center;align=center;spacingBottom=4;html=1;outlineConnect=0;fillColor=#ffffff;strokeColor=#000000;strokeWidth=1.5;fontColor=#000000;fontSize=12;fontFamily=Helvetica;'
        else:
            astyle = 'shape=umlActor;verticalLabelPosition=bottom;verticalAlign=top;html=1;outlineConnect=0;fillColor=#ffffff;strokeColor=#000000;strokeWidth=1.5;fontColor=#000000;fontSize=12;fontFamily=Helvetica;'
        cell = ET.SubElement(root, 'mxCell', id=aid, parent='1', vertex='1', value=albl, style=astyle)
        ET.SubElement(cell, 'mxGeometry', x=str(ax), y=str(ay), width=str(aw), height=str(ah), **{'as': 'geometry'})

    for uid, (ux, uy, uw, uh, ulbl) in UCS.items():
        cell = ET.SubElement(
            root, 'mxCell', id=uid, parent='1', vertex='1', value=ulbl.replace('\n', '<br>'),
            style='ellipse;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=#000000;strokeWidth=1.3;fontColor=#000000;fontSize=11;fontFamily=Helvetica;'
        )
        ET.SubElement(cell, 'mxGeometry', x=str(ux), y=str(uy), width=str(uw), height=str(uh), **{'as': 'geometry'})

    # Outer generalizations only (clean outer boundary rails)
    for idx, (src_act, pts, end_type) in enumerate(GEN_DEFS):
        if src_act == 'act_customer':
            p_st = 'edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=0;strokeColor=#000000;strokeWidth=1.5;exitX=0;exitY=0.39;exitDx=0;exitDy=0;entryX=0;entryY=0.39;entryDx=0;entryDy=0;'
        elif src_act == 'act_shop':
            p_st = 'edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=0;strokeColor=#000000;strokeWidth=1.5;exitX=1;exitY=0.39;exitDx=0;exitDy=0;entryX=1;entryY=0.39;entryDx=0;entryDy=0;'
        elif src_act == 'act_kol':
            p_st = 'edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=0;strokeColor=#000000;strokeWidth=1.5;exitX=0.5;exitY=0;exitDx=0;exitDy=0;entryX=1;entryY=0.39;entryDx=0;entryDy=0;'
        else:
            p_st = 'edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;html=1;endArrow=block;endFill=0;strokeColor=#000000;strokeWidth=1.5;exitX=1;exitY=0.39;exitDx=0;exitDy=0;entryX=1;entryY=0.39;entryDx=0;entryDy=0;'
        edge = ET.SubElement(root, 'mxCell', id=f'gen_{idx+1}', edge='1', parent='1', source=src_act, target='act_auth', value='', style=p_st)
        geom = ET.SubElement(edge, 'mxGeometry', relative='1', **{'as': 'geometry'})
        arr = ET.SubElement(geom, 'Array', **{'as': 'points'})
        for px, py in pts[1:-1]:
            ET.SubElement(arr, 'mxPoint', x=str(px), y=str(py))

    # Associations & Relations — 100% pure straight direct UML lines!
    for eid, r in routed.items():
        if r['kind'] == 'assoc':
            st = 'endArrow=none;html=1;rounded=0;strokeColor=#000000;strokeWidth=1.2;'
            edge = ET.SubElement(root, 'mxCell', id=eid, edge='1', parent='1', source=r['src'], target=r['dst'], value='', style=st)
            ET.SubElement(edge, 'mxGeometry', relative='1', **{'as': 'geometry'})
        else:
            st = 'dashed=1;endArrow=open;endSize=7;html=1;rounded=0;strokeColor=#000000;strokeWidth=1.2;fontColor=#000000;fontFamily=Helvetica;fontSize=10;labelBackgroundColor=#FFFFFF;'
            val = r['lbl'].replace('«', '<<').replace('»', '>>')
            edge = ET.SubElement(root, 'mxCell', id=eid, edge='1', parent='1', source=r['src'], target=r['dst'], value=val, style=st)
            lb = labels[eid]
            ET.SubElement(edge, 'mxGeometry', x=f"{lb['rel_x']:.3f}", relative='1', **{'as': 'geometry'})

    ET.indent(mxfile, space='  ')
    return ET.tostring(mxfile, encoding='unicode')


def _actor_svg(x, y, w, h, label, lpos):
    cx = x + w / 2.0
    head_r = 8.5
    hx = cx
    hy = y + head_r
    neck_y = hy + head_r
    hip_y = y + h - 18
    arm_y = y + 24
    foot_y = y + h - 2
    lines = label.split('\n')
    out = [
        f'<circle cx="{hx:g}" cy="{hy:g}" r="{head_r}" fill="#FFFFFF" stroke="#000000" stroke-width="1.7"/>',
        f'<line x1="{hx:g}" y1="{neck_y:g}" x2="{hx:g}" y2="{hip_y:g}" stroke="#000000" stroke-width="1.7"/>',
        f'<line x1="{hx-28:g}" y1="{arm_y:g}" x2="{hx+28:g}" y2="{arm_y:g}" stroke="#000000" stroke-width="1.7"/>',
        f'<line x1="{hx:g}" y1="{hip_y:g}" x2="{hx-14:g}" y2="{foot_y:g}" stroke="#000000" stroke-width="1.7"/>',
        f'<line x1="{hx:g}" y1="{hip_y:g}" x2="{hx+14:g}" y2="{foot_y:g}" stroke="#000000" stroke-width="1.7"/>',
    ]
    if lpos == 'top':
        out.append(
            f'<text x="{cx:g}" y="{y - 8:g}" text-anchor="middle" '
            f'font-family="{FONT}" font-size="14" font-weight="700" fill="#000000">{esc(label)}</text>'
        )
    else:
        ly0 = y + h + 14
        for i, ln in enumerate(lines):
            out.append(
                f'<text x="{cx:g}" y="{ly0 + i * 15:g}" text-anchor="middle" '
                f'font-family="{FONT}" font-size="14" font-weight="700" fill="#000000">{esc(ln)}</text>'
            )
    return '\n'.join(out)


def build_master_uc_svg(routed=None, labels=None):
    if routed is None or labels is None:
        routed, _, _ = _solve_straight_routes()
        labels = _place_labels(routed)
    p = []
    bx, by, bw, bh = SYS_BOX
    p.append(f'<rect x="{bx}" y="{by}" width="{bw}" height="{bh}" fill="#FFFFFF" stroke="#000000" stroke-width="2.2"/>')

    # Outer generalizations
    for _, pts, end_type in GEN_DEFS:
        d = ' '.join(('M' if i == 0 else 'L') + f' {x},{y}' for i, (x, y) in enumerate(pts))
        m_attr = ' marker-end="url(#tri-open)"' if pts[-1] in ((340, 66), (396, 66)) else ''
        p.append(f'<path d="{d}" fill="none" stroke="#000000" stroke-width="1.6"{m_attr}/>')

    # 100% Straight UML lines
    for eid, r in routed.items():
        x1, y1 = r['p1']
        x2, y2 = r['p2']
        d = f'M {x1:.1f},{y1:.1f} L {x2:.1f},{y2:.1f}'
        if r['kind'] == 'assoc':
            p.append(f'<path d="{d}" fill="none" stroke="#222222" stroke-width="1.25"/>')
        else:
            p.append(f'<path d="{d}" fill="none" stroke="#111111" stroke-width="1.3" stroke-dasharray="6,4" marker-end="url(#arrow-open)"/>')

    # Ovals
    for uid, (ux, uy, uw, uh, ulbl) in UCS.items():
        cx, cy = ux + uw / 2.0, uy + uh / 2.0
        rx, ry = uw / 2.0, uh / 2.0
        p.append(f'<ellipse cx="{cx:g}" cy="{cy:g}" rx="{rx:g}" ry="{ry:g}" fill="#FFFFFF" stroke="#000000" stroke-width="1.5"/>')
        lines = ulbl.split('\n')
        lh = 15.0
        sy = cy - ((len(lines) - 1) * lh) / 2.0 + 4.4
        for i, ln in enumerate(lines):
            p.append(
                f'<text x="{cx:g}" y="{sy + i * lh:.1f}" text-anchor="middle" '
                f'font-family="{FONT}" font-size="13" font-weight="600" fill="#000000">{esc(ln)}</text>'
            )

    # Stereotype masks
    for eid, lb in labels.items():
        stxt = routed[eid]['lbl']
        lx, ly, lw, lh = lb['lx'], lb['ly'], lb['lw'], lb['lh']
        p.append(f'<rect x="{lx - lw/2:.1f}" y="{ly - lh/2:.1f}" width="{lw:.1f}" height="{lh:.1f}" rx="2" fill="#FFFFFF"/>')
        p.append(f'<text x="{lx:.1f}" y="{ly + 3.5:.1f}" text-anchor="middle" font-family="{FONT}" font-size="11.5" font-style="italic" fill="#000000">{esc(stxt)}</text>')

    # Actors
    for aid, (ax, ay, aw, ah, albl, lpos) in ACTORS.items():
        p.append(_actor_svg(ax, ay, aw, ah, albl, lpos))

    return svg_wrap(
        W, H, '\n'.join(p),
        title='SCANMS Master Enterprise Use Case Diagram',
        desc='Master Use Case Diagram with 100% pure straight direct UML connectors, zero overlaps, and complete cross-actor SCANMS workflows.',
        slug='scanms-master-enterprise-use-case'
    )


def export_drawio_and_png():
    routed, n_str, _ = _solve_straight_routes()
    labels = _place_labels(routed)

    xml = build_drawio_xml(routed, labels)
    for folder in (ARCH_DIR, DIAG_DIR):
        os.makedirs(folder, exist_ok=True)
        out_drawio = os.path.join(folder, 'SCANMS_MASTER_ENTERPRISE_USE_CASE.drawio')
        with open(out_drawio, 'w', encoding='utf-8') as f:
            f.write(xml)
        print(f'Wrote Draw.io XML -> {out_drawio}')

    svg = build_master_uc_svg(routed, labels)
    tasks = [
        (svg, os.path.join(ARCH_DIR, 'SCANMS_MASTER_ENTERPRISE_USE_CASE.png')),
        (svg, os.path.join(DIAG_DIR, 'SCANMS_MASTER_ENTERPRISE_USE_CASE.png')),
    ]
    render_svg_batch(tasks)
    print(
        f'Master UC Complete! UCs={len(UCS)}, Actors={len(ACTORS)}, '
        f'TotalEdges={len(routed)} (Straight={n_str}, Curved=0), Labels={len(labels)}'
    )


if __name__ == '__main__':
    export_drawio_and_png()
