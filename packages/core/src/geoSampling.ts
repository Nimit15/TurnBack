const EARTH_RADIUS_KM = 6371;
const MOUNTAIN_ROAD_TORTUOSITY = 1.35;
const HILL_FALLBACK_SPEED_KMH = 38;

export interface RouteCoordinate {
  latitude: number;
  longitude: number;
}

export interface SampledRoutePoint extends RouteCoordinate {
  distanceKm: number;
}

export interface ElevationRoutePoint extends SampledRoutePoint {
  elevationM: number;
}

function toRadians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceKm(a: RouteCoordinate, b: RouteCoordinate): number {
  const dLat = toRadians(b.latitude - a.latitude);
  const dLon = toRadians(b.longitude - a.longitude);
  const lat1 = toRadians(a.latitude);
  const lat2 = toRadians(b.latitude);
  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLon * sinLon;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function buildGeodesicPath(
  origin: RouteCoordinate,
  destination: RouteCoordinate,
  pointCount = 20,
): { points: SampledRoutePoint[]; totalDistanceKm: number; estimatedMinutes: number } {
  const safeCount = Math.max(2, pointCount);
  const roadKm = Math.max(
    0.5,
    Number((haversineDistanceKm(origin, destination) * MOUNTAIN_ROAD_TORTUOSITY).toFixed(2)),
  );
  const points: SampledRoutePoint[] = Array.from({ length: safeCount }, (_, i) => {
    const t = i / (safeCount - 1);
    return {
      latitude: Number((origin.latitude + (destination.latitude - origin.latitude) * t).toFixed(5)),
      longitude: Number(
        (origin.longitude + (destination.longitude - origin.longitude) * t).toFixed(5),
      ),
      distanceKm: Number((roadKm * t).toFixed(2)),
    };
  });

  return {
    points,
    totalDistanceKm: roadKm,
    estimatedMinutes: Math.max(5, Math.round((roadKm / HILL_FALLBACK_SPEED_KMH) * 60)),
  };
}

export function samplePolylinePoints(
  coords: readonly RouteCoordinate[],
  maxSamples = 20,
  overrideTotalDistanceKm?: number,
): SampledRoutePoint[] {
  if (coords.length < 2) {
    throw new Error('Route polyline must contain at least 2 coordinates.');
  }

  const cumulative: number[] = [0];
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1];
    const curr = coords[i];
    cumulative.push(
      (cumulative[i - 1] ?? 0) + (prev && curr ? haversineDistanceKm(prev, curr) : 0),
    );
  }

  const rawTotal = cumulative[cumulative.length - 1] ?? 0;
  const totalKm =
    overrideTotalDistanceKm && overrideTotalDistanceKm > 0 ? overrideTotalDistanceKm : rawTotal;
  const scale = rawTotal > 0 ? totalKm / rawTotal : 1;

  const targetCount = Math.min(Math.max(2, maxSamples), coords.length);
  const selectedIndices = new Set<number>([0, coords.length - 1]);

  for (let i = 1; i < targetCount - 1; i++) {
    const targetDist = (rawTotal * i) / (targetCount - 1);
    let bestIdx = i;
    let bestDelta = Number.POSITIVE_INFINITY;
    for (let j = 1; j < coords.length - 1; j++) {
      const delta = Math.abs((cumulative[j] ?? 0) - targetDist);
      if (delta < bestDelta) {
        bestDelta = delta;
        bestIdx = j;
      }
    }
    selectedIndices.add(bestIdx);
  }

  return Array.from(selectedIndices)
    .sort((a, b) => a - b)
    .map((idx) => {
      const pt = coords[idx]!;
      return {
        latitude: Number(pt.latitude.toFixed(5)),
        longitude: Number(pt.longitude.toFixed(5)),
        distanceKm: Number(((cumulative[idx] ?? 0) * scale).toFixed(2)),
      };
    });
}
