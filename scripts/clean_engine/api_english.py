"""
Academic English Backend Class & Method Specification Parser (V4 — 100% FPT 8572 SDD Parity).
- Extracts 100% REAL TypeScript Controller and Service classes + methods directly from backend/src/modules/!
- Fixes precedence bug so AI / Recommendation routes never match 'product' before 'ai'/'recommend'!
- Formats Class Specification tables ['No', 'Method', 'Description'] matching FPT graduated template 8572!
"""

import os
import re

MODULES_DIR = r'c:\HW\CAPSTONE\backend\src\modules'
EXCLUDED_CONTROLLERS = {'CampaignsController', 'MediaController', 'MerchantPayoutsController', 'SponsorshipController'}
EXCLUDED_SERVICES = {'CampaignsService', 'MediaService', 'MerchantPayoutsService', 'SponsorshipService'}
EXCLUDED_ENDPOINT_PATTERNS = (
    '/follow',
    '/placements',
    '/subsidies',
    '/realtime/campaigns',
    'preview-stacked',
    'previewstacked',
    '/saved',
    'guest-cancel',
    'guestcancel',
    'reimbursements',
    'campaign',
    'mediaasset',
    'storewallet',
    'platformcoupon',
    'storecoupon',
    'applyshopupgrade',
    'reviewshopapplication',
    'getsavedcoupon',
    'savecoupon',
    'removesavedcoupon',
    'sponsoredplacement',
    'getfollowstatus',
    'setfollow',
)


def _camel_words(name):
    return re.sub(r'([a-z0-9])([A-Z])', r'\1 \2', name).replace('_', ' ').strip().lower()


def describe_endpoint(http_verb, full_path, fn_name, ctrl_name=''):
    fl = fn_name.lower()
    pl = full_path.lower()
    cl = ctrl_name.lower()
    human = _camel_words(fn_name)
    # Check AI / Matchmaking & Fraud FIRST so /api/ai/recommend-kols/:productId never mis-matches 'product'!
    if 'recommend' in fl or 'match' in fl or '/ai/' in pl or 'airecommendation' in cl or cl.startswith('ai'):
        if 'fraud' in fl or 'fraud' in cl:
            return f'Executes AI Fraud Sentinel telemetry and incident adjudication ({human}) for self-referral and click-flood protection.'
        return f'Executes 4-axis semantic KOC matchmaking and compatibility scoring ({human}) via @huggingface/transformers.'
    if 'fraud' in fl or 'fraud' in cl:
        return f'Executes AI Fraud Sentinel telemetry and incident adjudication ({human}) for self-referral and click-flood protection.'
    if 'login' in fl:
        return 'Authenticates credentials against Argon2id hash (or Google OAuth token) and issues an HS256 JWT access/refresh pair.'
    if 'register' in fl:
        return 'Registers a new user account (coercing public SHOP_MANAGER payloads to CUSTOMER) after verifying a 6-digit Email OTP.'
    if 'otp' in fl:
        return 'Generates, dispatches, or verifies a 6-digit Email OTP with 5-attempt lockout protection.'
    if 'password' in fl or 'reset' in fl:
        return f'Executes password recovery or update ({human}) using Argon2id re-hashing and session token rotation.'
    if 'refresh' in fl:
        return 'Validates and rotates a refresh token to issue a new HS256 JWT access token.'
    if 'avatar' in fl or 'me' == fl or 'profile' in fl:
        return f'Retrieves or updates authenticated user profile attributes ({human}) scoped to the current JWT principal.'
    if 'kyc' in fl or 'kyc' in pl or 'kyc' in cl:
        return f'Processes Maker-Checker collaborator eKYC workflow ({human}) verifying 12-digit CCCD, bank match, and social channels.'
    if 'dashboard' in cl or 'leaderboard' in cl or fl.startswith('gettop'):
        return f'Aggregates role-scoped analytics, KPI performance, or top collaborator metrics ({human}).'
    if 'social' in pl or 'social' in cl or ('channel' in fl and 'dashboard' not in cl):
        return f'Manages collaborator social media channel linking and ownership proof verification ({human}).'
    if 'block' in fl or 'suspend' in fl:
        return f'Handles Maker-Checker coupon suspension workflow ({human} / PENDING_BLOCK_APPROVAL).'
    if 'coupon' in fl or 'voucher' in fl or 'coupon' in pl or 'coupon' in cl:
        return f'Governs store-wide KOL exclusive vanity coupons ({human}) enforcing 1 active/pending code per KOL per store.'
    if 'deal' in fl or 'deal' in pl or 'deal' in cl:
        return f'Executes bilateral Exclusive Deal governance ({human}: <=16% Shop autonomous, >16%–25% Admin escalation, targetOrders KPI).'
    if 'sample' in fl or 'video' in fl or 'sample' in pl or 'sample' in cl:
        return f'Executes 0 VND product sample sponsorship and 14-day review video SLA operation ({human}).'
    if 'exchange' in fl or 'replace' in fl:
        return f'Processes 1-to-1 damaged item replacement ({human}) while preserving 100% collaborator commission and Deal KPI.'
    if 'dispute' in fl or 'arbitrat' in fl or 'resolve' in fl:
        return f'Executes System Manager return dispute arbitration ({human}) across the dual-path return state machine.'
    if 'refund' in fl or 'clawback' in fl:
        return f'Processes approved return refund ({human}), crediting customer wallet and executing atomic commission clawback.'
    if 'return' in fl or 'return' in pl or 'return' in cl:
        return f'Executes 14-day after-sales return claim operation ({human}) with evidence validation and state-machine guards.'
    if 'trackanalytics' in fl or 'analytics/events' in pl:
        return f'Records storefront product landing and view telemetry events ({human}) via PublicProductsController.'
    if 'ghn' in fl or 'ship' in fl or 'track' in fl or 'webhook' in fl or 'shipping' in cl:
        return f'Interfaces with GHN Express API v2 ({human}) for multi-warehouse parcel dispatch, fee calculation, or webhook sync.'
    if 'bidv' in fl or 'bidv' in pl or 'bidv' in cl:
        return f'Interfaces with the BIDV / Napas 24/7 Sandbox Adapter ({human}) for idempotent bank disbursement and status inquiry.'
    if 'payout' in fl or 'withdraw' in fl or 'payout' in cl or 'withdraw' in cl:
        return f'Executes row-locked withdrawal or payout processing ({human}) under SELECT ... FOR UPDATE with flat 10% PIT withholding.'
    if 'wallet' in fl or 'ledger' in fl or 'finance' in fl or 'wallet' in cl or 'finance' in cl:
        return f'Queries or reconciles segregated wallet balances, append-only financial ledger entries, and store PnL ({human}).'
    if 'commission' in fl or 'reward' in fl or 'milestone' in fl or 'tier' in fl or 'commission' in cl or 'tier' in cl:
        return f'Computes or settles two-stage commissions (10%+Tier / KPI escrow), monthly collaborator tiers, or FR-09 bonuses ({human}).'
    if 'price' in fl or 'promo' in fl or 'floor' in fl or 'pricing' in cl:
        return f'Enforces inviolable MAP floorPrice protection (proposedPrice >= floorPrice) and promotion moderation ({human}).'
    if 'product' in fl or 'variant' in fl or 'product' in cl:
        return f'Manages category-locked products, 2-tier SKU variants, EAN-13 barcode validation, and active-deal locks ({human}).'
    if 'store' in fl or 'store' in cl:
        return f'Manages corporate in-house brand stores, collaborator partnerships, and GHN satellite warehouse settings ({human}).'
    if 'chat' in fl or 'message' in fl or 'conversation' in fl or 'chat' in cl:
        return f'Handles real-time Socket.IO negotiation chat, Cloudinary file attachments, and interactive Deal/Coupon cards ({human}).'
    if 'link' in fl or 'qr' in fl or 'redirect' in fl or 'link' in cl or 'redirect' in cl:
        return f'Generates, rate-limits (10 req/s & 60 req/min per IP), or redirects signed Smart Links (/r/:shortCode) and dynamic QR codes ({human}).'
    if 'audit' in fl or 'audit' in cl:
        return f'Records or queries immutable append-only security and financial AuditLog entries ({human}).'
    if 'mobile' in pl or 'bootstrap' in fl or 'mobile' in cl:
        return f'Hydrates unified 5-role Expo Mobile Companion workspace state via bootstrap contract ({human}).'
    if 'notif' in pl or 'notif' in cl:
        return f'Retrieves or updates multi-channel user notifications ({human}).'
    if 'order' in fl or 'checkout' in fl or 'payos' in fl or 'order' in cl or 'checkout' in cl:
        return f'Executes authenticated order checkout, anti-self-referral validation, or PayOS VietQR settlement ({human}).'
    if 'user' in cl or 'staff' in fl:
        return f'Executes internal staff provisioning and 5-role RBAC user administration ({human}).'
    verb_map = {'GET': 'Retrieves', 'POST': 'Creates or executes', 'PUT': 'Updates', 'PATCH': 'Modifies', 'DELETE': 'Removes'}
    return f'{verb_map.get(http_verb, "Executes")} {human} in {ctrl_name or "service"}.'


def _skip_balanced_parens(code, idx):
    if idx >= len(code) or code[idx] != '(':
        return idx
    depth = 0
    i = idx
    n = len(code)
    in_str = None
    while i < n:
        ch = code[i]
        if in_str:
            if ch == '\\':
                i += 2
                continue
            if ch == in_str:
                in_str = None
        else:
            if ch in ("'", '"', '`'):
                in_str = ch
            elif ch == '/' and i + 1 < n and code[i + 1] == '/':
                nl = code.find('\n', i)
                i = n if nl == -1 else nl + 1
                continue
            elif ch == '/' and i + 1 < n and code[i + 1] == '*':
                end = code.find('*/', i + 2)
                i = n if end == -1 else end + 2
                continue
            elif ch == '(':
                depth += 1
            elif ch == ')':
                depth -= 1
                if depth == 0:
                    return i + 1
        i += 1
    return i


def _extract_controller_methods(code, base_route, ctrl_name=''):
    methods = []
    n = len(code)
    http_re = re.compile(r"@(Get|Post|Put|Delete|Patch)\s*\(")
    for m in http_re.finditer(code):
        http_verb = m.group(1).upper()
        open_paren = m.end() - 1
        after_http = _skip_balanced_parens(code, open_paren)
        arg_str = code[open_paren + 1:after_http - 1].strip()
        str_m = re.match(r"^['\"]([^'\"]*)['\"]", arg_str)
        sub_path = str_m.group(1).strip('/') if str_m else ''

        i = after_http
        while i < n:
            while i < n and code[i] in ' \t\r\n':
                i += 1
            if i >= n:
                break
            if code[i:i + 2] == '//':
                nl = code.find('\n', i)
                i = n if nl == -1 else nl + 1
                continue
            if code[i:i + 2] == '/*':
                end = code.find('*/', i + 2)
                i = n if end == -1 else end + 2
                continue
            if code[i] == '@':
                dm = re.match(r"@[A-Za-z0-9_$.]+", code[i:])
                if dm:
                    i += dm.end()
                    while i < n and code[i] in ' \t\r\n':
                        i += 1
                    if i < n and code[i] == '(':
                        i = _skip_balanced_parens(code, i)
                    continue
            break

        sig_m = re.match(
            r"(?:public\s+|private\s+|protected\s+)?(?:static\s+)?(?:async\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*(?:<[^>]*>)?\s*\(",
            code[i:],
        )
        if not sig_m:
            continue
        fn_name = sig_m.group(1)
        if len(fn_name) < 2 or fn_name in {'if', 'for', 'while', 'switch', 'return', 'catch', 'constructor'}:
            continue
        parts = [p for p in ['api', base_route, sub_path] if p]
        full_path = '/' + '/'.join(parts)
        if any(pat in full_path.lower() or pat in fn_name.lower() for pat in EXCLUDED_ENDPOINT_PATTERNS):
            continue
        methods.append({
            'no': f'{len(methods) + 1:02d}',
            'name': fn_name,
            'http': http_verb,
            'path': full_path,
            'description': describe_endpoint(http_verb, full_path, fn_name, ctrl_name),
        })
    return methods


def parse_controllers():
    controllers = []
    for root, _, files in os.walk(MODULES_DIR):
        for file in sorted(files):
            if not file.endswith('.controller.ts'):
                continue
            file_path = os.path.join(root, file)
            module_name = os.path.basename(root)
            with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
                code = f.read()

            ctrl_m = re.search(r"@Controller\(\s*['\"]([^'\"]*)['\"]\s*\)", code)
            cls_m = re.search(r"export\s+class\s+(\w+Controller)", code)
            if not cls_m:
                continue
            ctrl_name = cls_m.group(1)
            if ctrl_name in EXCLUDED_CONTROLLERS:
                continue
            base_route = ctrl_m.group(1).strip('/') if ctrl_m else ''
            methods = _extract_controller_methods(code, base_route, ctrl_name)
            controllers.append({
                'name': ctrl_name,
                'module': module_name,
                'base_route': f'/api/{base_route}' if base_route else '/api',
                'methods': methods,
            })
    return controllers


def parse_services():
    """Extracts public methods from real NestJS Injectable Services / Gateways / Adapters in backend/src/modules."""
    services = {}
    skip_keywords = {
        'if', 'for', 'while', 'switch', 'return', 'catch', 'constructor', 'super',
        'onModuleInit', 'onModuleDestroy', 'afterInit', 'map', 'filter', 'reduce', 'forEach',
    }
    method_re = re.compile(
        r"^\s{2}(?:public\s+)?(?:async\s+)?([a-zA-Z][a-zA-Z0-9_]*)\s*(?:<[^>]*>)?\s*\(",
        re.M
    )
    for root, _, files in os.walk(MODULES_DIR):
        for file in sorted(files):
            if not file.endswith(('.service.ts', '.gateway.ts', '.adapter.ts')) or file.endswith('.spec.ts'):
                continue
            file_path = os.path.join(root, file)
            with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
                code = f.read()
            all_cls = re.findall(r"export\s+class\s+(\w+)", code)
            if not all_cls:
                continue
            cls_name = next((c for c in all_cls if c.endswith(('Service', 'Gateway', 'Adapter'))), all_cls[0])
            if cls_name in EXCLUDED_SERVICES:
                continue
            seen = set()
            methods = []
            for mm in method_re.finditer(code):
                line_start = code.rfind('\n', 0, mm.start()) + 1
                line_prefix = code[line_start:mm.end()]
                if 'private ' in line_prefix or 'protected ' in line_prefix:
                    continue
                fn = mm.group(1)
                if fn in skip_keywords or fn in seen or len(fn) < 3:
                    continue
                if any(pat in fn.lower() for pat in EXCLUDED_ENDPOINT_PATTERNS):
                    continue
                seen.add(fn)
                methods.append({
                    'no': f'{len(methods) + 1:02d}',
                    'name': fn,
                    'description': describe_endpoint('SERVICE', '', fn, cls_name),
                })
            services[cls_name] = {
                'name': cls_name,
                'module': os.path.basename(root),
                'methods': methods,
            }
    return services


def filter_methods(methods, include_keywords=None, max_rows=10):
    if not include_keywords:
        chosen = methods[:max_rows]
    else:
        chosen = [
            m for m in methods
            if any(kw in m['name'].lower() or kw in m.get('path', '').lower() for kw in include_keywords)
        ]
        if not chosen:
            chosen = methods[:max_rows]
        else:
            chosen = chosen[:max_rows]
    return [dict(m, no=f'{i + 1:02d}') for i, m in enumerate(chosen)]


if __name__ == '__main__':
    ctrls = parse_controllers()
    svcs = parse_services()
    print(f"Parsed {len(ctrls)} active controllers ({sum(len(c['methods']) for c in ctrls)} endpoints) and {len(svcs)} active services.")
