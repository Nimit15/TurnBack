# TurnBack

**TurnBack** is an elevation-aware Himalayan winter pass black-ice risk engine and **Safe Turn-Back Clock** planner for self-drive travelers (`2WD Hatchback/Sedan`, `2WD SUV`, `4×4 / AWD`, and optional snow chains). It evaluates any custom `From → To` mountain drive alongside 5 curated Indian Himalayan corridors (22 checkpoints), renders an interactive 3D architectural topographic maquette with a live `0°C` freezing plane, and enforces safety guardrails with **AWS Strands Agents SDK** and **AWS Cedar**.

- **Live App:** https://turnback-app.vercel.app/
- **Demo Video:** `[Add YouTube URL <3:00]`
- **Architecture:** [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- **Deployment Guide:** [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)
- **Submission Kit:** [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) · [docs/SUBMISSION_WRITEUP.md](docs/SUBMISSION_WRITEUP.md) · [docs/BUILDER_CENTER_POST.md](docs/BUILDER_CENTER_POST.md)

![TurnBack Desktop — Manali–Atal Tunnel–Sissu Dec 6 Replay with 3D limestone-clay topographic maquette, 0°C freezing plane, Heatmap Scrubber, and live AWS Cedar FORBID card](docs/screenshots/turnback-desktop.png)

![TurnBack Custom Route — Live Srinagar to Gulmarg analysis via OSRM road geometry and Copernicus DEM GLO-90 elevation sampling](docs/screenshots/turnback-custom-route.png)

<details>
<summary>Mobile viewport preview (390×844)</summary>

![TurnBack Mobile — Responsive 390×844 layout with Safe Turn-Back Clock and dot-only unselected 3D markers](docs/screenshots/turnback-mobile.png)

</details>

---

## Why TurnBack Exists

Between December 6 and 8, 2026, roughly **800–1,000 vehicles** were stranded for up to **36 hours** along the Manali–Atal Tunnel–Sissu axis in sub-zero conditions and mobile dead zones (`Dhundi`, `Atal Tunnel South Portal`, `Sissu`) after afternoon meltwater refroze into black ice.

Two common tools fail winter mountain drivers:

1. **Town-level forecasts miss elevation refreeze:** Manali (`2,050 m`) can read above freezing while Atal Tunnel South Portal (`3,060 m`) and Sissu (`3,120 m`) sit below the `0°C` freezing level with sub-zero road-surface temperatures (`soil_temperature_0cm <= 0°C`).
2. **Clear-road map ETAs ignore descent cutoffs:** Standard navigation apps estimate travel time without calculating whether a given drivetrain can still return before afternoon refreeze or police closures.

TurnBack answers one concrete operational question: **What is the latest time (IST) you can stay up-valley and still descend safely for your vehicle class?**

---

## What TurnBack Does

- **Custom `From → To` Mountain Routing:** Search any two places via Open-Meteo Geocoding (India-first sorting, 10-minute cache), fetch real driving geometry from **OSRM** (`5s` timeout with a deterministic `1.35×` Haversine geodesic fallback), sample 20 elevation points in one batched **Copernicus DEM GLO-90** call (`/v1/elevation`), select 4–6 **peak-preserving checkpoints** (start, destination, and exact highest summit are never skipped), and fetch elevation-downscaled hourly weather from Open-Meteo.
- **5 Curated Indian Himalayan Passes (22 Checkpoints):** Pre-configured passes with mobile dead-zone markers, emergency helplines, and bilingual Hindi/English names. `manali-sissu` also includes the `Dec 6 Replay` historical simulation and `Barrier Demo`.
- **Deterministic Black-Ice & Hard-Snowpack Physics (`@turnback/core`):** Evaluates 10 hourly Open-Meteo fields (`past_days=2`, `forecast_days=3`, `Asia/Kolkata`), separating `MELT_REFREEZE_BLACK_ICE`, `HARD_SNOWPACK_ICE`, and a capped `DRY` cold control (`riskScore <= 22`).
- **Vehicle Drivetrain Matrix & Safe Turn-Back Clock:** Scores hourly risk monotonically across `2WD_HATCH`, `2WD_SUV`, `AWD_4X4`, and `snowChains`, applies a `1.4×` alpine descent buffer floored to 15-minute IST slots, and finds the highest lower-elevation Safe Alternative remaining `GO` or `CAUTION` for at least 2 consecutive hours.
- **3D Architectural Topographic Maquette (`apps/web`):** Renders a bright-daylight **Swiss Alpine Paper** (`#F4F2EC`) `Three.js` terrain model with a translucent glacial-blue `0°C` freezing-level plane, dynamic snowcap shading, glowing Turn-Back Halo, 3 camera presets (`Overview`, `Freeze Line`, `Summit`), a 17-segment (`06:00–22:00 IST`) Heatmap Scrubber, and automatic fallback to an interactive 2D SVG elevation profile when WebGL is unavailable.
- **Staleness-Decayed Road Reports & Idempotent Writes:** Weights crowdsourced reports by age (`FRESH <2h = 1.0`, `AGING 2–6h = 0.5`, `STALE >6h = 0.0`), enforces the hard safety invariant that `ROAD_OPEN` never downgrades severe meteorological or police risk, deduplicates retries via `Idempotency-Key` (`201 → 200 duplicateIgnored`), and limits writes to 5 reports/hour per client/corridor.
- **Offline Dead-Zone Pocket Card, Bilingual UI & Shareable URLs:** Exports a standalone, print-ready (`@media print`) zero-dependency HTML Pocket Card with `localStorage` fallback for no-signal stretches, provides an `EN | हिंदी` toggle, and syncs curated trip state via URL query parameters (`?corridor=...&mode=...&vehicle=...&chains=...&depart=...`).

### Curated Corridors (5 Passes, 22 Checkpoints)

| Corridor ID           | Route                            | State            | Checkpoints | Elevation Range     |
| --------------------- | -------------------------------- | ---------------- | ----------- | ------------------- |
| `manali-sissu`        | Manali – Atal Tunnel – Sissu     | Himachal Pradesh | 5           | `2,050 m – 3,120 m` |
| `shimla-narkanda`     | Shimla – Kufri – Narkanda        | Himachal Pradesh | 5           | `2,205 m – 2,708 m` |
| `joshimath-auli`      | Pipalkoti – Joshimath – Auli     | Uttarakhand      | 4           | `1,260 m – 2,650 m` |
| `mussoorie-dhanaulti` | Dehradun – Mussoorie – Dhanaulti | Uttarakhand      | 4           | `640 m – 2,286 m`   |
| `gangtok-tsomgo`      | Gangtok – Tsomgo Lake            | Sikkim           | 4           | `1,650 m – 3,753 m` |

---

## Where AWS Fits

TurnBack pairs an active **AWS Open-Source** runtime (requiring zero AWS credentials) with a deploy-ready **AWS CDK v2** cloud stack.

### 1. Active Runtime (Winter Hacks AWS Open-Source Track)

- **AWS Strands Agents SDK (`@strands-agents/sdk` v1.29.0):** Runs the driver advisor (`packages/advisor/src/turnbackAdvisor.ts`) with provider-agnostic model routing (`GoogleModel` via `GEMINI_API_KEY` or `OpenAIModel` via `OPENAI_API_KEY` / optional `OPENAI_BASE_URL`).
- **AWS Cedar Policy Engine (`@cedar-policy/cedar-wasm` v4.16.0):** Evaluates [`policies/turnback.cedar`](policies/turnback.cedar) fail-closed inside a Strands `BeforeToolCallEvent` hook (`packages/advisor/src/cedarGate.ts`), guarding both `recommend_crossing` and `recommend_safe_alternative` across curated passes and custom routes (`/api/corridors/:id/advise` and `/api/routes/advise`).
- **Why `BeforeToolCallEvent` instead of the vended `CedarAuthorization` helper:** Strands' vended `CedarAuthorization` helper hardcodes `resource: { type: 'Resource', id: 'agent' }` with `entities: []` and forwards arguments only inside `context.input`. Running `@cedar-policy/cedar-wasm/nodejs` directly inside `BeforeToolCallEvent` lets TurnBack supply real `Vehicle` (`principal.vehicle`) and `CorridorVerdict` (`resource.verdict`, `resource.alternativeVerdict`) entities and split policies via `policySetTextToParts` so exact `@id(...)` rule IDs appear in every Cedar audit trace.
- **Explicit operating modes:** Without an LLM key, `/advise` still executes real Cedar evaluation and returns `HTTP 200` with `advisorMode: "CEDAR_POLICY_ONLY"` and an explicit notice. If a configured LLM errors, times out (`>10s`), or fails `validateAdvisorOutput`, it fails closed with `HTTP 503 advisor_unavailable`.

Exact policy excerpt from [`policies/turnback.cedar`](policies/turnback.cedar):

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

[`infra/lib/turnback-stack.ts`](infra/lib/turnback-stack.ts) defines a deploy-ready `ap-south-1` serverless stack (verified via `cdk synth` and CDK assertion tests):

- **`TurnBackTable` (DynamoDB):** On-Demand single-table (`PK`, `SK`, `ttl`) with atomic `ConditionExpression` idempotency (`attribute_not_exists(PK) AND attribute_not_exists(SK)`) and hourly rate-limit buckets (`DynamoDbStorageRepository`).
- **`IngestorFunction` + EventBridge:** ARM64 Node 22 Lambda scheduled every 30 minutes to refresh all 22 curated checkpoints from Open-Meteo.
- **`ApiFunction` & `AdvisorFunction` + HTTP API Gateway v2:** ARM64 Node 22 Lambdas with zero `ReservedConcurrentExecutions` / `ProvisionedConcurrency` (fresh-account quota safe), 7-day log retention, and Bedrock IAM scoped strictly to `apac.amazon.nova-lite-v1:0` in `ap-south-1`.

```mermaid
flowchart LR
    UI["Next.js Web UI\n3D Maquette · Custom Search · Pocket Card"] -->|Same-Origin /api/*| Bridge["Next.js API Bridge\n/api/[...path]"]
    UI -.->|Optional External API| APIGW["AWS HTTP API Gateway v2\n(CDK Blueprint)"]

    Bridge --> Router["@turnback/api Router\nHealth · Places · Routes · Corridors · Reports · Advise"]
    APIGW --> Router

    Router --> Planner["Custom Route Planner\nOpen-Meteo Geo · OSRM · Copernicus DEM"]
    Router --> Ingestor["Open-Meteo Ingestor\n22 Curated Checkpoints"]
    Planner --> Ext["Open-Meteo (CC BY 4.0)\nCopernicus DEM GLO-90 · OSRM"]
    Ingestor --> Ext

    Router --> Core["@turnback/core\nBlack-Ice Physics · Peak Sampling · Turn-Back Clock"]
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

Open `http://localhost:3000` (or jump directly to the Dec 6 replay: `http://localhost:3000/?corridor=manali-sissu&mode=dec6_replay&vehicle=2WD_HATCH&depart=9`).

Optional: set `GEMINI_API_KEY` or `OPENAI_API_KEY` in `.env.local` to add `STRANDS_CEDAR_LLM` prose on top of the active Cedar policy gate. Without a key, `/advise` runs transparently in `CEDAR_POLICY_ONLY` mode.

### Verification Commands

```bash
# Typecheck, ESLint, Prettier, Vitest (17 test files, 120/120 tests), and workspace + Next.js build
npm run verify

# Full 8-stage verification against a running standalone Next.js server
VERIFY_BASE_URL=http://localhost:3000 npm run verify:full

# Synthesize the AWS CDK ap-south-1 blueprint
npm run synth --workspace=@turnback/infra
```

Verified baseline on `main`:

- `npm run verify`: `17` Vitest test files, `120/120` passing tests, clean TypeScript, ESLint, Prettier, and Next.js production build.
- `npm run verify:full`: `8/8` stages passing (including live 22-checkpoint Open-Meteo smoke check, live custom `Srinagar → Gulmarg` OSRM + Copernicus DEM check, 3-way parallel `POST /reports` idempotency returning `1×201 + 2×200`, live AWS Cedar `FORBID` + `PERMIT`, and `cdk synth`).

---

## Known Limitations & Data Attribution

- **Meteorological model, not an asphalt sensor:** TurnBack estimates black-ice and hard-snowpack risk from elevation-downscaled weather telemetry. It is **not** a physical road-surface sensor. Local police orders, BRO/PWD closures, and on-ground road conditions always supersede application verdicts.
- **In-memory serverless state without DynamoDB:** On serverless hosting (`VERCEL=1`) without an external DynamoDB backend, `/api/*` uses in-memory storage (`storageBackend: "SERVERLESS_MEMORY"`). Weather caches, crowdsourced field reports, and hourly rate-limit counters reset across cold starts or separate instances. Persistent field reports are scoped to the 5 curated corridors.
- **Historical & demo modes:** `Dec 6 Replay` (`dec6_replay`) and `Barrier Demo` (`barrier_demo`) apply only to `manali-sissu` and are explicitly labeled as historical simulations/demos in the UI and API responses.
- **Attribution:** Weather data by [Open-Meteo (CC BY 4.0)](https://open-meteo.com/) · Elevation data via Copernicus DEM GLO-90 (`open-meteo.com/v1/elevation`) · Road geometry via [OSRM](https://project-osrm.org/) / OpenStreetMap contributors.

---

## AI Tool Disclosure (Winter Hacks Rulebook Section 03)

- **Google Antigravity:** Used for repository scaffolding, autonomous TypeScript/Next.js/AWS CDK implementation, Vitest test execution, Browser Subagent UI verification, and verification scripting.
- **Gemini:** Used for problem research, physics and architecture specification, prompt engineering, and code review.
- **ChatGPT Codex:** Used on an earlier `README.md` revision (`bb6d2d2`) and walkthrough check against the source.
- **Open-Source Packages:** Full dependency list is declared in [`package.json`](package.json) and workspace manifests, including `@strands-agents/sdk`, `@cedar-policy/cedar-wasm`, `three`, `next`, `zod`, and `aws-cdk-lib`.

---

## License

[MIT](LICENSE)
