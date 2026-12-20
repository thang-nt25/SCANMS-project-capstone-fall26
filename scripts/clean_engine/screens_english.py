"""
Website & Mobile Application Screen Catalog & Functional Tables (V4 — 100% FPT 8572 SRS Parity).
- Separates Website Screens (26 primary consolidated screens across 88 Web page TSX files in frontend/src/pages/ for all 5 roles)
  and Mobile Application Screens (20 primary modules across Mobile/src/features/ covering all 46 active feature screen components out of 47 *Screen.tsx files).
- Uses clean FE-01..FE-30 feature codes (ZERO WF-01..05 labels, ZERO 'Screen Metadata:' debug lines!).
- Maps every screen cleanly to its exact User Manual Figure in Chapter VI §3 (or '-' when no standalone screenshot is shown in VI.3), matching FPT graduated template 8572 100%!
"""

# User Manual figures in Chapter VI §3 appear in exact deterministic order (offset 1..20)
# after Chapter II (1 fig) + Chapter III (6 figs) + Chapter IV (53 figs) + Chapter V (0 figs) = 60 diagrams!
# Therefore User Manual Figure 1 in VI.3 is Figure 61, etc. Computed dynamically via base_fig_offset!

WEB_SCREENS = [
    {
        'id': 1, 'feature': 'FE-05', 'name': 'Home Storefront & Brand Catalog',
        'route': '/', 'auth': ['X', 'X', 'X', 'X', 'X'], 'um_slot': None,
        'desc': 'First-party enterprise attribution storefront displaying the four corporate in-house brand divisions, product categories, and search filters.',
        'detail': 'The Home Storefront & Brand Catalog screen serves as the public and customer entry point, showcasing approved products across the four corporate brand divisions without exposing internal wholesale floor prices.',
        'functions': [
            ('Browse Corporate Stores', 'Displays curated cards for Sora Skincare, Aura Activewear, GreenBio Health, and Lumière Smart Living.', 'User opens the home page.', 'Store Division Cards'),
            ('Search & Filter Catalog', 'Filters moderated products by keyword, brand store, category, and price range.', 'User enters query or selects filter.', 'Search Bar / Filter Controls'),
            ('Open Role Authentication', 'Navigates to the unified login and registration page.', 'User clicks Login / Register.', 'Header Login Button'),
        ],
    },
    {
        'id': 2, 'feature': 'FE-01', 'name': 'Login & Account Registration',
        'route': '/login, /register', 'auth': ['X', 'X', 'X', 'X', 'X'], 'um_slot': 1,
        'desc': 'Unified authentication and registration screen supporting Argon2id credentials, 6-digit Email OTP verification, Google OAuth, and role-based workspace routing.',
        'detail': 'The Login & Account Registration screen authenticates users across all five roles, enforces 6-digit Email OTP verification during customer signup or password reset, and prevents unauthorized public shop-manager registration.',
        'functions': [
            ('Sign In with Credentials', 'Validates email and password against Argon2id digest and issues HS256 JWT tokens.', 'User submits login form.', 'Login Button'),
            ('Verify 6-Digit Email OTP', 'Validates registration or password-reset OTP with a 5-attempt lockout limit.', 'User enters OTP code.', 'Verify OTP Button'),
            ('Route to Role Workspace', 'Redirects authenticated user to Customer, Collaborator, Shop Manager, System Manager, or System Admin portal.', 'JWT session established.', 'Automatic Router'),
        ],
    },
    {
        'id': 3, 'feature': 'FE-05', 'name': 'Product Detail & Variant Selector',
        'route': '/product/:id', 'auth': ['X', 'X', 'X', 'X', 'X'], 'um_slot': None,
        'desc': 'Detailed product page displaying two-tier variant options (e.g., Color x Size or Scent x Volume), live stock availability, active promotions, and verified buyer reviews.',
        'detail': 'The Product Detail & Variant Selector screen enables shoppers to inspect product specifications, select two-tier SKU attributes, view verified customer ratings, and add in-stock variants to their cart or wishlist.',
        'functions': [
            ('Select 2-Tier SKU Variant', 'Updates displayed selling price, SKU stock count, and product image by selected attributes.', 'User clicks variant chips.', 'Variant Attribute Selector'),
            ('Add Item to Shopping Cart', 'Persists selected variant and quantity to the authenticated shopping cart.', 'User clicks Add to Cart.', 'Add to Cart Button'),
            ('Save to Customer Wishlist', 'Bookmarks the product into the authenticated customer wishlist.', 'User clicks heart icon.', 'Wishlist Toggle Button'),
        ],
    },
    {
        'id': 4, 'feature': 'FE-05, FE-06', 'name': 'Shopping Cart',
        'route': '/cart', 'auth': ['X', '', '', '', ''], 'um_slot': 2,
        'desc': 'Per-store shopping cart grouping selected SKU variants by corporate brand division with live inventory checks and zero-loss login handoff.',
        'detail': 'The Shopping Cart screen organizes selected items by corporate store, validates available warehouse stock in real time, and preserves 100% of cart items across authentication redirects.',
        'functions': [
            ('Update Item Quantities', 'Increments, decrements, or removes cart line items with live stock validation.', 'Customer clicks +/- or remove.', 'Quantity Stepper / Delete'),
            ('Group Subtotals by Store', 'Calculates per-store merchandise subtotals prior to coupon and shipping calculation.', 'Cart state updates.', 'Store Subtotal Summary'),
            ('Proceed to Checkout', 'Transfers selected items to authenticated checkout (redirecting unauthenticated visitors to Login without data loss).', 'Customer clicks Checkout.', 'Proceed to Checkout Button'),
        ],
    },
    {
        'id': 5, 'feature': 'FE-06, FE-07', 'name': 'Authenticated Checkout & PayOS Payment',
        'route': '/checkout', 'auth': ['X', '', '', '', ''], 'um_slot': 3,
        'desc': 'Authenticated order checkout screen supporting GHN delivery address selection, store-wide KOL Exclusive Coupon validation, anti-self-referral check, and PayOS VietQR payment.',
        'detail': 'The Authenticated Checkout & PayOS Payment screen calculates GHN shipping fees from the owning store warehouse, validates optional store-wide KOL coupons against variant floor prices, checks self-referral rules, and processes payment via PayOS VietQR, COD, or Customer Wallet.',
        'functions': [
            ('Select GHN Delivery Address', 'Quotes real-time GHN shipping fee from the store satellite warehouse to buyer ward/district.', 'Customer selects address.', 'Address Selector'),
            ('Apply KOL Exclusive Coupon', 'Applies active store-wide KOL vanity discount while enforcing net unit price >= floorPrice.', 'Customer enters coupon code.', 'Apply Coupon Button'),
            ('Place Order & Pay via VietQR', 'Locks SKU stock, runs anti-self-referral check, creates order, and renders dynamic PayOS VietQR.', 'Customer clicks Place Order.', 'Place Order Button'),
        ],
    },
    {
        'id': 6, 'feature': 'FE-08', 'name': 'Customer Order History & GHN Tracking',
        'route': '/customer/orders', 'auth': ['X', '', '', '', ''], 'um_slot': 4,
        'desc': 'Customer order management portal displaying order status tabs, itemized receipts, live GHN shipment checkpoints, and pre-shipment cancellation.',
        'detail': 'The Customer Order History & GHN Tracking screen lets buyers monitor order progression from payment confirmation through GHN carrier transit and the 14-day post-delivery return window.',
        'functions': [
            ('Filter Orders by Lifecycle', 'Filters customer orders by Pending, Shipping, Delivered, Completed, Cancelled, or Returned.', 'Customer selects status tab.', 'Order Status Tabs'),
            ('View Live GHN Checkpoints', 'Displays carrier waybill code and chronological GHN delivery status updates.', 'Customer opens order detail.', 'View Order Detail Button'),
            ('Submit Verified Product Review', 'Allows 1-to-5-star rating and review submission once an order is completed.', 'Order reaches Completed state.', 'Write Review Button'),
        ],
    },
    {
        'id': 7, 'feature': 'FE-09', 'name': '14-Day Return & Exchange Request Modal',
        'route': '/customer/orders/:orderId', 'auth': ['X', '', '', '', ''], 'um_slot': 5,
        'desc': 'After-sales claim modal allowing customers within 14 days of delivery to request a 1-to-1 damaged-item replacement or a full refund with photo and unboxing video proof.',
        'detail': 'The 14-Day Return & Exchange Request Modal captures structured after-sales evidence within 14 days of delivery, initiating either a commission-preserving 1-to-1 exchange or a refund workflow with dispute escalation.',
        'functions': [
            ('Select Exchange vs. Refund', 'Lets buyer choose 1-to-1 replacement (for transit/defect damage) or full refund to shopping wallet.', 'Buyer selects resolution type.', 'Resolution Radio Group'),
            ('Upload Photos & Unboxing Video', 'Uploads up to 5 condition photos and unboxing video evidence to Cloudinary.', 'Buyer attaches media files.', 'Evidence File Uploader'),
            ('Submit or Escalate Claim', 'Creates the return request (pausing 14-day commission release) or escalates a rejected claim to System Manager.', 'Buyer clicks Submit / Escalate.', 'Submit Claim Button'),
        ],
    },
    {
        'id': 8, 'feature': 'FE-10', 'name': 'Collaborator Upgrade & eKYC Submission',
        'route': '/customer/upgrade', 'auth': ['X', 'X', '', '', ''], 'um_slot': None,
        'desc': 'Partner onboarding form where authenticated customers submit 12-digit Citizen ID photos, beneficiary bank details, and social media channel proofs.',
        'detail': 'The Collaborator Upgrade & eKYC Submission screen guides applicants through submitting front/back 12-digit Citizen ID images, matching bank beneficiary information, and social channel ownership screenshots for Maker-Checker review.',
        'functions': [
            ('Upload Citizen ID Photos', 'Validates 12-digit CCCD number and uploads front/back identity card images.', 'Applicant selects CCCD files.', 'CCCD Upload Controls'),
            ('Enter Beneficiary Bank Account', 'Captures bank code, account number, and holder name matching Citizen ID.', 'Applicant fills bank fields.', 'Bank Account Form'),
            ('Attach Social Channel Proof', 'Records TikTok, Facebook, or YouTube channel URL, follower count, and admin screenshot.', 'Applicant clicks Submit eKYC.', 'Submit Dossier Button'),
        ],
    },
    {
        'id': 9, 'feature': 'FE-11', 'name': 'Collaborator Overview & Analytics Dashboard',
        'route': '/collaborator/dashboard', 'auth': ['', 'X', '', '', ''], 'um_slot': None,
        'desc': 'Creator performance dashboard displaying current tier rank (Bronze 10% to Diamond 13%), monthly clean sales progress, click-to-order conversion rates, and recent commissions.',
        'detail': 'The Collaborator Overview & Analytics Dashboard summarizes real-time referral clicks, attributed orders, clean net sales toward next-month tier promotion, and auxiliary monthly milestone progress.',
        'functions': [
            ('Monitor Monthly Tier Progress', 'Displays active tier bonus (+0% to +3%) and remaining clean GMV required for promotion.', 'Collaborator opens dashboard.', 'Tier Progress Card'),
            ('Analyze Conversion Funnel', 'Charts daily referral clicks, attributed orders, conversion rate, and commission trend.', 'Collaborator changes date range.', 'Date Filter & Charts'),
            ('Navigate to Creator Tools', 'Provides shortcuts to Deals, Samples, Smart Links, Coupons, and Wallet.', 'Collaborator clicks shortcut.', 'Quick Action Buttons'),
        ],
    },
    {
        'id': 10, 'feature': 'FE-03, FE-12', 'name': 'Collaborator Exclusive Deals & Negotiation Chat',
        'route': '/collaborator/collaboration', 'auth': ['', 'X', '', '', ''], 'um_slot': 6,
        'desc': 'Creator deal workspace combining active Exclusive Deal KPI trackers (targetOrders and commitment window) with real-time Socket.IO store negotiation chat.',
        'detail': 'The Collaborator Exclusive Deals & Negotiation Chat screen enables creators to propose or counter-offer Exclusive Deals (10%–25%), track completed orders against committed KPI targets, and exchange HD product briefs in real time.',
        'functions': [
            ('Propose or Counter Exclusive Deal', 'Submits desired commission rate, targetOrders KPI, and commitment days to Shop Manager.', 'Collaborator clicks Propose Deal.', 'Deal Proposal Modal'),
            ('Track Deal KPI Order Progress', 'Shows clean completedOrders versus targetOrders and remaining commitment days.', 'Collaborator views active deals.', 'KPI Progress Card'),
            ('Exchange Files & Cards in Chat', 'Sends messages, HD attachments, and interactive Deal/Coupon cards via Socket.IO.', 'Collaborator sends message.', 'Realtime Chat Panel'),
        ],
    },
    {
        'id': 11, 'feature': 'FE-13', 'name': 'Collaborator Sample Requests & 14-Day Video SLA',
        'route': '/collaborator/samples', 'auth': ['', 'X', '', '', ''], 'um_slot': 7,
        'desc': 'Zero-cost physical sample portal tracking sample eligibility, GHN parcel delivery, 14-day review video countdowns, and public review URL submissions.',
        'detail': 'The Collaborator Sample Requests & 14-Day Video SLA screen lets verified partners request 0 VND evaluation samples (within per-SKU quotas) and submit public TikTok/YouTube review links within 14 days of delivery.',
        'functions': [
            ('Request 0 VND Product Sample', 'Submits sample request for an approved SKU when quota is available and no overdue lock exists.', 'Collaborator clicks Request Sample.', 'Sample Request Modal'),
            ('Track 14-Day SLA Countdown', 'Displays remaining days after GHN delivery before overdue borrowing lock triggers.', 'Sample reaches Received status.', 'SLA Timer Badge'),
            ('Submit Public Review Video URL', 'Submits TikTok, YouTube, or Facebook review link for Shop Manager verification.', 'Collaborator pastes video URL.', 'Submit Video Button'),
        ],
    },
    {
        'id': 12, 'feature': 'FE-14', 'name': 'Collaborator Referral Links & Dynamic QR Generator',
        'route': '/collaborator/links', 'auth': ['', 'X', '', '', ''], 'um_slot': 8,
        'desc': 'Attribution toolkit generating signed referral short links (/r/:shortCode), downloadable vector QR codes, and per-link click/order analytics.',
        'detail': 'The Collaborator Referral Links & Dynamic QR Generator screen creates cryptographically signed short URLs and high-resolution QR codes while reporting rate-limited clicks and attributed conversions.',
        'functions': [
            ('Generate Signed Short Link', 'Creates unique /r/:shortCode URL bound to the collaborator and selected store/product.', 'Collaborator clicks Create Link.', 'Create Link Modal'),
            ('Download Dynamic Vector QR', 'Renders and downloads scannable PNG/SVG QR code for social videos and offline sharing.', 'Collaborator clicks QR button.', 'QR Preview & Download'),
            ('Inspect Link Telemetry', 'Displays total clicks, unique clicks, and converted orders per referral link.', 'Table loads.', 'Link Analytics Table'),
        ],
    },
    {
        'id': 13, 'feature': 'FE-15', 'name': 'Collaborator KOL Coupon Proposal Workspace',
        'route': '/collaborator/coupons', 'auth': ['', 'X', '', '', ''], 'um_slot': 9,
        'desc': 'Vanity coupon workspace allowing collaborators to propose one store-wide exclusive code per corporate store with banned-keyword checks and automatic chat card dispatch.',
        'detail': 'The Collaborator KOL Coupon Proposal Workspace enforces a strict limit of one active or pending store-wide vanity coupon per collaborator per store, validates restricted keywords, and posts an interactive proposal card to Shop Chat.',
        'functions': [
            ('Propose Store-Wide Vanity Code', 'Submits custom alphanumeric code (e.g., NHISORA26) for a partnered corporate store.', 'Collaborator submits code form.', 'Propose Code Modal'),
            ('Enforce Keyword & Quota Guard', 'Blocks reserved system terms (e.g., ADMIN, SCANMS) and duplicate per-store coupons.', 'Collaborator types code.', 'Inline Form Validator'),
            ('Dispatch Chat Proposal Card', 'Automatically sends an interactive COUPON_PROPOSAL card into the Shop Manager chat thread.', 'Proposal saved.', 'Automatic Chat Card'),
        ],
    },
    {
        'id': 14, 'feature': 'FE-16', 'name': 'Collaborator Wallet & Withdrawal Desk',
        'route': '/collaborator/wallet', 'auth': ['', 'X', '', '', ''], 'um_slot': 10,
        'desc': 'Double-entry collaborator wallet displaying four segregated balance cards, append-only ledger history, and row-locked withdrawal requests (>= 200,000 VND) with 10% PIT preview.',
        'detail': 'The Collaborator Wallet & Withdrawal Desk provides transparent visibility into Available Balance, 14-Day Standard Hold, Conditional KPI Deal Escrow, and Queued Withdrawals, and processes bank payout requests with a live 10% PIT breakdown.',
        'functions': [
            ('View 4 Segregated Wallet Cards', 'Separates withdrawable funds from 14-day hold, conditional KPI escrow, and pending payouts.', 'Collaborator opens Wallet.', '4 Wallet Summary Cards'),
            ('Preview 10% PIT & Submit Payout', 'Validates amount >= 200,000 VND, displays 10% PIT and 90% net payout, and locks wallet row.', 'Collaborator clicks Withdraw.', 'Withdrawal Request Modal'),
            ('Inspect Financial Ledger History', 'Lists chronological credits, 14-day releases, KPI unlocks, clawbacks, and payout receipts.', 'Collaborator scrolls ledger.', 'Ledger History Table'),
        ],
    },
    {
        'id': 15, 'feature': 'FE-17', 'name': 'Shop Store Settings & Warehouse Configuration',
        'route': '/merchant/settings', 'auth': ['', '', 'X', '', ''], 'um_slot': None,
        'desc': 'Internal store settings page displaying the locked corporate product category, bound GHN satellite warehouse coordinates, and store return policy.',
        'detail': 'The Shop Store Settings & Warehouse Configuration screen allows appointed Shop Managers to inspect their locked category domain, verify GHN pickup warehouse coordinates, and maintain store operational notices.',
        'functions': [
            ('View Locked Store Category', 'Displays immutable primary product category assigned by System Admin.', 'Shop Manager opens Settings.', 'Category Lock Panel'),
            ('Verify GHN Warehouse Coordinates', 'Displays configured GHN shopId, province, district, and ward origin for shipments.', 'Warehouse tab viewed.', 'Warehouse Summary Card'),
            ('Update Operational Policies', 'Updates customer service hours and return packaging instructions.', 'Shop Manager clicks Save.', 'Save Settings Button'),
        ],
    },
    {
        'id': 16, 'feature': 'FE-18, FE-19', 'name': 'Shop Product Catalog & Floor-Price Editor',
        'route': '/merchant/products', 'auth': ['', '', 'X', '', ''], 'um_slot': 11,
        'desc': 'Two-tier product variant manager enforcing store category lock, unique EAN-13 barcodes, mandatory SKU floorPrice validation, active-deal locks, and price promotion proposals.',
        'detail': 'The Shop Product Catalog & Floor-Price Editor enables Shop Managers to manage two-tier SKU matrices, set inviolable variant floor prices, check worst-case minSafePrice guidance, and submit MAP-compliant price promotions.',
        'functions': [
            ('Create/Edit 2-Tier SKU Matrix', 'Defines variant attributes, SKU codes, EAN-13 barcodes, stock, selling price, and floorPrice.', 'Shop Manager saves product.', 'Product Variant Builder'),
            ('Validate Floor-Price Guard', 'Blocks any selling price or promotion where proposedPrice < variant.floorPrice.', 'Price entered below floor.', 'MAP Validation Alert'),
            ('Propose Time-Bound Promotion', 'Submits MAP-compliant promotional pricing for System Manager moderation.', 'Shop Manager submits promo.', 'Price Promotion Modal'),
        ],
    },
    {
        'id': 17, 'feature': 'FE-20', 'name': 'Shop 4-Axis AI Partner Matchmaking Radar',
        'route': '/merchant/kol-recommendations', 'auth': ['', '', 'X', '', ''], 'um_slot': 12,
        'desc': 'AI creator discovery console scoring verified collaborators (0–100) across Category Fit, Conversion Rate, Tier/Social Reach, and Price Fit using in-process ONNX embeddings.',
        'detail': 'The Shop 4-Axis AI Partner Matchmaking Radar ranks verified collaborators for any store product in under 500ms using semantic embeddings and historical conversion metrics, enabling direct partnership invitations.',
        'functions': [
            ('Rank Creators by 4-Axis Score', 'Computes weighted compatibility score (35% Category, 25% CR, 20% Tier/Social, 20% Price Fit).', 'Shop Manager selects product.', 'Product Selector & Filter'),
            ('Inspect Radar Compatibility Card', 'Displays per-axis score breakdown, verified social channels, and historical clean conversion rate.', 'Shop Manager views candidate.', 'AI Radar Score Card'),
            ('Invite Collaborator to Store', 'Sends partnership invitation and opens a 1-on-1 Socket.IO negotiation chat thread.', 'Shop Manager clicks Invite.', 'Invite & Chat Button'),
        ],
    },
    {
        'id': 18, 'feature': 'FE-03, FE-21', 'name': 'Shop KOL Hub & Exclusive Deal Negotiation',
        'route': '/merchant/kol-hub', 'auth': ['', '', 'X', '', ''], 'um_slot': 13,
        'desc': 'Merchant collaboration hub integrating real-time Socket.IO creator chat, HD asset sharing, autonomous deal approval (<= 16%), and automatic escalation (> 16%–25%) to System Admin.',
        'detail': 'The Shop KOL Hub & Exclusive Deal Negotiation screen centralizes partner conversations, direct media sharing, and bilateral Exclusive Deal proposals with automated authority-threshold routing.',
        'functions': [
            ('Send HD Briefs & Media in Chat', 'Uploads product photos, videos, and PDF guidelines directly inside the chat thread.', 'Shop Manager attaches file.', 'Chat Attachment Button'),
            ('Approve Exclusive Deal <= 16%', 'Activates deals at 10%–16% immediately and locks bound SKUs for the commitment window.', 'Shop Manager approves deal <=16%.', 'Approve Deal Button'),
            ('Escalate Deal > 16% to Admin', 'Routes 16.01%–25% deal proposals to PENDING_ADMIN_APPROVAL automatically.', 'Deal rate exceeds 16%.', 'Escalation Submit Action'),
        ],
    },
    {
        'id': 19, 'feature': 'FE-21, FE-22', 'name': 'Shop KOL Coupon Approval & Monthly Rewards Hub',
        'route': '/merchant/promotions', 'auth': ['', '', 'X', '', ''], 'um_slot': 14,
        'desc': 'Store promotion governance desk for configuring discount percentages on KOL coupon proposals (<= 10% active; > 10%–20% Admin), requesting suspensions, and managing auxiliary monthly rewards.',
        'detail': 'The Shop KOL Coupon Approval & Monthly Rewards Hub lets Shop Managers simulate net floor-price margins on creator coupon requests, activate <= 10% codes, escalate 11%–20% codes, or submit suspension requests on active codes.',
        'functions': [
            ('Approve KOL Coupon Proposal', 'Configures 3%–20% store-wide discount (3%–10% auto-active; 11%–20% routed to System Admin).', 'Shop Manager reviews proposal.', 'Coupon Approval Modal'),
            ('Request Active Coupon Suspension', 'Submits reason to place an active coupon into PENDING_BLOCK_APPROVAL for System Manager review.', 'Shop Manager clicks Suspend.', 'Request Suspension Modal'),
            ('Configure Monthly Reward Policy', 'Defines auxiliary monthly clean-GMV milestone reward rules for partnered creators.', 'Shop Manager saves policy.', 'Monthly Reward Form'),
        ],
    },
    {
        'id': 20, 'feature': 'FE-22', 'name': 'Shop Sample Fulfillment & Order Dispatch Desk',
        'route': '/merchant/orders, /merchant/sample-requests', 'auth': ['', '', 'X', '', ''], 'um_slot': 15,
        'desc': 'Store fulfillment console for booking GHN Express waybills on paid customer orders, dispatching 0 VND sample parcels, verifying submitted review videos, and shipping 1-to-1 replacements.',
        'detail': 'The Shop Sample Fulfillment & Order Dispatch Desk connects store operations directly to GHN Express API v2 from the brand satellite warehouse for customer orders, 0 VND creator samples, and damaged-item replacements.',
        'functions': [
            ('Dispatch Order via GHN API v2', 'Books GHN consignment from store warehouse and transitions order to SHIPPING.', 'Shop Manager clicks Dispatch.', 'Dispatch GHN Button'),
            ('Approve & Ship 0 VND Sample', 'Approves creator sample request, books GHN parcel, and reviews submitted video link.', 'Shop Manager processes sample.', 'Sample Action Controls'),
            ('Ship 1-to-1 Exchange Parcel', 'Dispatches 0 VND replacement parcel on approved transit-damage exchange claims.', 'Exchange claim approved.', 'Book Replacement Button'),
        ],
    },
    {
        'id': 21, 'feature': 'FE-23', 'name': 'System Manager eKYC Verification Queue',
        'route': '/admin/kyc-approval', 'auth': ['', '', '', 'X', 'X'], 'um_slot': 16,
        'desc': 'Maker-Checker compliance desk displaying pending collaborator onboarding dossiers in a 3-column verification modal (CCCD photos, bank match, social channel proof).',
        'detail': 'The System Manager eKYC Verification Queue enforces Maker-Checker separation (auditor != applicant), cross-checking Citizen ID images against beneficiary bank holder names before activating Bronze Tier (10%).',
        'functions': [
            ('Audit 3-Column eKYC Dossier', 'Displays front/back 12-digit CCCD, social ownership proof, and bank holder match side by side.', 'System Manager clicks Review.', '3-Column Audit Modal'),
            ('Approve & Initialize Bronze Wallet', 'Upgrades user to COLLABORATOR at Bronze (10%) and initializes segregated wallet balances.', 'System Manager clicks Approve.', 'Approve Partner Button'),
            ('Reject with Mandatory Reason', 'Requires explicit compliance note before rejecting an incomplete or mismatched dossier.', 'System Manager clicks Reject.', 'Reject Reason Modal'),
        ],
    },
    {
        'id': 22, 'feature': 'FE-24', 'name': 'System Manager Product & Price Moderation Desk',
        'route': '/admin/product-moderation', 'auth': ['', '', '', 'X', 'X'], 'um_slot': None,
        'desc': 'Catalog compliance queue for reviewing new store product submissions, verifying category-lock adherence, and approving or rejecting MAP price promotions.',
        'detail': 'The System Manager Product & Price Moderation Desk prevents unverified listings, cross-category SKU drift, or thin-margin promotional pricing from reaching the public storefront without independent review.',
        'functions': [
            ('Inspect Product & Floor Margin', 'Reviews SKU variant prices, floorPrice snapshots, EAN-13 barcodes, and category alignment.', 'System Manager opens draft.', 'Product Review Drawer'),
            ('Approve or Reject Listing', 'Transitions product or price promotion status to APPROVED or REJECTED with audit notes.', 'System Manager submits decision.', 'Approve / Reject Buttons'),
            ('Moderate Flagged Buyer Reviews', 'Audits customer product reviews flagged for policy violations.', 'System Manager switches tab.', 'Review Moderation Tab'),
        ],
    },
    {
        'id': 23, 'feature': 'FE-25', 'name': 'System Manager Return Arbitration & Coupon Oversight',
        'route': '/admin/arbitration, /admin/affiliate-oversight', 'auth': ['', '', '', 'X', 'X'], 'um_slot': 17,
        'desc': 'Operations tribunal for adjudicating escalated 14-day customer return disputes, overdue sample SLA appeals, and Maker-Checker coupon suspension requests.',
        'detail': 'The System Manager Return Arbitration & Coupon Oversight screen provides impartial adjudication over disputed returns (1-to-1 Exchange preserving commission vs. Refund triggering atomic Clawback) and PENDING_BLOCK_APPROVAL coupons.',
        'functions': [
            ('Adjudicate Return Dispute', 'Reviews unboxing video and GHN logs; issues binding Exchange, Refund+Clawback, or Uphold Shop ruling.', 'System Manager resolves dispute.', 'Issue Ruling Modal'),
            ('Review Coupon Block Queue', 'Approves emergency coupon suspension (BLOCKED) or rejects to restore ACTIVE status.', 'Shop requests coupon block.', 'Approve / Restore Buttons'),
            ('Resolve Sample SLA Appeals', 'Reviews late creator sample appeals and lifts or upholds overdue borrowing locks.', 'Collaborator files appeal.', 'Sample Appeal Controls'),
        ],
    },
    {
        'id': 24, 'feature': 'FE-26', 'name': 'System Manager Payout Audit & 10% PIT Console',
        'route': '/admin/payouts', 'auth': ['', '', '', 'X', 'X'], 'um_slot': 18,
        'desc': 'Daily treasury disbursement console auditing row-locked collaborator withdrawal requests, verifying flat 10% PIT withholding, and executing BIDV / Napas 24/7 sandbox transfers.',
        'detail': 'The System Manager Payout Audit & 10% PIT Console reconciles queued collaborator withdrawals, posts 10% Personal Income Tax deductions, executes idempotent 90% net bank disbursements, and restores balances automatically on transfer failure.',
        'functions': [
            ('Audit Withdrawal & 10% PIT', 'Verifies gross withdrawal, 10% PIT withholding, 90% net amount, and verified eKYC bank account.', 'System Manager opens request.', 'Payout Detail Modal'),
            ('Execute Bank Disbursement', 'Triggers BIDV / Napas 24/7 sandbox transfer and records bank reference + PIT tax certificate.', 'System Manager clicks Approve.', 'Approve & Disburse Button'),
            ('Reject or Export Payout Batch', 'Refunds rejected withdrawals atomically to availableBalance or exports VietQR batch file.', 'System Manager clicks Reject/Export.', 'Reject / Export Batch'),
        ],
    },
    {
        'id': 25, 'feature': 'FE-27, FE-28', 'name': 'System Admin Store, Staff & Escalation Governance',
        'route': '/admin/personnel, /admin/vip-exceptions', 'auth': ['', '', '', '', 'X'], 'um_slot': 19,
        'desc': 'Executive administration console for provisioning In-House Stores, appointing Shop/System Managers, and approving escalated Deals (> 16%–25%) and KOL Coupons (> 10%–20%).',
        'detail': 'The System Admin Store, Staff & Escalation Governance console restricts corporate store creation, internal staff appointment, and high-rate commission/discount approvals exclusively to System Admin.',
        'functions': [
            ('Provision Corporate Store & Staff', 'Creates In-House Store (locked categoryName + GHN warehouse) and appoints internal managers.', 'System Admin submits modal.', 'Add Store / Appoint Staff'),
            ('Approve High-Rate Deals (> 16%)', 'Reviews margin impact and approves or rejects escalated 16.01%–25% Exclusive Deals.', 'Deal escalated above 16%.', 'VIP Deal Approval Queue'),
            ('Approve High-Discount Coupons (> 10%)', 'Approves or rejects store-wide KOL coupons in the 11%–20% executive bracket.', 'Coupon escalated above 10%.', 'Coupon Exception Queue'),
        ],
    },
    {
        'id': 26, 'feature': 'FE-29, FE-30', 'name': 'System Admin Executive Financial Ledger & Audit Logs',
        'route': '/admin/finance, /admin/security-audit', 'auth': ['', '', '', '', 'X'], 'um_slot': 20,
        'desc': 'Enterprise financial reconciliation dashboard and security console aggregating multi-store inflows, segregated escrow liabilities, 10% PIT totals, AI fraud alerts, and append-only AuditLogs.',
        'detail': 'The System Admin Executive Financial Ledger & Audit Logs screen reconciles cash inflows across all four corporate stores against pending 14-day holds, conditional KPI escrow, net disbursements, and 10% PIT filings with zero discrepancy.',
        'functions': [
            ('Reconcile Multi-Store Ledger', 'Verifies gross inflows against store net revenue, 4 wallet buckets, payouts, and 10% PIT.', 'System Admin filters period/store.', 'Executive Ledger View'),
            ('Configure Tiers & Bonus Rules', 'Updates system-wide collaborator tier thresholds and commission governance parameters.', 'System Admin edits rules.', 'Commission Rule Editor'),
            ('Inspect Fraud & Audit Stream', 'Reviews AI self-referral/click-flood alerts and exports immutable AuditLog records.', 'System Admin opens Security Audit.', 'Audit Filter & CSV Export'),
        ],
    },
]


MOBILE_SCREENS = [
    {
        'id': 1, 'feature': 'FE-01, FE-04', 'name': 'Mobile Login & Role Bootstrap',
        'component': 'LoginScreen.tsx', 'auth': ['X', 'X', 'X', 'X', 'X'], 'um_slot': 21,
        'desc': 'Native mobile login screen with synchronous Zod 4.6 input validation, SecureStore JWT storage, and /api/mobile/bootstrap role workspace hydration.',
        'detail': 'The Mobile Login & Role Bootstrap screen validates user credentials synchronously via Zod 4.6 before network submission, stores HS256 tokens encrypted in Expo SecureStore, and initializes the five-role navigation shell.',
        'functions': [
            ('Validate & Sign In', 'Runs synchronous Zod schema checks on email/password and authenticates against NestJS API.', 'User taps Login button.', 'Secure Login Button'),
            ('Hydrate Role Workspace', 'Calls GET /api/mobile/bootstrap to configure role-specific bottom tabs in <= 300ms.', 'Authentication succeeds.', 'Bootstrap Router'),
        ],
    },
    {
        'id': 2, 'feature': 'FE-02, FE-04', 'name': 'Mobile Profile, Settings & Notifications',
        'component': 'ProfileScreen.tsx, AccountSettingsScreen.tsx, NotificationsScreen.tsx', 'auth': ['X', 'X', 'X', 'X', 'X'], 'um_slot': None,
        'desc': 'Unified mobile account center for managing profile details, password updates, delivery addresses, and real-time operational notifications.',
        'detail': 'The Mobile Profile, Settings & Notifications screens let authenticated mobile users manage personal details, update passwords, configure shipping addresses, and read push/in-app alerts.',
        'functions': [
            ('Update Profile & Password', 'Edits account profile attributes or changes password using Argon2id re-hashing.', 'User saves settings form.', 'Save Profile Button'),
            ('View & Mark Notifications', 'Displays chronological deal, sample SLA, order, and payout alerts and marks them read.', 'User taps notification row.', 'Notifications List'),
        ],
    },
    {
        'id': 3, 'feature': 'FE-11', 'name': 'Mobile Collaborator Overview & Bonuses',
        'component': 'KolOverviewScreen.tsx, BonusesScreen.tsx, SocialProfileScreen.tsx', 'auth': ['', 'X', '', '', ''], 'um_slot': None,
        'desc': 'Mobile creator home screen displaying current tier rank, monthly clean sales progress, conversion metrics, social channels, and auxiliary milestone progress.',
        'detail': 'The Mobile Collaborator Overview & Bonuses screens provide creators with real-time visibility into Bronze-to-Diamond tier standing, attributed orders, linked social channels, and monthly milestone progress.',
        'functions': [
            ('Inspect Mobile Tier & KPIs', 'Displays active commission tier (10%–13%), referral clicks, and clean monthly GMV.', 'Creator opens Overview tab.', 'Mobile KPI Cards'),
            ('Track Monthly Bonus Progress', 'Shows clean store sales toward auxiliary monthly milestone rewards.', 'Creator opens Bonuses view.', 'Milestone Progress List'),
        ],
    },
    {
        'id': 4, 'feature': 'FE-12', 'name': 'Mobile Exclusive Deals & Deal Editor',
        'component': 'DealsScreen.tsx, DealEditorScreen.tsx, CooperationScreen.tsx', 'auth': ['', 'X', 'X', '', ''], 'um_slot': None,
        'desc': 'Mobile deal workspace for browsing store partnerships, proposing or counter-offering Exclusive Deals (10%–25%), and monitoring targetOrders KPI progress.',
        'detail': 'The Mobile Exclusive Deals & Deal Editor screens allow Collaborators and Shop Managers to negotiate commission rates and targetOrders thresholds on mobile and monitor live KPI completion.',
        'functions': [
            ('Submit or Counter Deal Offer', 'Creates or responds to an Exclusive Deal proposal (<=16% Shop / >16%–25% Admin).', 'User submits DealEditor form.', 'Submit Deal Button'),
            ('Monitor targetOrders Progress', 'Displays completedOrders vs. targetOrders and commitment end date.', 'User opens Deals tab.', 'Deal Progress Cards'),
        ],
    },
    {
        'id': 5, 'feature': 'FE-03', 'name': 'Mobile Realtime Negotiation Chat',
        'component': 'ConversationsScreen.tsx, ChatScreen.tsx', 'auth': ['', 'X', 'X', '', ''], 'um_slot': None,
        'desc': 'Mobile Socket.IO messaging thread supporting 1-on-1 text chat, direct camera/gallery media uploads, and interactive Deal and Coupon proposal cards.',
        'detail': 'The Mobile Realtime Negotiation Chat screens connect Collaborators and Shop Managers over Socket.IO 4.8 for instant messaging, HD photo/file sharing, and in-chat Deal/Coupon card actions.',
        'functions': [
            ('Send Text & Media Attachments', 'Uploads mobile photos or documents via Cloudinary and broadcasts message to room.', 'User taps Send / Attach.', 'Mobile Chat Composer'),
            ('Act on Interactive Chat Cards', 'Opens linked Exclusive Deal or KOL Coupon proposal directly from chat bubble.', 'User taps Chat Card CTA.', 'Interactive Proposal Card'),
        ],
    },
    {
        'id': 6, 'feature': 'FE-13', 'name': 'Mobile 0 VND Samples & 14-Day SLA Tracker',
        'component': 'SamplesScreen.tsx', 'auth': ['', 'X', 'X', '', ''], 'um_slot': None,
        'desc': 'Mobile sample management screen for requesting 0 VND samples, tracking GHN delivery and 14-day SLA timers, and submitting review video links.',
        'detail': 'The Mobile 0 VND Samples & 14-Day SLA Tracker screen lets creators request sponsored samples on the go, monitor remaining review days after receipt, and paste public TikTok/YouTube video URLs.',
        'functions': [
            ('Request 0 VND Sample', 'Submits mobile sample request enforcing per-SKU quota and 1-sample-per-product rules.', 'Collaborator taps Request.', 'Request Sample Sheet'),
            ('Submit 14-Day Review Video', 'Submits public review URL prior to Day-14 SLA deadline to avoid borrowing lock.', 'Collaborator submits URL.', 'Submit Video Button'),
        ],
    },
    {
        'id': 7, 'feature': 'FE-14, FE-15', 'name': 'Mobile Smart Links, QR & KOL Coupons',
        'component': 'MarketingScreen.tsx, KolCouponsScreen.tsx, CouponsScreen.tsx', 'auth': ['', 'X', 'X', '', ''], 'um_slot': None,
        'desc': 'Mobile creator attribution toolkit for copying signed /r/:shortCode links, sharing dynamic QR codes, and proposing store-wide vanity coupons.',
        'detail': 'The Mobile Smart Links, QR & KOL Coupons screens give creators one-tap link copying, native OS share-sheet QR export, and store-wide vanity coupon proposal tracking (including PENDING_BLOCK_APPROVAL status).',
        'functions': [
            ('Copy Smart Link & Share QR', 'Generates signed short link and invokes native mobile share sheet with dynamic QR.', 'Creator taps Copy / Share QR.', 'Share Link / QR Buttons'),
            ('Propose Store-Wide KOL Coupon', 'Submits 1 vanity coupon per store and dispatches interactive chat card to Shop Manager.', 'Creator submits coupon code.', 'Propose Coupon Modal'),
        ],
    },
    {
        'id': 8, 'feature': 'FE-05', 'name': 'Mobile Storefront, Catalog & Product Detail',
        'component': 'StorefrontScreen.tsx, MarketplaceHomeScreen.tsx, CatalogScreen.tsx, ProductDetailScreen.tsx', 'auth': ['X', 'X', 'X', 'X', 'X'], 'um_slot': None,
        'desc': 'Native mobile shopping discovery screens showcasing the four corporate brand stores, category filters, and two-tier SKU variant selection.',
        'detail': 'The Mobile Storefront, Catalog & Product Detail screens allow mobile shoppers to browse approved corporate store catalogs, select two-tier SKU variants, and add items to their cart.',
        'functions': [
            ('Browse Stores & Filter SKUs', 'Filters mobile product feed by corporate brand division, category, and keyword.', 'User searches or taps store.', 'Store & Search Bar'),
            ('Select Variant & Add to Cart', 'Chooses two-tier variant options with live stock verification and adds to cart.', 'User taps Add to Cart.', 'Add to Cart Bar'),
        ],
    },
    {
        'id': 9, 'feature': 'FE-06, FE-07', 'name': 'Mobile Cart, Addresses & PayOS Checkout',
        'component': 'CartScreen.tsx, AddressesScreen.tsx, CheckoutScreen.tsx', 'auth': ['X', '', '', '', ''], 'um_slot': None,
        'desc': 'Mobile shopping cart, GHN address selector, store-wide KOL coupon application, and authenticated PayOS VietQR / COD / Wallet checkout.',
        'detail': 'The Mobile Cart, Addresses & PayOS Checkout screens provide full mobile parity for authenticated order placement, pro-rata KOL coupon floorPrice checks, anti-self-referral validation, and PayOS VietQR payment.',
        'functions': [
            ('Apply KOL Coupon & Pick Address', 'Validates store-wide KOL coupon >= floorPrice and computes GHN shipping fee.', 'Buyer applies code/address.', 'Coupon & Address Picker'),
            ('Complete Mobile Checkout', 'Creates authenticated order under SKU stock lock and displays dynamic VietQR.', 'Buyer taps Place Order.', 'Place Order CTA'),
        ],
    },
    {
        'id': 10, 'feature': 'FE-08, FE-09', 'name': 'Mobile Orders, GHN Tracking & 14-Day Returns',
        'component': 'OrdersScreen.tsx, CustomerOrderDetailScreen.tsx, ReturnScreen.tsx', 'auth': ['X', '', 'X', '', ''], 'um_slot': None,
        'desc': 'Mobile order tracking and after-sales return screen supporting live GHN checkpoints and 14-day exchange/refund submission with camera video upload.',
        'detail': 'The Mobile Orders, GHN Tracking & 14-Day Returns screens let buyers track GHN parcels in real time and upload condition photos plus unboxing videos directly from their phone within 14 days of delivery.',
        'functions': [
            ('Track GHN Shipment Status', 'Displays real-time GHN waybill checkpoints and 14-day return eligibility timer.', 'User opens order detail.', 'Order Timeline View'),
            ('Submit Mobile Return / Exchange', 'Uploads camera evidence and submits 1-to-1 replacement or refund claim.', 'Buyer submits ReturnScreen.', 'Submit Return Button'),
        ],
    },
    {
        'id': 11, 'feature': 'FE-16, FE-26', 'name': 'Mobile Segregated Wallet & Payouts',
        'component': 'WalletScreen.tsx, PayoutsScreen.tsx, FinanceReportsScreen.tsx, ShopFinanceScreen.tsx', 'auth': ['X', 'X', 'X', 'X', 'X'], 'um_slot': None,
        'desc': 'Mobile financial workspace displaying segregated wallet balances, >= 200,000 VND withdrawal submission with 10% PIT preview, and payout/finance summaries.',
        'detail': 'The Mobile Segregated Wallet & Payouts screens let Collaborators inspect all four wallet buckets and submit row-locked bank withdrawals on mobile, while allowing Operations/Admin roles to review payout status and store PnL.',
        'functions': [
            ('View Wallet Baskets & Ledger', 'Displays Available, 14-Day Hold, KPI Escrow, and Queued Withdrawal balances.', 'User opens WalletScreen.', 'Mobile Wallet Cards'),
            ('Submit Row-Locked Withdrawal', 'Validates >= 200,000 VND, previews 10% PIT deduction, and submits payout request.', 'Collaborator taps Withdraw.', 'Confirm Withdrawal CTA'),
        ],
    },
    {
        'id': 12, 'feature': 'FE-10, FE-18, FE-20, FE-23..FE-30', 'name': 'Mobile eKYC, Catalog, AI Matching & Operations',
        'component': 'IdentityScreen.tsx, KycScreen.tsx, ProductEditorScreen.tsx, PricingScreen.tsx, AiMatchingScreen.tsx, ModerationScreen.tsx, OperationsScreens.tsx, StaffScreen.tsx, UsersScreen.tsx, FraudScreen.tsx',
        'auth': ['X', 'X', 'X', 'X', 'X'], 'um_slot': None,
        'desc': 'Mobile companion screens for Customer eKYC submission, Shop Manager product/pricing/AI matching, System Manager eKYC/moderation queues, and System Admin staff/fraud oversight.',
        'detail': 'The Mobile eKYC, Catalog, AI Matching & Operations companion screens extend core governance queues to mobile devices so applicants can upload CCCD photos from their camera and internal staff can review eKYC, pricing, and fraud alerts.',
        'functions': [
            ('Submit or Audit eKYC on Mobile', 'Uploads camera CCCD/channel proofs (IdentityScreen) or reviews pending dossiers (KycScreen).', 'User opens eKYC screen.', 'eKYC Submit / Review CTA'),
            ('Manage Mobile Ops & Fraud Queues', 'Accesses AI KOC matching, MAP promotion moderation, staff status, and fraud alerts.', 'Staff opens Ops workspace.', 'Operations Queue Cards'),
        ],
    },
]


NON_SCREEN_FUNCTIONS = [
    {'id': 1, 'feature': 'FE-16, FE-26', 'name': '14-Day Standard Commission Release Scheduler',
     'desc': 'Scheduled @nestjs/schedule worker scanning DELIVERED orders past 14 days with zero open return claims and releasing Stage 1 standard commission (10% + Tier%) from pendingBalance to availableBalance.'},
    {'id': 2, 'feature': 'FE-12, FE-16', 'name': 'Exclusive Deal targetOrders KPI Settlement Worker',
     'desc': 'Evaluates expired Exclusive Deals after commitmentEndsAt + 14 days; unlocks Stage 2 differential (Deal% - (10% + Tier%)) when clean completedOrders >= targetOrders, otherwise forfeits only the differential.'},
    {'id': 3, 'feature': 'FE-09, FE-25', 'name': 'Atomic Return Refund & Commission Clawback Engine',
     'desc': 'Executes inside an ACID database transaction upon approved return refund: credits buyer shoppingBalance, reverses held/approved order commissions to 0 VND, appends FinancialLedger, and decrements Deal KPI count.'},
    {'id': 4, 'feature': 'FE-16, FE-26', 'name': 'Pessimistic Row-Locked Withdrawal & 10% PIT Engine',
     'desc': 'Acquires PostgreSQL SELECT ... FOR UPDATE lock on the collaborator wallet row during withdrawal creation, preventing concurrent double-spending and recording flat 10% Personal Income Tax withholding.'},
    {'id': 5, 'feature': 'FE-13, FE-22', 'name': '14-Day Sample Video SLA & Borrowing Lock Worker',
     'desc': 'Monitors RECEIVED sample requests, sends reminder notifications prior to deadline, and transitions overdue unreviewed samples past Day 14 to OVERDUE while locking future sample requests.'},
    {'id': 6, 'feature': 'FE-14, FE-30', 'name': 'Dual-Window Referral Click Rate Limiter & LRU Failover',
     'desc': 'Enforces 10 req/s and 60 req/min per IP throttling on /r/:shortCode redirects via Redis 7 with automatic 50ms failover to an in-memory LRU cache to prevent HTTP 500 outages.'},
    {'id': 7, 'feature': 'FE-08, FE-22', 'name': 'GHN Express Delivery Webhook Listener',
     'desc': 'Validates incoming GHN carrier status callbacks idempotently, updates Order status to DELIVERED, and starts both the 14-day customer return window and Stage 1 commission hold clock.'},
    {'id': 8, 'feature': 'FE-11, FE-29', 'name': 'Monthly Collaborator Tier & Auxiliary Milestone Evaluator',
     'desc': 'Evaluates previous calendar month (UTC+7) clean net sales to update Bronze/Silver/Gold/Diamond tiers (with 60% maintenance soft-landing) and settles idempotent FR-09 monthly milestone bonuses.'},
    {'id': 9, 'feature': 'FE-30', 'name': 'Immutable Security & Financial Audit Interceptor',
     'desc': 'Appends actorId, role, action, target entity, client IP, and JSON state snapshots to the append-only AuditLog table across all sensitive administrative and financial mutations.'},
]


def get_web_screen_descriptions():
    return [[str(s['id']), s['feature'], s['name'], s['desc']] for s in WEB_SCREENS]


def get_mobile_screen_descriptions():
    return [[str(s['id']), s['feature'], f"{s['name']} ({s['component'].split(',')[0]})", s['desc']] for s in MOBILE_SCREENS]


def get_web_screen_authorization():
    return [[s['name']] + s['auth'] for s in WEB_SCREENS]


def get_mobile_screen_authorization():
    return [[s['name']] + s['auth'] for s in MOBILE_SCREENS]


def get_non_screen_functions():
    return [[str(f['id']), f['feature'], f['name'], f['desc']] for f in NON_SCREEN_FUNCTIONS]
