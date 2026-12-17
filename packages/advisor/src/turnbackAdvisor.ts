import { Agent, BeforeToolCallEvent, type Message } from '@strands-agents/sdk';
import type { AdvisorResponse, CedarAuditEntry } from '@turnback/contracts';
import {
  CEDAR_ONLY_NOTICE,
  buildAdvisorSystemPrompt,
  buildCedarPolicyOnlyAdvice,
  buildStrandsTools,
} from './advisorTools.js';
import { evaluateCedarGate, evaluateCorridorCedarPolicies } from './cedarGate.js';
import { createAdvisorModelFromEnv } from './modelFactory.js';
import { validateAdvisorOutput } from './outputValidator.js';
import type { AdviseCorridorInput, AdviseCorridorOutcome, CedarAdvisorAction } from './types.js';

function extractMessageText(message: Message): string {
  return message.content
    .filter((block) => block.type === 'textBlock')
    .map((block) => block.text)
    .join('')
    .trim();
}

function mergeAuditTrace(
  hookEntries: CedarAuditEntry[],
  baselineEntries: CedarAuditEntry[],
): CedarAuditEntry[] {
  if (hookEntries.length === 0) {
    return baselineEntries;
  }
  const merged = [...hookEntries];
  for (const base of baselineEntries) {
    if (!merged.some((item) => item.action === base.action)) {
      merged.push(base);
    }
  }
  return merged;
}

export async function adviseCorridor(input: AdviseCorridorInput): Promise<AdviseCorridorOutcome> {
  const now = input.now ?? (() => new Date());
  const nowUtc = now().toISOString();
  const { evaluation } = input;

  const baselineAudit = evaluateCorridorCedarPolicies(evaluation, {
    ...(input.policyText !== undefined ? { policyText: input.policyText } : {}),
    nowUtc,
  });

  const selectedModel =
    input.modelOverride !== undefined ? input.modelOverride : createAdvisorModelFromEnv(input.env);

  if (!selectedModel) {
    const response: AdvisorResponse = {
      corridorId: evaluation.corridorId,
      advice: buildCedarPolicyOnlyAdvice(evaluation, baselineAudit),
      referencedTurnBackTimeIst: evaluation.turnBackTimeIst,
      referencedVerdict: evaluation.verdict,
      safeAlternative: evaluation.safeAlternative,
      cedarAudit: baselineAudit,
      modelId: 'cedar-policy-only',
      advisorMode: 'CEDAR_POLICY_ONLY',
      engineLabel: 'AWS Cedar 4.16 · Policy Gate Only (No LLM Key)',
      notice: CEDAR_ONLY_NOTICE,
      generatedAtUtc: nowUtc,
    };
    return { ok: true, statusCode: 200, response };
  }

  const hookAudit: CedarAuditEntry[] = [];
  const executedTools: string[] = [];
  const tools = buildStrandsTools(evaluation, executedTools);

  const agent = new Agent({
    model: selectedModel.model,
    tools,
    systemPrompt: buildAdvisorSystemPrompt(evaluation),
    printer: false,
    retryStrategy: null,
  });

  agent.addHook(BeforeToolCallEvent, (event) => {
    const toolName = event.toolUse.name;
    if (toolName !== 'recommend_crossing' && toolName !== 'recommend_safe_alternative') {
      event.cancel = `Denied by AWS Cedar fail-closed policy: unknown tool "${toolName}".`;
      return;
    }

    const action: CedarAdvisorAction = toolName;
    const gate = evaluateCedarGate({
      action,
      vehicle: evaluation.vehicle,
      corridorVerdict: evaluation.verdict,
      alternativeVerdict: evaluation.safeAlternative?.verdict ?? 'NONE',
      corridorId: evaluation.corridorId,
      ...(input.policyText !== undefined ? { policyText: input.policyText } : {}),
      nowUtc: now().toISOString(),
    });
    hookAudit.push(gate.entry);

    if (!gate.allowed) {
      event.cancel = `Denied by AWS Cedar policy ${gate.entry.policyId ?? 'default-deny'}: ${gate.entry.reason}`;
    }
  });

  const controller = new AbortController();
  const timeoutMs = input.timeoutMs ?? 10_000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const userPrompt = [
      `Driver question: "${input.question}"`,
      `Departure: ${evaluation.departHourIst} IST.`,
      `Primary reasons: ${evaluation.primaryReasons.join('; ') || 'None'}.`,
      evaluation.safeAlternative
        ? `Available safe alternative: ${evaluation.safeAlternative.checkpointName} (${evaluation.safeAlternative.elevationM}m, verdict ${evaluation.safeAlternative.verdict}).`
        : 'No safe alternative checkpoint.',
    ].join(' ');

    const result = await agent.invoke(userPrompt, { cancelSignal: controller.signal });
    const adviceText = extractMessageText(result.lastMessage);
    const validation = validateAdvisorOutput(adviceText, evaluation);
    const cedarAudit = mergeAuditTrace(hookAudit, baselineAudit);

    if (!validation.valid) {
      return {
        ok: false,
        statusCode: 503,
        error: {
          code: 'advisor_unavailable',
          message: `Output contract validator blocked unsafe LLM phrasing (${validation.violations.join(', ')}); deterministic Turn-Back Clock remains active.`,
          advisorMode: 'CEDAR_POLICY_ONLY',
          deterministicVerdict: evaluation.verdict,
          turnBackTimeIst: evaluation.turnBackTimeIst,
          safeAlternative: evaluation.safeAlternative,
          cedarAuditTrace: cedarAudit,
        },
      };
    }

    return {
      ok: true,
      statusCode: 200,
      response: {
        corridorId: evaluation.corridorId,
        advice: adviceText,
        referencedTurnBackTimeIst: evaluation.turnBackTimeIst,
        referencedVerdict: evaluation.verdict,
        safeAlternative: evaluation.safeAlternative,
        cedarAudit,
        modelId: selectedModel.modelId,
        advisorMode: 'STRANDS_CEDAR_LLM',
        engineLabel: selectedModel.engineLabel,
        generatedAtUtc: now().toISOString(),
      },
    };
  } catch (err) {
    const cedarAudit = mergeAuditTrace(hookAudit, baselineAudit);
    const detail = err instanceof Error ? err.message : 'Advisor invocation failed';
    return {
      ok: false,
      statusCode: 503,
      error: {
        code: 'advisor_unavailable',
        message: `Strands advisor unavailable (${detail}); deterministic Turn-Back Clock remains active.`,
        advisorMode: 'CEDAR_POLICY_ONLY',
        deterministicVerdict: evaluation.verdict,
        turnBackTimeIst: evaluation.turnBackTimeIst,
        safeAlternative: evaluation.safeAlternative,
        cedarAuditTrace: cedarAudit,
      },
    };
  } finally {
    clearTimeout(timer);
  }
}
