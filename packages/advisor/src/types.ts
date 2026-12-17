import type { Model } from '@strands-agents/sdk';
import type {
  AdvisorMode,
  AdvisorResponse,
  CedarAuditEntry,
  CorridorDefinition,
  EvaluationResult,
} from '@turnback/contracts';

export type CedarAdvisorAction = 'recommend_crossing' | 'recommend_safe_alternative';

export interface CedarEvaluationRequest {
  action: CedarAdvisorAction;
  vehicle: EvaluationResult['vehicle'];
  corridorVerdict: EvaluationResult['verdict'];
  alternativeVerdict?: EvaluationResult['verdict'] | 'NONE';
  corridorId?: string;
  policyText?: string;
  policyPath?: string;
  nowUtc?: string;
}

export interface CedarGateResult {
  allowed: boolean;
  entry: CedarAuditEntry;
}

export interface SelectedAdvisorModel {
  provider: 'google' | 'openai' | 'custom';
  modelId: string;
  engineLabel: string;
  model: Model;
}

export interface AdviseCorridorInput {
  corridor: CorridorDefinition;
  evaluation: EvaluationResult;
  question: string;
  env?: Record<string, string | undefined>;
  modelOverride?: SelectedAdvisorModel | null;
  policyText?: string;
  timeoutMs?: number;
  now?: () => Date;
}

export type AdviseCorridorOutcome =
  | {
      ok: true;
      statusCode: 200;
      response: AdvisorResponse;
    }
  | {
      ok: false;
      statusCode: 503;
      error: {
        code: 'advisor_unavailable';
        message: string;
        advisorMode: AdvisorMode;
        deterministicVerdict: EvaluationResult['verdict'];
        turnBackTimeIst: string | null;
        safeAlternative: EvaluationResult['safeAlternative'];
        cedarAuditTrace: CedarAuditEntry[];
      };
    };

export interface OutputValidationResult {
  valid: boolean;
  violations: string[];
}
