"""
Generates 11 A4-Readable, Untruncated Domain Cluster Physical ERDs (FPT 8572 §3.1.5.2 style)
directly from backend/prisma/schema.prisma via physical_erd_r2.parse_active_prisma_schema().
- 2-Column vertical layout (`viewBox_w = 880px`, `font_col = 11.5px..12px` -> `>= 5.8-6.8pt` on A4!)
- Max 6 tables per cluster diagram (matches `diagram-design` type-db-schema.md budget)
- 100% real columns rendered with ZERO truncation + zebra striping + row-level FK anchors
- Validated Crow's Foot edges from real Prisma @relation FKs + dashed `<<ref>>` app UUID links
- Explicit Cross-Cluster FK reference footer when a cluster table references another cluster.
"""

from pathlib import Path
from diag_svg_core import esc, snap4, ceil4, svg_wrap, erd_table_box, legend_strip, render_svg_batch, FONT, MONO
from physical_erd_r2 import parse_active_prisma_schema, LOGICAL_APP_REFS

DIAG_DIR = Path(r"c:\HW\CAPSTONE\docs\diagrams")

CLUSTERS = [
    (
        "SCANMS_PHY_CL01_IAM_EKYC_SOCIAL.png",
        "Physical Data Model — Cluster 1: Users, eKYC Identity, Social Channels, Notifications & Audit",
        [
            ["User", "CustomerIdentity", "CustomerAddress", "Notification"],
            ["CollaboratorProfile", "CollaboratorTier", "CollaboratorSocialChannel", "AuditLog"],
        ],
    ),
    (
        "SCANMS_PHY_CL02_STORES_REWARDS_RULES.png",
        "Physical Data Model — Cluster 2: Corporate Stores, Partnerships, Tier Rules & FR-09 Monthly Rewards",
        [
            ["Store", "StoreCollaborator", "CommissionRule"],
            ["MonthlyBonusResult", "StoreMonthlyRewardPolicy", "StoreMonthlyRewardGrant"],
        ],
    ),
    (
        "SCANMS_PHY_CL03_CATALOG_VARIANTS_PROMOS.png",
        "Physical Data Model — Cluster 3: Products, 2-Tier Variants, MAP Promotions, Reviews & Shopping Cart",
        [
            ["Product", "ProductVariant", "ProductReview", "CustomerWishlist"],
            ["ProductPricePromotion", "ProductPromotionUsage", "CustomerCartItem"],
        ],
    ),
    (
        "SCANMS_PHY_CL04_CHAT_SAMPLES_SLA.png",
        "Physical Data Model — Cluster 4: Socket.IO Negotiation Chat & 0 VND Sample 14-Day SLA",
        [
            ["Conversation", "ChatMessage", "ChatMessageReaction"],
            ["SampleProductRequest", "SampleShippingCharge", "SampleRequestEvent"],
        ],
    ),
    (
        "SCANMS_PHY_CL05_DEALS_COUPONS_ATTRIBUTION.png",
        "Physical Data Model — Cluster 5: Exclusive Deals, KOL Vanity Coupons, Smart Links & Attribution",
        [
            ["ExclusiveDealProposal", "ExclusiveDealProduct", "Coupon", "CouponRedemption"],
            ["ReferralLink", "AttributionSession", "ClickTrafficLog", "AttributionAdjustment"],
        ],
    ),
    (
        "SCANMS_PHY_CL06_ORDERS_PAYMENTS_GHN.png",
        "Physical Data Model — Cluster 6: Authenticated Orders, PayOS Payments, Refunds & GHN Webhooks",
        [
            ["Order", "OrderItem"],
            ["PaymentTransaction", "OrderRefund", "GhnTrackingRecord"],
        ],
    ),
    (
        "SCANMS_PHY_CL07_RETURNS_DISPUTES_REFUNDS.png",
        "Physical Data Model — Cluster 7: Dual-Path 14-Day Returns, 1-1 Exchanges, Clawback & Arbitration",
        [
            ["ReturnRequest", "ReturnItem", "ReturnEvent"],
            ["ReturnShipment", "Refund", "Dispute"],
        ],
    ),
    (
        "SCANMS_PHY_CL08_COMMISSIONS_WALLETS_LEDGER.png",
        "Physical Data Model — Cluster 8: Two-Stage Commissions, 4-Basket Wallets & Immutable Ledger",
        [
            ["Commission", "BonusAdjustment", "Wallet"],
            ["WalletTopUp", "FinancialLedger", "CustomerWithdrawal"],
        ],
    ),
    (
        "SCANMS_PHY_CL09_PAYOUTS_TAX_POSTINGS.png",
        "Physical Data Model — Cluster 9: Payout Batches, 10% PIT Tax Certificates & GL Financial Postings",
        [
            ["PayoutBatch", "PayoutRequest"],
            ["PayoutTaxCertificate", "FinanceCostEntry", "FinancePosting"],
        ],
    ),
]


def render_cluster_erd(fname, title, cols_bucket, models, cluster_index_by_model):
    w = 880
    col_w = 384
    col_gap = 64
    row_gap = 18
    margin_x = 24
    margin_y = 24

    placements = {}
    col_bottoms = []
    for ci, bucket in enumerate(cols_bucket):
        x = snap4(margin_x + ci * (col_w + col_gap))
        y = margin_y
        for mname in bucket:
            if mname not in models:
                continue
            info = models[mname]
            dcols = info["cols"]
            svg_b, th, rcenters = erd_table_box(
                x, y, col_w, info["table"].lower(), dcols,
                show_types=True, hdr_h=26, row_h=19, hdr_size=12.5, col_size=11.5, type_size=10.5, badge_size=9.5
            )
            placements[mname] = {
                "x": x, "y": y, "w": col_w, "h": th, "ci": ci,
                "svg": svg_b, "centers": rcenters, "info": info,
            }
            y = ceil4(y + th + row_gap)
        col_bottoms.append(y)

    # Identify intra-cluster real FKs + logical UUID refs + external cross-cluster references
    cluster_set = set(placements.keys())
    rel_edges = []
    seen_pairs = set()
    ext_refs = []

    for child in sorted(cluster_set):
        for fk_col, parent in models[child]["rels"]:
            if parent in cluster_set:
                if parent != child and (parent, child) not in seen_pairs:
                    seen_pairs.add((parent, child))
                    rel_edges.append((parent, fk_col, child, False))
            else:
                tgt_cl = cluster_index_by_model.get(parent, "?")
                ext_refs.append(f"{models[child]['table'].lower()}.{fk_col} -> [{tgt_cl}] {models[parent]['table'].lower()}")

    for parent, child, ref_col in LOGICAL_APP_REFS:
        if parent in cluster_set and child in cluster_set and (parent, child) not in seen_pairs:
            seen_pairs.add((parent, child))
            rel_edges.append((parent, ref_col, child, True))
        elif child in cluster_set and parent not in cluster_set:
            tgt_cl = cluster_index_by_model.get(parent, "?")
            ext_refs.append(f"{models[child]['table'].lower()}.{ref_col} -> [{tgt_cl}] {models[parent]['table'].lower()} (app ref)")

    ext_refs = sorted(set(ext_refs))
    leg_y = ceil4(max(col_bottoms) + 8)
    ext_lines = []
    if ext_refs:
        # Format clean concise cross-cluster footer lines inside legend strip (max 2 lines)
        joined = "; ".join(ext_refs[:5])
        if len(ext_refs) > 5:
            joined += f"; ... (+{len(ext_refs) - 5} refs)"
        ext_lines.append(f"Cross-cluster FKs: {joined}")

    h = ceil4(leg_y + 44 + len(ext_lines) * 18)
    p = []

    lane_same = {0: 0, 1: 0}
    lane_mid = 0
    port_cnt = {}

    def _row_y(mname, col_hint, side, pl):
        # Match actual column row center when possible!
        snake = "".join("_" + c.lower() if c.isupper() else c for c in col_hint).lstrip("_")
        if snake in pl["centers"]:
            return pl["centers"][snake]
        k = (mname, side)
        idx = port_cnt.get(k, 0)
        port_cnt[k] = idx + 1
        return min(snap4(pl["y"] + 40 + idx * 14), snap4(pl["y"] + pl["h"] - 10))

    for parent, fk_col, child, is_ref in rel_edges:
        pp, cp = placements[parent], placements[child]
        dash = ' stroke-dasharray="5,4"' if is_ref else ''
        stroke = "#64748B" if is_ref else "#334155"
        if pp["ci"] == cp["ci"]:
            ci = pp["ci"]
            off = lane_same[ci]
            lane_same[ci] += 1
            if ci == 0:
                lx = snap4(max(8, pp["x"] - 10 - (off % 3) * 6))
                x1, x2 = pp["x"], cp["x"]
                y1, y2 = _row_y(parent, "id", "L", pp), _row_y(child, fk_col, "L", cp)
            else:
                lx = snap4(min(w - 8, pp["x"] + pp["w"] + 10 + (off % 3) * 6))
                x1, x2 = pp["x"] + pp["w"], cp["x"] + cp["w"]
                y1, y2 = _row_y(parent, "id", "R", pp), _row_y(child, fk_col, "R", cp)
            p.append(f'<path d="M {x1},{y1} H {lx} V {y2} H {x2}" fill="none" stroke="{stroke}" stroke-width="1.25"{dash} marker-start="url(#cf-one)" marker-end="url(#cf-many)"/>')
        else:
            off = lane_mid
            lane_mid += 1
            gx0 = margin_x + col_w
            lx = snap4(gx0 + 14 + (off % 5) * 9)
            x1 = pp["x"] + pp["w"] if pp["ci"] == 0 else pp["x"]
            x2 = cp["x"] if cp["ci"] == 1 else cp["x"] + cp["w"]
            y1 = _row_y(parent, "id", "R" if pp["ci"] == 0 else "L", pp)
            y2 = _row_y(child, fk_col, "L" if cp["ci"] == 1 else "R", cp)
            p.append(f'<path d="M {x1},{y1} H {lx} V {y2} H {x2}" fill="none" stroke="{stroke}" stroke-width="1.25"{dash} marker-start="url(#cf-one)" marker-end="url(#cf-many)"/>')

    for pl in placements.values():
        p.append(pl["svg"])

    p.append(legend_strip(w, leg_y, [
        ("cf_many", "1 : N Foreign Key (Row-Anchored)"),
        ("dashed_arrow", "App UUID Ref"),
    ]))
    if ext_lines:
        raw_ext = ext_lines[0]
        if len(raw_ext) > 96:
            p.append(f'<text x="24" y="{leg_y + 48}" font-family="{MONO}" font-size="10" fill="#475569">{esc(raw_ext[:94])}</text>')
            p.append(f'<text x="24" y="{leg_y + 62}" font-family="{MONO}" font-size="10" fill="#475569">{esc(raw_ext[94:188])}</text>')
        else:
            p.append(f'<text x="24" y="{leg_y + 50}" font-family="{MONO}" font-size="10" fill="#475569">{esc(raw_ext)}</text>')

    flat_names = [m for b in cols_bucket for m in b]
    return svg_wrap(w, h, "\n".join(p), title=title, desc=f"{title} covering {', '.join(flat_names)}.")


def build_all_cluster_erds():
    models = parse_active_prisma_schema()
    covered = [m for _, _, cols_b in CLUSTERS for b in cols_b for m in b]
    missing = set(models.keys()) - set(covered)
    assert not missing and len(covered) == 57, f"Cluster mismatch! missing={missing}, count={len(covered)}"

    cl_map = {}
    for idx, (_fn, _ti, cols_b) in enumerate(CLUSTERS, 1):
        for b in cols_b:
            for m in b:
                cl_map[m] = f"CL{idx:02d}"

    tasks = []
    for fname, title, cols_b in CLUSTERS:
        tasks.append((render_cluster_erd(fname, title, cols_b, models, cl_map), str(DIAG_DIR / fname)))
    return tasks


if __name__ == "__main__":
    t = build_all_cluster_erds()
    render_svg_batch(t)
    print(f"Rendered {len(t)} A4-readable Cluster Physical ERDs covering all 57 active SQL tables!")
