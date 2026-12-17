import { AdviseRequestSchema } from '@turnback/contracts';
import {
  DEC6_ATAL_REPLAY_NOW_UTC,
  DEC6_ATAL_REPLAY_SNAPSHOT,
  evaluateCorridor,
  getCorridorById,
} from '@turnback/core';
import { buildBarrierDemoReports } from '../services/demoReports.js';
import {
  errorResponse,
  jsonResponse,
  toIstDateParts,
  type ApiDependencies,
  type ApiRequest,
  type ApiResponse,
} from './types.js';

export async function handleAdvise(
  corridorId: string,
  req: ApiRequest,
  deps: ApiDependencies,
): Promise<ApiResponse> {
  const corridor = getCorridorById(corridorId);
  if (!corridor) {
    return errorResponse(404, 'corridor_not_found', `Unknown corridor: ${corridorId}`);
  }

  const bodyObj =
    req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
  const now = (deps.now ?? (() => new Date()))();
  const { dateIst } = toIstDateParts(now);

  const rawDepartHour =
    typeof bodyObj['departHourIst'] === 'string' ? bodyObj['departHourIst'] : '';
  const modeRaw =
    bodyObj['mode'] === 'BARRIER_DEMO'
      ? 'BARRIER_DEMO'
      : bodyObj['mode'] === 'DEC6_REPLAY'
        ? 'DEC6_REPLAY'
        : 'LIVE';
  const normalizedDepart =
    rawDepartHour.length === 5
      ? `${modeRaw === 'LIVE' ? dateIst : '2026-12-06'}T${rawDepartHour}`
      : rawDepartHour;

  const parsed = AdviseRequestSchema.safeParse({
    ...bodyObj,
    corridorId,
    ...(normalizedDepart ? { departHourIst: normalizedDepart } : {}),
  });

  if (!parsed.success) {
    return errorResponse(
      400,
      'invalid_advise_request',
      'Invalid advisor request payload.',
      parsed.error.flatten(),
    );
  }

  const { vehicle, snowChains, departHourIst, mode } = parsed.data;
  if ((mode === 'DEC6_REPLAY' || mode === 'BARRIER_DEMO') && corridorId !== 'manali-sissu') {
    return errorResponse(
      400,
      'invalid_replay_corridor',
      `Mode "${mode}" is only defined for corridor "manali-sissu".`,
    );
  }

  const isReplay = mode === 'DEC6_REPLAY' || mode === 'BARRIER_DEMO';
  const snapshot = isReplay
    ? DEC6_ATAL_REPLAY_SNAPSHOT
    : await deps.ingestor.ensureFreshSnapshot(corridorId);
  const liveReports = await deps.repo.listReports(corridorId);
  const reports =
    mode === 'BARRIER_DEMO' ? [...buildBarrierDemoReports(), ...liveReports] : liveReports;
  const evalNowUtc = isReplay ? DEC6_ATAL_REPLAY_NOW_UTC : now.toISOString();

  const evaluation = evaluateCorridor({
    corridor,
    snapshot,
    vehicle,
    snowChains,
    departHourIst,
    nowUtc: evalNowUtc,
    reports,
  });

  // Fail-closed 503 until Step 4 connects Strands + Cedar + Bedrock Nova Lite.
  return jsonResponse(503, {
    code: 'advisor_unavailable',
    message:
      'Strands + Bedrock advisor will be connected in Step 4; deterministic Turn-Back Clock remains active.',
    deterministicVerdict: evaluation.verdict,
    turnBackTimeIst: evaluation.turnBackTimeIst,
    safeAlternative: evaluation.safeAlternative,
    cedarAuditTrace: [],
  });
}
