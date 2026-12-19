# TurnBack

A valley forecast can look mild while the upper stretch of a mountain pass is approaching a freeze. TurnBack models conditions checkpoint by checkpoint across five Himalayan corridors and asks a second question — **how much time would the return journey take?**

![TurnBack route profile and winter risk dashboard](docs/screenshots/turnback-desktop.png)

[Mobile view](docs/screenshots/turnback-mobile.png) · [Architecture](docs/ARCHITECTURE.md) · [Design decisions](docs/DECISIONS.md) · [Deployment](docs/DEPLOYMENT.md)

> This prototype estimates risk from weather data. It cannot observe ice on the asphalt or confirm a road is open. Follow local authorities, posted closures and on-site instructions.

## Replay Manali–Sissu

Use Node.js 22+ and npm. The local replay runs without an AWS account or language model key. Copy [.env.example](.env.example) to `.env.local` and run from the workspace root.

```sh
npm ci
npm run build
npm run start --workspace=@turnback/web
```

Open the [December 6 replay](http://localhost:3000/?corridor=manali-sissu&mode=dec6_replay&vehicle=2WD_HATCH&depart=9). Move the time control and watch which checkpoint changes the corridor verdict first. Then switch the vehicle class while keeping the departure time fixed.

**December 6 Replay** and **Barrier Demo** are historical scenarios for Manali–Sissu only. The [replay fixture](packages/core/src/fixtures/dec6AtalReplay.ts) makes it possible to inspect the same inputs on each run.

## How the clock works

The [corridor evaluator](packages/core/src/evaluateCorridor.ts) combines checkpoint weather, vehicle settings and field reports. The [clock](packages/core/src/turnBackClock.ts) looks for an unsafe time slot, reserves 1.4 times the maximum descent duration and rounds the result down to a quarter hour.

For example, suppose a **fictional replay** first crosses the threshold at 17:00 and the longest descent takes 50 minutes.

| Calculation | Result |
|---|---:|
| Reserve 1.4 × 50 minutes | 70 minutes |
| Subtract from 17:00 | 15:50 |
| Round down to the previous quarter hour | **15:45** |

If the upper pass is already unsafe at departure, the function returns no cutoff. The multiplier is a modeling assumption. The example illustrates the arithmetic only.

## Follow a decision through the code

- [Black-ice engine](packages/core/src/blackIceEngine.ts) scores individual checkpoints.
- [Report decay](packages/core/src/reportDecay.ts) reduces the influence of older observations.
- [Cedar gate](packages/advisor/src/cedarGate.ts) applies policy to the advisor. The optional language layer adds prose, and the [output validator](packages/advisor/src/outputValidator.ts) checks for claims such as guaranteed safety.
- [API handlers](apps/api/src/handlers/) expose evaluations and reports. Serverless memory can reset between instances, so persistent reports require external storage.

## Verify a change

```sh
npm run verify
```

This runs type checks, linting, formatting checks, Vitest and the workspace build. See [project status](docs/STATUS.md) for additional context.

Weather data by [Open-Meteo](https://open-meteo.com/) (CC BY 4.0).

## AI Tool Disclosure (Winter Hacks Rulebook Section 03)

- **Google Antigravity:** Used for repository scaffolding, autonomous TypeScript/Next.js/AWS CDK implementation, Vitest test execution, Browser Subagent UI verification, and verification tooling.
- **Gemini:** Used for problem research, physics/architecture design, technical specification authoring, and step-by-step code review.
- **Open-Source Packages:** Full dependency list is declared in [`package.json`](package.json) and workspace manifests, including `@strands-agents/sdk`, `@cedar-policy/cedar-wasm`, `three`, `next`, `zod`, and `aws-cdk-lib`.

- **ChatGPT Codex:** Revised the README and checked the walkthrough against the source.

## License

[MIT](LICENSE)
