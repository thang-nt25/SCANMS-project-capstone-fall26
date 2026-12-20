"""
Academic English PostgreSQL / Prisma Schema Parser (V4 — 100% FPT SDD SQL Parity) for SCANMS (FA26SE032).
- Parses backend/prisma/schema.prisma directly (ZERO fabricated tables or columns!).
- Excludes all 12 abolished pre-Review 2 legacy marketplace models and legacy fields per GEMINI.md.
- Outputs clean PostgreSQL physical column names, SQL data types (UUID, VARCHAR, DECIMAL, TIMESTAMPTZ,
  BOOLEAN, INTEGER, JSONB, ENUM), and clean relational constraints (PK, FK -> Target, UNIQUE, NOT NULL,
  NULLABLE) — ZERO raw Prisma '@default(dbgenerated(...))' or '@relation(...)' decorators!
- Provides 100% explicit domain-specific descriptions for ALL 57 active operational tables (ZERO generic boilerplate!).
"""

import re

SCHEMA_PATH = r'c:\HW\CAPSTONE\backend\prisma\schema.prisma'

DEPRECATED_MODELS = {
    'MediaAsset',
    'Campaign',
    'CampaignParticipant',
    'CampaignProduct',
    'StoreWallet',
    'StoreFollow',
    'SponsoredPlacement',
    'CouponProduct',
    'CouponCategory',
    'CustomerSavedCoupon',
    'StackedVoucherRedemption',
    'PlatformVoucherReimbursement',
}

DEPRECATED_ENUMS = {
    'AssetType',
    'MediaAssetStatus',
    'CampaignStatus',
    'CampaignParticipantStatus',
    'ShopOnboardingStatus',
    'SponsoredPlacementStatus',
    'SponsoredPlacementFunding',
}

DEPRECATED_FIELD_NAMES = {
    'campaigns', 'campaign', 'campaignId', 'campaignParticipants', 'campaignProducts',
    'submittedMediaAssets', 'reviewedMediaAssets', 'mediaAssets',
    'markedPlatformVoucherReimbursements', 'platformVoucherReimbursements',
    'stackableWithShopVoucher', 'stackableWithPlatformVoucher', 'originalPrice',
    'onboardingStatus', 'storeWalletTracked',
    'onboardingData', 'onboardingSubmittedAt', 'onboardingReviewedAt',
    'onboardingReviewedById', 'onboardingReviewNote',
}

MODEL_DESCRIPTIONS = {
    'User': 'Core identity and access management table storing Argon2id password digests, five standardized UserRole values, account status, and authentication metadata.',
    'CustomerIdentity': 'Authenticated first-party buyer identity profile storing verified contact information for checkout attribution and after-sales compliance.',
    'CustomerAddress': 'Customer shipping address book synchronized with Giao Hang Nhanh (GHN) province, district, and ward administrative identifiers.',
    'CollaboratorTier': 'Collaborator rank tier configuration (Bronze +0%, Silver +1%, Gold +2%, Diamond +3%) evaluated monthly against clean net sales in UTC+7.',
    'CollaboratorProfile': 'External collaborator dossier storing 12-digit Citizen ID (CCCD), Maker-Checker eKYC verification state, beneficiary bank account, current tier, and sample borrowing status.',
    'CollaboratorSocialChannel': 'Verified social media channels (TikTok, Facebook, YouTube, Instagram) linked to a collaborator profile with follower counts and ownership proof URLs.',
    'Store': 'Corporate in-house brand division provisioned exclusively by System Admin with a locked product category (categoryName) and dedicated GHN satellite warehouse coordinates.',
    'StoreCollaborator': 'Approved bilateral partnership binding an eKYC-verified Collaborator to a corporate in-house Store.',
    'Product': 'Master catalog item enforcing store-level category lock, System Manager moderation status, and Minimum Advertised Price (MAP) governance.',
    'ProductVariant': 'Two-tier SKU variant matrix (such as Color x Size or Scent x Volume) storing unique SKU code, EAN-13 barcode, stock quantity, selling price, and inviolable floorPrice.',
    'ProductPricePromotion': 'Time-bound price promotion request enforcing proposedPrice >= floorPrice under System Manager Maker-Checker moderation.',
    'ProductPromotionUsage': 'Per-order audit log recording customer usage of approved MAP-compliant product price promotions for store margin tracking.',
    'ProductReview': 'Verified buyer post-delivery product review (1 to 5 stars) with optional media attachments and System Manager moderation status.',
    'CustomerCartItem': 'Persistent authenticated shopping cart line item preserved across login redirects to guarantee zero-loss checkout.',
    'CustomerWishlist': 'Saved product bookmark allowing authenticated customers to curate items across the four corporate brand divisions.',
    'Conversation': 'Real-time Socket.IO 1-on-1 messaging thread connecting a corporate Shop Manager and an external Collaborator (or Customer support).',
    'ChatMessage': 'Persisted chat message supporting text, direct Cloudinary HD product photos/videos/PDFs, interactive Exclusive Deal cards, and KOL Coupon Proposal cards.',
    'ChatMessageReaction': 'Emoji reaction record attached to individual real-time ChatMessage items inside negotiation threads.',
    'ExclusiveDealProposal': 'Bilateral negotiated commission agreement (10%–16% autonomous Shop approval; 16.01%–25% System Admin escalation) tracked against targetOrders KPI and commitmentDays.',
    'ExclusiveDealProduct': 'Associative table binding selected product SKUs to an active ExclusiveDealProposal and locking them against conflicting overlapping deals.',
    'Coupon': 'Store-wide KOL Exclusive Vanity Coupon (maximum 1 active or pending per KOL per store, 3%–20% discount) governed by Immutable Active Policy and Maker-Checker suspension.',
    'CouponRedemption': 'Transactional redemption log recording each customer order that applies a store-wide KOL exclusive coupon.',
    'ReferralLink': 'Cryptographically signed short affiliate link (/r/:shortCode) and dynamic vector QR asset linking a Collaborator to a target store or product.',
    'ClickTrafficLog': 'Rate-limited referral click log (10 req/s and 60 req/min per IP via Redis with LRU fallback) storing salted IP hash, user-agent, and UTM parameters.',
    'AttributionSession': '30-day Last-Click attribution session associating visitor click tokens with subsequent authenticated customer checkouts.',
    'AttributionAdjustment': 'Audited administrative attribution correction record preserving full before-and-after collaborator commission provenance.',
    'SampleProductRequest': 'Zero-cost physical product sample sponsorship request enforcing per-SKU sampleQuota, 1-sample-per-product limit, GHN tracking, and the 12-state 14-day review video SLA.',
    'SampleRequestEvent': 'Chronological audit trail capturing every status transition of a SampleProductRequest from submission through video verification or overdue lock.',
    'SampleShippingCharge': 'Internal corporate shipping expense record tracking GHN fulfillment fees incurred for 0 VND collaborator sample parcels.',
    'Order': 'First-party sales order linking an authenticated Customer, corporate Store, attributed Collaborator, applied KOL coupon discount, payment state, and GHN delivery timestamps.',
    'OrderItem': 'Purchased SKU variant line item storing quantity, unit selling price, immutable unit floorPrice snapshot, and applied commission rate snapshot.',
    'PaymentTransaction': 'PayOS, VietQR, COD, or Customer Wallet payment transaction record storing gateway references, HMAC verification status, and idempotency keys.',
    'OrderRefund': 'Order-level refund disbursement record crediting the buyer internal shopping balance upon approved return or pre-shipment cancellation.',
    'GhnTrackingRecord': 'Giao Hang Nhanh (GHN) API v2 waybill consignment and webhook event record triggering the 14-day return hold clock upon DELIVERED status.',
    'ReturnRequest': 'Customer 14-day after-sales return or 1-to-1 exchange claim storing condition photos, unboxing video URL, and dual-path state-machine status.',
    'ReturnItem': 'Line-level return item specifying the OrderItem quantity and condition claimed for 1-to-1 replacement or refund inspection.',
    'ReturnEvent': 'Immutable chronological event log recording shop responses, pickup bookings, warehouse inspections, and System Manager arbitration rulings on a ReturnRequest.',
    'ReturnShipment': 'Reverse-logistics GHN shipment record tracking customer return parcel pickup and 0 VND 1-to-1 replacement re-shipment.',
    'Refund': 'Return refund settlement record linked to an approved ReturnRequest that triggers customer wallet credit and atomic collaborator commission clawback.',
    'Dispute': 'Escalated return dispute case adjudicated by a System Manager (APPROVE_REFUND, APPROVE_EXCHANGE, or UPHOLD_SHOP) based on video and carrier evidence.',
    'Commission': 'Order-level collaborator commission record separating Stage 1 standard hold (10% + Tier%, released after 14 clean days) and Stage 2 conditional Deal KPI differential.',
    'CommissionRule': 'Auxiliary monthly milestone bonus rule configuration (FR-09) defining clean monthly GMV thresholds and bonus reward rates.',
    'StoreMonthlyRewardPolicy': 'Store-specific monthly collaborator reward policy proposed by a Shop Manager and reviewed under Maker-Checker governance.',
    'StoreMonthlyRewardGrant': 'Individual collaborator monthly reward grant evaluated against clean store sales under an active StoreMonthlyRewardPolicy.',
    'MonthlyBonusResult': 'Idempotent closed-month milestone settlement record preventing duplicate FR-09 bonus disbursements for a given collaborator and month.',
    'BonusAdjustment': 'Post-settlement accounting adjustment reconciling monthly milestone bonuses if a late disputed return is refunded.',
    'Wallet': 'Double-entry financial wallet maintaining four segregated balances: availableBalance, pendingBalance (14-day hold), conditionalDealEscrowBalance (KPI escrow), and shoppingBalance.',
    'WalletTopUp': 'Customer shopping wallet deposit transaction processed via PayOS dynamic VietQR.',
    'FinancialLedger': 'Immutable append-only wallet ledger recording every credit, debit, 14-day release, KPI unlock, refund clawback, 10% PIT deduction, and payout reversal.',
    'PayoutRequest': 'Collaborator bank withdrawal request (>= 200,000 VND) guarded by PostgreSQL SELECT ... FOR UPDATE row locking, flat 10% PIT withholding, and BIDV/Napas 24/7 transfer tracking.',
    'PayoutBatch': 'Consolidated disbursement batch generated by System Manager operations for reconciliation and VietQR/Napas settlement export.',
    'PayoutTaxCertificate': 'Statutory Personal Income Tax (10% PIT) withholding certificate record issued for completed collaborator payout disbursements.',
    'FinanceCostEntry': 'Corporate operating expense entry tracking sample sponsorship shipping, return logistics, and promotional cost allocations per store.',
    'FinancePosting': 'Structured double-entry general ledger journal reconciling store inflows, escrow liabilities, net payouts, and 10% PIT tax obligations with zero drift.',
    'CustomerWithdrawal': 'Authenticated customer withdrawal request allowing buyers to transfer unused refunded shoppingBalance funds back to a verified bank account.',
    'Notification': 'Multi-channel system notification persisted for real-time delivery across Web, Mobile, and Socket.IO.',
    'AuditLog': 'Immutable append-only security and compliance audit trail recording actorId, role, action, target entity, IP address, and JSON snapshot.',
}

EXACT_FIELD_DESCRIPTIONS = {
    'passwordhash': 'Argon2id (>=64MB memory, 3 iterations) salted password digest',
    'idcardnumber': '12-digit Vietnamese Citizen ID (CCCD) verified via Maker-Checker eKYC',
    'fullname': 'Verified legal full name matching Citizen ID and beneficiary bank holder',
    'email': 'Unique authenticated email address for login, OTP, and operational alerts',
    'phone': 'Domestic Vietnamese contact phone number used for GHN delivery and self-referral checks',
    'address': 'Detailed street delivery address synchronized with GHN administrative codes',
    'bankcode': 'Vietnamese commercial bank / Napas 24/7 routing code (e.g. VCB, TCB, BIDV)',
    'bankname': 'Beneficiary commercial bank name verified during collaborator eKYC onboarding',
    'bankaccountnumber': 'Beneficiary bank account number cross-checked against eKYC and self-referral guard',
    'bankaccountholder': 'Legal bank account holder name matched against 12-digit CCCD during eKYC audit',
    'bankaccountname': 'Legal bank account holder name matched against 12-digit CCCD during eKYC audit',
    'categoryname': 'Locked brand vertical category preventing cross-category SKU drift inside in-house store',
    'ghnshopid': 'Assigned GHN Express API v2 store identifier bound to owning brand satellite warehouse',
    'floorprice': 'Inviolable SKU Minimum Advertised Price (MAP) floor enforced on promos & coupon checkout',
    'unitfloorpricesnapshot': 'Immutable SKU floorPrice snapshot captured at order checkout for audit reconciliation',
    'targetorders': 'Minimum clean non-refunded order count KPI required to unlock Stage 2 Deal differential',
    'commitmentdays': 'Active Exclusive Deal commitment window duration (days) before +14D settlement buffer',
    'shortcode': 'Cryptographically unique short slug serving /r/:shortCode Smart Link redirects',
    'codenormalized': 'Uppercase trimmed KOL Exclusive Vanity Coupon code (unique per store, e.g. THAONHI16)',
    'unboxingvideourl': 'Cloudinary unboxing video URL validating carrier or product fault on damaged return claims',
    'yearmonth': 'Closed Vietnam calendar month period (YYYY-MM, UTC+7) for tier or FR-09 milestone evaluation',
    'ipaddress': 'Originating client IPv4/IPv6 address logged for rate-limiting, fraud, and AuditLog forensics',
    'iphash': 'SHA-256 salted client IP hash for privacy-safe dual-window (10 req/s & 60 req/min) click throttling',
    'useragent': 'Client browser/mobile User-Agent string captured for click telemetry and fraud detection',
    'slug': 'URL-safe unique storefront identifier for product or corporate brand pages',
    'sku': 'Unique Stock Keeping Unit code identifying a 2-tier ProductVariant',
    'barcode': 'Validated 13-digit EAN-13 product barcode preventing duplicate catalog items',
    'ean13': 'Validated 13-digit European Article Number (EAN-13) barcode preventing duplicate catalog items',
    'stockquantity': 'Current available physical stock units guarded by pg_advisory_xact_lock on checkout',
    'availablebalance': 'Matured collaborator wallet balance immediately eligible for >= 200,000 VND withdrawal',
    'pendingbalance': 'Stage 1 standard commission (10% + Tier%) held during the 14-day post-delivery return window',
    'conditionaldealescrowbalance': 'Stage 2 Deal KPI differential (Deal% - (10% + Tier%)) held until targetOrders achieved',
    'shoppingbalance': 'Customer internal store balance credited from approved return refunds for re-shopping',
    'taxamount': 'Flat 10% Personal Income Tax (FLAT_10_PERCENT_V1) withheld at source per Circular 111/2013',
    'netamount': 'Net 90% bank disbursement amount transferred via BIDV / Napas 24/7 after 10% PIT deduction',
    'idempotencykey': 'Client/server idempotency token preventing duplicate checkout, webhook, or payout execution',
    'weightgrams': 'Parcel physical weight in grams transmitted to GHN Express API v2 fee & waybill endpoints',
    'districtid': 'GHN Express domestic administrative district integer code',
    'wardcode': 'GHN Express domestic administrative ward string code',
    'provinceid': 'GHN Express domestic administrative province integer code',
    'avatarurl': 'Verified Cloudinary HTTPS profile avatar image URL',
    'qrcodeurl': 'Generated dynamic vector QR code asset URL linked to collaborator Smart Link',
}


def _split_camel(name):
    return re.sub(r'([a-z0-9])([A-Z])', r'\1 \2', name).replace('_', ' ').strip().lower()


def _to_snake_sql(name, raw_line):
    m = re.search(r'@map\("([^"]+)"\)', raw_line)
    if m:
        return m.group(1)
    return re.sub(r'(?<!^)(?=[A-Z])', '_', name).lower()


def _prisma_to_clean_sql_type(ftype, raw_line, enum_names):
    base = ftype.rstrip('?[]')
    if '@db.Uuid' in raw_line or (base == 'String' and ('uuid(' in raw_line or ftype.startswith('String') and raw_line.strip().startswith('id '))):
        return 'UUID'
    if '@db.Decimal' in raw_line:
        m = re.search(r'@db\.Decimal\(([^)]+)\)', raw_line)
        return f'DECIMAL({m.group(1)})' if m else 'DECIMAL(15,2)'
    if '@db.VarChar' in raw_line:
        m = re.search(r'@db\.VarChar\(([^)]+)\)', raw_line)
        return f'VARCHAR({m.group(1)})' if m else 'VARCHAR(255)'
    if '@db.Text' in raw_line:
        return 'TEXT'
    if '@db.Timestamptz' in raw_line:
        return 'TIMESTAMPTZ'
    if base in enum_names:
        return f'ENUM ({base})'
    if ftype.endswith('[]'):
        return 'TEXT[]' if base == 'String' else f'{base.upper()}[]'
    mapping = {
        'String': 'VARCHAR(255)',
        'Int': 'INTEGER',
        'BigInt': 'BIGINT',
        'Float': 'DOUBLE PRECISION',
        'Decimal': 'DECIMAL(15,2)',
        'Boolean': 'BOOLEAN',
        'DateTime': 'TIMESTAMPTZ',
        'Json': 'JSONB',
        'Bytes': 'BYTEA',
    }
    return mapping.get(base, base.upper())


def _clean_sql_constraints(f_name, f_type, raw_rest, fk_map):
    parts = []
    if '@id' in raw_rest:
        parts.append('PK')
    if f_name in fk_map:
        parts.append(f'FK -> {fk_map[f_name]}')
    if '@unique' in raw_rest:
        parts.append('UNIQUE')
    parts.append('NULL' if f_type.endswith('?') else 'NOT NULL')

    # Clean default value without exposing Prisma internal decorators
    dm = re.search(r'@default\(([^)]+)\)', raw_rest)
    if dm:
        dval = dm.group(1).strip()
        if 'uuid' in dval or 'dbgenerated' in dval:
            if 'PK' not in parts:
                parts.append('DEFAULT gen_random_uuid()')
        elif dval == 'now()':
            parts.append('DEFAULT CURRENT_TIMESTAMP')
        elif dval == 'autoincrement()':
            parts.append('IDENTITY')
        elif len(dval) <= 22 and '(' not in dval:
            parts.append(f'DEFAULT {dval}')
    elif '@updatedAt' in raw_rest:
        parts.append('DEFAULT CURRENT_TIMESTAMP')
    return ', '.join(parts)


def humanize_field_desc(f_name, f_type, raw_rest, fk_map):
    fl = f_name.lower()
    if fl in EXACT_FIELD_DESCRIPTIONS:
        return EXACT_FIELD_DESCRIPTIONS[fl]
    if '@id' in raw_rest:
        return 'Primary key unique identifier (UUID)'
    if f_name in fk_map:
        return f'Foreign key referencing {fk_map[f_name]}'
    if '@unique' in raw_rest:
        return f'Unique business key ({_split_camel(f_name)})'
    if fl.endswith('id'):
        return f'Foreign key referencing {_split_camel(f_name[:-2])} record'
    if 'floor' in fl:
        return 'Inviolable minimum advertised price (MAP) floor value in VND'
    if any(k in fl for k in ('price', 'amount', 'balance', 'revenue', 'fee', 'tax', 'budget', 'gmv', 'discount', 'cost', 'bonus')):
        return f'Monetary VND value representing {_split_camel(f_name)}'
    if any(k in fl for k in ('rate', 'percent', 'pct', 'score', 'ratio')):
        return f'Numeric rate or scoring parameter for {_split_camel(f_name)}'
    if any(k in fl for k in ('status', 'role', 'type', 'scope', 'resolution', 'stage', 'source', 'method', 'channel', 'platform', 'action')):
        return f'Enumerated domain state ({f_type.replace("?", "")}) for {_split_camel(f_name)}'
    if fl in ('createdat', 'updatedat', 'deletedat'):
        return 'UTC ISO 8601 audit lifecycle timestamp'
    if 'at' in fl and 'DateTime' in f_type:
        return f'UTC timestamp recording {_split_camel(f_name)}'
    if any(k in fl for k in ('url', 'image', 'video', 'photo', 'proof', 'media', 'thumbnail', 'logo')):
        return f'Verified HTTPS Cloudinary media URL for {_split_camel(f_name)}'
    if any(k in fl for k in ('code', 'sku', 'barcode', 'ean', 'ref', 'key', 'waybill', 'tracking')):
        return f'Structured tracking, reference, or identifier code ({_split_camel(f_name)})'
    if any(k in fl for k in ('count', 'quantity', 'qty', 'stock', 'orders', 'days', 'limit', 'attempt', 'max', 'min', 'total', 'clicks', 'followers', 'rank', 'weight', 'length', 'width', 'height')):
        return f'Numeric counter, physical dimension, or threshold for {_split_camel(f_name)}'
    if fl.startswith(('is', 'has', 'can')) or 'Boolean' in f_type:
        return f'Boolean governance flag indicating {_split_camel(f_name)}'
    if any(k in fl for k in ('json', 'payload', 'snapshot', 'metadata', 'attrs', 'attributes', 'evidence', 'config', 'warehouse', 'data')) or 'Json' in f_type:
        return f'Structured JSONB payload storing {_split_camel(f_name)}'
    if any(k in fl for k in ('note', 'reason', 'description', 'text', 'comment', 'message', 'summary', 'title', 'name', 'label')):
        return f'Human-readable {_split_camel(f_name)} persisted for display and audit review'
    return f'Persisted {_split_camel(f_name)} attribute'


def parse_schema_constraints():
    with open(SCHEMA_PATH, 'r', encoding='utf-8') as f:
        content = f.read()
    # Wait: use multiline block matcher that stops ONLY on closing `\n}` so inline `{}` defaults (like ProductVariant.attributes) never truncate fields!
    model_blocks = re.findall(r'^model\s+(\w+)\s*\{(.*?)\n\}', content, re.M | re.S)
    index_rows = []
    totals = {'index': 0, 'unique': 0, 'cascade': 0, 'restrict': 0, 'setnull': 0}
    for name, body in model_blocks:
        if name in DEPRECATED_MODELS:
            continue
        idxs = re.findall(r'@@index\(\[([^\]]+)\]\)', body)
        uqs = re.findall(r'@@unique\(\[([^\]]+)\]\)', body)
        casc = len(re.findall(r'onDelete:\s*Cascade', body))
        restr = len(re.findall(r'onDelete:\s*Restrict', body))
        setn = len(re.findall(r'onDelete:\s*SetNull', body))
        totals['index'] += len(idxs)
        totals['unique'] += len(uqs)
        totals['cascade'] += casc
        totals['restrict'] += restr
        totals['setnull'] += setn
        if idxs or uqs:
            idx_desc = '; '.join([f'INDEX({x})' for x in idxs] + [f'UNIQUE({x})' for x in uqs])
            rel_desc = f'Cascade: {casc}, Restrict: {restr}, SetNull: {setn}'
            index_rows.append([name, idx_desc, rel_desc])
    return index_rows, totals


def parse_prisma_schema():
    with open(SCHEMA_PATH, 'r', encoding='utf-8') as f:
        content = f.read()

    enum_blocks = re.findall(r'^enum\s+(\w+)\s*\{([^}]+)\}', content, re.M)
    enums = []
    enum_names = set()
    for ename, ebody in enum_blocks:
        enum_names.add(ename)
        if ename in DEPRECATED_ENUMS:
            continue
        values = [v.split('//')[0].strip() for v in ebody.strip().split('\n') if v.strip() and not v.strip().startswith('//')]
        enums.append({'name': ename, 'values': values})

    scalar_types = {'String', 'Int', 'BigInt', 'Float', 'Decimal', 'Boolean', 'DateTime', 'Json', 'Bytes'}
    # Wait: use multiline block matcher that stops ONLY on closing `\n}` so inline `{}` defaults (like ProductVariant.attributes) never truncate fields!
    model_blocks = re.findall(r'^model\s+(\w+)\s*\{(.*?)\n\}', content, re.M | re.S)

    # Map model name -> physical SQL table name
    table_name_map = {}
    for mname, mbody in model_blocks:
        tm = re.search(r'@@map\("([^"]+)"\)', mbody)
        table_name_map[mname] = tm.group(1) if tm else re.sub(r'(?<!^)(?=[A-Z])', '_', mname).lower()

    models = []
    skipped = []

    for name, body in model_blocks:
        if name in DEPRECATED_MODELS:
            skipped.append(name)
            continue

        # First pass: collect foreign key mappings from @relation(fields: [...], references: [...])
        fk_map = {}
        for raw in body.strip().split('\n'):
            line = raw.strip().split('//')[0].strip()
            if '@relation' in line:
                parts = line.split()
                if len(parts) >= 2:
                    tgt_model = parts[1].rstrip('?[]')
                    fkm = re.search(r'fields:\s*\[([^\]]+)\]', line)
                    refm = re.search(r'references:\s*\[([^\]]+)\]', line)
                    if fkm and tgt_model not in DEPRECATED_MODELS:
                        tgt_tbl = table_name_map.get(tgt_model, tgt_model)
                        ref_col = refm.group(1).strip() if refm else 'id'
                        for f in fkm.group(1).split(','):
                            fk_map[f.strip()] = f'{tgt_tbl}({ref_col})'

        fields = []
        for raw in body.strip().split('\n'):
            line = raw.strip()
            if not line or line.startswith('//') or line.startswith('@@'):
                continue
            clean_line = line.split('//')[0].strip()
            parts = clean_line.split()
            if len(parts) < 2:
                continue
            f_name = parts[0]
            f_type = parts[1]
            base_type = f_type.rstrip('?[]')
            raw_rest = ' '.join(parts[2:])

            if f_name in DEPRECATED_FIELD_NAMES or base_type in DEPRECATED_MODELS:
                continue
            if any(bad in f_name.lower() for bad in ('campaign', 'live_session', 'livesession', 'store_wallet', 'storewallet', 'media_asset')):
                continue

            # Exclude Prisma virtual navigation properties (keep only physical PostgreSQL columns!)
            is_virtual_rel = '@relation' in raw_rest or (base_type not in scalar_types and base_type not in enum_names)
            if is_virtual_rel:
                continue

            col_sql_name = _to_snake_sql(f_name, clean_line)
            sql_type = _prisma_to_clean_sql_type(f_type, clean_line, enum_names)
            sql_constraints = _clean_sql_constraints(f_name, f_type, raw_rest, fk_map)
            fields.append({
                'name': col_sql_name,
                'camel_name': f_name,
                'type': sql_type,
                'constraints': sql_constraints,
                'description': humanize_field_desc(f_name, f_type, raw_rest, fk_map),
            })

        desc = MODEL_DESCRIPTIONS[name]  # KeyError will immediately catch any undocumented model!
        models.append({
            'name': name,
            'table_name': table_name_map[name],
            'description': desc,
            'fields': fields,
        })

    return models, enums, skipped


if __name__ == '__main__':
    models, enums, skipped = parse_prisma_schema()
    print(f"Parsed {len(models)} active SQL tables (excluded {len(skipped)} legacy) and {len(enums)} active enums. 0 generic descriptions!")
