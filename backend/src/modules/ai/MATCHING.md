# KOL Matching Engine V3 (`TOPSIS_BETA_V3`)

This implementation upgrades the previous `TOPSIS_EB_V2` pipeline while remaining 100% read-only on business records (it does not mutate commissions, wallets, orders, returns, or samples). It uses **zero live external social-media APIs**; channel verification runs strictly through a **manual 4-criteria eKYC Rubric (Maker-Checker)** reviewed by `SYSTEM_MANAGER`.

## Pipeline

- **Eligible cohort:** Active, undeleted, eKYC-verified `COLLABORATOR` accounts. Product ownership/assignment and eligibility are checked before returning cached results.
- **Data window:** 365-day window of delivered/completed/returned attributed orders, valid unique clicks, sample deadlines, tiers, `AiFraudService` invalid-traffic signals, and `CollaboratorProfile` governance flags (`sampleRequestsBlockedAt`, `dealCooldownUntil`, `dealViolationCount`).
- **Dual-track separation:**
  - `COLD_START` (`orders < minOrdersForPerformance`, default `5`): scored on **3 axes** (`categoryScore`, `tierAndSocialScore`, `trustAndReliabilityScore`). Conversion, price fit, and revenue-derived tier are `0%` weight.
  - `PERFORMANCE` (`orders >= minOrdersForPerformance`): scored on **5 axes** using empirical sales history.
- **Category & content matching (Hybrid Search):** Combines **Okapi BM25** (`minisearch`) and local multilingual **SBERT** (`@huggingface/transformers`, `Xenova/paraphrase-multilingual-MiniLM-L12-v2`) via **Reciprocal Rank Fusion** (*Cormack, Clarke & Büttcher, SIGIR 2009*), blended with specialty match and approved sample video texts. For `PERFORMANCE` creators, time-decayed clean revenue in the target category is capped at `industryWeightCap` (default **`0.65`**, up from `0.30`).
- **Conversion Rate (Beta-Binomial, no double-shrinkage):** Uses `@stdlib/stats-base-dists-beta-quantile` to compute the **5th percentile (95% lower credible bound)** of the exact conjugate posterior `Beta(alpha0 + k, beta0 + n - k)`, where `(alpha0, beta0)` come from the cohort prior rate.
- **Price Fit:** Slightly asymmetric log-ratio Gaussian (`sigma` configurable via `priceSigma`; down-selling is penalized slightly less than up-selling). Missing sales history is neutral `50/100`.
- **Social Reach:** Classifies international standard tiers (`NANO`, `MICRO`, `MID`, `MACRO`, `MEGA`) and normalizes each creator's primary channel via **`quantileRank` (`simple-statistics`) on `log10(followers + 1)` within the same platform cohort**, plus a `+5` bonus when the creator has `>= 2` channels under `EKYC_VERIFIED`. Performance creators blend `80%` reach + `20%` internal tier percentile.
- **Manual eKYC 4-Criteria Rubric (`channel-rubric.policy.ts`):** Simulates HypeAuditor AQS pillars via Human-in-the-Loop during `SYSTEM_MANAGER` eKYC approval (`ownerAndFollowerMatched`, `growthClean`, `engagementTier`, optional `avgViews`), stored inside `collaborator_profiles.social_links_json.channelRubric` (zero DB migration).
- **Trust & Reliability (`smoothedTrustScore`):** Cold-start creators with zero orders and zero samples receive a neutral **`78/100`** (never `100/100`). Proven creators use Beta-smoothed clean-order rate × sample SLA × fraud factor + Rubric delta (`+5/+2/-5/-15`) − governance penalties (`sampleRequestsBlockedAt`: `-15`, active `dealCooldownUntil`: `-20`, `dealViolationCount`: `-5` each up to `-20`).
- **Ranking (`ml-matrix`):** Uses **pure TOPSIS** (*Hwang & Yoon, 1981*) by default (`usePureTopsis: true`) with `0/100` absolute reference anchors. Linear weighted contributions are returned separately for interpretability. Optional **Shannon Entropy objective weighting** (*Chen, 2020, MDPI Entropy, DOI `10.3390/e22020259`*) can be toggled via `useEntropyWeights`.
- **Configuration (`matching-config.service.ts`):** All preset weights, formula parameters (`FormulaParams`), and optional per-store overrides (`byStore`) are stored as versioned JSONB in `matching_config_versions` with `AuditLog` tracking.

## Caching & API

- Cache key bumped to `ai:recommend:kols:v16:...`.
- `GET /api/ai/recommend-kols[/:productId]` accepts `campaignGoal` and dynamic `weights` (JSON summing to `1`) from `SHOP_MANAGER` sliders.
- `GET/POST /api/ai/matching-config` manages global presets, `formula` parameters, and optional `byStore` overrides for `SYSTEM_ADMIN`.
- `PATCH /api/kyc/admin/kol/:id/review` accepts optional `channelRubric` during `SYSTEM_MANAGER` eKYC review.

## Honest Limits

- Follower counts are self-declared and verified manually by `SYSTEM_MANAGER` screenshots rather than live OAuth/third-party APIs (due to capstone scope and no commercial HypeAuditor/Modash subscription).
- Default formula priors (`halfLifeDays: 45`, `priorClicks: 50`, `conversionScale: 0.08`, `priceSigma: 0.7`, `industryWeightCap: 0.65`, `coldStartNeutralTrust: 78`) are defensible domain starting points that can be tuned per store without code changes; they are not yet trained via online A/B testing on large-scale production traffic.
