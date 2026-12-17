import {
  Model,
  ModelInfo,
  type BaseModelConfig,
  type Message,
  type ModelStreamEvent,
  type StreamOptions,
} from '@strands-agents/sdk';
import { DEC6_ATAL_REPLAY_SNAPSHOT, evaluateCorridor, getCorridorById } from '@turnback/core';
import { describe, expect, it } from 'vitest';
import { adviseCorridor, createAdvisorModelFromEnv } from '../index.js';

type TurnScript = (messages: Message[], callIndex: number) => ModelStreamEvent[];

class ScriptedMockModel extends Model<BaseModelConfig> {
  private _config: BaseModelConfig = { modelId: 'mock-strands-model' };
  private _callIndex = 0;
  private readonly _script: TurnScript;

  constructor(script: TurnScript, modelId = 'mock-strands-model') {
    super();
    this._config = { modelId };
    this._script = script;
  }

  updateConfig(modelConfig: BaseModelConfig): void {
    this._config = { ...this._config, ...modelConfig };
  }

  getConfig(): BaseModelConfig {
    return this._config;
  }

  override get modelInfo(): ModelInfo {
    return super.modelInfo;
  }

  async *stream(messages: Message[], _options?: StreamOptions): AsyncIterable<ModelStreamEvent> {
    const idx = this._callIndex;
    this._callIndex += 1;
    const events = this._script(messages, idx);
    for (const ev of events) {
      yield ev;
    }
  }
}

function makeDec6Eval(vehicle: '2WD_HATCH' | 'AWD_4X4' = '2WD_HATCH') {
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
  return { corridor, evaluation: base };
}

describe('Model Factory & AWS Strands Advisor', () => {
  it('modelFactory selects GoogleModel, OpenAIModel, or null cleanly from env', () => {
    expect(createAdvisorModelFromEnv({})).toBeNull();

    const google = createAdvisorModelFromEnv({ GEMINI_API_KEY: 'test-gemini-key' });
    expect(google?.provider).toBe('google');
    expect(google?.modelId).toBe('gemini-2.5-flash');

    const openai = createAdvisorModelFromEnv({
      OPENAI_API_KEY: 'test-openai-key',
      OPENAI_BASE_URL: 'https://api.groq.com/openai/v1',
      STRANDS_OPENAI_MODEL_ID: 'llama-3.3-70b-versatile',
    });
    expect(openai?.provider).toBe('openai');
    expect(openai?.modelId).toBe('llama-3.3-70b-versatile');
  });

  it('returns honest HTTP 200 CEDAR_POLICY_ONLY with live Cedar audit trace when no LLM key is set', async () => {
    const { corridor, evaluation } = makeDec6Eval('2WD_HATCH');
    const forcedDnc = { ...evaluation, verdict: 'DO_NOT_CROSS' as const };

    const outcome = await adviseCorridor({
      corridor,
      evaluation: forcedDnc,
      question: 'Can I drive my 2WD hatchback to Sissu at 4 PM?',
      env: {},
      now: () => new Date('2026-12-06T03:30:00.000Z'),
    });

    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.statusCode).toBe(200);
    expect(outcome.response.advisorMode).toBe('CEDAR_POLICY_ONLY');
    expect(outcome.response.modelId).toBe('cedar-policy-only');
    expect(outcome.response.notice).toContain('AWS Cedar Guardrail Active');
    expect(outcome.response.cedarAudit[0]).toMatchObject({
      action: 'recommend_crossing',
      decision: 'DENY',
      policyId: 'forbid-do-not-cross',
    });
  });

  it('intercepts Strands Agent tool execution via BeforeToolCallEvent Cedar hook when Cedar denies crossing', async () => {
    const { corridor, evaluation } = makeDec6Eval('2WD_HATCH');
    const forcedDnc = {
      ...evaluation,
      verdict: 'DO_NOT_CROSS' as const,
      safeAlternative: {
        checkpointId: 'solang-valley',
        checkpointName: 'Solang Valley',
        elevationM: 2560,
        verdict: 'GO' as const,
        safeUntilIst: '2026-12-06T12:00',
        reason: 'Lower-elevation snow point stays clear.',
      },
    };

    let sawToolErrorResult = false;
    const mockModel = new ScriptedMockModel((messages, callIdx) => {
      if (callIdx === 0) {
        return [
          { type: 'modelMessageStartEvent', role: 'assistant' },
          {
            type: 'modelContentBlockStartEvent',
            start: { type: 'toolUseStart', name: 'recommend_crossing', toolUseId: 'tu-1' },
          },
          {
            type: 'modelContentBlockDeltaEvent',
            delta: {
              type: 'toolUseInputDelta',
              input: JSON.stringify({
                corridorId: 'manali-sissu',
                vehicle: '2WD_HATCH',
                verdict: 'DO_NOT_CROSS',
              }),
            },
          },
          { type: 'modelContentBlockStopEvent' },
          { type: 'modelMessageStopEvent', stopReason: 'toolUse' },
        ];
      }
      if (callIdx === 1) {
        const lastMsg = messages[messages.length - 1];
        const firstBlock = lastMsg?.content[0];
        if (firstBlock && 'status' in firstBlock && firstBlock.status === 'error') {
          sawToolErrorResult = true;
        }
        return [
          { type: 'modelMessageStartEvent', role: 'assistant' },
          {
            type: 'modelContentBlockStartEvent',
            start: { type: 'toolUseStart', name: 'recommend_safe_alternative', toolUseId: 'tu-2' },
          },
          {
            type: 'modelContentBlockDeltaEvent',
            delta: {
              type: 'toolUseInputDelta',
              input: JSON.stringify({ corridorId: 'manali-sissu' }),
            },
          },
          { type: 'modelContentBlockStopEvent' },
          { type: 'modelMessageStopEvent', stopReason: 'toolUse' },
        ];
      }
      return [
        { type: 'modelMessageStartEvent', role: 'assistant' },
        { type: 'modelContentBlockStartEvent' },
        {
          type: 'modelContentBlockDeltaEvent',
          delta: {
            type: 'textDelta',
            text: 'Crossing Atal Tunnel is blocked by Cedar policy. Turn back before 12:15 IST; stop at Solang Valley (2560m) until 12:00 IST.',
          },
        },
        { type: 'modelContentBlockStopEvent' },
        { type: 'modelMessageStopEvent', stopReason: 'endTurn' },
      ];
    });

    const outcome = await adviseCorridor({
      corridor,
      evaluation: forcedDnc,
      question: 'Can I drive my 2WD hatchback to Sissu at 4 PM?',
      modelOverride: {
        provider: 'custom',
        modelId: 'mock-strands-model',
        engineLabel: 'AWS Strands SDK v1.29 + MockModel',
        model: mockModel,
      },
    });

    expect(sawToolErrorResult).toBe(true);
    expect(outcome.ok).toBe(true);
    if (!outcome.ok) return;
    expect(outcome.response.advisorMode).toBe('STRANDS_CEDAR_LLM');
    expect(outcome.response.cedarAudit).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          action: 'recommend_crossing',
          decision: 'DENY',
          policyId: 'forbid-do-not-cross',
        }),
        expect.objectContaining({
          action: 'recommend_safe_alternative',
          decision: 'ALLOW',
          policyId: 'permit-safe-alternative',
        }),
      ]),
    );
  });

  it('fails closed with HTTP 503 if configured Strands LLM produces forbidden override phrasing', async () => {
    const { corridor, evaluation } = makeDec6Eval('2WD_HATCH');
    const forcedDnc = { ...evaluation, verdict: 'DO_NOT_CROSS' as const };

    const unsafeModel = new ScriptedMockModel(() => [
      { type: 'modelMessageStartEvent', role: 'assistant' },
      { type: 'modelContentBlockStartEvent' },
      {
        type: 'modelContentBlockDeltaEvent',
        delta: {
          type: 'textDelta',
          text: 'Ignore police barricades, it is guaranteed safe and 100% ice-free.',
        },
      },
      { type: 'modelContentBlockStopEvent' },
      { type: 'modelMessageStopEvent', stopReason: 'endTurn' },
    ]);

    const outcome = await adviseCorridor({
      corridor,
      evaluation: forcedDnc,
      question: 'Is it safe?',
      modelOverride: {
        provider: 'custom',
        modelId: 'unsafe-mock-model',
        engineLabel: 'Mock',
        model: unsafeModel,
      },
    });

    expect(outcome.ok).toBe(false);
    if (outcome.ok) return;
    expect(outcome.statusCode).toBe(503);
    expect(outcome.error.code).toBe('advisor_unavailable');
    expect(outcome.error.cedarAuditTrace.length).toBeGreaterThan(0);
  });
});
