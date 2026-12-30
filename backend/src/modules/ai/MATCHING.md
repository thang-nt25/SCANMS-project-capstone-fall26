# CTV Matching Engine V14 (`WSM_UNIFIED_V14`)

Read-only, explainable 3-axis CTV matching pipeline aligned with production industry baselines (**Elasticsearch RRF**, **IMDb/Dirichlet Bayesian Smoothing**, **Beta-Binomial CR + Net GMV Percentile**, **Weber–Fechner Geometric Mean Price Fit**). Operational/risk signals surface strictly as non-punitive UI warnings instead of a synthetic trust score. Zero live external social-media APIs; channel verification runs through a manual 4-criteria identity verification rubric (`SYSTEM_MANAGER`).

## Pipeline & 3-Axis Model

- **Eligible cohort:** Active, undeleted, `VERIFIED` identity-checked `COLLABORATOR` accounts. Authorization and product assignment run before cache hits.
- **Unified 3-axis WSM (`usePureTopsis = false`):** All collaborators are evaluated under one continuous Weighted Sum Model without an artificial 5-order cliff or synthetic Trust axis (`trustAndReliabilityScore` = `0`, `tierAndSocialScore` = `0`). Follower counts and internal tiers serve as auxiliary business filters only.
- **Axis 1 — Ngành & Nội dung (`categoryScore`):**
  - Lexical **Okapi BM25** (`minisearch`) + multilingual **SBERT** (`Xenova/paraphrase-multilingual-MiniLM-L12-v2`) blended via **Reciprocal Rank Fusion** ($k = 60$, *Cormack, Clarke & Büttcher, SIGIR 2009*).
  - Approved sample video content is combined via Laplace evidence weighting $v / (v + 1)$.
  - Real category sales blend into profile score using **IMDb / Dirichlet Bayesian Smoothing** (*Zhai & Lafferty, SIGIR 2001*): $w = n_{\text{eff}} / (n_{\text{eff}} + m_0)$, where $n_{\text{eff}}$ is time-decayed clean orders and $m_0$ is the cohort median effective orders (no hardcoded `0.65` cap or cross-category `benchmark`). Category sales combine focus share and cohort scale score of category revenue.
- **Axis 2 — Hiệu suất Bán hàng (`conversionRateScore` = 50% CR + 50% Net GMV):**
  - **Conversion Rate:** Exact conjugate **Beta-Binomial 95% lower credible bound** (`betaQuantile(0.05)`). Cohort prior $(p_0, M)$ uses pooled empirical CR and Rule of $1/p_0$ when $\ge 30$ interactions exist, falling back to Laplace $\text{Beta}(1, 1)$ when sparse (`0` orders = `0.0`). Scale $S = \text{median}(r_{\text{low}}) / \ln 2$ calibrates the median CTV to `50.0`.
  - **Net GMV Scale:** Saturated cohort scale score `100 * R / (R + MedianGMV) * (n_eff / (n_eff + 1))` using time-decayed clean Net GMV `R` and Laplace order confidence `n_eff / (n_eff + 1)`.
- **Axis 3 — Khớp Tầm giá (`priceFitScore`):**
  - Symmetric **Weber–Fechner** Gaussian on $\ln(P_{\text{target}} / P_{\text{geo}})$ (*Monroe, 1973*), where $P_{\text{geo}}$ is the quantity-weighted **Geometric Mean** price of the CTV's clean orders, and $\sigma$ is derived from category order log-prices after **Tukey IQR** outlier filtering (`[0.15, 2.0]`). Missing price history scores `0.0`.
- **Operational & Risk Warnings (Non-Scored):**
  - Refunded orders, late 14-day sample videos, failed **Exclusive Deal KPIs** (chỉ tiêu thỏa thuận độc quyền), active cooldown/sample blocks, verification rubric flags, and `AiFraudService.matchingRiskSignals` invalid traffic (`isValid: true, isUnique: true` already filters invalid clicks out of CR, while refunded orders are already excluded from clean Net GMV) surface as explicit `Cảnh báo:` strings in `evidence.warnings` rather than computing or subtracting a synthetic Trust score.
- **Labels & Weights:**
  - `matchLevel` uses **Cohort Percentile** ($\ge P_{75}$ = `Rất phù hợp`, $\ge P_{45}$ = `Phù hợp`, else `Cần cân nhắc`, guarded against fraud/low absolute scores, without any 5-order cliff).
  - When no product or category is selected (`NO_TARGET`), weights re-normalize cleanly onto **Hiệu suất bán** (`100%`, `0%` Ngành, `0%` Khớp giá).

## Caching & API

- Cache key version: `WSM_UNIFIED_V14`.
- `GET /api/ai/recommend-kols[/:productId]`: supports `campaignGoal` (`BALANCED [40,45,15,0,0]`, `CONVERSION [25,60,15,0,0]`, `AWARENESS [60,25,15,0,0]`, `COLD_START [100,0,0,0,0]`) and custom `weights`.
- `GET/POST /api/ai/matching-config`: versioned policy management for `SYSTEM_ADMIN` and store presets for `SHOP_MANAGER`.
