---
name: turnback-aws-guardrails
description: Enforces TurnBack AWS serverless architecture, ap-south-1 region constraints, DynamoDB idempotency, Bedrock APAC Nova Lite inference profile, and fail-closed Cedar security for apps/api, packages/advisor, and infrastructure.
---

# TurnBack AWS & Security Guardrails

Apply this skill whenever editing `apps/api`, `packages/advisor`, SAM/CloudFormation templates, or AWS SDK integration code.

## Hard Rules

1. **Region & Serverless Cost/Quota Safety:**
   - Target AWS region: `ap-south-1` (Mumbai).
   - Runtime: Lambda ARM64 (`arm64`) on Node.js 22 (`nodejs22.x`).
   - **NEVER** configure `ReservedConcurrentExecutions` or `ProvisionedConcurrency` on Lambda functions (protects account concurrency quotas and avoids fixed costs).
   - Use single-table DynamoDB (`TurnBackTable`) with TTL enabled for weather cache and report expiry—no RDS, no Step Functions, no SQS/DLQ unless explicitly approved.

2. **DynamoDB Idempotency & Rate Limiting:**
   - `POST /reports` MUST enforce idempotency using DynamoDB `ConditionExpression` (e.g., `attribute_not_exists(PK)`) keyed by client/request idempotency token, returning clean idempotent conflict/replay semantics rather than duplicate writes.
   - Enforce per-client/corridor rate limiting (5 reports/hour) cleanly in DynamoDB without silent bypasses.

3. **Bedrock & Strands Advisor Fail-Closed Rules:**
   - Bedrock model ID: `apac.amazon.nova-lite-v1:0` (APAC cross-region inference profile, never bare un-prefixed Nova IDs in `ap-south-1` without profile support).
   - Guard all Strands TypeScript agent tool calls and advisory actions with AWS Cedar (`@strands-agents/sdk/vended-interventions/cedar` + `policies/turnback.cedar`).
   - **Fail-Closed & No Silent Fallbacks:** If Cedar denies an action, policy loading fails, or Bedrock is unreachable/throttled, return explicit HTTP `503` with `{ error: "advisor_unavailable", ... }`. NEVER silently swallow errors or fabricate synthetic LLM advice on failure.

4. **Secrets & IAM Hygiene:**
   - Zero hardcoded AWS credentials, account IDs, or API keys in source or templates.
   - Read runtime configuration from environment variables (`AWS_REGION`, `TURNBACK_TABLE_NAME`, `BEDROCK_MODEL_ID`) with least-privilege IAM policies scoped to `TurnBackTable` and `bedrock:InvokeModel*` on the Nova Lite inference profile.
