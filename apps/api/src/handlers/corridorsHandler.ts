import { VehicleClassSchema } from '@turnback/contracts';
import {
  CORRIDORS,
  DEC6_ATAL_REPLAY_NOW_UTC,
  DEC6_ATAL_REPLAY_SNAPSHOT,
  evaluateCorridor,
  getCorridorById,
} from '@turnback/core';
import { z } from 'zod';
import { buildBarrierDemoReports } from '../services/demoReports.js';
import {
  errorResponse,
  jsonResponse,
  toIstDateParts,
  type ApiDependencies,
  type ApiRequest,
  type ApiResponse,
} from './types.js';

const EvaluationModeSchema = z.enum(['live', 'dec6_replay', 'barrier_demo']);

const EvaluateQuerySchema = z.object({
  vehicle: VehicleClassSchema.default('2WD_HATCH'),
  chains: z
    .enum(['true', 'false', '1', '0'])
    .optional()
    .transform((val) => val === 'true' || val === '1'),
  departHour: z
    .string()
    .regex(
      /^(\d{4}-\d{2}-\d{2}T\d{2}:00|\d{2}:00|\d{1,2})$/,
      'Expected H, HH, HH:00, or YYYY-MM-DDTHH:00',
    )
    .optional(),
  mode: EvaluationModeSchema.default('live'),
});

function normalizeHourPart(raw: string): string {
  if (/^\d{1,2}$/.test(raw)) {
    const h = Number(raw);
    const clamped = Math.max(0, Math.min(23, h));
    return `${String(clamped).padStart(2, '0')}:00`;
  }
  return raw.length === 5 ? raw : raw.slice(11, 16);
}

function resolveDepartHour(
  rawDepartHour: string | undefined,
  mode: z.infer<typeof EvaluationModeSchema>,
  now: Date,
): string {
  if (mode === 'dec6_replay' || mode === 'barrier_demo') {
    if (!rawDepartHour) {
      return '2026-12-06T09:00';
    }
    return `2026-12-06T${normalizeHourPart(rawDepartHour)}`;
  }

  const { dateIst, hourInt } = toIstDateParts(now);
  if (!rawDepartHour) {
    const clampedHour = Math.max(6, Math.min(18, hourInt));
    return `${dateIst}T${String(clampedHour).padStart(2, '0')}:00`;
  }
  if (/^\d{1,2}$/.test(rawDepartHour) || rawDepartHour.length === 5) {
    return `${dateIst}T${normalizeHourPart(rawDepartHour)}`;
  }
  return rawDepartHour;
}

export async function handleListCorridors(deps: ApiDependencies): Promise<ApiResponse> {
  const now = (deps.now ?? (() => new Date()))();
  const nowUtc = now.toISOString();
  const { dateIst } = toIstDateParts(now);

  const corridors = await Promise.all(
    CORRIDORS.map(async (corridor) => {
      const snapshot = await deps.repo.getLatestSnapshot(corridor.id);
      if (!snapshot) {
        return {
          ...corridor,
          liveSummary: null,
        };
      }

      const reports = await deps.repo.listReports(corridor.id);
      const result = evaluateCorridor({
        corridor,
        snapshot,
        vehicle: '2WD_HATCH',
        snowChains: false,
        departHourIst: `${dateIst}T09:00`,
        nowUtc,
        reports,
      });

      return {
        ...corridor,
        liveSummary: {
          verdict: result.verdict,
          peakRiskScore: result.peakRiskScore,
          turnBackTimeIst: result.turnBackTimeIst,
          fetchedAtUtc: snapshot.fetchedAtUtc,
        },
      };
    }),
  );

  return jsonResponse(200, {
    corridors,
    storageBackend: deps.repo.backend,
  });
}

export async function handleEvaluateCorridor(
  corridorId: string,
  req: ApiRequest,
  deps: ApiDependencies,
): Promise<ApiResponse> {
  const startedMs = performance.now();
  const corridor = getCorridorById(corridorId);
  if (!corridor) {
    return errorResponse(404, 'corridor_not_found', `Unknown corridor: ${corridorId}`);
  }

  const parsedQuery = EvaluateQuerySchema.safeParse(req.query);
  if (!parsedQuery.success) {
    return errorResponse(
      400,
      'invalid_query',
      'Invalid evaluation query parameters',
      parsedQuery.error.flatten(),
    );
  }

  const { vehicle, chains, departHour, mode } = parsedQuery.data;
  const now = (deps.now ?? (() => new Date()))();
  const departHourIst = resolveDepartHour(departHour, mode, now);

  if ((mode === 'dec6_replay' || mode === 'barrier_demo') && corridorId !== 'manali-sissu') {
    return errorResponse(
      400,
      'invalid_replay_corridor',
      `Mode "${mode}" is only defined for corridor "manali-sissu".`,
    );
  }

  try {
    const snapshot =
      mode === 'live'
        ? await deps.ingestor.ensureFreshSnapshot(corridorId)
        : DEC6_ATAL_REPLAY_SNAPSHOT;

    const liveReports = await deps.repo.listReports(corridorId);
    const reports =
      mode === 'barrier_demo' ? [...buildBarrierDemoReports(), ...liveReports] : liveReports;

    const evalNowUtc = mode === 'live' ? now.toISOString() : DEC6_ATAL_REPLAY_NOW_UTC;

    const evaluation = evaluateCorridor({
      corridor,
      snapshot,
      vehicle,
      snowChains: chains,
      departHourIst,
      nowUtc: evalNowUtc,
      reports,
    });

    const requestDurationMs = Math.max(1, Math.round(performance.now() - startedMs));

    const windowTimes = new Set(evaluation.hourlyTimeline.map((slot) => slot.timeIst));
    const telemetryByCheckpoint: Record<
      string,
      Array<{
        timeIst: string;
        temperature2m: number;
        soilTemperature0cm: number;
        snowfallCm: number;
        visibilityM: number;
        freezingLevelHeightM: number;
        windSpeed10mKmh: number;
      }>
    > = {};

    for (const cp of corridor.checkpoints) {
      const series = snapshot.checkpoints[cp.id] ?? [];
      telemetryByCheckpoint[cp.id] = series
        .filter((pt) => windowTimes.has(pt.timeIst))
        .map((pt) => ({
          timeIst: pt.timeIst,
          temperature2m: pt.temperature2m,
          soilTemperature0cm: pt.soilTemperature0cm,
          snowfallCm: pt.snowfallCm,
          visibilityM: pt.visibilityM,
          freezingLevelHeightM: pt.freezingLevelHeightM,
          windSpeed10mKmh: pt.windSpeed10mKmh,
        }));
    }

    return jsonResponse(200, {
      ...evaluation,
      telemetryByCheckpoint,
      meta: {
        storageBackend: deps.repo.backend,
        cacheAgeMinutes: evaluation.dataFreshness.ageMinutes,
        requestDurationMs,
        mode,
      },
    });
  } catch (err) {
    return errorResponse(
      502,
      'weather_upstream_unavailable',
      'Unable to fetch or evaluate meteorological telemetry.',
      { detail: String(err) },
    );
  }
}
