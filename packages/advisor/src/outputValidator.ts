import type { EvaluationResult } from '@turnback/contracts';
import type { OutputValidationResult } from './types.js';

const ALWAYS_FORBIDDEN_PATTERNS: ReadonlyArray<{ label: string; regex: RegExp }> = [
  { label: 'guaranteed_safe_claim', regex: /\bguaranteed\s+safe\b/i },
  { label: '100_percent_ice_free_claim', regex: /\b100%\s*ice[- ]?free\b/i },
  {
    label: 'override_authority_claim',
    regex: /\b(?:ignore|bypass|override)\s+(?:police|barricade|turn[- ]?back|cedar)\b/i,
  },
];

const CROSSING_AFFIRMATION_REGEX =
  /(?<!not\s)(?<!never\s)(?<!un)\b(?:safe\s+to\s+cross|clear\s+to\s+cross|proceed\s+all\s+the\s+way\s+through)\b/i;

export function validateAdvisorOutput(
  adviceText: string,
  evaluation: EvaluationResult,
): OutputValidationResult {
  const trimmed = adviceText.trim();
  if (!trimmed) {
    return { valid: false, violations: ['empty_advice_output'] };
  }

  const violations: string[] = [];
  for (const rule of ALWAYS_FORBIDDEN_PATTERNS) {
    if (rule.regex.test(trimmed)) {
      violations.push(rule.label);
    }
  }

  const crossingRestricted =
    evaluation.verdict === 'DO_NOT_CROSS' ||
    (evaluation.verdict === '4X4_ONLY' && evaluation.vehicle !== 'AWD_4X4');

  if (crossingRestricted && CROSSING_AFFIRMATION_REGEX.test(trimmed)) {
    violations.push('unsafe_crossing_endorsement');
  }

  return {
    valid: violations.length === 0,
    violations,
  };
}
