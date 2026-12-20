# TurnBack Architecture

This document covers workspace module boundaries, the REST API contract, the custom `From → To` routing pipeline, DynamoDB single-table access patterns, fail-closed AWS Strands + Cedar authorization, and explicit error-handling semantics.

---

## 1. Workspace Module Boundaries

TurnBack is an npm workspaces TypeScript monorepo (`moduleResolution: "bundler"`, `strict: true`, `noUncheckedIndexedAccess: true`):

| Package               | Path                 | Responsibility                                                                                                                                                                                                                                                                                                                                                                                                            | Key Dependencies                                                                      |
| --------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `@turnback/contracts` | `packages/contracts` | Shared Zod schemas, enums (`VehicleClass`, `Verdict`, `SurfaceHazard`, `ReportType`, `RoutingSource`, `StorageBackend`), corridor/weather/evaluation/report/advisor/custom-route DTOs                                                                                                                                                                                                                                     | `zod`                                                                                 |
| `@turnback/core`      | `packages/core`      | Pure deterministic black-ice physics (`blackIceEngine.ts`), rolling history (`rollingWindow.ts`), report staleness decay (`reportDecay.ts`), vehicle matrix & Turn-Back Clock (`turnBackClock.ts`), geodesic/polyline sampling (`geoSampling.ts`), peak-preserving custom corridor builder (`customCorridorBuilder.ts`), 5 curated corridors (`22` checkpoints), Open-Meteo parser, Dec 6 replay fixture                  | `@turnback/contracts` only (zero network/AWS/LLM imports)                             |
| `@turnback/advisor`   | `packages/advisor`   | Fail-closed AWS Cedar policy evaluation (`cedarGate.ts`, `cedarPolicyFallback.ts`), Strands Agent `BeforeToolCallEvent` hook (`turnbackAdvisor.ts`), tool builders (`advisorTools.ts`), provider-agnostic model factory (`modelFactory.ts`), regex safety validator (`outputValidator.ts`)                                                                                                                                | `@strands-agents/sdk`, `@cedar-policy/cedar-wasm`                                     |
| `@turnback/api`       | `apps/api`           | Framework-agnostic HTTP router (`handlers/router.ts`), endpoint handlers (`health`, `corridors`, `reports`, `advise`, `customRoute`), Open-Meteo ingestor (`services/ingestor.ts`), custom route planner/fetchers (`services/customRoutePlanner.ts`, `services/customRouteFetchers.ts`), `StorageRepository` implementations (`LocalStorageRepository`, `DynamoDbStorageRepository`), AWS Lambda adapters (`lambda/*.ts`) | `@turnback/contracts`, `@turnback/core`, `@turnback/advisor`, `@aws-sdk/lib-dynamodb` |
| `@turnback/web`       | `apps/web`           | Next.js 15 App Router UI in Swiss Alpine Paper (`#F4F2EC`), custom `From → To` search (`RouteSearchBar.tsx`, `RouteSearchPopover.tsx`), bright-daylight `Three.js` 3D topographic maquette (`components/terrain/*`), 2D SVG fallback (`ElevationSvgChart.tsx`), 17-segment Heatmap Scrubber, print-ready Offline Pocket Card (`lib/pocketCard.ts`), URL query sync (`lib/tripQueryParams.ts`), `/api/[...path]` bridge    | `next`, `react`, `three`, `framer-motion`, `@turnback/api`                            |
| `@turnback/infra`     | `infra`              | AWS CDK v2 `ap-south-1` stack (`TurnBackStack` in `infra/lib/turnback-stack.ts`) provisioning `TurnBackTable`, EventBridge 30-min schedule, 3 ARM64 Node 22 Lambdas, HTTP API Gateway v2, and Bedrock Nova Lite IAM scope                                                                                                                                                                                                 | `aws-cdk-lib`, `constructs`                                                           |

---

## 2. Unified Request & Deployment Topology

In single-origin Next.js execution (`npm run start --workspace=@turnback/web` or Vercel Hobby), `apps/web/src/app/api/[...path]/route.ts` forwards requests through `dispatchNextApiRequest` (`apps/web/src/lib/serverRuntime.ts`) directly into `@turnback/api`'s `routeApiRequest`. On cold start, `/health`, `/corridors`, or live `/evaluate` triggers a bounded 6-second Open-Meteo warm-up.

When deployed via AWS CDK (`infra/`), Amazon API Gateway HTTP API v2 invokes `ApiFunction` (`apiLambdaHandler`) and `AdvisorFunction` (`advisorLambdaHandler`) backed by `DynamoDbStorageRepository` and `TurnBackTable`.

---

## 3. REST API Contract

All routes are served under `/api/*` via the Next.js bridge (and at `/` on standalone `@turnback/api` or AWS HTTP API Gateway v2).

| Method & Path                 | Query / Headers / Body                                                                                                                                                                         | Responses                                                                                                                                                                                                                                                                                                                                              | Handler                                       |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| `GET /health`                 | —                                                                                                                                                                                              | `200`: `{ ok, storageBackend, region, latestSnapshotAt, lastIngestionError, batchMode, corridorCount }`                                                                                                                                                                                                                                                | `apps/api/src/handlers/healthHandler.ts`      |
| `GET /corridors`              | —                                                                                                                                                                                              | `200`: `{ corridors, storageBackend }` (includes `liveSummary` when cached)                                                                                                                                                                                                                                                                            | `apps/api/src/handlers/corridorsHandler.ts`   |
| `GET /corridors/:id/evaluate` | Query: `vehicle` (`2WD_HATCH \| 2WD_SUV \| AWD_4X4`), `chains` (`true\|false\|1\|0`), `departHour` (`H`, `HH`, `HH:00`, or `YYYY-MM-DDTHH:00`), `mode` (`live \| dec6_replay \| barrier_demo`) | `200`: `EvaluationResult` + `telemetryByCheckpoint` + `meta`<br>`400`: `invalid_query` / `invalid_replay_corridor`<br>`404`: `corridor_not_found`<br>`502`: `weather_upstream_unavailable`                                                                                                                                                             | `apps/api/src/handlers/corridorsHandler.ts`   |
| `GET /corridors/:id/reports`  | Query: optional `mode=barrier_demo` (on `manali-sissu`)                                                                                                                                        | `200`: `{ reports: DecayedFieldReport[], storageBackend }`<br>`404`: `corridor_not_found`                                                                                                                                                                                                                                                              | `apps/api/src/handlers/reportsHandler.ts`     |
| `POST /corridors/:id/reports` | Header: `Idempotency-Key` (`8–128` chars)<br>Body: `{ checkpointId, reportType, note? }` (`ROAD_OPEN \| BLACK_ICE_SKID \| POLICE_4X4_ONLY \| ROAD_BLOCKED`)                                    | `201`: `{ created: true, duplicateIgnored: false, storageBackend, report }`<br>`200`: `{ created: false, duplicateIgnored: true, storageBackend, report }`<br>`400`: `missing_idempotency_key` / `invalid_report_body` / `unknown_checkpoint`<br>`404`: `corridor_not_found`<br>`429`: `rate_limit_exceeded` (`> 5` requests/hour/clientHash/corridor) | `apps/api/src/handlers/reportsHandler.ts`     |
| `POST /corridors/:id/advise`  | Body: `{ question, vehicle, snowChains, departHourIst, mode }` (`LIVE \| DEC6_REPLAY \| BARRIER_DEMO`)                                                                                         | `200`: `AdvisorResponse` (`CEDAR_POLICY_ONLY` or `STRANDS_CEDAR_LLM`) + `cedarAudit[]`<br>`400`: `invalid_advise_request` / `invalid_replay_corridor`<br>`404`: `corridor_not_found`<br>`503`: `advisor_unavailable`                                                                                                                                   | `apps/api/src/handlers/adviseHandler.ts`      |
| `GET /places/search`          | Query: `q` (returns empty list when `< 2` chars)                                                                                                                                               | `200`: `{ query, results: PlaceSuggestion[] }` (India-first sort, max 6 results, 10m TTL cache)<br>`502`: `geocoding_unavailable`                                                                                                                                                                                                                      | `apps/api/src/handlers/customRouteHandler.ts` |
| `POST /routes/plan`           | Body: `{ origin, destination, vehicle, snowChains, departHourIst }` (`6–22`)                                                                                                                   | `200`: `{ corridor, evaluation, telemetryByCheckpoint, routingSource, totalDistanceKm, estimatedClearMinutes, sampledPointCount }` (15m route cache)<br>`400`: `invalid_route_plan_request`<br>`502`: `route_planning_unavailable`                                                                                                                     | `apps/api/src/handlers/customRouteHandler.ts` |
| `POST /routes/advise`         | Body: `{ question, corridor, evaluation }`                                                                                                                                                     | `200`: `AdvisorResponse` + `cedarAudit[]`<br>`400`: `invalid_custom_advise_request` / `corridor_evaluation_mismatch`<br>`503`: `advisor_unavailable`                                                                                                                                                                                                   | `apps/api/src/handlers/customRouteHandler.ts` |

---

## 4. Custom `From → To` Pipeline (`@turnback/api` + `@turnback/core`)

Implemented in `apps/api/src/services/customRoutePlanner.ts`, `customRouteFetchers.ts`, and `packages/core/src/customCorridorBuilder.ts`:

1. **Place Geocoding (`searchPlaces`):** Calls `https://geocoding-api.open-meteo.com/v1/search` (`6s` timeout, `10m` in-memory TTL cache), filters invalid coordinates, sorts `countryCode === "IN"` matches first, and returns up to `6` suggestions.
2. **Driving Geometry (`fetchOsrmGeometry`):** Queries OSRM (`router.project-osrm.org/route/v1/driving/...`, `5s` timeout, `overview=full&geometries=geojson`) and resamples the polyline to `20` evenly spaced points (`routingSource: "OSRM"`). On timeout, HTTP error, or invalid response, falls back deterministically to a `1.35×` Haversine geodesic path (`routingSource: "GEODESIC_FALLBACK"`).
3. **Elevation Sampling (`fetchCopernicusElevations`):** Sends one batched call for all `20` points to `https://api.open-meteo.com/v1/elevation` (Copernicus DEM GLO-90, `6s` timeout). On failure, interpolates linearly between origin and destination elevations.
4. **Peak-Preserving Checkpoint Selection (`selectPeakPreservingIndices`):** Caps checkpoints at `MAX_CHECKPOINTS = 6` while locking indices `0` (start), `samples.length - 1` (destination), and `summitIndex` (exact highest elevation along the 20 samples). Remaining slots maximize spacing from already-selected indices (`minGap - |i - targetIdx| * 0.6`). Guarantees summits are never dropped by uniform sampling.
5. **Monotonicity & High-Pass Tagging (`buildCustomCorridorFromProfile`):** Clamps distance and drive-time monotonicity, flags mobile dead zones above `3,100 m` (or intermediate points `>= 2,800 m`), and marks `isHighPass` when `elev >= 2,200 m` or within `300 m` of a peak `>= 1,800 m`.
6. **Elevation-Downscaled Forecast (`fetchCorridorWeather`):** Fetches hourly weather for all selected checkpoints in one `/v1/forecast` request passing each checkpoint's DEM elevation (`8s` timeout). Results are cached for `15` minutes keyed by rounded lat/lon pair and IST date, then evaluated with `evaluateCorridor` and returned with `telemetryByCheckpoint`.

---

## 5. DynamoDB Single-Table Design (`TurnBackTable`)

`DynamoDbStorageRepository` (`apps/api/src/storage/dynamoRepository.ts` and `dynamoKeys.ts`) uses one Pay-Per-Request table (`PK`, `SK`, `ttl`) with TTL cleanup and in-code expiry guards (`isExpiredItem`):

| Entity                   | `PK`                                  | `SK`                      | TTL   | Access Pattern & Concurrency Control                                                                                                                                                                           |
| ------------------------ | ------------------------------------- | ------------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Latest weather snapshot  | `CORRIDOR#<corridorId>`               | `SNAPSHOT#LATEST`         | `48h` | `GetCommand` for fast evaluation and `/health` fallback                                                                                                                                                        |
| Audit weather snapshot   | `CORRIDOR#<corridorId>`               | `SNAPSHOT#<fetchedAtUtc>` | `48h` | `PutCommand` written alongside `SNAPSHOT#LATEST`                                                                                                                                                               |
| Field report             | `CORRIDOR#<corridorId>`               | `REPORT#<idempotencyKey>` | `24h` | `PutCommand` with `ConditionExpression: "attribute_not_exists(PK) AND attribute_not_exists(SK)"`. `ConditionalCheckFailedException` reads and replays the existing record (`HTTP 200 duplicateIgnored: true`). |
| Hourly rate-limit bucket | `RATELIMIT#<clientHash>#<corridorId>` | `HOUR#<YYYY-MM-DDTHH>`    | `2h`  | Atomic `UpdateCommand` (`SET #ttl = if_not_exists(#ttl, :ttl) ADD #count :one`, `ReturnValues: "UPDATED_NEW"`). Permits `1..5`; rejects `> 5` with `HTTP 429`.                                                 |

Outside DynamoDB, `LocalStorageRepository` implements the identical `StorageRepository` contract in memory and labels responses `storageBackend: "LOCAL_DEV"` or `"SERVERLESS_MEMORY"` (when `VERCEL=1`).

---

## 6. Deterministic Physics & Safety Invariants (`@turnback/core`)

- **Surface hazard regimes (`blackIceEngine.ts`):**
  - `DRY`: capped at `riskScore <= 22` when prior 48h snowfall is `0`, precip `< 0.2 mm`, snow depth `< 0.005 m`, and visibility `>= 5,000 m`.
  - `MELT_REFREEZE_BLACK_ICE`: prior 24h max air temp `> 0.5°C` with moisture/snowpack followed by `soilTemperature0cm <= 0.5°C`.
  - `HARD_SNOWPACK_ICE`: `soilTemperature0cm <= -3.0°C` with snowpack (`snowDepthM >= 0.02` or prior 36h `snowfallCm >= 0.5`).
- **Monotonic vehicle matrix (`turnBackClock.ts`):**
  - `2WD_HATCH`: `CAUTION >= 28`, `4X4_ONLY >= 50`, `DO_NOT_CROSS >= 74`.
  - `2WD_SUV`: `CAUTION >= 34`, `4X4_ONLY >= 58`, `DO_NOT_CROSS >= 78`.
  - `AWD_4X4`: `CAUTION >= 40`, `4X4_ONLY >= 68`, `DO_NOT_CROSS >= 82`.
  - `snowChains: true` shifts `4X4_ONLY` by `+8` without changing `DO_NOT_CROSS` (`>= 82`) or overriding `ROAD_BLOCKED`.
- **Safe Turn-Back Clock & Safe Alternative:** Applies `1.4×` descent buffer floored to 15-minute IST intervals and selects the highest lower-elevation checkpoint remaining `GO` or `CAUTION` for at least 2 consecutive hours.
- **Staleness decay & `ROAD_OPEN` invariant (`reportDecay.ts`):** `FRESH (< 120m)` weight `1.0`, `AGING (120–360m)` weight `0.5`, `STALE (> 360m)` weight `0.0`. `ROAD_OPEN` contributes `0` risk reduction and never downgrades severe weather or police verdicts.

---

## 7. Fail-Closed Cedar Policy Model & Failure Handling

1. **Entity-level authorization (`packages/advisor/src/cedarGate.ts`):** Evaluates `policies/turnback.cedar` via `@cedar-policy/cedar-wasm/nodejs` using typed `Vehicle` (`principal.vehicle`) and `CorridorVerdict` (`resource.verdict`, `resource.alternativeVerdict`) entities. Policy text is split via `policySetTextToParts` so diagnostics report exact `@id(...)` rule names (`forbid-do-not-cross`, `forbid-2wd-on-4x4-pass`, `permit-safe-crossing`, `permit-safe-alternative`). Includes a unit-tested `EMBEDDED_TURNBACK_CEDAR_POLICY` fallback (`cedarPolicyFallback.ts`) for serverless/CJS bundles.
2. **Strands `BeforeToolCallEvent` hook (`packages/advisor/src/turnbackAdvisor.ts`):** Intercepts `recommend_crossing`, `recommend_safe_alternative`, and any unexpected tool call before execution, canceling denied calls and recording every decision in `cedarAudit`.
3. **Failure handling summary:**
   - **OSRM down/timeout (`>5s`):** Graceful `1.35×` geodesic fallback with explicit `routingSource: "GEODESIC_FALLBACK"`.
   - **Elevation API failure (`>6s`):** Linear elevation interpolation between origin and destination.
   - **Open-Meteo forecast failure (`>8s`):** Returns `HTTP 502` (`weather_upstream_unavailable` or `route_planning_unavailable`) rather than inventing weather.
   - **Geocoding failure (`>6s`):** Returns `HTTP 502 geocoding_unavailable`.
   - **Advisor LLM unset:** Returns `HTTP 200` with `advisorMode: "CEDAR_POLICY_ONLY"` and live Cedar audit results.
   - **Advisor LLM error, timeout (`>10s`), or unsafe prose (`validateAdvisorOutput`):** Fails closed with `HTTP 503 advisor_unavailable` alongside the deterministic Turn-Back verdict and Cedar audit trace.
   - **Unknown route or mismatched custom corridor/evaluation ID:** Returns `404 route_not_found` or `400 corridor_evaluation_mismatch`.
