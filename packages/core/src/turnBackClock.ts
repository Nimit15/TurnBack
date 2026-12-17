import type {
  CorridorDefinition,
  HourlyTimelineSlot,
  SafeAlternative,
  VehicleClass,
  Verdict,
} from '@turnback/contracts';
import { maxVerdict } from './reportDecay.js';

interface VehicleThresholds {
  cautionAt: number;
  fourByFourAt: number;
  doNotCrossAt: number;
}

const VEHICLE_THRESHOLDS: Record<VehicleClass, VehicleThresholds> = {
  '2WD_HATCH': { cautionAt: 28, fourByFourAt: 50, doNotCrossAt: 74 },
  '2WD_SUV': { cautionAt: 34, fourByFourAt: 58, doNotCrossAt: 78 },
  AWD_4X4: { cautionAt: 40, fourByFourAt: 68, doNotCrossAt: 82 },
};

export interface VerdictOptions {
  forcedFloorVerdict?: Verdict | null;
  blockedByReport?: boolean;
}

export function scoreToVerdict(
  riskScore: number,
  vehicle: VehicleClass,
  snowChains: boolean,
  options?: VerdictOptions,
): Verdict {
  const clamped = Math.max(0, Math.min(100, Math.round(riskScore)));
  const base = VEHICLE_THRESHOLDS[vehicle];
  const fourByFourThreshold = snowChains ? base.fourByFourAt + 8 : base.fourByFourAt;

  let verdict: Verdict;
  if (clamped >= base.doNotCrossAt || (snowChains && clamped >= 82)) {
    verdict = 'DO_NOT_CROSS';
  } else if (clamped >= fourByFourThreshold) {
    verdict = '4X4_ONLY';
  } else if (clamped >= base.cautionAt) {
    verdict = 'CAUTION';
  } else {
    verdict = 'GO';
  }

  if (options?.blockedByReport) {
    verdict = 'DO_NOT_CROSS';
  }
  if (options?.forcedFloorVerdict) {
    verdict = maxVerdict(verdict, options.forcedFloorVerdict);
  }

  return verdict;
}

export function isUnsafeForVehicle(verdict: Verdict, vehicle: VehicleClass): boolean {
  if (vehicle === 'AWD_4X4') {
    return verdict === 'DO_NOT_CROSS';
  }
  return verdict === '4X4_ONLY' || verdict === 'DO_NOT_CROSS';
}

function parseMinutesSinceMidnight(timeIst: string): number {
  const hh = Number(timeIst.slice(11, 13));
  const mm = Number(timeIst.slice(14, 16));
  return hh * 60 + mm;
}

function formatIstMinutes(datePrefix: string, totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 45, totalMinutes));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${datePrefix}T${hh}:${mm}`;
}

export interface TurnBackComputation {
  turnBackTimeIst: string | null;
  turnBackSummaryEn: string;
  turnBackSummaryHi: string;
}

export function computeTurnBackClock(
  corridor: CorridorDefinition,
  timeline: readonly HourlyTimelineSlot[],
  vehicle: VehicleClass,
  departHourIst: string,
): TurnBackComputation {
  const datePrefix = departHourIst.slice(0, 10);
  const departMinutes = parseMinutesSinceMidnight(departHourIst);
  const checkpointMap = new Map(corridor.checkpoints.map((cp) => [cp.id, cp]));

  const futureSlots = timeline.filter((slot) => slot.timeIst >= departHourIst);
  if (futureSlots.length === 0) {
    return {
      turnBackTimeIst: null,
      turnBackSummaryEn:
        'Departure time is outside the active 06:00–22:00 IST corridor evaluation window.',
      turnBackSummaryHi: 'प्रस्थान समय सक्रिय 06:00–22:00 IST मूल्यांकन अवधि से बाहर है।',
    };
  }

  for (const slot of futureSlots) {
    const unsafeCheckpoints = slot.checkpoints.filter((cpEval) =>
      isUnsafeForVehicle(cpEval.verdict, vehicle),
    );
    if (unsafeCheckpoints.length === 0) {
      continue;
    }

    const maxDescentMinutes = unsafeCheckpoints.reduce((maxMin, cpEval) => {
      const cp = checkpointMap.get(cpEval.checkpointId);
      return cp ? Math.max(maxMin, cp.baseDriveMinutesFromStart) : maxMin;
    }, 0);

    const unsafeMinutes = parseMinutesSinceMidnight(slot.timeIst);
    const bufferMinutes = Math.ceil(1.4 * maxDescentMinutes);
    const rawTurnBack = unsafeMinutes - bufferMinutes;
    const floored15 = Math.floor(rawTurnBack / 15) * 15;

    if (slot.timeIst === departHourIst) {
      return {
        turnBackTimeIst: null,
        turnBackSummaryEn: `DO NOT PROCEED: Upper-pass checkpoints are already unsafe at ${departHourIst.slice(11, 16)} IST.`,
        turnBackSummaryHi: `आगे न बढ़ें: ${departHourIst.slice(11, 16)} IST पर ऊपरी दर्रा पहले से असुरक्षित है।`,
      };
    }

    if (floored15 < departMinutes) {
      const unsafeHhmm = slot.timeIst.slice(11, 16);
      return {
        turnBackTimeIst: null,
        turnBackSummaryEn: `Insufficient descent buffer before ${unsafeHhmm} IST upper-pass freeze/lockdown (${bufferMinutes} min safe return required; turn-back cutoff already passed).`,
        turnBackSummaryHi: `${unsafeHhmm} IST पर ऊपरी दर्रा जमने/बंद होने से पहले सुरक्षित वापसी के लिए पर्याप्त बफर समय नहीं है (${bufferMinutes} मिनट आवश्यक; वापसी समय निकल चुका है)।`,
      };
    }

    const turnBackTimeIst = formatIstMinutes(datePrefix, floored15);
    const hhmm = turnBackTimeIst.slice(11, 16);
    const unsafeHhmm = slot.timeIst.slice(11, 16);
    return {
      turnBackTimeIst,
      turnBackSummaryEn: `Turn back by ${hhmm} IST (${bufferMinutes} min alpine descent buffer before ${unsafeHhmm} IST freeze/closure).`,
      turnBackSummaryHi: `${hhmm} IST तक वापस मुड़ें (${unsafeHhmm} IST से पहले सुरक्षित वापसी के लिए ${bufferMinutes} मिनट बफर)।`,
    };
  }

  const maxCorridorDrive = corridor.checkpoints.reduce(
    (maxMin, cp) => Math.max(maxMin, cp.baseDriveMinutesFromStart),
    0,
  );
  const eveningBuffer = Math.ceil(1.4 * maxCorridorDrive);
  const fallbackEndMinutes = Math.max(
    departMinutes,
    Math.floor((22 * 60 - eveningBuffer) / 15) * 15,
  );
  const turnBackTimeIst = formatIstMinutes(datePrefix, fallbackEndMinutes);
  const hhmm = turnBackTimeIst.slice(11, 16);

  return {
    turnBackTimeIst,
    turnBackSummaryEn: `Clear through evening — begin descent by ${hhmm} IST before late-night temperatures drop.`,
    turnBackSummaryHi: `शाम तक मार्ग सुरक्षित — रात्रि तापमान गिरने से पहले ${hhmm} IST तक वापसी शुरू करें।`,
  };
}

export function findSafeAlternative(
  corridor: CorridorDefinition,
  timeline: readonly HourlyTimelineSlot[],
  vehicle: VehicleClass,
  departHourIst: string,
): SafeAlternative | null {
  const departSlot = timeline.find((slot) => slot.timeIst === departHourIst) ?? timeline[0];
  if (!departSlot) {
    return null;
  }

  const futureSlots = timeline.filter((slot) => slot.timeIst >= departSlot.timeIst);
  if (futureSlots.length === 0) {
    return null;
  }

  const maxCorridorElevation = corridor.checkpoints.reduce(
    (maxEl, cp) => Math.max(maxEl, cp.elevationM),
    0,
  );

  // Exclude upper-pass checkpoints that turn unsafe during the evaluated window.
  const excludedUpperPasses = new Set<string>();
  for (const cp of corridor.checkpoints) {
    if (!cp.isHighPass && cp.elevationM < maxCorridorElevation) {
      continue;
    }
    const becomesUnsafe = futureSlots.some((slot) => {
      const cpEval = slot.checkpoints.find((item) => item.checkpointId === cp.id);
      return cpEval ? isUnsafeForVehicle(cpEval.verdict, vehicle) : false;
    });
    if (becomesUnsafe) {
      excludedUpperPasses.add(cp.id);
    }
  }

  // Only checkpoints reachable from the start at departure without crossing an already-unsafe segment.
  const reachableIds = new Set<string>();
  for (const cp of corridor.checkpoints) {
    const atDepart = departSlot.checkpoints.find((item) => item.checkpointId === cp.id);
    if (!atDepart || (atDepart.verdict !== 'GO' && atDepart.verdict !== 'CAUTION')) {
      break;
    }
    reachableIds.add(cp.id);
  }

  interface CandidateWindow {
    consecutiveHours: number;
    safeUntilIst: string;
    atDepartVerdict: Verdict;
  }

  const evaluateCandidate = (cpId: string): CandidateWindow | null => {
    if (excludedUpperPasses.has(cpId) || !reachableIds.has(cpId)) {
      return null;
    }
    const atDepart = departSlot.checkpoints.find((item) => item.checkpointId === cpId);
    if (!atDepart || (atDepart.verdict !== 'GO' && atDepart.verdict !== 'CAUTION')) {
      return null;
    }

    let consecutiveHours = 0;
    let safeUntilIst = atDepart.timeIst;
    for (const slot of futureSlots) {
      const cpEval = slot.checkpoints.find((item) => item.checkpointId === cpId);
      if (!cpEval || (cpEval.verdict !== 'GO' && cpEval.verdict !== 'CAUTION')) {
        break;
      }
      consecutiveHours += 1;
      safeUntilIst = slot.timeIst;
    }

    return { consecutiveHours, safeUntilIst, atDepartVerdict: atDepart.verdict };
  };

  const sortedByElevationDesc = [...corridor.checkpoints].sort(
    (a, b) => b.elevationM - a.elevationM,
  );
  const minRequiredHours = Math.min(2, futureSlots.length);

  for (const cp of sortedByElevationDesc) {
    const candidate = evaluateCandidate(cp.id);
    if (candidate && candidate.consecutiveHours >= minRequiredHours) {
      return {
        checkpointId: cp.id,
        checkpointName: cp.name,
        elevationM: cp.elevationM,
        verdict: candidate.atDepartVerdict,
        safeUntilIst: candidate.safeUntilIst,
        reason: `Highest lower-elevation stop (${cp.elevationM} m) staying ${candidate.atDepartVerdict} until ${candidate.safeUntilIst.slice(11, 16)} IST.`,
      };
    }
  }

  // Fallback to base town (or any lower-elevation stop safe at departure) if no checkpoint has >= 2h.
  const baseTown = corridor.checkpoints[0];
  if (baseTown) {
    const baseCandidate = evaluateCandidate(baseTown.id);
    if (baseCandidate) {
      return {
        checkpointId: baseTown.id,
        checkpointName: baseTown.name,
        elevationM: baseTown.elevationM,
        verdict: baseCandidate.atDepartVerdict,
        safeUntilIst: baseCandidate.safeUntilIst,
        reason: `Base town shelter (${baseTown.elevationM} m) remains ${baseCandidate.atDepartVerdict} until ${baseCandidate.safeUntilIst.slice(11, 16)} IST while upper stops deteriorate.`,
      };
    }
  }

  return null;
}
