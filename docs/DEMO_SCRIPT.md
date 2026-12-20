# TurnBack — 2:40 Demo Video Storyboard & Script

**Target Runtime:** `2:40` (strictly under the `3:00` Winter Hacks limit)
**Resolution:** `1920×1080` screen capture (clean browser window, bookmarks hidden, zoom `100%`)
**Audio:** Clear natural voiceover, no background music louder than `-24 dB` (optional none)

---

## Pre-Recording Checklist

- Open **Tab 1:** Live TurnBack URL (or `http://localhost:3000` if recording pre-deploy) at `Manali – Atal Tunnel – Sissu` (`2WD Hatch`, `09:00 IST`).
- Open **Tab 2:** Terminal ready at repo root to run `VERIFY_BASE_URL=<url> npm run verify:full` (or keep completed output scrolled cleanly for a 10s cut).
- Confirm system notifications are muted (`Do Not Disturb`).
- Test custom route `Srinagar` → `Gulmarg` once beforehand so caches are warm during recording.

---

## Storyboard & Voiceover Script

### Beat 1 — Hook & Why TurnBack Exists (`0:00 – 0:20`, 20s)

- **Visual:** Full screen on TurnBack landing view (`Manali – Atal Tunnel – Sissu`). Slowly hover over the `Safe Turn-Back Time (IST)` readout and the `0°C` freezing plane on the 3D topographic maquette.
- **Voiceover:**
  > "Between December 6 and 8, 2026, roughly 800 to 1,000 vehicles were stranded up to 36 hours near Atal Tunnel in sub-zero dead zones after afternoon meltwater froze into black ice. Town-level weather says Manali is fine, and map ETAs ignore descent cutoffs. TurnBack answers one question: what is the latest time you can still turn around safely for your vehicle?"

---

### Beat 2 — Custom Any-Route: `Srinagar → Gulmarg` (`0:20 – 0:55`, 35s)

- **Visual:** Click the search bar (`Origin city…`), type `Srinagar`, pick `Srinagar`. Type `Gulmarg`, pick `Gulmarg`. Click **Analyze**. Pause 2 seconds on the newly generated bright-daylight 3D maquette, pointing cursor at `49–50 km`, peak `2,671 m`, `OSRM road geometry · Copernicus 90m DEM`, and the Safe Turn-Back readout.
- **Voiceover:**
  > "TurnBack works on any mountain drive, not just hardcoded demos. Let's analyze Srinagar to Gulmarg. Behind the scenes, it geocodes via Open-Meteo, fetches driving geometry from OSRM with a geodesic fallback, samples 20 points against Copernicus 90-meter DEM elevation, locks the exact highest summit so uniform sampling never drops a pass, and pulls elevation-downscaled hourly weather. In under two seconds we get a live 3D topographic maquette, risk score, and turn-back clock."

---

### Beat 3 — Dec 6 Atal Tunnel Replay & `0°C` Freezing Plane (`0:55 – 1:35`, 40s)

- **Visual:** Click **Dec 6 Replay** in the top bar (or open the route menu and select the Dec 6 Case Study). Scrub the Heatmap Scrubber smoothly from `09:00` → `14:00` → `18:00 IST` so the translucent glacial-blue `0°C` freezing plane drops over Dhundi and South Portal while snowcaps brighten and the heatmap shifts crimson. Click **`4×4`** then back to **`2WD Hatch`** to show the Turn-Back Time jump (`12:15 IST` vs later slot for `4×4`). Briefly click **`2D`**, then back to **`3D`**, and toggle **`हिं`** → **`EN`**.
- **Voiceover:**
  > "Here is our historical case study: December 6 at Atal Tunnel. As I scrub from morning to evening, watch the zero-degree freezing plane descend across Dhundi and South Portal while the heatmap turns red. Risk is monotonic by drivetrain: a 2WD hatchback must turn back by 12:15 IST — including a 1.4x alpine descent buffer — while switching to 4×4 shifts the threshold safely. If WebGL isn't available, TurnBack drops cleanly to a 2D elevation profile, and the whole interface toggles between English and Hindi."

---

### Beat 4 — AWS Strands + Cedar `FORBID`/`PERMIT`, Road Reports & Offline Card (`1:35 – 2:15`, 40s)

- **Visual:**
  1. (`1:35–1:55`) In the right rail **Ask Advisor** tab, click the quick prompt `"Can I drive my 2WD hatchback to Sissu North Portal at 4 PM?"`. Scroll slightly so the **`AWS Cedar · FORBID (@forbid-do-not-cross)`** and **`PERMIT (@permit-safe-alternative)`** cards are crisp. Click **Safety & AWS** tab briefly for 2 seconds to show the policy trace.
  2. (`1:55–2:08`) Click **Road Reports**, submit a checkpoint report (`201 Created`), then click the duplicate retry button (`200 duplicateIgnored`) and point at the `STALE` / `Ignored for safety` indicator if loaded from **Load Sample Police Barrier**.
  3. (`2:08–2:15`) Click **Offline Card** in the top bar and open the downloaded standalone HTML pocket card for 3 seconds (print-ready, works with zero network).
- **Voiceover:**
  > "For safety advice, TurnBack runs AWS Strands Agents gated by AWS Cedar WASM inside a `BeforeToolCallEvent` hook. Ask if a 2WD hatchback can cross at 4 PM, and Cedar evaluates real `Vehicle` and `CorridorVerdict` entities — returning `FORBID` on `forbid-do-not-cross` while permitting a safe lower-elevation alternative. On Road Reports, stale reports decay to zero, `ROAD_OPEN` never overrides severe weather, and duplicate retries return HTTP 200 idempotently. Before entering a dead zone, drivers download a zero-dependency print-ready Offline Pocket Card."

---

### Beat 5 — Proof & Close (`2:15 – 2:40`, 25s)

- **Visual:** Switch to **Tab 2** showing the completed `npm run verify:full` summary table (`17` test files, `120/120` tests, `cdk synth` green, `8/8` stages `PASS`). Switch back to TurnBack desktop view for the final 5 seconds.
- **Voiceover:**
  > "Along with the active AWS Strands and Cedar runtime, the repo includes a synthesized AWS CDK v2 blueprint for ap-south-1 with DynamoDB single-table idempotency, EventBridge ingestion, and ARM64 Node 22 Lambdas. All 120 Vitest tests, CDK synthesis, and all 8 live verification stages pass — including 3-way parallel idempotency. Check out TurnBack on GitHub and try your own mountain route."

---

## Pacing Check

| Beat      | Window            | Duration   | Core Takeaway                                      |
| --------- | ----------------- | ---------- | -------------------------------------------------- |
| 1         | `0:00 – 0:20`     | `20s`      | Dec 6–8 problem & Turn-Back Clock value            |
| 2         | `0:20 – 0:55`     | `35s`      | Live custom `Srinagar → Gulmarg` routing           |
| 3         | `0:55 – 1:35`     | `40s`      | `Dec 6 Replay`, `0°C` plane, 2WD vs `4×4`          |
| 4         | `1:35 – 2:15`     | `40s`      | Cedar `FORBID`/`PERMIT`, idempotency, offline card |
| 5         | `2:15 – 2:40`     | `25s`      | `verify:full` (`120/120`, `8/8`) + close           |
| **Total** | **`0:00 – 2:40`** | **`160s`** | **20s margin under 3:00 cap**                      |
