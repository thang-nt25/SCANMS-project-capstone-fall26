"""
Chapter I: Project Introduction — 100% Aligned with FPT University Report 7 Templates (4488 & 8572).
- 1.1 Project Information: Exact 4 native bullets (Project name, Project code, Group code, Software type).
- 1.2 Project Team: Exact 4-column table ['Full Name', 'Role', 'Email', 'Mobile'] starting with Lecturer + 4 members (100% real emails & phone numbers).
- 2. Product Background: Clean business prose + native bullets (no code identifiers).
- 3. Existing Systems: 3.1, 3.2, 3.3 with Brief Description, System Link, System Actors, Main Features, Pros, Cons (NO invented comparison table).
- 4. Business Opportunity & 5. Software Product Vision: Clean business & Moore's Vision statement (NO WF-01..05).
- 6.1 Major Features: Clean role-grouped FE-01..FE-30 native bullet list (NO tables, NO WF-01..05).
- 6.2 Limitations & Exclusions: LI-01..LI-07 and EX-01..EX-05 native bullets.
"""

from template_builder import TemplateBuilder


def build_front_matter_and_chapter1(tb: TemplateBuilder):
    print("Building Chapter I: Project Introduction...")
    tb.add_page_break()
    tb.add_heading_1("I. Project Introduction")

    # ------------------------------------------------------------------
    # 1. Overview
    # ------------------------------------------------------------------
    tb.add_heading_2("1. Overview")
    tb.add_heading_3("1.1 Project Information")
    tb.add_bullet("Sales Collaborator and Affiliate Network Management System (SCANMS)", bold_prefix="Project name:")
    tb.add_bullet("FA26SE032", bold_prefix="Project code:")
    tb.add_bullet("GFA26SE032", bold_prefix="Group code:")
    tb.add_bullet("Web Application and Mobile Application", bold_prefix="Software type:")

    tb.add_heading_3("1.2 Project Team")
    team_headers = ["Full Name", "Role", "Email", "Mobile"]
    team_rows = [
        ["Tôn Thất Hoàng Minh", "Lecturer", "minhtth5@fpt.edu.vn", "0936668995"],
        ["Nguyễn Thành Thắng", "Leader", "thangntse184251@fpt.edu.vn", "0966823637"],
        ["Phan Xuân Thịnh", "Member", "thinhpxse184527@fpt.edu.vn", "0945645753"],
        ["Nguyễn Đình Tuấn", "Member", "tuanndse182540@fpt.edu.vn", "0787664860"],
        ["Nguyễn Phú Quý", "Member", "quynpse180104@fpt.edu.vn", "0766824448"],
    ]
    tb.add_table(team_headers, team_rows, [1.80, 1.00, 2.20, 1.20], font_size=9.5)

    # ------------------------------------------------------------------
    # 2. Product Background
    # ------------------------------------------------------------------
    tb.add_heading_2("2. Product Background")
    tb.add_paragraph(
        "In Vietnam's rapidly growing Direct-to-Consumer (D2C) retail market, multi-brand enterprises increasingly "
        "rely on external Sales Collaborators, Key Opinion Leaders (KOLs), and Key Opinion Consumers (KOCs) to drive "
        "product discovery and customer conversions across cosmetics, activewear, health nutrition, and smart home "
        "living. However, retail enterprises operating multiple internal brand stores face severe operational, "
        "commercial, and accounting challenges when managing external creator networks through open third-party "
        "marketplaces or manual spreadsheets:"
    )
    tb.add_bullet(
        "Open e-commerce marketplaces charge combined commission, payment processing, and promotional fees of 12% to "
        "22% while retaining customer relationship ownership, significantly eroding corporate brand margins.",
        bold_prefix="High Marketplace Commission Leakage:"
    )
    tb.add_bullet(
        "Uncontrolled stacking of store discounts, platform subsidies, and public vouchers frequently pushes net "
        "selling prices below product unit costs, undermining brand pricing discipline.",
        bold_prefix="Price Erosion and Below-Floor Discounting:"
    )
    tb.add_bullet(
        "Cookie-only affiliate tracking without verified partner identity checks exposes enterprises to self-referral "
        "abuse, automated click flooding, and disputed conversion attribution.",
        bold_prefix="Attribution Opacity and Self-Referral Fraud:"
    )
    tb.add_bullet(
        "Creators face opaque 30-to-60-day payout delays, while enterprises lack automated commission clawback when "
        "customers return orders for refunds—or unfairly penalize creators when couriers damage parcels that are "
        "simply exchanged one-for-one.",
        bold_prefix="Delayed Settlement and Unfair Return Reconciliation:"
    )
    tb.add_bullet(
        "Sending free physical product samples to reviewers via ad-hoc chat messages and spreadsheets results in high "
        "sample loss because there is no automated post-delivery review deadline or borrowing lock.",
        bold_prefix="Unmonitored Product Sample Sponsorships:"
    )
    tb.add_paragraph(
        "To resolve these challenges, the Sales Collaborator and Affiliate Network Management System (SCANMS) provides "
        "a centralized enterprise platform where corporate stores and store managers are administered internally, while "
        "external collaborators are onboarded through identity verification, matched to products via artificial "
        "intelligence, engaged through real-time negotiation chat, equipped with exclusive attribution tools, and "
        "compensated through a transparent two-stage commission and tax-compliant payout ledger."
    )

    # ------------------------------------------------------------------
    # 3. Existing Systems
    # ------------------------------------------------------------------
    tb.add_heading_2("3. Existing Systems")
    tb.add_paragraph(
        "Several affiliate and creator marketing platforms currently operate in Vietnam. Below is an analysis of three "
        "representative systems and their limitations relative to an in-house multi-brand enterprise model:"
    )

    tb.add_heading_3("3.1 Shopee Affiliate Program")
    tb.add_subheading_label("Brief Description")
    tb.add_paragraph(
        "Shopee Affiliate Program is an open marketplace affiliate network that enables content creators and publishers "
        "to generate referral links for millions of third-party seller listings and earn category-based commissions."
    )
    tb.add_subheading_label("System Link")
    tb.add_paragraph("https://affiliate.shopee.vn/")
    tb.add_subheading_label("System Actors")
    tb.add_bullet("Marketplace Administrators")
    tb.add_bullet("External Third-Party Sellers")
    tb.add_bullet("Affiliate Publishers (KOLs / KOCs)")
    tb.add_bullet("Online Shoppers")
    tb.add_subheading_label("Main Features")
    tb.add_bullet("Referral short-link generation across marketplace product listings.")
    tb.add_bullet("Cookie-based conversion tracking and click analytics dashboard.")
    tb.add_bullet("Category-tiered commission calculation and monthly payout processing.")
    tb.add_subheading_label("Pros")
    tb.add_bullet("Large existing buyer base and wide product catalog coverage.")
    tb.add_bullet("Automated referral link generation and standardized monthly reporting.")
    tb.add_subheading_label("Cons")
    tb.add_bullet("Designed for open third-party sellers rather than a single enterprise governing multiple internal brand divisions.")
    tb.add_bullet("No SKU-level minimum floor-price guard to prevent stacked vouchers from cutting below brand unit margins.")
    tb.add_bullet("No real-time bilateral deal negotiation chat or two-stage KPI escrow between store managers and creators.")
    tb.add_bullet("Long 30-to-45-day payout cycles and no built-in 14-day product sample review SLA enforcement.")

    tb.add_heading_3("3.2 TikTok Shop Creator Center")
    tb.add_subheading_label("Brief Description")
    tb.add_paragraph(
        "TikTok Shop Creator Center connects short-video creators with merchant catalogs for in-video product tagging, "
        "sample requests, and order-linked affiliate commissions inside the TikTok ecosystem."
    )
    tb.add_subheading_label("System Link")
    tb.add_paragraph("https://creator.tiktokshop.com/")
    tb.add_subheading_label("System Actors")
    tb.add_bullet("Platform Operators")
    tb.add_bullet("External Merchants")
    tb.add_bullet("Short-Video Creators")
    tb.add_bullet("In-App Buyers")
    tb.add_subheading_label("Main Features")
    tb.add_bullet("Open and targeted creator collaboration plans.")
    tb.add_bullet("In-app creator sample request and approval workflow.")
    tb.add_bullet("Order-attributed creator commission tracking and wallet withdrawals.")
    tb.add_subheading_label("Pros")
    tb.add_bullet("Seamless integration with short-form video content and high impulse conversion rates.")
    tb.add_bullet("Built-in sample request workflow between merchants and creators.")
    tb.add_subheading_label("Cons")
    tb.add_bullet("High platform transaction fees and dependency on external platform algorithms and policies.")
    tb.add_bullet("Lacks executive corporate escalation controls when store managers negotiate high-rate creator deals.")
    tb.add_bullet("Does not distinguish courier-damaged one-to-one product replacements from full customer refunds during commission reconciliation.")

    tb.add_heading_3("3.3 Ecomobi Passio")
    tb.add_subheading_label("Brief Description")
    tb.add_paragraph(
        "Ecomobi Passio is a regional social-selling and affiliate brokerage platform providing influencers with "
        "personal bio-link pages and cross-marketplace affiliate tracking."
    )
    tb.add_subheading_label("System Link")
    tb.add_paragraph("https://passio.eco/")
    tb.add_subheading_label("System Actors")
    tb.add_bullet("Network Account Managers")
    tb.add_bullet("Partner Brands")
    tb.add_bullet("Content Creators and Influencers")
    tb.add_bullet("Referred Customers")
    tb.add_subheading_label("Main Features")
    tb.add_bullet("Personal creator bio-link storefront builder.")
    tb.add_bullet("Multi-campaign click and conversion analytics.")
    tb.add_bullet("Consolidated creator commission withdrawals with tax withholding.")
    tb.add_subheading_label("Pros")
    tb.add_bullet("Rapid onboarding for micro-influencers and unified click reporting across social channels.")
    tb.add_bullet("Supports domestic bank payouts for Vietnamese creators.")
    tb.add_subheading_label("Cons")
    tb.add_bullet("Operates as an external intermediary broker, adding agency margin overhead.")
    tb.add_bullet("Decoupled from internal warehouse inventory, real-time domestic carrier webhooks, and first-party return inspection.")
    tb.add_bullet("No integrated bilateral deal negotiation chat or corporate multi-store general ledger reconciliation.")

    # ------------------------------------------------------------------
    # 4. Business Opportunity
    # ------------------------------------------------------------------
    tb.add_heading_2("4. Business Opportunity")
    tb.add_paragraph(
        "Developing an in-house multi-store collaborator and affiliate management platform creates substantial "
        "operational and financial value for multi-brand D2C enterprises and their partner creators:"
    )
    tb.add_bullet(
        "By routing creator-referred customers through a first-party attribution storefront rather than third-party "
        "marketplaces, the enterprise eliminates external platform take-rates and reallocates margin directly into "
        "transparent collaborator commissions capped at 25%.",
        bold_prefix="Direct Margin Retention and Controlled Commission Ceiling:"
    )
    tb.add_bullet(
        "Enforcing a mandatory minimum floor price on every product variant guarantees that neither promotional price "
        "adjustments nor exclusive collaborator coupons can erode store gross margins below approved thresholds.",
        bold_prefix="Guaranteed Product Margin Protection:"
    )
    tb.add_bullet(
        "Separating collaborator earnings into a guaranteed Stage 1 standard commission (10% base plus tier bonus, "
        "unlocked 14 days after delivery) and a conditional Stage 2 exclusive deal bonus (unlocked upon meeting "
        "committed order targets) rewards top creators fairly while protecting corporate marketing budgets.",
        bold_prefix="Performance-Aligned Two-Stage Collaborator Compensation:"
    )
    tb.add_bullet(
        "Integrating domestic carrier tracking, 14-day return arbitration, automatic refund clawback, one-to-one "
        "exchange commission protection, and 10% personal income tax withholding into one double-entry ledger "
        "eliminates manual accounting reconciliation errors.",
        bold_prefix="End-to-End Financial Auditability:"
    )

    # ------------------------------------------------------------------
    # 5. Software Product Vision
    # ------------------------------------------------------------------
    tb.add_heading_2("5. Software Product Vision")
    tb.add_paragraph(
        "For multi-brand Direct-to-Consumer retail enterprises that manage multiple internal brand stores and external "
        "creator networks, the Sales Collaborator and Affiliate Network Management System (SCANMS) is an enterprise "
        "Web and Mobile collaborator and affiliate management platform that centralizes partner identity verification, "
        "minimum floor-price catalog governance, AI-assisted creator matchmaking, real-time deal and coupon "
        "negotiation, 14-day product sample tracking, first-party order attribution, carrier fulfillment, and "
        "two-stage commission settlement. Unlike open third-party e-commerce marketplaces or external affiliate "
        "brokers, SCANMS keeps store ownership and margin governance strictly inside the enterprise while providing "
        "collaborators with mobile-ready marketing tools, fair return-vs-exchange protection, and auditable bank "
        "payouts."
    )

    # ------------------------------------------------------------------
    # 6. Project Scope & Limitations
    # ------------------------------------------------------------------
    tb.add_heading_2("6. Project Scope & Limitations")
    tb.add_heading_3("6.1 Major Features")
    tb.add_paragraph(
        "SCANMS provides 30 major functional features across its Web Application and Mobile Application, organized by "
        "system actor and operational responsibility:"
    )

    tb.add_subheading_label("Common & Platform-Wide Features")
    tb.add_bullet("Multi-role account registration with 6-digit Email OTP verification, Argon2id password security, Google OAuth sign-in, and role-based access control across five standardized user roles.", bold_prefix="FE-01:")
    tb.add_bullet("Personal profile management, password recovery and update, delivery address book management, and real-time multi-channel notifications across Web and Mobile.", bold_prefix="FE-02:")
    tb.add_bullet("Real-time 1-on-1 messaging between Shop Managers and Collaborators supporting text, high-definition images, videos, PDF briefs, and interactive deal/coupon cards.", bold_prefix="FE-03:")
    tb.add_bullet("Cross-platform Mobile Companion Application providing on-the-go workspace synchronization for Collaborators, Customers, and internal operations staff.", bold_prefix="FE-04:")

    tb.add_subheading_label("Customer Features")
    tb.add_bullet("First-party brand storefront browsing, keyword and category search, two-tier product variant selection, product wishlist, and persistent shopping cart.", bold_prefix="FE-05:")
    tb.add_bullet("Application of active store-wide KOL Exclusive Coupons at checkout with real-time discount validation.", bold_prefix="FE-06:")
    tb.add_bullet("Authenticated customer checkout supporting PayOS / VietQR online payment, Cash on Delivery (COD), Customer Shopping Wallet payment, and anti-self-referral validation.", bold_prefix="FE-07:")
    tb.add_bullet("Real-time Giao Hang Nhanh (GHN) shipment tracking, pre-shipment order cancellation, and verified post-delivery product reviews.", bold_prefix="FE-08:")
    tb.add_bullet("14-day after-sales return and one-to-one damaged-item exchange requests with condition photos, unboxing video upload, dispute escalation, and customer wallet balance management.", bold_prefix="FE-09:")

    tb.add_subheading_label("Collaborator (KOL / KOC) Features")
    tb.add_bullet("Electronic Know Your Customer (eKYC) onboarding submission with 12-digit Citizen ID photos, beneficiary bank account details, and social media channel ownership proofs.", bold_prefix="FE-10:")
    tb.add_bullet("Corporate store partnership requests, monthly tier progression tracking (Bronze 10%, Silver 11%, Gold 12%, Diamond 13%), and conversion analytics dashboard.", bold_prefix="FE-11:")
    tb.add_bullet("Bilateral Exclusive Deal proposal and counter-offer negotiation with Shop Managers specifying commission rate (up to 25%), target order KPI, and commitment duration.", bold_prefix="FE-12:")
    tb.add_bullet("Zero-cost physical product sample requests and public review video link submission within a tracked 14-day post-delivery SLA countdown.", bold_prefix="FE-13:")
    tb.add_bullet("Cryptographically signed referral short-link generation, downloadable dynamic vector QR codes, and real-time click-to-order attribution tracking.", bold_prefix="FE-14:")
    tb.add_bullet("Store-wide KOL Exclusive Vanity Coupon code proposal (maximum one active or pending coupon per collaborator per store) integrated directly with store chat.", bold_prefix="FE-15:")
    tb.add_bullet("Segregated wallet ledger monitoring (Available Balance, 14-Day Standard Hold, Conditional KPI Deal Escrow, and Queued Withdrawals) and bank withdrawal requests with 10% PIT preview.", bold_prefix="FE-16:")

    tb.add_subheading_label("Shop Manager Features")
    tb.add_bullet("In-house store profile configuration, locked category verification, and satellite GHN warehouse origin management.", bold_prefix="FE-17:")
    tb.add_bullet("Two-tier product variant catalog management with unique SKU/EAN-13 validation, mandatory minimum floor-price protection, and active-deal product locking.", bold_prefix="FE-18:")
    tb.add_bullet("Time-bound product price promotion proposals validated against SKU minimum floor prices.", bold_prefix="FE-19:")
    tb.add_bullet("Four-axis AI collaborator matchmaking radar ranking verified creators by category fit, conversion rate, tier/social reach, and price compatibility.", bold_prefix="FE-20:")
    tb.add_bullet("Autonomous approval of Exclusive Deals up to 16% and store-wide KOL Coupons up to 10% (with automatic escalation of higher rates to System Admin) plus coupon suspension requests.", bold_prefix="FE-21:")
    tb.add_bullet("Zero-cost sample approval, GHN sample/order parcel dispatch, submitted review video verification, one-to-one replacement dispatch, and auxiliary monthly reward policy setup.", bold_prefix="FE-22:")

    tb.add_subheading_label("System Manager Features")
    tb.add_bullet("Maker-Checker verification of pending Collaborator eKYC dossiers and social channel proofs, activating verified partners at Bronze Tier (10%).", bold_prefix="FE-23:")
    tb.add_bullet("Compliance moderation of newly created store products, thin-margin floor-price promotions, and flagged customer product reviews.", bold_prefix="FE-24:")
    tb.add_bullet("Arbitration of escalated 14-day customer return disputes (distinguishing one-to-one replacement from refund clawback), sample SLA appeals, and Maker-Checker coupon suspension requests.", bold_prefix="FE-25:")
    tb.add_bullet("Daily audit and disbursement of collaborator withdrawal requests, enforcing flat 10% Personal Income Tax withholding, BIDV/Napas 24/7 sandbox execution, and batch export.", bold_prefix="FE-26:")

    tb.add_subheading_label("System Admin Features")
    tb.add_bullet("Exclusive provisioning of corporate In-House Stores (with locked product categories and GHN warehouses) and appointment of internal Shop Manager and System Manager personnel.", bold_prefix="FE-27:")
    tb.add_bullet("Mandatory executive approval or rejection of high-rate Exclusive Deals (> 16% up to the 25% system ceiling) and high-discount KOL Coupons (> 10% up to 20%).", bold_prefix="FE-28:")
    tb.add_bullet("Configuration of system-wide collaborator tier rules and auxiliary monthly milestone commission rules.", bold_prefix="FE-29:")
    tb.add_bullet("Executive multi-store financial ledger reconciliation, AI anti-fraud alert monitoring (self-referral and click-flood detection), and immutable security audit log inspection.", bold_prefix="FE-30:")

    tb.add_heading_3("6.2 Limitations & Exclusions")
    tb.add_heading_4("Limitations")
    tb.add_bullet("All product pricing, commission calculations, wallet balances, tax deductions, and payout transactions operate exclusively in Vietnamese Dong (VND).", bold_prefix="LI-01:")
    tb.add_bullet("Parcel fee estimation, waybill generation, and delivery webhook tracking are integrated exclusively with Giao Hang Nhanh (GHN) domestic logistics across Vietnam.", bold_prefix="LI-02:")
    tb.add_bullet("Online customer payments use PayOS / VietQR, while automated collaborator bank transfers execute against the BIDV / Napas 24/7 sandbox environment without live commercial bank mTLS certificates.", bold_prefix="LI-03:")
    tb.add_bullet("Google OAuth sign-in requires the deployed domain origin to be whitelisted in the external Google Cloud OAuth client configuration.", bold_prefix="LI-04:")
    tb.add_bullet("Real-time negotiation chat, live carrier tracking, and mobile workspace synchronization require an active internet connection; offline transaction queuing is not supported.", bold_prefix="LI-05:")
    tb.add_bullet("Verification of collaborator sample review videos relies on Shop Manager inspection of submitted public TikTok, YouTube, or Facebook URLs within the 14-day SLA rather than automated external social-API scraping.", bold_prefix="LI-06:")
    tb.add_bullet("User interfaces on Web and Mobile are localized primarily for domestic Vietnamese retail and creator operations.", bold_prefix="LI-07:")

    tb.add_heading_4("Exclusions")
    tb.add_bullet("External third-party shop self-registration, customer-to-merchant account upgrades, and merchant revenue withdrawal wallets are excluded; all stores and Shop Managers are internal corporate entities created solely by System Admin.", bold_prefix="EX-01:")
    tb.add_bullet("Public shop vouchers, platform-wide vouchers, free-shipping vouchers, and multi-voucher stacking are excluded; the system supports only store-wide KOL Exclusive Coupons.", bold_prefix="EX-02:")
    tb.add_bullet("A standalone static digital asset repository is excluded because high-definition product images, videos, and briefs are exchanged directly inside real-time negotiation chat threads.", bold_prefix="EX-03:")
    tb.add_bullet("Mass broadcast promotional campaigns across unrelated stores and in-app live-streaming video broadcasting servers are excluded from the core system scope.", bold_prefix="EX-04:")
    tb.add_bullet("Cross-border international shipping, customs duties, and multi-currency foreign exchange conversion are excluded.", bold_prefix="EX-05:")

    print("Chapter I completed successfully.")
