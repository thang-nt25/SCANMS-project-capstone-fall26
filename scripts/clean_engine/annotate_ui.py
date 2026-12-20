"""
Generates annotated UI screenshots for Chapter III (3.2 Mobile Application Feature & 3.3 Web Application Feature).
Each annotated PNG overlays clean Warm-Gold / Crimson focus wireframes + numbered callout circles (1), (2), (3)
matching the exact Functions listed in screens_english.py without obscuring underlying text.
"""

import os
from PIL import Image, ImageDraw, ImageFont

WEB_SRC = r"c:\HW\CAPSTONE\docs\thesis_assets\clean_web"
MOB_SRC = r"c:\HW\CAPSTONE\docs\thesis_assets\clean_mobile"
OUT_DIR = r"c:\HW\CAPSTONE\docs\thesis_assets\clean_ch3"

FONT_CANDIDATES = [
    r"C:\Windows\Fonts\segoeuib.ttf",
    r"C:\Windows\Fonts\arialbd.ttf",
    r"C:\Windows\Fonts\calibrib.ttf",
]
FONT_PATH = next((p for p in FONT_CANDIDATES if os.path.exists(p)), None)


def get_font(size):
    if FONT_PATH:
        return ImageFont.truetype(FONT_PATH, size)
    return ImageFont.load_default()


# Palette matching SCANMS Warm Sand & Crimson callout visibility
CRIMSON = (198, 40, 40)
GOLD_DARK = (160, 112, 36)
CREAM = (255, 252, 245)


def annotate_image(src_path, dst_path, boxes):
    """
    boxes: list of (num_str, (x1, y1, x2, y2), color_rgb, corner)
      coordinates in [0.0 .. 1.0] normalized image space!
      corner: 'tl' | 'tr' | 'bl' | 'br' where badge circle sits neatly on the border edge.
    """
    if not os.path.exists(src_path):
        print(f"MISSING source screenshot: {src_path}")
        return False
    im = Image.open(src_path).convert("RGBA")
    W, H = im.size
    overlay = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)

    stroke_w = max(4, round(min(W, H) * 0.0045))
    r_box = max(10, round(min(W, H) * 0.014))
    badge_r = max(16, round(min(W, H) * 0.020))
    font = get_font(max(18, round(badge_r * 1.15)))

    for label, (nx1, ny1, nx2, ny2), col, corner in boxes:
        x1, y1, x2, y2 = int(nx1 * W), int(ny1 * H), int(nx2 * W), int(ny2 * H)
        # Soft translucent fill + bold border
        draw.rounded_rectangle([x1, y1, x2, y2], radius=r_box, fill=(col[0], col[1], col[2], 18), outline=col + (235,), width=stroke_w)

        if corner == "tl":
            cx, cy = x1 + badge_r // 3, y1 + badge_r // 3
        elif corner == "tr":
            cx, cy = x2 - badge_r // 3, y1 + badge_r // 3
        elif corner == "bl":
            cx, cy = x1 + badge_r // 3, y2 - badge_r // 3
        else:
            cx, cy = x2 - badge_r // 3, y2 - badge_r // 3
        cx = max(badge_r + 6, min(W - badge_r - 6, cx))
        cy = max(badge_r + 6, min(H - badge_r - 6, cy))

        # Crisp drop shadow ring + filled circle
        draw.ellipse([cx - badge_r - 2, cy - badge_r - 2, cx + badge_r + 2, cy + badge_r + 2], fill=CREAM + (250,))
        draw.ellipse([cx - badge_r, cy - badge_r, cx + badge_r, cy + badge_r], fill=col + (255,))
        bbox = draw.textbbox((0, 0), label, font=font)
        tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
        draw.text((cx - tw / 2, cy - th / 2 - 2), label, fill=CREAM + (255,), font=font)

    out = Image.alpha_composite(im, overlay).convert("RGB")
    out.save(dst_path, "PNG", optimize=True)
    return True


# Web Screen Mapping (W1 .. W26 corresponding 1-to-1 with WEB_SCREENS in screens_english.py)
# Each entry maps to 1 or more clean Web screenshots so EVERY row has a distinct clean annotated UI picture!
WEB_CH3_MAP = {
    1: [
        ("web_02_stores.png", "ann_w01_stores.png", [("1", (0.05, 0.22, 0.95, 0.85), CRIMSON, "tl"), ("2", (0.24, 0.06, 0.82, 0.14), GOLD_DARK, "tr"), ("3", (0.86, 0.01, 0.99, 0.05), CRIMSON, "bl")]),
        ("web_03_search.png", "ann_w01b_search.png", [("2", (0.05, 0.16, 0.95, 0.88), GOLD_DARK, "tl")]),
    ],
    2: [
        ("web_05_login.png", "ann_w02_login.png", [("1", (0.58, 0.52, 0.91, 0.78), CRIMSON, "tl"), ("2", (0.58, 0.79, 0.91, 0.85), GOLD_DARK, "tl"), ("3", (0.58, 0.30, 0.91, 0.39), CRIMSON, "tr")]),
        ("web_06_register_otp.png", "ann_w02b_otp.png", [("2", (0.56, 0.42, 0.92, 0.86), GOLD_DARK, "tl")]),
    ],
    3: [
        ("web_04_product_detail.png", "ann_w03_pdp.png", [("1", (0.50, 0.36, 0.94, 0.62), CRIMSON, "tl"), ("2", (0.50, 0.64, 0.78, 0.76), GOLD_DARK, "tl"), ("3", (0.79, 0.64, 0.94, 0.76), CRIMSON, "tr")]),
        ("web_07_add_to_cart.png", "ann_w03b_addcart.png", [("2", (0.50, 0.58, 0.94, 0.78), GOLD_DARK, "tl")]),
    ],
    4: [
        ("web_08_cart.png", "ann_w04_cart.png", [("1", (0.62, 0.37, 0.74, 0.46), CRIMSON, "tl"), ("2", (0.08, 0.27, 0.91, 0.55), GOLD_DARK, "tl"), ("3", (0.65, 0.62, 0.81, 0.71), CRIMSON, "tr")]),
    ],
    5: [
        ("web_09_checkout_modal.png", "ann_w05_checkout.png", [("1", (0.14, 0.16, 0.86, 0.38), CRIMSON, "tl"), ("2", (0.14, 0.40, 0.86, 0.60), GOLD_DARK, "tl"), ("3", (0.54, 0.68, 0.86, 0.86), CRIMSON, "tr")]),
    ],
    6: [
        ("web_10_customer_orders.png", "ann_w06_orders.png", [("1", (0.16, 0.12, 0.92, 0.23), CRIMSON, "tl"), ("2", (0.16, 0.26, 0.92, 0.88), GOLD_DARK, "tl")]),
        ("web_11_customer_order_detail.png", "ann_w06b_order_detail.png", [("2", (0.15, 0.20, 0.85, 0.78), GOLD_DARK, "tl"), ("3", (0.15, 0.79, 0.85, 0.91), CRIMSON, "tl")]),
    ],
    7: [
        ("web_12_customer_return_modal.png", "ann_w07_return.png", [("1", (0.24, 0.18, 0.76, 0.40), CRIMSON, "tl"), ("2", (0.24, 0.42, 0.76, 0.72), GOLD_DARK, "tl"), ("3", (0.54, 0.76, 0.76, 0.86), CRIMSON, "tr")]),
    ],
    8: [
        ("web_14_customer_upgrade_kyc.png", "ann_w08_upgrade.png", [("1", (0.15, 0.20, 0.85, 0.46), CRIMSON, "tl"), ("2", (0.15, 0.48, 0.85, 0.70), GOLD_DARK, "tl"), ("3", (0.15, 0.72, 0.85, 0.90), CRIMSON, "tl")]),
    ],
    9: [
        ("web_16_kol_dashboard.png", "ann_w09_kol_dash.png", [("1", (0.21, 0.12, 0.96, 0.36), CRIMSON, "tl"), ("2", (0.21, 0.38, 0.96, 0.88), GOLD_DARK, "tl"), ("3", (0.01, 0.17, 0.19, 0.48), CRIMSON, "tr")]),
    ],
    10: [
        ("web_19_kol_deals.png", "ann_w10_kol_deals.png", [("2", (0.21, 0.18, 0.96, 0.86), GOLD_DARK, "tl")]),
        ("web_20_kol_deal_modal.png", "ann_w10b_deal_modal.png", [("1", (0.25, 0.09, 0.75, 0.91), CRIMSON, "tl")]),
        ("web_18_kol_chat.png", "ann_w10c_kol_chat.png", [("3", (0.21, 0.15, 0.96, 0.88), CRIMSON, "tr")]),
    ],
    11: [
        ("web_21_kol_samples.png", "ann_w11_samples.png", [("1", (0.70, 0.08, 0.96, 0.18), CRIMSON, "tr"), ("2", (0.21, 0.22, 0.96, 0.54), GOLD_DARK, "tl"), ("3", (0.21, 0.56, 0.96, 0.88), CRIMSON, "tl")]),
    ],
    12: [
        ("web_22_kol_links_qr.png", "ann_w12_links.png", [("1", (0.21, 0.14, 0.96, 0.38), CRIMSON, "tl"), ("2", (0.72, 0.42, 0.94, 0.82), GOLD_DARK, "tr"), ("3", (0.21, 0.42, 0.70, 0.88), CRIMSON, "tl")]),
    ],
    13: [
        ("web_23_kol_coupons.png", "ann_w13_coupons.png", [("1", (0.21, 0.16, 0.96, 0.86), CRIMSON, "tl")]),
        ("web_23b_kol_coupon_modal.png", "ann_w13b_cpn_modal.png", [("2", (0.28, 0.15, 0.72, 0.74), GOLD_DARK, "tl"), ("3", (0.28, 0.75, 0.72, 0.86), CRIMSON, "bl")]),
    ],
    14: [
        ("web_24_kol_wallet.png", "ann_w14_wallet.png", [("1", (0.21, 0.18, 0.96, 0.38), CRIMSON, "tl"), ("2", (0.50, 0.40, 0.96, 0.78), GOLD_DARK, "tl"), ("3", (0.21, 0.80, 0.96, 0.96), CRIMSON, "tl")]),
        ("web_25_kol_withdraw_modal.png", "ann_w14b_withdraw.png", [("2", (0.26, 0.16, 0.74, 0.84), GOLD_DARK, "tr")]),
    ],
    15: [
        ("web_36_shop_settings.png", "ann_w15_settings.png", [("1", (0.21, 0.15, 0.96, 0.44), CRIMSON, "tl"), ("2", (0.21, 0.46, 0.96, 0.76), GOLD_DARK, "tl"), ("3", (0.21, 0.78, 0.96, 0.92), CRIMSON, "bl")]),
    ],
    16: [
        ("web_27_shop_products.png", "ann_w16_products.png", [("1", (0.21, 0.16, 0.96, 0.86), CRIMSON, "tl")]),
        ("web_28b_shop_variant_floorprice.png", "ann_w16b_floor.png", [("2", (0.24, 0.14, 0.76, 0.86), GOLD_DARK, "tr")]),
        ("web_32_shop_price_promo.png", "ann_w16c_promo.png", [("3", (0.21, 0.16, 0.96, 0.86), CRIMSON, "tl")]),
    ],
    17: [
        ("web_29_shop_ai_matching.png", "ann_w17_ai.png", [("1", (0.21, 0.14, 0.96, 0.34), CRIMSON, "tl"), ("2", (0.21, 0.36, 0.96, 0.74), GOLD_DARK, "tl"), ("3", (0.68, 0.75, 0.94, 0.88), CRIMSON, "tr")]),
    ],
    18: [
        ("web_30_shop_chat_deals.png", "ann_w18_kol_hub.png", [("1", (0.21, 0.16, 0.55, 0.86), CRIMSON, "tl"), ("2", (0.56, 0.16, 0.96, 0.56), GOLD_DARK, "tr"), ("3", (0.56, 0.58, 0.96, 0.86), CRIMSON, "br")]),
    ],
    19: [
        ("web_31_shop_kol_coupons.png", "ann_w19_shop_cpn.png", [("1", (0.21, 0.16, 0.96, 0.48), CRIMSON, "tl"), ("2", (0.21, 0.50, 0.96, 0.86), GOLD_DARK, "tl")]),
    ],
    20: [
        ("web_33_shop_orders.png", "ann_w20_shop_orders.png", [("1", (0.21, 0.16, 0.96, 0.86), CRIMSON, "tl")]),
        ("web_34_shop_samples.png", "ann_w20b_samples.png", [("2", (0.21, 0.16, 0.96, 0.86), GOLD_DARK, "tl")]),
        ("web_35_shop_returns.png", "ann_w20c_returns.png", [("3", (0.21, 0.16, 0.96, 0.86), CRIMSON, "tr")]),
    ],
    21: [
        ("web_38_mgr_kyc_modal.png", "ann_w21_kyc_modal.png", [("1", (0.11, 0.25, 0.89, 0.76), CRIMSON, "tl"), ("2", (0.765, 0.77, 0.88, 0.85), GOLD_DARK, "tr"), ("3", (0.553, 0.77, 0.635, 0.85), CRIMSON, "bl")]),
        ("web_37_mgr_kyc_queue.png", "ann_w21b_kyc_q.png", [("1", (0.21, 0.14, 0.96, 0.86), GOLD_DARK, "tl")]),
    ],
    22: [
        ("web_39a_mgr_product_mod.png", "ann_w22_prod_mod.png", [("1", (0.21, 0.16, 0.96, 0.50), CRIMSON, "tl"), ("2", (0.21, 0.52, 0.96, 0.86), GOLD_DARK, "tl")]),
        ("web_39b_mgr_pricing_mod.png", "ann_w22b_price_mod.png", [("2", (0.21, 0.16, 0.96, 0.86), GOLD_DARK, "tr")]),
    ],
    23: [
        ("web_40_mgr_arbitration_returns.png", "ann_w23_arb_ret.png", [("1", (0.21, 0.16, 0.96, 0.86), CRIMSON, "tl")]),
        ("web_42_mgr_coupon_blocks.png", "ann_w23b_cpn_blk.png", [("2", (0.21, 0.16, 0.96, 0.86), GOLD_DARK, "tl")]),
        ("web_41_mgr_arbitration_samples.png", "ann_w23c_arb_samp.png", [("3", (0.21, 0.16, 0.96, 0.86), CRIMSON, "tr")]),
    ],
    24: [
        ("web_43_mgr_payouts.png", "ann_w24_payouts.png", [("1", (0.21, 0.14, 0.96, 0.36), CRIMSON, "tl"), ("2", (0.21, 0.38, 0.96, 0.84), GOLD_DARK, "tl"), ("3", (0.74, 0.08, 0.96, 0.16), CRIMSON, "tr")]),
    ],
    25: [
        ("web_45b_admin_stores_tab.png", "ann_w25_stores.png", [("1", (0.21, 0.16, 0.96, 0.86), CRIMSON, "tl")]),
        ("web_46_admin_vip_exceptions.png", "ann_w25b_vip.png", [("2", (0.21, 0.42, 0.96, 0.88), GOLD_DARK, "tl"), ("3", (0.21, 0.14, 0.96, 0.39), CRIMSON, "tr")]),
    ],
    26: [
        ("web_47_admin_finance.png", "ann_w26_finance.png", [("1", (0.21, 0.16, 0.96, 0.86), CRIMSON, "tl")]),
        ("web_48a_admin_fraud.png", "ann_w26b_fraud.png", [("2", (0.21, 0.16, 0.96, 0.48), GOLD_DARK, "tl"), ("3", (0.21, 0.50, 0.96, 0.86), CRIMSON, "bl")]),
        ("web_48b_admin_audit_logs.png", "ann_w26c_audit.png", [("3", (0.21, 0.16, 0.96, 0.86), CRIMSON, "tr")]),
    ],
}

# Mobile Screen Mapping (M1 .. M12 corresponding 1-to-1 with MOBILE_SCREENS in screens_english.py)
# List per screen ID so each row in 3.2 gets its exact corresponding clean Mobile UI screenshot!
MOBILE_CH3_SPEC = {
    1: [
        ("mob_01_login.png", "ann_m01_login.png", [("1", (0.05, 0.50, 0.95, 0.69), CRIMSON, "tl"), ("2", (0.05, 0.71, 0.95, 0.80), GOLD_DARK, "bl")]),
    ],
    2: [
        ("mob_14_kol_account.png", "ann_m02_account.png", [("1", (0.04, 0.08, 0.96, 0.62), CRIMSON, "tl"), ("2", (0.04, 0.63, 0.96, 0.90), GOLD_DARK, "bl")]),
        ("mob_07_cust_account.png", "ann_m02b_cust_acc.png", [("1", (0.04, 0.06, 0.96, 0.60), CRIMSON, "tl"), ("2", (0.04, 0.62, 0.96, 0.90), GOLD_DARK, "bl")]),
    ],
    3: [
        ("mob_09_kol_overview.png", "ann_m03_kol_over.png", [("1", (0.04, 0.12, 0.96, 0.58), CRIMSON, "tl"), ("2", (0.04, 0.60, 0.96, 0.88), GOLD_DARK, "bl")]),
    ],
    4: [
        ("mob_12_kol_deals.png", "ann_m04_kol_deals.png", [("1", (0.36, 0.41, 0.96, 0.64), CRIMSON, "tl"), ("2", (0.03, 0.68, 0.87, 0.87), GOLD_DARK, "bl")]),
    ],
    5: [
        ("mob_11_kol_chat.png", "ann_m05_kol_chat.png", [("1", (0.04, 0.10, 0.96, 0.22), CRIMSON, "tl"), ("2", (0.04, 0.23, 0.96, 0.42), GOLD_DARK, "bl")]),
        ("mob_12_kol_deals.png", "ann_m05b_chat_thread.png", [("1", (0.03, 0.41, 0.96, 0.96), CRIMSON, "tl")]),
    ],
    6: [
        ("mob_11b_kol_samples.png", "ann_m06_samples.png", [("1", (0.04, 0.11, 0.96, 0.40), CRIMSON, "tl"), ("2", (0.04, 0.42, 0.96, 0.72), GOLD_DARK, "bl")]),
    ],
    7: [
        ("mob_10_kol_marketing.png", "ann_m07_mkt.png", [("1", (0.04, 0.17, 0.96, 0.40), CRIMSON, "tl"), ("2", (0.04, 0.42, 0.72, 0.72), GOLD_DARK, "bl")]),
        ("mob_10b_kol_coupons.png", "ann_m07b_coupons.png", [("2", (0.04, 0.18, 0.96, 0.54), GOLD_DARK, "tl")]),
    ],
    8: [
        ("mob_02_cust_home.png", "ann_m08_cust_home.png", [("1", (0.03, 0.06, 0.97, 0.30), CRIMSON, "tl")]),
        ("mob_04_cust_product_detail.png", "ann_m08b_pdp.png", [("2", (0.03, 0.42, 0.97, 0.96), GOLD_DARK, "tl")]),
    ],
    9: [
        ("mob_04b_cust_cart.png", "ann_m09_cart.png", [("1", (0.04, 0.16, 0.96, 0.42), CRIMSON, "tl"), ("2", (0.04, 0.80, 0.96, 0.95), GOLD_DARK, "bl")]),
    ],
    10: [
        ("mob_05_cust_orders.png", "ann_m10_orders.png", [("1", (0.04, 0.14, 0.96, 0.54), CRIMSON, "tl")]),
        ("mob_06_cust_order_detail.png", "ann_m10b_orddet.png", [("2", (0.04, 0.12, 0.96, 0.88), GOLD_DARK, "tl")]),
    ],
    11: [
        ("mob_13_kol_wallet.png", "ann_m11_wallet.png", [("1", (0.04, 0.14, 0.96, 0.48), CRIMSON, "tl"), ("2", (0.04, 0.50, 0.96, 0.72), GOLD_DARK, "bl")]),
        ("mob_08_cust_wallet.png", "ann_m11b_cust_wal.png", [("1", (0.04, 0.14, 0.96, 0.58), CRIMSON, "tl")]),
    ],
    12: [
        ("mob_21_shop_catalog.png", "ann_m12_shop_cat.png", [("1", (0.04, 0.12, 0.96, 0.88), CRIMSON, "tl")]),
        ("mob_25_mgr_workspace.png", "ann_m12b_ops.png", [("2", (0.04, 0.20, 0.96, 0.88), GOLD_DARK, "tl")]),
    ],
}


def generate_all():
    os.makedirs(OUT_DIR, exist_ok=True)
    ok_w = ok_m = 0
    for wid, items in WEB_CH3_MAP.items():
        for src_name, dst_name, boxes in items:
            if annotate_image(os.path.join(WEB_SRC, src_name), os.path.join(OUT_DIR, dst_name), boxes):
                ok_w += 1
    for mid, items in MOBILE_CH3_SPEC.items():
        for src_name, dst_name, boxes in items:
            sp = os.path.join(MOB_SRC, src_name)
            if annotate_image(sp, os.path.join(OUT_DIR, dst_name), boxes):
                ok_m += 1
    print(f"Annotated Chapter III assets ready: Web={ok_w}, Mobile={ok_m} in {OUT_DIR}")


if __name__ == "__main__":
    generate_all()
