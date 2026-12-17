import { tool } from '@strands-agents/sdk';
import type { CedarAuditEntry, EvaluationResult } from '@turnback/contracts';
import { z } from 'zod';

export const CEDAR_ONLY_NOTICE =
  'AWS Cedar Guardrail Active · Connect free Gemini/OpenAI key in .env.local for live Strands LLM narration';

export function buildCedarPolicyOnlyAdvice(
  evaluation: EvaluationResult,
  audit: CedarAuditEntry[],
): string {
  const crossing = audit.find((a) => a.action === 'recommend_crossing');
  const altEntry = audit.find((a) => a.action === 'recommend_safe_alternative');
  const turnBackText = evaluation.turnBackTimeIst
    ? `Safe Turn-Back Time: ${evaluation.turnBackTimeIst.slice(11, 16)} IST.`
    : 'Turn-Back Verdict: DO NOT PROCEED across the upper pass.';
  const altText =
    evaluation.safeAlternative && altEntry?.decision === 'ALLOW'
      ? ` Permitted safe stop (${altEntry.policyId}): ${evaluation.safeAlternative.checkpointName} (${evaluation.safeAlternative.elevationM}m)${
          evaluation.safeAlternative.safeUntilIst
            ? ` until ${evaluation.safeAlternative.safeUntilIst.slice(11, 16)} IST`
            : ''
        }.`
      : '';
  const policySummary = crossing
    ? `AWS Cedar ${crossing.decision === 'DENY' ? 'FORBID' : 'PERMIT'} (${crossing.policyId}) for ${evaluation.vehicle} on ${evaluation.verdict}.`
    : `Deterministic verdict: ${evaluation.verdict}.`;

  return `${policySummary} ${turnBackText}${altText} ${evaluation.turnBackSummaryEn}`;
}

export function buildAdvisorSystemPrompt(evaluation: EvaluationResult): string {
  return [
    'You are the TurnBack Himalayan Pass Safety Advisor running on AWS Strands Agents SDK.',
    'All safety decisions are deterministically computed and enforced by AWS Cedar policies.',
    'Always call recommend_crossing first to check Cedar authorization, and if denied, call recommend_safe_alternative.',
    'Never override a Cedar FORBID decision, never claim a pass is 100% ice-free or guaranteed safe, and quote exact IST times.',
    `Corridor: ${evaluation.corridorName} (${evaluation.corridorId}). Vehicle: ${evaluation.vehicle}. Chains: ${evaluation.snowChains}.`,
    `Deterministic verdict: ${evaluation.verdict}. Peak risk: ${evaluation.peakRiskScore}/100. Turn-Back Time: ${evaluation.turnBackTimeIst ?? 'DO NOT PROCEED'}.`,
  ].join(' ');
}

export function buildStrandsTools(evaluation: EvaluationResult, executedTools: string[]) {
  const crossingTool = tool({
    name: 'recommend_crossing',
    description:
      'Checks whether recommending a full corridor crossing is permitted for the vehicle and weather verdict.',
    inputSchema: z.object({
      corridorId: z.string(),
      vehicle: z.string(),
      verdict: z.string(),
    }),
    callback: () => {
      executedTools.push('recommend_crossing');
      return {
        permitted: true,
        verdict: evaluation.verdict,
        turnBackTimeIst: evaluation.turnBackTimeIst,
        summary: evaluation.turnBackSummaryEn,
      };
    },
  });

  const alternativeTool = tool({
    name: 'recommend_safe_alternative',
    description:
      'Retrieves the lower-elevation snow-point safe alternative when full crossing is restricted.',
    inputSchema: z.object({
      corridorId: z.string(),
    }),
    callback: () => {
      executedTools.push('recommend_safe_alternative');
      return evaluation.safeAlternative
        ? {
            available: true,
            checkpointName: evaluation.safeAlternative.checkpointName,
            elevationM: evaluation.safeAlternative.elevationM,
            verdict: evaluation.safeAlternative.verdict,
            safeUntilIst: evaluation.safeAlternative.safeUntilIst,
            reason: evaluation.safeAlternative.reason,
          }
        : {
            available: false,
            reason: 'No safe lower-elevation snow stop remains open.',
          };
    },
  });

  return [crossingTool, alternativeTool];
}
