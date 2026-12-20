"""
Chapter VI: Release Package & User Guides — 100% Aligned with FPT University Report 7 Templates (4488 & 8572).
- 1. Deliverable Package: Exact 3-col table ['No.', 'Deliverable Item', 'Description'].
- 2.1 System Requirements: 2.1.1 Web & Server Requirements, 2.1.2 Mobile Application Requirements.
- 2.2 Installation Instructions: 2.2.1..2.2.4 clean local/staging setup instructions (NO 2.3 Seeded Accounts dump!).
- 3. User Manual: 3.1 Overview (prose + 5 role bullets, NO WF-01..05 table!) + 3.2..3.7 step-by-step instructions paired directly with exact 21 clean screenshots (Figure 61..81 matching Chapter III 3.2 & 3.3 1-to-1 — NO UI Controls tables, NO '(WF-01..05)' headings!).
"""

import os
import shutil
from template_builder import TemplateBuilder

WEB_DIR = r'c:\HW\CAPSTONE\docs\thesis_assets\clean_web'
MOB_DIR = r'c:\HW\CAPSTONE\docs\thesis_assets\clean_mobile'
SETUP_DIR = r'c:\HW\CAPSTONE\docs\thesis_assets\clean_setup'


def wimg(fname):
    return os.path.join(WEB_DIR, fname)


def mobimg(fname):
    return os.path.join(MOB_DIR, fname)


def simg(fname):
    return os.path.join(SETUP_DIR, fname)


def build_chapter6_and_7(tb: TemplateBuilder):
    print("Building Chapter VI: Release Package & User Guides...")
    tb.add_page_break()
    tb.add_heading_1("VI. Release Package & User Guides")

    # ------------------------------------------------------------------
    # 1. Deliverable Package (Exact 3-Column Format matching 8572 & 4488)
    # ------------------------------------------------------------------
    tb.add_heading_2("1. Deliverable Package")
    tb.add_paragraph(
        "The final release package of the Sales Collaborator and Affiliate Network Management System (SCANMS — "
        "FA26SE032) includes all source code repositories, database schemas and seed scripts, deployment manifests, "
        "automated test suites, and official project documentation:"
    )
    deliv_rows = [
        ["1", "Backend Server Source Code (backend/)", "NestJS 11.0.1 modular monolith (27 domain modules, 40 REST controllers, 417 active endpoints, Socket.IO 4.8, @nestjs/schedule, and in-process HuggingFace ONNX matchmaking)."],
        ["2", "Web Application Source Code (frontend/)", "React 19.2.7 + Vite 8.1.0 + Tailwind CSS 4.3.3 single-page application (88 pages across five user roles in Warm Sand & Gold branding)."],
        ["3", "Mobile Application Source Code & APK (Mobile/)", "React Native 0.88.1 + Expo SDK 58 unified five-role mobile companion application (46 active feature screen components out of 47 *Screen.tsx modules) and installable Android APK package."],
        ["4", "Database Schema, Migrations & Seed Scripts (backend/prisma/)", "Prisma 7.10 PostgreSQL schema (57 operational tables, 32 enums), SQL migration history, and deterministic seed scripts (seed.ts)."],
        ["5", "Containerized Deployment Configuration (deploy/)", "Docker Compose manifests, Caddy 2 HTTPS reverse-proxy configuration, and Nginx SPA production routing configs."],
        ["6", "Software Testing Workbooks (Report 5)", "FA26SE032_Report5_UnitTest.xlsx (24 functions / 99 UTCs) and FA26SE032_Report5_TestReport.xlsx (12 modules / 154 System Test Cases) plus 510 automated repo test specification files."],
        ["7", "Final Project Report (Report 7)", "FA26SE032_HCM_GFA26SE032_Report7_Final_Project_Report.docx and exported PDF specification."],
    ]
    tb.add_table(["No.", "Deliverable Item", "Description"], deliv_rows, [0.45, 2.15, 3.60], font_size=8.8)

    # ------------------------------------------------------------------
    # 2. Installation Guides
    # ------------------------------------------------------------------
    tb.add_heading_2("2. Installation Guides")
    tb.add_heading_3("2.1 System Requirements")

    tb.add_heading_4("2.1.1 Web & Server Requirements")
    tb.add_table(
        ["Component", "Minimum Requirement", "Recommended Specification"],
        [
            ["Host Operating System", "Ubuntu 22.04 LTS / Windows 11 (x64)", "Ubuntu 24.04 LTS (Docker Engine 26+)"],
            ["CPU & Memory", "2 vCPU, 4 GB RAM, 20 GB SSD", "4 vCPU, 8 GB RAM, 40 GB NVMe SSD"],
            ["Runtime & Toolchain", "Node.js v20 LTS, npm v10+, TypeScript 5.7", "Node.js v22 LTS, npm v10.9+, Prisma CLI 7.10"],
            ["Relational Database", "PostgreSQL 15+ (or Supabase Managed DB)", "PostgreSQL 16/18 with connection pooling"],
            ["Cache & Queue Broker", "Redis 7.0 Alpine (optional LRU fallback)", "Redis 7.2 Alpine with persistent AOF"],
            ["Reverse Proxy & SSL", "Caddy 2 / Nginx 1.24 HTTP(S)", "Caddy 2 automatic Let's Encrypt TLS 1.3"],
            ["Supported Web Browsers", "Chrome 115+, Edge 115+, Firefox 115+, Safari 16+", "Chrome 125+ / Edge 125+ / Safari 17+ (1280x800+)"],
        ],
        [1.55, 2.25, 2.40],
        font_size=8.6
    )

    tb.add_heading_4("2.1.2 Mobile Application Requirements")
    tb.add_table(
        ["Component", "Minimum Requirement", "Recommended Specification"],
        [
            ["Android Runtime", "Android 10.0 (API Level 29), 2 GB RAM", "Android 13–15 (API 33+), 4+ GB RAM"],
            ["iOS Runtime", "iOS 15.0 via Expo Development Build", "iOS 17.0+ via TestFlight / App Store build"],
            ["Device Permissions", "HTTPS Network, Camera & Media Picker (eKYC/Return)", "Camera, Gallery & SecureStore Hardware Keystore"],
            ["Local Development Emulator", "Android Studio AVD API 33+ & Expo SDK 58", "Pixel / Resizable AVD API 34+, Metro Bundler :8081"],
        ],
        [1.55, 2.25, 2.40],
        font_size=8.6
    )

    tb.add_heading_3("2.2 Installation Instructions")

    tb.add_heading_4("2.2.1 Infrastructure Prerequisites (Docker Compose)")
    tb.add_paragraph("Clone the project monorepo and start the local PostgreSQL and Redis containers:")
    tb.add_code_block(
        "git clone https://github.com/thang-nt25/SCANMS-project-capstone-fall26.git\n"
        "cd SCANMS-project-capstone-fall26\n"
        "docker compose up -d postgres-db redis"
    )
    if os.path.exists(simg("setup_01_docker_postgres_redis.png")):
        tb.add_figure(simg("setup_01_docker_postgres_redis.png"), "PostgreSQL & Redis Service Initialization in Local / Containerized Environment", 5.8)

    tb.add_heading_4("2.2.2 Backend API & Database Setup")
    tb.add_paragraph("Install backend dependencies, configure backend/.env, apply Prisma migrations, seed initial data, and start the NestJS server:")
    tb.add_code_block(
        "cd backend\n"
        "npm install\n"
        "cp .env.example .env   # Configure DATABASE_URL, REDIS_HOST, JWT_SECRET, GHN, PAYOS & CLOUDINARY keys\n"
        "npx prisma generate\n"
        "npx prisma migrate deploy\n"
        "npm run seed\n"
        "npm run start:dev"
    )
    tb.add_paragraph("Once started, the REST API listens on http://localhost:3000/api and interactive OpenAPI documentation is available at http://localhost:3000/api/docs.")
    if os.path.exists(simg("setup_02_backend_migrate_seed.png")):
        tb.add_figure(simg("setup_02_backend_migrate_seed.png"), "Prisma Client Generation, Schema Migration & Seed Verification Output", 5.8)
    if os.path.exists(simg("setup_03_backend_nest_start.png")):
        tb.add_figure(simg("setup_03_backend_nest_start.png"), "NestJS 11 Backend Server Startup & Scheduled Worker Initialization", 5.8)
    if os.path.exists(simg("setup_06_swagger_api_docs.png")):
        tb.add_figure(simg("setup_06_swagger_api_docs.png"), "Interactive OpenAPI (Swagger) Documentation Portal (/api/docs)", 5.8)

    tb.add_heading_4("2.2.3 Web Application Setup")
    tb.add_paragraph("Install frontend dependencies, point VITE_API_URL to the backend API, and start the Vite development server (or build the production bundle):")
    tb.add_code_block(
        "cd ../frontend\n"
        "npm install\n"
        "# Set VITE_API_URL=http://localhost:3000/api in frontend/.env\n"
        "npm run dev"
    )
    tb.add_paragraph("Open http://localhost:5173 in a supported web browser to access the SCANMS Web Application.")
    if os.path.exists(simg("setup_04_frontend_vite_dev.png")):
        tb.add_figure(simg("setup_04_frontend_vite_dev.png"), "Vite Frontend Development Server Startup on Port 5173", 5.8)

    tb.add_heading_4("2.2.4 Mobile Application Setup")
    tb.add_paragraph("Install mobile dependencies, set EXPO_PUBLIC_API_URL to the host LAN IP or Android Emulator loopback (http://10.0.2.2:3000/api), and launch Expo (or install app-debug.apk):")
    tb.add_code_block(
        "cd ../Mobile\n"
        "npm install\n"
        "# Set EXPO_PUBLIC_API_URL=http://10.0.2.2:3000/api in Mobile/.env\n"
        "npx expo start --localhost --port 8081"
    )
    if os.path.exists(simg("setup_05_mobile_expo_android.png")):
        tb.add_figure(simg("setup_05_mobile_expo_android.png"), "Expo SDK 58 Metro Bundler & Android Debug Build Deployment", 5.8)

    # ------------------------------------------------------------------
    # 3. User Manual (Multi-Step Walkthroughs & Real Clean Screenshots Across All 5 Roles + Mobile!)
    # ------------------------------------------------------------------
    print("Building Section 3: User Manual (Multi-Screenshot Role Walkthroughs across Web & Mobile)...")
    tb.add_heading_2("3. User Manual")
    tb.add_heading_3("3.1 Overview")
    tb.add_paragraph(
        "SCANMS provides role-tailored workspaces across Web and Mobile using a unified Warm Sand and Gold interface. "
        "After signing in at the unified authentication portal, each user is routed automatically to the permissions "
        "and tools assigned to one of the five standardized roles:"
    )
    tb.add_bullet("Browses the four corporate brand stores, applies store-wide KOL Exclusive Coupons at checkout, pays via PayOS VietQR/COD/Wallet, tracks GHN deliveries, submits 14-day return or 1-to-1 exchange requests, and applies for Collaborator eKYC onboarding.", bold_prefix="Customer:")
    tb.add_bullet("Submits eKYC verification, negotiates Exclusive Deals via real-time chat, borrows 0 VND samples under a 14-day video review SLA, generates Smart Links/QR codes and vanity coupons, and withdraws matured wallet balances.", bold_prefix="Collaborator:")
    tb.add_bullet("Manages two-tier SKU variants and minimum floor prices within the store's locked category, runs 4-axis AI creator matchmaking, approves deals <= 16% and coupons <= 10%, and dispatches GHN parcels.", bold_prefix="Shop Manager:")
    tb.add_bullet("Performs Maker-Checker eKYC verification, moderates products and price promotions, reviews coupon suspension requests, arbitrates 14-day return disputes, and executes daily payouts with 10% PIT withholding.", bold_prefix="System Manager:")
    tb.add_bullet("Provisions corporate In-House Stores and internal staff accounts, approves escalated deals (> 16%–25%) and coupons (> 10%–20%), and reconciles the Executive Financial Ledger and AuditLogs.", bold_prefix="System Admin:")

    for fname, cap in [
        ("web_05_login.png", "Unified Five-Role Authentication Portal (/login)"),
        ("web_06_register_otp.png", "Customer Account Registration & 6-Digit Email OTP Verification (/register)"),
    ]:
        if os.path.exists(wimg(fname)):
            tb.add_figure(wimg(fname), cap, 5.8)

    # 3.2 Customer User Manual
    tb.add_heading_3("3.2 Customer User Manual")
    tb.add_heading_4("3.2.1 Corporate Storefront Discovery, Variant Selection & Persistent Cart")
    tb.add_paragraph("1. Browse the four corporate brand divisions (Sora Skincare & Cosmetics, Aura Activewear & Apparel, GreenBio Health & Nutrition, Lumière Smart Living) on the Home Storefront and Stores Directory.")
    tb.add_paragraph("2. Use keyword search and category filters to locate an item, select your preferred two-tier SKU variant (e.g., Scent x Volume or Color x Size) on the Product Detail page, and click Add to Cart.")
    tb.add_paragraph("3. Open /cart to inspect items grouped automatically by corporate store and click Proceed to Checkout (unauthenticated visitors preserve 100% of cart state across Login).")
    for fname, cap in [
        ("web_01_marketplace.png", "First-Party Corporate Storefront Home (/)"),
        ("web_02_stores.png", "Corporate In-House Brand Stores Directory (/stores)"),
        ("web_04_product_detail.png", "Product Detail & Two-Tier Variant Selector (/product/:id)"),
        ("web_08_cart.png", "Per-Store Persistent Shopping Cart (/cart)"),
    ]:
        if os.path.exists(wimg(fname)):
            tb.add_figure(wimg(fname), cap, 5.8)

    tb.add_heading_4("3.2.2 Authenticated Checkout, KOL Coupon Application & PayOS Settlement")
    tb.add_paragraph("1. Select your GHN Express Province/District/Ward delivery address and review real-time carrier shipping fees.")
    tb.add_paragraph("2. Optionally apply an active store-wide KOL Exclusive Vanity Coupon (e.g., THAONHI16) verified live against variant floorPrice protection, choose PayOS VietQR, COD, or Customer Wallet, and submit your order.")
    for fname, cap in [
        ("web_09_checkout_modal.png", "Authenticated Checkout with KOL Exclusive Coupon & GHN Fee Summary"),
        ("web_13_customer_wallet.png", "Customer Shopping Wallet & PayOS VietQR Top-Up Balance"),
    ]:
        if os.path.exists(wimg(fname)):
            tb.add_figure(wimg(fname), cap, 5.8)

    tb.add_heading_4("3.2.3 GHN Shipment Tracking, 14-Day Return / Exchange & eKYC Upgrade")
    tb.add_paragraph("1. Open My Orders (/customer/orders) or Order Tracking (/track-order) to inspect live GHN waybill checkpoints and remaining 14-day after-sales eligibility.")
    tb.add_paragraph("2. Within 14 days of delivery, click Request Return / Exchange to file either a 1-to-1 damaged replacement (preserving KOL commission) or a Refund claim with condition photos and an unboxing video. Customers seeking partner onboarding open /customer/upgrade to submit 12-digit CCCD, bank details, and social channel proofs.")
    for fname, cap in [
        ("web_10_customer_orders.png", "Customer Order History Portal (/customer/orders)"),
        ("web_11_customer_order_detail.png", "Customer Order Detail, PayOS Status & GHN Checkpoints"),
        ("web_12_customer_return_modal.png", "14-Day Return & 1-to-1 Exchange Request Modal with Video Evidence"),
        ("web_14_customer_upgrade_kyc.png", "Customer-to-Collaborator eKYC Onboarding Application (/customer/upgrade)"),
    ]:
        if os.path.exists(wimg(fname)):
            tb.add_figure(wimg(fname), cap, 5.8)

    # 3.3 Collaborator User Manual
    tb.add_heading_3("3.3 Collaborator User Manual")
    tb.add_heading_4("3.3.1 Partner Profile, Social Channels & Tier Progression Dashboard")
    tb.add_paragraph("1. Open /collaborator/dashboard to monitor your current tier bonus (Bronze +0%, Silver +1%, Gold +2%, Diamond +3%), click-to-order conversion trend, and clean 14-day sales toward the next monthly threshold.")
    tb.add_paragraph("2. Maintain verified TikTok/YouTube/Facebook social channel proof and 12-digit Citizen ID / bank beneficiary details inside your Partner Profile tabs.")
    for fname, cap in [
        ("web_16_kol_dashboard.png", "Collaborator Performance Dashboard & Tier Analytics (/collaborator/dashboard)"),
        ("web_17a_kol_profile_kyc.png", "Collaborator Verified Identity & Beneficiary Bank Dossier"),
        ("web_17c_kol_tiers.png", "Collaborator Tier Progression & Monthly Revenue Thresholds"),
    ]:
        if os.path.exists(wimg(fname)):
            tb.add_figure(wimg(fname), cap, 5.8)

    tb.add_heading_4("3.3.2 Exclusive Deal Negotiation, Socket.IO Chat & 14-Day Sample SLAs")
    tb.add_paragraph("1. In Partner & Deal Hub (/collaborator/collaboration), collaborate directly over real-time Socket.IO chat (supporting HD media briefs and interactive cards) and propose or counter Exclusive Deals (10%–25%, <= 16% Shop approved, > 16% Admin escalated).")
    tb.add_paragraph("2. In Sample Requests (/collaborator/samples), request 0 VND product samples within per-SKU quotas and submit your public TikTok/YouTube review video URL before the 14-day SLA deadline.")
    for fname, cap in [
        ("web_18_kol_chat.png", "Collaborator Realtime Socket.IO Chat & Product Brief Exchange"),
        ("web_19_kol_deals.png", "Collaborator Exclusive Deal Hub & Active targetOrders KPI Trackers"),
        ("web_20_kol_deal_modal.png", "Collaborator Exclusive Deal Product Selection & Proposal Modal"),
        ("web_21_kol_samples.png", "Collaborator 0 VND Sample Requests & 14-Day Video Review SLA"),
    ]:
        if os.path.exists(wimg(fname)):
            tb.add_figure(wimg(fname), cap, 5.8)

    tb.add_heading_4("3.3.3 Smart Links / QR, Store-Wide KOL Coupons & Segregated Withdrawal Desk")
    tb.add_paragraph("1. Generate HMAC-signed /r/:shortCode referral links and downloadable vector QR codes in /collaborator/links, or propose up to 1 store-wide exclusive vanity coupon per corporate store in /collaborator/coupons (auto-posting a proposal card into Shop Chat).")
    tb.add_paragraph("2. In /collaborator/wallet, inspect Available Balance, 14-Day Standard Hold (10% + Tier%), Conditional KPI Deal Escrow (Deal% - (10% + Tier%)), and Queued Withdrawals, then submit >= 200,000 VND withdrawal requests with live flat 10% PIT calculation.")
    for fname, cap in [
        ("web_22_kol_links_qr.png", "Collaborator Smart Link & Dynamic Vector QR Code Generator (/collaborator/links)"),
        ("web_23_kol_coupons.png", "Collaborator Store-Wide Vanity Coupon Workspace (/collaborator/coupons)"),
        ("web_23b_kol_coupon_modal.png", "KOL Vanity Coupon Proposal Modal with Restricted Keyword Guard"),
        ("web_24_kol_wallet.png", "Collaborator 4-Bucket Segregated Wallet Desk (/collaborator/wallet)"),
        ("web_25_kol_withdraw_modal.png", "Collaborator Bank Withdrawal Confirmation & Flat 10% PIT Preview"),
    ]:
        if os.path.exists(wimg(fname)):
            tb.add_figure(wimg(fname), cap, 5.8)

    # 3.4 Shop Manager User Manual
    tb.add_heading_3("3.4 Shop Manager User Manual")
    tb.add_heading_4("3.4.1 Store Operations, Two-Tier Variant Matrix & Floor-Price Guard")
    tb.add_paragraph("1. View corporate store performance, locked category assignment, and bound GHN satellite warehouse settings in /merchant/dashboard and /merchant/settings.")
    tb.add_paragraph("2. In /merchant/products and /merchant/promotions, create two-tier SKU matrices with EAN-13 barcodes and mandatory floorPrice guards (blocking any selling price or promotion below floorPrice).")
    for fname, cap in [
        ("web_26_shop_dashboard.png", "Shop Manager Corporate Store Operations Dashboard (/merchant/dashboard)"),
        ("web_27_shop_products.png", "Shop Manager Two-Tier Product Catalog Workspace (/merchant/products)"),
        ("web_28b_shop_variant_floorprice.png", "Two-Tier Variant Matrix & Minimum Floor-Price Guard Editor"),
        ("web_32_shop_price_promo.png", "Shop Manager Time-Bound MAP Price Promotion Proposal Desk"),
        ("web_36_shop_settings.png", "Store Locked Category & GHN Warehouse Configuration (/merchant/settings)"),
    ]:
        if os.path.exists(wimg(fname)):
            tb.add_figure(wimg(fname), cap, 5.8)

    tb.add_heading_4("3.4.2 Four-Axis AI Matchmaking, Exclusive Deals & KOL Coupon Approvals")
    tb.add_paragraph("1. Query /merchant/kol-recommendations to score and invite verified creators across Category Fit, Conversion Rate, Tier/Social Reach, and Price Fit.")
    tb.add_paragraph("2. Negotiate Exclusive Deals inside /merchant/kol-hub (activating <= 16% directly or escalating > 16%–25% to System Admin) and approve KOL vanity coupons in /merchant/promotions (3%–10% directly; 11%–20% Admin escalation; active coupon suspension routed to System Manager).")
    for fname, cap in [
        ("web_29_shop_ai_matching.png", "Four-Axis AI Partner Matchmaking Radar (/merchant/kol-recommendations)"),
        ("web_30_shop_chat_deals.png", "Shop Manager KOL Hub — Realtime Chat & Exclusive Deal Approval (/merchant/kol-hub)"),
        ("web_31_shop_kol_coupons.png", "Shop Manager Store-Wide KOL Coupon Governance (/merchant/promotions)"),
    ]:
        if os.path.exists(wimg(fname)):
            tb.add_figure(wimg(fname), cap, 5.8)

    tb.add_heading_4("3.4.3 GHN Order Dispatch, 0 VND Sample Shipping & Return Handling")
    tb.add_paragraph("1. Confirm paid buyer orders and generate GHN Express waybills from your corporate store warehouse in /merchant/orders.")
    tb.add_paragraph("2. Approve and ship 0 VND creator samples in /merchant/sample-requests, verify submitted review links, and process initial 14-day buyer exchange/refund claims in /merchant/returns.")
    for fname, cap in [
        ("web_33_shop_orders.png", "Shop Manager Order Fulfillment & GHN Express Dispatch (/merchant/orders)"),
        ("web_34_shop_samples.png", "Shop Manager 0 VND Sample Request & Review Video Verification"),
        ("web_35_shop_returns.png", "Shop Manager 14-Day Return & 1-to-1 Exchange Processing Desk"),
    ]:
        if os.path.exists(wimg(fname)):
            tb.add_figure(wimg(fname), cap, 5.8)

    # 3.5 System Manager User Manual
    tb.add_heading_3("3.5 System Manager User Manual")
    tb.add_heading_4("3.5.1 Maker-Checker eKYC Audit & Catalog Moderation")
    tb.add_paragraph("1. Open /admin/kyc-approval to inspect pending collaborator dossiers inside the 3-column verification modal (12-digit CCCD front/back, social ownership proof, and beneficiary bank holder verification), activating verified partners at Bronze (10%).")
    tb.add_paragraph("2. Open /admin/product-moderation to verify category-lock adherence and floor-price promotion margins prior to catalog activation.")
    for fname, cap in [
        ("web_37_mgr_kyc_queue.png", "System Manager Collaborator eKYC Compliance Queue (/admin/kyc-approval)"),
        ("web_38_mgr_kyc_modal.png", "Three-Column Maker-Checker eKYC Inspection Modal (CCCD, Bank & Social Proof)"),
        ("web_39a_mgr_product_mod.png", "System Manager New Product Moderation & Category Compliance Queue"),
        ("web_39b_mgr_pricing_mod.png", "System Manager Floor-Price Promotion Margin Moderation Desk"),
    ]:
        if os.path.exists(wimg(fname)):
            tb.add_figure(wimg(fname), cap, 5.8)

    tb.add_heading_4("3.5.2 Return Dispute Arbitration, Coupon Suspension & 10% PIT Payouts")
    tb.add_paragraph("1. Adjudicate escalated 14-day return disputes (choosing Commission-Preserving 1-to-1 Exchange, Refund + Atomic Clawback, or Uphold Shop) and overdue sample SLA appeals in /admin/arbitration, plus Maker-Checker coupon suspension requests in /admin/affiliate-oversight.")
    tb.add_paragraph("2. In /admin/payouts, review row-locked collaborator withdrawal requests, verify flat 10% Personal Income Tax withholding, and trigger 90% net BIDV / Napas 24/7 disbursements.")
    for fname, cap in [
        ("web_40_mgr_arbitration_returns.png", "System Manager 14-Day Return Dispute Arbitration Console (/admin/arbitration)"),
        ("web_41_mgr_arbitration_samples.png", "System Manager Overdue 14-Day Sample SLA Appeal Arbitration"),
        ("web_42_mgr_coupon_blocks.png", "System Manager Maker-Checker Active KOL Coupon Suspension Queue"),
        ("web_43_mgr_payouts.png", "System Manager Daily Payout Audit & 10% PIT Disbursement Console (/admin/payouts)"),
    ]:
        if os.path.exists(wimg(fname)):
            tb.add_figure(wimg(fname), cap, 5.8)

    # 3.6 System Admin User Manual
    tb.add_heading_3("3.6 System Admin User Manual")
    tb.add_heading_4("3.6.1 Corporate Store & Staff Provisioning and Executive Escalations")
    tb.add_paragraph("1. Exclusively provision the four In-House Corporate Stores (Sora Skincare, Aura Activewear, GreenBio Health, Lumière Smart Living) and appoint Shop Manager and System Manager accounts in /admin/personnel.")
    tb.add_paragraph("2. Approve or reject escalated Exclusive Deals (> 16% up to 25% ceiling, displaying Stage 1 10%+Tier vs. Stage 2 KPI escrow split) and high-discount KOL Coupons (> 10%–20%) in /admin/vip-exceptions.")
    for fname, cap in [
        ("web_45_admin_personnel_stores.png", "System Admin Internal Personnel Roster & Account Provisioning (/admin/personnel)"),
        ("web_45b_admin_stores_tab.png", "Corporate Four-Store In-House Division & GHN Warehouse Directory"),
        ("web_45c_admin_staff_modal.png", "System Admin Internal Staff Account Appointment Modal"),
        ("web_46_admin_vip_exceptions.png", "System Admin Escalated Exclusive Deal (> 16%–25%) Two-Stage Approval Queue"),
    ]:
        if os.path.exists(wimg(fname)):
            tb.add_figure(wimg(fname), cap, 5.8)

    tb.add_heading_4("3.6.2 Executive Financial Ledger, AI Fraud Sentinel & Immutable Audit Logs")
    tb.add_paragraph("1. Open /admin/analytics and /admin/finance to reconcile enterprise inflows, pending 14-day holds, Stage 2 KPI escrow liabilities, disbursed payouts, and 10% PIT tax filings.")
    tb.add_paragraph("2. Inspect automated AI anti-self-referral/click-burst alerts and immutable Security AuditLogs in /admin/security-audit.")
    for fname, cap in [
        ("web_44_admin_analytics.png", "System Admin Executive Network Analytics Dashboard (/admin/analytics)"),
        ("web_47_admin_finance.png", "System Admin Executive Financial Ledger & Escrow Reconciliation (/admin/finance)"),
        ("web_48a_admin_fraud.png", "AI Fraud Sentinel & Anti-Self-Referral Inspection Queue (/admin/security-audit)"),
        ("web_48b_admin_audit_logs.png", "Immutable Enterprise AuditLog Compliance Trail (/admin/security-audit)"),
    ]:
        if os.path.exists(wimg(fname)):
            tb.add_figure(wimg(fname), cap, 5.8)

    # 3.7 Mobile Application User Manual
    tb.add_heading_3("3.7 Mobile Application User Manual")
    tb.add_heading_4("3.7.1 Mobile Authentication, Customer Shopping, Orders & PayOS Wallet")
    tb.add_paragraph("1. Launch SCANMS Mobile (Expo SDK 58 Android APK) and sign in on the Warm Sand Login screen. Synchronous Zod 4.6 validation verifies credentials before persisting the JWT in SecureStore and bootstrapping role tabs via /api/mobile/bootstrap.")
    tb.add_paragraph("2. Customer accounts browse corporate store products, filter categories, inspect two-tier SKU variants, manage their shopping cart, track GHN orders, chat with stores, and top up shopping balances via PayOS VietQR.")
    for fname, cap in [
        ("mob_01_login.png", "Mobile Companion Login Screen — Synchronous Zod Validation (Android)"),
        ("mob_02_cust_home.png", "Mobile Customer Marketplace Home & Corporate Quick-Access Menu"),
        ("mob_03_cust_catalog.png", "Mobile Catalog Explorer & Category Filtering"),
        ("mob_04_cust_product_detail.png", "Mobile Product Detail & Two-Tier SKU Variant Selector"),
        ("mob_04b_cust_cart.png", "Mobile Persistent Per-Store Shopping Cart"),
        ("mob_05_cust_orders.png", "Mobile Customer Order List & Lifecycle Tabs"),
        ("mob_06_cust_order_detail.png", "Mobile Customer Order Detail & PayOS Payment Actions"),
        ("mob_08_cust_wallet.png", "Mobile Customer Shopping Wallet & Ledger History"),
    ]:
        if os.path.exists(mobimg(fname)) and os.path.getsize(mobimg(fname)) > 90000:
            tb.add_figure(mobimg(fname), cap, 2.55)

    tb.add_heading_4("3.7.2 Mobile Collaborator Hub, Segregated Wallet & Partner Workspace")
    tb.add_paragraph("1. Collaborator accounts monitor Bronze/Silver/Gold/Diamond tier standing and 7/30/90-day attribution metrics on Overview, negotiate Exclusive Deals and submit 14-day review links in Cooperation, manage Smart Links/QR and vanity coupons in Marketing, inspect segregated balances in Commission Wallet, and access the unified toolkit under Account.")
    for fname, cap in [
        ("mob_09_kol_overview.png", "Mobile Collaborator Overview — Tier Badge, Available Balance & Metrics"),
        ("mob_10_kol_marketing.png", "Mobile Collaborator Marketing Toolkit — Smart Links & Dynamic QR"),
        ("mob_10b_kol_coupons.png", "Mobile Collaborator Store-Wide Exclusive Vanity Coupons"),
        ("mob_11_kol_chat.png", "Mobile Collaborator Cooperation & Partner Chat Hub"),
        ("mob_11b_kol_samples.png", "Mobile Collaborator 0 VND Samples & 14-Day Video Review SLA"),
        ("mob_12_kol_deals.png", "Mobile Collaborator Realtime Negotiation Thread with Interactive Deal & Coupon Card"),
        ("mob_13_kol_wallet.png", "Mobile Collaborator Segregated Commission Wallet & Store Breakdown"),
        ("mob_14_kol_account.png", "Mobile Collaborator Full Tool Directory & Identity Settings"),
    ]:
        if os.path.exists(mobimg(fname)) and os.path.getsize(mobimg(fname)) > 90000:
            tb.add_figure(mobimg(fname), cap, 2.55)

    tb.add_heading_4("3.7.3 Mobile Shop Manager & Operations Companion Workspaces")
    tb.add_paragraph("1. Shop Managers, System Managers, and System Admins access streamlined mobile companion views for monitoring store products, dispatching orders, inspecting eKYC/moderation queues, and checking urgent KPI escalations away from desktop.")
    for fname, cap in [
        ("mob_20_shop_overview.png", "Mobile Shop Manager Workspace Overview (Sora Skincare & Cosmetics)"),
        ("mob_21_shop_catalog.png", "Mobile Shop Manager Category-Locked Product Catalog"),
        ("mob_22_shop_orders.png", "Mobile Shop Manager Order Fulfillment & Tracking List"),
        ("mob_25_mgr_workspace.png", "Mobile System Manager Operations & Compliance Companion"),
        ("mob_26_admin_workspace.png", "Mobile System Admin Executive Governance Companion"),
    ]:
        if os.path.exists(mobimg(fname)) and os.path.getsize(mobimg(fname)) > 90000:
            tb.add_figure(mobimg(fname), cap, 2.55)

    print("Chapter VI completed successfully.")


if __name__ == '__main__':
    from create_base_template import build_base_template
    from generate_report5_excels import generate_all_report5_excels
    from enhance_report5_charts import enhance_workbooks
    from build_part1 import build_front_matter_and_chapter1
    from build_part2 import build_chapter2
    from build_part3 import build_chapter3
    from build_part4 import build_chapter4
    from build_part5 import build_chapter5

    generate_all_report5_excels()
    enhance_workbooks()
    build_base_template()
    base_doc = r'c:\HW\CAPSTONE\scripts\clean_engine\base_fpt_template.docx'
    final_out = r'c:\HW\CAPSTONE\docs\FA26SE032_SCANMS_Report7_Final_Project_Report_Official.docx'
    shutil.copyfile(base_doc, final_out)

    tb = TemplateBuilder(final_out)
    build_front_matter_and_chapter1(tb)
    build_chapter2(tb)
    build_chapter3(tb)
    build_chapter4(tb)
    build_chapter5(tb)
    build_chapter6_and_7(tb)
    tb.save(final_out)

    template_dest = r'c:\HW\CAPSTONE\docs\templates_doc\FA26SE032_HCM_GFA26SE032_Report7_Final_Project_Report\FA26SE032_HCM_GFA26SE032_Report7_Final_Project_Report.docx'
    os.makedirs(os.path.dirname(template_dest), exist_ok=True)
    shutil.copyfile(final_out, template_dest)
    print(f"Synchronized Report 7 to {template_dest}")
    print("FULL FPT-STANDARD REPORT 7 BUILT SUCCESSFULLY!")
