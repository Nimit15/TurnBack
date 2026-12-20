# Building Fail-Closed Mountain Black-Ice Guardrails with AWS Strands Agents and AWS Cedar

_A 5-minute engineering breakdown of the three real design trade-offs behind [TurnBack](https://github.com/Nimit15/TurnBack) — an elevation-aware Himalayan winter pass planner built for Winter Hacks._

---

In December 2026, roughly 800–1,000 vehicles were stranded for up to 36 hours along the Manali–Atal Tunnel–Sissu corridor after afternoon meltwater refroze into black ice in sub-zero mobile dead zones. When building **TurnBack** to compute vehicle-specific Safe Turn-Back Times (`2WD Hatch`, `2WD SUV`, `4×4 / AWD`), we knew a chat wrapper around a weather API would be dangerous: LLMs happily smooth over contradictory forecasts or say _"proceed carefully"_ when a corridor is objectively unsafe.

Here are the three concrete engineering decisions that made TurnBack deterministic, fast, and fail-closed.

---

## 1. Why We Evaluated AWS Cedar in `BeforeToolCallEvent` Instead of the Vended Helper

We paired **AWS Strands Agents SDK (`@strands-agents/sdk` v1.29.0)** with **AWS Cedar (`@cedar-policy/cedar-wasm` v4.16.0)** so every crossing recommendation passes a formal authorization policy before execution:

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
```

Early in integration, we inspected Strands' vended `CedarAuthorization` helper (`@strands-agents/sdk/vended-interventions/cedar`) and hit two practical limits:

1. **Entity modeling:** The vended helper hardcodes `resource: { type: 'Resource', id: 'agent' }` with `entities: []` and forwards arguments inside `context.input`. That prevented writing clean, domain-readable policies over `principal.vehicle`, `resource.verdict`, and `resource.alternativeVerdict`.
2. **Auditability of policy IDs:** Passing raw multi-policy text directly to `@cedar-policy/cedar-wasm` caused the WASM evaluator to assign sequential IDs (`policy0`, `policy1`, …) instead of the authored `@id("forbid-do-not-cross")` labels.

**Our fix (`packages/advisor/src/cedarGate.ts`):**

- Hook Strands' `BeforeToolCallEvent` directly and construct real `Vehicle` and `CorridorVerdict` Cedar entities on every tool invocation (`recommend_crossing`, `recommend_safe_alternative`, or any unexpected tool name — which is denied fail-closed).
- Split `policies/turnback.cedar` via `policySetTextToParts` into a `Record<PolicyId, string>` keyed by `@id(...)` so `auth.response.diagnostics.reason` surfaces exact rule identifiers right in the UI audit trace.
- Avoid `@cedar-policy/mcp-schema-generator-wasm` and `import.meta.url` (with an embedded fallback string verified by unit tests against the `.cedar` file on disk) so AWS CDK's `esbuild` CJS Lambda bundling stays completely clean.

Even better: when no LLM API key is configured, `POST /advise` does not fake prose or silently bypass safety checks. It still runs real Cedar WASM authorization and returns `HTTP 200` with `advisorMode: "CEDAR_POLICY_ONLY"`. If a configured LLM errors, times out (`>10s`), or emits prohibited claims (like _"guaranteed safe"_), the endpoint fails closed with `HTTP 503 advisor_unavailable`.

---

## 2. Peak-Preserving Sampling with OSRM + Copernicus DEM GLO-90

Supporting only 5 hardcoded passes makes for a brittle demo. Adding custom `From → To` mountain routing (`POST /api/routes/plan`) using only free, keyless APIs surfaced a subtle bug immediately: **naive uniform sampling misses high passes**.

If you take 5 evenly spaced points along a 50 km mountain route, you can step right over the 3,100 m crest sitting between km 28 and km 34 — producing an unrealistically optimistic Turn-Back Time.

Our custom pipeline (`apps/api/src/services/customRoutePlanner.ts` + `packages/core/src/customCorridorBuilder.ts`) stays fast and accurate in four steps:

1. Fetch full driving geometry from **OSRM** (`5s` timeout), falling back deterministically to a `1.35×` Haversine geodesic path (`routingSource: "GEODESIC_FALLBACK"`) if OSRM drops.
2. Resample the polyline to `20` points and query **Copernicus DEM GLO-90** (`/v1/elevation`) in **one** batched HTTP call.
3. Run `selectPeakPreservingIndices(samples, 6)`: lock index `0` (start), `samples.length - 1` (destination), and `summitIndex` (the exact highest elevation across all 20 samples) _first_, then fill remaining slots by maximizing spacing against already chosen points (`minGap - |i - targetIdx| * 0.6`).
4. Fetch Open-Meteo `/v1/forecast` once with each checkpoint's exact DEM elevation so `temperature_2m` and `soil_temperature_0cm` reflect summit altitude rather than valley floor.

In tests and live verification (`Srinagar → Gulmarg`), this preserves the `2,671 m` crest every time with zero extra API round-trips.

---

## 3. Idempotent Concurrency & Safety-First Report Decay

Mountain passes have flaky connectivity, which means drivers hit **Retry** repeatedly when logging black-ice skids or police barricades. And when reports do land, outdated `"Road open"` notes can be worse than no data.

In `@turnback/api` and our AWS CDK `ap-south-1` blueprint (`DynamoDbStorageRepository` on `TurnBackTable`), we enforce two invariants:

- **Single-table atomic idempotency:** Field reports are stored under `PK = CORRIDOR#<corridorId>`, `SK = REPORT#<idempotencyKey>` with:
  ```text
  ConditionExpression: "attribute_not_exists(PK) AND attribute_not_exists(SK)"
  ```
  On `ConditionalCheckFailedException`, the handler fetches and returns the original record with `HTTP 200` and `duplicateIgnored: true`. Our `verify:full` suite fires 3 parallel requests with the same key and asserts exactly `1×201 + 2×200`.
- **Staleness decay + `ROAD_OPEN` invariant (`packages/core/src/reportDecay.ts`):** Reports decay cleanly (`FRESH <2h = 1.0`, `AGING 2–6h = 0.5`, `STALE >6h = 0.0`), and `ROAD_OPEN` carries zero risk-reduction delta — it can never downgrade a severe meteorological verdict or active police closure.

---

## Try It Locally (Zero AWS Account Required)

```bash
git clone https://github.com/Nimit15/TurnBack.git
cd TurnBack
npm install
npm run verify
npm run build && npm run start --workspace=@turnback/web
```

`npm run verify` runs TypeScript strict checks, ESLint, Prettier, `120/120` Vitest tests across `17` test files, and the workspace + Next.js production build. The full `ap-south-1` AWS CDK v2 blueprint lives in `infra/` (`npm run synth --workspace=@turnback/infra`).

---

_Weather data by [Open-Meteo (CC BY 4.0)](https://open-meteo.com/). Elevation data via Copernicus DEM GLO-90. Road geometry via OSRM / OpenStreetMap contributors. TurnBack produces meteorological risk estimates, not asphalt sensor readings — local police orders always supersede._
