"""
Generates 5 Monochrome UML Folder Package Diagrams for SCANMS Backend Modules (Chapter IV §1.2.2)
aligned with FPT template 8572 §1.2.3 & diag_svg_core standards (0-chroma, 4px grid, r=8 orthogonal dependencies).
Covers 100% of all 27 active NestJS modules (+ normalizers + core/common).
"""

import os
from pathlib import Path
from diag_svg_core import esc, snap4, ceil4, svg_wrap, uml_package_box, ortho_arrow, render_svg_batch, FONT, MONO

DIAG_DIR = Path(r"c:\HW\CAPSTONE\docs\diagrams")

BE_PACKAGE_SPECS = [
    (
        "SCANMS_PKG_BE01_IAM_STORES.png",
        "Backend Domain Package Diagram — IAM, Onboarding, RBAC & Corporate Stores",
        "modules/iam-and-stores",
        [
            ("auth", ["AuthController", "AuthService / JwtService", "MailService (SMTP OTP)", "login-identifier.ts", "RegisterDto / LoginDto"]),
            ("users", ["UsersController", "UsersService", "CreateInternalStaffDto", "UpdateUserDto"]),
            ("kyc", ["KycController", "KycService", "SubmitKycDto / ReviewKycDto"]),
            ("social-channels", ["SocialChannelsController", "SocialChannelsService"]),
            ("stores", ["StoresController", "StoresService / Presence", "store-policy.util.ts", "CreateStoreDto"]),
            ("tiers", ["TiersController", "TiersService", "MonthlyTierEvaluation"]),
            ("mobile", ["MobileController", "MobileService", "BootstrapContract"]),
            ("notifications", ["NotificationsController", "NotificationsService"]),
        ],
    ),
    (
        "SCANMS_PKG_BE02_CATALOG_AI_CHAT.png",
        "Backend Domain Package Diagram — Catalog, MAP FloorPrice, AI & Realtime Chat",
        "modules/catalog-ai-chat",
        [
            ("products", ["ProductsController", "PublicProductsController", "ProductsService", "product-identity.policy.ts", "product-media.policy.ts"]),
            ("pricing", ["PricingController", "PricingService", "pricing-math.ts (minSafe)", "pricing-policy.ts (floor)"]),
            ("ai", ["AiRecommendationController", "AiFraudController", "AiRecommendationService", "matching-score.policy.ts"]),
            ("chat", ["ChatController", "ChatGateway (Socket.IO)", "ChatService", "chat-attachment.utils.ts"]),
            ("audit", ["AuditController", "AuditService", "AuditInterceptor", "audit-safety.ts"]),
        ],
    ),
    (
        "SCANMS_PKG_BE03_DEALS_SAMPLES_COUPONS.png",
        "Backend Domain Package Diagram — Exclusive Deals, 14D Samples & KOL Coupons",
        "modules/deals-samples-coupons",
        [
            ("affiliate-deals", ["AffiliateDealsController", "AffiliateDealsService", "deal-kpi.policy.ts", "exclusive-deal-activation.ts", "CreateExclusiveDealDto"]),
            ("samples", ["SamplesController", "SamplesService", "sample-phone.ts", "CreateSampleRequestDto"]),
            ("coupons", ["PublicCouponsController", "CouponsService", "kol-coupon.policy.ts", "voucher-pricing.ts", "PENDING_BLOCK_APPROVAL"]),
            ("referral-links", ["CollaboratorReferralCtrl", "RedirectController (/r/:c)", "ReferralLinksService", "ClickQueueService"]),
        ],
    ),
    (
        "SCANMS_PKG_BE04_ORDERS_SHIPPING_RETURNS.png",
        "Backend Domain Package Diagram — Checkout, Orders, GHN & 14D Returns",
        "modules/orders-logistics-returns",
        [
            ("customer", ["CustomerController", "CustomerService", "customer-identity.validation", "SyncCartDto / Addresses"]),
            ("checkout", ["CheckoutController", "CheckoutService", "Idempotency & Stock Lock"]),
            ("orders", ["OrdersController", "OrdersService / PayosPayment", "Manual & ExcelOrderImport", "OrderWebhookNormalizerSvc", "exclusive-deal-bonus.ts"]),
            ("shipping", ["ShippingController", "GhnService (API v2)", "shipping-package.ts", "ghn-tracking.ts"]),
            ("returns", ["ReturnController", "ReturnService / PickupGw", "return-state.machine.ts", "return-deadline.job.ts"]),
        ],
    ),
    (
        "SCANMS_PKG_BE05_COMMISSIONS_FINANCE.png",
        "Backend Domain Package Diagram — Two-Stage Commissions, Wallets, 10% PIT & Finance",
        "modules/commissions-wallets-payouts",
        [
            ("commissions", ["CommissionsController", "CommissionsService", "CommissionCalculatorSvc", "CommissionScheduler (14D)", "commission-policy.ts"]),
            ("commission-rules", ["CommissionRulesController", "StoreMonthlyRewardsCtrl", "item-clawback.ts", "monthly-bonus.scheduler.ts"]),
            ("wallets", ["WalletsController", "WalletsService / LedgerSvc", "WalletPayos & SummarySvc", "WithdrawalPolicyService"]),
            ("payouts", ["Payouts & AdminPayoutsCtrls", "FinanceReportController", "PayoutTaxService (10% PIT)", "BidvPayoutAdapter"]),
            ("dashboard", ["DashboardController", "Leaderboard & OpsQueues", "analytics-time.ts", "shop-kol-performance.ts"]),
        ],
    ),
]


def render_be_pkg(fname, title, root_tab, boxes):
    # Compact 2-column A4 vertical package layout (`vw = 880`, fonts 11.5–12.5px -> >=5.8pt printed!)
    n = len(boxes)
    cols = 2
    rows_cnt = (n + cols - 1) // cols
    bw = 264
    gx, gy = 16, 18
    max_items = max(len(items) for _, items in boxes)
    bh = ceil4(48 + max_items * 21 + 12)

    core_w = 240
    gap_core = 36
    inner_w = cols * bw + (cols - 1) * gx
    w = ceil4(36 + inner_w + gap_core + core_w + 28)
    inner_h = rows_cnt * bh + (rows_cnt - 1) * gy
    h = ceil4(76 + inner_h + 36)

    p = []
    p.append(uml_package_box(16, 16, w - 32, h - 32, root_tab, tab_w=max(228, len(root_tab) * 9), font_size=12))

    sx0, sy0 = 32, 64
    for i, (pkg_name, items) in enumerate(boxes):
        r = i // cols
        c = i % cols
        bx = snap4(sx0 + c * (bw + gx))
        by = snap4(sy0 + r * (bh + gy))
        p.append(uml_package_box(bx, by, bw, bh, pkg_name, tab_w=max(96, min(168, len(pkg_name) * 8 + 20)), font_size=12))
        for k, it in enumerate(items):
            p.append(f'<text x="{bx + 10}" y="{by + 48 + k * 21}" font-family="{MONO}" font-size="11.5" fill="#111111">+ {esc(it[:30])}</text>')

    cx = snap4(sx0 + inner_w + gap_core)
    ch = snap4(inner_h)
    p.append(uml_package_box(cx, sy0, core_w, ch, "core & common", tab_w=144, font_size=12))
    core_items = [
        "PrismaModule (PG 16)",
        "CacheModule (Redis/LRU)",
        "JwtAuthGuard / Roles",
        "ValidationPipe (DTO/Zod)",
        "GlobalExceptionFilter",
        "CloudinaryModule",
        "SemanticModule (ONNX)",
    ]
    step_y = max(24, min(38, (ch - 60) // len(core_items)))
    for k, ci in enumerate(core_items):
        p.append(f'<text x="{cx + 10}" y="{sy0 + 52 + k * step_y}" font-family="{MONO}" font-size="11.5" fill="#111111">+ {esc(ci)}</text>')

    arrow_y = snap4(sy0 + ch / 2)
    p.append(ortho_arrow([(sx0 + inner_w, arrow_y), (cx, arrow_y)], "Use", dashed=True, marker_end="url(#arrow-open)", label_pos=((sx0 + inner_w + cx) / 2, arrow_y - 12), font_size=11, mono_label=False))

    return svg_wrap(w, h, "\n".join(p), title=title, desc=title)


def build_all_be_packages():
    tasks = []
    for fname, title, root_tab, boxes in BE_PACKAGE_SPECS:
        tasks.append((render_be_pkg(fname, title, root_tab, boxes), str(DIAG_DIR / fname)))
    return tasks


if __name__ == "__main__":
    t = build_all_be_packages()
    render_svg_batch(t)
    print(f"Rendered {len(t)} Backend Domain Package Diagrams covering 28 module packages!")
