# TurnBack — Winter Hacks Submission Write-Up

_(Copy-paste ready for the Winter Hacks submission form. Replace the `[Add ...]` link placeholders after pushing/deploying.)_

---

## Project Title

**TurnBack** — Elevation-Aware Himalayan Black-Ice Risk Engine & Safe Turn-Back Clock

## Short Tagline

Know the latest time (IST) you can still turn around safely on any winter mountain drive — powered by deterministic elevation physics, AWS Strands Agents, and fail-closed AWS Cedar policies.

## Links

- **Live App:** `[Add Vercel URL after deploy]`
- **GitHub Repository:** `https://github.com/Nimit15/TurnBack`
- **Demo Video (<3:00):** `[Add YouTube URL <3:00]`

---

## The Problem

Between December 6 and 8, 2026, roughly 800–1,000 vehicles were stranded for up to 36 hours on the Manali–Atal Tunnel–Sissu axis in sub-zero conditions and mobile dead zones after afternoon meltwater refroze into black ice.

Standard consumer apps fail mountain drivers in two ways:

1. **Elevation blindness:** Town forecasts (e.g., Manali at `2,050 m`) can sit above freezing while upper portals (`3,060–3,120 m`) drop below `0°C` with frozen road surfaces (`soil_temperature_0cm <= 0°C`).
2. **Clear-road ETAs:** Navigation apps tell you how long it takes to go up, not whether your specific vehicle (`2WD Hatch`, `2WD SUV`, `4×4 / AWD`) can still descend safely before freeze or police closure.

## What We Built

- **Custom `From → To` Mountain Routing:** Search any two places (Open-Meteo Geocoding), fetch driving geometry from **OSRM** (`1.35×` Haversine geodesic fallback if OSRM times out), sample 20 points against **Copernicus DEM GLO-90**, select 4–6 **peak-preserving checkpoints** (start, destination, and exact highest summit are never dropped), and pull elevation-downscaled hourly Open-Meteo weather.
- **5 Curated Indian Himalayan Passes (22 Checkpoints):** Manali–Atal Tunnel–Sissu (including `Dec 6 Replay` historical case study and `Barrier Demo`), Shimla–Kufri–Narkanda, Pipalkoti–Joshimath–Auli, Dehradun–Mussoorie–Dhanaulti, and Gangtok–Tsomgo Lake.
- **Deterministic Black-Ice Physics & Safe Turn-Back Clock (`@turnback/core`):** Separates `MELT_REFREEZE_BLACK_ICE`, `HARD_SNOWPACK_ICE`, and a capped `DRY` cold control (`<= 22`), scores monotonically across vehicle classes + snow chains, computes exact Safe Turn-Back Time (IST) with a `1.4×` alpine descent buffer floored to 15-minute intervals, and picks the highest reachable Safe Alternative lasting at least 2 hours.
- **Bright-Daylight 3D Topographic Maquette (`apps/web`):** Built with pure `Three.js` in a warm Swiss Alpine Paper (`#F4F2EC`) aesthetic featuring a translucent `0°C` freezing-level plane, snowcap shading, glowing Turn-Back Halo, 3 camera presets, a 17-segment (`06:00–22:00 IST`) Heatmap Scrubber, and automatic 2D SVG fallback.
- **Road Reports, Idempotency & Offline Dead-Zone Pocket Card:** Staleness-decayed reports (`FRESH <2h = 1.0`, `AGING 2–6h = 0.5`, `STALE >6h = 0.0`) enforce that `ROAD_OPEN` never overrides severe meteorological or police risk. Writes use `Idempotency-Key` deduplication (`201 → 200 duplicateIgnored`) and a 5/hour rate limit. Drivers can download a standalone, print-ready zero-dependency HTML Pocket Card before losing signal, toggle `EN | हिंदी`, and share curated trip links.

## Where AWS Fits (AWS Open-Source Track + CDK Cloud Blueprint)

1. **Active Runtime — Zero AWS Credentials Required:**
   - **AWS Strands Agents SDK (`@strands-agents/sdk` v1.29.0):** Orchestrates driver Q&A with provider-agnostic model routing (`GEMINI_API_KEY` / `OPENAI_API_KEY`, or transparent `CEDAR_POLICY_ONLY` mode when no LLM key is set).
   - **AWS Cedar (`@cedar-policy/cedar-wasm` v4.16.0):** Evaluates `policies/turnback.cedar` fail-closed inside a Strands `BeforeToolCallEvent` hook. Instead of using the vended helper's empty `Resource::"agent"` entity model, TurnBack passes typed `Vehicle` and `CorridorVerdict` entities and splits policies by `@id(...)` so exact rules (`forbid-do-not-cross`, `forbid-2wd-on-4x4-pass`, `permit-safe-crossing`, `permit-safe-alternative`) appear in every audit card.
2. **Deploy-Ready Cloud IaC (`infra/` — AWS CDK v2):**
   - Synthesized `ap-south-1` serverless stack with `TurnBackTable` (DynamoDB On-Demand single-table + TTL + `ConditionExpression` idempotency + atomic hourly rate limits), 30-minute EventBridge Open-Meteo ingestor, ARM64 Node 22 Lambdas (zero reserved concurrency for fresh-account safety), HTTP API Gateway v2, and Bedrock Nova Lite IAM scope.

## Verification Proof

- **Clean-room build & tests:** `17` Vitest test files, `120/120` passing tests, TypeScript strict check, ESLint, Prettier, Next.js production build, and `cdk synth` all exit `0`.
- **Live end-to-end suite (`npm run verify:full`):** `8/8` stages pass, including live 22-checkpoint Open-Meteo check, custom `Srinagar → Gulmarg` route evaluation, 3-way parallel `POST /reports` idempotency (`1×201 + 2×200`), and live AWS Cedar `FORBID` + `PERMIT` assertions.

## Known Limitations

- TurnBack models **meteorological black-ice risk**, not physical asphalt sensor readings. Police barricades and BRO/PWD orders always supersede app verdicts.
- On serverless hosting (`VERCEL=1`) without DynamoDB connected, `/api/*` uses in-memory storage (`SERVERLESS_MEMORY`), so cached weather, reports, and rate-limit buckets reset on cold starts. Persistent reports are scoped to the 5 curated corridors.
- Attribution: Open-Meteo (`CC BY 4.0`), Copernicus DEM GLO-90, and OSRM / OpenStreetMap contributors.

## Mandatory AI Tool Disclosure (Winter Hacks Rulebook Section 03)

- **Google Antigravity:** Used for repository scaffolding, autonomous TypeScript/Next.js/AWS CDK implementation, Vitest test execution, Browser Subagent QA, and verification tooling.
- **Gemini:** Used for problem research, deterministic physics/architecture design, specification writing, and code review.
- **ChatGPT Codex:** Used on an earlier `README.md` revision (`bb6d2d2`) and walkthrough check against the source.
- **Open-Source Libraries:** Declared in `package.json` and workspace manifests (`@strands-agents/sdk`, `@cedar-policy/cedar-wasm`, `three`, `next`, `zod`, `aws-cdk-lib`).
