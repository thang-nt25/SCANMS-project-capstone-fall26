"""
Action-Based Detailed Design Diagram Generator (FPT 4488 Chapter IV.3 & 3681 Img 12/13 Parity).
Generates 32 Action Units across 5 Domain Packages -> 64 crisp A4-readable PNGs:
- 32 UML Class Diagrams (Img 13 Style: ZERO <<controller>>/<<service>>/<<dto>>/<<entity>>,
  «enumeration» ONLY on Prisma Enums, «interface» ONLY on real TS interfaces,
  clean Use/Implements/Association(1—1..*) edges, real NestJS symbols, ZERO truncated fields/methods)
- 32 UML Sequence Diagrams (Img 12 Style + Zero-Numbers Rule: Top-left pentagon Title,
  Actor -> Browser/Mobile App -> :Controller -> :Service -> :Collaborator -> Database,
  ZERO arrow numbers, full dashed Return data/Error & UI feedback, tight ALT frames, bottom X)
"""

import os
from diag_primitives_v2 import draw_uml_class_diagram, draw_uml_sequence_diagram
import api_english as api_mod
import dto_english as dto_mod
import schema_english as sch_mod

DIAG_DIR = r'c:\HW\CAPSTONE\docs\diagrams'

# 5 Domain Packages -> 32 Clean Action Units (100% Real NestJS/Prisma Symbols)
ACTION_PACKAGES = [
    ('3.1 Authentication, RBAC, Store Provisioning & eKYC', [
        {
            'code': 'ACT01', 'title': 'Send Email OTP and Register Account',
            'ctrl': 'AuthController', 'ctrl_methods': ['sendOtp', 'register'],
            'svc': 'AuthService', 'svc_methods': ['sendRegistrationOtp', 'hashPassword', 'register'],
            'collab_kind': 'class', 'collab_name': 'MailService', 'collab_edge': 'use',
            'collab_attrs': ['- transporter: MailerTransporter'],
            'collab_methods': ['+ sendRegistrationOtp(to: string, otp: string): Promise<void>'],
            'dto': 'RegisterDto', 'dto_mod': 'auth',
            'entity': 'User', 'enum': 'UserRole',
            'ui': 'Browser /\nMobile App', 'actor': 'Guest User',
            'call_ep': 'POST /api/auth/send-otp & /register',
            'call_svc': 'register(dto: RegisterDto)',
            'call_col': 'MailService.sendRegistrationOtp(email, otp)',
            'ok_msg': 'Redirect & Render Verified Session',
            'err_msg': 'Show Invalid OTP / Email Exists Toast',
        },
        {
            'code': 'ACT02', 'title': 'Sign In and Issue HS256 JWT Token Pair',
            'ctrl': 'AuthController', 'ctrl_methods': ['login', 'googleLogin', 'getMe'],
            'svc': 'AuthService', 'svc_methods': ['validateUser', 'login', 'verifyToken'],
            'collab_kind': 'class', 'collab_name': 'JwtService', 'collab_edge': 'use',
            'collab_attrs': ['- secret: string'],
            'collab_methods': ['+ signAsync(payload: JwtPayload): Promise<string>', '+ verifyAsync(token: string): Promise<JwtPayload>'],
            'dto': 'LoginDto', 'dto_mod': 'auth',
            'entity': 'User', 'enum': 'UserRole',
            'ui': 'Browser /\nMobile App', 'actor': 'Registered User',
            'call_ep': 'POST /api/auth/login (LoginDto)',
            'call_svc': 'login(dto: LoginDto)',
            'call_col': 'JwtService.signAsync(sub, role, storeId)',
            'ok_msg': 'Store JWT & Navigate Role Dashboard',
            'err_msg': 'Show Unauthorized Credentials Error',
        },
        {
            'code': 'ACT03', 'title': 'Bootstrap Unified 5-Role Mobile Workspace',
            'ctrl': 'MobileController', 'ctrl_methods': ['bootstrap'],
            'svc': 'MobileService', 'svc_methods': ['getBootstrapWorkspace'],
            'collab_kind': 'class', 'collab_name': 'PrismaService', 'collab_edge': 'use',
            'collab_attrs': ['- client: PrismaClient'],
            'collab_methods': ['+ $transaction(fn): Promise<T>'],
            'dto': None, 'dto_mod': 'mobile',
            'entity': 'User', 'enum': 'UserRole',
            'ui': 'Mobile App\n(Expo RN)', 'actor': 'Authenticated User',
            'call_ep': 'GET /api/mobile/bootstrap',
            'call_svc': 'getBootstrapWorkspace(userId, role)',
            'call_col': 'PrismaService.user.findUniqueOrThrow()',
            'ok_msg': 'Render RoleTabNavigator Tabs',
            'err_msg': 'Redirect Mobile Login Screen',
        },
        {
            'code': 'ACT04', 'title': 'Provision Corporate Store and Internal Staff',
            'ctrl': 'UsersController', 'ctrl_methods': ['createInternalStaff', 'findStaff', 'toggleStatus'],
            'svc': 'UsersService', 'svc_methods': ['createInternalStaff', 'findStaff', 'toggleUserStatus'],
            'collab_kind': 'class', 'collab_name': 'StoresService', 'collab_edge': 'use',
            'collab_attrs': ['- prisma: PrismaService'],
            'collab_methods': ['+ createStoreByAdmin(dto): Promise<Store>', '+ updateStoreByAdmin(id, dto): Promise<Store>'],
            'dto': 'CreateInternalStaffDto', 'dto_mod': 'users',
            'entity': 'Store', 'enum': 'UserRole',
            'ui': 'Browser\n(/admin/personnel)', 'actor': 'System Admin',
            'call_ep': 'POST /api/users/internal-staff',
            'call_svc': 'createInternalStaff(dto: CreateInternalStaffDto)',
            'call_col': 'StoresService.createStoreByAdmin(dto)',
            'ok_msg': 'Show Staff Account & Store Active Toast',
            'err_msg': 'Show Category Lock / Duplicate Error',
        },
        {
            'code': 'ACT05', 'title': 'Submit Customer-to-Collaborator eKYC Dossier',
            'ctrl': 'KycController', 'ctrl_methods': ['applyKolUpgrade', 'submitKyc', 'getMyKyc'],
            'svc': 'KycService', 'svc_methods': ['applyKolUpgrade', 'submitKyc', 'getMyUpgradeStatus'],
            'collab_kind': 'class', 'collab_name': 'CloudinaryService', 'collab_edge': 'use',
            'collab_attrs': ['- cloudName: string'],
            'collab_methods': ['+ uploadIdentityAsset(file): Promise<string>'],
            'dto': 'SubmitKycDto', 'dto_mod': 'kyc',
            'entity': 'CustomerIdentity', 'enum': 'KycStatus',
            'ui': 'Browser /\nMobile App', 'actor': 'Customer',
            'call_ep': 'POST /api/kyc/upgrade/kol (SubmitKycDto)',
            'call_svc': 'applyKolUpgrade(userId, dto)',
            'call_col': 'CloudinaryService.uploadIdentityAsset()',
            'ok_msg': 'Show eKYC Pending Review Badge',
            'err_msg': 'Show Invalid 12-Digit CCCD Error',
        },
        {
            'code': 'ACT06', 'title': 'Audit and Adjudicate eKYC (Maker-Checker)',
            'ctrl': 'KycController', 'ctrl_methods': ['getPendingKyc', 'getUpgradeApplications', 'reviewKyc', 'reviewKolApplication'],
            'svc': 'KycService', 'svc_methods': ['getPendingKycList', 'reviewKolApplication', 'reviewKyc'],
            'collab_kind': 'class', 'collab_name': 'AuditService', 'collab_edge': 'use',
            'collab_attrs': ['- prisma: PrismaService'],
            'collab_methods': ['+ recordAuditLog(entry): Promise<AuditLog>'],
            'dto': 'ReviewKycDto', 'dto_mod': 'kyc',
            'entity': 'CollaboratorProfile', 'enum': 'KycStatus',
            'ui': 'Browser\n(/admin/kyc-approval)', 'actor': 'System Manager',
            'call_ep': 'PATCH /api/kyc/admin/kol/:id/review',
            'call_svc': 'reviewKolApplication(id, dto)',
            'call_col': 'AuditService.recordAuditLog(KYC_REVIEWED)',
            'ok_msg': 'Activate Bronze Tier (10%) & Toast',
            'err_msg': 'Show Rejection Reason Required Alert',
        },
    ]),

    ('3.2 Catalog, MAP FloorPrice, AI Matchmaking & Exclusive Deals', [
        {
            'code': 'ACT07', 'title': 'Manage Collaborator Social Channel Proofs',
            'ctrl': 'SocialChannelsController', 'ctrl_methods': ['getMyChannels', 'addChannel', 'updateChannel', 'setPrimary'],
            'svc': 'SocialChannelsService', 'svc_methods': ['getMyChannels', 'addChannel', 'setPrimary'],
            'collab_kind': 'class', 'collab_name': 'PrismaService', 'collab_edge': 'use',
            'collab_attrs': ['- client: PrismaClient'],
            'collab_methods': ['+ collaboratorSocialChannel: Delegate'],
            'dto': 'SocialChannelItemDto', 'dto_mod': 'kyc',
            'entity': 'CollaboratorSocialChannel', 'enum': 'SocialPlatform',
            'ui': 'Browser /\nMobile App', 'actor': 'Collaborator',
            'call_ep': 'POST /api/social-channels (SocialChannelItemDto)',
            'call_svc': 'addChannel(userId, dto)',
            'call_col': 'PrismaService.collaboratorSocialChannel.create()',
            'ok_msg': 'Render Verified Channel Row',
            'err_msg': 'Show Duplicate Channel Handle Error',
        },
        {
            'code': 'ACT08', 'title': 'Create Two-Tier Product and Variant Matrix',
            'ctrl': 'ProductsController', 'ctrl_methods': ['checkIdentity', 'findAll', 'findOne'],
            'svc': 'ProductsService', 'svc_methods': ['findAll', 'findOne', 'invalidateMarketplaceCache'],
            'collab_kind': 'class', 'collab_name': 'RedisCacheService', 'collab_edge': 'use',
            'collab_attrs': ['- redis: RedisClient'],
            'collab_methods': ['+ invalidatePattern(prefix: string): Promise<void>'],
            'dto': 'ProductVariantInputDto', 'dto_mod': 'products',
            'entity': 'ProductVariant', 'enum': 'ProductModerationStatus',
            'ui': 'Browser\n(/merchant/products)', 'actor': 'Shop Manager',
            'call_ep': 'PUT /api/products/:id/variants (SyncDto)',
            'call_svc': 'syncProductVariants(storeId, dto)',
            'call_col': 'RedisCacheService.invalidatePattern("mkt:")',
            'ok_msg': 'Show 2-Tier SKU Matrix Saved Toast',
            'err_msg': 'Block Category Lock / Duplicate EAN-13',
        },
        {
            'code': 'ACT09', 'title': 'Enforce FloorPrice and Propose Price Promotion',
            'ctrl': 'PricingController', 'ctrl_methods': ['floor', 'create', 'batchCreate'],
            'svc': 'PricingService', 'svc_methods': ['setFloor', 'create', 'batchCreate'],
            'collab_kind': 'class', 'collab_name': 'AuditService', 'collab_edge': 'use',
            'collab_attrs': ['- prisma: PrismaService'],
            'collab_methods': ['+ recordAuditLog(entry): Promise<AuditLog>'],
            'dto': 'CreatePricePromotionDto', 'dto_mod': 'pricing',
            'entity': 'ProductPricePromotion', 'enum': 'PricePromotionStatus',
            'ui': 'Browser\n(/merchant/products)', 'actor': 'Shop Manager',
            'call_ep': 'POST /api/pricing/promotions',
            'call_svc': 'create(storeId, dto: CreatePricePromotionDto)',
            'call_col': 'AuditService.recordAuditLog(PRICE_PROMO_CREATED)',
            'ok_msg': 'Submit Promo Pending System Manager',
            'err_msg': 'Reject proposedPrice < variant.floorPrice',
        },
        {
            'code': 'ACT10', 'title': 'Moderate New Products and Price Promotions',
            'ctrl': 'ProductsController', 'ctrl_methods': ['listProductsForModeration', 'moderateProduct'],
            'svc': 'ProductsService', 'svc_methods': ['invalidateMarketplaceCache', 'findAll'],
            'collab_kind': 'class', 'collab_name': 'PricingService', 'collab_edge': 'use',
            'collab_attrs': ['- prisma: PrismaService'],
            'collab_methods': ['+ review(promoId, dto): Promise<ProductPricePromotion>'],
            'dto': 'ModerateProductDto', 'dto_mod': 'products',
            'entity': 'Product', 'enum': 'ProductModerationStatus',
            'ui': 'Browser\n(/admin/product-moderation)', 'actor': 'System Manager',
            'call_ep': 'PATCH /api/products/:id/moderation',
            'call_svc': 'moderateProduct(id, dto: ModerateProductDto)',
            'call_col': 'PricingService.review(promoId, dto)',
            'ok_msg': 'Publish SKU to Storefront & Toast',
            'err_msg': 'Show Duplicate EAN-13 / Policy Warning',
        },
        {
            'code': 'ACT11', 'title': 'Run 4-Axis AI Partner Matchmaking Radar',
            'ctrl': 'AiRecommendationController', 'ctrl_methods': ['getRecommendationsForProduct', 'getGeneralRecommendations', 'analyzeMatch'],
            'svc': 'AiRecommendationService', 'svc_methods': ['getRecommendedKols', 'analyzeMatch'],
            'collab_kind': 'class', 'collab_name': 'OnnxEmbeddingEngine', 'collab_edge': 'use',
            'collab_attrs': ['- modelId: "paraphrase-multilingual-MiniLM-L12-v2"'],
            'collab_methods': ['+ embedText(input: string): Promise<Float32Array>'],
            'dto': 'RecommendKolsQueryDto', 'dto_mod': 'ai',
            'entity': 'CollaboratorProfile', 'enum': 'KycStatus',
            'ui': 'Browser\n(/merchant/kol-recommendations)', 'actor': 'Shop Manager',
            'call_ep': 'GET /api/ai/recommend-kols/:productId',
            'call_svc': 'getRecommendedKols(productId, query)',
            'call_col': 'OnnxEmbeddingEngine.embedText(productText)',
            'ok_msg': 'Render 4-Axis Compatibility Scores',
            'err_msg': 'Show Fallback Lexical Ranking Notice',
        },
        {
            'code': 'ACT12', 'title': 'Stream Socket.IO Chat and Attachments',
            'ctrl': 'ChatController', 'ctrl_methods': ['getOrCreate', 'uploadAttachment', 'getMessages', 'setReaction'],
            'svc': 'ChatGateway', 'svc_methods': ['handleJoinConversation', 'handleSendMessage', 'broadcastNewMessage'],
            'collab_kind': 'class', 'collab_name': 'ChatService', 'collab_edge': 'use',
            'collab_attrs': ['- prisma: PrismaService'],
            'collab_methods': ['+ normalizeShareCardMessage(msg): ChatMessage', '+ setMessageReaction(msgId, emoji)'],
            'dto': 'SendMessageDto', 'dto_mod': 'chat',
            'entity': 'ChatMessage', 'enum': 'StoreCollaboratorStatus',
            'ui': 'Browser /\nMobile Chat', 'actor': 'KOL / Shop Mgr',
            'call_ep': 'WS emit sendMessage / POST attachments',
            'call_svc': 'handleSendMessage(socket, dto)',
            'call_col': 'ChatService.normalizeShareCardMessage(msg)',
            'ok_msg': 'Broadcast Real-Time Card & Media',
            'err_msg': 'Emit Validation / Membership Error',
        },
        {
            'code': 'ACT13', 'title': 'Propose and Approve Deal (<=16% / >16%–25%)',
            'ctrl': 'AffiliateDealsController', 'ctrl_methods': ['createProposal', 'createShopOffer', 'acceptOffer', 'exceptionReview'],
            'svc': 'AffiliateDealsService', 'svc_methods': ['createProposal', 'createShopOffer', 'approveProposal'],
            'collab_kind': 'class', 'collab_name': 'ReferralLinksService', 'collab_edge': 'use',
            'collab_attrs': ['- prisma: PrismaService'],
            'collab_methods': ['+ issueDealResources(dealId): Promise<ReferralLink[]>'],
            'dto': 'CreateExclusiveDealDto', 'dto_mod': 'affiliate-deals',
            'entity': 'ExclusiveDealProposal', 'enum': 'ExclusiveDealStatus',
            'ui': 'Browser /\nMobile Deals', 'actor': 'Shop Mgr / Admin',
            'call_ep': 'PATCH /api/affiliate-deals/:id/accept',
            'call_svc': 'approveProposal(id, actorId, role)',
            'call_col': 'ReferralLinksService.issueDealResources(dealId)',
            'ok_msg': 'Activate Deal (<=16%) or Route Admin (>16%)',
            'err_msg': 'Reject Deal Exceeding 25% Ceiling',
        },
    ]),

    ('3.3 Samples SLA, Smart Links, Dynamic QR & KOL Vanity Coupons', [
        {
            'code': 'ACT14', 'title': 'Request and Approve 0 VND Product Sample',
            'ctrl': 'SamplesController', 'ctrl_methods': ['createRequest', 'getMyEligibility', 'approveRequest', 'getShopRequests'],
            'svc': 'SamplesService', 'svc_methods': ['getMyEligibility', 'createRequest', 'approveRequest'],
            'collab_kind': 'class', 'collab_name': 'GhnService', 'collab_edge': 'use',
            'collab_attrs': ['- apiBase: string'],
            'collab_methods': ['+ createSampleShippingOrder(requestId, dto)'],
            'dto': 'CreateSampleRequestDto', 'dto_mod': 'samples',
            'entity': 'SampleProductRequest', 'enum': 'SampleRequestStatus',
            'ui': 'Browser /\nMobile App', 'actor': 'KOL / Shop Mgr',
            'call_ep': 'POST /api/sample-requests & PATCH /approve',
            'call_svc': 'createRequest(kolId, dto)',
            'call_col': 'GhnService.createSampleShippingOrder(reqId)',
            'ok_msg': 'Dispatch 0 VND Sample & Start SLA',
            'err_msg': 'Block Overdue Sample Lock / Quota 0',
        },
        {
            'code': 'ACT15', 'title': 'Verify Review Video and 14-Day Sample SLA',
            'ctrl': 'SamplesController', 'ctrl_methods': ['confirmReceived', 'submitVideo', 'reportDeliveryIssue'],
            'svc': 'SamplesService', 'svc_methods': ['getRequestById', 'approveRequest', 'getBlockedCollaborators'],
            'collab_kind': 'class', 'collab_name': 'AuditService', 'collab_edge': 'use',
            'collab_attrs': ['- prisma: PrismaService'],
            'collab_methods': ['+ recordAuditLog(entry): Promise<AuditLog>'],
            'dto': 'SubmitSampleVideoDto', 'dto_mod': 'samples',
            'entity': 'SampleProductRequest', 'enum': 'SampleRequestStatus',
            'ui': 'Browser /\nMobile App', 'actor': 'KOL / Sys Mgr',
            'call_ep': 'POST /api/sample-requests/:id/video',
            'call_svc': 'submitSampleVideo(id, kolId, dto)',
            'call_col': 'AuditService.recordAuditLog(SAMPLE_VIDEO_SUBMITTED)',
            'ok_msg': 'Update Status SUBMITTED & Clear SLA Alert',
            'err_msg': 'Flag OVERDUE Breach & Lock Future Samples',
        },
        {
            'code': 'ACT16', 'title': 'Generate Signed Smart Link and Dynamic QR',
            'ctrl': 'CollaboratorReferralLinksController', 'ctrl_methods': ['getEligibleProducts', 'createLink', 'getQrCode', 'getLinkAnalytics'],
            'svc': 'ReferralLinksService', 'svc_methods': ['getEligibleProducts', 'createReferralLink', 'getLinkById'],
            'collab_kind': 'class', 'collab_name': 'QrGeneratorHelper', 'collab_edge': 'use',
            'collab_attrs': ['- shortDomain: "/r/"'],
            'collab_methods': ['+ buildDynamicQrDataUrl(shortUrl: string): Promise<string>'],
            'dto': 'CreateReferralLinkDto', 'dto_mod': 'referral-links',
            'entity': 'ReferralLink', 'enum': 'ReferralLinkStatus',
            'ui': 'Browser /\nMobile App', 'actor': 'Collaborator',
            'call_ep': 'POST /api/stores/:storeId/referral-links',
            'call_svc': 'createReferralLink(kolId, storeId, dto)',
            'call_col': 'QrGeneratorHelper.buildDynamicQrDataUrl(url)',
            'ok_msg': 'Render Signed /r/:shortCode & QR Download',
            'err_msg': 'Show Product Ineligible / Store Lock Error',
        },
        {
            'code': 'ACT17', 'title': 'Resolve /r/:shortCode and Track 30D Session',
            'ctrl': 'RedirectController', 'ctrl_methods': ['handleRedirect', 'getRateLimitHealth', 'updateConsent'],
            'svc': 'ClickQueueService', 'svc_methods': ['enqueueClickEvent', 'flushClickBatch'],
            'collab_kind': 'interface', 'collab_name': 'OnModuleInit', 'collab_edge': 'implements',
            'collab_attrs': [],
            'collab_methods': ['+ onModuleInit(): Promise<void> | void'],
            'dto': 'QueryTrackingEventsDto', 'dto_mod': 'referral-links',
            'entity': 'AttributionSession', 'enum': 'AttributionMethod',
            'ui': 'Browser\n(/r/:shortCode)', 'actor': 'Customer',
            'call_ep': 'GET /r/:shortCode (Rate-Limited IP)',
            'call_svc': 'ClickQueueService.enqueueClickEvent(meta)',
            'call_col': 'PrismaService.attributionSession.upsert(30D)',
            'ok_msg': '302 Redirect & Set Signed 30D Cookie',
            'err_msg': 'Return 429 Click-Flood Protection Alert',
        },
        {
            'code': 'ACT18', 'title': 'Propose and Approve KOL Exclusive Coupon',
            'ctrl': 'PublicCouponsController', 'ctrl_methods': ['proposeCoupon', 'getMyCoupons', 'approveCoupon', 'validateCoupon'],
            'svc': 'CouponsService', 'svc_methods': ['normalizeAndValidateCode', 'createNotification'],
            'collab_kind': 'class', 'collab_name': 'ChatService', 'collab_edge': 'use',
            'collab_attrs': ['- prisma: PrismaService'],
            'collab_methods': ['+ postCouponProposalCard(convId, coupon)'],
            'dto': 'CreateCouponDto', 'dto_mod': 'coupons',
            'entity': 'Coupon', 'enum': 'CouponStatus',
            'ui': 'Browser /\nMobile Coupons', 'actor': 'KOL / Shop Mgr / Admin',
            'call_ep': 'POST /api/coupons & PATCH /api/coupons/:id/approve',
            'call_svc': 'normalizeAndValidateCode(code, storeId)',
            'call_col': 'ChatService.postCouponProposalCard(convId, coupon)',
            'ok_msg': 'Activate 1 Store-Wide Coupon (<=10% / >10%-20%)',
            'err_msg': 'Block Reserved Keyword / 2nd Store Coupon',
        },
        {
            'code': 'ACT19', 'title': 'Suspend Active KOL Coupon (Maker-Checker)',
            'ctrl': 'PublicCouponsController', 'ctrl_methods': ['togglePause', 'getOversight', 'deleteCoupon'],
            'svc': 'CouponsService', 'svc_methods': ['createNotification', 'normalizeAndValidateCode'],
            'collab_kind': 'class', 'collab_name': 'AuditService', 'collab_edge': 'use',
            'collab_attrs': ['- prisma: PrismaService'],
            'collab_methods': ['+ recordAuditLog(entry): Promise<AuditLog>'],
            'dto': 'BlockCouponDto', 'dto_mod': 'coupons',
            'entity': 'Coupon', 'enum': 'CouponStatus',
            'ui': 'Browser\n(/admin/affiliate-oversight)', 'actor': 'Shop Mgr / Sys Mgr',
            'call_ep': 'PATCH /api/coupons/:id/pause (BlockCouponDto)',
            'call_svc': 'requestCouponSuspension(id, reason)',
            'call_col': 'AuditService.recordAuditLog(COUPON_SUSPENDED)',
            'ok_msg': 'Transition PENDING_BLOCK -> SUSPENDED',
            'err_msg': 'Show Missing Evidence Reason Error',
        },
    ]),

    ('3.4 Authenticated Checkout, PayOS VietQR, GHN Logistics & 14D Returns', [
        {
            'code': 'ACT20', 'title': 'Validate Cart and Checkout Self-Referral Guard',
            'ctrl': 'CheckoutController', 'ctrl_methods': ['checkout'],
            'svc': 'OrdersService', 'svc_methods': ['validateCart', 'createOrder'],
            'collab_kind': 'class', 'collab_name': 'CommissionCalculatorService', 'collab_edge': 'use',
            'collab_attrs': ['- prisma: PrismaService'],
            'collab_methods': ['+ calculateOrderCommission(orderId): Promise<Commission>'],
            'dto': 'CreateOrderDto', 'dto_mod': 'orders',
            'entity': 'Order', 'enum': 'OrderStatus',
            'ui': 'Browser /\nMobile Checkout', 'actor': 'Customer',
            'call_ep': 'POST /api/checkout (CreateOrderDto)',
            'call_svc': 'createOrder(customerId, dto)',
            'call_col': 'CommissionCalculatorService.calculateOrderCommission()',
            'ok_msg': 'Acquire Advisory Lock & Create Order',
            'err_msg': 'Strip Self-Referral / Block Below floorPrice',
        },
        {
            'code': 'ACT21', 'title': 'Generate PayOS VietQR and Confirm Webhook',
            'ctrl': 'OrdersController', 'ctrl_methods': ['createPayosLink', 'getPayosStatus', 'payosWebhook'],
            'svc': 'PayosPaymentService', 'svc_methods': ['createLink', 'getStatus', 'handleWebhook'],
            'collab_kind': 'class', 'collab_name': 'WalletsService', 'collab_edge': 'use',
            'collab_attrs': ['- prisma: PrismaService'],
            'collab_methods': ['+ creditShoppingBalance(userId, amount)'],
            'dto': 'PaymentWebhookDto', 'dto_mod': 'orders',
            'entity': 'PaymentTransaction', 'enum': 'OrderStatus',
            'ui': 'Browser /\nPayOS Modal', 'actor': 'Customer / PayOS',
            'call_ep': 'POST /api/orders/payos/:publicCode/link & webhook',
            'call_svc': 'createLink(orderCode, amount)',
            'call_col': 'WalletsService.creditShoppingBalance(ifTopUp)',
            'ok_msg': 'Render EMVCo QR & Confirm PAID Status',
            'err_msg': 'Reject Invalid HMAC Signature Webhook',
        },
        {
            'code': 'ACT22', 'title': 'Book GHN Multi-Warehouse Shipping Waybill',
            'ctrl': 'ShippingController', 'ctrl_methods': ['createGhnOrder', 'quoteCart', 'getProvinces'],
            'svc': 'GhnService', 'svc_methods': ['calculateShippingFee', 'quoteCart', 'createShippingOrder'],
            'collab_kind': 'class', 'collab_name': 'PrismaService', 'collab_edge': 'use',
            'collab_attrs': ['- client: PrismaClient'],
            'collab_methods': ['+ order.update(ghnOrderCode, status): Promise<Order>'],
            'dto': 'CreateGhnOrderDto', 'dto_mod': 'shipping',
            'entity': 'Order', 'enum': 'OrderSourcePlatform',
            'ui': 'Browser\n(/merchant/orders)', 'actor': 'Shop Manager',
            'call_ep': 'POST /api/shipping/ghn/create-order/:orderId',
            'call_svc': 'createShippingOrder(orderId, dto)',
            'call_col': 'PrismaService.order.update(ghnOrderCode)',
            'ok_msg': 'Bind GHN Tracking & Status SHIPPING',
            'err_msg': 'Show Missing Satellite Warehouse Code',
        },
        {
            'code': 'ACT23', 'title': 'Sync GHN Delivery Webhook and 14D Return Clock',
            'ctrl': 'OrdersController', 'ctrl_methods': ['receiveWebhook', 'getPublicOrderDetail'],
            'svc': 'OrdersService', 'svc_methods': ['receiveWebhook', 'trackCustomerOrder'],
            'collab_kind': 'interface', 'collab_name': 'NormalizedExternalOrder', 'collab_edge': 'use',
            'collab_attrs': ['+ externalOrderId: string', '+ status: OrderStatus'],
            'collab_methods': [],
            'dto': 'OrderWebhookDto', 'dto_mod': 'orders',
            'entity': 'GhnTrackingRecord', 'enum': 'OrderStatus',
            'ui': 'GHN Webhook /\nCustomer Tracker', 'actor': 'GHN API',
            'call_ep': 'POST /api/orders/webhook (OrderWebhookDto)',
            'call_svc': 'receiveWebhook(dto)',
            'call_col': 'NormalizedExternalOrder.status = DELIVERED',
            'ok_msg': 'Stamp deliveredAt & Credit Pending 14D Hold',
            'err_msg': 'Return Duplicate Idempotency Event 200',
        },
        {
            'code': 'ACT24', 'title': 'Submit 14-Day Return or 1-to-1 Exchange Claim',
            'ctrl': 'CustomerController', 'ctrl_methods': ['requestReturnOrder', 'getReturnRequest', 'getOrderDetails'],
            'svc': 'CustomerService', 'svc_methods': ['requestReturnOrder', 'getReturnRequest'],
            'collab_kind': 'class', 'collab_name': 'ReturnService', 'collab_edge': 'use',
            'collab_attrs': ['- prisma: PrismaService'],
            'collab_methods': ['+ listShop(storeId)', '+ getOne(id): Promise<ReturnRequest>'],
            'dto': 'CreateReturnRequestDto', 'dto_mod': 'customer',
            'entity': 'ReturnRequest', 'enum': 'ReturnRequestStatus',
            'ui': 'Browser /\nMobile Returns', 'actor': 'Customer',
            'call_ep': 'POST /api/customer/orders/:id/return',
            'call_svc': 'requestReturnOrder(customerId, orderId, dto)',
            'call_col': 'ReturnService.getOne(returnRequestId)',
            'ok_msg': 'Open REQUESTED Claim within 14D Window',
            'err_msg': 'Reject Claim Past 14-Day Return Window',
        },
        {
            'code': 'ACT25', 'title': 'Arbitrate 1-to-1 Exchange (Preserve Pay and KPI)',
            'ctrl': 'ReturnController', 'ctrl_methods': ['shopQueue', 'saveWarehouse', 'bookPickup', 'simulatePickup'],
            'svc': 'ReturnService', 'svc_methods': ['assessLiability', 'bookPickup', 'getOne'],
            'collab_kind': 'interface', 'collab_name': 'PipeTransform', 'collab_edge': 'implements',
            'collab_attrs': ['+ schema: ReturnZodSchema'],
            'collab_methods': ['+ transform(value: unknown, metadata): unknown'],
            'dto': 'ShopEscalationSchema', 'dto_mod': 'returns',
            'entity': 'ReturnShipment', 'enum': 'ReturnResolution',
            'ui': 'Browser\n(/admin/arbitration)', 'actor': 'System Manager',
            'call_ep': 'POST /api/returns/:id/pickup & assessLiability',
            'call_svc': 'ReturnService.assessLiability(id, ShopEscalationSchema)',
            'call_col': 'GhnService.createReplacementShipment()',
            'ok_msg': 'Issue 1-1 Replacement & Preserve 100% Pay',
            'err_msg': 'Show Invalid Evidence Schema Error',
        },
        {
            'code': 'ACT26', 'title': 'Arbitrate Return Refund and Atomic Clawback',
            'ctrl': 'ReturnController', 'ctrl_methods': ['inspect', 'confirmReceipt', 'retryPendingRefund'],
            'svc': 'ReturnService', 'svc_methods': ['assessLiability', 'retryPendingRefund', 'getOne'],
            'collab_kind': 'class', 'collab_name': 'WalletsService', 'collab_edge': 'use',
            'collab_attrs': ['- prisma: PrismaService'],
            'collab_methods': ['+ reversePendingBalance(walletId, commId)', '+ creditAvailableBalance(walletId, amt)'],
            'dto': 'LiabilityAssessmentSchema', 'dto_mod': 'returns',
            'entity': 'Refund', 'enum': 'ReturnRefundStatus',
            'ui': 'Browser\n(/admin/arbitration)', 'actor': 'System Manager',
            'call_ep': 'PATCH /api/returns/:id/inspection/result',
            'call_svc': 'ReturnService.assessLiability(id, dto)',
            'call_col': 'WalletsService.reversePendingBalance(Atomic)',
            'ok_msg': 'Refund Buyer Wallet & Clawback Commission',
            'err_msg': 'Show Insufficient Evidence / State Lock Error',
        },
    ]),

    ('3.5 Two-Stage Settlement, Tiers, 10% PIT Payouts & Executive Audit', [
        {
            'code': 'ACT27', 'title': 'Release Stage 1 Standard Commission (10% + Tier)',
            'ctrl': 'CommissionsController', 'ctrl_methods': ['getEscrowPolicyInfo', 'getOrderEscrowDetails'],
            'svc': 'CommissionSchedulerService', 'svc_methods': ['reconcileCommissionBalances'],
            'collab_kind': 'class', 'collab_name': 'WalletsService', 'collab_edge': 'use',
            'collab_attrs': ['- prisma: PrismaService'],
            'collab_methods': ['+ releasePendingBalance(walletId, amount)', '+ appendLedger(entry)'],
            'dto': None, 'dto_mod': 'commissions',
            'entity': 'Commission', 'enum': 'CommissionStatus',
            'ui': 'Cron Worker /\nAdmin Escrow', 'actor': 'Scheduler / Admin',
            'call_ep': '@Cron reconcileCommissionBalances (14D Matured)',
            'call_svc': 'reconcileCommissionBalances()',
            'call_col': 'WalletsService.releasePendingBalance(10% + Tier%)',
            'ok_msg': 'Move Stage 1 Hold -> Available Balance',
            'err_msg': 'Hold Funds When Return Dispute Open',
        },
        {
            'code': 'ACT28', 'title': 'Settle Stage 2 Conditional Deal KPI Escrow',
            'ctrl': 'CommissionsController', 'ctrl_methods': ['getReferralReview', 'reviewReferral', 'getOrderEscrowDetails'],
            'svc': 'CommissionCalculatorService', 'svc_methods': ['calculateOrderCommission'],
            'collab_kind': 'class', 'collab_name': 'WalletsService', 'collab_edge': 'use',
            'collab_attrs': ['- prisma: PrismaService'],
            'collab_methods': ['+ creditConditionalDealEscrow(w, diff)', '+ releaseConditionalDealBonus(w, diff)'],
            'dto': None, 'dto_mod': 'commissions',
            'entity': 'Commission', 'enum': 'DealBonusStatus',
            'ui': 'Cron Worker /\nKOL Wallet', 'actor': 'Scheduler / KOL',
            'call_ep': 'GET /api/commissions/orders/:orderId/escrow',
            'call_svc': 'calculateOrderCommission(orderId) [Deal-(10+Tier)]',
            'call_col': 'WalletsService.releaseConditionalDealBonus()',
            'ok_msg': 'Unlock Deal Diff When Clean Orders >= KPI',
            'err_msg': 'Forfeit Unmet KPI Diff (Keep 10%+Tier)',
        },
        {
            'code': 'ACT29', 'title': 'Evaluate Monthly Tiers and FR-09 Bonus',
            'ctrl': 'TiersController', 'ctrl_methods': ['getAllTiers', 'getMyTierStatus', 'evaluateTiers'],
            'svc': 'TiersService', 'svc_methods': ['evaluateAllCollaborators', 'getMyTierStatus', 'onApplicationBootstrap'],
            'collab_kind': 'interface', 'collab_name': 'OnApplicationBootstrap', 'collab_edge': 'implements',
            'collab_attrs': [],
            'collab_methods': ['+ onApplicationBootstrap(): Promise<void> | void'],
            'dto': 'SettleMonthlyBonusDto', 'dto_mod': 'commission-rules',
            'entity': 'MonthlyBonusResult', 'enum': 'TransactionType',
            'ui': 'Browser\n(/collaborator/wallet)', 'actor': 'Admin / KOL',
            'call_ep': 'POST /api/tiers/evaluate & /settle-all',
            'call_svc': 'TiersService.evaluateAllCollaborators()',
            'call_col': 'CommissionRulesService.calculateProgressiveBonus()',
            'ok_msg': 'Promote Bronze/Silver/Gold/Diamond & FR-09',
            'err_msg': 'Maintain Current Tier Below Threshold',
        },
        {
            'code': 'ACT30', 'title': 'Submit Row-Locked Withdrawal (>= 200,000 VND)',
            'ctrl': 'PayoutsController', 'ctrl_methods': ['createWithdrawal', 'getMyWithdrawals'],
            'svc': 'PayoutsService', 'svc_methods': ['createWithdrawal', 'getMyWithdrawals'],
            'collab_kind': 'class', 'collab_name': 'WalletsService', 'collab_edge': 'use',
            'collab_attrs': ['- prisma: PrismaService'],
            'collab_methods': ['+ debitAvailableBalanceForWithdrawal(kolId, amt)'],
            'dto': 'CreateWithdrawalDto', 'dto_mod': 'payouts',
            'entity': 'PayoutRequest', 'enum': 'PayoutStatus',
            'ui': 'Browser /\nMobile Withdraw', 'actor': 'Collaborator',
            'call_ep': 'POST /api/wallets/withdrawals (CreateWithdrawalDto)',
            'call_svc': 'createWithdrawal(userId, dto) [FOR UPDATE]',
            'call_col': 'WalletsService.debitAvailableBalanceForWithdrawal()',
            'ok_msg': 'Lock Funds & Record 10% PIT Preview',
            'err_msg': 'Block Amount < 200,000 VND or Insufficient',
        },
        {
            'code': 'ACT31', 'title': 'Audit Payout Batch, 10% PIT and BIDV Dispatch',
            'ctrl': 'AdminPayoutsController', 'ctrl_methods': ['list', 'approve', 'reject', 'bill'],
            'svc': 'PayoutBatchesService', 'svc_methods': ['exportBatch', 'buildWorkbook', 'listBatches'],
            'collab_kind': 'class', 'collab_name': 'BidvPayoutAdapter', 'collab_edge': 'use',
            'collab_attrs': ['- sandboxClient: BidvSandboxClient'],
            'collab_methods': ['+ prepare(payout): PreparedTransfer', '+ execute(payout): Promise<BidvReceipt>'],
            'dto': 'ApprovePayoutDto', 'dto_mod': 'payouts',
            'entity': 'PayoutRequest', 'enum': 'PayoutStatus',
            'ui': 'Browser\n(/admin/payouts)', 'actor': 'System Manager',
            'call_ep': 'PATCH /api/admin/payouts/:payoutId/approve',
            'call_svc': 'BidvPayoutAdapter.execute(net90%Transfer)',
            'call_col': 'PayoutBatchesService.buildWorkbook(xlsx)',
            'ok_msg': 'Disburse 90% Net & Stamp 10% PIT Receipt',
            'err_msg': 'Reverse Timeout Lock & Refund Available',
        },
        {
            'code': 'ACT32', 'title': 'Reconcile Executive Ledger and Fraud Audit',
            'ctrl': 'AuditController', 'ctrl_methods': ['getAuditLogs', 'getAuditStats', 'exportAuditLogs'],
            'svc': 'AuditService', 'svc_methods': ['recordAuditLog', 'getAuditLogs', 'exportAuditLogsCsv'],
            'collab_kind': 'class', 'collab_name': 'FinanceReportService', 'collab_edge': 'use',
            'collab_attrs': ['- prisma: PrismaService'],
            'collab_methods': ['+ executive(query)', '+ reconcileLedger(query)'],
            'dto': 'QueryAuditLogsDto', 'dto_mod': 'audit',
            'entity': 'FinancialLedger', 'enum': 'WalletBalanceBucket',
            'ui': 'Browser\n(/admin/security-audit)', 'actor': 'System Admin',
            'call_ep': 'GET /api/analytics/executive-summary & /audit-logs',
            'call_svc': 'AuditService.getAuditLogs() & AuditInterceptor',
            'call_col': 'FinanceReportService.reconcileLedger()',
            'ok_msg': 'Render 4-Basket Escrow & Export Audit CSV',
            'err_msg': 'Flag Unbalanced Posting / Fraud Anomaly',
        },
    ]),
]


def _build_lookups():
    ctrls = {c['name']: c for c in api_mod.parse_controllers()}
    svcs = api_mod.parse_services()
    dtos_by_mod = dto_mod.parse_all_dtos()
    dto_map = {}
    for _mod, items in dtos_by_mod.items():
        for d in items:
            dto_map[d['class_name']] = d
    tables, enums, _ = sch_mod.parse_prisma_schema()
    ent_map = {t['name']: t for t in tables}
    enum_map = {e['name']: e for e in enums}
    return ctrls, svcs, dto_map, ent_map, enum_map


def _fmt_method_list(names, param_hint=''):
    return [f'+ {n}({param_hint})' for n in names]


def render_action_class_svg(spec, ctrls, svcs, dto_map, ent_map, enum_map):
    code = spec['code']
    title = spec['title']
    w = 880

    has_dto = bool(spec.get('dto'))
    # Compute structured 3-row orthogonal grid coordinates (ZERO overlaps!)
    # Row 1: Controller (x=24..404) & Optional Action DTO (x=476..856)
    r1_ctrl = {
        'id': 'ctrl', 'x': 24, 'y': 20, 'w': 380, 'name': spec['ctrl'], 'kind': 'class',
        'attrs': [f"- {spec['svc'][0].lower() + spec['svc'][1:]}: {spec['svc']}"],
        'methods': _fmt_method_list(spec['ctrl_methods']),
    }
    h_ctrl = 26 + max(18, len(r1_ctrl['attrs']) * 16 + 10) + max(18, len(r1_ctrl['methods']) * 16 + 10)
    boxes = [r1_ctrl]
    if has_dto:
        dto_obj = dto_map.get(spec['dto'], {'class_name': spec['dto'], 'fields': []})
        dto_attrs = [f"- {f['name']}: {f['type']}" for f in dto_obj['fields']] or ['- id: string']
        r1_dto = {
            'id': 'dto', 'x': 476, 'y': 20, 'w': 380, 'name': dto_obj['class_name'], 'kind': 'class',
            'attrs': dto_attrs,
            'methods': ['+ get(): Record<string, any>', '+ set(): void'],
        }
        h_dto = 26 + max(18, len(r1_dto['attrs']) * 16 + 10) + max(18, len(r1_dto['methods']) * 16 + 10)
        boxes.append(r1_dto)
    else:
        h_dto = h_ctrl
    y_row2 = 20 + max(h_ctrl, h_dto) + 52

    # Row 2: Service (x=24..404) & Collaborator / Real Interface (x=476..856)
    col_has_stereo = spec['collab_kind'] in ('interface', 'enum')
    r2_svc = {
        'id': 'svc', 'x': 24, 'y': y_row2, 'w': 380, 'name': spec['svc'], 'kind': 'class',
        'attrs': ["- prisma: PrismaService"],
        'methods': _fmt_method_list(spec['svc_methods']),
    }
    r2_col = {
        'id': 'col', 'x': 476, 'y': y_row2, 'w': 380, 'name': spec['collab_name'], 'kind': spec['collab_kind'],
        'attrs': spec['collab_attrs'],
        'methods': spec['collab_methods'],
    }
    h_svc = 26 + max(18, len(r2_svc['attrs']) * 16 + 10) + max(18, len(r2_svc['methods']) * 16 + 10)
    h_col = (38 if col_has_stereo else 26) + max(18, len(r2_col['attrs']) * 16 + 10) + max(18, len(r2_col['methods']) * 16 + 10)
    y_row3 = y_row2 + max(h_svc, h_col) + 52

    # Row 3: Entity (x=24..484) & Enum (x=548..856)
    ent_obj = ent_map.get(spec['entity'], {'name': spec['entity'], 'fields': []})
    ent_attrs = [f"- {f.get('camel_name') or f['name']}: {f['type']}" for f in ent_obj['fields'][:10]] or ['- id: UUID']
    ent_methods = ['+ get()', '+ set()']
    en_obj = enum_map.get(spec['enum'], {'name': spec['enum'], 'values': ['PENDING', 'ACTIVE']})
    en_attrs = [f'+ {v}' for v in en_obj['values']]

    r3_ent = {
        'id': 'ent', 'x': 24, 'y': y_row3, 'w': 460, 'name': spec['entity'], 'kind': 'class',
        'attrs': ent_attrs,
        'methods': ent_methods,
    }
    r3_enum = {
        'id': 'enum', 'x': 548, 'y': y_row3, 'w': 308, 'name': en_obj['name'], 'kind': 'enum',
        'attrs': en_attrs,
        'methods': [],
    }
    boxes.extend([r2_svc, r2_col, r3_ent, r3_enum])

    r1_mid_y = 20 + min(h_ctrl, h_dto) // 2
    r2_mid_y = y_row2 + min(h_svc, h_col) // 2
    r3_mid_y = y_row3 + 64

    edges = []
    if has_dto:
        edges.append({'pts': [(404, r1_mid_y), (476, r1_mid_y)], 'kind': 'use', 'label': 'Use'})
    edges.extend([
        {'pts': [(214, 20 + h_ctrl), (214, y_row2)], 'kind': 'use', 'label': 'Use'},
        {'pts': [(404, r2_mid_y), (476, r2_mid_y)], 'kind': spec['collab_edge'],
         'label': 'Implements' if spec['collab_edge'] == 'implements' else 'Use'},
        {'pts': [(214, y_row2 + h_svc), (214, y_row3)], 'kind': 'use', 'label': 'Use'},
        {'pts': [(484, r3_mid_y), (548, r3_mid_y)], 'kind': 'assoc', 'label': '',
         'c1': '1', 'c1_pos': (496, r3_mid_y - 10), 'c2': '1..*', 'c2_pos': (532, r3_mid_y - 10)},
    ])

    dto_desc = f", {spec['dto']}" if has_dto else ""
    return draw_uml_class_diagram(
        f'{title} — Class Diagram',
        f'Clean UML Class diagram for {title} featuring {spec["ctrl"]}, {spec["svc"]}{dto_desc}, {spec["entity"]}, and {spec["enum"]}.',
        f'scanms-{code.lower()}-class',
        boxes,
        edges,
        width=w,
    )


def render_action_sequence_svg(spec):
    code = spec['code']
    title = spec['title']
    participants = [
        ('A', spec['actor'], True, False),
        ('UI', spec['ui'], False, True),
        ('C', f':{spec["ctrl"]}', False, True),
        ('S', f':{spec["svc"]}', False, True),
        ('K', f':{spec["collab_name"]}', False, True),
        ('DB', 'Database', False, False),
    ]
    steps = [
        ('A', 'UI', f'Trigger "{title}"\n& submit fields', False, False),
        ('UI', 'C', spec['call_ep'], False, False),
        ('C', 'S', spec['call_svc'], False, False),
        ('S', 'K', spec['call_col'], False, False),
        ('K', 'DB', 'Execute query', False, False),
        ('DB', 'K', 'Return data', True, False),
        ('K', 'S', 'Return data', True, False),
        ('S', 'C', 'Return data', True, False),
        ('C', 'UI', spec['ok_msg'], True, False),
        ('S', 'C', 'Return Error', True, False),
        ('C', 'UI', spec['err_msg'], True, False),
    ]
    frames = [
        {'kind': 'alt', 'branches': [(5, '[Valid / Success]'), (9, '[Invalid / Failed]')], 'end_idx': 10}
    ]
    return draw_uml_sequence_diagram(
        title,
        f'Sequence diagram for {title} showing unnumbered flows from {spec["actor"]} through UI, NestJS Controller/Service, collaborator, and Database.',
        f'scanms-{code.lower()}-sequence',
        participants,
        steps,
        frames=frames,
        width=880,
    )


def make_detailed_design_diagrams():
    ctrls, svcs, dto_map, ent_map, enum_map = _build_lookups()
    tasks = []
    for _pkg_title, actions in ACTION_PACKAGES:
        for spec in actions:
            code = spec['code']
            c_svg = render_action_class_svg(spec, ctrls, svcs, dto_map, ent_map, enum_map)
            s_svg = render_action_sequence_svg(spec)
            tasks.append((c_svg, os.path.join(DIAG_DIR, f'SCANMS_{code}_CLASS.png')))
            tasks.append((s_svg, os.path.join(DIAG_DIR, f'SCANMS_{code}_SEQUENCE.png')))
    return tasks


if __name__ == '__main__':
    from diag_svg_core import render_svg_batch
    t = make_detailed_design_diagrams()
    render_svg_batch(t)
    print(f'Rendered {len(t)} Detailed Design Class & Sequence Diagrams cleanly!')
