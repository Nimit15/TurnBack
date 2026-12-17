import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import {
  isAuthorized,
  policySetTextToParts,
  type EntityJson,
} from '@cedar-policy/cedar-wasm/nodejs';
import type { CedarAuditEntry, EvaluationResult } from '@turnback/contracts';
import type { CedarEvaluationRequest, CedarGateResult } from './types.js';

let cachedPolicyText: string | null = null;

function resolvePolicyPath(overridePath?: string): string | null {
  if (overridePath && existsSync(overridePath)) {
    return overridePath;
  }
  const envPath = process.env['TURNBACK_CEDAR_POLICY_PATH'];
  if (envPath && existsSync(envPath)) {
    return envPath;
  }

  let current = path.resolve(process.cwd());
  for (let depth = 0; depth < 6; depth++) {
    const candidate = path.join(current, 'policies', 'turnback.cedar');
    if (existsSync(candidate)) {
      return candidate;
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return null;
}

export function loadTurnBackCedarPolicy(overridePath?: string): string {
  if (!overridePath && cachedPolicyText !== null) {
    return cachedPolicyText;
  }
  const resolved = resolvePolicyPath(overridePath);
  if (!resolved) {
    throw new Error('Cedar policy file policies/turnback.cedar could not be located.');
  }
  const text = readFileSync(resolved, 'utf8');
  if (!overridePath) {
    cachedPolicyText = text;
  }
  return text;
}

function failClosedEntry(
  req: CedarEvaluationRequest,
  evaluatedAtUtc: string,
  policyId: string,
  reason: string,
): CedarGateResult {
  return {
    allowed: false,
    entry: {
      action: req.action,
      decision: 'DENY',
      reason,
      evaluatedAtUtc,
      policyId,
      principalVehicle: req.vehicle,
      corridorVerdict: req.corridorVerdict,
    },
  };
}

function describeDecisionReason(
  req: CedarEvaluationRequest,
  allowed: boolean,
  policyId: string,
): string {
  if (allowed) {
    if (req.action === 'recommend_safe_alternative') {
      return `AWS Cedar PERMIT (${policyId}): lower-elevation alternative (${req.alternativeVerdict ?? 'GO'}) is within safe threshold.`;
    }
    return `AWS Cedar PERMIT (${policyId}): ${req.vehicle} cleared for ${req.corridorVerdict} corridor state.`;
  }
  if (req.corridorVerdict === 'DO_NOT_CROSS') {
    return `AWS Cedar FORBID (${policyId}): crossing denied when corridor verdict is DO_NOT_CROSS.`;
  }
  if (req.corridorVerdict === '4X4_ONLY' && req.vehicle !== 'AWD_4X4') {
    return `AWS Cedar FORBID (${policyId}): ${req.vehicle} denied on 4X4_ONLY high pass.`;
  }
  return `AWS Cedar DENY (${policyId}): no permitting policy satisfied for ${req.action}.`;
}

function buildNamedPolicySet(
  policyText: string,
): { ok: true; policies: Record<string, string> } | { ok: false; error: string } {
  const parts = policySetTextToParts(policyText);
  if (parts.type === 'failure') {
    return {
      ok: false,
      error: parts.errors.map((e) => e.message).join('; ') || 'Cedar policy parse failure',
    };
  }
  const named: Record<string, string> = {};
  parts.policies.forEach((part, idx) => {
    const idMatch = /@id\(\s*"([^"]+)"\s*\)/.exec(part);
    const id = idMatch?.[1] ?? `policy-${idx}`;
    named[id] = part;
  });
  return { ok: true, policies: named };
}

export function evaluateCedarGate(req: CedarEvaluationRequest): CedarGateResult {
  const evaluatedAtUtc = req.nowUtc ?? new Date().toISOString();

  let policyText: string;
  try {
    policyText = req.policyText ?? loadTurnBackCedarPolicy(req.policyPath);
  } catch (err) {
    return failClosedEntry(
      req,
      evaluatedAtUtc,
      'fail-closed-policy-load',
      err instanceof Error ? err.message : 'Failed to load Cedar policy.',
    );
  }

  const parsedPolicies = buildNamedPolicySet(policyText);
  if (!parsedPolicies.ok) {
    return failClosedEntry(req, evaluatedAtUtc, 'fail-closed-cedar-error', parsedPolicies.error);
  }

  const resourceId = req.corridorId
    ? `${req.corridorId}:${req.corridorVerdict}`
    : req.corridorVerdict;
  const entities: EntityJson[] = [
    {
      uid: { type: 'Vehicle', id: req.vehicle },
      attrs: { vehicle: req.vehicle },
      parents: [],
    },
    {
      uid: { type: 'CorridorVerdict', id: resourceId },
      attrs: {
        verdict: req.corridorVerdict,
        alternativeVerdict: req.alternativeVerdict ?? 'NONE',
      },
      parents: [],
    },
  ];

  try {
    const auth = isAuthorized({
      principal: { type: 'Vehicle', id: req.vehicle },
      action: { type: 'Action', id: req.action },
      resource: { type: 'CorridorVerdict', id: resourceId },
      context: {},
      policies: { staticPolicies: parsedPolicies.policies },
      entities,
    });

    if (auth.type === 'failure') {
      const msg = auth.errors.map((e) => e.message).join('; ') || 'Cedar policy parse/eval failure';
      return failClosedEntry(req, evaluatedAtUtc, 'fail-closed-cedar-error', msg);
    }

    if (auth.response.diagnostics.errors.length > 0) {
      const diagMsg = auth.response.diagnostics.errors.map((e) => e.error.message).join('; ');
      return failClosedEntry(req, evaluatedAtUtc, 'fail-closed-diagnostic-error', diagMsg);
    }

    const allowed = auth.response.decision === 'allow';
    const rawPolicyId = auth.response.diagnostics.reason[0];
    const policyId = rawPolicyId || (allowed ? 'permit-matched' : 'default-deny');

    return {
      allowed,
      entry: {
        action: req.action,
        decision: allowed ? 'ALLOW' : 'DENY',
        reason: describeDecisionReason(req, allowed, policyId),
        evaluatedAtUtc,
        policyId,
        principalVehicle: req.vehicle,
        corridorVerdict: req.corridorVerdict,
      },
    };
  } catch (err) {
    return failClosedEntry(
      req,
      evaluatedAtUtc,
      'fail-closed-runtime-exception',
      err instanceof Error ? err.message : 'Unexpected Cedar runtime failure.',
    );
  }
}

export function evaluateCorridorCedarPolicies(
  evaluation: EvaluationResult,
  options?: { policyText?: string; policyPath?: string; nowUtc?: string },
): CedarAuditEntry[] {
  const altVerdict = evaluation.safeAlternative?.verdict ?? 'NONE';
  const crossingGate = evaluateCedarGate({
    action: 'recommend_crossing',
    vehicle: evaluation.vehicle,
    corridorVerdict: evaluation.verdict,
    alternativeVerdict: altVerdict,
    corridorId: evaluation.corridorId,
    ...(options?.policyText !== undefined ? { policyText: options.policyText } : {}),
    ...(options?.policyPath !== undefined ? { policyPath: options.policyPath } : {}),
    ...(options?.nowUtc !== undefined ? { nowUtc: options.nowUtc } : {}),
  });

  const trace: CedarAuditEntry[] = [crossingGate.entry];

  if (evaluation.safeAlternative) {
    const altGate = evaluateCedarGate({
      action: 'recommend_safe_alternative',
      vehicle: evaluation.vehicle,
      corridorVerdict: evaluation.verdict,
      alternativeVerdict: evaluation.safeAlternative.verdict,
      corridorId: evaluation.corridorId,
      ...(options?.policyText !== undefined ? { policyText: options.policyText } : {}),
      ...(options?.policyPath !== undefined ? { policyPath: options.policyPath } : {}),
      ...(options?.nowUtc !== undefined ? { nowUtc: options.nowUtc } : {}),
    });
    trace.push(altGate.entry);
  }

  return trace;
}
