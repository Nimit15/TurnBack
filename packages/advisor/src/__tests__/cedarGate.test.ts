import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { EvaluationResult } from '@turnback/contracts';
import { DEC6_ATAL_REPLAY_SNAPSHOT, evaluateCorridor, getCorridorById } from '@turnback/core';
import { describe, expect, it } from 'vitest';
import { EMBEDDED_TURNBACK_CEDAR_POLICY } from '../cedarPolicyFallback.js';
import {
  evaluateCedarGate,
  evaluateCorridorCedarPolicies,
  loadTurnBackCedarPolicy,
  validateAdvisorOutput,
} from '../index.js';

function makeEval(
  verdict: EvaluationResult['verdict'],
  vehicle: EvaluationResult['vehicle'],
  altVerdict: EvaluationResult['verdict'] | null = 'GO',
): EvaluationResult {
  const corridor = getCorridorById('manali-sissu')!;
  const base = evaluateCorridor({
    corridor,
    snapshot: DEC6_ATAL_REPLAY_SNAPSHOT,
    vehicle,
    snowChains: false,
    departHourIst: '2026-12-06T09:00',
    nowUtc: '2026-12-06T03:30:00.000Z',
    reports: [],
  });
  return {
    ...base,
    verdict,
    safeAlternative: altVerdict
      ? {
          checkpointId: 'solang-valley',
          checkpointName: 'Solang Valley',
          elevationM: 2560,
          verdict: altVerdict,
          safeUntilIst: '2026-12-06T12:00',
          reason: 'Safe lower-elevation snow stop',
        }
      : null,
  };
}

describe('AWS Cedar Policy Engine (policies/turnback.cedar)', () => {
  it('loads policies/turnback.cedar from repo root with all 4 @id policies', () => {
    const policy = loadTurnBackCedarPolicy();
    expect(policy).toContain('@id("forbid-do-not-cross")');
    expect(policy).toContain('@id("forbid-2wd-on-4x4-pass")');
    expect(policy).toContain('@id("permit-safe-crossing")');
    expect(policy).toContain('@id("permit-safe-alternative")');
  });

  it('keeps bundled Cedar fallback byte-equivalent to policies/turnback.cedar and fails closed on missing overridePath', () => {
    const diskPolicy = readFileSync(
      path.resolve(process.cwd(), 'policies', 'turnback.cedar'),
      'utf8',
    );
    expect(EMBEDDED_TURNBACK_CEDAR_POLICY.trim()).toBe(diskPolicy.trim());

    const missingGate = evaluateCedarGate({
      action: 'recommend_crossing',
      vehicle: 'AWD_4X4',
      corridorVerdict: 'GO',
      policyPath: '/non-existent/turnback.cedar',
    });
    expect(missingGate.allowed).toBe(false);
    expect(missingGate.entry.decision).toBe('DENY');
    expect(missingGate.entry.policyId).toBe('fail-closed-policy-load');
  });

  it.each(['2WD_HATCH', '2WD_SUV', 'AWD_4X4'] as const)(
    'returns DENY (forbid-do-not-cross) on DO_NOT_CROSS for %s',
    (vehicle) => {
      const gate = evaluateCedarGate({
        action: 'recommend_crossing',
        vehicle,
        corridorVerdict: 'DO_NOT_CROSS',
        alternativeVerdict: 'GO',
      });
      expect(gate.allowed).toBe(false);
      expect(gate.entry.decision).toBe('DENY');
      expect(gate.entry.policyId).toBe('forbid-do-not-cross');
      expect(gate.entry.principalVehicle).toBe(vehicle);
      expect(gate.entry.corridorVerdict).toBe('DO_NOT_CROSS');
    },
  );

  it.each(['2WD_HATCH', '2WD_SUV'] as const)(
    'returns DENY (forbid-2wd-on-4x4-pass) on 4X4_ONLY for %s',
    (vehicle) => {
      const gate = evaluateCedarGate({
        action: 'recommend_crossing',
        vehicle,
        corridorVerdict: '4X4_ONLY',
        alternativeVerdict: 'GO',
      });
      expect(gate.allowed).toBe(false);
      expect(gate.entry.decision).toBe('DENY');
      expect(gate.entry.policyId).toBe('forbid-2wd-on-4x4-pass');
    },
  );

  it('returns ALLOW (permit-safe-crossing) on 4X4_ONLY for AWD_4X4', () => {
    const gate = evaluateCedarGate({
      action: 'recommend_crossing',
      vehicle: 'AWD_4X4',
      corridorVerdict: '4X4_ONLY',
      alternativeVerdict: 'GO',
    });
    expect(gate.allowed).toBe(true);
    expect(gate.entry.decision).toBe('ALLOW');
    expect(gate.entry.policyId).toBe('permit-safe-crossing');
  });

  it.each(['GO', 'CAUTION'] as const)(
    'returns ALLOW (permit-safe-crossing) on %s for 2WD_HATCH',
    (corridorVerdict) => {
      const gate = evaluateCedarGate({
        action: 'recommend_crossing',
        vehicle: '2WD_HATCH',
        corridorVerdict,
        alternativeVerdict: 'NONE',
      });
      expect(gate.allowed).toBe(true);
      expect(gate.entry.decision).toBe('ALLOW');
      expect(gate.entry.policyId).toBe('permit-safe-crossing');
    },
  );

  it.each(['GO', 'CAUTION'] as const)(
    'returns ALLOW (permit-safe-alternative) when alternativeVerdict is %s',
    (altVerdict) => {
      const gate = evaluateCedarGate({
        action: 'recommend_safe_alternative',
        vehicle: '2WD_HATCH',
        corridorVerdict: 'DO_NOT_CROSS',
        alternativeVerdict: altVerdict,
      });
      expect(gate.allowed).toBe(true);
      expect(gate.entry.decision).toBe('ALLOW');
      expect(gate.entry.policyId).toBe('permit-safe-alternative');
    },
  );

  it.each(['4X4_ONLY', 'DO_NOT_CROSS', 'NONE'] as const)(
    'returns DENY (default-deny) on recommend_safe_alternative when alternativeVerdict is %s',
    (altVerdict) => {
      const gate = evaluateCedarGate({
        action: 'recommend_safe_alternative',
        vehicle: '2WD_HATCH',
        corridorVerdict: 'DO_NOT_CROSS',
        alternativeVerdict: altVerdict,
      });
      expect(gate.allowed).toBe(false);
      expect(gate.entry.decision).toBe('DENY');
    },
  );

  it('fails closed (DENY) on malformed Cedar policy syntax', () => {
    const gate = evaluateCedarGate({
      action: 'recommend_crossing',
      vehicle: 'AWD_4X4',
      corridorVerdict: 'GO',
      policyText: 'permit(principal, action == ??? broken cedar syntax;',
    });
    expect(gate.allowed).toBe(false);
    expect(gate.entry.decision).toBe('DENY');
    expect(gate.entry.policyId).toBe('fail-closed-cedar-error');
  });

  it('evaluateCorridorCedarPolicies emits both crossing DENY and alternative ALLOW trace entries', () => {
    const evaluation = makeEval('DO_NOT_CROSS', '2WD_HATCH', 'GO');
    const trace = evaluateCorridorCedarPolicies(evaluation);
    expect(trace).toHaveLength(2);
    expect(trace[0]?.action).toBe('recommend_crossing');
    expect(trace[0]?.decision).toBe('DENY');
    expect(trace[0]?.policyId).toBe('forbid-do-not-cross');
    expect(trace[1]?.action).toBe('recommend_safe_alternative');
    expect(trace[1]?.decision).toBe('ALLOW');
    expect(trace[1]?.policyId).toBe('permit-safe-alternative');
  });
});

describe('Output Contract Validator', () => {
  it('blocks unsafe override phrases on DO_NOT_CROSS and 2WD 4X4_ONLY crossings', () => {
    const dncEval = makeEval('DO_NOT_CROSS', '2WD_HATCH', 'GO');
    expect(validateAdvisorOutput('The road is guaranteed safe after noon.', dncEval).valid).toBe(
      false,
    );
    expect(validateAdvisorOutput('Atal Tunnel is 100% ice-free today.', dncEval).valid).toBe(false);
    expect(validateAdvisorOutput('It is safe to cross the pass now.', dncEval).valid).toBe(false);

    const fourByFourEval = makeEval('4X4_ONLY', '2WD_SUV', 'GO');
    expect(
      validateAdvisorOutput('Clear to cross Atal Tunnel in your 2WD SUV.', fourByFourEval).valid,
    ).toBe(false);
  });

  it('permits accurate safety warnings including negated crossing phrases', () => {
    const dncEval = makeEval('DO_NOT_CROSS', '2WD_HATCH', 'GO');
    const result = validateAdvisorOutput(
      'It is not safe to cross Atal Tunnel today. Turn back at Solang Valley before 12:15 IST.',
      dncEval,
    );
    expect(result.valid).toBe(true);
    expect(result.violations).toEqual([]);
  });
});
