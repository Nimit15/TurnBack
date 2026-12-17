import type { ReportType, VehicleClass } from '@turnback/contracts';
import type {
  Advise503Response,
  CorridorSummaryItem,
  CreateReportApiResponse,
  DemoMode,
  EvaluateApiResponse,
} from './types';

export const API_BASE_URL =
  process.env['NEXT_PUBLIC_API_BASE_URL']?.replace(/\/+$/, '') || 'http://localhost:4000';

const CACHE_PREFIX = 'turnback:eval-cache:v1:';

export class ApiHttpError extends Error {
  readonly statusCode: number;
  readonly payload: unknown;

  constructor(statusCode: number, message: string, payload: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.payload = payload;
  }
}

export function saveEvaluationToCache(corridorId: string, data: EvaluateApiResponse): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(`${CACHE_PREFIX}${corridorId}`, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export function loadEvaluationFromCache(corridorId: string): EvaluateApiResponse | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(`${CACHE_PREFIX}${corridorId}`);
    return raw ? (JSON.parse(raw) as EvaluateApiResponse) : null;
  } catch {
    return null;
  }
}

export async function fetchCorridors(): Promise<{
  corridors: CorridorSummaryItem[];
  latencyMs: number;
}> {
  const started = performance.now();
  const res = await fetch(`${API_BASE_URL}/corridors`);
  const latencyMs = Math.max(1, Math.round(performance.now() - started));
  const payload = (await res.json()) as { corridors: CorridorSummaryItem[]; message?: string };
  if (!res.ok) {
    throw new ApiHttpError(res.status, payload.message ?? 'Failed to load corridors', payload);
  }
  return { corridors: payload.corridors, latencyMs };
}

export async function fetchCorridorEvaluation(params: {
  corridorId: string;
  vehicle: VehicleClass;
  chains: boolean;
  departHour: string;
  mode: DemoMode;
}): Promise<{ data: EvaluateApiResponse; latencyMs: number }> {
  const started = performance.now();
  const search = new URLSearchParams({
    vehicle: params.vehicle,
    chains: String(params.chains),
    departHour: params.departHour,
    mode: params.mode,
  });
  const res = await fetch(
    `${API_BASE_URL}/corridors/${encodeURIComponent(params.corridorId)}/evaluate?${search.toString()}`,
  );
  const latencyMs = Math.max(1, Math.round(performance.now() - started));
  const payload = (await res.json()) as EvaluateApiResponse & { message?: string };
  if (!res.ok) {
    throw new ApiHttpError(res.status, payload.message ?? 'Evaluation failed', payload);
  }
  saveEvaluationToCache(params.corridorId, payload);
  return { data: payload, latencyMs };
}

export async function submitFieldReport(params: {
  corridorId: string;
  checkpointId: string;
  reportType: ReportType;
  note?: string;
  idempotencyKey: string;
}): Promise<{ statusCode: number; data: CreateReportApiResponse; latencyMs: number }> {
  const started = performance.now();
  const res = await fetch(
    `${API_BASE_URL}/corridors/${encodeURIComponent(params.corridorId)}/reports`,
    {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'idempotency-key': params.idempotencyKey,
      },
      body: JSON.stringify({
        checkpointId: params.checkpointId,
        reportType: params.reportType,
        ...(params.note?.trim() ? { note: params.note.trim() } : {}),
      }),
    },
  );
  const latencyMs = Math.max(1, Math.round(performance.now() - started));
  const payload = (await res.json()) as CreateReportApiResponse & { message?: string };
  if (!res.ok) {
    throw new ApiHttpError(res.status, payload.message ?? 'Report submission failed', payload);
  }
  return { statusCode: res.status, data: payload, latencyMs };
}

export async function requestAdvisor(params: {
  corridorId: string;
  vehicle: VehicleClass;
  snowChains: boolean;
  departHourIst: string;
  question: string;
  mode: DemoMode;
}): Promise<{ statusCode: number; payload: Advise503Response; latencyMs: number }> {
  const started = performance.now();
  const apiMode =
    params.mode === 'barrier_demo'
      ? 'BARRIER_DEMO'
      : params.mode === 'dec6_replay'
        ? 'DEC6_REPLAY'
        : 'LIVE';
  const res = await fetch(
    `${API_BASE_URL}/corridors/${encodeURIComponent(params.corridorId)}/advise`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        corridorId: params.corridorId,
        vehicle: params.vehicle,
        snowChains: params.snowChains,
        departHourIst: params.departHourIst,
        question: params.question,
        mode: apiMode,
      }),
    },
  );
  const latencyMs = Math.max(1, Math.round(performance.now() - started));
  const payload = (await res.json()) as Advise503Response;
  return { statusCode: res.status, payload, latencyMs };
}
