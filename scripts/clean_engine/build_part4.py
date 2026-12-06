"""
Chapter IV Builder — Software Design Description (100% FPT 4488 + 3681 Img 12/13 Parity).
Structure:
- 1. System Design:
  - 1.1 System Architecture (Overview Architecture Diagram + Narrative)
  - 1.2 Package Diagram (Web Application, Backend Server, Mobile Application)
- 2. Database Design:
  - 9 Balanced Physical Database Schema Cluster Diagrams (57/57 SQL Tables)
  - Full Entity Summary + All 57 Active PostgreSQL Table Data Dictionaries (100% columns, ZERO truncation)
- 3. Detailed Design:
  - 3.1 .. 3.5 Functional Packages -> 32 Clean Action Units
  - Each Action Unit includes:
    - Clean UML Class Diagram (3681 Img 13 Style — 0 <<>> on classes, <<enumeration>> ONLY on Enums)
    - Clean UML Sequence Diagram (3681 Img 12 Style — Pentagon title, Browser/Mobile, ZERO arrow numbers)
    - Full Class & Method Specifications + Full Request DTO Field Contracts (ZERO truncation!)
"""

import os
from template_builder import TemplateBuilder
from schema_english import parse_prisma_schema
import api_english as api_mod
import dto_english as dto_mod
from detailed_design_diagrams import ACTION_PACKAGES

DIAG_DIR = r'c:\HW\CAPSTONE\docs\diagrams'
ARCH_DIR = r'c:\HW\CAPSTONE\docs\architecture'


def build_chapter4(tb: TemplateBuilder):
    tb.add_page_break()
    tb.add_heading_1("IV. Software Design Description")

    # 1. SYSTEM DESIGN
    tb.add_heading_2("1. System Design")
    tb.add_heading_3("1.1 System Architecture")
    tb.add_paragraph(
        "SCANMS adopts an enterprise modular monolith architecture hosted inside Docker Compose on Ubuntu VPS behind a Caddy HTTPS/WSS reverse proxy, "
        "decoupled from a React/Vite/Tailwind Web SPA (served statically via Nginx and calling Backend REST/Socket.IO endpoints through Caddy) and an "
        "Expo React Native mobile companion app. Stateful relational integrity resides in managed PostgreSQL (Supabase Cloud via Prisma 7.10 ORM), "
        "accelerated by Redis 7 caching for referral attribution and marketplace queries."
    )
    arch_p = os.path.join(ARCH_DIR, 'SCANMS_OVERVIEW_ARCHITECTURE.png')
    if os.path.exists(arch_p):
        tb.add_figure(arch_p, "SCANMS System Architecture Overview", 6.15)

    tb.add_table(
        ["Architecture Tier", "Technology Stack", "Primary Responsibility"],
        [
            ("Reverse Proxy & Edge", "Caddy 2 (TLS / WSS)", "Terminates TLS, routes Web SPA static traffic to Nginx, and proxies REST / Socket.IO to NestJS."),
            ("Web Frontend SPA", "React 19, Vite, TypeScript, Tailwind", "Serves Client-Side Rendered enterprise portal for Customer, Collaborator, Shop Mgr, Sys Mgr, and Sys Admin."),
            ("Mobile Companion App", "Expo React Native, TypeScript, Zod", "Unified 5-role mobile companion app sharing JWT auth, /chat sockets, and RoleTabNavigator."),
            ("Application Server", "NestJS, TypeScript, Socket.IO, ONNX", "Hosts 27 active domain modules, RBAC guards, 4-axis AI KOC matching, and financial settlement workers."),
            ("Cache & Primary DB", "Redis 7 & PostgreSQL (Prisma 7.10)", "Fast /r/ redirect caching + ACID relational ledger, SELECT FOR UPDATE locks, and AuditLog."),
        ],
        [1.45, 1.85, 2.9], font_size=8.8
    )

    tb.add_heading_3("1.2 Package Diagram")
    pkg_specs = [
        ("1.2.1 Web Application", os.path.join(DIAG_DIR, 'SCANMS_PACKAGE_WEB.png'), "SCANMS Web Application Package Diagram",
         [("src/routes", "AppRoutes.tsx role guards and portal route bindings across all 5 user roles."),
          ("src/pages (10 domains)", "Modular pages for public, customer, collaborator, merchant, admin, auth, chat, dashboard, returns, and shared."),
          ("src/services", "Axios API client (Bearer JWT + GET cache) and Socket.IO chat-socket.service client."),
          ("src/components & context", "Warm Sand & Gold UI primitives, AuthContext, CartContext, and form modals.")]),
        ("1.2.2 Backend Server", os.path.join(DIAG_DIR, 'SCANMS_PACKAGE_BACKEND.png'), "SCANMS Backend Server Package Diagram (27 Active Modules)",
         [("modules (27 domains)", "Clean NestJS domain encapsulation (auth, users, kyc, stores, products, pricing, ai, chat, affiliate-deals, coupons, samples, orders, returns, commissions, wallets, payouts, shipping, mobile, audit)."),
          ("core/database", "PrismaService global connection pool, pg_advisory_xact_lock helpers, and schema access."),
          ("core/cache & ai", "RedisService attribution cache, in-process MiniLM ONNX embeddings, and Cloudinary media uploader."),
          ("common/guards & pipes", "JwtAuthGuard, RolesGuard, StoreOwnerGuard, AuditInterceptor, and ReturnZodPipe.")]),
        ("1.2.3 Mobile Application", os.path.join(DIAG_DIR, 'SCANMS_PACKAGE_MOBILE.png'), "SCANMS Mobile Application Package Diagram",
         [("src/features (27 modules)", "Role workspace screens (auth, catalog, cart, deals, chat, samples, coupons, orders, returns, wallets)."),
          ("src/navigation", "ROLE_TABS role-driven tab navigator hydrated dynamically by GET /api/mobile/bootstrap."),
          ("src/services & config", "Typed REST client (scanms.ts), Zod 4.6 runtime contracts, and Expo SecureStore token storage."),
          ("src/theme & components", "Shared Warm Sand & Gold design tokens, status pills, and bottom sheets.")]),
    ]
    for h4_title, img_p, cap, rows in pkg_specs:
        tb.add_heading_4(h4_title)
        if os.path.exists(img_p):
            tb.add_figure(img_p, cap, 6.15)
        if h4_title == "1.2.2 Backend Server":
            for bfn, bcap in [
                ("SCANMS_BE_PKG_01_IAM_STORES.png", "Backend Sub-Package 1 — IAM, eKYC & Corporate Store Governance"),
                ("SCANMS_BE_PKG_02_CATALOG_AI_CHAT.png", "Backend Sub-Package 2 — Catalog, MAP Pricing, AI Radar & Socket.IO Chat"),
                ("SCANMS_BE_PKG_03_DEALS_SAMPLES_LINKS.png", "Backend Sub-Package 3 — Exclusive Deals, 0 VND Samples, Smart Links & Coupons"),
                ("SCANMS_BE_PKG_04_ORDERS_SHIPPING_RETURNS.png", "Backend Sub-Package 4 — Authenticated Orders, PayOS, GHN & 14D Returns"),
                ("SCANMS_BE_PKG_05_FINANCE_PAYOUTS_AUDIT.png", "Backend Sub-Package 5 — Two-Stage Commissions, Wallets, 10% PIT & Audit"),
            ]:
                bp = os.path.join(DIAG_DIR, bfn)
                if os.path.exists(bp):
                    tb.add_figure(bp, bcap, 6.0)
        tb.add_table(["Package", "Architectural Responsibility"], rows, [1.8, 4.4], font_size=8.8)

    # 2. DATABASE DESIGN
    tb.add_heading_2("2. Database Design")
    tb.add_paragraph(
        "The relational PostgreSQL database (managed via Prisma 7.10) contains 57 active SQL tables and 32 enumerations. All 12 pre-Review-2 legacy "
        "marketplace tables and deprecated columns (campaigns, mediaAssets, storeWallets, platform vouchers, stores.onboarding_*) have been excluded "
        "from both the logical entity-relationship design and the data dictionary below."
    )
    tb.add_heading_3("2.1 Logical Entity-Relationship Diagram (All 57 Active Tables)")
    tb.add_paragraph(
        "The Master Logical Entity-Relationship Diagram below consolidates all 57 normalized PostgreSQL tables, "
        "807 active columns, primary/foreign keys, and Crow's Foot domain relationships into one comprehensive view:"
    )
    master_log_p = os.path.join(DIAG_DIR, "SCANMS_LOGICAL_ERD_MASTER.png")
    if os.path.exists(master_log_p):
        tb.add_figure(master_log_p, "Master Logical Entity-Relationship Diagram (57 Active SQL Tables & 807 Columns)", width_inches=6.20, max_height_inches=8.35)
    from logical_erd_builder import LOGICAL_SUB_DOMAINS
    for idx, (fname, title, _sc) in enumerate(LOGICAL_SUB_DOMAINS, 1):
        sub_p = os.path.join(DIAG_DIR, fname)
        if os.path.exists(sub_p):
            tb.add_figure(sub_p, f"Master Logical Entity-Relationship Diagram — {title}", width_inches=6.20, max_height_inches=8.35)

    tb.add_heading_3("2.2 Complete PostgreSQL Table Data Dictionary (57 Active Tables)")
    tables, enums, _ = parse_prisma_schema()
    tb.add_table(
        ["#", "Prisma Model", "PostgreSQL Table", "Columns", "Primary Role"],
        [(f"{i+1:02d}", t['name'], t['table_name'], str(len(t['fields'])), t['description']) for i, t in enumerate(tables)],
        [0.38, 1.45, 1.55, 0.55, 2.27], font_size=8.4
    )
    for idx, t in enumerate(tables, 1):
        tb.add_heading_4(f"2.2.{idx} {t['table_name']} ({t['name']})")
        col_rows = [(c['name'], c['type'], c['constraints'], c['description']) for c in t['fields']]
        tb.add_table(["Column", "SQL Type", "Constraints", "Description"], col_rows, [1.35, 1.15, 1.4, 2.3], font_size=8.2)

    tb.add_heading_3("2.3 PostgreSQL Enumeration Types (32 Active Enums)")
    enum_rows = [(f"{i+1:02d}", e['name'], ", ".join(e['values'])) for i, e in enumerate(enums)]
    tb.add_table(["#", "Enum Name", "Valid Literal Values"], enum_rows, [0.4, 1.7, 4.1], font_size=8.3)

    # 3. DETAILED DESIGN (32 Action Units across 5 Packages — FPT 4488 + 3681 Img 12/13)
    tb.add_heading_2("3. Detailed Design")
    tb.add_paragraph(
        "Each functional package below decomposes SCANMS operations into atomic Action Units combining a clean UML Class Diagram "
        "(zero non-standard guillemets; «enumeration» strictly on Prisma enums and «interface» strictly on implemented TypeScript contracts), "
        "an unnumbered UML Sequence Diagram showing explicit Browser/Mobile App interaction and full dashed returns, and complete Controller/Service/DTO specs."
    )

    ctrls = {c['name']: c for c in api_mod.parse_controllers()}
    svcs = api_mod.parse_services()
    dto_map = {}
    for _mod, items in dto_mod.parse_all_dtos().items():
        for d in items:
            dto_map[d['class_name']] = d

    seen_ctrl_specs = set()
    seen_svc_specs = set()

    for pkg_heading, actions in ACTION_PACKAGES:
        tb.add_heading_3(pkg_heading)
        pkg_num = pkg_heading.split()[0]
        for a_idx, spec in enumerate(actions, 1):
            code = spec['code']
            act_num = f"{pkg_num}.{a_idx}"
            tb.add_heading_4(f"{act_num} {spec['title']}")

            tb.add_heading_5(f"{act_num}.1 Class Diagram")
            c_png = os.path.join(DIAG_DIR, f'SCANMS_{code}_CLASS.png')
            if os.path.exists(c_png):
                tb.add_figure(c_png, f"{spec['title']} — Class Diagram", 6.1)

            tb.add_heading_5(f"{act_num}.2 Sequence Diagram")
            s_png = os.path.join(DIAG_DIR, f'SCANMS_{code}_SEQUENCE.png')
            if os.path.exists(s_png):
                tb.add_figure(s_png, f"{spec['title']} — Sequence Diagram", 6.15)

            # Action Class & DTO Contracts (untruncated!)
            ctrl_obj = ctrls.get(spec['ctrl'], {'methods': []})
            svc_obj = svcs.get(spec['svc'], {'methods': []})
            spec_rows = []
            # Highlight all methods related to this controller/service if first occurrence, else action methods
            c_methods = ctrl_obj['methods'] if spec['ctrl'] not in seen_ctrl_specs else [
                m for m in ctrl_obj['methods'] if m['name'] in spec['ctrl_methods']
            ] or ctrl_obj['methods'][:4]
            seen_ctrl_specs.add(spec['ctrl'])
            for m in c_methods:
                spec_rows.append((spec['ctrl'], f"{m['name']}() [{m['http']} {m['path']}]", m['description']))

            s_methods = svc_obj['methods'] if spec['svc'] not in seen_svc_specs else [
                m for m in svc_obj['methods'] if m['name'] in spec['svc_methods']
            ] or svc_obj['methods'][:4]
            seen_svc_specs.add(spec['svc'])
            for m in s_methods:
                spec_rows.append((spec['svc'], f"{m['name']}()", m['description']))

            if spec_rows:
                tb.add_subheading_label("Class & Method Specifications")
                tb.add_table(["Class", "Method / Endpoint", "Description"], spec_rows, [1.45, 2.25, 2.5], font_size=8.3)

            if spec.get('dto') and spec['dto'] in dto_map:
                dto_item = dto_map[spec['dto']]
                tb.add_subheading_label(f"Request Validation Contract: {dto_item['class_name']}")
                d_rows = [(f['name'], f['type'], f['rules'], f['description']) for f in dto_item['fields']]
                tb.add_table(["Field", "Type", "Validation Decorators / Rules", "Description"], d_rows, [1.3, 1.05, 1.75, 2.1], font_size=8.3)
