import {
  EvaluationResultSchema,
  type CheckpointHourEvaluation,
  type CorridorDefinition,
  type CorridorWeatherSnapshot,
  type DecayedFieldReport,
  type EvaluationResult,
  type FieldReport,
  type HourlyTimelineSlot,
  type VehicleClass,
  type Verdict,
} from '@turnback/contracts';
import { evaluateCheckpointHour } from './blackIceEngine.js';
import { decayFieldReports, maxVerdict, summarizeCheckpointReports } from './reportDecay.js';
import {
  computeTurnBackClock,
  findSafeAlternative,
  isUnsafeForVehicle,
  scoreToVerdict,
} from './turnBackClock.js';

const OPEN_METEO_ATTRIBUTION = 'Meteorological data by Open-Meteo.com (CC BY 4.0)';

const VERDICT_LABELS_EN: Record<Verdict, string> = {
  GO: 'GO — Clear Alpine Passage',
  CAUTION: 'CAUTION — Early Frost / Wet Surface',
  '4X4_ONLY': '4x4 / Chains Required',
  DO_NOT_CROSS: 'DO NOT CROSS — High Ice / Closure Risk',
};

const VERDICT_LABELS_HI: Record<Verdict, string> = {
  GO: 'सुरक्षित — मार्ग सामान्य है',
  CAUTION: 'सावधान — पाला / फिसलन संभव',
  '4X4_ONLY': 'केवल 4x4 / स्नो चेन अनिवार्य',
  DO_NOT_CROSS: 'पार न करें — गंभीर बर्फ / बंद मार्ग जोखिम',
};

export interface EvaluateCorridorInput {
  corridor: CorridorDefinition;
  snapshot: CorridorWeatherSnapshot;
  vehicle: VehicleClass;
  snowChains: boolean;
  departHourIst: string;
  nowUtc: string;
  reports?: readonly FieldReport[];
}

export function evaluateCorridor(input: EvaluateCorridorInput): EvaluationResult {
  const { corridor, snapshot, vehicle, snowChains, departHourIst, nowUtc, reports = [] } = input;
  if (snapshot.corridorId !== corridor.id) {
    throw new Error(
      `Corridor mismatch: expected snapshot for ${corridor.id}, received ${snapshot.corridorId}`,
    );
  }

  const tripDate = departHourIst.slice(0, 10);
  const startWindow = `${tripDate}T06:00`;
  const endWindow = `${tripDate}T22:00`;

  const decayedReports: DecayedFieldReport[] = decayFieldReports(reports, nowUtc, corridor.id);
  const reportsByCheckpoint = new Map<string, DecayedFieldReport[]>();
  for (const report of decayedReports) {
    const existing = reportsByCheckpoint.get(report.checkpointId) ?? [];
    existing.push(report);
    reportsByCheckpoint.set(report.checkpointId, existing);
  }

  const metSeriesByCheckpoint = new Map<string, ReturnType<typeof evaluateCheckpointHour>[]>();
  const freezingByHour = new Map<string, number[]>();

  for (const cp of corridor.checkpoints) {
    const series = snapshot.checkpoints[cp.id];
    if (!series || series.length === 0) {
      throw new Error(`Missing weather time-series for checkpoint ${cp.id} in ${corridor.id}`);
    }
    const evaluated = series.map((pt, idx) => {
      const score = evaluateCheckpointHour(cp, series, idx);
      const list = freezingByHour.get(pt.timeIst) ?? [];
      list.push(pt.freezingLevelHeightM);
      freezingByHour.set(pt.timeIst, list);
      return score;
    });
    metSeriesByCheckpoint.set(cp.id, evaluated);
  }

  const firstSeries = snapshot.checkpoints[corridor.checkpoints[0]?.id ?? ''] ?? [];
  const windowHours = firstSeries
    .map((pt) => pt.timeIst)
    .filter((timeIst) => timeIst >= startWindow && timeIst <= endWindow);

  const severeMetCheckpoints = new Set<string>();
  const hourlyTimeline: HourlyTimelineSlot[] = [];

  for (const timeIst of windowHours) {
    const applyReportsToHour = timeIst >= departHourIst;
    const checkpointEvals: CheckpointHourEvaluation[] = [];
    let worstVerdict: Verdict = 'GO';
    let peakRiskScore = 0;

    for (const cp of corridor.checkpoints) {
      const metList = metSeriesByCheckpoint.get(cp.id) ?? [];
      const met = metList.find((item) => item.timeIst === timeIst);
      if (!met) {
        continue;
      }

      const metVerdict = scoreToVerdict(met.riskScore, vehicle, snowChains);
      if (applyReportsToHour && (metVerdict === '4X4_ONLY' || metVerdict === 'DO_NOT_CROSS')) {
        severeMetCheckpoints.add(cp.id);
      }

      const cpReports = applyReportsToHour ? (reportsByCheckpoint.get(cp.id) ?? []) : [];
      const adjustment = summarizeCheckpointReports(cpReports);
      const adjustedRisk = Math.max(0, Math.min(100, met.riskScore + adjustment.riskDelta));
      const finalVerdict = scoreToVerdict(adjustedRisk, vehicle, snowChains, {
        forcedFloorVerdict: adjustment.forcedFloorVerdict,
        blockedByReport: adjustment.blockedByReport,
      });

      const reasons = [...met.reasons, ...adjustment.reasons];
      checkpointEvals.push({
        checkpointId: cp.id,
        timeIst,
        riskScore: adjustedRisk,
        surfaceHazard: met.surfaceHazard,
        blackIceLikely: met.blackIceLikely || adjustment.blackIceReported,
        aboveFreezingLevel: met.aboveFreezingLevel,
        verdict: finalVerdict,
        reasons,
      });

      worstVerdict = maxVerdict(worstVerdict, finalVerdict);
      if (adjustedRisk > peakRiskScore) {
        peakRiskScore = adjustedRisk;
      }
    }

    const freezingValues = freezingByHour.get(timeIst) ?? [2500];
    const corridorFreezingLevelM = Math.round(
      freezingValues.reduce((sum, val) => sum + val, 0) / freezingValues.length,
    );

    hourlyTimeline.push({
      timeIst,
      corridorFreezingLevelM,
      worstVerdict,
      peakRiskScore,
      checkpoints: checkpointEvals,
    });
  }

  for (const report of decayedReports) {
    if (report.reportType === 'ROAD_OPEN' && severeMetCheckpoints.has(report.checkpointId)) {
      report.ignoredForSafetyClearance = true;
    }
  }

  const departSlot =
    hourlyTimeline.find((slot) => slot.timeIst === departHourIst) ?? hourlyTimeline[0];
  if (!departSlot) {
    throw new Error(`No hourly timeline slots available for ${tripDate} on ${corridor.id}`);
  }

  let worstCheckpointId = corridor.checkpoints[0]?.id ?? '';
  let peakRiskAtOrAfterDepart = 0;
  const overallVerdict: Verdict = departSlot.worstVerdict;
  const primaryReasons: string[] = [];

  for (const cpEval of departSlot.checkpoints) {
    if (cpEval.riskScore >= peakRiskAtOrAfterDepart) {
      peakRiskAtOrAfterDepart = cpEval.riskScore;
      worstCheckpointId = cpEval.checkpointId;
    }
    if (cpEval.verdict === overallVerdict || isUnsafeForVehicle(cpEval.verdict, vehicle)) {
      for (const reason of cpEval.reasons) {
        if (!primaryReasons.includes(reason) && primaryReasons.length < 4) {
          primaryReasons.push(reason);
        }
      }
    }
  }

  for (const slot of hourlyTimeline) {
    if (slot.timeIst < departHourIst) {
      continue;
    }
    for (const cpEval of slot.checkpoints) {
      if (cpEval.riskScore > peakRiskAtOrAfterDepart) {
        peakRiskAtOrAfterDepart = cpEval.riskScore;
        worstCheckpointId = cpEval.checkpointId;
      }
    }
  }

  const turnBack = computeTurnBackClock(corridor, hourlyTimeline, vehicle, departHourIst);
  const hasAnyUnsafeWindow = hourlyTimeline.some(
    (slot) => slot.timeIst >= departHourIst && isUnsafeForVehicle(slot.worstVerdict, vehicle),
  );
  const safeAlternative = hasAnyUnsafeWindow
    ? findSafeAlternative(corridor, hourlyTimeline, vehicle, departHourIst)
    : null;

  const fetchedMs = Date.parse(snapshot.fetchedAtUtc);
  const nowMs = Date.parse(nowUtc);
  const ageMinutes =
    Number.isFinite(fetchedMs) && Number.isFinite(nowMs)
      ? Math.max(0, Math.round((nowMs - fetchedMs) / 60_000))
      : 0;

  return EvaluationResultSchema.parse({
    corridorId: corridor.id,
    corridorName: corridor.name,
    evaluatedAtUtc: nowUtc,
    vehicle,
    snowChains,
    departHourIst,
    verdict: overallVerdict,
    verdictLabelEn: VERDICT_LABELS_EN[overallVerdict],
    verdictLabelHi: VERDICT_LABELS_HI[overallVerdict],
    turnBackTimeIst: turnBack.turnBackTimeIst,
    turnBackSummaryEn: turnBack.turnBackSummaryEn,
    turnBackSummaryHi: turnBack.turnBackSummaryHi,
    peakRiskScore: peakRiskAtOrAfterDepart,
    worstCheckpointId,
    primaryReasons:
      primaryReasons.length > 0
        ? primaryReasons
        : [`Corridor conditions assessed for ${corridor.name}`],
    hourlyTimeline,
    activeReports: decayedReports,
    safeAlternative,
    dataFreshness: {
      fetchedAtUtc: snapshot.fetchedAtUtc,
      ageMinutes,
      isStale: !snapshot.isHistoricalReplay && ageMinutes > 90,
      attribution: OPEN_METEO_ATTRIBUTION,
    },
    isHistoricalReplay: snapshot.isHistoricalReplay,
  });
}
