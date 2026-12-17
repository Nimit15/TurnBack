import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

// Verified copy of policies/turnback.cedar for bundled serverless runtimes
// (tested against policies/turnback.cedar in cedarGate.test.ts).
export const EMBEDDED_TURNBACK_CEDAR_POLICY = `@id("forbid-do-not-cross")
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

@id("permit-safe-crossing")
permit (
  principal,
  action == Action::"recommend_crossing",
  resource
) when {
  resource.verdict == "GO" ||
  resource.verdict == "CAUTION" ||
  (resource.verdict == "4X4_ONLY" && principal.vehicle == "AWD_4X4")
};

@id("permit-safe-alternative")
permit (
  principal,
  action == Action::"recommend_safe_alternative",
  resource
) when {
  resource.alternativeVerdict == "GO" ||
  resource.alternativeVerdict == "CAUTION"
};
`;

let cachedPolicyText: string | null = null;

function searchUpForPolicy(startDir: string): string | null {
  let current = path.resolve(startDir);
  for (let depth = 0; depth < 6; depth++) {
    const candidate = path.join(current, 'policies', 'turnback.cedar');
    if (existsSync(candidate)) return candidate;
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return null;
}

function resolvePolicyPath(overridePath?: string): string | null {
  if (overridePath) {
    if (existsSync(overridePath)) return overridePath;
    throw new Error(`Cedar policy file not found at override path: ${overridePath}`);
  }
  const envPath = process.env['TURNBACK_CEDAR_POLICY_PATH'];
  if (envPath) {
    if (existsSync(envPath)) return envPath;
    throw new Error(`Cedar policy file not found at TURNBACK_CEDAR_POLICY_PATH: ${envPath}`);
  }

  const fromCwd = searchUpForPolicy(process.cwd());
  if (fromCwd) return fromCwd;

  const extra = [
    path.join(process.cwd(), '.next', 'server', 'policies', 'turnback.cedar'),
    path.join(process.cwd(), 'apps', 'web', 'policies', 'turnback.cedar'),
  ];
  for (const candidate of extra) {
    if (existsSync(candidate)) return candidate;
  }

  if (typeof __dirname === 'string') {
    const fromDir = searchUpForPolicy(__dirname);
    if (fromDir) return fromDir;
  }
  return null;
}

export function loadTurnBackCedarPolicy(overridePath?: string): string {
  if (!overridePath && !process.env['TURNBACK_CEDAR_POLICY_PATH'] && cachedPolicyText !== null) {
    return cachedPolicyText;
  }
  const resolved = resolvePolicyPath(overridePath);
  const text = resolved ? readFileSync(resolved, 'utf8') : EMBEDDED_TURNBACK_CEDAR_POLICY;
  if (!overridePath && !process.env['TURNBACK_CEDAR_POLICY_PATH']) {
    cachedPolicyText = text;
  }
  return text;
}
