# ML Roadmap (planned — not yet built)

Status: **deferred**. The platform ships deterministic baselines today
(moving-average forecast, linear priority score). This document records the
agreed future plan so the integration points are not re-litigated later.

## Model decision (final)

**XGBoost (gradient-boosted trees) is the chosen model family for both ML
features.** One stack, two heads: a regression head for demand forecasting and
a `rank:pairwise` head for donor re-ranking. Rationale: best accuracy on small
tabular data, CPU training in seconds inside the nightly scheduler, native
categorical features, built-in pairwise ranking, SHAP explanations, ONNX
export for Node inference. LightGBM is the pre-approved swap-in (same
interface) if training time ever matters. SARIMA/Prophet and logistic
regression remain comparators/sanity checks only; deep nets are explicitly
rejected for our data scale.

## Principle: rules stay, ML re-ranks

- Hard safety filters are **never** replaced by ML:
  - Donor selection: exact blood group, 90-day deferral, availability toggle,
    radius ring (`bloodRequestController.js` SQL).
  - Forecast: nothing safety-critical — it informs stock planning only.
- ML only produces a **score** that reorders an already-filtered list.
- Every model has a **deterministic fallback** (the current baseline serves
  instantly if a model is missing, stale, or unloaded — same contract as the
  `ml_ready` flag in `/api/analytics/forecast`).
- Every score is **explainable** (linear weights or SHAP top-factors) and
  persisted next to `donor_matches.priority_score` for audit.
- **Deployment bar:** a model goes live only after beating its baseline on
  held-out data (shadow mode first: log both scores, act on the baseline).

## 1. Demand forecasting

| Now | Future |
|---|---|
| 4-week moving average + trend (`analyticsController.forecast`) | **XGBoost / LightGBM** on lag features (t-1…t-4), rolling stats, calendar/festival flags, camp schedules, inventory draw-down; **SARIMA/Prophet** as statistical comparator |

Pipeline: nightly scheduler job (reuses `schedulerService` + Redis lock) →
train on `blood_requests` history → write predictions to a `forecasts` table →
controller serves table-first, falls back to the moving average.
Success metric: MAE/MAPE on held-out weeks, per city per blood group.

## 2. Donor-selection re-ranking

| Phase | Model | Target |
|---|---|---|
| 1 (first, ~3–6 months of data) | Logistic regression | `responded` / `accepted` per match |
| 2 (main pick) | **XGBoost/LightGBM pairwise ranker (LambdaMART-style)** | response & acceptance, compared within the same request |
| 3 (optional) | Bandit send-time/channel optimizer; no-show risk model; survival model for time-to-response | notification timing, over-selection, urgency windows |

Features (all already logged): distance_km, blood group, deferral days,
lifetime donations, historical response rate + latency (`donor_matches` →
responses), no-show count, hour/day of request, urgency.

## 3. Guardrails

- Exclude religion/caste (or proxy) features; monitor per-group outcome parity.
- Data volume gates: Phase 1 needs ≥ ~1,000 completed request→response events
  before any training attempt.
- Multi-instance note: training runs single-node; predictions are served from
  the table/Redis like any other cached read.

## ABDM Gateway (adjacent future work, not ML)

`services/abdmService.js` (planned): Gateway session token → HFR facility
lookup → auto-match name/status=Approved against the submitted
`abdm_facility_id` → `verified_via: ABDM_HFR` without manual admin search.
Manual verification flow (current) remains the fallback.
