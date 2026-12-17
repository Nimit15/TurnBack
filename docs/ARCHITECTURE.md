# TurnBack Architecture

This document details workspace module boundaries, HTTP API contracts, DynamoDB single-table access patterns, deterministic safety invariants, and fail-closed AWS Strands + Cedar authorization in TurnBack.

---

## 1. Workspace Module Boundaries

TurnBack is an npm workspaces TypeScript monorepo (`moduleResolution: "bundler"`, `strict: true`, `noUncheckedIndexedAccess: true`):

| Package               | Path                 | Responsibility                                                                                                                                                                                                                                                                                                                                                                     | Key Dependencies                                                                      |
| --------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `@turnback/contracts` | `packages/contracts` | Shared Zod schemas, enums (`VehicleClass`, `Verdict`, `SurfaceHazard`, `ReportType`, `StorageBackend`), corridor/weather/evaluation/report/advisor DTOs                                                                                                                                                                                                                            | `zod`                                                                                 |
| `@turnback/core`      | `packages/core`      | Pure deterministic black-ice physics (`blackIceEngine.ts`), rolling history stats (`rollingWindow.ts`), report staleness decay (`reportDecay.ts`), vehicle matrix & Turn-Back Clock (`turnBackClock.ts`), 5 corridor definitions (`22` checkpoints), Open-Meteo parser, Dec 6 replay fixture                                                                                       | `@turnback/contracts` only (zero network/AWS/LLM imports)                             |
| `@turnback/advisor`   | `packages/advisor`   | Fail-closed AWS Cedar policy evaluation (`cedarGate.ts`, `cedarPolicyFallback.ts`), Strands Agent `BeforeToolCallEvent` hook (`turnbackAdvisor.ts`), tool builders (`advisorTools.ts`), provider-agnostic model factory (`modelFactory.ts`), regex safety validator (`outputValidator.ts`)                                                                                         | `@strands-agents/sdk`, `@cedar-policy/cedar-wasm`                                     |
| `@turnback/api`       | `apps/api`           | Framework-agnostic HTTP router (`handlers/router.ts`), endpoint handlers, Open-Meteo batched ingestor (`services/ingestor.ts`), `StorageRepository` implementations (`LocalStorageRepository`, `DynamoDbStorageRepository`), AWS Lambda HTTP API v2 & EventBridge adapters (`lambda/*.ts`)                                                                                         | `@turnback/contracts`, `@turnback/core`, `@turnback/advisor`, `@aws-sdk/lib-dynamodb` |
| `@turnback/web`       | `apps/web`           | Next.js 15 App Router UI, procedural `Three.js` 3D Himalayan pass stage (`components/terrain/*`), 2D SVG fallback (`ElevationSvgChart.tsx`), 17-segment Heatmap Scrubber, print-ready Offline Pocket Card (`lib/pocketCard.ts`), URL query sync (`lib/tripQueryParams.ts`), and same-origin `/api/[...path]` Node.js bridge (`app/api/[...path]/route.ts`, `lib/serverRuntime.ts`) | `next`, `react`, `three`, `framer-motion`, `@turnback/api`                            |
| `@turnback/infra`     | `infra`              | AWS CDK v2 `ap-south-1` stack (`TurnBackStack` in `infra/lib/turnback-stack.ts`) provisioning `TurnBackTable`, EventBridge 30-min schedule, 3 ARM64 Node 22 Lambdas, HTTP API Gateway v2, and Bedrock Nova Lite IAM policy                                                                                                                                                         | `aws-cdk-lib`, `constructs`                                                           |

---

## 2. Unified Request & Data Flow

In single-origin Next.js execution (`npm run start --workspace=@turnback/web` or Vercel Hobby), `apps/web/src/app/api/[...path]/route.ts` forwards requests through `dispatchNextApiRequest` (`apps/web/src/lib/serverRuntime.ts`) directly into `@turnback/api`'s `routeApiRequest` (`handleApiRequest`). On first cold-start hit to `/health`, `/corridors`, or live `/evaluate`, `warmUpIfNeeded` triggers a 6-second bounded Open-Meteo refresh.

When deployed via AWS CDK (`infra/`), Amazon API Gateway HTTP API v2 invokes `ApiFunction` (`apiLambdaHandler`) and `AdvisorFunction` (`advisorLambdaHandler`) backed by `DynamoDbStorageRepository` and `TurnBackTable`.

---

## 3. REST API Contract

All routes are served at `/api/*` by the Next.js bridge (and at `/` on standalone `@turnback/api` or AWS HTTP API Gateway v2).

| Method & Path                 | Query / Headers / Body                                                                                                                                                                                                              | Responses                                                                                                                                                                                                                                                                                                                                              | Handler                                     |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------- |
| `GET /health`                 | —                                                                                                                                                                                                                                   | `200`: `{ ok, storageBackend, region, latestSnapshotAt, lastIngestionError, batchMode, corridorCount }`                                                                                                                                                                                                                                                | `apps/api/src/handlers/healthHandler.ts`    |
| `GET /corridors`              | —                                                                                                                                                                                                                                   | `200`: `{ corridors, storageBackend }` (includes `liveSummary` when a cached snapshot exists)                                                                                                                                                                                                                                                          | `apps/api/src/handlers/corridorsHandler.ts` |
| `GET /corridors/:id/evaluate` | Query: `vehicle` (`2WD_HATCH \| 2WD_SUV \| AWD_4X4`, default `2WD_HATCH`), `chains` (`true\|false\|1\|0`), `departHour` (`H`, `HH`, `HH:00`, or `YYYY-MM-DDTHH:00`), `mode` (`live \| dec6_replay \| barrier_demo`, default `live`) | `200`: `EvaluationResult` + `telemetryByCheckpoint` + `meta` (`storageBackend`, `cacheAgeMinutes`, `requestDurationMs`, `mode`)<br>`400`: `invalid_query` or `invalid_replay_corridor`<br>`404`: `corridor_not_found`<br>`502`: `weather_upstream_unavailable`                                                                                         | `apps/api/src/handlers/corridorsHandler.ts` |
| `GET /corridors/:id/reports`  | Query: optional `mode=barrier_demo` (on `manali-sissu`)                                                                                                                                                                             | `200`: `{ reports: DecayedFieldReport[], storageBackend }`<br>`404`: `corridor_not_found`                                                                                                                                                                                                                                                              | `apps/api/src/handlers/reportsHandler.ts`   |
| `POST /corridors/:id/reports` | Header: `Idempotency-Key` (`8–128` chars)<br>Body: `{ checkpointId, reportType, note? }` (`ROAD_OPEN \| BLACK_ICE_SKID \| POLICE_4X4_ONLY \| ROAD_BLOCKED`)                                                                         | `201`: `{ created: true, duplicateIgnored: false, storageBackend, report }`<br>`200`: `{ created: false, duplicateIgnored: true, storageBackend, report }`<br>`400`: `missing_idempotency_key` / `invalid_report_body` / `unknown_checkpoint`<br>`404`: `corridor_not_found`<br>`429`: `rate_limit_exceeded` (`> 5` requests/hour/clientHash/corridor) | `apps/api/src/handlers/reportsHandler.ts`   |
| `POST /corridors/:id/advise`  | Body: `{ question, vehicle, snowChains, departHourIst, mode }` (`LIVE \| DEC6_REPLAY \| BARRIER_DEMO`; extracts explicit hour from natural-language question when present, e.g., `"at 4 PM"`)                                       | `200`: `AdvisorResponse` (`CEDAR_POLICY_ONLY` or `STRANDS_CEDAR_LLM`) with `cedarAudit[]`<br>`400`: `invalid_advise_request` / `invalid_replay_corridor`<br>`404`: `corridor_not_found`<br>`503`: `advisor_unavailable` (LLM error, timeout `>10s`, or `validateAdvisorOutput` rejection)                                                              | `apps/api/src/handlers/adviseHandler.ts`    |

---

## 4. DynamoDB Single-Table Design (`TurnBackTable`)

`DynamoDbStorageRepository` (`apps/api/src/storage/dynamoRepository.ts` and `dynamoKeys.ts`) uses one Pay-Per-Request table (`PK`, `SK`, `ttl`) with automatic TTL cleanup and secondary in-code expiry checks (`isExpiredItem`):

| Entity                   | `PK`                                  | `SK`                      | TTL   | Access Pattern & Consistency                                                                                                                                                                                                                                                            |
| ------------------------ | ------------------------------------- | ------------------------- | ----- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Latest weather snapshot  | `CORRIDOR#<corridorId>`               | `SNAPSHOT#LATEST`         | `48h` | `GetCommand` for fast corridor evaluation and `/health` fallback                                                                                                                                                                                                                        |
| Audit weather snapshot   | `CORRIDOR#<corridorId>`               | `SNAPSHOT#<fetchedAtUtc>` | `48h` | `PutCommand` written alongside `SNAPSHOT#LATEST`                                                                                                                                                                                                                                        |
| Field report             | `CORRIDOR#<corridorId>`               | `REPORT#<idempotencyKey>` | `24h` | `PutCommand` with `ConditionExpression: "attribute_not_exists(PK) AND attribute_not_exists(SK)"`. `ConditionalCheckFailedException` triggers `GetCommand` replay returning `{ created: false, report }` (`HTTP 200`). `listReports` uses `QueryCommand` (`begins_with(SK, "REPORT#")`). |
| Hourly rate-limit bucket | `RATELIMIT#<clientHash>#<corridorId>` | `HOUR#<YYYY-MM-DDTHH>`    | `2h`  | Atomic `UpdateCommand` (`SET #ttl = if_not_exists(#ttl, :ttl) ADD #count :one`, `ReturnValues: "UPDATED_NEW"`). Allows counts `1..5` and rejects `> 5` with `HTTP 429`.                                                                                                                 |

When running outside AWS DynamoDB, `LocalStorageRepository` mirrors the exact `StorageRepository` interface in memory and tags responses with `storageBackend: "LOCAL_DEV"` or `storageBackend: "SERVERLESS_MEMORY"` (when `VERCEL=1`).

---

## 5. Deterministic Physics & Safety Invariants (`@turnback/core`)

1. **Open-Meteo Elevation Batching (`apps/api/src/services/ingestor.ts`):** Queries all 22 checkpoints in one `/v1/forecast` call (`past_days=2`, `forecast_days=3`, `timezone=Asia/Kolkata`, `elevation` per checkpoint) with automatic per-corridor fallback if a single batch fails.
2. **Surface Hazard Regimes (`packages/core/src/blackIceEngine.ts`):**
   - `DRY` cold control: `0` snowfall and `< 0.2 mm` precip in prior 48h, `snowDepthM < 0.005`, `visibilityM >= 5000` -> score capped at `<= 22` (strictly below `CAUTION`).
   - `MELT_REFREEZE_BLACK_ICE`: prior 24h max air temp `> 0.5°C` with moisture/snowpack followed by surface refreeze (`soilTemperature0cm <= 0.5°C`).
   - `HARD_SNOWPACK_ICE`: `soilTemperature0cm <= -3.0°C` with snowpack (`snowDepthM >= 0.02` or prior 36h `snowfallCm >= 0.5`), preventing false `GO` verdicts at frigid high passes.
3. **Monotonic Vehicle Thresholds & Safe Turn-Back Clock (`packages/core/src/turnBackClock.ts`):**
   - `2WD_HATCH`: `CAUTION >= 28`, `4X4_ONLY >= 50`, `DO_NOT_CROSS >= 74`.
   - `2WD_SUV`: `CAUTION >= 34`, `4X4_ONLY >= 58`, `DO_NOT_CROSS >= 78`.
   - `AWD_4X4`: `CAUTION >= 40`, `4X4_ONLY >= 68`, `DO_NOT_CROSS >= 82`.
   - `snowChains: true` shifts `4X4_ONLY` by `+8` while preserving `DO_NOT_CROSS` at `>= 82` and never overriding `ROAD_BLOCKED`.
   - `computeTurnBackClock` finds the earliest unsafe future slot (`06:00–22:00 IST`) for the selected vehicle, multiplies the furthest unsafe checkpoint's `baseDriveMinutesFromStart` by `1.4`, and floors to 15-minute IST increments.
   - `findSafeAlternative` excludes `isHighPass` upper passes and prefers the highest lower-elevation checkpoint remaining `GO` or `CAUTION` for at least 2 consecutive hours from departure.
4. **Report Staleness Decay & `ROAD_OPEN` Invariant (`packages/core/src/reportDecay.ts`):**
   - `FRESH (< 120m)`: weight `1.0` (`ROAD_BLOCKED` forces `DO_NOT_CROSS`; `POLICE_4X4_ONLY` floors at `4X4_ONLY`).
   - `AGING (120–360m)`: weight `0.5` (adds weighted risk delta without forcing an instant block).
   - `STALE (> 360m)`: weight `0.0`.
   - **`ROAD_OPEN` invariant:** `ROAD_OPEN` adds `0` risk reduction and can never downgrade a severe meteorological or police verdict.

---

## 6. Fail-Closed Cedar Authorization & Advisor Behavior (`@turnback/advisor`)

1. **Entity-Level Cedar Evaluation (`packages/advisor/src/cedarGate.ts`):** Evaluates `policies/turnback.cedar` via `@cedar-policy/cedar-wasm/nodejs` (`isAuthorized`) with `Vehicle` (`principal.vehicle`) and `CorridorVerdict` (`resource.verdict`, `resource.alternativeVerdict`) entities. Policies are split via `policySetTextToParts` and keyed by `@id("...")` so diagnostics return exact rule names (`forbid-do-not-cross`, `forbid-2wd-on-4x4-pass`, `permit-safe-crossing`, `permit-safe-alternative`). Policy loading uses `policies/turnback.cedar` on disk with a unit-tested `EMBEDDED_TURNBACK_CEDAR_POLICY` fallback (`cedarPolicyFallback.ts`) for serverless bundles.
2. **Strands `BeforeToolCallEvent` Hook (`packages/advisor/src/turnbackAdvisor.ts`):** Every tool call (`recommend_crossing`, `recommend_safe_alternative`, or any unexpected tool name) runs through `evaluateCedarGate`. Denials set `event.cancel` before tool execution and append to `cedarAudit`.
3. **Three Explicit Outcomes:**
   - **No LLM key configured:** Evaluates real Cedar policies (`evaluateCorridorCedarPolicies`) and returns `HTTP 200` with `advisorMode: "CEDAR_POLICY_ONLY"`, `modelId: "cedar-policy-only"`, and a transparent notice (`CEDAR_ONLY_NOTICE`).
   - **LLM configured and valid (`GEMINI_API_KEY` or `OPENAI_API_KEY`):** Runs Strands `Agent` (`10s` abort timeout), checks response against `validateAdvisorOutput` (rejecting empty text, `"guaranteed safe"`, `"100% ice-free"`, authority-override claims, and unsafe crossing endorsements), and returns `HTTP 200` with `advisorMode: "STRANDS_CEDAR_LLM"`.
   - **LLM failure, timeout, or unsafe prose:** Fails closed with `HTTP 503 advisor_unavailable` alongside the deterministic verdict, Turn-Back Time, safe alternative, and `cedarAuditTrace`.
