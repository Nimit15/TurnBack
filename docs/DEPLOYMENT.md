# TurnBack Deployment Guide (Vercel Hobby & AWS CDK Blueprint)

## 1. Zero-Card Public HTTPS Deployment on Vercel Hobby (Active Track)

TurnBack runs full-stack from a single Next.js origin (`apps/web`), serving both the 3D UI and the `/api/[...path]` Node.js Route Handler bridge (`@turnback/api` + `@turnback/advisor` + `@cedar-policy/cedar-wasm`).

### Vercel Project Settings

- **Framework Preset:** `Next.js`
- **Root Directory:** `apps/web`
- **Install Command:** `npm install` (auto-detected from the monorepo root)
- **Build Command:** `npm run build`
- **Node.js Version:** `22.x`

### Environment Variables (All Optional)

| Variable                   | Required | Default / Behavior                                                                                                                                                             |
| -------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `NEXT_PUBLIC_API_BASE_URL` | No       | Defaults to `/api` (same-origin Next.js API bridge). Set to an AWS API Gateway URL only when targeting external AWS Lambda backend.                                            |
| `GEMINI_API_KEY`           | No       | Enables live `GoogleModel` (`@strands-agents/sdk/models/google`). When omitted, `/api/corridors/:id/advise` evaluates real AWS Cedar policies and returns `CEDAR_POLICY_ONLY`. |
| `OPENAI_API_KEY`           | No       | Enables `OpenAIModel` (`@strands-agents/sdk/models/openai`) if `GEMINI_API_KEY` is unset.                                                                                      |
| `OPENAI_BASE_URL`          | No       | Optional OpenAI-compatible gateway base URL.                                                                                                                                   |

### Honest Serverless Storage Note

When running on Vercel (`VERCEL=1`), `/api/*` uses in-memory `LocalStorageRepository` and transparently reports `storageBackend: "SERVERLESS_MEMORY"` across `/api/health`, `/api/corridors/:id/evaluate`, and `/api/corridors/:id/reports`.

## 2. AWS Cloud IaC Blueprint (`infra/`)

The deploy-ready `ap-south-1` AWS CDK v2 stack (`TurnBackTable` DynamoDB + EventBridge 30-min Ingestor Lambda + API Gateway v2 + Bedrock Nova Lite Advisor Lambda) remains intact and verified:

```bash
npm run synth --workspace=@turnback/infra
```
