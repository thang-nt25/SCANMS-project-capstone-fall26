"""Streamlined, Defense-Aligned FPT Use Case Descriptions (UC-01 .. UC-54) across all 5 SCANMS workflows."""

USE_CASE_DESCRIPTIONS = [
    # --- Group A: Common Authentication & Guest Discovery (UC-01 .. UC-11) ---
    ["UC-01", "View Profile", "Authenticated User", "Displays active account identity, role badges, eKYC verification status, and linked store or social metadata."],
    ["UC-02", "Update Profile", "Authenticated User", "Updates personal display name, bio, notification settings, and profile avatar stored on Cloudinary CDN."],
    ["UC-03", "Change Password", "Authenticated User", "Verifies current password credentials and rotates the persisted Argon2id password hash cleanly."],
    ["UC-04", "Log Out", "Authenticated User", "Invalidates the active JWT session across Web and Mobile workspace storage."],
    ["UC-05", "Sign In", "Guest (Visitor)", "Authenticates Customer, Collaborator, Shop Manager, System Manager, or System Admin via normalized email or phone credentials."],
    ["UC-06", "Sign In with Google", "Guest (Visitor)", "Exchanges a verified Google OAuth ID token to sign in or provision an authenticated buyer session."],
    ["UC-07", "Sign Up Account", "Guest (Visitor)", "Registers a new verified Customer account secured by Argon2id hashing and 6-digit email OTP verification."],
    ["UC-08", "Forgot Password", "Guest (Visitor)", "Dispatches a time-limited 6-digit recovery OTP via SMTP to reset forgotten login credentials."],
    ["UC-09", "Verify Email OTP", "Guest (Visitor)", "Validates the Redis-backed 6-digit OTP code while enforcing a 5-attempt brute-force lockout guard."],
    ["UC-10", "Browse & Search Products", "Guest (Visitor), Customer", "Explores the four corporate in-house stores and filters approved SKUs by keyword, category, store, and price range."],
    ["UC-11", "View Product Details", "Guest (Visitor), Customer", "Inspects high-resolution product media, 2-tier variant attributes, live inventory counts, and verified buyer reviews."],

    # --- Group B: First-Party Checkout, Orders & Upgrade (UC-12 .. UC-19) ---
    ["UC-12", "Shop via Smart Link / QR", "Customer", "Resolves cryptographically signed /r/:shortCode links or QR scans with 30-day Last-Click attribution cookie persistence."],
    ["UC-13", "Manage Shopping Cart", "Customer", "Adds, updates, or removes 2-tier SKU items in the server-synchronized shopping cart grouped by corporate store."],
    ["UC-14", "Place Order", "Customer", "Creates an idempotent SalesOrder with live GHN shipping fee calculation and verified attribution metadata."],
    ["UC-15", "Apply KOL Vanity Coupon", "Customer", "Validates a single store-wide exclusive KOL promo code (e.g., NHISORA26) within expiry, quota, and floorPrice limits."],
    ["UC-16", "Pay via PayOS or COD", "Customer", "Completes checkout via PayOS EMVCo VietQR bank transfer webhook confirmation or Cash on Delivery."],
    ["UC-17", "Check Anti-Self-Referral", "Customer", "Detects when a buyer's account matches the referring KOL and automatically zeroes order commission to block self-purchase fraud."],
    ["UC-18", "View Orders & Track GHN", "Customer", "Monitors itemized order status, real-time GHN parcel tracking timelines, and the remaining 14-day return eligibility window."],
    ["UC-19", "Submit KOL eKYC Upgrade", "Customer", "Submits 12-digit Citizen ID images, beneficiary bank coordinates, and social channel ownership proofs to become a Collaborator."],

    # --- Group C: Corporate Store Governance & Executive Escalation (UC-20 .. UC-24) ---
    ["UC-20", "Provision In-House Stores", "System Admin", "Creates corporate brand stores enforcing category locks, 10% base commission, and dedicated GHN satellite pickup warehouses."],
    ["UC-21", "Appoint Internal Staff", "System Admin", "Provisions SHOP_MANAGER and SYSTEM_MANAGER accounts assigned strictly to corporate stores without public shop self-signup."],
    ["UC-22", "Audit Executive Financial Ledger", "System Admin", "Reviews multi-store GMV, segregated escrow balances, 10% PIT withholdings, net payouts, and executive ledger tabs."],
    ["UC-23", "Approve Escalated Deal (>16%-25%)", "System Admin", "Audits and approves high-rate Exclusive Deal proposals exceeding 16% commission up to the hard 25% enterprise ceiling."],
    ["UC-24", "Approve Escalated Coupon (>10%-20%)", "System Admin", "Reviews and approves high-discount KOL vanity coupons (>10% up to 20% ceiling) against SKU floorPrice protection."],

    # --- Group D: System Manager Compliance, Moderation & Arbitration (UC-25 .. UC-31) ---
    ["UC-25", "Moderate KOL eKYC", "System Manager", "Inspects pending eKYC dossiers, verifying 12-digit Citizen ID, bank holder match, and social channel ownership under Maker-Checker control."],
    ["UC-26", "Approve / Reject eKYC", "System Manager", "Activates verified partners at Bronze Tier (10%) with an initialized wallet or rejects incomplete dossiers with mandatory written feedback."],
    ["UC-27", "Moderate New Products", "System Manager", "Audits DRAFT products, thin-margin alerts relative to floorPrice, and category locks before activating SKUs for storefront and affiliate use."],
    ["UC-28", "Arbitrate Sample SLA (14D)", "System Manager", "Resolves appealed or overdue 14-day sample video review disputes (FORCE_COMPLETE, UPHOLD_REVISION, CONFIRM_VIOLATION, EXTEND_DEADLINE)."],
    ["UC-29", "Arbitrate Return Dispute", "System Manager", "Reviews escalated 14-day customer return claims and unboxing video proof under independent platform oversight."],
    ["UC-30", "Rule 1-1 Exchange vs Clawback", "System Manager", "Approves 1-to-1 replacement reshipment (preserving 100% KOL pay) or triggers pro-rata refund commission Clawback and KPI decrement."],
    ["UC-31", "Approve Payout & Transfer Bank", "System Manager", "Audits queued >= 200,000 VND withdrawal requests and executes 90% net interbank transfers via BIDV / Napas 24/7."],

    # --- Group E: Store Catalog, AI Radar, Bilateral Deals & Shared Operations (UC-32 .. UC-43) ---
    ["UC-32", "Validate Floor Price", "Shop Manager, Customer", "Blocks selling prices below mandatory variant floorPrice, warns on thin margins below minSafePrice, and guards coupon discounts."],
    ["UC-33", "Manage 2-Tier Products", "Shop Manager", "Builds category-locked products and 2-tier SKU variant matrices with floorPrice protection and mandatory affiliate auto-enablement."],
    ["UC-34", "Run AI KOC Matchmaking", "Shop Manager", "Scores compatible KOL/KOC partners across 4 axes (Category Fit, Conversion Rate, Social Reach, Price Fit) and invites matches to chat."],
    ["UC-35", "Manage Store Orders & GHN", "Shop Manager", "Confirms store orders, books non-duplicate GHN Express waybills via advisory lock, and tracks multi-warehouse fulfillment."],
    ["UC-36", "Approve Exclusive Deal (<=16%)", "Shop Manager", "Directly reviews and approves bilateral Exclusive Deals up to 16% commission (automatically escalating >16% to System Admin)."],
    ["UC-37", "Approve KOL Coupon (<=10%)", "Shop Manager", "Directly activates KOL vanity coupons offering 3%-10% discount while escalating >10%-20% requests to System Admin."],
    ["UC-38", "Realtime Store Chat", "Customer, Collaborator, Shop Manager", "Exchanges instant WebSocket (Socket.IO) messages between buyers, verified KOL partners, and corporate store managers."],
    ["UC-39", "Share Media & Deal Cards", "Collaborator, Shop Manager", "Sends HD product imagery, briefs, and interactive Deal, Sample, or KOL Coupon proposal cards directly inside Shop Chat."],
    ["UC-40", "Process 14-Day Return", "Customer, Shop Manager", "Initiates 1-to-1 Exchange or Refund requests within 14 days of delivery and conducts initial Shop Manager proof review."],
    ["UC-41", "Upload Unboxing Video", "Customer", "Attaches mandatory unboxing video and condition photo evidence when submitting a 14-day return or exchange request."],
    ["UC-42", "Manage 0 VND Sample SLA", "Collaborator, Shop Manager", "Requests free evaluation samples (1 per SKU quota), approves GHN dispatch, and tracks the automatic 14-day video review SLA timer."],
    ["UC-43", "Submit 14D Review Video", "Collaborator", "Submits a public TikTok, YouTube, or Facebook video review URL against the 14-day SLA obligation or appeals revision demands."],

    # --- Group F: Affiliate Growth, 2-Stage Settlement & 10% PIT Payouts (UC-44 .. UC-54) ---
    ["UC-44", "Browse Affiliate Products", "Collaborator", "Selects from system-approved active store products displaying live tier or deal commission rates."],
    ["UC-45", "Generate Smart Link & QR", "Collaborator", "Issues cryptographically signed /r/:shortCode referral links and downloadable Dynamic QR PNGs bound to approved SKUs."],
    ["UC-46", "Track Link Clicks & Conversions", "Collaborator", "Monitors Redis-deduplicated referral clicks, attributed orders, and link conversion metrics per product or campaign."],
    ["UC-47", "Propose KOL Vanity Coupon", "Collaborator", "Proposes one store-wide custom alphanumeric code per store (blocking reserved words like ADMIN/FREE/TEST) via Chat or Marketing tab."],
    ["UC-48", "Negotiate Exclusive Deal", "Collaborator, Shop Manager", "Proposes or counters bilateral Exclusive Deals specifying commission rate (10%-25% cap), targetOrders KPI, and validity window."],
    ["UC-49", "Track Deal KPI Progress", "Collaborator, Shop Manager", "Tracks real-time non-returned attributed order progress against targetOrders KPI and pending Stage 2 escrow amounts."],
    ["UC-50", "View Tier & Social Channels", "Collaborator", "Manages linked social media accounts and tracks clean 14-day revenue toward Bronze (+0%), Silver (+1%), Gold (+2%), and Diamond (+3%) tiers."],
    ["UC-51", "Manage 4-Basket Wallet", "Collaborator", "Monitors segregated Available Balance, 14-Day Pending Hold, KPI Deal Escrow, and Locked Payout balances plus ledger history."],
    ["UC-52", "Settle 2-Stage Commissions", "Collaborator", "Unlocks Stage 1 standard pay (10% + Tier%) after 14 return-free days and releases Stage 2 Deal% - (10% + Tier%) upon 100% KPI completion."],
    ["UC-53", "Request Commission Payout", "Collaborator", "Submits >= 200,000 VND withdrawal requests atomically guarded by PostgreSQL SELECT ... FOR UPDATE row locking."],
    ["UC-54", "Withhold 10% PIT Tax", "Collaborator, System Manager", "Computes mandatory flat 10% Personal Income Tax withholding (90% net disbursement) and generates PayoutTaxCertificate records."],
]
