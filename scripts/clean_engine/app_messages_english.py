"""Real SCANMS Application Messages List (MSG_01 .. MSG_60) for Chapter III Section 5.3."""

APP_MESSAGES = [
    # Authentication & Security (Auth & Account)
    ["1", "MSG_AUTH_001", "Success", "Authentication", "Login succeeded. Redirecting to your role workspace."],
    ["2", "MSG_AUTH_002", "Error", "Login Validation", "Invalid email, Vietnamese phone number, or password. Please verify your credentials and try again."],
    ["3", "MSG_AUTH_003", "Error", "Account Lockout", "Your account has been suspended or deactivated. Contact System Admin for review."],
    ["4", "MSG_AUTH_004", "Conflict", "Registration", "This email address is already registered on SCANMS."],
    ["5", "MSG_AUTH_005", "Error", "OTP Verification", "Invalid or expired 6-digit email OTP. Verification code locks after 5 consecutive failed attempts."],
    ["6", "MSG_AUTH_006", "Success", "Password Reset", "Password recovery succeeded. You can now sign in with your new credentials."],
    ["7", "MSG_AUTH_007", "Error", "Session Token", "Session token is invalid or expired. Please sign in again."],
    ["8", "MSG_AUTH_008", "Information", "Security Alert", "New device sign-in detected. A security notification email has been queued."],

    # Partner eKYC & Tier Progression
    ["9", "MSG_KYC_001", "Error", "eKYC Submission", "Please upload both front and back 12-digit Citizen ID images before submitting."],
    ["10", "MSG_KYC_002", "Error", "Social Verification", "Unsupported social platform or invalid non-negative follower count."],
    ["11", "MSG_KYC_003", "Success", "eKYC Verification", "Collaborator eKYC approved. Account activated at Bronze Tier (10% base commission)."],
    ["12", "MSG_KYC_004", "Information", "eKYC Moderation", "Your eKYC dossier was returned for correction. Review the compliance reason and resubmit."],
    ["13", "MSG_KYC_005", "Error", "Maker-Checker Guard", "Your Collaborator profile is already verified or pending active review."],

    # Products, Variants & Floor-Price Governance
    ["14", "MSG_PROD_001", "Error", "Category Lock", "Rejected: Product category does not match the corporate store's locked categoryName."],
    ["15", "MSG_PROD_002", "Error", "Floor-Price Guard", "Rejected: Selling price or promotional price cannot fall below the variant minimum floorPrice."],
    ["16", "MSG_PROD_003", "Error", "Duplicate Barcode", "Variant SKU or EAN-13 barcode already exists in the corporate catalog."],
    ["17", "MSG_PROD_004", "Success", "Product Moderation", "Product draft passed internal moderation and is now visible across the storefront."],
    ["18", "MSG_PROD_005", "Warning", "Inventory Guard", "Requested variant quantity exceeds available warehouse stock."],
    ["19", "MSG_PROD_006", "Error", "Admin Escalation", "Promotional or SKU price exception below floorPrice requires System Admin approval."],

    # Exclusive Deals & Socket.IO Chat
    ["20", "MSG_DEAL_001", "Error", "Deal Commission Cap", "Exclusive Deal commission rate must stay strictly between 10% and the 25% ceiling."],
    ["21", "MSG_DEAL_002", "Error", "Active Deal Lock", "Selected product is already locked inside an active Exclusive Deal during this window."],
    ["22", "MSG_DEAL_003", "Information", "Deal Escalation", "Approved deal rate exceeds 16% (up to 25%). Escalated to System Admin executive queue."],
    ["23", "MSG_DEAL_004", "Success", "Exclusive Deal", "Exclusive Deal activated. Attributed net orders will accrue Stage 2 KPI escrow."],
    ["24", "MSG_DEAL_005", "Error", "Deal Concurrency", "This Exclusive Deal proposal was updated or closed in another session. Refresh to sync."],
    ["25", "MSG_DEAL_006", "Error", "Deal Duration", "Commitment period must be between 1 and 366 days with targetOrders >= 1."],
    ["26", "MSG_CHAT_001", "Error", "Chat Access Guard", "You may only message customers or partners with an active store relationship or order."],
    ["27", "MSG_CHAT_002", "Success", "Chat Attachment", "High-definition product media brief uploaded and delivered in real time."],

    # 0 VND Product Samples & 14-Day Video SLA
    ["28", "MSG_SAMP_001", "Error", "Sample Duplicate", "You have already requested or received a 0 VND evaluation sample for this product."],
    ["29", "MSG_SAMP_002", "Warning", "14-Day Sample SLA", "14-Day SLA Countdown: Submit your public TikTok or YouTube review video URL before deadline."],
    ["30", "MSG_SAMP_003", "Error", "Overdue Sample Lock", "Sample review overdue past 14 days. New sample borrowing is suspended pending SLA resolution."],
    ["31", "MSG_SAMP_004", "Success", "Sample SLA Closed", "Review video verified by Shop Manager. Your 14-day sample SLA is fulfilled."],

    # Smart Links & Store-Wide KOL Exclusive Coupons
    ["32", "MSG_LINK_001", "Warning", "Redirect Rate Guard", "Referral click telemetry recorded under dual-window burst protection (Redis / LRU failover)."],
    ["33", "MSG_CPN_001", "Error", "Coupon Keyword Block", "Restricted system word detected in vanity code (ADMIN, SYSTEM, FREE, TEST are forbidden)."],
    ["34", "MSG_CPN_002", "Error", "Single Coupon Quota", "Each Collaborator may hold at most 1 active or pending store-wide coupon per store."],
    ["35", "MSG_CPN_003", "Success", "Coupon Proposal", "KOL vanity coupon proposal submitted and approval card dispatched to Shop Chat."],
    ["36", "MSG_CPN_004", "Information", "Coupon Escalation", "Configured discount exceeds 10% (11%–20%). Routed to System Admin executive approval."],
    ["37", "MSG_CPN_005", "Information", "Immutable Policy", "Active KOL coupons cannot be edited inline. Suspension request sent for System Manager review."],
    ["38", "MSG_CPN_006", "Conflict", "Coupon Validation", "Coupon does not exist, has expired, reached usage quota, or already redeemed by customer."],

    # Checkout, PayOS & GHN Logistics
    ["39", "MSG_CHK_001", "Error", "Checkout Guard", "Please sign in to place your order and preserve attribution integrity (cart items saved)."],
    ["40", "MSG_CHK_002", "Error", "Idempotency Guard", "Duplicate checkout submission detected via idempotencyKey; returning original order summary."],
    ["41", "MSG_CHK_003", "Error", "Floor-Price Coupon", "Coupon discount reduces effective selling price below variant floorPrice and cannot be applied."],
    ["42", "MSG_CHK_004", "Warning", "Anti-Self-Referral", "Self-referral blocked: Buyer matches partner identity/device fingerprint; commission set to 0%."],
    ["43", "MSG_PAYOS_001", "Success", "PayOS VietQR", "PayOS VietQR payment confirmed via signed webhook. Store fulfillment unlocked."],
    ["44", "MSG_GHN_001", "Success", "GHN Waybill", "GHN Express shipping waybill booked from store satellite warehouse."],
    ["45", "MSG_GHN_002", "Information", "GHN Delivery", "Order delivered by GHN Express. 14-day return eligibility and Stage 1 commission hold started."],

    # 14-Day Returns, 1-to-1 Exchange & Clawback
    ["46", "MSG_RET_001", "Error", "Return Window", "Return claim rejected: Order has exceeded the 14-day post-delivery eligibility window."],
    ["47", "MSG_RET_002", "Error", "Return Evidence", "Condition photos and unboxing video evidence are required for after-sales verification."],
    ["48", "MSG_RET_003", "Success", "1-to-1 Exchange", "1-to-1 damaged replacement approved. Zero-fee parcel scheduled; 100% KOL commission preserved."],
    ["49", "MSG_RET_004", "Information", "Refund & Clawback", "Return refund approved. Shopping balance credited and Stage 1 + Stage 2 held commissions reversed to 0 VND."],
    ["50", "MSG_RET_005", "Information", "Dispute Escalation", "Rejected return claim escalated to System Manager independent arbitration queue."],

    # Two-Stage Commission Settlement, Wallets & 10% PIT Payouts
    ["51", "MSG_COM_001", "Success", "Stage 1 Release", "14-day clean return window elapsed. Stage 1 commission (10% + Tier%) released to Available Balance."],
    ["52", "MSG_COM_002", "Success", "Stage 2 KPI Release", "Deal targetOrders KPI reached on clean orders. Conditional Stage 2 differential unlocked to Available Balance."],
    ["53", "MSG_COM_003", "Warning", "Stage 2 Forfeited", "Exclusive Deal expired below targetOrders KPI. Conditional Stage 2 escrow forfeited (Stage 1 preserved)."],
    ["54", "MSG_PAY_001", "Error", "Withdrawal Guard", "Minimum withdrawal is 200,000 VND from verified Collaborator available balance."],
    ["55", "MSG_PAY_002", "Conflict", "Concurrent Withdrawal", "Insufficient available balance under active row lock (SELECT ... FOR UPDATE)."],
    ["56", "MSG_PAY_003", "Success", "Payout Disbursement", "Withdrawal approved: flat 10% PIT withheld cleanly and 90% net funds disbursed via BIDV/Napas 24/7."],
    ["57", "MSG_PAY_004", "Warning", "Payout Reversal", "Withdrawal declined by compliance auditor. Locked funds restored automatically to Available Balance."],

    # System Admin Governance & Fraud Sentinel
    ["58", "MSG_ADM_001", "Error", "RBAC Governance", "Only System Admin may provision corporate In-House Stores or appoint Shop Manager personnel."],
    ["59", "MSG_ADM_002", "Warning", "AI Fraud Sentinel", "Anomalous referral click burst flagged for System Admin inspection and link suspension check."],
    ["60", "MSG_ADM_003", "Error", "Audit Range Guard", "Requested AuditLog date range is invalid or exceeds bounded query limits."],
]
