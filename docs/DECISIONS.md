# TurnBack Architectural & Tooling Decisions

## 2026-12-17 — Step 0 Decisions & Verification Findings

### 1. Runtime & CLI Audit

- **Node.js:** `v24.20.0` (satisfies `>=22.0.0` required by `@strands-agents/sdk`).
- **npm:** `11.19.0`.
- **Git:** `git version 2.55.0.windows.5`. Global/system `user.name` and `user.email` were unset at Step 0 start (paused prior to Commit #1 so authentic user identity can be configured).
- **AWS CLI & SAM CLI:** Neither `aws` nor `sam` was found on Windows `PATH` (`C:\Program Files\Amazon` absent). Recorded without blocking Step 0.

### 1b. Rebrand & Step 3 Infrastructure Tooling Decision

- **Repository & Package Branding:** Renamed the project directory and root package to `TurnBack` (`"name": "turnback"`) with lowercase npm workspace packages (`@turnback/contracts`, `@turnback/core`, `@turnback/advisor`, `@turnback/api`, `@turnback/web`) matching the target GitHub repository `TurnBack`.
- **Step 3 Infrastructure (AWS CDK over SAM CLI):** Decided to use **AWS CDK (TypeScript + local esbuild)** instead of AWS SAM CLI for Step 3 infrastructure (`ap-south-1`). `sam` is not installed on Windows, whereas AWS CDK runs natively on Node.js 24 with local `esbuild` bundling and zero Docker dependency.

### 2. TypeScript Module Resolution (`bundler`)

- **Decision:** Standardize `tsconfig.base.json` on `"module": "ESNext"`, `"moduleResolution": "bundler"`, `"strict": true`, `"noUncheckedIndexedAccess": true`, `"exactOptionalPropertyTypes": false`.
- **Rationale:** Cleanly supports `@strands-agents/sdk` `exports` subpath maps (`./models/bedrock`, `./vended-interventions/cedar`), Next.js App Router, Vitest, and AWS SAM esbuild bundling without `.js` extension friction across workspace source imports.

### 3. Live External Dependency Validation (2026-12-17)

- **Open-Meteo `/v1/forecast` (Manali–Solang–Atal Tunnel–Sissu):**
  - HTTP `200`, 4 checkpoint locations returned, 120 hourly steps (`2026-12-15T00:00` to `2026-12-19T23:00` IST).
  - **All 10 requested hourly fields** (`temperature_2m`, `dew_point_2m`, `soil_temperature_0cm`, `snowfall`, `snow_depth`, `precipitation`, `freezing_level_height`, `visibility`, `wind_speed_10m`, `is_day`) returned `120/120` non-null entries per checkpoint.
  - Observed `2026-12-17T18:00` IST sample:
    - Manali (`2050m`): `-0.3°C`, `soil_temperature_0cm: -3.4°C`, `snowfall: 2.10 cm`, `freezing_level_height: 2580 m`
    - Solang (`2560m`): `-4.6°C`, `soil_temperature_0cm: -6.2°C`, `snowfall: 0.07 cm`, `freezing_level_height: 2690 m`
    - Atal Tunnel South Portal (`3060m`): `-10.5°C`, `soil_temperature_0cm: -11.8°C`, `snowfall: 0.00 cm`, `freezing_level_height: 2690 m`
    - Sissu (`3120m`): `-17.5°C`, `soil_temperature_0cm: -22.5°C`, `snowfall: 0.00 cm`, `freezing_level_height: 3060 m`
- **`@strands-agents/sdk`:** Version `1.29.0`, `engines: { "node": ">=22.0.0" }`. Confirmed subpath exports include `"./models/bedrock"` (`./dist/src/models/bedrock.js`) and `"./vended-interventions/cedar"` (`./dist/src/vended-interventions/cedar/index.js`).
- **`@cedar-policy/cedar-wasm`:** Version `4.16.0`.

### 4. Antigravity Skills Audit

- **Existing global/built-in skills:** `hf-cli`, `hyperframes`, `hyperframes-cli`, `hyperframes-registry`, `media-use`, plus Antigravity built-in skills (`agy-customizations`, `antigravity_guide`, `automation`, `conversations`, `generative_ui`, `mcp-app-development`, `plugin`, `run-workflow`, etc.).
- **Verified external skills evaluated via `npx skills find`:**
  - `vercel-labs/agent-skills@vercel-react-best-practices` (official Vercel Labs): Selected/installed for Next.js/React best practices without conflicting with GRAVITAS or project rules.
  - `aws/agent-toolkit-for-aws@aws-serverless` (official AWS): Selected/installed for AWS Lambda/Serverless/SAM patterns; project-local `turnback-aws-guardrails` takes precedence for `ap-south-1`, Nova Lite inference profile, and zero reserved/provisioned concurrency.
  - **Strands Agents external skills:** Skipped (`npx skills find strands` returned only sample AgentCore/unrelated skills such as `tavily-search`, `excalidraw`, `pptx`, rather than an official Strands TypeScript SDK skill). Covered directly by `turnback-aws-guardrails` and verified npm export metadata.
- **Project-local skills created (`.agent/skills/`):**
  1. `turnback-deterministic-core`
  2. `turnback-aws-guardrails`
  3. `turnback-alpine-ui`

## 2026-12-17 — Step 1 Contracts & Deterministic Core Decisions

### 5. Single 22-Checkpoint Open-Meteo Batch Verified

- **Verification:** `scripts/smoke-open-meteo.ts` fetches all 5 Himalayan corridors (**22 checkpoints**) in a single `/v1/forecast` HTTP call (`past_days=2`, `forecast_days=3`, `timezone=Asia/Kolkata`), yielding **26,400** data points with **0 nulls**.
- **Resilience:** Retains automatic per-corridor chunked fallback in `smoke-open-meteo.ts` if a future multi-location request hits URL/HTTP limits.

### 6. Deterministic Risk Regimes, Vehicle Matrix & Safe Alternative Window

- **Three Surface Regimes (`packages/core/src/blackIceEngine.ts`):**
  - `MELT_REFREEZE_BLACK_ICE`: Prior 24h daytime thaw (`> 0.5°C`) + moisture/snowpack followed by surface refreeze (`<= 0.5°C`).
  - `HARD_SNOWPACK_ICE`: Persistent sub-zero surface (`soilTemperature0cm <= -3.0°C`) with snowpack (`snowDepthM >= 0.02` or prior 36h `snowfallCm >= 0.5`), preventing false `GO` readings on high-altitude cold packs (e.g., Sissu at `-17.5°C` / `-22.5°C`).
  - `DRY`: Dry-cold control (`0` snowfall and `< 0.2 mm` precip in prior 48h, `snowDepthM < 0.005`, `visibilityM >= 5000`) capped strictly below `CAUTION` (`<= 22`).
- **Monotonic Vehicle Thresholds (`packages/core/src/turnBackClock.ts`):**
  - `2WD_HATCH` (`28 / 50 / 74`), `2WD_SUV` (`34 / 58 / 78`), `AWD_4X4` (`40 / 68 / 82`).
  - `snowChains: true` shifts the `4X4_ONLY` threshold by `+8` while never overriding `ROAD_BLOCKED` or `riskScore >= 82`.
- **`findSafeAlternative` Preference:** Prefers the highest lower-elevation checkpoint remaining `GO`/`CAUTION` through the full remaining evaluation window (`departHourIst .. 22:00 IST`) before falling back to checkpoints only safe at departure.

## 2026-12-17 — Step 2 Core Refinements, Local API & Alpine-Utility Frontend Decisions

### 7. `findSafeAlternative` 2-Hour Snow-Point Window & Turn-Back Buffer Messaging

- **Decision:** Refined `findSafeAlternative` in `packages/core/src/turnBackClock.ts` to exclude unsafe `isHighPass` upper passes and prefer the highest reachable lower-elevation checkpoint staying `GO` or `CAUTION` for at least 2 consecutive hours starting at `departHourIst` (falling back to the base town if all upper checkpoints deteriorate sooner).
- **Rationale:** Ensures travelers receive realistic snow-point alternatives (e.g., Solang Valley `2,560m` or Mussoorie `2,005m` before afternoon refreeze) rather than dropping immediately to the valley floor. Also split `computeTurnBackClock` `null` messaging so late-afternoon `CAUTION`/`4X4_ONLY` departures explicitly state insufficient descent buffer before upper-pass freeze/lockdown.

### 8. Framework-Agnostic API Handlers & Explicit `LOCAL_DEV` Storage Marker

- **Decision:** Built `@turnback/api` (`apps/api`) around `StorageRepository` (`LocalStorageRepository` for local Node `http` dev on port `4000`) and pure `handleApiRequest(ApiRequest, ApiDependencies)` handlers, returning `storageBackend: "LOCAL_DEV"` in `/health`, `/evaluate`, and `/reports`.
- **Rationale:** Step 3 will plug in `DynamoDBStorageRepository` (`storageBackend: "DYNAMODB"`) and thin AWS Lambda API Gateway v2 wrappers without rewriting business logic, idempotency, rate limiting, or ingestor fallback code.

### 9. Next.js Static Export (`output: "export"`) & ESM `.js` Workspace Resolution

- **Decision:** Configured `apps/web/next.config.ts` with `output: "export"`, `transpilePackages: ["@turnback/contracts", "@turnback/core"]`, and `webpack.resolve.extensionAlias` (`".js": [".ts", ".tsx", ".js"]`).
- **Rationale:** Enables static hosting readiness for AWS Amplify / S3+CloudFront while directly consuming ESM-style `.js` TypeScript source imports from `@turnback/contracts` and `@turnback/core` without duplicating shared domain logic.
