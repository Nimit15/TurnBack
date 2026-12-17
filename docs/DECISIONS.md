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
