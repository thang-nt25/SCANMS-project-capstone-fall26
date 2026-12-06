"""
Chapter II: Project Management Plan — 100% Aligned with FPT University Report 7 Templates (4488 & 8572).
- 1.1 Scope & Estimation: 1 intro paragraph + 1 hierarchical WBS table ['#', 'WBS Item', 'Complexity', 'Est. Effort (man-days)'] (NO Sprint table, NO Gantt image).
- 1.2 Project Objectives: Overall Objectives + Quality 6-col Defect table + Milestone Timeliness + Allocated Effort (%).
- 1.3 Project Risks: Exact 5-col table ['#', 'Risk Description', 'Impact', 'Possibility', 'Response Plans'].
- 2.1 Project Process: Iterative & Incremental Agile Scrum diagram + clean prose.
- 2.2 Quality Management: 2.2.1..2.2.4 (exact TypeScript 5.7.3 Backend / TypeScript 6.0 Web & Mobile).
- 2.3 Training Plan: Exact 4-col table ['Training Area', 'Participants', 'When, Duration', 'Waiver Criteria'].
- 3. Project Deliverables: Exact 4-col table ['#', 'Deliverable', 'Due Date', 'Notes'].
- 4. Responsibility Assignments: Exact FPT D-R-S-I legend & 5-col table ['Responsibility', 'ThangNT SE184251', 'ThinhPX SE184527', 'TuanND SE182540', 'QuyNP SE180104'].
- 5.1 Communication Plan: Exact 5-col table ['Communication Item', 'Who/ Target', 'Purpose', 'When, Frequency', 'Type, Tool, Method(s)'].
- 5.2 External Interface: Exact 4-col table ['Function', 'Contact Person (name, position)', 'Contact address (email, telephone)', 'Responsibility'].
- 6.1 Document Management, 6.2 Source Code Management, 6.3 Tools & Infrastructures (2-col table).
"""

import os
from template_builder import TemplateBuilder


def build_chapter2(tb: TemplateBuilder):
    print("Building Chapter II: Project Management Plan...")
    tb.add_page_break()
    tb.add_heading_1("II. Project Management Plan")

    # ------------------------------------------------------------------
    # 1. Overview
    # ------------------------------------------------------------------
    tb.add_heading_2("1. Overview")
    tb.add_heading_3("1.1 Scope & Estimation")
    tb.add_paragraph(
        "The project scope is decomposed into a hierarchical Work Breakdown Structure (WBS) covering seven software "
        "engineering phases across the 16-week Fall 2026 semester (September 07, 2026 to December 30, 2026). Effort "
        "estimates in man-days were derived by the four-member team using Function Point analysis combined with "
        "Three-Point PERT estimation across backend modules, web portals, and mobile application features:"
    )

    wbs_headers = ["#", "WBS Item", "Complexity", "Est. Effort (man-days)"]
    wbs_rows = [
        ["1", "Initiating", "-", "8"],
        ["1.1", "Domain Research & Existing Affiliate Platform Analysis", "Medium", "3"],
        ["1.2", "Enterprise Multi-Store Scope & Review-2 Alignment", "Medium", "3"],
        ["1.3", "Monorepo & Development Environment Initialization", "Low", "2"],
        ["2", "Planning", "-", "12"],
        ["2.1", "Work Breakdown Structure & 16-Week Milestone Schedule", "Medium", "4"],
        ["2.2", "Risk Register, Quality Plan & Role Ownership Matrix", "Medium", "4"],
        ["2.3", "Technical Stack Evaluation & Sandbox Provisioning", "Medium", "4"],
        ["3", "Requirement Analysis", "-", "20"],
        ["3.1", "Actor, Use Case & Business Rule Specification (BR-01..BR-22)", "High", "8"],
        ["3.2", "Web & Mobile Screen Flow & UI Specification (88 TSX / 46 Screens)", "High", "8"],
        ["3.3", "Non-Functional, RBAC & Financial Ledger Specification", "Medium", "4"],
        ["4", "System & Database Design", "-", "24"],
        ["4.1", "Multi-Tier Architecture & 5 Backend Domain Package Diagrams", "High", "6"],
        ["4.2", "Conceptual, Physical (9 Clusters / 57 Tables) & Logical Data Models", "High", "9"],
        ["4.3", "Detailed Class, Sequence & Class Specification (40 Controllers / 62 Services)", "High", "9"],
        ["5", "Implementation", "-", "115"],
        ["5.1", "IAM, Email OTP Authentication, 5-Role RBAC & Corporate Store Setup", "High", "9"],
        ["5.2", "Collaborator Maker-Checker eKYC, Social Channel Proofs & Tier Engine", "High", "9"],
        ["5.3", "2-Tier Product Variant Matrix, Category Lock & MAP Floor-Price Guard", "High", "9"],
        ["5.4", "4-Axis AI Collaborator Matching & Fraud Sentinel Anomaly Detection", "High", "8"],
        ["5.5", "Socket.IO Realtime Deal Chat & Bilateral Exclusive Deal (<=16%/>16%..25%)", "High", "11"],
        ["5.6", "14-Day Product Sample Sponsorship, Quota & Review Video SLA Engine", "High", "8"],
        ["5.7", "Signed Referral Links (/r/:shortCode), Dynamic QR & Rate-Limited Click Queue", "High", "8"],
        ["5.8", "Store-Wide KOL Exclusive Coupons & Maker-Checker Block Governance", "High", "8"],
        ["5.9", "Authenticated Cart, Anti-Self-Referral Checkout & PayOS VietQR Payments", "High", "10"],
        ["5.10", "Multi-Warehouse GHN Express API v2 Fulfillment & Tracking Webhooks", "High", "8"],
        ["5.11", "14-Day Dual-Path Returns (1-1 Exchange vs Refund Clawback) & Disputes", "High", "10"],
        ["5.12", "Two-Stage Commission Engine, Four-Basket Wallet & Row-Locked 10% PIT Payouts", "High", "10"],
        ["5.13", "Cross-Platform Mobile Companion App (Expo SDK 58 — 46 Active Feature Screens)", "High", "7"],
        ["6", "Testing & Quality Assurance", "-", "37"],
        ["6.1", "Automated Unit & Policy Specification Suites (Jest / Node / tsx — 472 Files)", "High", "14"],
        ["6.2", "API Integration, Concurrency & Return State-Machine Verification", "High", "10"],
        ["6.3", "End-to-End System Testing (154 System TCs), Defect Closure & Regression", "High", "9"],
        ["6.4", "User Acceptance Testing (UAT) & Performance Benchmarking", "Medium", "4"],
        ["7", "Release & Final Documentation", "-", "18"],
        ["7.1", "Ubuntu VPS Docker Deployment, Nginx TLS Proxy & Clean Staging Seed", "Medium", "7"],
        ["7.2", "User Guides (Web 5 Roles & Mobile App), Report 5 Excels & Report 7 Thesis", "Medium", "11"],
        ["", "Total", "", "234"],
    ]
    phase_indices = [0, 4, 8, 12, 16, 30, 35, 38]
    tb.add_table(wbs_headers, wbs_rows, [0.55, 3.45, 1.00, 1.20], font_size=8.8,
                 bold_row_indices=phase_indices, shade_row_indices=phase_indices)

    tb.add_heading_3("1.2 Project Objectives")
    tb.add_subheading_label("Overall Objectives")
    tb.add_bullet("Complete and deliver all committed Web Application, Backend API, and Mobile Application modules on schedule between September 07, 2026 and December 30, 2026.")
    tb.add_bullet("Fulfill 100% of the 30 major features (FE-01 to FE-30) and 22 business rules (BR-01 to BR-22) under strict five-role enterprise access control.")
    tb.add_bullet("Guarantee 100% accounting accuracy across minimum floor-price validation, non-stacking two-stage commission settlement (25% ceiling), 14-day return clawback vs. one-to-one exchange preservation, and 10% Personal Income Tax withholding.")
    tb.add_bullet("Achieve 100% pass rate across final regression and acceptance testing with zero unresolved Critical or High severity defects.")

    tb.add_subheading_label("Quality")
    qual_headers = ["#", "Testing Stage", "Test Coverage", "No. of Defects", "% of Defect", "Notes"]
    qual_rows = [
        ["1", "Reviewing", "100% SRS, SDD & Schema artifacts", "6", "15.0%", "Document & schema peer reviews"],
        ["2", "Unit Testing", "100% core domain & financial services", "14", "35.0%", "242 Backend Jest unit specs + FE/Mobile"],
        ["3", "Integration Testing", "100% active REST controllers & DB locks", "12", "30.0%", "15 Supertest E2E suites & row-lock tests"],
        ["4", "System Testing", "100% major features (154 System TCs)", "8", "20.0%", "All Round-1 defects closed in Round 2"],
        ["5", "Acceptance Testing", "100% end-to-end role scenarios", "0", "0.0%", "Verified on seeded staging environment"],
        ["", "Total", "100%", "40", "100.0%", "0 open Critical/High defects at release"],
    ]
    tb.add_table(qual_headers, qual_rows, [0.35, 1.25, 1.45, 0.85, 0.80, 1.50], font_size=8.6,
                 bold_row_indices=[5], shade_row_indices=[5])

    tb.add_subheading_label("Timeliness")
    tb.add_bullet("Milestone Timeliness: 100% of planned project milestones and supervisor reviews completed on schedule.")

    tb.add_subheading_label("Allocated Effort (man-days)")
    tb.add_bullet("Initiating & Planning: 8.5% (20 man-days)")
    tb.add_bullet("Requirement Analysis & System Design: 18.8% (44 man-days)")
    tb.add_bullet("Implementation (Backend, Web & Mobile): 49.2% (115 man-days)")
    tb.add_bullet("Testing & Quality Assurance: 15.8% (37 man-days)")
    tb.add_bullet("Release & Final Documentation: 7.7% (18 man-days)")

    tb.add_heading_3("1.3 Project Risks")
    risk_headers = ["#", "Risk Description", "Impact", "Possibility", "Response Plans"]
    risk_rows = [
        ["1", "Self-referral orders or automated click flooding on referral short links.", "High", "High", "Cross-check buyer ID, phone, and bank against attributed collaborator (forcing 0% commission on match) and enforce dual Redis click rate limits (10 req/s and 60 req/min per IP) with LRU fallback."],
        ["2", "Promotional discounts or KOL coupons reducing net unit selling price below SKU cost floor.", "High", "Medium", "Enforce server-side floorPrice validation on product creation, price promotions, and pro-rata coupon checkout, plus worst-case minSafePrice warnings."],
        ["3", "Concurrent withdrawal requests or simultaneous checkouts causing negative wallet balances or oversold inventory.", "High", "Medium", "Wrap wallet debits in PostgreSQL SELECT ... FOR UPDATE row locks and guard SKU stock decrements with pg_advisory_xact_lock inside ACID transactions."],
        ["4", "Dropped, delayed, or duplicate webhooks from external GHN logistics or PayOS payment gateways.", "High", "Medium", "Verify webhook secrets/HMAC signatures, enforce idempotency keys and GhnTrackingRecord deduplication, and run scheduled status reconciliation jobs."],
        ["5", "Collaborators failing to submit review videos after receiving 0 VND physical product samples.", "Medium", "High", "Enforce per-SKU sample quotas, max 1 sample per product per KOL, and an automated 14-day post-delivery SLA cron that marks overdue requests and locks future borrowing."],
        ["6", "Unilateral modification or deletion of active KOL vanity coupons by Shop Managers.", "Medium", "Medium", "Enforce an Immutable Active Policy locking discount terms once ACTIVE and route emergency suspensions through a System Manager Maker-Checker queue."],
        ["7", "Redis cache unavailability disrupting referral link redirects or AI matchmaking queries.", "High", "Low", "Implement automatic in-memory LRU cache failover in CacheService with a 50ms Redis timeout so redirects continue with zero HTTP 500 errors."],
        ["8", "Requirement drift toward open third-party marketplace features outside corporate scope.", "High", "Medium", "Lock five-role RBAC rules, restrict store/staff creation strictly to System Admin, and verify scope alignment during weekly supervisor reviews."],
    ]
    tb.add_table(risk_headers, risk_rows, [0.35, 1.85, 0.65, 0.75, 2.60], font_size=8.5)

    # ------------------------------------------------------------------
    # 2. Management Approach
    # ------------------------------------------------------------------
    tb.add_heading_2("2. Management Approach")
    tb.add_heading_3("2.1 Project Process")
    proc_img = r'c:\HW\CAPSTONE\docs\diagrams\SCANMS_AGILE_SCRUM_PROCESS.png'
    if os.path.exists(proc_img):
        tb.add_figure(proc_img, "Iterative and Incremental Agile Scrum Process Model", 6.10)

    tb.add_paragraph(
        "The project team adopted an Iterative and Incremental Agile Scrum methodology structured into eight two-week "
        "sprints. This model was selected because SCANMS combines tightly coupled financial rules (two-stage commission "
        "escrow, floor-price enforcement, and 10% tax withholding) with interactive user workflows across both Web and "
        "Mobile clients, requiring early working increments and continuous feedback from the academic supervisor."
    )
    tb.add_paragraph(
        "Each two-week sprint progressed through four disciplined stages: (1) Sprint Planning to prioritize backlog "
        "features, finalize database/API contracts, and estimate task effort; (2) Implementation across NestJS backend "
        "modules, React web pages, and Expo mobile screens supported by 15-minute daily standups; (3) Automated Testing "
        "and Peer Pull-Request Review verifying compilation, linting, and domain invariants; and (4) Sprint Review and "
        "Retrospective demonstrating working increments on staging and incorporating supervisor feedback."
    )

    tb.add_heading_3("2.2 Quality Management")
    tb.add_heading_4("2.2.1 Defect Prevention")
    tb.add_paragraph(
        "Compile-time type safety is enforced across the monorepo using strict TypeScript 5.7.3 on the NestJS backend "
        "and TypeScript 6.0 on both the React Web frontend and Expo Mobile application, complemented by ESLint and "
        "Oxlint static analysis. Runtime request integrity is enforced by NestJS Global ValidationPipe (class-validator "
        "DTOs and Zod 3.25 pipes) on the server and Zod 4.6 schema validation on mobile forms."
    )
    tb.add_heading_4("2.2.2 Code Review")
    tb.add_paragraph(
        "Direct commits to protected branches are prohibited. Every feature or defect fix is submitted via a GitHub "
        "Pull Request and reviewed by at least one peer engineer—with mandatory Team Leader review on Prisma schema "
        "migrations, wallet ledger mutations, and RBAC guards—before merging."
    )
    tb.add_heading_4("2.2.3 Unit & Integration Testing")
    tb.add_paragraph(
        "Automated verification is integrated across 472 core test files in the repository (plus 7 Prisma seed "
        "verification checks): 257 Backend Jest 30 specification suites (242 unit/policy specs—with the local "
        "jest-unit runner passing 2,087 of 2,146 tests across 222/225 active suites and 59 environment-guarded "
        "skips—plus 15 Supertest E2E integration specs), 187 Frontend test files (306 passed, 137 Playwright "
        "browser checks skipped in headless mode, and 2 env fails of 445 checks), and 28 Mobile contract suites "
        "(115/115 tests passing via tsx)."
    )
    tb.add_heading_4("2.2.4 Continuous Improvement")
    tb.add_paragraph(
        "Bi-weekly sprint retrospectives and supervisor reviews continuously strengthened system governance, including "
        "standardizing Exclusive Deal KPIs around clean completed order counts, locking products attached to active "
        "deals, enforcing one store-wide vanity coupon per collaborator per store, and adding Maker-Checker review for "
        "emergency coupon suspensions."
    )

    tb.add_heading_3("2.3 Training Plan")
    trn_headers = ["Training Area", "Participants", "When, Duration", "Waiver Criteria"]
    trn_rows = [
        ["NestJS 11 Modular Architecture, Prisma 7.10 & PostgreSQL Row Locking", "All 4 Members", "Week 1 (3 days)", "Prior completion of a production NestJS + PostgreSQL transactional service."],
        ["React 19, Vite 8, Tailwind CSS 4 & TanStack Query v5", "Thịnh, Tuấn, Quý", "Week 1–2 (3 days)", "Demonstrated delivery of a multi-role TypeScript React SPA."],
        ["React Native 0.88, Expo SDK 58 & SecureStore Authentication", "Tuấn, Thịnh", "Week 2 (3 days)", "Prior experience shipping an Expo Router mobile application."],
        ["GHN API v2, PayOS VietQR, Socket.IO 4.8 & HuggingFace ONNX", "All 4 Members", "Week 2–3 (4 days)", "Mandatory — no waiver due to project-specific sandbox and AI policies."],
    ]
    tb.add_table(trn_headers, trn_rows, [1.95, 1.00, 1.05, 2.20], font_size=8.6)

    # ------------------------------------------------------------------
    # 3. Project Deliverables
    # ------------------------------------------------------------------
    tb.add_heading_2("3. Project Deliverables")
    deliv_headers = ["#", "Deliverable", "Due Date", "Notes"]
    deliv_rows = [
        ["1", "Project Introduction & Proposal", "19/09/2026", "Problem background, existing systems, vision, and project scope."],
        ["2", "Project Management Plan (PMP)", "26/09/2026", "WBS estimation, quality targets, risk register, and responsibility matrix."],
        ["3", "Software Requirement Specification (SRS)", "17/10/2026", "Context diagram, use cases, screen flows, Web/Mobile specs, and NFRs."],
        ["4", "Software Design Description (SDD)", "07/11/2026", "System architecture, package diagrams, 57-table SQL schema, and detailed design."],
        ["5", "Software Testing Documentation (Report 5)", "05/12/2026", "Test strategy, Unit Test workbook, and 154-case System Test Report workbook."],
        ["6", "Release Package & User Guides", "19/12/2026", "Deployed Web/API stack, Android APK build, installation guide, and user manuals."],
        ["7", "Final Project Report (Report 7) & Source Code", "30/12/2026", "Consolidated final thesis report (DOCX/PDF) and tagged monorepo release."],
    ]
    tb.add_table(deliv_headers, deliv_rows, [0.40, 2.15, 1.00, 2.65], font_size=8.8)

    # ------------------------------------------------------------------
    # 4. Responsibility Assignments
    # ------------------------------------------------------------------
    tb.add_heading_2("4. Responsibility Assignments")
    tb.add_paragraph("D~Do; R~Review; S~Support; I~Informed; <blank>- Omitted")
    resp_headers = ["Responsibility", "ThangNT SE184251", "ThinhPX SE184527", "TuanND SE182540", "QuyNP SE180104"]
    resp_rows = [
        ["Project Planning, Progress Tracking & Supervisor Liaison", "D", "S", "S", "S"],
        ["Requirement Analysis & SRS Documentation", "R", "D", "D", "D"],
        ["System Architecture & PostgreSQL Database Design", "D", "S", "S", "R"],
        ["UI/UX Design System (Warm Sand & Gold) & Shared Components", "D", "D", "S", "I"],
        ["Authentication, 5-Role RBAC, Store Provisioning & eKYC Modules", "D", "R", "I", "I"],
        ["2-Tier Product Catalog, Floor-Price Guard & Price Moderation", "R", "D", "I", "S"],
        ["4-Axis AI Partner Matchmaking, Realtime Chat & Exclusive Deals", "R", "D", "S", "I"],
        ["14-Day Sample SLA, Smart Links/QR & Store-Wide KOL Coupons", "S", "R", "D", "I"],
        ["Authenticated Checkout, Anti-Self-Referral & PayOS Payment", "R", "I", "D", "S"],
        ["GHN Multi-Warehouse Logistics & 14-Day Return/Clawback Engine", "R", "I", "S", "D"],
        ["Two-Stage Commission Settlement, Row-Locked Payouts & 10% PIT", "D", "I", "S", "R"],
        ["Mobile Companion Application (Expo SDK 58 — 46 Active Screens)", "R", "S", "D", "S"],
        ["Automated Unit, Integration & System Test Execution", "D", "D", "D", "D"],
        ["VPS Docker Deployment, Staging Seed & Final Report Packaging", "D", "S", "S", "S"],
    ]
    tb.add_table(resp_headers, resp_rows, [2.80, 0.85, 0.85, 0.85, 0.85], font_size=8.6)

    # ------------------------------------------------------------------
    # 5. Project Communications
    # ------------------------------------------------------------------
    tb.add_heading_2("5. Project Communications")
    tb.add_heading_3("5.1 Communication Plan")
    comm_headers = ["Communication Item", "Who/ Target", "Purpose", "When, Frequency", "Type, Tool, Method(s)"]
    comm_rows = [
        ["Daily Standup Sync", "All 4 Team Members", "Track daily task progress, align API/UI changes, and resolve blockers.", "Daily (15 minutes)", "Online voice meeting via Discord / Zalo"],
        ["Sprint Planning & Retrospective", "All 4 Team Members", "Select sprint backlog items, review completed features, and refine QA process.", "Every 2 weeks (Start/End of Sprint)", "In-person campus meeting & GitHub Projects"],
        ["Weekly Supervisor Review", "Supervisor & Project Team", "Demonstrate sprint increments, review architecture/docs, and collect feedback.", "Weekly (scheduled slot)", "In-person at FPTU HCM or Google Meet + Email"],
        ["Code & Schema Review", "Author & Peer Reviewers", "Verify code quality, financial invariants, RBAC rules, and automated CI status.", "On every Pull Request", "GitHub Pull Requests & GitHub Actions"],
        ["Emergency Blocker Escalation", "Team Leader & Affected Owners", "Resolve critical integration, database migration, or sandbox outage issues.", "Ad-hoc (within 2 hours)", "Direct call / Zalo group & Discord screen share"],
    ]
    tb.add_table(comm_headers, comm_rows, [1.15, 1.05, 1.65, 1.05, 1.30], font_size=8.5)

    tb.add_heading_3("5.2 External Interface")
    ext_headers = ["Function", "Contact Person (name, position)", "Contact address (email, telephone)", "Responsibility"]
    ext_rows = [
        ["Academic Supervision", "Tôn Thất Hoàng Minh, Lecturer", "minhtth5@fpt.edu.vn, 0936668995", "Reviews project scope, architecture, milestone deliverables, and final thesis defense readiness."],
        ["Project Leadership & Primary Liaison", "Nguyễn Thành Thắng, Team Leader", "thangntse184251@fpt.edu.vn, 0966823637", "Coordinates supervisor meetings, submits official reports, and manages cloud/database infrastructure."],
        ["Catalog & AI/Chat Technical Contact", "Phan Xuân Thịnh, Team Member", "thinhpxse184527@fpt.edu.vn, 0945645753", "Manages product variant pricing, Socket.IO real-time messaging, and AI matchmaking integration."],
        ["Mobile & Payment Gateway Contact", "Nguyễn Đình Tuấn, Team Member", "tuanndse182540@fpt.edu.vn, 0787664860", "Maintains PayOS VietQR checkout sandbox, attribution assets, and Expo Mobile Companion builds."],
        ["Logistics & Return Integration Contact", "Nguyễn Phú Quý, Team Member", "quynpse180104@fpt.edu.vn, 0766824448", "Maintains GHN Express API v2 warehouse credentials, shipping webhooks, and return workflows."],
    ]
    tb.add_table(ext_headers, ext_rows, [1.20, 1.45, 1.65, 1.90], font_size=8.5)

    # ------------------------------------------------------------------
    # 6. Configuration Management
    # ------------------------------------------------------------------
    tb.add_heading_2("6. Configuration Management")
    tb.add_heading_3("6.1 Document Management")
    tb.add_paragraph(
        "Project documentation, UML/ERD diagrams, test workbooks, and release guides are maintained under version "
        "control inside the repository docs/ directory and synchronized to a shared team Google Drive workspace:"
    )
    tb.add_bullet("All formal deliverables follow FPT University naming conventions (e.g., FA26SE032_Report5_UnitTest.xlsx, FA26SE032_Report5_TestReport.xlsx, and FA26SE032_HCM_GFA26SE032_Report7_Final_Project_Report.docx).")
    tb.add_bullet("Major specification revisions are reviewed by the Team Leader prior to supervisor submission to guarantee consistency between documentation and the live codebase.")

    tb.add_heading_3("6.2 Source Code Management")
    tb.add_bullet("All Backend (backend/), Web Frontend (frontend/), Mobile Application (Mobile/), and deployment (deploy/) source code is hosted in a unified GitHub monorepo.")
    tb.add_bullet("Branching follows a structured workflow: main holds tagged release-ready builds, dev integrates peer-reviewed sprint features, and short-lived feat/* or fix/* branches isolate individual tasks.")
    tb.add_bullet("Commits adhere to Conventional Commits (feat:, fix:, refactor:, test:, docs:), and GitHub Actions validates TypeScript compilation and automated test suites before merge.")
    tb.add_bullet("Database schema evolution is versioned strictly through timestamped Prisma migration files in backend/prisma/migrations/, accompanied by deterministic seed scripts (backend/prisma/seed.ts).")

    tb.add_heading_3("6.3 Tools & Infrastructures")
    tools_headers = ["Category", "Tools / Infrastructure"]
    tools_rows = [
        ["Backend Framework & Runtime", "Node.js v20 LTS, NestJS v11.0.1, TypeScript v5.7.3, Socket.IO v4.8.1, @nestjs/schedule"],
        ["Web Frontend", "React v19.2.7, Vite v8.1.0, Tailwind CSS v4.3.3, TypeScript v6.0, TanStack Query v5, Recharts"],
        ["Mobile Application", "React Native v0.88.1, Expo SDK 58, React v19.3, TypeScript v6.0, Expo SecureStore, Zod v4.6.7"],
        ["Database, ORM & Cache", "PostgreSQL (Supabase Managed Cloud & Docker postgres:15-alpine), Prisma ORM v7.10.0, Redis v7 Alpine (ioredis v6.0.0)"],
        ["AI & External Integrations", "@huggingface/transformers v3.8.1 (ONNX), GHN Express API v2, PayOS / VietQR, BIDV / Napas 24/7 Sandbox, Cloudinary CDN, Gmail SMTP"],
        ["Testing & Quality Assurance", "Jest v30.0.0, Supertest v7.0.0, Node.js Test Runner, Playwright v1.65.1, tsx v4.23.15, ESLint, Oxlint"],
        ["IDE, Design & Version Control", "Visual Studio Code, Draw.io / SVG UML Engine, Postman, Swagger OpenAPI, Git & GitHub Actions"],
        ["Deployment Infrastructure", "Ubuntu 24.04 LTS VPS, Docker Compose, Caddy 2 (automatic HTTPS TLS), Nginx SPA Server"],
    ]
    tb.add_table(tools_headers, tools_rows, [1.85, 4.35], font_size=8.8)

    print("Chapter II completed successfully.")
