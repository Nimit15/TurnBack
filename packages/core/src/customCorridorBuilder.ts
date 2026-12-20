import {
  CorridorDefinitionSchema,
  type CorridorCheckpoint,
  type CorridorDefinition,
  type PlaceSuggestion,
} from '@turnback/contracts';
import type { ElevationRoutePoint } from './geoSampling.js';

export {
  buildGeodesicPath,
  haversineDistanceKm,
  samplePolylinePoints,
  type ElevationRoutePoint,
  type RouteCoordinate,
  type SampledRoutePoint,
} from './geoSampling.js';

const MAX_CHECKPOINTS = 6;

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 22) || 'point'
  );
}

function shortRouteHash(origin: PlaceSuggestion, destination: PlaceSuggestion): string {
  const seed = `${origin.latitude.toFixed(3)},${origin.longitude.toFixed(3)}:${destination.latitude.toFixed(3)},${destination.longitude.toFixed(3)}`;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).slice(0, 5);
}

export function selectPeakPreservingIndices(
  samples: readonly ElevationRoutePoint[],
  maxCheckpoints = MAX_CHECKPOINTS,
): { indices: number[]; summitIndex: number } {
  if (samples.length < 2) {
    throw new Error('At least 2 route samples are required to select checkpoints.');
  }

  let summitIndex = 0;
  let summitElev = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < samples.length; i++) {
    const elev = samples[i]?.elevationM ?? 0;
    if (elev > summitElev) {
      summitElev = elev;
      summitIndex = i;
    }
  }

  const last = samples.length - 1;
  const chosen = new Set<number>([0, last, summitIndex]);
  const cap = Math.min(Math.max(2, maxCheckpoints), samples.length);

  if (samples.length > cap) {
    const slots = cap - chosen.size;
    for (let slot = 1; slot <= slots; slot++) {
      const targetIdx = Math.round((last * slot) / (slots + 1));
      let bestIdx = -1;
      let bestScore = Number.NEGATIVE_INFINITY;
      for (let i = 1; i < last; i++) {
        if (chosen.has(i)) continue;
        let minGap = Number.POSITIVE_INFINITY;
        for (const existing of chosen) minGap = Math.min(minGap, Math.abs(existing - i));
        const score = minGap - Math.abs(i - targetIdx) * 0.6;
        if (score > bestScore) {
          bestScore = score;
          bestIdx = i;
        }
      }
      if (bestIdx >= 0) chosen.add(bestIdx);
    }
  } else {
    for (let i = 0; i <= last; i++) chosen.add(i);
  }

  return { indices: Array.from(chosen).sort((a, b) => a - b), summitIndex };
}

export interface BuildCustomCorridorInput {
  origin: PlaceSuggestion;
  destination: PlaceSuggestion;
  samples: readonly ElevationRoutePoint[];
  totalDistanceKm: number;
  estimatedClearMinutes: number;
}

export function buildCustomCorridorFromProfile(
  input: BuildCustomCorridorInput,
): CorridorDefinition {
  const { origin, destination, samples, totalDistanceKm, estimatedClearMinutes } = input;
  const { indices, summitIndex } = selectPeakPreservingIndices(samples, MAX_CHECKPOINTS);

  const safeTotalKm = Math.max(0.5, totalDistanceKm);
  const safeTotalMin = Math.max(5, Math.round(estimatedClearMinutes));
  const peakElev = Math.max(...samples.map((s) => s.elevationM));
  const lastSampleIdx = samples.length - 1;

  const checkpoints: CorridorCheckpoint[] = indices.map((sampleIdx, pos) => {
    const pt = samples[sampleIdx]!;
    const elev = Math.max(0, Math.min(7000, Math.round(pt.elevationM)));
    const isStart = sampleIdx === 0;
    const isEnd = sampleIdx === lastSampleIdx;
    const isSummit = sampleIdx === summitIndex && !isStart && !isEnd;
    const ratio = Math.min(1, Math.max(0, pt.distanceKm / safeTotalKm));
    const distKm = isStart
      ? 0
      : isEnd
        ? Number(safeTotalKm.toFixed(1))
        : Number(pt.distanceKm.toFixed(1));
    const driveMinutes = isStart
      ? 0
      : isEnd
        ? safeTotalMin
        : Math.max(1, Math.round(safeTotalMin * ratio));

    const kmLabel = `${Math.round(distKm)} km`;
    const riseFromOrigin = elev - Math.round(samples[0]?.elevationM ?? elev);
    const name = isStart
      ? origin.name
      : isEnd
        ? destination.name
        : isSummit
          ? 'High Pass Summit'
          : elev >= peakElev - 250 && peakElev >= 1800
            ? `Upper Ridge (${kmLabel})`
            : riseFromOrigin < 80
              ? `Valley Point (${kmLabel})`
              : sampleIdx < summitIndex
                ? `Ascent Point (${kmLabel})`
                : `Descent Point (${kmLabel})`;

    const nameHi = isStart
      ? origin.name
      : isEnd
        ? destination.name
        : isSummit
          ? 'उच्च दर्रा शिखर'
          : `मार्ग बिंदु (${kmLabel})`;

    return {
      id: isStart ? 'cp-start' : isEnd ? 'cp-end' : isSummit ? 'cp-summit' : `cp-${pos}`,
      name,
      nameHi,
      elevationM: elev,
      latitude: pt.latitude,
      longitude: pt.longitude,
      distanceFromStartKm: distKm,
      baseDriveMinutesFromStart: driveMinutes,
      hasMobileNetwork: !(elev >= 3100 || (!isStart && !isEnd && elev >= 2800)),
      shelterTown: sampleIdx <= summitIndex ? origin.name : destination.name,
      isHighPass: elev >= 2200 || (peakElev >= 1800 && elev >= peakElev - 300),
    };
  });

  for (let i = 1; i < checkpoints.length; i++) {
    const prev = checkpoints[i - 1]!;
    const curr = checkpoints[i]!;
    if (curr.distanceFromStartKm < prev.distanceFromStartKm) {
      curr.distanceFromStartKm = prev.distanceFromStartKm;
    }
    if (curr.baseDriveMinutesFromStart < prev.baseDriveMinutesFromStart) {
      curr.baseDriveMinutesFromStart = prev.baseDriveMinutesFromStart;
    }
  }

  const corridorId = `custom-${slugify(origin.name)}-to-${slugify(destination.name)}-${shortRouteHash(origin, destination)}`;
  const stateLabel = origin.admin1 ?? destination.admin1 ?? origin.country;
  const regionLabel =
    origin.admin1 && destination.admin1 && origin.admin1 !== destination.admin1
      ? `${origin.admin1} → ${destination.admin1}`
      : stateLabel;

  return CorridorDefinitionSchema.parse({
    id: corridorId,
    name: `${origin.name} – ${destination.name}`,
    nameHi: `${origin.name} – ${destination.name}`,
    state: stateLabel,
    regionLabel,
    emergencyHelplines: {
      national: '112',
      localLabel: `${stateLabel} Emergency Control`,
      localNumber: '112',
    },
    checkpoints,
  });
}
