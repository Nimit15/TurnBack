---
name: turnback-alpine-ui
description: Enforces the TurnBack minimal obsidian alpine editorial and interactive 3D spatial UI system, Three.js pass terrain with live 0°C freezing-level plane, graceful 2D SVG fallback, semantic risk badges, mandatory meteorological attributions, and Browser Subagent verification in apps/web.
---

# TurnBack Minimal Obsidian Alpine & 3D Spatial UI Standards

Apply this skill whenever editing `apps/web` or Pocket Card HTML output.

## Design System & Visual Rules

1. **Minimal Obsidian Alpine Palette & Typography:**
   - Primary surfaces: `#090B0E` (3D stage / primary canvas) and `#0D1117` (telemetry & inspector rail), separated by crisp `1px` hairlines (`border-white/[0.08]`).
   - Floating HUD controls over the 3D stage use restrained frosted glass: `bg-[#0B0F14]/75 backdrop-blur-md border border-white/[0.08]`.
   - Typography: `Plus Jakarta Sans` (UI & headings) paired with `JetBrains Mono` (`tabular-nums`) for elevations, IST timestamps, temperatures, risk scores (0–100), and the **Safe Turn-Back Time (IST)** clock.
   - Semantic risk colors ONLY (never decorative):
     - `GO` / Clear: Emerald (`#10B981`)
     - `CAUTION` / Watch: Amber (`#F59E0B`)
     - `4X4_ONLY` / Chains Recommended: Orange (`#F97316`)
     - `DO_NOT_CROSS` / Turn Back: Crimson (`#EF4444`)
   - Frosted Cyan (`#38BDF8`) is reserved strictly for the **`0°C` Freezing Level** plane, altitude markers, and active telemetry highlights.

2. **Procedural Interactive 3D Himalayan Terrain + 2D Fallback:**
   - Render the active corridor as a procedural Three.js (`three`) sculpted alpine ridge & valley (`MountainPass3D` + pure geometry helper `buildCorridorTerrain.ts`).
   - Avoid `@react-three/fiber`, `@react-three/drei`, Mapbox, or Leaflet so React 19 compatibility and zero external tile dependencies remain rock-solid under `output: "export"`.
   - Keep terrain mesh resolution sensible (`64×48` segments) and cap `devicePixelRatio` at `Math.min(window.devicePixelRatio, 2)` for crisp performance even under software WebGL.
   - Render:
     - Procedural alpine ridge terrain with elevation-graded obsidian matte shading, subtle contour/wireframe texture, and `FogExp2` blending seamlessly into `#090B0E`.
     - Color-coded `CatmullRomCurve3` + `TubeGeometry` highway ribbon reflecting each checkpoint-hour verdict.
     - Vertical checkpoint altitude pins with projected crisp HTML overlay labels (Checkpoint Name, Elevation, and `No Signal` indicator when `hasMobileNetwork === false`).
     - Signature **animated translucent `0°C Freezing Level` plane** (`lerp` vertical interpolation as the user scrubs `06:00 → 22:00 IST`).
     - Restrained atmospheric `THREE.Points` snow particles scaled to `snowfallCm`.
   - Always detect WebGL availability upfront and provide an instant **`3D | 2D`** segmented toggle falling back cleanly to `ElevationSvgChart` / `ElevationMobileList`.
   - Dispose all Three.js geometries, materials, and `WebGLRenderer` on unmount or corridor change.

3. **Above-the-Fold Spatial Editorial Layout (`1440×900` & `390×844`):**
   - Ultra-slim single-row top bar (~56px) with a floating corridor dropdown popover (zero native grey horizontal scrollbars), segmented demo mode switcher (`Live` · `Dec 6 Replay` · `Barrier Demo`), `EN | हिं` toggle, and `Offline Card` action.
   - On desktop (`1440×900`), the **Top Bar + 3D Mountain Stage + Floating Verdict & Turn-Back Clock + Time Scrubber + Right Telemetry Rail** fit cleanly above the fold.
   - Use fast, restrained `framer-motion` transitions (`150–220ms`) for verdict shifts, tab switches, and popovers—never bouncy or sluggish.

4. **Domain Clarity & Mandatory Disclaimers:**
   - Hero verdict centers on one unmistakable **Safe Turn-Back Time (IST)** for the selected corridor and vehicle (`2WD_HATCH`, `2WD_SUV`, `AWD_4X4`, `snowChains`).
   - Historical simulation (`Dec 6 Atal Tunnel Replay`) MUST carry an unmistakable `HISTORICAL REPLAY` badge so it cannot be mistaken for live weather.
   - Every view and Offline Pocket Card MUST include the Open-Meteo `CC BY 4.0` attribution and clear meteorological/road-safety disclaimer (advisory only; obey local BRO/police/SDM barriers).

5. **Mandatory Verification:**
   - Verify rendered pages with the Browser Subagent at both desktop (`1440×900`) and mobile (`390×844`) viewports, confirming non-blank WebGL `<canvas>`, `0` console errors, `0` horizontal overflow, smooth freezing-plane scrubbing, `3D | 2D` switch, all 3 demo modes, `POST /reports` duplicate retry (`201` → `200`), `EN | हिं`, and Offline Pocket Card download.
