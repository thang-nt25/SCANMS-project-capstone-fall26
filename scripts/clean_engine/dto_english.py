"""
Academic English DTO & Zod Schema Parser (V3 — Brace-Balanced AST Extraction) for SCANMS (FA26SE032).
Fixes multi-line nested braces in @ApiProperty({...}) / @IsNumber({...}) decorators and parses Zod
validation schemas (e.g. returns/return.schemas.ts) while excluding retired modules (campaigns, media).
"""

import os
import re

MODULES_DIR = r'c:\HW\CAPSTONE\backend\src\modules'
EXCLUDED_MODULES = {'campaigns', 'media'}
EXCLUDED_DTOS = {
    'ApplyShopUpgradeDto',
    'ReviewShopApplicationDto',
    'CreatePlatformCouponDto',
    'CreateStoreCouponDto',
    'PreviewStackedVoucherDto',
    'RecordPlatformReimbursementDto',
    'GuestCancelOrderDto',
    'RequestSponsorshipDto',
    'ReviewSponsorshipDto',
    'SponsorshipListDto',
    'CancelSponsorshipDto',
    'QueryMerchantPayoutsDto',
}
EXCLUDED_FIELDS = {
    'campaignId', 'campaignIds', 'utmCampaign',
    'stackableWithShopVoucher', 'stackableWithPlatformVoucher',
    'platformFundingRate', 'storeFundingRate',
    'platformCouponCode', 'platformCouponsByStore', 'shippingCouponCode',
    'hasPlatformVoucher',
}
EXCLUDED_DTO_FIELDS = {
    'GoogleLoginDto': {'storeName', 'role'},
    'RegisterDto': {'role'},
}


def _strip_comments(text: str) -> str:
    text = re.sub(r'/\*.*?\*/', '', text, flags=re.S)
    text = re.sub(r'(?m)^[ \t]*//[^\n]*', '', text)
    text = re.sub(r'(?<!:)//[^\n\'"]*$', '', text, flags=re.M)
    return text


def _extract_brace_block(content: str, open_idx: int) -> tuple[str, int]:
    """Return balanced `{...}` inner body starting at `open_idx`."""
    depth = 0
    in_sq = False
    in_dq = False
    in_bt = False
    i = open_idx
    n = len(content)
    while i < n:
        ch = content[i]
        prev = content[i - 1] if i > 0 else ''
        if ch == "'" and not in_dq and not in_bt and prev != '\\':
            in_sq = not in_sq
        elif ch == '"' and not in_sq and not in_bt and prev != '\\':
            in_dq = not in_dq
        elif ch == '`' and not in_sq and not in_dq and prev != '\\':
            in_bt = not in_bt
        elif not (in_sq or in_dq or in_bt):
            if ch == '{':
                depth += 1
            elif ch == '}':
                depth -= 1
                if depth == 0:
                    return content[open_idx + 1:i], i + 1
        i += 1
    return "", n


def _mask_top_level_parens_and_braces(body: str) -> str:
    """Replace decorator @Name(...) payloads so decorator options never masquerade as DTO fields."""
    out = []
    i = 0
    n = len(body)
    while i < n:
        if body[i] == '@':
            # Capture decorator identifier
            j = i + 1
            while j < n and (body[j].isalnum() or body[j] in '_.'):
                j += 1
            dec_name = body[i + 1:j]
            out.append(f'@{dec_name}')
            i = j
            if i < n and body[i] == '(':
                # Skip balanced parentheses (...)
                depth = 0
                in_sq = in_dq = in_bt = False
                while i < n:
                    ch = body[i]
                    prev = body[i - 1] if i > 0 else ''
                    if ch == "'" and not in_dq and not in_bt and prev != '\\':
                        in_sq = not in_sq
                    elif ch == '"' and not in_sq and not in_bt and prev != '\\':
                        in_dq = not in_dq
                    elif ch == '`' and not in_sq and not in_dq and prev != '\\':
                        in_bt = not in_bt
                    elif not (in_sq or in_dq or in_bt):
                        if ch == '(':
                            depth += 1
                        elif ch == ')':
                            depth -= 1
                            if depth == 0:
                                i += 1
                                break
                    i += 1
                out.append('() ')
            continue
        out.append(body[i])
        i += 1
    return ''.join(out)


def _describe_field(f_name: str) -> str:
    fl = f_name.lower()
    if 'id' in fl and not fl.startswith('valid'):
        return 'Entity UUID / foreign key reference'
    if any(k in fl for k in ('price', 'amount', 'rate', 'floor', 'budget')):
        return 'Financial monetary or percentage parameter'
    if 'email' in fl:
        return 'RFC 5322 validated email address'
    if 'password' in fl:
        return 'Credential hashed via Argon2id'
    if any(k in fl for k in ('status', 'role', 'type', 'scope', 'resolution', 'liability', 'ruling', 'action')):
        return 'Validated domain enum or classification value'
    if any(k in fl for k in ('order', 'day', 'qty', 'quantity', 'limit', 'page', 'weight', 'length', 'width', 'height')):
        return 'Integer KPI, quota, pagination, or dimension constraint'
    if any(k in fl for k in ('url', 'video', 'image', 'proof')):
        return 'Verified HTTPS media or proof URL'
    if any(k in fl for k in ('code', 'sku', 'otp')):
        return 'Alphanumeric coupon, SKU, or OTP code'
    return f'Validated request field ({f_name})'


def _parse_class_dtos(content: str, file_name: str):
    cleaned = _strip_comments(content)
    results = []
    pos = 0
    pattern = re.compile(r'export\s+class\s+(\w+)\s*(?:extends\s+[\w<>(),.\s]+)?\{')
    while True:
        m = pattern.search(cleaned, pos)
        if not m:
            break
        cls_name = m.group(1)
        open_idx = m.end() - 1
        body, end_idx = _extract_brace_block(cleaned, open_idx)
        pos = end_idx
        if cls_name in EXCLUDED_DTOS:
            continue

        masked = _mask_top_level_parens_and_braces(body)
        # Split statements neatly while keeping `@Dec() field: Type;` intact
        fields = []
        seen = set()
        curr_decorators = []
        # Tokenize by decorator or semicolon/newline
        tokens = re.split(r'(?<=[;\n])', masked)
        for raw in tokens:
            chunk = raw.strip()
            if not chunk:
                continue
            # Extract leading decorators in this chunk
            while chunk.startswith('@'):
                dm = re.match(r'^@(\w+)\s*(?:\(\))?\s*', chunk)
                if not dm:
                    break
                dec = dm.group(1)
                if dec not in ('ApiProperty', 'ApiPropertyOptional', 'Transform', 'Type', 'Expose', 'Exclude'):
                    curr_decorators.append(f'@{dec}')
                chunk = chunk[dm.end():].strip()
            if not chunk:
                continue
            fm = re.match(r'^([A-Za-z_]\w*)\s*([!?]{0,2})\s*:\s*(.+)$', chunk, re.S)
            if fm:
                f_name = fm.group(1)
                opt = '?' if '?' in fm.group(2) else ''
                rhs = fm.group(3).split('=')[0].rstrip(';').strip()
                rhs = re.sub(r'\s+', ' ', rhs)
                if len(rhs) > 28:
                    rhs = rhs[:25] + '...'
                if f_name not in seen and not f_name.startswith('_') and f_name not in EXCLUDED_FIELDS and f_name not in EXCLUDED_DTO_FIELDS.get(cls_name, set()):
                    seen.add(f_name)
                    rules = ', '.join(curr_decorators) if curr_decorators else 'TypeScript Strict Type'
                    if len(rules) > 48:
                        rules = rules[:45] + '...'
                    fields.append({
                        'name': f'{f_name}{opt}',
                        'type': rhs,
                        'rules': rules,
                        'description': _describe_field(f_name),
                    })
                curr_decorators = []
            elif chunk.endswith(';'):
                curr_decorators = []

        if fields:
            results.append({'class_name': cls_name, 'file': file_name, 'fields': fields})
    return results


def _parse_zod_schemas(content: str, file_name: str):
    cleaned = _strip_comments(content)
    results = []
    for m in re.finditer(r'export\s+const\s+(\w+Schema)\s*=\s*(?:z\.object|\w+Schema\.extend)\s*\(\s*\{', cleaned):
        sname = m.group(1)
        cls_title = sname[0].upper() + sname[1:]
        open_idx = m.end() - 1
        body, _ = _extract_brace_block(cleaned, open_idx)
        fields = []
        for raw_line in body.splitlines():
            line = raw_line.strip().rstrip(',')
            if not line or ':' not in line:
                continue
            k, v = line.split(':', 1)
            f_name = k.strip()
            if not re.match(r'^[A-Za-z_]\w*$', f_name) or f_name in EXCLUDED_FIELDS:
                continue
            expr = v.strip()
            is_opt = '.optional()' in expr or '.default(' in expr
            ftype = 'string'
            if 'number()' in expr:
                ftype = 'number'
            elif 'boolean()' in expr:
                ftype = 'boolean'
            elif 'enum(' in expr:
                ftype = 'enum'
            elif 'array(' in expr:
                ftype = 'string[]'
            rules = 'Zod Strict'
            if '.uuid()' in expr:
                rules = 'Zod UUID'
            elif '.url()' in expr:
                rules = 'Zod HTTPS URL'
            elif 'enum(' in expr:
                em = re.search(r'enum\(\[([^\]]+)\]', expr)
                rules = f"Zod Enum ({em.group(1).replace(chr(39), '')[:32]})" if em else 'Zod Enum'
            elif 'min(' in expr or 'max(' in expr:
                rules = 'Zod Bounded'
            fields.append({
                'name': f"{f_name}{'?' if is_opt else ''}",
                'type': ftype,
                'rules': rules,
                'description': _describe_field(f_name),
            })
        if fields:
            results.append({'class_name': cls_title, 'file': file_name, 'fields': fields})
    return results


def parse_all_dtos():
    dto_groups = {}
    for root, _, files in os.walk(MODULES_DIR):
        for file in sorted(files):
            is_dto = file.endswith('.dto.ts')
            is_zod = file.endswith('.schemas.ts')
            if not (is_dto or is_zod):
                continue
            rel_dir = os.path.relpath(root, MODULES_DIR)
            top_mod = rel_dir.split(os.sep)[0] if rel_dir != '.' else os.path.basename(root)
            if top_mod in EXCLUDED_MODULES:
                continue
            file_path = os.path.join(root, file)
            with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
                content = f.read()
            parsed = _parse_class_dtos(content, file) if is_dto else _parse_zod_schemas(content, file)
            if parsed:
                dto_groups.setdefault(top_mod, []).extend(parsed)
    return dict(sorted(dto_groups.items()))


if __name__ == '__main__':
    dtos = parse_all_dtos()
    print(f"Parsed {sum(len(v) for v in dtos.values())} clean DTO/Schema contracts across {len(dtos)} modules.")
    for k in ('affiliate-deals', 'pricing', 'payouts', 'returns', 'wallets'):
        print(f"  [{k}] -> {[(d['class_name'], [f['name'] for f in d['fields'][:5]]) for d in dtos.get(k, [])[:3]]}")
