# TurnBack

**TurnBack** is an elevation-aware Himalayan winter pass black-ice risk engine and **Safe Turn-Back Clock** planner for self-drive travelers (`2WD Hatchback/Sedan`, `2WD SUV`, `4×4 / AWD`, and optional snow chains). Instead of valley-floor weather summaries, it scores checkpoint-by-checkpoint meteorological risk across 5 Indian Himalayan corridors (22 checkpoints) and enforces safety guardrails with **AWS Strands Agents SDK** and **AWS Cedar**.

- **Live Demo:** Pending Step 7 Vercel URL — updated immediately after deploy
- **Demo Video:** Pending Step 7 YouTube URL
- **Architecture Deep Dive:** [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- **Deployment Guide:** [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)

![TurnBack Desktop — 3D Himalayan pass terrain, 0°C freezing plane, Heatmap Scrubber, and live AWS Cedar FORBID and PERMIT cards](docs/screenshots/turnback-desktop.png)

<details>
<summary>Mobile viewport preview (390×844)</summary>

![TurnBack Mobile — Responsive 390×844 layout with Safe Turn-Back Clock and 3D corridor stage](docs/screenshots/turnback-mobile.png)

</details>

---

## Why TurnBack Exists

On December 6–8, 2026, roughly **800–1,000 vehicles** were stranded for up to **36 hours** along the Manali–Atal Tunnel–Sissu axis in sub-zero conditions and mobile dead zones (`Dhundi`, `Atal Tunnel South Portal`, `Sissu`) after afternoon meltwater refroze into black ice.

Standard navigation apps and valley-town weather apps fail mountain drivers in two ways:

1. **Elevation blindness:** Base-town temperatures in Manali (`2,050 m`) can read above freezing while Atal Tunnel South Portal (`3,060 m`) and Sissu (`3,120 m`) sit below the `0°C` freezing level with sub-zero road-surface temperatures (`soil_temperature_0cm <= 0°C`).
2. **Static clear-road ETAs:** Maps estimate ascent time without computing whether a driver can still descend safely before afternoon freeze or police closure.

TurnBack answers one concrete operational question: **What is the latest time (IST) you can stay up-valley and still descend safely for your vehicle class?**

---

## Core Capabilities

- **Elevation-Downscaled Black-Ice & Hard-Freeze Physics (`@turnback/core`):** Evaluates 5 Himalayan corridors (**22 checkpoints**) using Open-Meteo `/v1/forecast` elevation-specific hourly series (`temperature_2m`, `dew_point_2m`, `soil_temperature_0cm`, `snowfall`, `snow_depth`, `precipitation`, `freezing_level_height`, `visibility`, `wind_speed_10m`, `is_day` in `Asia/Kolkata`). Distinguishes `MELT_REFREEZE_BLACK_ICE`, `HARD_SNOWPACK_ICE`, and a capped `DRY` cold control (`riskScore <= 22`).
- **Vehicle-Gated Safe Turn-Back Clock & Safe Alternative:** Maps hourly risk (`0–100`) monotonically across `2WD_HATCH`, `2WD_SUV`, `AWD_4X4`, and `snowChains`, applies a `1.4×` alpine descent buffer floored to 15-minute IST intervals, and identifies the highest lower-elevation checkpoint remaining `GO` or `CAUTION` for at least 2 consecutive hours from departure.
- **Interactive 3D Pass Terrain & Heatmap Scrubber (`apps/web`):** Renders a procedural `Three.js` corridor mesh with a live `0°C` freezing-level plane, pulsing Turn-Back Halo beacon, snowcap vertex contrast, 3 camera presets (`Overview`, `Freeze Line`, `Summit`), a 17-segment (`06:00–22:00 IST`) verdict scrubber, and automatic fallback to an interactive 2D SVG elevation profile when WebGL is unavailable.
- **Staleness-Decayed Field Reports & Safe Invariants:** Weights crowdsourced checkpoint reports by age (`FRESH < 2h = 1.0`, `AGING 2–6h = 0.5`, `STALE > 6h = 0.0`), enforces a hard invariant that `ROAD_OPEN` never downgrades severe meteorological risk, and protects writes with `Idempotency-Key` deduplication and a 5 reports/hour per-corridor rate limit.
- **Offline Dead-Zone Pocket Card, Bilingual UI & Shareable Trip URLs:** Exports a standalone, print-ready (`@media print`) zero-dependency HTML Pocket Card with `localStorage` fallback for no-signal stretches, provides an `EN | हिंदी` toggle, and syncs trip state via URL query parameters (`?corridor=...&mode=...&vehicle=...&chains=...&depart=...`).

### Covered Corridors (5 Corridors, 22 Checkpoints)

| Corridor ID           | Route                            | State            | Checkpoints | Elevation Range     |
| --------------------- | -------------------------------- | ---------------- | ----------- | ------------------- |
| `manali-sissu`        | Manali – Atal Tunnel – Sissu     | Himachal Pradesh | 5           | `2,050 m – 3,120 m` |
| `shimla-narkanda`     | Shimla – Kufri – Narkanda        | Himachal Pradesh | 5           | `2,205 m – 2,708 m` |
| `joshimath-auli`      | Pipalkoti – Joshimath – Auli     | Uttarakhand      | 4           | `1,260 m – 2,650 m` |
| `mussoorie-dhanaulti` | Dehradun – Mussoorie – Dhanaulti | Uttarakhand      | 4           | `640 m – 2,286 m`   |
| `gangtok-tsomgo`      | Gangtok – Tsomgo Lake            | Sikkim           | 4           | `1,650 m – 3,753 m` |

---

## Where AWS Fits

TurnBack uses a dual-layer AWS architecture: an active open-source runtime that works with zero AWS account credentials, paired with a deploy-ready AWS CDK v2 infrastructure stack.

### 1. Active Runtime (AWS Open-Source Track — Zero AWS Account Required)

- **AWS Strands Agents SDK (`@strands-agents/sdk` v1.29.0):** Orchestrates the driver Q&A advisor (`packages/advisor/src/turnbackAdvisor.ts`) with provider-agnostic model routing (`GoogleModel` via `GEMINI_API_KEY` or `OpenAIModel` via `OPENAI_API_KEY` / optional `OPENAI_BASE_URL`).
- **AWS Cedar (`@cedar-policy/cedar-wasm` v4.16.0):** Enforces `policies/turnback.cedar` fail-closed inside a Strands `BeforeToolCallEvent` hook (`packages/advisor/src/cedarGate.ts`) and audits both `recommend_crossing` and `recommend_safe_alternative` actions.
- **Why `BeforeToolCallEvent` over the vended `CedarAuthorization` helper:** Strands' vended `CedarAuthorization` helper hardcodes `resource: { type: 'Resource', id: 'agent' }` with `entities: []` and forwards arguments only inside `context.input`. Evaluating `@cedar-policy/cedar-wasm/nodejs` directly in `BeforeToolCallEvent` lets TurnBack pass typed `Vehicle` and `CorridorVerdict` entities (`principal.vehicle`, `resource.verdict`, `resource.alternativeVerdict`) and split policies via `policySetTextToParts` so exact `@id(...)` rule IDs appear in every Cedar audit trace.
- **Non-silent operation:** When no LLM key is configured, `POST /api/corridors/:id/advise` still evaluates real Cedar policies and returns `HTTP 200` with `advisorMode: "CEDAR_POLICY_ONLY"` and an explicit notice banner. If a configured LLM errors, times out (`> 10s`), or violates `validateAdvisorOutput`, the endpoint fails closed with `HTTP 503 advisor_unavailable`.

Exact policy rules in [`policies/turnback.cedar`](policies/turnback.cedar):

```cedar
@id("forbid-do-not-cross")
forbid (
  principal,
  action == Action::"recommend_crossing",
  resource
) when {
  resource.verdict == "DO_NOT_CROSS"
};

@id("forbid-2wd-on-4x4-pass")
forbid (
  principal,
  action == Action::"recommend_crossing",
  resource
) when {
  resource.verdict == "4X4_ONLY" &&
  principal.vehicle != "AWD_4X4"
};

@id("permit-safe-crossing")
permit (
  principal,
  action == Action::"recommend_crossing",
  resource
) when {
  resource.verdict == "GO" ||
  resource.verdict == "CAUTION" ||
  (resource.verdict == "4X4_ONLY" && principal.vehicle == "AWD_4X4")
};

@id("permit-safe-alternative")
permit (
  principal,
  action == Action::"recommend_safe_alternative",
  resource
) when {
  resource.alternativeVerdict == "GO" ||
  resource.alternativeVerdict == "CAUTION"
};
```

### 2. Cloud Deployment Blueprint (`infra/` — AWS CDK v2)

[`infra/lib/turnback-stack.ts`](infra/lib/turnback-stack.ts) defines a deploy-ready `ap-south-1` serverless stack (verified via `cdk synth` and 5 CDK assertion tests):

- **`TurnBackTable` (DynamoDB):** Pay-per-request single-table (`PK`, `SK`, `ttl`) with atomic `ConditionExpression` idempotency (`attribute_not_exists(PK) AND attribute_not_exists(SK)`) and hourly rate-limit counters (`DynamoDbStorageRepository`).
- **`IngestorFunction` + EventBridge Rule:** ARM64 Node 22 Lambda scheduled every 30 minutes to refresh all 22 checkpoints from Open-Meteo.
- **`ApiFunction` & `AdvisorFunction` + HTTP API Gateway v2:** ARM64 Node 22 Lambdas with zero `ReservedConcurrentExecutions` / `ProvisionedConcurrency`, 7-day log retention, and Bedrock IAM scoped strictly to `apac.amazon.nova-lite-v1:0` in `ap-south-1`.

```mermaid
flowchart LR
    UI["Next.js Web UI\n3D Pass · Heatmap Scrubber · Pocket Card"] -->|Same-Origin /api/*| Bridge["Next.js API Bridge\n/api/[...path]"]
    UI -.->|Optional External API| APIGW["AWS HTTP API Gateway v2\n(CDK Blueprint)"]

    Bridge --> Router["@turnback/api Router\nHealth · Corridors · Evaluate · Reports · Advise"]
    APIGW --> Router

    Router --> Ingestor["Open-Meteo Ingestor\n22 Checkpoints / Single Batch"]
    Ingestor -->|CC BY 4.0 Hourly Forecast| OpenMeteo["Open-Meteo /v1/forecast"]

    Router --> Core["@turnback/core\nBlack-Ice Physics · Staleness Decay · Turn-Back Clock"]
    Router --> Repo["StorageRepository\nLOCAL_DEV | SERVERLESS_MEMORY | DYNAMODB"]

    Router --> Advisor["@turnback/advisor\nStrands Agent + BeforeToolCallEvent"]
    Advisor -->|Fail-Closed Entity Auth| Cedar["AWS Cedar WASM\npolicies/turnback.cedar"]
    Advisor -.->|Optional LLM Key| LLM["GoogleModel / OpenAIModel"]

    EB["EventBridge (30m)"] -.->|CDK Blueprint| IngestorLambda["IngestorFunction (ARM64)"]
    IngestorLambda -.-> DDB["DynamoDB TurnBackTable\nPK / SK / TTL"]
    Repo -.-> DDB
```

---

## Quick Start & Verification

### Prerequisites

- Node.js `>= 22.0.0` (`package.json` `engines.node`) and npm

### Local Production Run (Zero AWS Account Required)

```bash
npm install
cp .env.example .env.local
npm run build
npm run start --workspace=@turnback/web
```

Open `http://localhost:3000` (or jump straight to the Dec 6 replay: `http://localhost:3000/?corridor=manali-sissu&mode=dec6_replay&vehicle=2WD_HATCH&depart=9`).

Optional: add `GEMINI_API_KEY` or `OPENAI_API_KEY` to `.env.local` to enable `STRANDS_CEDAR_LLM` prose generation on top of the active Cedar policy gate. Without an LLM key, `/api/corridors/:id/advise` runs cleanly in `CEDAR_POLICY_ONLY` mode.

### Verification Commands

```bash
# Typecheck, ESLint, Prettier, Vitest (15 test files, 106/106 tests), and workspace + Next.js build
npm run verify

# Full 8-stage verification against a running standalone Next.js server
VERIFY_BASE_URL=http://localhost:3000 npm run verify:full

# Synthesize the AWS CDK ap-south-1 blueprint
npm run synth --workspace=@turnback/infra
```

Observed baseline on `main`:

- `npm run verify`: `15` Vitest test files, `106/106` passing tests, clean TypeScript/ESLint/Prettier/Next.js build.
- `npm run verify:full`: `8/8` stages passing (including live 22-checkpoint Open-Meteo smoke check, 3-way parallel `POST /reports` idempotency returning `1×201 + 2×200`, live AWS Cedar `FORBID` + `PERMIT`, and `cdk synth`).

---

## Known Limitations & Data Attribution

- **Meteorological estimate only:** TurnBack models black-ice and hard-freeze risk from elevation-downscaled weather telemetry; it is **not** a physical asphalt road-surface sensor. Police barricades, BRO/PWD closures, and on-ground road conditions always supersede application verdicts.
- **Ephemeral serverless state without DynamoDB:** When deployed to Next.js serverless hosting (`VERCEL=1`) without an external DynamoDB backend, `/api/*` uses in-memory storage (`storageBackend: "SERVERLESS_MEMORY"`), so weather caches, crowdsourced field reports, and per-hour rate-limit counters reset across cold starts or separate serverless instances.
- **Historical & demo modes:** `Dec 6 Replay` (`dec6_replay`) and `Barrier Demo` (`barrier_demo`) are defined exclusively for `manali-sissu` and are explicitly labeled `HISTORICAL REPLAY` in the UI and API responses.
- **Weather attribution:** `Weather data by Open-Meteo (CC BY 4.0)` — [https://open-meteo.com/](https://open-meteo.com/).

---

## AI Tool Disclosure (Winter Hacks Rulebook Section 03)

- **Google Antigravity:** Used for repository scaffolding, autonomous TypeScript/Next.js/AWS CDK implementation, Vitest test execution, Browser Subagent UI verification, and verification tooling.
- **Gemini:** Used for problem research, physics/architecture design, technical specification authoring, and step-by-step code review.
- **Open-Source Packages:** Full dependency list is declared in [`package.json`](package.json) and workspace manifests, including `@strands-agents/sdk`, `@cedar-policy/cedar-wasm`, `three`, `next`, `zod`, and `aws-cdk-lib`.

---

## License

[MIT](LICENSE)
