import { adviseCorridor } from '@turnback/advisor';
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

function resolveQuestionDepartHourIst(departHourIst: string, question: string): string {
  const amPmMatch = /\b(\d{1,2})(?::00)?\s*(am|pm)\b/i.exec(question);
  let targetHour: number | null = null;
  if (amPmMatch?.[1] && amPmMatch[2]) {
    const raw = Number(amPmMatch[1]);
    const meridiem = amPmMatch[2].toLowerCase();
    if (raw >= 1 && raw <= 12) {
      targetHour = meridiem === 'pm' ? (raw === 12 ? 12 : raw + 12) : raw === 12 ? 0 : raw;
    }
  } else if (/(?:शाम|बजे)/.test(question)) {
    const hiMatch = /(\d{1,2})\s*बजे/.exec(question);
    if (hiMatch?.[1]) {
      const raw = Number(hiMatch[1]);
      if (raw >= 1 && raw <= 12) {
        targetHour = question.includes('शाम') && raw < 12 ? raw + 12 : raw;
      }
    }
  } else {
    const h24Match = /\b([01]?\d|2[0-3]):00\b/.exec(question);
    if (h24Match?.[1]) {
      targetHour = Number(h24Match[1]);
    }
  }

  if (targetHour !== null && targetHour >= 6 && targetHour <= 22) {
    return `${departHourIst.slice(0, 11)}${String(targetHour).padStart(2, '0')}:00`;
  }
  return departHourIst;
}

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

  const { vehicle, snowChains, departHourIst, mode, question } = parsed.data;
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

  const effectiveDepartHourIst = resolveQuestionDepartHourIst(departHourIst, question);

  const evaluation = evaluateCorridor({
    corridor,
    snapshot,
    vehicle,
    snowChains,
    departHourIst: effectiveDepartHourIst,
    nowUtc: evalNowUtc,
    reports,
  });

  const outcome = await adviseCorridor({
    corridor,
    evaluation,
    question,
    now: deps.now,
  });

  return outcome.ok
    ? jsonResponse(outcome.statusCode, outcome.response)
    : jsonResponse(outcome.statusCode, outcome.error);
}
