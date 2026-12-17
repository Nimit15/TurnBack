---
name: turnback-alpine-ui
description: Enforces the TurnBack alpine-utility dark/slate design system, custom SVG elevation profile, semantic risk badges, mandatory meteorological attributions, and Browser Subagent visual verification in apps/web.
---

# TurnBack Alpine UI Standards

Apply this skill whenever editing `apps/web` or Pocket Card HTML output.

## Design System & Visual Rules

1. **Alpine-Utility Palette & Typography:**
   - Primary surfaces: `#0B1117` (canvas) and `#131B24` (elevated card/panel), crisp 1px slate borders, high-contrast off-white/slate text.
   - Use `font-variant-numeric: tabular-nums` (`tabular-nums`) for all elevations, temperatures, risk scores (0–100), timestamps, and the **Safe Turn-Back Time (IST)** countdown/clock.
   - Semantic risk badges only:
     - Low / Clear: Emerald (`#10B981` range)
     - Caution / Watch: Amber (`#F59E0B` range)
     - High / Chains Recommended: Orange (`#F97316` range)
     - Critical / Turn Back: Crimson (`#EF4444` range)

2. **Custom SVG Elevation & Freezing-Level Scrubber:**
   - Render the corridor elevation profile and live/hourly freezing-level line as a crisp custom responsive `<svg>`—NEVER pull in Mapbox, Leaflet, Recharts, or 3D WebGL libraries.
   - Scrubber interaction must smoothly inspect hourly IST slots and display checkpoint elevation vs. `freezing_level_height` and `temperature_2m`.

3. **Domain Clarity & Mandatory Disclaimers:**
   - Hero verdict centers on one unmistakable **Safe Turn-Back Time (IST)** for the selected corridor and vehicle (`2WD_HATCH`, `2WD_SUV`, `AWD_4X4`, `snowChains`).
   - Historical simulation (`Dec 6 Atal Tunnel Replay`) MUST carry an unmistakable `HISTORICAL REPLAY` badge so it can never be mistaken for live conditions.
   - Every view and Offline Pocket Card MUST include the Open-Meteo `CC BY 4.0` attribution and a clear meteorological/road-safety disclaimer (advisory only; obey local BRO/police/SDM barriers).
   - Zero generic SaaS/AI marketing fluff, hero stock illustrations, or login walls.

4. **Mandatory Verification:**
   - Verify rendered pages with the Browser Subagent at both desktop (`1440px`) and mobile (`390px`) viewports, checking for horizontal overflow, legible contrast, SVG alignment, and interactive scrubber/demo/Pocket Card states.
