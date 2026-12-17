import type {
  CorridorDefinition,
  DecayedFieldReport,
  EvaluationResult,
  FieldReport,
  SafeAlternative,
  SurfaceHazard,
  Verdict,
} from '@turnback/contracts';

export type DemoMode = 'live' | 'dec6_replay' | 'barrier_demo';
export type Language = 'en' | 'hi';

export interface TelemetryPoint {
  timeIst: string;
  temperature2m: number;
  soilTemperature0cm: number;
  snowfallCm: number;
  visibilityM: number;
  freezingLevelHeightM: number;
  windSpeed10mKmh: number;
}

export interface CorridorSummaryItem extends CorridorDefinition {
  liveSummary: {
    verdict: Verdict;
    peakRiskScore: number;
    turnBackTimeIst: string | null;
    fetchedAtUtc: string;
  } | null;
}

export interface EvaluateApiResponse extends EvaluationResult {
  telemetryByCheckpoint?: Record<string, TelemetryPoint[]>;
  meta: {
    storageBackend: 'LOCAL_DEV' | 'DYNAMODB';
    cacheAgeMinutes: number;
    requestDurationMs: number;
    mode: DemoMode;
  };
}

export interface CreateReportApiResponse {
  created: boolean;
  duplicateIgnored: boolean;
  storageBackend: 'LOCAL_DEV' | 'DYNAMODB';
  report: FieldReport;
}

export interface Advise503Response {
  code: 'advisor_unavailable';
  message: string;
  deterministicVerdict: Verdict;
  turnBackTimeIst: string | null;
  safeAlternative: SafeAlternative | null;
  cedarAuditTrace: unknown[];
}

export interface InspectorTelemetry {
  lastEndpoint: string;
  lastLatencyMs: number | null;
  storageBackend: 'LOCAL_DEV' | 'DYNAMODB' | 'OFFLINE_CACHE';
  cacheAgeMinutes: number | null;
  lastReportAction: {
    statusCode: number;
    outcome: '201 CREATED' | '200 DUPLICATE_IGNORED' | '429 RATE_LIMITED' | 'ERROR';
    idempotencyKeyPreview: string;
    reportId?: string;
    atIso: string;
  } | null;
}

export type { DecayedFieldReport, SurfaceHazard, Verdict };
