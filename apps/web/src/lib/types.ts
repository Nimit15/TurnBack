import type {
  AdvisorMode,
  CedarAuditEntry,
  CorridorDefinition,
  DecayedFieldReport,
  EvaluationResult,
  FieldReport,
  PlaceSuggestion,
  RoutingSource,
  SafeAlternative,
  StorageBackend,
  SurfaceHazard,
  Verdict,
} from '@turnback/contracts';

export interface CustomRouteState {
  origin: PlaceSuggestion;
  destination: PlaceSuggestion;
  corridor: CorridorDefinition;
  routingSource: RoutingSource;
  totalDistanceKm: number;
  estimatedClearMinutes: number;
  sampledPointCount: number;
}

export type DemoMode = 'live' | 'dec6_replay' | 'barrier_demo';
export type Language = 'en' | 'hi';
export type CameraPreset = 'overview' | 'freeze' | 'summit';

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
    storageBackend: StorageBackend;
    cacheAgeMinutes: number;
    requestDurationMs: number;
    mode: DemoMode;
  };
}

export interface CreateReportApiResponse {
  created: boolean;
  duplicateIgnored: boolean;
  storageBackend: StorageBackend;
  report: FieldReport;
}

export interface AdvisorApiResponse {
  corridorId: string;
  advice: string;
  referencedTurnBackTimeIst: string | null;
  referencedVerdict: Verdict;
  safeAlternative?: SafeAlternative | null;
  cedarAudit: CedarAuditEntry[];
  modelId: string;
  advisorMode: AdvisorMode;
  engineLabel: string;
  notice?: string;
  generatedAtUtc: string;
}

export interface Advise503Response {
  code: 'advisor_unavailable';
  message: string;
  advisorMode?: AdvisorMode;
  deterministicVerdict: Verdict;
  turnBackTimeIst: string | null;
  safeAlternative: SafeAlternative | null;
  cedarAuditTrace: CedarAuditEntry[];
}

export interface AdvisorResult {
  statusCode: number;
  latencyMs: number;
  ok: boolean;
  data?: AdvisorApiResponse;
  error?: Advise503Response;
}

export interface InspectorTelemetry {
  lastEndpoint: string;
  lastLatencyMs: number | null;
  storageBackend: StorageBackend | 'OFFLINE_CACHE';
  cacheAgeMinutes: number | null;
  lastReportAction: {
    statusCode: number;
    outcome: '201 CREATED' | '200 DUPLICATE_IGNORED' | '429 RATE_LIMITED' | 'ERROR';
    idempotencyKeyPreview: string;
    reportId?: string;
    atIso: string;
  } | null;
  lastAdvisorAudit: CedarAuditEntry[];
  lastAdvisorMode: AdvisorMode | null;
  lastAdvisorEngine: string | null;
}

export const INITIAL_INSPECTOR_TELEMETRY: InspectorTelemetry = {
  lastEndpoint: 'GET /corridors/manali-sissu/evaluate',
  lastLatencyMs: null,
  storageBackend: 'LOCAL_DEV',
  cacheAgeMinutes: null,
  lastReportAction: null,
  lastAdvisorAudit: [],
  lastAdvisorMode: null,
  lastAdvisorEngine: null,
};

export type { AdvisorMode, CedarAuditEntry, DecayedFieldReport, SurfaceHazard, Verdict };
