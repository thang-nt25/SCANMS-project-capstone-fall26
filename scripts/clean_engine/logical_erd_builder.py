"""
Organic, Human-Styled Monochrome / Dark-Navy Master Logical ERD Builder (57 Active SQL Tables, 807 Columns).
Matches the clean FPT academic sample aesthetic:
  - Pure white rounded entity cards (`rx=8`) with crisp Dark Navy (`#0F2A4A`) border & divider rule
  - Strictly White + Black/Charcoal + Dark Navy (`#0F2A4A`) palette (zero rainbow/pastel fills)
  - Natural hub-and-constellation spatial layout around core domain hubs (`User`, `Store`, `Product`, `Order`)
  - Generous inter-table breathing room (automatic overlap + clearance solver)
  - Collision-free orthogonal A* channel router with track separation & crossing hops
  - Exports BOTH crisp high-DPI SVG/PNG (`SCANMS_LOGICAL_ERD_MASTER.png`) and editable `.drawio` XML.
"""

import heapq
import math
import os
from collections import defaultdict
from xml.sax.saxutils import escape as xml_esc

from diag_svg_core import FONT, MONO, ceil4, esc, legend_strip, snap4, svg_wrap
from physical_erd_r2 import LOGICAL_APP_REFS, parse_active_prisma_schema

BORDER = "#000000"
WIRE_SOLID = "#111111"
WIRE_DASH = "#333333"
INK = "#000000"
TYPE_MUTED = "#444444"

HUB_MODELS = {"User", "Store", "Order", "Product", "ReferralLink", "ReturnRequest"}

# Organic human-crafted constellation seed anchors (normalized ~[0..1] over a ~3700x3300 open canvas)
# Neighbors are grouped radially around their real parent hubs to minimize long wire runs.
SEED_NORMS = {
    # --- TOP-LEFT CONSTELLATION: Collaborators, Tiers, Channels, Customer Auth ---
    "CollaboratorTier":          (0.045, 0.045),
    "CollaboratorProfile":       (0.045, 0.145),
    "CollaboratorSocialChannel": (0.165, 0.055),
    "CustomerIdentity":          (0.165, 0.205),
    "CustomerAddress":           (0.045, 0.340),
    "CustomerWithdrawal":        (0.155, 0.455),

    # --- CENTER-LEFT HUB: User + System Notifications & Audit ---
    "Notification":              (0.175, 0.325),
    "AuditLog":                  (0.285, 0.235),
    "User":                      (0.285, 0.385),
    "StoreCollaborator":         (0.395, 0.460),

    # --- TOP-CENTER CONSTELLATION: Chat & Negotiation ---
    "ChatMessageReaction":       (0.275, 0.085),
    "ChatMessage":               (0.375, 0.045),
    "Conversation":              (0.375, 0.195),

    # --- UPPER-MIDDLE HUB: Exclusive Deals & Vanity Coupons ---
    "ExclusiveDealProposal":     (0.505, 0.045),
    "ExclusiveDealProduct":      (0.515, 0.265),
    "Coupon":                    (0.635, 0.045),
    "CouponRedemption":          (0.635, 0.255),

    # --- CENTER HUB: Corporate Stores, Tier Rules & FR-09 Rewards ---
    "Store":                     (0.495, 0.395),
    "CommissionRule":            (0.625, 0.425),
    "MonthlyBonusResult":        (0.745, 0.435),
    "BonusAdjustment":           (0.750, 0.585),
    "StoreMonthlyRewardPolicy":  (0.625, 0.565),
    "StoreMonthlyRewardGrant":   (0.505, 0.595),

    # --- TOP-RIGHT CONSTELLATION: 0 VND Samples & Multi-Channel Attribution ---
    "SampleProductRequest":      (0.875, 0.045),
    "SampleShippingCharge":      (0.745, 0.065),
    "SampleRequestEvent":        (0.745, 0.205),
    "ReferralLink":              (0.745, 0.305),
    "ClickTrafficLog":           (0.880, 0.285),
    "AttributionSession":        (0.880, 0.455),

    # --- BOTTOM-LEFT CONSTELLATION: Catalog, 2-Tier Variants, Promos, Cart & Reviews ---
    "CustomerCartItem":          (0.175, 0.530),
    "CustomerWishlist":          (0.175, 0.635),
    "ProductPricePromotion":     (0.055, 0.665),
    "ProductPromotionUsage":     (0.055, 0.855),
    "Product":                   (0.270, 0.625),
    "ProductVariant":            (0.270, 0.855),
    "ProductReview":             (0.385, 0.725),

    # --- LOWER-CENTER CONSTELLATION: Orders, PayOS, GHN & Dual-Path 14D Returns ---
    "OrderItem":                 (0.395, 0.845),
    "Order":                     (0.505, 0.745),
    "PaymentTransaction":        (0.495, 0.915),
    "OrderRefund":               (0.615, 0.895),
    "GhnTrackingRecord":         (0.615, 0.755),

    "ReturnRequest":             (0.745, 0.745),
    "ReturnItem":                (0.625, 0.965),
    "ReturnShipment":            (0.745, 0.925),
    "Refund":                    (0.875, 0.765),
    "Dispute":                   (0.875, 0.885),
    "ReturnEvent":               (0.875, 0.975),

    # --- RIGHT CONSTELLATION: Commissions, Wallets, Ledger & 10% PIT Payouts ---
    "AttributionAdjustment":     (0.625, 0.675),
    "Commission":                (0.745, 0.655),
    "Wallet":                    (0.880, 0.565),
    "WalletTopUp":               (0.955, 0.535),
    "FinancialLedger":           (0.880, 0.665),
    "FinancePosting":            (0.960, 0.665),
    "PayoutBatch":               (0.955, 0.385),
    "PayoutRequest":             (0.955, 0.765),
    "PayoutTaxCertificate":      (0.955, 0.935),
    "FinanceCostEntry":          (0.625, 0.345),
}


def _compute_card_size(info):
    """Fit each table tightly to its own longest column/title with zero text truncation."""
    tname = info["table"].lower()
    cols = info["cols"]
    max_left = max([len(tname) * 1.18] + [len(c) + (6 if b else 2) for b, c, _ in cols])
    max_type = max([0] + [len(tp[:12]) for _, _, tp in cols])
    est_w = int(28 + max_left * 6.05 + max_type * 5.65 + 24)
    bw = ceil4(max(200, min(392, est_w)))
    bw = ((bw + 7) // 8) * 8
    row_h = 14.0
    hdr_h = 28.0
    bh = ((int(math.ceil(hdr_h + len(cols) * row_h + 12)) + 7) // 8) * 8
    return bw, bh


def _separate_cards(boxes, hub_names, req_x=80, req_y=64, hub_extra=32, pad_x=96, pad_y=80):
    """
    Push overlapping or overly close cards gently apart until strict whitespace clearances hold:
      - Normal gap >= req_x or >= req_y (spacious human-crafted islands!)
      - Extra hub buffer around major hubs (`User`, `Store`, `Order`, `Product`, `ReferralLink`)
    """
    names = list(boxes.keys())
    for b in boxes.values():
        b["x"] = (int(b["x"]) // 16) * 16
        b["y"] = (int(b["y"]) // 16) * 16

    for _pass in range(1200):
        moved = False
        for i in range(len(names)):
            a = names[i]
            ba = boxes[a]
            for j in range(i + 1, len(names)):
                b = names[j]
                bb = boxes[b]
                extra = hub_extra if (a in hub_names or b in hub_names) else 0
                rx_req = req_x + extra
                ry_req = req_y + extra

                ax1, ay1, ax2, ay2 = ba["x"], ba["y"], ba["x"] + ba["w"], ba["y"] + ba["h"]
                bx1, by1, bx2, by2 = bb["x"], bb["y"], bb["x"] + bb["w"], bb["y"] + bb["h"]

                dx_gap = max(bx1 - ax2, ax1 - bx2)
                dy_gap = max(by1 - ay2, ay1 - by2)

                if dx_gap < rx_req and dy_gap < ry_req:
                    need_x = rx_req - dx_gap
                    need_y = ry_req - dy_gap
                    acx, acy = (ax1 + ax2) / 2, (ay1 + ay2) / 2
                    bcx, bcy = (bx1 + bx2) / 2, (by1 + by2) / 2

                    if need_x <= need_y * 1.15:
                        push = max(16, ((math.ceil(need_x / 2.0) + 15) // 16) * 16)
                        dir_x = -1 if acx <= bcx else 1
                        ba["x"] += dir_x * push
                        bb["x"] -= dir_x * push
                    else:
                        push = max(16, ((math.ceil(need_y / 2.0) + 15) // 16) * 16)
                        dir_y = -1 if acy <= bcy else 1
                        ba["y"] += dir_y * push
                        bb["y"] -= dir_y * push
                    moved = True
        if not moved:
            break

    min_x = min(b["x"] for b in boxes.values())
    min_y = min(b["y"] for b in boxes.values())
    for b in boxes.values():
        b["x"] = int(b["x"] - min_x + pad_x)
        b["y"] = int(b["y"] - min_y + pad_y)


def _pick_card_side(pa, pb):
    """Choose best facing side (L, R, T, B) for edge pa -> pb based on center displacement."""
    ax, ay = pa["x"] + pa["w"] / 2, pa["y"] + pa["h"] / 2
    bx, by = pb["x"] + pb["w"] / 2, pb["y"] + pb["h"] / 2
    dx, dy = bx - ax, by - ay
    if abs(dx) >= abs(dy) * 0.92:
        return ("R", "L") if dx >= 0 else ("L", "R")
    return ("B", "T") if dy >= 0 else ("T", "B")


def _route_all_edges_astar(boxes, edges):
    """
    Route all edges on a 16px orthogonal grid strictly avoiding every table box (+16px margin),
    spreading parallel tracks across distinct grid cells to avoid thick overlapping lines.
    """
    STEP = 16
    max_x = max(b["x"] + b["w"] for b in boxes.values()) + 160
    max_y = max(b["y"] + b["h"] for b in boxes.values()) + 160
    cols = max_x // STEP + 2
    rows = max_y // STEP + 2

    # Blocked grid cells: box area + 16px halo around borders
    blocked = bytearray(cols * rows)
    for b in boxes.values():
        gx0 = max(0, (b["x"] - STEP) // STEP)
        gy0 = max(0, (b["y"] - STEP) // STEP)
        gx1 = min(cols - 1, (b["x"] + b["w"] + STEP - 1) // STEP)
        gy1 = min(rows - 1, (b["y"] + b["h"] + STEP - 1) // STEP)
        for gy in range(gy0, gy1 + 1):
            row_off = gy * cols
            for gx in range(gx0, gx1 + 1):
                blocked[row_off + gx] = 1

    # Pre-assign evenly distributed attachment ports on each table side
    side_edges = defaultdict(list)
    edge_sides = {}
    for eid, (parent, fk_col, child, is_ref) in enumerate(edges):
        sp, sc = _pick_card_side(boxes[parent], boxes[child])
        edge_sides[eid] = (sp, sc)
        # Sort key uses partner's orthogonal coordinate to eliminate port-crossing at endpoints!
        pcx, pcy = boxes[parent]["x"] + boxes[parent]["w"] / 2, boxes[parent]["y"] + boxes[parent]["h"] / 2
        ccx, ccy = boxes[child]["x"] + boxes[child]["w"] / 2, boxes[child]["y"] + boxes[child]["h"] / 2
        side_edges[(parent, sp)].append((ccy if sp in ("L", "R") else ccx, eid, True))
        side_edges[(child, sc)].append((pcy if sc in ("L", "R") else pcx, eid, False))

    port_xy = {}
    for (mname, side), items in side_edges.items():
        items.sort(key=lambda t: (t[0], t[1]))
        b = boxes[mname]
        n = len(items)
        for k, (_sortv, eid, is_parent) in enumerate(items):
            frac = (k + 1) / (n + 1)
            if side in ("L", "R"):
                px = b["x"] if side == "L" else b["x"] + b["w"]
                y_lo, y_hi = b["y"] + 34, b["y"] + b["h"] - 16
                py_target = y_lo + frac * max(16, y_hi - y_lo)
                gy_min = (y_lo + STEP - 1) // STEP
                gy_max = max(gy_min, y_hi // STEP)
                gy_out = max(gy_min, min(gy_max, round(py_target / STEP)))
                py = gy_out * STEP
                gx_out = ((b["x"] - 2 * STEP) // STEP) if side == "L" else ((b["x"] + b["w"] + 2 * STEP) // STEP)
            else:
                py = b["y"] if side == "T" else b["y"] + b["h"]
                x_lo, x_hi = b["x"] + 20, b["x"] + b["w"] - 20
                px_target = x_lo + frac * max(16, x_hi - x_lo)
                gx_min = (x_lo + STEP - 1) // STEP
                gx_max = max(gx_min, x_hi // STEP)
                gx_out = max(gx_min, min(gx_max, round(px_target / STEP)))
                px = gx_out * STEP
                gy_out = ((b["y"] - 2 * STEP) // STEP) if side == "T" else ((b["y"] + b["h"] + 2 * STEP) // STEP)
            gx_out = max(1, min(cols - 2, gx_out))
            gy_out = max(1, min(rows - 2, gy_out))
            port_xy[(eid, is_parent)] = (px, py, gx_out, gy_out)

    # Sort edges shorter-first so local parent->child spokes grab crisp direct paths first
    order_eids = sorted(
        range(len(edges)),
        key=lambda i: (
            abs((boxes[edges[i][0]]["x"] + boxes[edges[i][0]]["w"] / 2) - (boxes[edges[i][2]]["x"] + boxes[edges[i][2]]["w"] / 2))
            + abs((boxes[edges[i][0]]["y"] + boxes[edges[i][0]]["h"] / 2) - (boxes[edges[i][2]]["y"] + boxes[edges[i][2]]["h"] / 2))
        ),
    )

    seg_h_used = defaultdict(int)  # horizontal edge (min_x, y)
    seg_v_used = defaultdict(int)  # vertical edge (x, min_y)
    cell_used = defaultdict(int)   # perpendicular traffic penalty

    DIRS = ((1, 0, 0), (-1, 0, 1), (0, 1, 2), (0, -1, 3))
    routes = {}

    for eid in order_eids:
        px1, py1, sx, sy = port_xy[(eid, True)]
        px2, py2, tx, ty = port_xy[(eid, False)]

        # Fast path when aligned & clear straight corridor!
        if (sx == tx or sy == ty) and not any(
            blocked[gy * cols + gx]
            for gx in range(min(sx, tx), max(sx, tx) + 1)
            for gy in range(min(sy, ty), max(sy, ty) + 1)
        ):
            pts = [(px1, py1), (sx * STEP, sy * STEP)]
            if (sx, sy) != (tx, ty):
                pts.append((tx * STEP, ty * STEP))
            pts.append((px2, py2))
            routes[eid] = pts
            # Record occupancy
            for k in range(len(pts) - 1):
                x0, y0 = pts[k][0] // STEP, pts[k][1] // STEP
                x1, y1 = pts[k + 1][0] // STEP, pts[k + 1][1] // STEP
                if y0 == y1:
                    for cx in range(min(x0, x1), max(x0, x1)):
                        seg_h_used[(cx, y0)] += 1
                        cell_used[(cx, y0)] += 1
                elif x0 == x1:
                    for cy in range(min(y0, y1), max(y0, y1)):
                        seg_v_used[(x0, cy)] += 1
                        cell_used[(x0, cy)] += 1
            continue

        # A* search with direction state for crisp minimum-bend, track-separated routing
        # State index encoded as (gx, gy, dir_id)
        pq = []
        best = {}
        parent_ptr = {}
        h0 = abs(tx - sx) + abs(ty - sy)
        for d in range(4):
            st = (sx, sy, d)
            best[st] = 0.0
            heapq.heappush(pq, (h0, 0.0, sx, sy, d))

        goal_state = None
        expansions = 0
        while pq and expansions < 250000:
            _f, g, x, y, d = heapq.heappop(pq)
            if x == tx and y == ty:
                goal_state = (x, y, d)
                break
            if g > best.get((x, y, d), 1e18):
                continue
            expansions += 1
            for dx, dy, nd in DIRS:
                nx, ny = x + dx, y + dy
                if not (0 <= nx < cols and 0 <= ny < rows):
                    continue
                if (nx, ny) != (sx, sy) and (nx, ny) != (tx, ty):
                    if blocked[ny * cols + nx]:
                        continue
                step_cost = 1.0 + (8.0 if nd != d else 0.0)
                if dx != 0:
                    cx = min(x, nx)
                    step_cost += seg_h_used.get((cx, y), 0) * 28.0 + cell_used.get((nx, ny), 0) * 1.8
                else:
                    cy = min(y, ny)
                    step_cost += seg_v_used.get((x, cy), 0) * 28.0 + cell_used.get((nx, ny), 0) * 1.8
                ng = g + step_cost
                nst = (nx, ny, nd)
                if ng < best.get(nst, 1e18):
                    best[nst] = ng
                    parent_ptr[nst] = (x, y, d)
                    heur = (abs(tx - nx) + abs(ty - ny)) * 1.15
                    heapq.heappush(pq, (ng + heur, ng, nx, ny, nd))

        if goal_state is None:
            raise RuntimeError(f"A* router failed to find collision-free route for edge {edges[eid]}")
        if True:
            cells_path = []
            cur = goal_state
            while cur in parent_ptr:
                cells_path.append((cur[0], cur[1]))
                cur = parent_ptr[cur]
            cells_path.append((sx, sy))
            cells_path.reverse()

        # Mark occupancy along chosen cells
        for k in range(len(cells_path) - 1):
            x0, y0 = cells_path[k]
            x1, y1 = cells_path[k + 1]
            if y0 == y1:
                seg_h_used[(min(x0, x1), y0)] += 1
            elif x0 == x1:
                seg_v_used[(x0, min(y0, y1))] += 1
            cell_used[(x1, y1)] += 1

        # Convert grid path + exact box ports into simplified orthogonal polyline
        raw_pts = [(px1, py1)] + [(cx * STEP, cy * STEP) for cx, cy in cells_path] + [(px2, py2)]
        routes[eid] = _simplify_ortho(raw_pts)

    return routes, edge_sides, port_xy, cols * STEP, rows * STEP


def _simplify_ortho(pts):
    """Collapse collinear intermediate vertices."""
    clean = [pts[0]]
    for p in pts[1:]:
        if p != clean[-1]:
            clean.append(p)
    if len(clean) <= 2:
        return clean
    out = [clean[0]]
    for p in clean[1:]:
        while len(out) >= 2:
            a, b = out[-2], out[-1]
            if (a[0] == b[0] == p[0]) or (a[1] == b[1] == p[1]):
                out.pop()
            else:
                break
        out.append(p)
    return out


def _ortho_flat_path(pts):
    """Build standard crisp flat 90-degree orthogonal polyline (zero bridge hops or rounded curves)."""
    parts = [f"M {pts[0][0]},{pts[0][1]}"]
    for x, y in pts[1:]:
        parts.append(f"L {x},{y}")
    return " ".join(parts)


def _render_entity_card_svg(mname, info, box_rect):
    """Render standard monochrome white rounded entity card matching report UML/ERD conventions."""
    x, y, w, h = box_rect["x"], box_rect["y"], box_rect["w"], box_rect["h"]
    tname = info["table"].lower()
    cols = info["cols"]

    hdr_h = 28
    row_h = 14.0

    lines = [
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="7" fill="#FFFFFF" stroke="{BORDER}" stroke-width="1.25"/>',
        f'<line x1="{x}" y1="{y + hdr_h}" x2="{x + w}" y2="{y + hdr_h}" stroke="{BORDER}" stroke-width="1.05"/>',
        f'<text x="{x + w / 2:g}" y="{y + 19}" text-anchor="middle" font-family="{FONT}" font-size="13.0" font-weight="700" fill="{INK}">{esc(tname)}</text>',
    ]
    for ri, (tag, cname, dtype) in enumerate(cols):
        ry = y + hdr_h + 14 + ri * row_h
        is_key = tag in ("PK", "FK", "UQ")
        tag_str = f"({tag})" if tag else ""
        label = f"+ {cname}"
        lines.append(
            f'<text x="{x + 10}" y="{ry:.1f}" font-family="{MONO}" font-size="10.0" '
            f'font-weight="{"700" if is_key else "400"}" fill="{INK}">{esc(label)}'
            f'{f" {tag_str}" if tag_str else ""}</text>'
        )
        lines.append(
            f'<text x="{x + w - 9}" y="{ry:.1f}" text-anchor="end" font-family="{MONO}" font-size="9.0" '
            f'fill="{TYPE_MUTED}">{esc(dtype[:12])}</text>'
        )
    return "\n".join(lines)


def _write_logical_drawio(models, boxes, edges, edge_sides, port_xy, out_paths):
    """Export matching clean monochrome rounded Draw.io XML with flat orthogonal connectors."""
    cells = ['<mxCell id="0"/>', '<mxCell id="1" parent="0"/>']
    node_id = {}
    for mname, info in models.items():
        b = boxes[mname]
        nid = f"ent_{info['table'].lower()}"
        node_id[mname] = nid
        col_lines = []
        for tag, cname, dtype in info["cols"]:
            t_suf = f" ({tag})" if tag else ""
            col_lines.append(f"+ {cname}{t_suf} : {dtype}")
        val = f"<b>{xml_esc(info['table'].lower())}</b><hr/>" + "<br/>".join(xml_esc(cl) for cl in col_lines)
        cells.append(
            f'<mxCell id="{nid}" value="{val}" '
            f'style="rounded=1;arcSize=6;whiteSpace=wrap;html=1;fillColor=#FFFFFF;strokeColor={BORDER};strokeWidth=1.25;'
            f'fontColor={INK};fontFamily=Consolas;fontSize=9;align=left;verticalAlign=top;spacingLeft=8;spacingTop=6;spacingRight=8;" '
            f'vertex="1" parent="1"><mxGeometry x="{b["x"]}" y="{b["y"]}" width="{b["w"]}" height="{b["h"]}" as="geometry"/></mxCell>'
        )

    for eid, (parent, _fk, child, is_ref) in enumerate(edges):
        dashed = "dashed=1;dashPattern=5 4;" if is_ref else ""
        scol = WIRE_DASH if is_ref else WIRE_SOLID
        cells.append(
            f'<mxCell id="rel_{eid}" value="" '
            f'style="edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;{dashed}'
            f'strokeColor={scol};strokeWidth=1.05;startArrow=ERone;endArrow=ERmany;startFill=0;endFill=0;" '
            f'edge="1" parent="1" source="{node_id[parent]}" target="{node_id[child]}">'
            f'<mxGeometry relative="1" as="geometry"/></mxCell>'
        )

    w_canvas = max(b["x"] + b["w"] for b in boxes.values()) + 80
    h_canvas = max(b["y"] + b["h"] for b in boxes.values()) + 80
    xml_doc = (
        f'<mxfile host="SCANMS" modified="2026-11-27" version="24.0">\n'
        f'  <diagram id="scanms-logical-erd-master" name="SCANMS_Logical_ERD_57_Tables">\n'
        f'    <mxGraphModel dx="2200" dy="1600" grid="1" gridSize="16" guides="1" tooltips="1" connect="1" arrows="1" '
        f'fold="1" page="1" pageScale="1" pageWidth="{w_canvas}" pageHeight="{h_canvas}" background="#FFFFFF">\n'
        f'      <root>\n        ' + "\n        ".join(cells) + "\n      </root>\n"
        f'    </mxGraphModel>\n  </diagram>\n</mxfile>\n'
    )
    for out_p in out_paths:
        os.makedirs(os.path.dirname(out_p), exist_ok=True)
        with open(out_p, "w", encoding="utf-8") as f:
            f.write(xml_doc)


def build_organic_logical_erd_svg(drawio_outputs=()):
    """Build organic monochrome/dark-navy 57-table Master Logical ERD SVG + optional .drawio exports."""
    models = parse_active_prisma_schema()
    assert set(SEED_NORMS.keys()) == set(models.keys()) and len(models) == 57, (
        f"Model seed mismatch: {set(models.keys()) ^ set(SEED_NORMS.keys())}"
    )

    # 1. Fit card dimensions cleanly to content and scatter across ~3680x3160 organic space
    TARGET_W, TARGET_H = 3680, 3160
    boxes = {}
    for mname, info in models.items():
        bw, bh = _compute_card_size(info)
        nx, ny = SEED_NORMS[mname]
        boxes[mname] = {
            "x": snap4(nx * TARGET_W),
            "y": snap4(ny * TARGET_H),
            "w": bw,
            "h": bh,
        }

    # 2. Enforce generous whitespace clearance around all tables (zero cramped walls)
    _separate_cards(boxes, HUB_MODELS)

    # 3. Collect all 106 unique relationships
    seen = set()
    edges = []
    for child, info in sorted(models.items()):
        for fk_col, parent in info["rels"]:
            if parent in boxes and parent != child and (parent, child) not in seen:
                seen.add((parent, child))
                edges.append((parent, fk_col, child, False))
    for parent, child, fk_col in LOGICAL_APP_REFS:
        if parent in boxes and child in boxes and (parent, child) not in seen:
            seen.add((parent, child))
            edges.append((parent, fk_col, child, True))

    # 4. Route orthogonal collision-free tracks via 16px A* grid solver
    routes, edge_sides, port_xy, _rw, _rh = _route_all_edges_astar(boxes, edges)

    # Recompute exact tight canvas bounding box including all wire extents + legend footer
    all_x = [b["x"] for b in boxes.values()] + [b["x"] + b["w"] for b in boxes.values()]
    all_y = [b["y"] for b in boxes.values()] + [b["y"] + b["h"] for b in boxes.values()]
    for pts in routes.values():
        for px, py in pts:
            all_x.append(px)
            all_y.append(py)
    min_x, max_x = min(all_x), max(all_x)
    min_y, max_y = min(all_y), max(all_y)
    shift_x = ((int(64 - min_x) + 8) // 16) * 16
    shift_y = ((int(48 - min_y) + 8) // 16) * 16
    for b in boxes.values():
        b["x"] += shift_x
        b["y"] += shift_y
    for eid in routes:
        routes[eid] = [(px + shift_x, py + shift_y) for px, py in routes[eid]]

    w = ceil4(max_x + shift_x + 72)
    leg_y = ceil4(max_y + shift_y + 36)
    h = ceil4(leg_y + 58)

    if drawio_outputs:
        _write_logical_drawio(models, boxes, edges, edge_sides, port_xy, drawio_outputs)

    # 5. Compose SVG (Standard #000000 Crow's Foot markers + flat 90-deg wires + clean white cards)
    parts = []
    for eid in sorted(routes.keys()):
        pts = routes[eid]
        d_path = _ortho_flat_path(pts)
        is_ref = edges[eid][3]
        stroke = WIRE_DASH if is_ref else WIRE_SOLID
        dash = ' stroke-dasharray="5,4"' if is_ref else ""
        parts.append(
            f'<path d="{d_path}" fill="none" stroke="{stroke}" stroke-width="1.05"{dash} '
            f'marker-start="url(#cf-one)" marker-end="url(#cf-many)"/>'
        )

    # Render clean white rounded cards on top
    for mname in sorted(models.keys()):
        parts.append(_render_entity_card_svg(mname, models[mname], boxes[mname]))

    # Standard monochrome legend strip matching Conceptual ERD & Report 7 UML diagrams
    parts.append(legend_strip(w, leg_y, [
        ("entity", "Entity Table (All 57 Active SQL Tables & 807 Columns)"),
        ("cf_many", "1 : N Schema @relation FK"),
        ("dashed_arrow", "1 : N Logical App UUID Ref"),
    ]))

    return svg_wrap(
        w=w,
        h=h,
        body="\n".join(parts),
        title="SCANMS Master Logical Entity-Relationship Diagram (All 57 Active SQL Tables)",
        desc="Organic monochrome Master Logical ERD presenting all 57 PostgreSQL tables, 807 columns, PK/FK constraints, and flat orthogonal Crow-s Foot relationships.",
        slug="scanms-logical-erd-master",
    )


# 9 balanced A4-readable Domain Sub-Views covering 100% of active tables (57/57)
LOGICAL_SUB_DOMAINS = [
    (
        "SCANMS_LOGICAL_ERD_D01.png",
        "Part 1: Users, Customer Identity, Withdrawals, Notifications & Audit Log",
        {
            "User":               (0.40, 0.34),
            "CustomerIdentity":   (0.05, 0.05),
            "CustomerAddress":    (0.05, 0.44),
            "CustomerWithdrawal": (0.76, 0.44),
            "Notification":       (0.76, 0.05),
            "AuditLog":           (0.40, 0.04),
        },
    ),
    (
        "SCANMS_LOGICAL_ERD_D02.png",
        "Part 2: Collaborator Tiers, eKYC Profiles, Social Channels & Corporate Stores",
        {
            "CollaboratorTier":          (0.05, 0.05),
            "CollaboratorProfile":       (0.05, 0.34),
            "CollaboratorSocialChannel": (0.05, 0.80),
            "StoreCollaborator":         (0.46, 0.56),
            "Store":                     (0.46, 0.05),
            "CommissionRule":            (0.84, 0.14),
        },
    ),
    (
        "SCANMS_LOGICAL_ERD_D03.png",
        "Part 3: Products, 2-Tier Variants, MAP Promotions, Reviews & Shopping Cart",
        {
            "CustomerCartItem":      (0.05, 0.05),
            "CustomerWishlist":      (0.05, 0.30),
            "Product":               (0.42, 0.06),
            "ProductVariant":        (0.42, 0.68),
            "ProductPricePromotion": (0.05, 0.58),
            "ProductPromotionUsage": (0.80, 0.62),
            "ProductReview":         (0.80, 0.12),
        },
    ),
    (
        "SCANMS_LOGICAL_ERD_D04.png",
        "Part 4: Realtime Store Chat, Exclusive Deals & 0 VND Sample 14-Day SLA",
        {
            "ChatMessageReaction":   (0.05, 0.04),
            "ChatMessage":           (0.05, 0.25),
            "Conversation":          (0.05, 0.60),
            "ExclusiveDealProposal": (0.42, 0.05),
            "ExclusiveDealProduct":  (0.42, 0.66),
            "SampleProductRequest":  (0.80, 0.05),
            "SampleShippingCharge":  (0.42, 0.80),
            "SampleRequestEvent":    (0.05, 0.82),
        },
    ),
    (
        "SCANMS_LOGICAL_ERD_D05.png",
        "Part 5: KOL Vanity Coupons, Smart Referral Links & Multi-Channel Attribution",
        {
            "Coupon":                (0.05, 0.05),
            "CouponRedemption":      (0.05, 0.62),
            "ReferralLink":          (0.44, 0.08),
            "ClickTrafficLog":       (0.82, 0.05),
            "AttributionSession":    (0.44, 0.64),
            "AttributionAdjustment": (0.82, 0.64),
        },
    ),
    (
        "SCANMS_LOGICAL_ERD_D06.png",
        "Part 6: Authenticated Sales Orders, PayOS Payments & GHN Express Webhooks",
        {
            "Order":              (0.05, 0.08),
            "OrderItem":          (0.55, 0.05),
            "PaymentTransaction": (0.55, 0.36),
            "OrderRefund":        (0.55, 0.68),
            "GhnTrackingRecord":  (0.05, 0.78),
        },
    ),
    (
        "SCANMS_LOGICAL_ERD_D07.png",
        "Part 7: Dual-Path 14-Day Returns, Exchanges, Refunds & Dispute Arbitration",
        {
            "ReturnRequest":  (0.05, 0.14),
            "ReturnItem":     (0.54, 0.04),
            "ReturnShipment": (0.54, 0.26),
            "Refund":         (0.54, 0.56),
            "Dispute":        (0.05, 0.74),
            "ReturnEvent":    (0.54, 0.86),
        },
    ),
    (
        "SCANMS_LOGICAL_ERD_D08.png",
        "Part 8: Two-Stage Commissions, FR-09 Monthly Reward Policies & Adjustments",
        {
            "StoreMonthlyRewardPolicy": (0.05, 0.06),
            "StoreMonthlyRewardGrant":  (0.05, 0.52),
            "MonthlyBonusResult":       (0.45, 0.06),
            "BonusAdjustment":          (0.45, 0.58),
            "Commission":               (0.84, 0.08),
            "FinanceCostEntry":         (0.84, 0.60),
        },
    ),
    (
        "SCANMS_LOGICAL_ERD_D09.png",
        "Part 9: 4-Basket Wallets, Immutable Ledger, 10% PIT Payouts & GL Postings",
        {
            "Wallet":               (0.05, 0.06),
            "WalletTopUp":          (0.05, 0.34),
            "FinancialLedger":      (0.05, 0.74),
            "FinancePosting":       (0.48, 0.74),
            "PayoutBatch":          (0.48, 0.05),
            "PayoutRequest":        (0.48, 0.28),
            "PayoutTaxCertificate": (0.86, 0.42),
        },
    ),
]


def _render_logical_subdiagram(models, all_domain_map, seed_coords, title, slug):
    """Render one crisp A4-readable monochrome Logical ERD sub-view matching Master ERD styling."""
    sub_models = {m: models[m] for m in seed_coords}
    boxes = {}
    # Arrange cleanly in a balanced ~960px organic workspace with >=64px card gaps
    TARGET_W, TARGET_H = 920, 840
    for mname, (nx, ny) in seed_coords.items():
        bw, bh = _compute_card_size(models[mname])
        boxes[mname] = {"x": snap4(nx * TARGET_W), "y": snap4(ny * TARGET_H), "w": bw, "h": bh}

    _separate_cards(boxes, set(), req_x=64, req_y=64, hub_extra=0, pad_x=64, pad_y=48)

    seen = set()
    edges = []
    ext_refs = []
    for child in sorted(sub_models.keys()):
        for fk_col, parent in models[child]["rels"]:
            if parent in sub_models:
                if parent != child and (parent, child) not in seen:
                    seen.add((parent, child))
                    edges.append((parent, fk_col, child, False))
            else:
                ext_refs.append(f"{models[child]['table'].lower()}.{fk_col} -> [{all_domain_map.get(parent, '?')}] {models[parent]['table'].lower()}")

    for parent, child, fk_col in LOGICAL_APP_REFS:
        if parent in sub_models and child in sub_models and (parent, child) not in seen:
            seen.add((parent, child))
            edges.append((parent, fk_col, child, True))
        elif child in sub_models and parent not in sub_models:
            ext_refs.append(f"{models[child]['table'].lower()}.{fk_col} -> [{all_domain_map.get(parent, '?')}] {models[parent]['table'].lower()}")

    routes, _es, _px, _rw, _rh = _route_all_edges_astar(boxes, edges)

    all_x = [b["x"] for b in boxes.values()] + [b["x"] + b["w"] for b in boxes.values()]
    all_y = [b["y"] for b in boxes.values()] + [b["y"] + b["h"] for b in boxes.values()]
    for pts in routes.values():
        for px, py in pts:
            all_x.append(px)
            all_y.append(py)
    min_x, max_x = min(all_x), max(all_x)
    min_y, max_y = min(all_y), max(all_y)
    shift_x = ((int(40 - min_x) + 8) // 16) * 16
    shift_y = ((int(32 - min_y) + 8) // 16) * 16
    for b in boxes.values():
        b["x"] += shift_x
        b["y"] += shift_y
    for eid in routes:
        routes[eid] = [(px + shift_x, py + shift_y) for px, py in routes[eid]]

    w = ceil4(max(920, max_x + shift_x + 48))
    leg_y = ceil4(max_y + shift_y + 24)
    ext_unique = sorted(set(ext_refs))
    ext_line = ""
    if ext_unique:
        chosen = []
        prefix = "Cross-part FKs: "
        budget = max(92, int((w - 56) / 6.0))
        cur_len = len(prefix)
        for idx_r, item in enumerate(ext_unique):
            rem = len(ext_unique) - idx_r - 1
            suffix = f" (+{rem} more)" if rem > 0 else ""
            sep = "; " if chosen else ""
            if cur_len + len(sep) + len(item) + len(suffix) <= budget:
                chosen.append(item)
                cur_len += len(sep) + len(item)
            else:
                chosen.append(f"+{len(ext_unique) - idx_r} more")
                break
        ext_line = prefix + "; ".join(chosen)

    h = ceil4(leg_y + (74 if ext_line else 54))

    parts = []
    for eid in sorted(routes.keys()):
        d_path = _ortho_flat_path(routes[eid])
        is_ref = edges[eid][3]
        stroke = WIRE_DASH if is_ref else WIRE_SOLID
        dash = ' stroke-dasharray="5,4"' if is_ref else ""
        parts.append(
            f'<path d="{d_path}" fill="none" stroke="{stroke}" stroke-width="1.05"{dash} '
            f'marker-start="url(#cf-one)" marker-end="url(#cf-many)"/>'
        )
    for mname in sorted(sub_models.keys()):
        parts.append(_render_entity_card_svg(mname, models[mname], boxes[mname]))

    parts.append(legend_strip(w, leg_y, [
        ("entity", f"Entity Table ({len(sub_models)} tables)"),
        ("cf_many", "1 : N Schema @relation FK"),
        ("dashed_arrow", "1 : N Logical App UUID Ref"),
    ]))
    if ext_line:
        parts.append(f'<text x="24" y="{leg_y + 52}" font-family="{MONO}" font-size="9.5" fill="{TYPE_MUTED}">{esc(ext_line)}</text>')

    return svg_wrap(w=w, h=h, body="\n".join(parts), title=title, slug=slug)


def build_split_logical_erd_subdiagrams(diag_dir):
    """Build all 9 A4-readable monochrome Logical ERD sub-diagrams (57/57 active tables)."""
    models = parse_active_prisma_schema()
    covered = [m for _, _, sc in LOGICAL_SUB_DOMAINS for m in sc]
    assert set(covered) == set(models.keys()) and len(covered) == 57, (
        f"Sub-domain coverage mismatch: {set(covered) ^ set(models.keys())}"
    )
    dom_map = {}
    for idx, (_fn, _ti, sc) in enumerate(LOGICAL_SUB_DOMAINS, 1):
        for m in sc:
            dom_map[m] = f"Part {idx}"

    tasks = []
    for idx, (fname, title, sc) in enumerate(LOGICAL_SUB_DOMAINS, 1):
        svg_s = _render_logical_subdiagram(
            models, dom_map, sc,
            title=f"SCANMS Logical ERD — {title}",
            slug=f"scanms-logical-erd-d{idx:02d}",
        )
        tasks.append((svg_s, os.path.join(diag_dir, fname)))
    return tasks
