---
name: turnback-deterministic-core
description: Enforces pure deterministic domain physics, strict Zod contracts, monotonic vehicle/risk invariants, and mandatory unit tests inside packages/core and packages/contracts.
---

# TurnBack Deterministic Core Guardrails

Apply this skill whenever editing `packages/contracts` or `packages/core`.

## Hard Rules

1. **Zero Side Effects & Zero External I/O in `packages/core`:**
   - NEVER import `node:fs`, `node:http`, `fetch`, `@aws-sdk/*`, `@strands-agents/*`, or any LLM/network/database module inside `packages/core`.
   - All functions in `packages/core` must be pure, deterministic, and accept explicit inputs (including `nowIso` / timestamps) so historical replays and unit tests are 100% reproducible.

2. **Strict Schema Contracts (`packages/contracts`):**
   - Validate all external inputs and corridor configurations with strict Zod schemas.
   - Use explicit enums/unions:
     - Vehicle classes: `2WD_HATCH | 2WD_SUV | AWD_4X4` plus boolean `snowChains`.
     - Risk bands: `0..100` integer/bounded score mapped monotonically to severity tiers.

3. **Non-Negotiable Safety Invariants:**
   - **Monotonic Vehicle Risk:** For identical meteorological inputs, `AWD_4X4` must never score higher risk than `2WD_SUV`, which must never score higher risk than `2WD_HATCH`, and `snowChains: true` must never increase risk vs `snowChains: false`.
   - **Crowdsourced Report Staleness & Asymmetry:** Apply exponential/step staleness decay to crowdsourced reports. A `"ROAD_OPEN"` (or optimistic) user report can **NEVER** downgrade severe meteorological risk (`>= HIGH` / black-ice / active snowfall / sub-freezing wet road). Adverse reports (`BLACK_ICE`, `ROAD_BLOCKED`, `CHAIN_CHECKPOINT`) can only escalate or confirm risk.
   - **IST Turn-Back Clock:** Compute Safe Turn-Back Time strictly in `Asia/Kolkata` (IST, UTC+05:30), returning an unmistakable safe return deadline or `"DO_NOT_PROCEED"` / `"TURN_BACK_NOW"` state when zero safe window exists.

4. **Mandatory Edge-Case Testing:**
   - Every change to risk scoring, staleness decay, or turn-back window calculation must include Vitest unit tests covering: boundary temperatures (`0°C`, wet-freeze transition), freezing-level drop below checkpoint elevation, missing/stale reports, `"ROAD_OPEN"` non-downgrade invariant, and monotonic vehicle ordering.
