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

## 2026-12-17 — Step 2.5 Minimal Alpine Editorial UI & 3D Himalayan Terrain Decisions

### 10. UI Design Skill & Pure Three.js + Framer Motion Stack

- **Verified UI Skill Added:** Evaluated `npx skills find frontend-design` and installed `anthropics/skills@frontend-design` (`Safe` across Gen/Socket/Snyk checks) into `.agents/skills/frontend-design/`. It reinforces domain-grounded focal hierarchy (spending visual boldness on the 3D terrain & `0°C` freezing plane while keeping surrounding chrome quiet) without conflicting with GRAVITAS or TurnBack's deterministic rules. Upgraded `.agent/skills/turnback-alpine-ui/SKILL.md` to codify the Minimal Obsidian Alpine (`#090B0E` / `#0D1117` / `border-white/[0.08]`) + 3D Spatial design system.
- **Pure `three` + `framer-motion` over `@react-three/fiber`:** Installed `three@0.187.0`, `@types/three@0.187.0`, and `framer-motion@15.0.3` in `@turnback/web` (`apps/web`). Avoided `@react-three/fiber`, `@react-three/drei`, Mapbox, and Leaflet to prevent React 19 peer/reconciler conflicts, keep Next.js `output: "export"` static builds clean, and ensure zero external map tile dependencies.

### 11. Procedural 3D Corridor Stage, Automatic 2D Fallback & Above-the-Fold Spatial Layout

- **Procedural Terrain & Live `0°C` Plane (`apps/web/src/components/terrain/`):** Sculpted a `64×48` procedural valley & ridge mesh (`buildCorridorTerrain.ts`), color-coded `CatmullRomCurve3` + `TubeGeometry` highway ribbon, staggered 3D checkpoint beacons with HTML-projected labels, snow particle system (`THREE.Points`), and smooth `lerp`-interpolated `0°C Freezing Level` plane (`terrainAtmosphere.ts`, `MountainPass3D.tsx`), capped at `devicePixelRatio <= 2` with full WebGL resource disposal and upfront WebGL detection falling back automatically to `ElevationSvgChart` (`StageView.tsx`).
- **Browser Subagent Verification (`1440×900` & `390×844`):** Verified live at both viewports (`docs/screenshots/step2-5-desktop.png`, `docs/screenshots/step2-5-mobile.png`), catching and fixing a Chromium `ResizeObserver` loop warning (`requestAnimationFrame` throttle), rightmost 3D label clipping (dynamic label-width clamping), mobile header corridor-button overlap (`min-w-0 flex-1` truncation), and close-checkpoint label overlap (3/4 panoramic camera azimuth + staggered beacon stem heights).

## 2026-12-17 — Step 3 DynamoDB Repository, Lambda Adapters & AWS CDK v2 (`ap-south-1`) Decisions

### 12. Single-Table DynamoDB Schema & Atomic Idempotency (`apps/api/src/storage/dynamoRepository.ts`)

- **Single-Table Keys & TTLs (`TurnBackTable`):**
  - Latest snapshot pointer: `PK = "CORRIDOR#<corridorId>"`, `SK = "SNAPSHOT#LATEST"`, `ttl = epochSec + 48*3600`.
  - Audit snapshot copy: `PK = "CORRIDOR#<corridorId>"`, `SK = "SNAPSHOT#<fetchedAtUtc>"`, `ttl = epochSec + 48*3600`.
  - Field report: `PK = "CORRIDOR#<corridorId>"`, `SK = "REPORT#<idempotencyKey>"`, `ttl = epochSec + 24*3600` using `PutCommand` with `ConditionExpression: "attribute_not_exists(PK) AND attribute_not_exists(SK)"`, catching only `ConditionalCheckFailedException` to fetch/return `{ created: false, report }`.
  - Rate-limit counter: `PK = "RATELIMIT#<clientHash>#<corridorId>"`, `SK = "HOUR#<hourBucket>"`, `ttl = epochSec + 2*3600` via atomic `UpdateCommand` (`SET #ttl = if_not_exists(#ttl, :ttl) ADD #count :one`, `ReturnValues: "UPDATED_NEW"`).
- **Lambda Health Check Fallback (`apps/api/src/handlers/healthHandler.ts`):** When `ApiFunction` has not yet run an in-memory ingestion (because `IngestorFunction` runs on its own EventBridge schedule), `handleHealth` queries `repo.getLatestSnapshot` so `GET /health` reports the live `TurnBackTable` `latestSnapshotAt` timestamp.

### 13. AWS CDK v2 Infrastructure (`infra/lib/turnback-stack.ts`, `ap-south-1`)

- **Zero-Docker esbuild Bundling & Full SDK Self-Containment:** Configured `NodejsFunction` (`Runtime.NODEJS_22_X`, `Architecture.ARM_64`, `forceDockerBundling: false`, `externalModules: []`) so `@turnback/contracts`, `@turnback/core`, `@aws-sdk/client-dynamodb`, and `@aws-sdk/lib-dynamodb` bundle cleanly into ~818–841 KB artifacts without Docker or Lambda runtime SDK version drift.
- **Fresh-Account Quota & Log Hygiene:** Zero `ReservedConcurrentExecutions` or `ProvisionedConcurrencyConfig`; explicit 7-day `logs.LogGroup` (`RemovalPolicy.DESTROY`); least-privilege Bedrock IAM scoped strictly to `arn:aws:bedrock:ap-south-1:*:inference-profile/apac.amazon.nova-lite-v1:0` and `arn:aws:bedrock:*::foundation-model/amazon.nova-lite-v1:0`.
- **CDK Auth Check & Invocation Without AWS CLI (`scripts/check-aws-auth.ts`, `scripts/invoke-ingestor.ts`):** Uses `@aws-sdk/client-sts` and `@aws-sdk/client-lambda` directly since `aws` and `sam` CLIs are not installed on Windows `PATH`.

## 2026-12-17 — Step 4 AWS Open-Source Track, Strands + Cedar Policy Gate & 3D Pass Upgrades

### 14. Official Pivot to Winter Hacks AWS Open-Source Track

- **Decision:** Pivoted TurnBack's active runtime to the official **Winter Hacks AWS Open-Source Track** (scored equally with zero AWS Cloud account required), placing two flagship AWS Open-Source projects in the critical execution path (`@strands-agents/sdk@1.29.0` + `@cedar-policy/cedar-wasm@4.16.0`), while keeping our verified `infra/` AWS CDK v2 stack and `DynamoDbStorageRepository` intact in the repository as our deploy-ready AWS Cloud IaC blueprint.
- **Provider-Agnostic Model Routing (`packages/advisor/src/modelFactory.ts`):** Supports `GEMINI_API_KEY` (`GoogleModel` via `@strands-agents/sdk/models/google`) and `OPENAI_API_KEY` / optional `OPENAI_BASE_URL` (`OpenAIModel` via `@strands-agents/sdk/models/openai`, using Chat Completions mode for broad gateway compatibility), returning `null` when no LLM key is configured.
- **Honest `CEDAR_POLICY_ONLY` Transparency:** When no LLM API key is configured, `POST /corridors/:id/advise` evaluates real AWS Cedar policies and returns `HTTP 200` with `advisorMode: "CEDAR_POLICY_ONLY"`, `modelId: "cedar-policy-only"`, and an explicit notice banner rather than fabricating AI prose. When a configured LLM errors, times out (`>10s`), or fails `validateAdvisorOutput`, it fails closed with `HTTP 503 advisor_unavailable`.

### 15. `BeforeToolCallEvent` Cedar Hook over Vended `CedarAuthorization`

- **Decision:** Implemented `evaluateCedarGate` (`packages/advisor/src/cedarGate.ts`) using `@cedar-policy/cedar-wasm/nodejs` inside a Strands `Agent` `BeforeToolCallEvent` hook rather than `@strands-agents/sdk/vended-interventions/cedar` (`CedarAuthorization`).
- **Rationale:**
  1. `CedarAuthorization` hardcodes `resource: { type: 'Resource', id: 'agent' }` with empty `entities: []` and forwards tool inputs only under `context.input`, whereas TurnBack's `policies/turnback.cedar` evaluates `principal.vehicle`, `resource.verdict`, and `resource.alternativeVerdict` directly on `Vehicle` and `CorridorVerdict` Cedar entities.
  2. `@cedar-policy/cedar-wasm` assigns sequential `policy0..policy3` IDs when given raw policy-set text; splitting `policies/turnback.cedar` via `policySetTextToParts` into a `Record<PolicyId, string>` keyed by each `@id("...")` annotation preserves exact policy IDs (`forbid-do-not-cross`, `forbid-2wd-on-4x4-pass`, `permit-safe-crossing`, `permit-safe-alternative`) in `auth.response.diagnostics.reason`.
  3. Avoiding `@cedar-policy/mcp-schema-generator-wasm` and `import.meta.url` keeps `infra/` `esbuild` CJS Lambda bundling (`npm run synth --workspace=@turnback/infra`) clean with zero bundler errors or warnings.

### 16. 3D Pass & Heatmap Scrubber Visual Upgrades (`apps/web`)

- **3D Scene & Atmosphere:** Added dynamic `0°C` vertex snowcap shading (`updateTerrainSnowcapColors` in `buildCorridorTerrain.ts`), pulsing 3D Turn-Back Halo Ring (`createTurnBackHalo` in `terrainAtmosphere.ts`), 3 eased camera presets (`Overview`, `Freeze Line`, `Summit` in `terrainOrbit.ts`), and visibility/snowfall-reactive fog & snow drift (`terrainSceneLoop.ts`), while keeping `MountainPass3D.tsx` and all source modules under 250 lines.
- **Heatmap Timeline Scrubber:** Added a 17-segment (`06:00–22:00 IST`) hourly verdict gradient strip behind the range slider plus a vertical **Turn-Back** hour marker in `TimeScrubberDock.tsx`, and locked the desktop shell (`lg:h-screen lg:overflow-hidden`) so the 3D canvas, controls, heatmap scrubber, and Cedar Safety Gate rail fit cleanly in a single `1440×900` frame (`docs/screenshots/step4-desktop.png`, `docs/screenshots/step4-mobile.png`).

## 2026-12-17 — Step 5 Unified Next.js API Bridge, Shareable URLs & Verification Decisions

### 17. Removal of `output: "export"` for Full-Stack Same-Origin `/api/[...path]`

- **Decision:** Removed `output: "export"` from `apps/web/next.config.ts` and added a Node.js App Router catch-all route handler (`apps/web/src/app/api/[...path]/route.ts`) backed by `apps/web/src/lib/serverRuntime.ts` wrapping `@turnback/api`'s `routeApiRequest`.
- **Rationale:** Enables zero-config single-origin deployment on Vercel Hobby (frontend + live Open-Meteo ingestor + AWS Strands + `@cedar-policy/cedar-wasm` runtime) without maintaining a separate backend host, while `NEXT_PUBLIC_API_BASE_URL` remains an optional override for external AWS API Gateway deployments (`docs/DEPLOYMENT.md`).
- **Bundle & Policy Resilience:** Configured `serverExternalPackages: ["@cedar-policy/cedar-wasm", "@strands-agents/sdk"]`, `outputFileTracingRoot`, and `outputFileTracingIncludes` (`../../policies/turnback.cedar`), alongside a unit-tested `EMBEDDED_TURNBACK_CEDAR_POLICY` fallback in `packages/advisor/src/cedarPolicyFallback.ts` (avoiding `import.meta.url` so `infra/` CJS esbuild bundling remains clean).
- **Honest Serverless Storage Labeling:** Extended `StorageBackend` in `@turnback/contracts` to `'LOCAL_DEV' | 'SERVERLESS_MEMORY' | 'DYNAMODB'`; `serverRuntime.ts` reports `'SERVERLESS_MEMORY'` when `VERCEL=1` and `'LOCAL_DEV'` locally.

### 18. Shareable Trip URLs, Print-Ready Pocket Card & 8-Stage `verify:full`

- **Shareable Trip Query Params:** Added Zod-validated URL hydration (`corridor`, `mode`, `vehicle`, `chains`, `depart` supporting both `9` and `09:00`) in `apps/web/src/lib/tripQueryParams.ts` and `useTurnBackController.ts` (post-mount hydration to prevent SSR mismatch, synced via `window.history.replaceState`) plus a 1-click `Copy Link` button in `TopNavBar.tsx`.
- **Print-Ready Offline Pocket Card:** Added `@media print` paper/PDF styling in `apps/web/src/lib/pocketCard.ts`.
- **Judge-Proof Verification (`scripts/verify.ts`):** Added `npm run verify:full` running typecheck, lint, format check, `106` Vitest tests, live 22-checkpoint Open-Meteo smoke check, workspace + Next.js build, `cdk synth`, and optional live HTTP checks (`VERIFY_BASE_URL`) including 3-way parallel `POST /reports` idempotency (`1×201 + 2×200`) and live AWS Cedar `FORBID` + `PERMIT` assertions.

## 2026-12-20 — Step 10 Custom Any-Route Planning & Swiss Alpine Editorial 3D Redesign

### 19. Custom `From → To` Mountain Routing (`@turnback/contracts`, `@turnback/core`, `@turnback/api`)

- **Free, Keyless Stack:** Added `GET /api/places/search` (Open-Meteo Geocoding API with India-first sorting & 10m TTL cache), `POST /api/routes/plan` (OSRM road geometry with 5s timeout + deterministic `1.35×` Haversine geodesic fallback, 1 batched Copernicus DEM GLO-90 `/v1/elevation` call for 20 samples, peak-preserving 4–6 checkpoint selector in `packages/core/src/customCorridorBuilder.ts`, live elevation-downscaled Open-Meteo `/v1/forecast` weather + `telemetryByCheckpoint`), and `POST /api/routes/advise` (same fail-closed AWS Strands + Cedar safety gate for custom drives).
- **Peak Preservation Guarantee:** `selectPeakPreservingIndices` guarantees Start, Destination, and the exact **Highest Elevation Summit** along the route are never skipped by naive even sampling, proven via `packages/core/src/__tests__/customCorridorBuilder.test.ts` and `apps/api/src/__tests__/customRouteHandler.test.ts` (`120/120` total Vitest tests passing).

### 20. Swiss Alpine Paper & Bright-Daylight 3D Architectural Maquette Redesign (`apps/web`)

- **Anti-Slop Craft Floor:** Installed `pbakaus/impeccable` and `vercel-labs/agent-skills@web-design-guidelines` locally (kept untracked in `.agents/skills/`) and overhauled `.agent/skills/turnback-alpine-ui/SKILL.md` to eliminate dark-slate SaaS glass boxes, neon glows, eyebrow clutter, and developer jargon in the masthead.
- **Editorial Visual System:** Replaced dark `#090B0E` surfaces with warm Alpine Paper (`#F4F2EC`), Recessed Topo (`#ECE9E0`), Field Rail (`#FAF9F5`), deep carbon ink (`#111418`), `1px` hairlines, `Instrument Serif` + `Plus Jakarta Sans` + `JetBrains Mono` (`tabular-nums`), semantic safety inks (`GO` Pine `#15803D`, `CAUTION` Ochre `#B45309`, `4X4_ONLY` Orange `#C2410C`, `DO_NOT_CROSS` Vermilion `#B91C1C`, `0°C` Glacial Blue `#0369A1`), and full-border tinted AWS Cedar `FORBID`/`PERMIT` cards.
- **Daylight 3D Maquette & Polish Fixes:** Sculpted matte limestone-clay ridges transitioning to crisp snow above the live `0°C` freezing plane on seamless `#F4F2EC` paper, dark-ink road casing under the matte-enamel highway ribbon, refined front-3/4 camera azimuth (`DEFAULT_THETA = 0.24`), dot-only unselected mobile pins (`390×844` zero overlap), live custom-route telemetry hydration, and clean custom-route scoping on `Road Reports`.
