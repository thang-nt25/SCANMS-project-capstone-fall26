"""
Chapter III Builder — Software Requirement Specification (100% FPT 4488 Parity).
Enforces:
- 1. Product Overview (Narrative + 6-External-System Context Diagram + Context Description)
- 2. User Requirements (2.1 Actors, 2.2 Use Cases: Overview + 5 Role Diagrams + 90 UC Descriptions)
- 3. Functional Requirements:
  - 3.1 System Functional Overview:
    - 3.1.1 Screens Flow BY ROLE (Customer, Collaborator, Shop Manager, System Manager, System Admin)
    - 3.1.2 Screen Descriptions BY ROLE (covering Web & Mobile per role)
    - 3.1.3 Screen Authorization
    - 3.1.4 Non-Screen Functions
    - 3.1.5 Entity Relationship Diagram (5 Chen Conceptual ERDs + 5 Logical ERDs + 57-Entity Table; NO Ch III Physical ERDs!)
  - 3.2 .. 3.16 Detailed Functional Specs (4488 Exact Layout: Trigger, Description, Data Processing, Full-Width Screen Layout, Function Details — ZERO tiny 6-col thumbnail tables!)
- 4. Non-Functional Requirements & 5. Requirement Appendix
"""

import os
from template_builder import TemplateBuilder
from schema_english import parse_prisma_schema
from usecases_english import USE_CASE_DESCRIPTIONS
from app_messages_english import APP_MESSAGES
from screens_english import (
    WEB_SCREENS, MOBILE_SCREENS, NON_SCREEN_FUNCTIONS,
    get_web_screen_descriptions, get_mobile_screen_descriptions,
    get_web_screen_authorization, get_mobile_screen_authorization,
)

WEB_IMG_DIR = r'c:\HW\CAPSTONE\docs\thesis_assets\clean_web'
MOB_IMG_DIR = r'c:\HW\CAPSTONE\docs\thesis_assets\clean_mobile'

# Map Web Screen ID -> list of clean_web/*.png matched per function index
WEB_SCREEN_IMAGES = {
    1: ['web_01_marketplace.png', 'web_02_stores.png', 'web_03_search.png'],
    2: ['web_05_login.png', 'web_06_register_otp.png', 'web_05_login.png'],
    3: ['web_04_product_detail.png', 'web_04_product_detail.png', 'web_07_add_to_cart.png'],
    4: ['web_08_cart.png', 'web_08_cart.png', 'web_08_cart.png'],
    5: ['web_09_checkout_modal.png', 'web_09_checkout_modal.png', 'web_09_checkout_modal.png'],
    6: ['web_10_customer_orders.png', 'web_11_customer_order_detail.png', 'web_15_order_tracking.png'],
    7: ['web_12_customer_return_modal.png', 'web_12_customer_return_modal.png', 'web_12_customer_return_modal.png'],
    8: ['web_14_customer_upgrade_kyc.png', 'web_13_customer_wallet.png', 'web_14_customer_upgrade_kyc.png'],
    9: ['web_16_kol_dashboard.png', 'web_17a_kol_profile_kyc.png', 'web_17b_kol_social_channels.png'],
    10: ['web_19_kol_deals.png', 'web_20_kol_deal_modal.png', 'web_18_kol_chat.png'],
    11: ['web_21_kol_samples.png', 'web_21_kol_samples.png', 'web_21_kol_samples.png'],
    12: ['web_22_kol_links_qr.png', 'web_22_kol_links_qr.png', 'web_22_kol_links_qr.png'],
    13: ['web_23_kol_coupons.png', 'web_23b_kol_coupon_modal.png', 'web_23_kol_coupons.png'],
    14: ['web_24_kol_wallet.png', 'web_25_kol_withdraw_modal.png', 'web_24_kol_wallet.png'],
    15: ['web_36_shop_settings.png', 'web_26_shop_dashboard.png', 'web_36_shop_settings.png'],
    16: ['web_27_shop_products.png', 'web_28_shop_product_wizard.png', 'web_28b_shop_variant_floorprice.png'],
    17: ['web_29_shop_ai_matching.png', 'web_29_shop_ai_matching.png', 'web_30_shop_chat_deals.png'],
    18: ['web_30_shop_chat_deals.png', 'web_17c_kol_tiers.png', 'web_30_shop_chat_deals.png'],
    19: ['web_31_shop_kol_coupons.png', 'web_32_shop_price_promo.png', 'web_31_shop_kol_coupons.png'],
    20: ['web_33_shop_orders.png', 'web_34_shop_samples.png', 'web_35_shop_returns.png'],
    21: ['web_37_mgr_kyc_queue.png', 'web_38_mgr_kyc_modal.png', 'web_38_mgr_kyc_modal.png'],
    22: ['web_39a_mgr_product_mod.png', 'web_39b_mgr_pricing_mod.png', 'web_39a_mgr_product_mod.png'],
    23: ['web_40_mgr_arbitration_returns.png', 'web_41_mgr_arbitration_samples.png', 'web_42_mgr_coupon_blocks.png'],
    24: ['web_43_mgr_payouts.png', 'web_43_mgr_payouts.png', 'web_43_mgr_payouts.png'],
    25: ['web_45_admin_personnel_stores.png', 'web_45b_admin_stores_tab.png', 'web_45c_admin_staff_modal.png'],
    26: ['web_44_admin_analytics.png', 'web_46_admin_vip_exceptions.png', 'web_47_admin_finance.png'],
}

MOB_SCREEN_IMAGES = {
    1: ['mob_01_login.png', 'mob_01_login.png'],
    2: ['mob_07_cust_account.png', 'mob_14_kol_account.png'],
    3: ['mob_09_kol_overview.png', 'mob_09_kol_overview.png'],
    4: ['mob_12_kol_deals.png', 'mob_12_kol_deals.png'],
    5: ['mob_11_kol_chat.png', 'mob_06b_cust_chat.png'],
    6: ['mob_11b_kol_samples.png', 'mob_11b_kol_samples.png'],
    7: ['mob_10_kol_marketing.png', 'mob_10b_kol_coupons.png'],
    8: ['mob_02_cust_home.png', 'mob_03_cust_catalog.png'],
    9: ['mob_04_cust_product_detail.png', 'mob_04b_cust_cart.png'],
    10: ['mob_05_cust_orders.png', 'mob_06_cust_order_detail.png'],
    11: ['mob_08_cust_wallet.png', 'mob_13_kol_wallet.png'],
    12: ['mob_20_shop_overview.png', 'mob_25_mgr_workspace.png'],
}

# Supplementary unreferenced Web & Mobile captures anchored on matching domain specs
EXTRA_SCREEN_CAPTIONS = {
    'W26_AUDIT': [('web_48a_admin_fraud.png', 'AI Fraud Sentinel Telemetry Screen'),
                  ('web_48b_admin_audit_logs.png', 'Immutable System AuditLog Explorer')],
    'M09_ADDR': [('mob_08c_cust_addresses.png', 'Mobile Shipping Address Book Screen')],
    'M12_SHOP': [('mob_21_shop_catalog.png', 'Mobile Shop Manager Catalog Screen'),
                 ('mob_22_shop_orders.png', 'Mobile Shop Manager Orders Screen'),
                 ('mob_26_admin_workspace.png', 'Mobile System Admin Governance Workspace')],
}

# Role Mapping helpers
def _roles_from_auth(auth_flags):
    names = ['Customer', 'Collaborator', 'Shop Manager', 'System Manager', 'System Admin']
    active = [n for flag, n in zip(auth_flags, names) if flag == 'X']
    return ', '.join(active) if active else 'Authenticated User'


# 15 Semantic Functional Requirement Groups matching 4488 Section 3.2..3.16
# Tuple: (heading_title, [(platform 'W'|'M', screen_id), ...])
FUNCTIONAL_GROUPS = [
    ('3.2 Authentication, Registration & Account Security', [('W', 2), ('M', 1), ('M', 2)]),
    ('3.3 Storefront Catalog, Brand Divisions & Product Discovery', [('W', 1), ('W', 3), ('M', 8)]),
    ('3.4 Shopping Cart, KOL Coupons & Authenticated PayOS Checkout', [('W', 4), ('W', 5), ('M', 9)]),
    ('3.5 Order Tracking, 14-Day Return Claims & Customer Wallet', [('W', 6), ('W', 7), ('W', 8), ('M', 10)]),
    ('3.6 Collaborator Overview, eKYC & Tier Progression', [('W', 9), ('M', 3)]),
    ('3.7 Exclusive Deal Negotiation & Socket.IO Realtime Chat', [('W', 10), ('M', 4), ('M', 5)]),
    ('3.8 Zero-VND Evaluation Samples & 14-Day Video SLA', [('W', 11), ('M', 6)]),
    ('3.9 Signed Smart Links, Dynamic QR & KOL Vanity Coupons', [('W', 12), ('W', 13), ('M', 7)]),
    ('3.10 Segregated 4-Basket Collaborator Wallet & Payouts', [('W', 14), ('M', 11)]),
    ('3.11 Corporate Store Settings & Two-Tier SKU Catalog', [('W', 15), ('W', 16)]),
    ('3.12 4-Axis AI KOC Matchmaking, Shop KOL Hub & Promotions', [('W', 17), ('W', 18), ('W', 19)]),
    ('3.13 Store GHN Fulfillment, Sample Dispatch & Return Review', [('W', 20), ('M', 12)]),
    ('3.14 System Manager eKYC Audit & Catalog Moderation', [('W', 21), ('W', 22)]),
    ('3.15 Return Dispute Arbitration, Coupon Suspension & Daily 10% PIT Payouts', [('W', 23), ('W', 24)]),
    ('3.16 System Admin Stores, Staff, VIP >16% Escalations & Fraud Audit', [('W', 25), ('W', 26)]),
]


def _emit_4488_function(tb, heading_num, fn_name, fn_desc, trigger_txt, ui_target,
                        actors, platform_label, route_info, img_path, extra_imgs=None):
    tb.add_heading_4(f'{heading_num} {fn_name}')
    tb.add_bullet(trigger_txt, bold_prefix='Function Trigger:', level=0)

    tb.add_bullet('', bold_prefix='Function Description:', level=0)
    tb.add_bullet(actors, bold_prefix='Actors:', level=1)
    tb.add_bullet(fn_desc, bold_prefix='Purpose:', level=1)
    tb.add_bullet(f'{platform_label} UI — {ui_target} ({route_info})', bold_prefix='Interface:', level=1)

    is_input = any(k in fn_name.lower() for k in ('create', 'edit', 'submit', 'propose', 'update', 'approve', 'add', 'withdraw', 'request', 'assign', 'provision', 'escalate', 'arbitrate', 'confirm', 'checkout', 'sign in', 'register'))
    tb.add_bullet('', bold_prefix='Data Processing:', level=0)
    if is_input:
        tb.add_bullet(f'Captures validated payload from {ui_target} and dispatches authenticated REST / WebSocket request to the NestJS module controller.', bold_prefix='Receive Data Input:', level=1)
        tb.add_bullet('Enforces JWT RBAC guards, DTO/Zod validation constraints, FloorPrice/MAP invariant checks, and Maker-Checker business rules.', bold_prefix='Data Computation:', level=1)
        tb.add_bullet('Persists mutated domain records into PostgreSQL via Prisma ACID transactions and writes immutable AuditLog / FinancialLedger entries.', bold_prefix='Data Storage:', level=1)
    else:
        tb.add_bullet(f'Queries role-scoped PostgreSQL domain tables (via Prisma 7.10) and Redis cache layer upon entering {ui_target}.', bold_prefix='Data Collect:', level=1)
        tb.add_bullet('Filters records by authenticated JWT principal (storeId / collaboratorId / customerId), applies pagination, and aggregates live metrics.', bold_prefix='Data Computation:', level=1)
        tb.add_bullet(f'Binds server response DTOs to the {platform_label} components ({ui_target}) with tabular numerals and real-time status badges.', bold_prefix='Data Binding:', level=1)

    tb.add_bullet('', bold_prefix='Screen Layout:', level=0)
    width = 5.85 if platform_label == 'Web Application' else 2.25
    if img_path and os.path.exists(img_path):
        tb.add_figure(img_path, f'{fn_name} — {platform_label} Screen Layout', width_inches=width)
    if extra_imgs:
        for ep, ecap in extra_imgs:
            if os.path.exists(ep):
                ew = 5.85 if platform_label == 'Web Application' else 2.25
                tb.add_figure(ep, ecap, width_inches=ew)

    trig_clean = (trigger_txt or "triggered").rstrip('. ')
    trig_lower = trig_clean[0].lower() + trig_clean[1:] if trig_clean else "triggered"
    desc_clean = (fn_desc or "").rstrip('. ')
    desc_lower = desc_clean[0].lower() + desc_clean[1:] if desc_clean else "executes the requested workflow"
    tb.add_bullet(
        f'When {trig_lower} via {ui_target}, SCANMS validates permissions for {actors}, {desc_lower}, and synchronizes persistent state across active Web and Mobile clients.',
        bold_prefix='Function Details:', level=0
    )


def build_chapter3(tb: TemplateBuilder):
    tb.add_page_break()
    tb.add_heading_1("III. Software Requirement Specification")

    # 1. PRODUCT OVERVIEW (4488 Parity)
    tb.add_heading_2("1. Product Overview")
    tb.add_paragraph(
        "The Sales Collaborator and Affiliate Network Management System (SCANMS — FA26SE032) is an enterprise multi-store affiliate operations, "
        "commission accounting, and partner lifecycle governance platform engineered for a corporation operating four vertically locked in-house brand stores: "
        "Sora Skincare & Cosmetics, Aura Activewear & Apparel, GreenBio Health & Nutrition, and Lumière Smart Living."
    )
    tb.add_paragraph(
        "SCANMS replaces fragmented spreadsheet tracking and risky manual transfers with an auditable single-source architecture: corporate stores and "
        "internal Shop Managers are provisioned exclusively by System Admin, while external KOL/KOC Collaborators undergo Maker-Checker eKYC onboarding, "
        "discover products via 4-axis ONNX AI matchmaking, negotiate bilateral Exclusive Deals (<=16% Shop / >16%–25% Admin ceiling) over Socket.IO chat, "
        "borrow 0 VND samples governed by a 14-day video SLA, and attribute authenticated buyer orders through cryptographically signed Smart Links (/r/:shortCode) "
        "and store-wide KOL Exclusive Vanity Coupons."
    )
    tb.add_paragraph(
        "Figure below presents the SCANMS System Context Diagram (Level 0 DFD), illustrating bi-directional data exchanges between the five authenticated "
        "user roles and six external service providers."
    )
    ctx_path = r'c:\HW\CAPSTONE\docs\architecture\SCANMS_CONTEXT_DIAGRAM.png'
    if os.path.exists(ctx_path):
        tb.add_figure(ctx_path, "SCANMS System Context Diagram", 6.15)

    tb.add_subheading_label("Context Diagram Description")
    tb.add_bullet("Coordinates store creation, internal staff provisioning, escalation review for >16%–25% Exclusive Deals and >10%–20% KOL coupons, tier/FR-09 rule setup, executive financial ledger auditing, and AI Fraud Sentinel oversight.", bold_prefix="System Admin:", level=0)
    tb.add_bullet("Performs Maker-Checker eKYC dossier verification, drafts/price-promotion moderation, active coupon suspension adjudication, 14-day return dispute arbitration, and daily 10% PIT withdrawal approvals.", bold_prefix="System Manager:", level=0)
    tb.add_bullet("Manages corporate in-house store catalogs using two-tier variants and mandatory floorPrice guards, reviews <=16% Deals and <=10% KOL coupons, manages AI KOC matchmaking, approves 0 VND samples, and dispatches GHN parcels.", bold_prefix="Shop Manager:", level=0)
    tb.add_bullet("Submits eKYC and social proofs, negotiates Exclusive Deals via realtime Socket.IO chat, manages 14-day sample video SLAs, issues Smart Links/QR/vanity coupons, tracks 4 segregated wallet baskets, and submits row-locked withdrawals (>= 200,000 VND).", bold_prefix="Collaborator (KOL/KOC):", level=0)
    tb.add_bullet("Browses curated corporate brand catalogs, applies exclusive KOL vanity coupons, completes authenticated checkout via PayOS VietQR or COD, tracks live GHN delivery milestones, and submits 14-day return or 1-to-1 exchange requests.", bold_prefix="Customer:", level=0)
    tb.add_bullet("PayOS / VietQR processes checkout links and webhooks; GHN Express API v2 quotes logistics fees, books multi-warehouse waybills, and pushes delivery webhooks; BIDV / Napas 24/7 executes 90% net disbursements; SMTP delivers 6-digit OTPs; Cloudinary stores media assets; Google OAuth 2.0 federates sign-in.", bold_prefix="External Systems:", level=0)

    # 2. USER REQUIREMENTS
    tb.add_heading_2("2. User Requirements")
    tb.add_heading_3("2.1 Actors")
    actors_rows = [
        ("Guest (Visitor)", "Unauthenticated Visitor", "Browses corporate brand stores, searches/filters 2-tier SKUs, inspects store warranty/return policies, signs in via Google OAuth, or registers via Email OTP (no direct guest purchase)."),
        ("Customer", "Authenticated Buyer", "Purchases across corporate stores via KOL Smart Links or coupons, pays via PayOS/COD, tracks GHN delivery, submits 14-day return/exchange claims, or applies for KOL eKYC upgrade."),
        ("Collaborator", "External Verified KOL / KOC Partner", "Completes eKYC (starts Bronze +0% = 10%), negotiates deals in Socket.IO chat, fulfills 14D sample SLA, generates /r/ links & coupons, withdraws >= 200k."),
        ("Shop Manager", "Appointed Corporate Store Lead", "Maintains category-locked 2-tier products and floorPrice, runs AI matchmaking, reviews <=16% Deals and <=10% coupons, dispatches samples/orders via GHN."),
        ("System Manager", "Operations & Compliance Specialist", "Adjudicates KOL eKYC Maker-Checker dossiers, moderates SKUs/promotions, resolves 14-day return disputes (1-1 exchange vs refund clawback), and executes 10% PIT payouts."),
        ("System Admin", "Executive / Administrator", "Provisions 4 in-house stores and internal staff accounts; approves >16%–25% Exclusive Deals and >10%–20% KOL coupons; configures tiers/FR-09 rules; audits ledger & fraud."),
        ("PayOS / VietQR", "External Payment Gateway", "Issues EMVCo VietQR checkout codes and sends HMAC-signed PAID payment confirmation webhooks."),
        ("GHN Express API", "External Logistics Carrier", "Provides district/ward shipping quotes, waybill creation from 4 satellite warehouses, and delivery status webhook callbacks."),
        ("BIDV / Napas 24/7", "External Banking Adapter", "Executes idempotent interbank disbursements (90% net after 10% PIT) and inquiry verification in sandbox mode."),
        ("SMTP / Cloudinary / OAuth", "External Auth & Media Services", "Delivers 6-digit security/registration OTPs, stores verified eKYC/chat/unboxing media, and supports Google OAuth."),
    ]
    tb.add_table(["Actor", "Category", "Primary Responsibilities"], actors_rows, [1.4, 1.5, 3.3], font_size=9)

    tb.add_heading_3("2.2 Use Cases")
    tb.add_heading_4("2.2.1 Diagram(s)")
    tb.add_paragraph(
        "The unified Master Enterprise Use Case Diagram consolidates all external system actors, the Authenticated User "
        "generalization bus, cross-actor shared use cases, and essential «include» / «extend» relations within a single "
        "clean system boundary focused on the core Post-Review-2 SCANMS defense workflows (UC-01 through UC-54)."
    )
    master_uc_path = r'c:\HW\CAPSTONE\docs\diagrams\SCANMS_MASTER_ENTERPRISE_USE_CASE.png'
    if os.path.exists(master_uc_path):
        tb.add_figure(master_uc_path, "SCANMS Master Enterprise Use Case Diagram (All Actors & Use Cases)", width_inches=6.50, max_height_inches=8.35)

    tb.add_heading_4("2.2.2 Descriptions")
    tb.add_paragraph(f"All {len(USE_CASE_DESCRIPTIONS)} core system use cases (UC-01 through UC-54) are specified in full below:")
    tb.add_table(
        ["UC ID", "Use Case Name", "Primary Actor", "Description"],
        USE_CASE_DESCRIPTIONS, [0.65, 1.85, 1.15, 2.55], font_size=8.5
    )

    # 3. FUNCTIONAL REQUIREMENTS
    tb.add_heading_2("3. Functional Requirements")
    tb.add_heading_3("3.1 System Functional Overview")

    # 3.1.1 Role-Based Screen Flows (4488 Parity + Prompt 9 Requirement!)
    tb.add_heading_4("3.1.1 Screens Flow")
    role_flows = [
        ("3.1.1.1 Customer Screens", r'c:\HW\CAPSTONE\docs\diagrams\SCANMS_FLOW_01_CUSTOMER.png', "Customer Role Screen Flow Diagram (Web & Mobile Companion)"),
        ("3.1.1.2 Collaborator Screens", r'c:\HW\CAPSTONE\docs\diagrams\SCANMS_FLOW_02_COLLABORATOR.png', "Collaborator Role Screen Flow Diagram (Web & Mobile Studio)"),
        ("3.1.1.3 Shop Manager Screens", r'c:\HW\CAPSTONE\docs\diagrams\SCANMS_FLOW_03_SHOP_MANAGER.png', "Shop Manager Role Screen Flow Diagram (In-House Store Desk & Mobile)"),
        ("3.1.1.4 System Manager Screens", r'c:\HW\CAPSTONE\docs\diagrams\SCANMS_FLOW_04_SYSTEM_MANAGER.png', "System Manager Role Screen Flow Diagram (Compliance & Payout Audit)"),
        ("3.1.1.5 System Admin Screens", r'c:\HW\CAPSTONE\docs\diagrams\SCANMS_FLOW_05_SYSTEM_ADMIN.png', "System Admin Role Screen Flow Diagram (Stores, Escalations & Ledger)"),
    ]
    for h5_title, fpath, fcap in role_flows:
        tb.add_heading_5(h5_title)
        if os.path.exists(fpath):
            tb.add_figure(fpath, fcap, 6.15)

    # 3.1.2 Role-Based Screen Descriptions
    tb.add_heading_4("3.1.2 Screen Descriptions")
    web_descs = get_web_screen_descriptions()
    mob_descs = get_mobile_screen_descriptions()
    role_screen_buckets = [
        ("3.1.2.1 Customer Screens", [1, 2, 3, 4, 5, 6, 7, 8], [1, 2, 8, 9, 10]),
        ("3.1.2.2 Collaborator Screens", [9, 10, 11, 12, 13, 14], [3, 4, 5, 6, 7, 11]),
        ("3.1.2.3 Shop Manager Screens", [15, 16, 17, 18, 19, 20], [12]),
        ("3.1.2.4 System Manager Screens", [21, 22, 23, 24], []),
        ("3.1.2.5 System Admin Screens", [25, 26], []),
    ]
    web_by_id = {s['id']: s for s in WEB_SCREENS}
    mob_by_id = {s['id']: s for s in MOBILE_SCREENS}
    for h5_title, w_ids, m_ids in role_screen_buckets:
        tb.add_heading_5(h5_title)
        rows = []
        for wid in w_ids:
            s = web_by_id[wid]
            rows.append((f"Web S{wid:02d}", s['name'], s['route'], s['feature'], s['desc']))
        for mid in m_ids:
            ms = mob_by_id[mid]
            rows.append((f"Mobile M{mid:02d}", ms['name'], ms['component'], ms['feature'], ms['desc']))
        tb.add_table(["Screen ID", "Screen Name", "Web Route / Mobile Module", "FR Ref", "Description"], rows, [0.75, 1.45, 1.4, 0.72, 1.88], font_size=8.5)

    # 3.1.3 Screen Authorization
    tb.add_heading_4("3.1.3 Screen Authorization")
    tb.add_paragraph("Screen-level RBAC matrix across all 5 standardized UserRole principals (Customer, Collaborator, Shop Manager, System Manager, System Admin):")
    tb.add_subheading_label("Web Application Screen Authorization (26 Route Groups)")
    tb.add_table(["Screen Name", "Customer", "Collaborator", "Shop Mgr", "System Mgr", "Sys Admin"], get_web_screen_authorization(), [2.85, 0.65, 0.72, 0.65, 0.68, 0.65], font_size=8.5)
    tb.add_subheading_label("Mobile Companion App Screen Authorization (12 Screen Groups)")
    tb.add_table(["Mobile Feature Screen", "Customer", "Collaborator", "Shop Mgr", "System Mgr", "Sys Admin"], get_mobile_screen_authorization(), [2.85, 0.65, 0.72, 0.65, 0.68, 0.65], font_size=8.5)

    # 3.1.4 Non-Screen Functions
    tb.add_heading_4("3.1.4 Non-Screen Functions")
    nsf_rows = [(f"NSF-{item['id']:02d}", item['feature'], item['name'], item['desc']) for item in NON_SCREEN_FUNCTIONS]
    tb.add_table(["ID", "FR Ref", "Background Job / Engine", "Automated Logic & Invariants"], nsf_rows, [0.65, 0.85, 1.85, 2.85], font_size=8.8)

    # 3.1.5 Entity Relationship Diagram (Conceptual -> Logical -> Entities Description, ZERO Physical ERDs here!)
    tb.add_heading_4("3.1.5 Entity Relationship Diagram")
    tb.add_subheading_label("Conceptual Data Model")
    tb.add_paragraph(
        "The master Conceptual Entity Relationship Diagram presents all 57 active SCANMS corporate entities and their "
        "high-level business associations within a single enterprise view:"
    )
    conc_path = r'c:\HW\CAPSTONE\docs\diagrams\SCANMS_CONCEPTUAL_ERD_MASTER.png'
    if os.path.exists(conc_path):
        tb.add_figure(conc_path, "Conceptual Entity Relationship Diagram (Master — 57 Active Entities)", width_inches=6.20, max_height_inches=8.35)

    tb.add_subheading_label("Logical Data Model")
    tb.add_paragraph(
        "The master Logical Entity Relationship Diagram expands all 57 normalized entities and their full "
        "attributes (PK, FK, UNIQUE constraints, SQL types, and Crow's Foot cardinalities) organized organically around core domain hubs:"
    )
    log_path = r'c:\HW\CAPSTONE\docs\diagrams\SCANMS_LOGICAL_ERD_MASTER.png'
    if os.path.exists(log_path):
        tb.add_figure(log_path, "Logical Entity Relationship Diagram (Master — 57 Entities & Attributes)", width_inches=6.20, max_height_inches=8.35)
    from logical_erd_builder import LOGICAL_SUB_DOMAINS
    for idx, (fname, title, _sc) in enumerate(LOGICAL_SUB_DOMAINS, 1):
        sub_p = os.path.join(r'c:\HW\CAPSTONE\docs\diagrams', fname)
        if os.path.exists(sub_p):
            tb.add_figure(sub_p, f"Logical Entity Relationship Diagram — {title}", width_inches=6.20, max_height_inches=8.35)

    tb.add_subheading_label("Entities Description")
    tables, _, _ = parse_prisma_schema()
    ent_rows = [(f"{i+1:02d}", t['name'], t['table_name'], str(len(t['fields'])), t['description']) for i, t in enumerate(tables)]
    tb.add_table(["#", "Domain Entity", "SQL Table Name", "Cols", "Business Responsibility"], ent_rows, [0.4, 1.45, 1.55, 0.45, 2.35], font_size=8.5)

    # 3.2 .. 3.16 DETAILED FUNCTIONAL SPECS (4488 Exact Format + Large Web & Mobile Screen Layouts)
    web_idx = {s['id']: s for s in WEB_SCREENS}
    mob_idx = {s['id']: s for s in MOBILE_SCREENS}
    for grp_heading, items in FUNCTIONAL_GROUPS:
        tb.add_heading_3(grp_heading)
        sec_prefix = grp_heading.split()[0]
        fn_seq = 0
        for plat, sid in items:
            if plat == 'W':
                sc = web_idx[sid]
                imgs = WEB_SCREEN_IMAGES.get(sid, [])
                actors = _roles_from_auth(sc['auth'])
                for fi, (fn_name, fn_desc, fn_trig, fn_ui) in enumerate(sc['functions']):
                    fn_seq += 1
                    img_file = os.path.join(WEB_IMG_DIR, imgs[fi]) if fi < len(imgs) else None
                    extra = None
                    if sid == 26 and fi == 2:
                        extra = [(os.path.join(WEB_IMG_DIR, f), c) for f, c in EXTRA_SCREEN_CAPTIONS['W26_AUDIT']]
                    _emit_4488_function(
                        tb, f"{sec_prefix}.{fn_seq}", fn_name, fn_desc, fn_trig, fn_ui,
                        actors, "Web Application", sc['route'], img_file, extra
                    )
            else:
                ms = mob_idx[sid]
                imgs = MOB_SCREEN_IMAGES.get(sid, [])
                actors = _roles_from_auth(ms['auth'])
                for fi, (fn_name, fn_desc, fn_trig, fn_ui) in enumerate(ms['functions']):
                    fn_seq += 1
                    img_file = os.path.join(MOB_IMG_DIR, imgs[fi]) if fi < len(imgs) else None
                    extra = None
                    if sid == 9 and fi == 1:
                        extra = [(os.path.join(MOB_IMG_DIR, f), c) for f, c in EXTRA_SCREEN_CAPTIONS['M09_ADDR']]
                    elif sid == 12 and fi == 1:
                        extra = [(os.path.join(MOB_IMG_DIR, f), c) for f, c in EXTRA_SCREEN_CAPTIONS['M12_SHOP']]
                    _emit_4488_function(
                        tb, f"{sec_prefix}.{fn_seq}", fn_name, fn_desc, fn_trig, fn_ui,
                        actors, "Mobile Application", ms['component'], img_file, extra
                    )

    # 4. NON-FUNCTIONAL REQUIREMENTS
    tb.add_heading_2("4. Non-Functional Requirements")
    tb.add_heading_3("4.1 External Interfaces")
    tb.add_heading_4("4.1.1 User Interface")
    tb.add_bullet("Unified Warm Sand & Brand Gold visual identity (#FAF8F5 canvas, #F3EFE6 surface, #C59B58 primary actions, #1A1612 ink) across Web and Mobile.", level=0)
    tb.add_bullet("Strict Vietnamese locale currency formatting with tabular monospace alignment (tabular-nums) for all financial wallets, MAP floors, and 10% PIT breakdowns.", level=0)
    tb.add_bullet("WCAG AA foreground contrast compliance and responsive breakpoint grids (1440px desktop, 375px mobile web, and iOS/Android Expo SafeAreaView).", level=0)

    tb.add_heading_4("4.1.2 Communications Interfaces")
    tb.add_table(
        ["External System", "Protocol & Format", "Core Integration Contract"],
        [
            ("PayOS / VietQR", "HTTPS REST + HMAC Webhook", "Creates EMVCo QR checkout links & top-ups; reconciles PAID callbacks idempotently."),
            ("GHN Express API v2", "HTTPS REST + Webhook", "Quotes province/district/ward fees, creates 4-warehouse waybills, syncs DELIVERED states."),
            ("BIDV / Napas 24/7", "HTTPS Adapter (Sandbox)", "Prepares and executes 90% net bank disbursement batches with receipt inquiry."),
            ("Socket.IO (/chat)", "WebSocket / WSS", "Authenticated JWT handshake for real-time Deal/Coupon interactive cards and attachments."),
            ("Email SMTP / OAuth2", "SMTPS / OAuth2 JWT", "Sends 5-minute 6-digit registration/reset OTPs (max 5 attempts) and Google sign-in."),
        ],
        [1.55, 1.5, 3.15], font_size=9
    )

    tb.add_heading_3("4.2 Quality Attributes")
    tb.add_heading_4("4.2.1 Usability")
    tb.add_bullet("Consistent role navigation shell (Sidebar on Web; 4–5 Role Tabs on Expo Mobile via GET /api/mobile/bootstrap).", level=0)
    tb.add_heading_4("4.2.2 Reliability")
    tb.add_bullet("ACID PostgreSQL transactions (Serializable / SELECT ... FOR UPDATE row locks) guarantee zero double withdrawals and atomic return clawbacks.", level=0)
    tb.add_bullet("Dual-layer cache resilience on /r/:shortCode combines Redis primary lookup with in-memory LRU fallback.", level=0)
    tb.add_heading_4("4.2.3 Performance")
    tb.add_bullet("Smart Link 302 resolution targets < 100ms p95; in-process @huggingface/transformers 4-axis AI matching ranks KOCs in < 500ms without external LLM latency.", level=0)

    # 5. REQUIREMENT APPENDIX
    tb.add_heading_2("5. Requirement Appendix")
    tb.add_heading_3("5.1 Business Rules")
    br_rows = [
        ("BR-01", "Corporate In-House Model", "All 4 stores (Sora, Aura, GreenBio, Lumière) and SHOP_MANAGER accounts are created exclusively by SYSTEM_ADMIN."),
        ("BR-02", "No Self-Reg Shop Manager", "Public /register payloads specifying SHOP_MANAGER are coerced or rejected; external partners onboard only via COLLABORATOR eKYC."),
        ("BR-03", "Locked Store Categories", "Products must match the store's immutable primaryCategory with unique valid 13-digit EAN-13 barcodes."),
        ("BR-04", "Mandatory FloorPrice Guard", "Selling prices, promotions (proposedPrice >= floorPrice), and coupon discounts cannot violate variant floorPrice."),
        ("BR-05", "Exclusive Deal Non-Stacking", "Deal rates (<=16% Shop, >16%–25% Admin, max ceiling 25%) replace standard rates and never stack with tier percentages."),
        ("BR-06", "Two-Stage Escrow Payout", "Stage 1 releases (10% + Tier%) after 14 clean post-delivery days; Stage 2 unlocks (Deal% - (10% + Tier%)) only when KPI targetOrders is met."),
        ("BR-07", "One Coupon / KOL / Store", "Collaborators may hold at most 1 active or pending store-wide vanity coupon per store (<=10% Shop / >10%–20% Admin)."),
        ("BR-08", "Anti-Self-Referral Guard", "Orders where customerId == attributedCollaboratorId or matching Phone/Bank/IP signals strip commission to 0 VND and log Fraud."),
        ("BR-09", "Dual-Path 14D Returns", "1-to-1 Exchange preserves 100% KOL commission & KPI; Approved Refund within 14 days executes atomic Clawback to 0 VND."),
        ("BR-10", "14-Day Sample Video SLA", "0 VND samples grant 14 days post-delivery to submit public review URL; overdue defaults lock subsequent borrowing."),
        ("BR-11", "Row-Locked 10% PIT Payout", "Minimum withdrawal is 200,000 VND under SELECT ... FOR UPDATE; flat 10% PIT is withheld at source (90% net paid)."),
    ]
    tb.add_table(["Rule ID", "Business Rule", "Enforced System Constraint"], br_rows, [0.7, 1.8, 3.7], font_size=8.8)

    tb.add_heading_3("5.2 Common Requirements")
    tb.add_bullet("UTC ISO 8601 persistence across PostgreSQL timestamps with Asia/Ho_Chi_Minh (UTC+7) month boundaries for Tiers and FR-09 calculations.", level=0)
    tb.add_bullet("Append-only AuditLog and FinancialLedger immutability (zero destructive deletes on posted accounting rows).", level=0)

    tb.add_heading_3("5.3 Application Messages List")
    tb.add_table(
        ["#", "Message Code", "Type", "Context / Module", "Message Content"],
        APP_MESSAGES,
        [0.4, 1.15, 0.75, 1.15, 2.75], font_size=8.5
    )
