"""
Academic English Test Cases Specification (V2 — Hardened) for SCANMS (FA26SE032).
154 production-grade test cases across 12 modules covering all 30 committed features (F-01..F-30)
plus Post-Review 2 hardening: targetOrders Deal KPI, Active Deal Product Lock, Store-Wide
1-Coupon-Per-KOL-Per-Store Guard, Chat Coupon Proposal Card, and Maker-Checker
PENDING_BLOCK_APPROVAL suspension queue.
"""

MODULE_TEST_SPECS = [
    # 1. Authentication & RBAC (12 TCs)
    {
        'prefix': 'TC-AUTH', 'feature': 'Authentication, Email OTP & 5-Role RBAC (F-01, F-02)',
        'cases': [
            ('Valid login with Argon2id password verification', 'Active user seeded in DB', '1. POST /api/auth/login with valid credentials', 'Returns 200 OK with HS256 JWT access token (7d TTL) matching UserRole', 'Pass'),
            ('Login rejected on wrong password', 'Active user exists', '1. POST /api/auth/login with incorrect password', 'Returns 401 Unauthorized and logs failed security attempt', 'Pass'),
            ('Customer registration with 6-digit Email OTP', 'Unregistered email', '1. POST /api/auth/send-otp\n2. Submit 6-digit OTP & details to POST /api/auth/register', 'Account activated as CUSTOMER, CustomerIdentity initialized, email alert sent', 'Pass'),
            ('OTP invalidated after 5 consecutive wrong attempts', 'OTP dispatched to email', '1. Submit invalid 6-digit OTP 5 consecutive times\n2. Submit original valid OTP', 'Returns 401/400; OTP code invalidated after 5th failure requiring resend', 'Pass'),
            ('Expired OTP code rejected', 'OTP older than 5 minutes', '1. POST /api/auth/register with expired 6-digit OTP', 'Rejects with 400 Bad Request prompting fresh OTP issuance', 'Pass'),
            ('Block unauthenticated access to protected route', 'No Authorization header', '1. GET /api/orders/track/mine without Bearer token', 'Returns 401 Unauthorized', 'Pass'),
            ('Block cross-role access to Admin endpoints', 'Logged in as CUSTOMER', '1. GET /api/admin/payouts/ledger-reconciliation with Customer JWT', 'Returns 403 Forbidden via RolesGuard', 'Pass'),
            ('Public signup privilege escalation coerced to CUSTOMER', 'Unauthenticated client', '1. POST /api/auth/register with payload role=SHOP_MANAGER', 'Role coerced to CUSTOMER; SHOP_MANAGER creation blocked publicly', 'Pass'),
            ('Mobile bootstrap enforces identical 5-role RBAC', 'Authenticated Mobile JWT', '1. GET /api/mobile/bootstrap with valid & cross-role tokens', 'Returns role-scoped capabilities in <=300ms; unauthorized calls return 403', 'Pass'),
            ('Session identity verification via authenticated JWT', 'Valid HS256 Bearer token', '1. GET /api/auth/me', 'Returns verified user profile, active role, and KYC status', 'Pass'),
            ('Deactivated user token rejected immediately', 'Account toggled isActive=false', '1. GET /api/auth/me using deactivated user token', 'Returns 401 Unauthorized via JwtStrategy check', 'Pass'),
            ('Password reset via Email OTP updates Argon2id hash', 'Existing user', '1. POST /api/auth/forgot-password/send-otp\n2. POST /api/auth/forgot-password/verify-otp & reset', 'Argon2id (>=64MB) hash updated and previous password invalidated', 'Pass'),
        ]
    },
    # 2. In-House Store Provisioning & Staff Governance (12 TCs)
    {
        'prefix': 'TC-STORE', 'feature': 'In-House Store & Staff Provisioning (F-03, F-23, F-24)',
        'cases': [
            ('System Admin provisions new in-house brand store', 'Authenticated as SYSTEM_ADMIN', '1. POST /api/stores with name, locked categoryName, GHN warehouse', 'Creates active corporate store and appends immutable AuditLog entry', 'Pass'),
            ('Block Shop Manager from creating new store', 'Authenticated as SHOP_MANAGER', '1. POST /api/stores', 'Returns 403 Forbidden (Admin exclusive)', 'Pass'),
            ('Block Collaborator from appointing internal staff', 'Authenticated as COLLABORATOR', '1. POST /api/users/internal-staff', 'Returns 403 Forbidden', 'Pass'),
            ('Reject duplicate corporate store name', 'Sora Skincare already exists', '1. POST /api/stores with duplicate store name', 'Returns 409 Conflict', 'Pass'),
            ('System Admin appoints SHOP_MANAGER bound to storeId', 'Store exists, Admin logged in', '1. Create internal SHOP_MANAGER bound to Sora Skincare', 'Staff active and restricted strictly to assigned storeId', 'Pass'),
            ('Validate mandatory fields on Staff Appointment modal', 'Admin opens /admin/personnel', '1. Click Confirm Appointment with empty required fields', 'Client TypeScript validators and server DTO reject with 400 notices', 'Pass'),
            ('System Admin appoints SYSTEM_MANAGER compliance officer', 'Admin logged in', '1. Create SYSTEM_MANAGER via /admin/personnel', 'Account active with KYC, Product Moderation, Dispute, Payout queues', 'Pass'),
            ('Enforce store data isolation for Shop Manager', 'Shop Manager owns Store 1', '1. GET /api/orders/my-store scoped to Store 2 ID', 'Returns 403/empty; zero cross-store data leakage', 'Pass'),
            ('Bind GHN satellite warehouse coordinates to store', 'Store active', '1. Verify store returnWarehouse & onboardingData.warehouseLocation coordinates', 'GHN API fee and waybill calls originate from assigned brand warehouse', 'Pass'),
            ('Reject public store deactivation by non-Admin', 'Shop Manager token', '1. PATCH /api/stores/admin/:id/toggle-status', 'Returns 403 Forbidden', 'Pass'),
            ('Prevent customer checkout on deactivated store', 'Store isActive=false', '1. POST /api/orders for deactivated store SKU', 'Returns 400 Bad Request', 'Pass'),
            ('AuditLog immutability on store provisioning', 'Store created by Admin', '1. Attempt PATCH/DELETE on /api/audit-logs/:id', 'Returns 404/405; append-only audit entry remains intact', 'Pass'),
        ]
    },
    # 3. 2-Tier Product Catalog & MAP FloorPrice Guard (14 TCs)
    {
        'prefix': 'TC-PROD', 'feature': '2-Tier Product Variants & MAP FloorPrice Guard (F-05, F-06, F-24)',
        'cases': [
            ('Create product matching store locked categoryName', 'Sora Skincare (Cosmetics)', '1. POST /api/products with Cosmetics category', 'Creates Product in DRAFT status awaiting System Manager moderation', 'Pass'),
            ('Reject cross-vertical category listing (Category Lock)', 'Sora Skincare (Cosmetics)', '1. POST /api/products with Electronics category', 'Rejects with 400 Bad Request enforcing brand vertical isolation', 'Pass'),
            ('Create 2-tier SKU variant matrix with unique EAN-13', 'Product draft active', '1. Add Color x Size / Volume variants with valid EAN-13', 'Saves all variants with unique SKU, stock, sellingPrice, floorPrice', 'Pass'),
            ('Reject duplicate EAN-13 barcode across inventory', 'EAN-13 already exists', '1. Submit variant with existing EAN-13 barcode', 'Returns 400/409 rejecting duplicate barcode', 'Pass'),
            ('Reject SKU when selling price < floorPrice', 'floorPrice = 350,000 VND', '1. Submit variant sellingPrice = 320,000 VND', 'Returns 400 Bad Request; MAP guard prevents negative margin', 'Pass'),
            ('Propose valid MAP price promotion >= floorPrice', 'SKU floorPrice = 350k, list = 450k', '1. POST /api/pricing/promotions with proposedPrice = 390,000 VND', 'Creates ProductPricePromotion in PENDING_APPROVAL for System Manager', 'Pass'),
            ('Reject MAP price promotion below floorPrice', 'SKU floorPrice = 350k', '1. POST /api/pricing/promotions with proposedPrice = 320,000 VND', 'Rejects immediately with 400 Bad Request (assertFloor)', 'Pass'),
            ('System Manager approves compliant product & promotion', 'Product DRAFT & Promo PENDING', '1. Approve product and promotion in /admin/product-moderation', 'Product published APPROVED; promotion transitions to ACTIVE', 'Pass'),
            ('System Manager rejects duplicate product draft', 'Duplicate SKU submitted', '1. Reject draft with mandatory reason', 'Status transitions to REJECTED; hidden from storefront', 'Pass'),
            ('Thin-margin warning badge displayed to System Manager', 'Selling price near floorPrice', '1. Open /admin/product-moderation', 'Displays thin-margin alert flag for Maker-Checker review', 'Pass'),
            ('Lock active-deal product from conflicting edits', 'Product bound to ACTIVE Exclusive Deal', '1. Attempt conflicting price/delete mutation on locked SKU', 'Protected by active-deal product lock until commitment ends', 'Pass'),
            ('No artificial originalPrice strikethrough on storefront', 'Product displayed publicly', '1. Inspect storefront card and ProductDetailPage', 'Displays clean authoritative selling price without fake strikethrough', 'Pass'),
            ('Redact SKU floorPrice from public storefront APIs', 'Customer queries /api/public/products', '1. GET /api/public/products/:idOrSlug/landing', 'Response omits internal floorPrice field completely', 'Pass'),
            ('Block checkout on zero-stock SKU variant', 'Variant stockQuantity = 0', '1. POST /api/orders for out-of-stock SKU', 'Returns 400/409 preventing overselling', 'Pass'),
        ]
    },
    # 4. Collaborator eKYC & Monthly Tier Engine (12 TCs)
    {
        'prefix': 'TC-KYC', 'feature': 'Collaborator eKYC Maker-Checker & Monthly Tiers (F-04)',
        'cases': [
            ('Customer submits complete eKYC dossier', 'Authenticated CUSTOMER', '1. Submit 12-digit CCCD front/back, bank account, TikTok URL at /customer/upgrade', 'Creates CollaboratorProfile with KycStatus=UNVERIFIED (dossier submitted for Maker-Checker review)', 'Pass'),
            ('Reject eKYC missing CCCD back photo or invalid 12 digits', 'Customer in upgrade form', '1. Submit 9-digit ID or omit back photo', 'Returns 400 Bad Request', 'Pass'),
            ('System Manager approves verified eKYC dossier', 'Dossier pending, bank name == CCCD', '1. Approve dossier at /admin/kyc-approval', 'Upgrades role to COLLABORATOR, KycStatus=VERIFIED, activates Bronze (10%)', 'Pass'),
            ('Reject eKYC without mandatory rejection reason', 'Dossier pending', '1. Click Reject with empty reason field', 'Blocked with 400 validation error requiring explicit rationale', 'Pass'),
            ('System Manager rejects mismatched bank/CCCD dossier', 'Bank holder != CCCD name', '1. Reject with reason "Bank name mismatch"', 'Transitions to REJECTED; applicant notified and allowed to resubmit', 'Pass'),
            ('Resubmit corrected eKYC dossier after rejection', 'KycStatus=REJECTED', '1. Upload clear CCCD & matching bank info', 'Resets status to UNVERIFIED (resubmitted for Maker-Checker review) and preserves audit history', 'Pass'),
            ('Maker-Checker separation prevents self-approval', 'Applicant also holds staff role', '1. Attempt to approve own eKYC dossier', 'Returns 403 Forbidden', 'Pass'),
            ('Verified Collaborator assigned to in-house Store', 'KycStatus=VERIFIED', '1. Accept StoreCollaborator partnership', 'Transitions PENDING -> APPROVED enabling deals, samples, coupons', 'Pass'),
            ('Previous-month clean sales upgrades Bronze -> Silver (+1%)', 'Prev month UTC+7 net sales >= Silver threshold', '1. Run TiersService.evaluateAllCollaborators()', 'Upgrades tier to Silver (+1% -> 11% standard commission)', 'Pass'),
            ('Previous-month clean sales upgrades to Gold (+2%)', 'Prev month net sales >= Gold threshold', '1. Run monthly tier evaluation', 'Upgrades tier to Gold (+2% -> 12% standard commission)', 'Pass'),
            ('Previous-month clean sales upgrades to Diamond (+3%)', 'Prev month net sales >= Diamond threshold', '1. Run monthly tier evaluation', 'Upgrades tier to Diamond (+3% -> 13% standard commission)', 'Pass'),
            ('Refunded orders excluded from monthly tier revenue', 'Order refunded within 14D', '1. Evaluate previousMonthSales()', 'Refunded order value deducted from tier qualification revenue', 'Pass'),
        ]
    },
    # 5. AI Matching, Socket.IO Chat & Exclusive Deals (14 TCs)
    {
        'prefix': 'TC-DEAL', 'feature': '4-Axis AI Radar, Realtime Chat & Exclusive Deals (F-07, F-08, F-09, F-29)',
        'cases': [
            ('4-Axis AI Matchmaking scores verified KOLs in <=500ms', 'Store with verified KOL pool', '1. GET /api/ai/recommend-kols/:productId', 'Returns 0–100 radar scores (Category, CR%, Tier, Price Fit) in <=500ms', 'Pass'),
            ('Socket.IO chat sends text & HD product files directly', 'Active Store-KOL conversation', '1. Send text + Cloudinary HD image/PDF in chat', 'Delivered realtime via Socket.IO with direct Cloudinary attachment persistence', 'Pass'),
            ('Propose Exclusive Deal with targetOrders KPI & video commitment', 'Verified KOL & Store', '1. POST /api/affiliate-deals/proposals (rate=14%, targetOrders=20, days=30, video=true)', 'Proposal created PENDING and interactive Deal Card pushed to Chat', 'Pass'),
            ('Reject Deal missing mandatory videoReviewCommitment', 'KOL proposes deal', '1. Submit videoReviewCommitment=false', 'Rejects with 400 Bad Request', 'Pass'),
            ('Shop Manager autonomously approves Deal <= 16%', 'Proposal rate = 14%', '1. Shop Manager clicks Approve', 'Activates immediately (APPROVED) without Admin escalation', 'Pass'),
            ('Deal rate > 16% to 25% escalates to System Admin', 'Proposal rate = 18%', '1. Shop Manager submits/accepts 18% deal', 'Transitions to PENDING_ADMIN_APPROVAL in /admin/vip-exceptions', 'Pass'),
            ('System Admin approves escalated 18% Exclusive Deal', 'Deal in PENDING_ADMIN_APPROVAL', '1. Admin approves deal at /admin/vip-exceptions', 'Deal becomes APPROVED (ACTIVE), products locked, rate = 18%', 'Pass'),
            ('Reject any Deal proposal exceeding 25% system ceiling', 'Proposal rate = 28%', '1. POST /api/affiliate-deals/proposals with rate=28', 'Rejects with 400 Bad Request enforcing hard 25% ceiling', 'Pass'),
            ('Block Shop Manager from approving >16% escalated deal', 'Deal in PENDING_ADMIN_APPROVAL', '1. Shop Manager calls admin approve endpoint', 'Returns 403 Forbidden', 'Pass'),
            ('Block overlapping Deal on already-locked active product', 'Product in active unexpired deal', '1. Propose conflicting deal on same locked product', 'Rejects with 400 Bad Request protecting active KPI contract', 'Pass'),
            ('Track Deal progress by clean completedOrders vs targetOrders', 'Active 18% Deal (targetOrders=10)', '1. Fulfill 10 clean non-refunded orders in commitment window', 'evaluateDealKpi() reports completedOrders=10 (100% ACHIEVED)', 'Pass'),
            ('Stage 2 KPI achieved releases Deal% - (10% + Tier%)', 'Gold KOL (12%) hits 10/10 targetOrders on 18% Deal', '1. Run KPI settlement past commitmentEndsAt + 14d', 'Unlocks exact 6% differential (never 18%+2%=20%!) to availableBalance', 'Pass'),
            ('Stage 2 KPI unmet forfeits differential but keeps 10%+Tier%', 'Deal expires at 6/10 orders', '1. Run automated KPI forfeiture cron', 'Forfeits 6% KPI escrow back to store; KOL retains full 12% standard hold', 'Pass'),
            ('Deal negotiation & approval recorded in AuditLog', 'Deal approved', '1. Query /api/audit-logs', 'Immutable entry captures actorId, rate, targetOrders, timestamp', 'Pass'),
        ]
    },
    # 6. 0 VND Sample Sponsorship & 14-Day Video SLA (10 TCs)
    {
        'prefix': 'TC-SAMPLE', 'feature': '0 VND Sample Sponsorship & 14-Day Video SLA (F-10, F-11, F-25)',
        'cases': [
            ('Verified KOL requests 0 VND product sample', 'KycStatus=VERIFIED, SKU sampleQuota > granted, no duplicate', '1. POST /api/sample-requests for approved store SKU', 'Creates SampleProductRequest in PENDING status at 0 VND', 'Pass'),
            ('Enforce SKU sampleQuota & 1-sample-per-product guard', 'KOL already holds active/completed sample for same SKU or quota=0', '1. POST /api/sample-requests for duplicate or exhausted SKU', 'Rejects with 400/409 Conflict enforcing per-SKU quota and 1/product limit', 'Pass'),
            ('Shop Manager approves & dispatches 0 VND GHN parcel', 'Sample PENDING', '1. Approve and book 0 VND GHN shipment', 'Transitions APPROVED -> SHIPPED with GHN waybill', 'Pass'),
            ('GHN DELIVERED webhook initializes 14-day SLA countdown', 'Sample SHIPPED', '1. Receive GHN delivered event', 'Transitions to RECEIVED and sets slaDeadline = receivedAt + 14 days', 'Pass'),
            ('KOL submits public review video URL within 14 days', 'Sample RECEIVED (Day 6)', '1. Submit TikTok/YouTube URL at /collaborator/samples', 'Transitions to VIDEO_SUBMITTED awaiting Shop verification', 'Pass'),
            ('Shop Manager requests video revision (REVISION_REQUIRED)', 'Sample VIDEO_SUBMITTED', '1. Shop clicks Request Revision with feedback', 'Transitions to REVISION_REQUIRED; KOL notified to resubmit', 'Pass'),
            ('Shop Manager verifies video completing SLA', 'Valid review video submitted', '1. Shop clicks Verify & Complete', 'Transitions to COMPLETED and frees KOL borrowing quota slot', 'Pass'),
            ('Day-10 automated reminder notification dispatched', 'Sample RECEIVED 10 days ago', '1. Run SLA reminder scheduler', 'Dispatches 4-day remaining reminder to Web & Mobile notifications', 'Pass'),
            ('Past Day 14 without video marks OVERDUE & locks borrowing', 'Sample past slaDeadline', '1. Run overdue SLA cron\n2. KOL attempts new sample request', 'Transitions to OVERDUE and blocks new sample requests with 403/400', 'Pass'),
            ('System Manager arbitrates contested sample delivery/appeal', 'Sample in DELIVERY_ISSUE / APPEALED', '1. Manager reviews GHN evidence and rules', 'Resolves appeal fairly and updates borrowing lock status', 'Pass'),
        ]
    },
    # 7. Attribution Tools & Store-Wide KOL Coupons (14 TCs)
    {
        'prefix': 'TC-MKT', 'feature': 'Smart Links, QR & KOL Exclusive Coupons (F-12, F-26)',
        'cases': [
            ('Generate cryptographically unique Smart Link (/r/:shortCode)', 'Verified KOL', '1. Create Smart Link for Sora Vitamin C Serum', 'Issues short URL encoding store, SKU, and collaborator provenance', 'Pass'),
            ('Generate downloadable Dynamic Vector QR code', 'Smart Link exists', '1. Click QR button on /collaborator/links', 'Renders scannable QR embedding ?via=shortCode attribution token', 'Pass'),
            ('Smart Link click sets 30-day Last-Click AttributionSession', 'Shopper clicks /r/:shortCode', '1. GET /r/:shortCode', 'Redirects <=200ms, logs ClickTrafficLog, sets 30-day cookie/session', 'Pass'),
            ('Last-Click precedence overwrites older referral cookie', 'Click KOL A then Click KOL B', '1. Click Link A -> Click Link B -> Checkout', 'Order attributed strictly to KOL B (Last-Click Wins)', 'Pass'),
            ('KOL proposes store-wide vanity coupon -> Chat Card sent', 'No active/pending coupon for KOL in Store', '1. Propose NHISORA26 at /collaborator/coupons or Chat', 'Creates PENDING_APPROVAL STORE_WIDE coupon & emits COUPON_PROPOSAL card in Chat', 'Pass'),
            ('Reject banned words in KOL vanity coupon code', 'KOL proposes ADMIN20 or SCANMS10', '1. Submit restricted keyword', 'Rejected immediately by BANNED_CODE_WORDS validator', 'Pass'),
            ('Enforce max 1 active/pending coupon per KOL per store', 'KOL already has ACTIVE/PENDING coupon in Sora', '1. Propose 2nd coupon for Sora Skincare', 'Rejects with 400/409 across propose, approve, resume, and unblock', 'Pass'),
            ('Shop Manager approves KOL coupon <= 10% autonomously', 'Coupon PENDING_APPROVAL', '1. Shop clicks Review from Chat card and sets 8% off', 'Coupon activates immediately (ACTIVE) with floorPrice guard', 'Pass'),
            ('Shop Manager sets KOL coupon > 10%–20% -> Admin queue', 'Coupon PENDING_APPROVAL', '1. Shop configures 15% discount on NHISORA26', 'Transitions to PENDING_ADMIN_APPROVAL for System Admin', 'Pass'),
            ('System Admin approves >10% KOL coupon', 'Coupon in PENDING_ADMIN_APPROVAL', '1. Admin approves at /admin/vip-exceptions', 'Coupon transitions to ACTIVE; KOL notified', 'Pass'),
            ('Immutable Active Policy blocks Shop edits on ACTIVE coupon', 'Coupon ACTIVE', '1. Shop attempts to reduce discount or delete ACTIVE coupon', 'Blocked with 400/403 protecting KOL campaign credibility', 'Pass'),
            ('Shop requests block -> Maker-Checker PENDING_BLOCK_APPROVAL', 'Coupon ACTIVE', '1. Shop requests suspension with reason', 'Transitions to PENDING_BLOCK_APPROVAL in System Manager oversight queue', 'Pass'),
            ('System Manager approves or rejects coupon block request', 'Coupon in PENDING_BLOCK_APPROVAL', '1. Manager approves block (BLOCKED) or rejects (restores ACTIVE)', 'Updates status atomically and sends real-time notification to KOL', 'Pass'),
            ('Reject non-KOL retail or free-shipping voucher codes', 'Checkout DTO includes non-KOL retail voucher code', '1. POST /api/orders with non-KOL retail coupon code', 'Rejected with 400/410 enforcing store-wide KOL exclusive coupon policy', 'Pass'),
        ]
    },
    # 8. Authenticated Checkout, Pro-Rata Discount & GHN Fulfillment (14 TCs)
    {
        'prefix': 'TC-ORD', 'feature': 'Authenticated Checkout, Self-Referral Guard & GHN (F-13, F-14, F-27)',
        'cases': [
            ('Authenticated checkout preserves 100% cart items across login', 'Unauthenticated shopper adds items to /cart', '1. Click Checkout -> Login -> Return to /cart', 'Zero cart items lost; authenticated CustomerId bound to order', 'Pass'),
            ('Apply KOL coupon computes pro-rata per-shop discount', 'Multi-item cart in Sora Skincare', '1. Apply NHISORA26 (-10%)', 'Pro-rata discount allocated accurately across store items >= floorPrice', 'Pass'),
            ('Reject coupon when net item price falls below floorPrice', 'Item list=360k, floor=350k, coupon=-15%', '1. Apply coupon yielding 306k < 350k', 'Rejected with 400 Bad Request protecting MAP floor', 'Pass'),
            ('Anti-Self-Referral Guard blocks KOL self-purchase by userId', 'KOL buys via own link/coupon', '1. Checkout using own account', 'Order succeeds for buyer, but isSelfReferral=true forces commission to 0%', 'Pass'),
            ('Anti-Self-Referral Guard detects matching phone or bank', 'Alternate buyer uses KOL phone/bank', '1. Checkout with matching KOL phone', 'Flags AiFraudService alert and forces commission to 0%', 'Pass'),
            ('PayOS VietQR dynamic QR generated & verified via webhook', 'Order paymentMethod=PAYOS', '1. Place order -> Receive signed PayOS PAID webhook', 'PaymentTransaction verified; Order marked PAID instantaneously', 'Pass'),
            ('Atomic stock decrement under pg_advisory_xact_lock', 'Variant stock = 10, qty = 2', '1. Place order', 'Stock decrements atomically to 8; rolls back 100% on failure', 'Pass'),
            ('Shop Manager dispatches GHN parcel from satellite warehouse', 'Order PAID', '1. Dispatch GHN at /merchant/orders', 'Calls GHN v2 with store warehouse origin; saves tracking code; status=SHIPPING', 'Pass'),
            ('GHN DELIVERED webhook starts 14-day warranty & hold clock', 'Order SHIPPING', '1. POST /api/shipping/ghn/webhook with status=delivered', 'Order -> DELIVERED, deliveredAt recorded, Stage 1 hold matures at +14d', 'Pass'),
            ('Duplicate GHN webhook handled idempotently', 'Same DELIVERED webhook re-sent', '1. Replay identical webhook payload', 'No duplicate commission or ledger entries created', 'Pass'),
            ('Customer tracks live GHN checkpoints on Web & Mobile', 'Order SHIPPING/DELIVERED', '1. Open /customer/orders/:orderId', 'Displays chronological GHN transit checkpoints', 'Pass'),
            ('Mobile native CheckoutScreen completes PayOS/Wallet order', 'Customer on Expo Android app', '1. Select address, enter KOL coupon, confirm in CheckoutScreen.tsx', 'Creates authenticated order identically to Web storefront', 'Pass'),
            ('Order cancellation before shipment restores SKU inventory', 'Order PENDING', '1. Cancel order pre-dispatch', 'Order -> CANCELLED and SKU stock restored atomically', 'Pass'),
            ('Coupon attribution takes precedence over older link cookie', 'Clicked KOL A link, applied KOL B coupon', '1. Checkout with KOL B vanity coupon', 'Attribution assigned to KOL B (Coupon > QR > Cookie priority)', 'Pass'),
        ]
    },
    # 9. 14-Day Dual-Path Returns & Automated Clawback (12 TCs)
    {
        'prefix': 'TC-RET', 'feature': '14-Day Return Tribunal, 1-1 Exchange & Clawback (F-15..F-18)',
        'cases': [
            ('Customer submits 14-day return claim with unboxing video', 'Order DELIVERED <= 14 days', '1. Submit claim + unboxing video URL at /customer/orders/:orderId', 'Creates ReturnRequest (REQUESTED) and pauses Stage 1 commission release', 'Pass'),
            ('Reject return claim filed after 14-day warranty window', 'Order DELIVERED 15 days ago', '1. POST /api/returns', 'Rejects with 400 Bad Request', 'Pass'),
            ('Reject transit damage claim missing unboxing video', 'Damage claim without video URL', '1. Submit damaged claim with empty video', 'Rejects with 400 Bad Request requiring unboxing video', 'Pass'),
            ('Enforce return-state.machine.ts valid transitions (18 active / 19 enum)', 'Return in REQUESTED state', '1. Attempt illegal jump REQUESTED -> COMPLETED', 'assertReturnTransition() throws 409 Conflict', 'Pass'),
            ('1-to-1 Exchange dispatches 0 VND replacement via GHN', 'Transit damage verified (INSPECTING)', '1. Shop approves EXCHANGE_PENDING -> EXCHANGE_SHIPPED', '0 VND replacement dispatched and GHN carrier claim logged', 'Pass'),
            ('1-to-1 Exchange preserves 100% KOL commission & KPI', 'Replacement delivered (COMPLETED)', '1. Inspect KOL wallet & Deal completedOrders', '100% Stage 1 (10%+Tier) and Stage 2 KPI progress preserved untouched', 'Pass'),
            ('Approved Return Refund credits Customer shopping wallet', 'Return approved REFUND_PENDING', '1. Execute refund completion', 'Customer internal wallet credited atomically', 'Pass'),
            ('Approved Return Refund executes atomic Clawback to 0 VND', 'Order had 12% Std + 6% KPI Escrow', '1. Complete refund', 'Both Stage 1 & Stage 2 commissions reversed to REVERSED (0 VND) with FinancialLedger', 'Pass'),
            ('Refunded order deducted from Exclusive Deal targetOrders KPI', 'KOL had 8/10 orders on Deal', '1. Refund 1 attributed order', 'Deal completedOrders recalculated down to 7/10', 'Pass'),
            ('Customer escalates rejected return to System Manager', 'Return in SHOP_REJECTED', '1. Customer clicks Escalate Dispute', 'Transitions to DISPUTED in /admin/return-disputes', 'Pass'),
            ('System Manager issues binding APPROVE_REFUND arbitration', 'Dispute open', '1. Manager inspects video & rules APPROVE_REFUND', 'Forces refund + atomic Clawback and appends AuditLog', 'Pass'),
            ('System Manager issues UPHOLD_SHOP closing frivolous claim', 'Unfounded buyer dispute', '1. Manager rules UPHOLD_SHOP', 'Transitions to CLOSED; resumes normal 14-day commission maturation', 'Pass'),
        ]
    },
    # 10. Two-Stage Commission Settlement, Payouts & 10% PIT (14 TCs)
    {
        'prefix': 'TC-FIN', 'feature': '2-Stage Settlement, Row-Lock Payouts & Ledger (F-19..F-22, F-28, F-30)',
        'cases': [
            ('Stage 1 auto-releases 10%+Tier% after 14 clean days', 'Gold KOL (+2% = 12%), Order 1M VND, Day 14 clean', '1. Run daily maturation cron', 'Moves exact 120,000 VND from pendingBalance to availableBalance', 'Pass'),
            ('Non-stacking math prevents double-counting Tier + Deal', 'Gold KOL (12%) with 18% Deal on 1M VND order', '1. Calculate Stage 1 & Stage 2 split', 'Stage 1 = 120,000 VND (12%); Stage 2 KPI Escrow = 60,000 VND (6%); Total = 180,000 VND (18%)', 'Pass'),
            ('Stage 2 unlocks exact KPI differential when targetOrders met', 'Deal hits 100% targetOrders past settlement window', '1. Run KPI settlement', 'Transfers 60,000 VND from conditionalDealEscrowBalance -> availableBalance', 'Pass'),
            ('Stage 2 forfeits differential if targetOrders unmet', 'Deal misses targetOrders at expiration', '1. Run forfeiture cron', 'Clears 60,000 VND KPI escrow; keeps 120,000 VND Stage 1 intact', 'Pass'),
            ('Open return claim blocks Stage 1 maturation on Day 14', 'Order Day 14 with active ReturnRequest', '1. Run maturation cron', 'Commission remains locked in pendingBalance until dispute resolved', 'Pass'),
            ('Block SHOP_MANAGER from requesting wallet withdrawal', 'Logged in as SHOP_MANAGER', '1. POST /api/wallets/withdrawals', 'Returns 403 Forbidden (in-house staff cannot withdraw revenue)', 'Pass'),
            ('Reject Collaborator withdrawal below 200,000 VND', 'KOL availableBalance = 1,000,000 VND', '1. Request withdrawal of 50,000 VND', 'Returns 400 Bad Request (min 200,000 VND)', 'Pass'),
            ('Flat 10% PIT tax withheld at source on withdrawal', 'KOL withdraws 2,000,000 VND', '1. Submit valid withdrawal request', 'Calculates 200,000 VND PIT (10%) & 1,800,000 VND net (90%) in FinancePosting', 'Pass'),
            ('SELECT FOR UPDATE prevents double-spend under 20 parallel calls', 'KOL availableBalance = 500,000 VND', '1. Fire 20 concurrent 500k withdrawal requests', 'Exactly 1 succeeds; 19 rejected; wallet balance never negative (0 VND)', 'Pass'),
            ('BIDV / Napas 24/7 Sandbox approves 90% net disbursement', 'Payout PENDING', '1. Manager approves payout at /admin/payouts', 'Returns SBX-... reference, marks PayoutRequest APPROVED (balance debited atomically on request), logs AuditLog', 'Pass'),
            ('Bank timeout triggers atomic PAYOUT_REJECT_REFUND', 'Simulated BIDV Sandbox timeout', '1. Approve payout with timeout mock', 'Status -> REJECTED; 100% gross balance restored to availableBalance', 'Pass'),
            ('FR-09 Monthly Milestone bonus settles once per closed month', 'Closed month clean GMV > 50M VND', '1. Settle closed month milestone\n2. Re-run settlement', 'Persists MonthlyBonusResult and credits wallet once; second run rejected idempotently', 'Pass'),
            ('Executive Financial Ledger reconciles 4 stores with 0 discrepancy', 'Transactions across 4 corporate stores', '1. GET /api/admin/payouts/ledger-reconciliation', 'Gross inflow == Net payouts + 10% PIT + Escrow liabilities + Corporate net', 'Pass'),
            ('VietQR batch payout export generates valid banking workbook', 'Approved payout queue', '1. Export VietQR Excel batch', 'Generates formatted ExcelJS payout sheet matching NAPAS schema', 'Pass'),
        ]
    },
    # 11. Security, Anti-Fraud & Resilience Testing (14 TCs)
    {
        'prefix': 'TC-SEC', 'feature': 'Security, Rate-Limiting & Cache Failover (NFR-02, NFR-05, NFR-06)',
        'cases': [
            ('Argon2id memory cost >= 64 MB verified in auth suite', 'Auth security unit test', '1. Inspect hashed password parameters', 'Confirms Argon2id >= 64 MB RAM, 3 iterations', 'Pass'),
            ('SQL Injection payload neutralized by Prisma parameterized queries', 'Search & filter endpoints', '1. Inject "\' OR 1=1 --" into product search', 'Treated strictly as literal string; zero DB exposure', 'Pass'),
            ('XSS script payload sanitized in chat and product descriptions', 'Chat & review inputs', '1. Submit "<script>alert(1)</script>"', 'Escaped/sanitized before persistence and rendering', 'Pass'),
            ('Tampered HS256 JWT signature rejected with 401', 'Modified JWT role claim', '1. Send altered JWT to GET /api/users/staff', 'Rejected immediately with 401 Unauthorized', 'Pass'),
            ('Redis click flood rate-limiter enforces 10 req/s & 60 req/min/IP', 'Bot fires 80 clicks/min on /r/:shortCode', '1. Execute flood script against /r/:shortCode', 'First 60/min (and <=10/s burst) succeed; excess requests receive 429 Too Many Requests', 'Pass'),
            ('Graceful LRU fallback during simulated Redis outage', 'Redis server disconnected', '1. Stop Redis\n2. Send catalog, link, and coupon requests', 'CacheService falls back to in-memory LRU with 0 unhandled HTTP 500 errors', 'Pass'),
            ('Idempotency-Key blocks duplicate order on network retry', 'Client retries POST /api/orders with same key', '1. Send identical Idempotency-Key twice', 'Returns original order without double stock decrement', 'Pass'),
            ('PayOS webhook HMAC signature verification blocks forgery', 'Invalid webhook checksum', '1. POST forged PAID payload to PayOS webhook', 'Rejected with 401/403; order remains PENDING', 'Pass'),
            ('File upload MIME/size guard rejects executable disguised as PNG', 'Upload .exe renamed .png to eKYC', '1. Submit invalid magic-byte file', 'Rejected with 400 Bad Request', 'Pass'),
            ('CORS whitelist blocks unauthorized third-party browser origin', 'Request from evil-origin.test', '1. Send preflight OPTIONS with unapproved Origin', 'Blocked by NestJS CORS policy', 'Pass'),
            ('AI Fraud Sentinel flags velocity spike (>100 clicks, 0 orders)', 'Abnormal click traffic pattern', '1. Run AiFraudService scan', 'Flags ClickTrafficLog spike, logs AuditLog & notifies Admin desk', 'Pass'),
            ('AI Fraud Sentinel flags shared device/IP self-referral', 'KOL and buyer share device fingerprint', '1. Place attributed order from same device', 'Flags high-risk fraud alert and holds commission for audit', 'Pass'),
            ('SecureStore prevents plaintext password storage on Mobile', 'Android Expo client', '1. Inspect SecureStore keys post-login', 'Stores only encrypted tokens; zero raw credentials persisted', 'Pass'),
            ('AuditLog API prohibits update and delete operations', 'Admin token', '1. Attempt mutating AuditLog record via API', 'Append-only integrity preserved 100%', 'Pass'),
        ]
    },
    # 12. Performance & Concurrency Benchmarks (12 TCs)
    {
        'prefix': 'TC-PERF', 'feature': 'Performance, Latency & Scalability Benchmarks (NFR-01, NFR-03, NFR-04)',
        'cases': [
            ('Catalog & storefront read p95 latency <= 200ms', '500 concurrent requests via Autocannon', '1. Benchmark GET /api/public/products', 'p95 latency measured <= 200ms with 0% error rate', 'Pass'),
            ('Smart Link redirect (/r/:shortCode) p95 latency <= 200ms', '500 concurrent redirects', '1. Benchmark GET /r/:shortCode', 'p95 redirect latency <= 200ms via Redis cache', 'Pass'),
            ('Mobile /api/mobile/bootstrap responds within <= 300ms', 'Authenticated Android client', '1. Measure bootstrap p95 latency', 'Responds in <= 300ms with full role payload', 'Pass'),
            ('Web production Vite 8 entry bundle gzipped <= 500 KB', 'npm run build in frontend/', '1. Inspect dist/ gzip bundle sizes', 'Initial gzipped entry <= 500 KB; FCP <= 1.5s', 'Pass'),
            ('Concurrent checkout race on last-in-stock SKU (stock=1)', 'Variant stockQuantity = 1', '1. Fire 15 parallel checkout requests for same SKU', 'Exactly 1 order succeeds; 14 roll back atomically (stock = 0, never -1)', 'Pass'),
            ('4-Axis AI KOC Radar recommendation responds <= 500ms', 'Store with 20+ verified KOLs', '1. Measure GET /api/ai/recommend-kols', 'Scores and ranks candidates within <= 500ms', 'Pass'),
            ('Executive Financial Dashboard instant tab switch (0ms lag)', 'Admin switches Analytics <-> Finance tabs', '1. Toggle tabs on /admin/finance', 'Cached TanStack Query state switches instantaneously without full reload', 'Pass'),
            ('Socket.IO deal chat message fan-out latency < 150ms', 'Active Shop-KOL WebSocket room', '1. Emit message with Deal Card attachment', 'Counterparty receives card within < 150ms', 'Pass'),
            ('Daily 14-day commission maturation batching (size=100)', '500 matured orders seeded', '1. Trigger releaseMatured14dCron()', 'Processes cleanly in batches of 100 without memory spikes or lock contention', 'Pass'),
            ('Coupon pagination never drops PENDING_APPROVAL codes', 'Store has > 25 total coupons', '1. Load ShopCreatorIncentivesTab (limit=100)', '100% of PENDING_APPROVAL codes surface immediately at top of queue', 'Pass'),
            ('Zero negative balances under 20 concurrent payouts + refunds', 'Combined payout & clawback stress', '1. Run parallel withdrawal & refund integration test', 'ACID transactions maintain 0 negative balances and exact ledger parity', 'Pass'),
            ('End-to-end 5-workflow Playwright defense rehearsal', 'Seeded staging environment', '1. Execute DS-01a..DS-05b continuously', '10/10 main and exception demo scenarios pass with 0 Critical/High defects', 'Pass'),
        ]
    },
]

if __name__ == '__main__':
    total = sum(len(m['cases']) for m in MODULE_TEST_SPECS)
    print(f"Verified {len(MODULE_TEST_SPECS)} test modules with {total} total test cases.")
