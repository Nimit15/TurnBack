# TurnBack — Technical Specification

> **Event:** Winter Hacks 2026 (WeMakeDevs × AWS Builder Center)  
> **Deadline:** Sunday, December 20, 2026 at 11:59 PM IST  
> **Primary Runtime:** Node.js >= 22 (TypeScript monorepo), AWS `ap-south-1` (Mumbai)

---

## 1. Product Overview

**TurnBack** is an elevation-aware Himalayan winter pass, black-ice risk, and safe return-window planner for self-drive travelers in India (`2WD_HATCH`, `2WD_SUV`, `AWD_4X4`, optional `snowChains`). Instead of generic valley-level weather forecasts, TurnBack evaluates checkpoint-level elevation weather along 5 real Himalayan mountain corridors and delivers one unmistakable **Safe Turn-Back Time (IST)**.

---

## 2. Covered Mountain Corridors (5 Corridors, 22 Checkpoints)

1. **Manali – Atal Tunnel – Sissu** (Himachal Pradesh) — e.g., Manali (2050m), Solang (2560m), Atal Tunnel South Portal (3060m), Sissu (3120m)
2. **Shimla – Kufri – Narkanda** (Himachal Pradesh)
3. **Joshimath – Auli** (Uttarakhand)
4. **Mussoorie – Dhanaulti** (Uttarakhand)
5. **Gangtok – Tsomgo** (Sikkim)

_(Exact coordinates, elevations, and checkpoint metadata for all 22 checkpoints will be locked in `packages/contracts` in Step 1.)_

---

## 3. Architecture & Workspace Layout

```text
TurnBack/
├── packages/
│   ├── contracts/   # Shared Zod schemas, corridor definitions, API DTOs
│   ├── core/        # Pure deterministic black-ice risk, staleness decay, IST turn-back engine
│   └── advisor/     # Strands TS agent + fail-closed Cedar policy guard + Bedrock Nova Lite
├── apps/
│   ├── api/         # AWS Lambda (ARM64 Node 22) handlers + AWS CDK stack (ap-south-1)
│   └── web/         # Next.js App Router alpine-utility UI + Offline Pocket Card generator
├── scripts/         # Live API smoke checks & verification utilities
└── docs/            # SPEC.md, STATUS.md, DECISIONS.md
```

### Compiler & Tooling Contract

- **TypeScript:** `tsconfig.base.json` with `strict: true`, `noUncheckedIndexedAccess: true`, `exactOptionalPropertyTypes: false`, `moduleResolution: "bundler"` (consistent across workspaces, Vitest, esbuild, and Next.js).
- **Quality Gates:** ESLint (no empty `catch`, no `any`, no unused vars), Prettier, Vitest, and root `npm run verify`.

---

## 4. P0 MVP Scope

1. **Scheduled Open-Meteo Ingestion (`ap-south-1`):**
   - `EventBridge` (30-min cadence) → `Lambda` (ARM64, Node 22) → `DynamoDB` single-table (`TurnBackTable`) with TTL cache.
   - Elevation-downscaled `/v1/forecast` queries (`temperature_2m`, `dew_point_2m`, `soil_temperature_0cm`, `snowfall`, `snow_depth`, `precipitation`, `freezing_level_height`, `visibility`, `wind_speed_10m`, `is_day`, `timezone=Asia/Kolkata`).
   - Zero `ReservedConcurrentExecutions` and zero `ProvisionedConcurrency`.

2. **Pure Deterministic Risk & Turn-Back Engine (`packages/core`):**
   - Zero network, AWS, or LLM imports.
   - **Black-Ice Risk Score (`0–100`):** Driven by air/soil temperature near/below freezing, dew-point spread/moisture, freezing-level height relative to checkpoint elevation, snowfall/precipitation, visibility, wind, and night/day refreeze (`is_day`).
   - **Vehicle Matrix:** `2WD_HATCH | 2WD_SUV | AWD_4X4` + `snowChains` with strict monotonic risk guarantees.
   - **Turn-Back Clock (IST):** Exact safe return cutoff in `Asia/Kolkata` before critical black-ice/snow closure windows.
   - **Crowdsourced Report Staleness Decay:** Time-decayed weighting for checkpoint reports; `"ROAD_OPEN"` can **never** downgrade severe meteorological risk.

3. **Crowdsourced Checkpoint Reports (`POST /reports`):**
   - Idempotent writes enforced via DynamoDB `ConditionExpression`.
   - Rate-limited to 5 reports/hour per client/corridor.

4. **Fail-Closed Strands + Cedar Advisor (`packages/advisor`):**
   - `@strands-agents/sdk` (`./models/bedrock`, `./vended-interventions/cedar`) + `@cedar-policy/cedar-wasm`.
   - Enforces `policies/turnback.cedar` over advisor tools/recommendations.
   - Uses `BEDROCK_MODEL_ID=apac.amazon.nova-lite-v1:0` in `ap-south-1`.
   - Explicit `503 advisor_unavailable` when Cedar blocks or Bedrock is unavailable (never silent fallback).

5. **Alpine-Utility Next.js UI (`apps/web`):**
   - Dark/slate theme (`#0B1117`, `#131B24`), tabular numerals, semantic Emerald/Amber/Orange/Crimson badges.
   - Custom responsive SVG **Mountain Elevation & Freezing-Level Scrubber** (no Mapbox/Leaflet/WebGL).
   - **1-Click Demo Mode Bar:** `Live Now`, `Dec 6 Atal Tunnel Replay` (explicitly badged `HISTORICAL REPLAY`), `Barrier + Idempotency Test`.
   - Mandatory Open-Meteo `CC BY 4.0` attribution and safety disclaimer footer.

---

## 5. P1 Scope

1. **1-Click Offline Dead-Zone Pocket Card:** Standalone zero-dependency downloadable/printable HTML card + `localStorage` offline snapshot cache.
2. **Hindi / English Toggle:** Instant bilingual toggle on Verdict & Pocket Card.
3. **Advisor Quick-Prompt Chips:** Pre-seeded winter-driving context chips for fast advisor queries.

---

## 6. Explicitly Excluded

- Cognito / login walls or user accounts
- Mapbox / Leaflet / 3D WebGL maps
- Step Functions / SQS / DLQ / RDS
- Social media scraping
