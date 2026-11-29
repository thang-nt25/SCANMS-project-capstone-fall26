import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

// Official SEP490 Template Palette (exact hex match)
const C = {
  bg: '#FFFFFF',
  card: '#FFF0DF',
  accent: '#C24D08',
  ink: '#1C1917',
  muted: '#57534E',
  border: '#E7D5C0',
  softGray: '#F5F5F4',
  danger: '#DC2626',
  dangerBg: '#FEF2F2',
};

const commonDefs = `
  <defs>
    <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="${C.muted}" />
    </marker>
    <marker id="arrow-accent" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="${C.accent}" />
    </marker>
    <marker id="arrow-danger" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="${C.danger}" />
    </marker>
    <style>
      text { font-family: 'Calibri', 'Segoe UI', Arial, sans-serif; }
    </style>
  </defs>
`;

const diagrams = [
  // 1. SLIDE 08: STATE MACHINE (Real Prisma Enums)
  {
    name: '08_state_machine.png',
    vw: 1213, vh: 475,
    svg: `
      <rect width="1213" height="475" fill="${C.bg}"/>
      <!-- Lane 1: ExclusiveDealStatus -->
      <rect x="8" y="8" width="1197" height="214" rx="14" fill="#FFFAF4" stroke="${C.border}" stroke-width="1.5"/>
      <text x="26" y="36" font-size="16" font-weight="700" fill="${C.accent}">ExclusiveDealProposal · enum ExclusiveDealStatus</text>

      <!-- Start dot -->
      <circle cx="48" cy="112" r="9" fill="${C.ink}"/>
      <line x1="57" y1="112" x2="108" y2="112" stroke="${C.muted}" stroke-width="2" marker-end="url(#arrow)"/>

      <!-- PENDING -->
      <rect x="114" y="82" width="160" height="60" rx="10" fill="${C.card}" stroke="${C.accent}" stroke-width="2"/>
      <text x="194" y="117" text-anchor="middle" font-size="17" font-weight="700" fill="${C.ink}">PENDING</text>

      <!-- <=16% direct -->
      <path d="M 274 96 C 420 46, 650 46, 784 96" fill="none" stroke="${C.accent}" stroke-width="2.2" marker-end="url(#arrow-accent)"/>
      <rect x="425" y="42" width="215" height="24" rx="6" fill="${C.bg}"/>
      <text x="532" y="59" text-anchor="middle" font-size="13.5" font-weight="700" fill="${C.accent}">Shop accept · rate ≤ 16% (BR-08)</text>

      <!-- >16%..25% escalate -->
      <line x1="274" y1="118" x2="404" y2="118" stroke="${C.muted}" stroke-width="2" marker-end="url(#arrow)"/>
      <text x="339" y="109" text-anchor="middle" font-size="13" fill="${C.muted}">&gt;16%–25%</text>

      <!-- PENDING_ADMIN_APPROVAL -->
      <rect x="410" y="82" width="255" height="60" rx="10" fill="${C.card}" stroke="${C.accent}" stroke-width="2"/>
      <text x="537" y="108" text-anchor="middle" font-size="15.5" font-weight="700" fill="${C.ink}">PENDING_ADMIN_</text>
      <text x="537" y="128" text-anchor="middle" font-size="15.5" font-weight="700" fill="${C.ink}">APPROVAL</text>

      <!-- Admin approve -->
      <line x1="665" y1="112" x2="782" y2="112" stroke="${C.accent}" stroke-width="2.2" marker-end="url(#arrow-accent)"/>
      <text x="723" y="103" text-anchor="middle" font-size="13" font-weight="700" fill="${C.accent}">Admin OK</text>

      <!-- APPROVED -->
      <rect x="788" y="82" width="165" height="60" rx="10" fill="${C.accent}" stroke="${C.accent}" stroke-width="2"/>
      <text x="870" y="117" text-anchor="middle" font-size="17" font-weight="700" fill="#FFFFFF">APPROVED</text>

      <!-- REJECTED -->
      <rect x="1015" y="82" width="165" height="60" rx="10" fill="${C.softGray}" stroke="${C.muted}" stroke-width="1.8"/>
      <text x="1097" y="117" text-anchor="middle" font-size="17" font-weight="700" fill="${C.muted}">REJECTED</text>
      <path d="M 537 142 C 537 184, 1097 184, 1097 146" fill="none" stroke="${C.muted}" stroke-width="1.8" marker-end="url(#arrow)"/>
      <text x="820" y="196" text-anchor="middle" font-size="13" fill="${C.muted}">Shop / Admin reject with reason</text>

      <!-- Prohibited jump -->
      <line x1="194" y1="142" x2="194" y2="180" stroke="${C.danger}" stroke-width="1.8" stroke-dasharray="6,4"/>
      <rect x="26" y="180" width="548" height="32" rx="6" fill="${C.dangerBg}" stroke="${C.danger}" stroke-width="1.2"/>
      <text x="300" y="201" text-anchor="middle" font-size="13.5" font-weight="700" fill="${C.danger}">✕ Prohibited: PENDING → APPROVED if rate &gt;16% without Admin · or rate &gt;25% cap</text>

      <!-- Lane 2: CommissionStatus & DealBonusStatus -->
      <rect x="8" y="236" width="1197" height="231" rx="14" fill="#FFFAF4" stroke="${C.border}" stroke-width="1.5"/>
      <text x="26" y="264" font-size="16" font-weight="700" fill="${C.accent}">Commission · enum CommissionStatus (Stage 1: 10%+Tier) &amp; DealBonusStatus (Stage 2: Deal% − (10%+Tier%))</text>

      <!-- Stage 1 -->
      <text x="26" y="294" font-size="13.5" font-weight="700" fill="${C.muted}">STAGE 1 (14D HOLD)</text>
      <circle cx="48" cy="326" r="8" fill="${C.ink}"/>
      <line x1="56" y1="326" x2="104" y2="326" stroke="${C.muted}" stroke-width="2" marker-end="url(#arrow)"/>

      <rect x="110" y="300" width="145" height="52" rx="10" fill="${C.card}" stroke="${C.accent}" stroke-width="2"/>
      <text x="182" y="331" text-anchor="middle" font-size="16" font-weight="700" fill="${C.ink}">PENDING</text>

      <line x1="255" y1="326" x2="390" y2="326" stroke="${C.accent}" stroke-width="2.2" marker-end="url(#arrow-accent)"/>
      <text x="322" y="317" text-anchor="middle" font-size="13" font-weight="700" fill="${C.accent}">≥ 14d clean (BR-17)</text>

      <rect x="396" y="300" width="145" height="52" rx="10" fill="${C.card}" stroke="${C.accent}" stroke-width="2"/>
      <text x="468" y="331" text-anchor="middle" font-size="16" font-weight="700" fill="${C.ink}">APPROVED</text>

      <line x1="541" y1="326" x2="628" y2="326" stroke="${C.accent}" stroke-width="2.2" marker-end="url(#arrow-accent)"/>
      <text x="584" y="317" text-anchor="middle" font-size="13" fill="${C.muted}">Payout</text>

      <rect x="634" y="300" width="110" height="52" rx="10" fill="${C.accent}"/>
      <text x="689" y="331" text-anchor="middle" font-size="16" font-weight="700" fill="#FFFFFF">PAID</text>

      <!-- Reversed -->
      <path d="M 182 352 L 182 404 L 390 404" fill="none" stroke="${C.danger}" stroke-width="2" marker-end="url(#arrow-danger)"/>
      <text x="285" y="395" text-anchor="middle" font-size="13" font-weight="700" fill="${C.danger}">Refund ≤14d (BR-14b)</text>
      <rect x="396" y="380" width="165" height="46" rx="10" fill="${C.dangerBg}" stroke="${C.danger}" stroke-width="1.8"/>
      <text x="478" y="408" text-anchor="middle" font-size="15.5" font-weight="700" fill="${C.danger}">REVERSED (0₫)</text>

      <!-- Prohibited Stage 1 -->
      <rect x="26" y="432" width="535" height="28" rx="6" fill="${C.dangerBg}" stroke="${C.danger}" stroke-width="1.2"/>
      <text x="293" y="451" text-anchor="middle" font-size="13" font-weight="700" fill="${C.danger}">✕ Prohibited: PENDING → APPROVED before 14d · REVERSED → PAID</text>

      <!-- Divider -->
      <line x1="770" y1="278" x2="770" y2="454" stroke="${C.border}" stroke-width="1.5" stroke-dasharray="5,4"/>

      <!-- Stage 2: DealBonusStatus -->
      <text x="790" y="294" font-size="13.5" font-weight="700" fill="${C.muted}">STAGE 2 (KPI DIFFERENTIAL)</text>
      <rect x="790" y="304" width="145" height="46" rx="10" fill="${C.card}" stroke="${C.accent}" stroke-width="2"/>
      <text x="862" y="332" text-anchor="middle" font-size="15" font-weight="700" fill="${C.ink}">PENDING_KPI</text>

      <line x1="935" y1="327" x2="1032" y2="327" stroke="${C.accent}" stroke-width="2.2" marker-end="url(#arrow-accent)"/>
      <text x="983" y="318" text-anchor="middle" font-size="12.5" font-weight="700" fill="${C.accent}">KPI met</text>

      <rect x="1038" y="304" width="148" height="46" rx="10" fill="${C.accent}"/>
      <text x="1112" y="332" text-anchor="middle" font-size="15" font-weight="700" fill="#FFFFFF">QUALIFIED</text>

      <path d="M 862 350 L 862 406 L 916 406" fill="none" stroke="${C.muted}" stroke-width="1.8" marker-end="url(#arrow)"/>
      <rect x="922" y="384" width="124" height="42" rx="8" fill="${C.softGray}" stroke="${C.muted}" stroke-width="1.5"/>
      <text x="984" y="410" text-anchor="middle" font-size="14" font-weight="700" fill="${C.muted}">FORFEITED</text>

      <rect x="1058" y="384" width="130" height="42" rx="8" fill="${C.dangerBg}" stroke="${C.danger}" stroke-width="1.5"/>
      <text x="1123" y="410" text-anchor="middle" font-size="14" font-weight="700" fill="${C.danger}">CLAWED_BACK</text>
      <text x="1035" y="448" text-anchor="middle" font-size="12.5" fill="${C.muted}">Unmet KPI → FORFEITED · Refund → CLAWED_BACK</text>
    `
  },

  // 2. SLIDE 09: SYSTEM ARCHITECTURE (Component + Deployment)
  {
    name: '09_architecture.png',
    vw: 820, vh: 431,
    svg: `
      <rect width="820" height="431" fill="${C.bg}"/>
      <!-- Clients -->
      <rect x="10" y="16" width="190" height="398" rx="12" fill="#FFFAF4" stroke="${C.border}" stroke-width="1.5"/>
      <text x="105" y="42" text-anchor="middle" font-size="14" font-weight="700" fill="${C.accent}">CLIENTS</text>

      <rect x="24" y="64" width="162" height="120" rx="10" fill="${C.card}" stroke="${C.accent}" stroke-width="1.8"/>
      <text x="105" y="96" text-anchor="middle" font-size="16" font-weight="700" fill="${C.ink}">Web SPA</text>
      <text x="105" y="118" text-anchor="middle" font-size="13" fill="${C.muted}">React 19 · Vite 8</text>
      <text x="105" y="138" text-anchor="middle" font-size="13" fill="${C.muted}">5 Roles · 88 pages</text>
      <text x="105" y="162" text-anchor="middle" font-size="12.5" font-weight="700" fill="${C.accent}">Port :5173</text>

      <rect x="24" y="218" width="162" height="120" rx="10" fill="${C.card}" stroke="${C.accent}" stroke-width="1.8"/>
      <text x="105" y="250" text-anchor="middle" font-size="16" font-weight="700" fill="${C.ink}">Mobile App</text>
      <text x="105" y="272" text-anchor="middle" font-size="13" fill="${C.muted}">React Native 0.88</text>
      <text x="105" y="292" text-anchor="middle" font-size="13" fill="${C.muted}">Expo SDK 58 · 46 scr</text>
      <text x="105" y="316" text-anchor="middle" font-size="12.5" font-weight="700" fill="${C.accent}">KOL &amp; Customer</text>

      <!-- Arrows Client -> API -->
      <line x1="200" y1="124" x2="262" y2="165" stroke="${C.accent}" stroke-width="2.2" marker-end="url(#arrow-accent)"/>
      <line x1="200" y1="278" x2="262" y2="235" stroke="${C.accent}" stroke-width="2.2" marker-end="url(#arrow-accent)"/>
      <text x="232" y="198" text-anchor="middle" font-size="12" font-weight="700" fill="${C.muted}">HTTPS</text>
      <text x="232" y="214" text-anchor="middle" font-size="12" font-weight="700" fill="${C.muted}">WS</text>

      <!-- Core Backend -->
      <rect x="268" y="16" width="265" height="398" rx="12" fill="#FFFAF4" stroke="${C.accent}" stroke-width="2"/>
      <text x="400" y="42" text-anchor="middle" font-size="14" font-weight="700" fill="${C.accent}">DOCKER COMPOSE · API (:3000)</text>
      <text x="400" y="66" text-anchor="middle" font-size="17" font-weight="700" fill="${C.ink}">NestJS 11 Modular Monolith</text>

      <rect x="284" y="82" width="233" height="58" rx="8" fill="${C.card}" stroke="${C.border}"/>
      <text x="400" y="106" text-anchor="middle" font-size="14" font-weight="700" fill="${C.ink}">REST &amp; RBAC Layer</text>
      <text x="400" y="126" text-anchor="middle" font-size="12.5" fill="${C.muted}">40 Controllers · JWT + Argon2id</text>

      <rect x="284" y="152" width="233" height="68" rx="8" fill="${C.card}" stroke="${C.border}"/>
      <text x="400" y="176" text-anchor="middle" font-size="14" font-weight="700" fill="${C.ink}">27 Domain Modules</text>
      <text x="400" y="196" text-anchor="middle" font-size="12.5" fill="${C.muted}">eKYC · Pricing · Deals · Orders</text>
      <text x="400" y="212" text-anchor="middle" font-size="12.5" fill="${C.muted}">Returns · Commissions · Payouts</text>

      <rect x="284" y="232" width="233" height="58" rx="8" fill="${C.card}" stroke="${C.border}"/>
      <text x="400" y="256" text-anchor="middle" font-size="14" font-weight="700" fill="${C.ink}">Socket.IO 4.8 Gateway</text>
      <text x="400" y="276" text-anchor="middle" font-size="12.5" fill="${C.muted}">Realtime Deal Chat &amp; Alerts</text>

      <rect x="284" y="302" width="233" height="92" rx="8" fill="${C.bg}" stroke="${C.accent}" stroke-width="1.4"/>
      <text x="400" y="326" text-anchor="middle" font-size="14" font-weight="700" fill="${C.accent}">Background Schedulers</text>
      <text x="400" y="346" text-anchor="middle" font-size="12.5" fill="${C.ink}">• 14D Commission Release (1m)</text>
      <text x="400" y="364" text-anchor="middle" font-size="12.5" fill="${C.ink}">• Return &amp; Sample SLA Watch</text>
      <text x="400" y="382" text-anchor="middle" font-size="12.5" fill="${C.ink}">• PayOS Reconciler &amp; Email Queue</text>

      <!-- Arrows API -> Data & External -->
      <line x1="533" y1="115" x2="584" y2="85" stroke="${C.muted}" stroke-width="2" marker-end="url(#arrow)"/>
      <line x1="533" y1="185" x2="584" y2="185" stroke="${C.muted}" stroke-width="2" marker-end="url(#arrow)"/>
      <line x1="533" y1="315" x2="584" y2="335" stroke="${C.muted}" stroke-width="2" marker-end="url(#arrow)"/>

      <!-- Data Layer -->
      <rect x="590" y="16" width="220" height="222" rx="12" fill="#FFFAF4" stroke="${C.border}" stroke-width="1.5"/>
      <text x="700" y="40" text-anchor="middle" font-size="14" font-weight="700" fill="${C.accent}">DATA &amp; CACHE</text>

      <rect x="604" y="54" width="192" height="82" rx="8" fill="${C.card}" stroke="${C.accent}" stroke-width="1.6"/>
      <text x="700" y="78" text-anchor="middle" font-size="15" font-weight="700" fill="${C.ink}">PostgreSQL 15 (:5432)</text>
      <text x="700" y="98" text-anchor="middle" font-size="12.5" fill="${C.muted}">Prisma 7.10 · 57 active tbls</text>
      <text x="700" y="118" text-anchor="middle" font-size="12.5" font-weight="700" fill="${C.accent}">ACID · FOR UPDATE · Triggers</text>

      <rect x="604" y="148" width="192" height="76" rx="8" fill="${C.card}" stroke="${C.border}"/>
      <text x="700" y="172" text-anchor="middle" font-size="15" font-weight="700" fill="${C.ink}">Redis 7 Cache</text>
      <text x="700" y="192" text-anchor="middle" font-size="12.5" fill="${C.muted}">Rate limit · Warm cache</text>
      <text x="700" y="210" text-anchor="middle" font-size="12" font-weight="700" fill="${C.accent}">50ms → In-Memory LRU</text>

      <!-- External Gateways -->
      <rect x="590" y="252" width="220" height="162" rx="12" fill="#FFFAF4" stroke="${C.border}" stroke-width="1.5"/>
      <text x="700" y="276" text-anchor="middle" font-size="14" font-weight="700" fill="${C.accent}">EXTERNAL GATEWAYS</text>
      <text x="610" y="304" font-size="13.5" font-weight="700" fill="${C.ink}">• GHN API</text>
      <text x="692" y="304" font-size="12.5" fill="${C.muted}">Waybills &amp; Webhooks</text>
      <text x="610" y="332" font-size="13.5" font-weight="700" fill="${C.ink}">• PayOS</text>
      <text x="692" y="332" font-size="12.5" fill="${C.muted}">VietQR Checkout</text>
      <text x="610" y="360" font-size="13.5" font-weight="700" fill="${C.ink}">• BIDV</text>
      <text x="692" y="360" font-size="12.5" fill="${C.muted}">Napas 24/7 Sandbox</text>
      <text x="610" y="388" font-size="13.5" font-weight="700" fill="${C.ink}">• SMTP / Cloud</text>
      <text x="712" y="388" font-size="12.5" fill="${C.muted}">OTP &amp; Media</text>
    `
  },

  // 3. SLIDE 11: UI/UX SCREEN FLOW BY 5 ROLES
  {
    name: '11_ui_ux.png',
    vw: 820, vh: 437,
    svg: `
      <rect width="820" height="437" fill="${C.bg}"/>
      <!-- Entry node -->
      <rect x="14" y="138" width="150" height="110" rx="12" fill="${C.accent}"/>
      <text x="89" y="176" text-anchor="middle" font-size="16" font-weight="700" fill="#FFFFFF">Auth Hub</text>
      <text x="89" y="200" text-anchor="middle" font-size="12.5" fill="#FFF0DF">/login · /register</text>
      <text x="89" y="220" text-anchor="middle" font-size="12.5" fill="#FFF0DF">2FA OTP · RBAC</text>

      <!-- 5 Role Rows -->
      ${[
        { y: 14, role: 'SYSTEM_ADMIN', route: '/admin/analytics', screens: 'In-House Stores · Escalated Deals >16% · Executive Ledger' },
        { y: 88, role: 'SYSTEM_MANAGER', route: '/admin/users', screens: 'eKYC Maker-Checker · Margin Review · Returns · Payouts' },
        { y: 162, role: 'SHOP_MANAGER', route: '/merchant/dashboard', screens: 'FloorPrice SKUs · KOL Hub Chat · GHN Orders · Samples' },
        { y: 236, role: 'COLLABORATOR', route: '/collaborator/dashboard', screens: '4-Bucket Wallet · Links/QR/Coupon · Chat · Mobile App' },
        { y: 310, role: 'CUSTOMER', route: '/customer/orders', screens: '4-Store Storefront · KOL Coupon Checkout · 14D Returns' },
      ].map((r, i) => `
        <path d="M 164 193 C 195 193, 195 ${r.y + 30}, 224 ${r.y + 30}" fill="none" stroke="${C.muted}" stroke-width="1.8" marker-end="url(#arrow)"/>
        <rect x="230" y="${r.y}" width="576" height="60" rx="10" fill="${i === 3 ? C.card : '#FFFAF4'}" stroke="${i === 3 ? C.accent : C.border}" stroke-width="${i === 3 ? 2 : 1.5}"/>
        <text x="248" y="${r.y + 25}" font-size="14.5" font-weight="700" fill="${C.accent}">${r.role}</text>
        <text x="415" y="${r.y + 25}" font-size="13.5" font-weight="700" fill="${C.ink}">${r.route}</text>
        <text x="248" y="${r.y + 46}" font-size="13" fill="${C.muted}">${r.screens}</text>
      `).join('')}

      <!-- Bottom State Strip -->
      <rect x="14" y="384" width="792" height="40" rx="8" fill="${C.card}" stroke="${C.border}"/>
      <text x="410" y="409" text-anchor="middle" font-size="13.5" font-weight="700" fill="${C.ink}">
        Standardized UI States:   Empty (guidance CTA)   ·   Loading (skeleton cards)   ·   Error (inline BR-xx red banner / 403)
      </text>
    `
  },

  // 4. SLIDE 12: SEQUENCE DIAGRAM (Row-Locked 10% PIT Payout)
  {
    name: '12_sequence_payout.png',
    vw: 720, vh: 475,
    svg: `
      <rect width="720" height="475" fill="${C.bg}"/>
      ${[
        { x: 64, l1: 'KOL', l2: 'Web/Mobile' },
        { x: 205, l1: 'Payouts', l2: 'Service' },
        { x: 365, l1: 'WalletsService', l2: 'PostgreSQL' },
        { x: 525, l1: 'PayoutTax', l2: 'Service' },
        { x: 655, l1: 'System', l2: 'Manager' },
      ].map(p => `
        <rect x="${p.x - 56}" y="10" width="112" height="44" rx="8" fill="${C.card}" stroke="${C.accent}" stroke-width="1.6"/>
        <text x="${p.x}" y="29" text-anchor="middle" font-size="13" font-weight="700" fill="${C.ink}">${p.l1}</text>
        <text x="${p.x}" y="45" text-anchor="middle" font-size="12" fill="${C.muted}">${p.l2}</text>
        <line x1="${p.x}" y1="54" x2="${p.x}" y2="462" stroke="${C.border}" stroke-width="1.8" stroke-dasharray="5,4"/>
      `).join('')}

      <!-- 1. Withdraw -->
      <line x1="64" y1="84" x2="199" y2="84" stroke="${C.ink}" stroke-width="2" marker-end="url(#arrow)"/>
      <text x="131" y="77" text-anchor="middle" font-size="12.5" font-weight="700" fill="${C.ink}">createWithdrawal(200k)</text>

      <!-- 2. Row lock -->
      <line x1="205" y1="116" x2="359" y2="116" stroke="${C.accent}" stroke-width="2" marker-end="url(#arrow-accent)"/>
      <text x="282" y="108" text-anchor="middle" font-size="12.5" font-weight="700" fill="${C.accent}">BEGIN + SELECT FOR UPDATE</text>

      <!-- ALT Error 1 -->
      <rect x="26" y="132" width="380" height="66" rx="8" fill="${C.dangerBg}" stroke="${C.danger}" stroke-width="1.4" stroke-dasharray="5,3"/>
      <text x="38" y="150" font-size="12" font-weight="700" fill="${C.danger}">alt [amount &lt; 200k or &gt; availableBalance · BR-11]</text>
      <line x1="205" y1="176" x2="70" y2="176" stroke="${C.danger}" stroke-width="2" stroke-dasharray="5,3" marker-end="url(#arrow-danger)"/>
      <text x="138" y="170" text-anchor="middle" font-size="12" font-weight="700" fill="${C.danger}">ROLLBACK · 400 BadRequest</text>

      <!-- 3. Tax -->
      <line x1="205" y1="226" x2="519" y2="226" stroke="${C.ink}" stroke-width="2" marker-end="url(#arrow)"/>
      <text x="362" y="219" text-anchor="middle" font-size="12.5" font-weight="700" fill="${C.ink}">calculateTax(200k) → PIT 20k (10%), Net 180k</text>

      <!-- 4. Lock & Commit -->
      <line x1="205" y1="262" x2="359" y2="262" stroke="${C.accent}" stroke-width="2" marker-end="url(#arrow-accent)"/>
      <text x="282" y="255" text-anchor="middle" font-size="12.5" fill="${C.ink}">Lock balance · insert PENDING</text>

      <line x1="205" y1="292" x2="70" y2="292" stroke="${C.muted}" stroke-width="1.8" stroke-dasharray="4,3" marker-end="url(#arrow)"/>
      <text x="138" y="286" text-anchor="middle" font-size="12" fill="${C.muted}">201 Payout PENDING</text>

      <!-- 5. Admin / SystemManager approval -->
      <line x1="655" y1="336" x2="371" y2="336" stroke="${C.accent}" stroke-width="2.2" marker-end="url(#arrow-accent)"/>
      <text x="513" y="328" text-anchor="middle" font-size="12.5" font-weight="700" fill="${C.accent}">Approve + UNC proof (FOR UPDATE)</text>

      <rect x="282" y="348" width="215" height="32" rx="6" fill="${C.card}" stroke="${C.border}"/>
      <text x="390" y="369" text-anchor="middle" font-size="12" font-weight="700" fill="${C.ink}">APPROVED + finance_postings</text>

      <!-- ALT Error 2 -->
      <rect x="330" y="394" width="368" height="58" rx="8" fill="${C.dangerBg}" stroke="${C.danger}" stroke-width="1.4" stroke-dasharray="5,3"/>
      <text x="342" y="412" font-size="12" font-weight="700" fill="${C.danger}">alt [caller role ∉ {SYSTEM_MANAGER, SYSTEM_ADMIN}]</text>
      <line x1="365" y1="436" x2="649" y2="436" stroke="${C.danger}" stroke-width="2" stroke-dasharray="5,3" marker-end="url(#arrow-danger)"/>
      <text x="507" y="430" text-anchor="middle" font-size="12" font-weight="700" fill="${C.danger}">403 Forbidden (RolesGuard)</text>
    `
  },

  // 5. SLIDE 13: CLASS DESIGN (100% Real NestJS Services & Methods)
  {
    name: '13_class_design.png',
    vw: 1213, vh: 450,
    svg: `
      <rect width="1213" height="450" fill="${C.bg}"/>
      ${[
        // Row 1
        { x: 10, y: 12, w: 286, h: 196, name: 'KycService', br: 'BR-02', file: 'kyc.service.ts', methods: ['+ submitKyc()', '+ reviewKyc()', '+ reviewKolApplication()', '+ getPendingKycList()'] },
        { x: 312, y: 12, w: 286, h: 196, name: 'PricingService', br: 'BR-04', file: 'pricing.service.ts · pricing-policy.ts', methods: ['+ setFloor(variant, floor)', '+ create(promo)', '+ review(promo)', '+ reconcileDue()'] },
        { x: 614, y: 12, w: 286, h: 196, name: 'AffiliateDealsService', br: 'BR-05', file: 'affiliate-deals.service.ts', methods: ['+ createProposal()', '+ approveProposal(<=16% / >16%)', '+ respondToOffer()', '+ listExceptions()'] },
        { x: 916, y: 12, w: 286, h: 196, name: 'Coupons & Samples', br: 'BR-07 · BR-10', file: 'coupons.service.ts · samples.service.ts', methods: ['+ normalizeAndValidateCode()', '+ approveRequest(sample)', '+ shipRequest() / confirmReceived()', '+ getBlockedCollaborators()'] },
        // Row 2
        { x: 10, y: 236, w: 286, h: 202, name: 'OrdersService', br: 'BR-08', file: 'orders.service.ts · self-referral.ts', methods: ['+ authenticated checkout', '+ self-referral identity guard', '+ GHN waybill advisory lock', '+ status & delivery hooks'] },
        { x: 312, y: 236, w: 286, h: 202, name: 'CommissionCalculator', br: 'BR-05 · BR-06', file: 'commission-calculator.service.ts', methods: ['+ calculateOrderCommission()', '+ splitCommissionFunding()', '  (commission-policy.ts)', '  Stage1: 10%+Tier | Stage2: Diff'] },
        { x: 614, y: 236, w: 286, h: 202, name: 'ReturnService', br: 'BR-09', file: 'return.service.ts · return-state.machine.ts', methods: ['+ assessLiability()', '+ 1-to-1 Exchange (keep 100%)', '+ Refund Clawback (0₫)', '+ handleGhnWebhook()'] },
        { x: 916, y: 236, w: 286, h: 202, name: 'Payouts, Wallets & Tax', br: 'BR-11', file: 'payouts · wallets · payout-tax.service.ts', methods: ['+ PayoutsService.createWithdrawal()', '+ WalletsService (FOR UPDATE)', '+ PayoutTaxService.calculateTax()', '+ admin-payouts.controller.ts'] },
      ].map(c => `
        <rect x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" rx="12" fill="#FFFAF4" stroke="${C.border}" stroke-width="1.6"/>
        <rect x="${c.x}" y="${c.y}" width="${c.w}" height="46" rx="12" fill="${C.card}"/>
        <rect x="${c.x}" y="${c.y + 34}" width="${c.w}" height="12" fill="${C.card}"/>
        <line x1="${c.x}" y1="${c.y + 46}" x2="${c.x + c.w}" y2="${c.y + 46}" stroke="${C.border}" stroke-width="1.2"/>
        <text x="${c.x + 14}" y="${c.y + 29}" font-size="16" font-weight="700" fill="${C.ink}">${c.name}</text>
        <rect x="${c.x + c.w - 94}" y="${c.y + 11}" width="84" height="24" rx="6" fill="${C.accent}"/>
        <text x="${c.x + c.w - 52}" y="${c.y + 27}" text-anchor="middle" font-size="12" font-weight="700" fill="#FFFFFF">${c.br}</text>
        <text x="${c.x + 14}" y="${c.y + 68}" font-size="11.5" font-style="italic" fill="${C.muted}">${c.file}</text>
        ${c.methods.map((m, idx) => `<text x="${c.x + 14}" y="${c.y + 96 + idx * 24}" font-size="13.5" fill="${C.ink}">${m}</text>`).join('')}
      `).join('')}

      <!-- Subtle dependency arrows between rows -->
      <line x1="153" y1="208" x2="153" y2="232" stroke="${C.accent}" stroke-width="1.8" marker-end="url(#arrow-accent)"/>
      <line x1="757" y1="208" x2="455" y2="232" stroke="${C.accent}" stroke-width="1.8" marker-end="url(#arrow-accent)"/>
      <line x1="296" y1="336" x2="308" y2="336" stroke="${C.accent}" stroke-width="1.8" marker-end="url(#arrow-accent)"/>
      <line x1="598" y1="336" x2="610" y2="336" stroke="${C.accent}" stroke-width="1.8" marker-end="url(#arrow-accent)"/>
      <line x1="900" y1="336" x2="912" y2="336" stroke="${C.accent}" stroke-width="1.8" marker-end="url(#arrow-accent)"/>
    `
  },

  // 6. SLIDE 14: CONCEPTUAL ERD (Honest, Matches Real schema.prisma)
  {
    name: '14_conceptual_erd.png',
    vw: 760, vh: 475,
    svg: `
      <rect width="760" height="475" fill="${C.bg}"/>
      <!-- Helper boxes -->
      ${[
        { x: 18, y: 20, w: 150, h: 58, t: 'STORE', s: '4 in-house · category' },
        { x: 222, y: 20, w: 150, h: 58, t: 'PRODUCT', s: 'locked category' },
        { x: 430, y: 20, w: 175, h: 58, t: 'PRODUCT_VARIANT', s: 'SKU · floorPrice' },

        { x: 18, y: 154, w: 175, h: 64, t: 'EXCLUSIVE_DEAL', s: '≤16% / >16%–25% · KPI' },
        { x: 264, y: 154, w: 165, h: 64, t: 'USER (KOL)', s: 'eKYC · Tier · Social' },
        { x: 492, y: 154, w: 175, h: 64, t: 'ORDER_ITEM', s: 'qty · unitPrice · rate' },

        { x: 18, y: 294, w: 175, h: 64, t: 'COUPON / SAMPLE', s: '1 vanity/store · 14D SLA' },
        { x: 264, y: 294, w: 165, h: 64, t: 'COMMISSION', s: 'Stage 1 + Stage 2 snap' },
        { x: 492, y: 294, w: 175, h: 64, t: 'ORDER', s: 'customerId · GHN · 14D' },

        { x: 264, y: 400, w: 165, h: 58, t: 'WALLET & PAYOUT', s: '4 buckets · 10% PIT' },
        { x: 492, y: 400, w: 175, h: 58, t: 'USER (Customer)', s: 'authenticated buyer' },
      ].map(b => `
        <rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="10" fill="${C.card}" stroke="${C.accent}" stroke-width="1.8"/>
        <text x="${b.x + b.w/2}" y="${b.y + 25}" text-anchor="middle" font-size="14" font-weight="700" fill="${C.ink}">${b.t}</text>
        <text x="${b.x + b.w/2}" y="${b.y + 45}" text-anchor="middle" font-size="12" fill="${C.muted}">${b.s}</text>
      `).join('')}

      <!-- Relationships with cardinality -->
      <!-- Store -> Product -> Variant -->
      <line x1="168" y1="49" x2="216" y2="49" stroke="${C.muted}" stroke-width="2" marker-end="url(#arrow)"/>
      <text x="192" y="42" text-anchor="middle" font-size="11.5" font-weight="700" fill="${C.muted}">1:N</text>

      <line x1="372" y1="49" x2="424" y2="49" stroke="${C.muted}" stroke-width="2" marker-end="url(#arrow)"/>
      <text x="398" y="42" text-anchor="middle" font-size="11.5" font-weight="700" fill="${C.muted}">1:N</text>

      <!-- Variant -> OrderItem -->
      <line x1="550" y1="78" x2="550" y2="148" stroke="${C.muted}" stroke-width="2" marker-end="url(#arrow)"/>
      <text x="582" y="116" text-anchor="middle" font-size="11.5" font-weight="700" fill="${C.muted}">0..1:N</text>

      <!-- Order -> OrderItem -->
      <line x1="580" y1="294" x2="580" y2="224" stroke="${C.muted}" stroke-width="2" marker-end="url(#arrow)"/>
      <text x="602" y="262" text-anchor="middle" font-size="11.5" font-weight="700" fill="${C.muted}">1:N</text>

      <!-- Customer -> Order -->
      <line x1="580" y1="400" x2="580" y2="364" stroke="${C.accent}" stroke-width="2" marker-end="url(#arrow-accent)"/>
      <text x="612" y="386" text-anchor="middle" font-size="11.5" font-weight="700" fill="${C.accent}">0..1:N</text>

      <!-- Store -> Deal <-> KOL -->
      <line x1="93" y1="78" x2="93" y2="148" stroke="${C.muted}" stroke-width="2" marker-end="url(#arrow)"/>
      <text x="110" y="116" font-size="11.5" font-weight="700" fill="${C.muted}">1:N</text>

      <line x1="264" y1="186" x2="199" y2="186" stroke="${C.muted}" stroke-width="2" marker-end="url(#arrow)"/>
      <text x="232" y="178" text-anchor="middle" font-size="11.5" font-weight="700" fill="${C.muted}">1:N</text>

      <!-- Deal -> Coupon/Sample -->
      <line x1="105" y1="218" x2="105" y2="288" stroke="${C.muted}" stroke-width="1.8" marker-end="url(#arrow)"/>
      <text x="122" y="256" font-size="11.5" fill="${C.muted}">1:N</text>

      <!-- Order -> Commission -->
      <line x1="492" y1="326" x2="435" y2="326" stroke="${C.accent}" stroke-width="2.2" marker-end="url(#arrow-accent)"/>
      <text x="463" y="318" text-anchor="middle" font-size="11.5" font-weight="700" fill="${C.accent}">1:0..1</text>

      <!-- KOL -> Commission -->
      <line x1="346" y1="218" x2="346" y2="288" stroke="${C.accent}" stroke-width="2" marker-end="url(#arrow-accent)"/>
      <text x="364" y="256" font-size="11.5" font-weight="700" fill="${C.accent}">1:N</text>

      <!-- Deal -> Commission (dealProposalId) -->
      <path d="M 193 206 L 246 206 L 246 314 L 258 314" fill="none" stroke="${C.accent}" stroke-width="1.8" stroke-dasharray="4,3" marker-end="url(#arrow-accent)"/>
      <text x="206" y="274" font-size="11" font-weight="700" fill="${C.accent}">dealId</text>

      <!-- Commission -> Wallet & Payout -->
      <line x1="346" y1="358" x2="346" y2="394" stroke="${C.accent}" stroke-width="2" marker-end="url(#arrow-accent)"/>
      <text x="364" y="382" font-size="11.5" font-weight="700" fill="${C.accent}">N:1</text>
    `
  }
];

for (const d of diagrams) {
  const scale = 2;
  const w = d.vw * scale;
  const h = d.vh * scale;
  const html = `<!DOCTYPE html>
<html><head><meta charset="UTF-8"><style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${w}px; height: ${h}px; overflow: hidden; background: #FFFFFF; }
  svg { width: ${w}px; height: ${h}px; display: block; }
</style></head>
<body>
  <svg viewBox="0 0 ${d.vw} ${d.vh}" xmlns="http://www.w3.org/2000/svg">
    ${commonDefs}
    ${d.svg}
  </svg>
</body></html>`;
  const tmpHtml = path.join(__dirname, `_tmp_${d.name}.html`);
  const outPng = path.join(__dirname, d.name);
  fs.writeFileSync(tmpHtml, html, 'utf8');
  const cmd = `"${chromePath}" --headless=new --disable-gpu --hide-scrollbars --window-size=${w},${h} --screenshot="${outPng}" "file:///${tmpHtml.replace(/\\/g, '/')}"`;
  execSync(cmd, { stdio: 'pipe' });
  fs.unlinkSync(tmpHtml);
  console.log(`Rendered ${d.name} (${w}x${h})`);
}
console.log('All 6 diagrams rendered successfully.');
