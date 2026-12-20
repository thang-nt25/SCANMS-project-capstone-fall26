# KOL matching V2

This implementation follows `ai_kol_matching_specification.md`, with the following explicit implementation choices. It only reads business data and does not change commission, wallet, order, return, or sample records.

## Pipeline

- Eligible cohort: active, undeleted, eKYC-verified collaborators. Product ownership/assignment and product eligibility are checked before returning cached results.
- Read a 365-day window of delivered/completed/returned attributed orders, valid unique clicks, sample deadlines, tiers and observed invalid-traffic signals. Queries are batched. Line referral attribution takes priority over basket attribution.
- Completed refunds, succeeded return refunds and returned orders are excluded from clean revenue/orders. An order with any completed refund is conservatively excluded in full; exchanges without a refund remain eligible.
- Revenue category affinity decays exponentially with a 45-day half-life. Smooth with five cohort-average units. Embedding uses product title/category/description and safe profile text/specialties/channel descriptions plus up to 30 sold product titles. A separate comparison uses up to ten completed sample video titles and approved captions, blended at 30/40/50% for one/two/three or more texts when available.
- Conversion: empirical cohort prior smoothed by a 3% / 50-click baseline; Beta-Binomial posterior. A Wilson 95% lower bound using the adjusted proportion and observed trial count adds sample-size conservatism before the exponential score mapping. This deliberately prevents 1/2 lucky conversions from outranking 100/1500. These are model assumptions, not learned parameters or sales probabilities.
- Price: Gaussian log-ratio, sigma 0.7; missing history is explicitly neutral at 50 with a warning.
- Social reach uses linear interpolation through (followers, points) at (0,0), (1000,10), (5000,30), (10000,40), (50000,60), (110000,80), (150000,90), (200000,100), capped at 100. Cold-start creators use reach alone. Others use 60% reach and 40% tier percentile ordered by revenue threshold. Followers are self-declared and have no independent verification.
- Trust: `(1 - refunded-order-rate) * (1 - observed-risk-penalty) * sample-SLA`. Invalid traffic is a bounded observed signal, **not a calibrated fraud probability**. SLA uses stored deadline/submission dates; incomplete samples not yet due are excluded, and no eligible samples are marked as missing evidence. SLA has a 0.5 floor as specified.
- Five-axis TOPSIS uses `ml-matrix`. Append 0 and 100 reference rows to handle singleton/equal cohorts. Rank on the complete eligible cohort before search, tier, price, mode, limit or single-creator selection. Final score is round(50% TOPSIS + 50% absolute weighted axes). Trust is weighted once. The legacy multiplier is 1. Adding/removing an eligible creator can still affect TOPSIS normalization; display filtering does not.
- Contributions are `axis * weight`, **not additive explanations of the nonlinear final score**. API/UI explicitly distinguish these from TOPSIS. Confidence labels describe evidence volume, not statistical accuracy.

## API and degradation

`GET /api/ai/recommend-kols[/:productId]` accepts `campaignGoal` and `weights` as a JSON query parameter containing `semantic`, `conversion`, `priceFit`, `social`, `trust`, each in 0–1 and totaling 1. Unknown, incomplete, nonfinite or invalid vectors are rejected. Preset vectors are BALANCED 30/20/20/10/20, CONVERSION 20/40/20/10/10, AWARENESS 40/10/10/30/10 and COLD_START 50/10/10/20/10. Cold-start cohort membership and campaign goal are separate concepts.

Cache version V15 includes caller, target and all settings. No-target browsing uses neutral category/price and explicitly returns `NO_TARGET`. Unavailable embeddings return `PROFILE_LEXICAL_FALLBACK`, with a visible warning. Successful inference returns `MULTILINGUAL_SENTENCE_EMBEDDING`. No silent claim of semantic inference is made. `npm run semantic:prepare` prepares and smoke-tests the public model; it does not access business data.

## Sources and limits

- [ml-matrix](https://github.com/mljs/matrix), matrix computation with bundled types.
- [Multilingual MiniLM model](https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2), local Transformers.js feature extraction, pinned model revision.
- [Tsai et al., Selecting Bloggers for Hotels](https://www.mdpi.com/2227-7390/9/13/1555), a methodological reference for multi-criteria creator selection, **not validation of SCANMS presets or weights**. This implementation does not perform AHP pairwise elicitation.
- [Evan Miller, Wilson ranking](https://www.evanmiller.org/how-not-to-sort-by-average-rating.html), small-sample uncertainty reference.
- [Modash AI discovery](https://help.modash.io/en/articles/13714842-how-to-use-ai-search-to-find-creators) and [Sapo saved filters](https://help.sapo.vn/), interaction references only. No external creator, audience-demographic or fake-follower data is fabricated.

Weights, decay, sigma, smoothing and blend parameters require future validation against held-out business outcomes. No online effectiveness or uplift claim is made.
