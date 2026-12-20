import type {
  CorridorDefinition,
  CorridorWeatherSnapshot,
  PlaceSuggestion,
  RoutingSource,
} from '@turnback/contracts';
import {
  OPEN_METEO_HOURLY_FIELDS,
  buildGeodesicPath,
  parseOpenMeteoSnapshots,
  samplePolylinePoints,
  type ElevationRoutePoint,
  type RouteCoordinate,
  type SampledRoutePoint,
} from '@turnback/core';

const OSRM_TIMEOUT_MS = 5_000;
const ELEVATION_TIMEOUT_MS = 6_000;
const WEATHER_TIMEOUT_MS = 8_000;

interface OsrmRouteResponse {
  code?: string;
  routes?: Array<{
    distance?: number;
    duration?: number;
    geometry?: {
      coordinates?: Array<[number, number]>;
    };
  }>;
}

export async function fetchOsrmGeometry(
  origin: PlaceSuggestion,
  destination: PlaceSuggestion,
  fetchFn: typeof fetch,
): Promise<{
  points: SampledRoutePoint[];
  totalDistanceKm: number;
  estimatedMinutes: number;
  routingSource: RoutingSource;
}> {
  const url = `https://router.project-osrm.org/route/v1/driving/${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}?overview=full&geometries=geojson`;
  try {
    const res = await fetchFn(url, { signal: AbortSignal.timeout(OSRM_TIMEOUT_MS) });
    if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
    const data = (await res.json()) as OsrmRouteResponse;
    const first = data.routes?.[0];
    const coordsRaw = first?.geometry?.coordinates;
    if (data.code !== 'Ok' || !first || !Array.isArray(coordsRaw) || coordsRaw.length < 2) {
      throw new Error(`OSRM returned code=${data.code ?? 'missing'}`);
    }

    const coords: RouteCoordinate[] = coordsRaw
      .filter((pair): pair is [number, number] => Array.isArray(pair) && pair.length >= 2)
      .map(([lon, lat]) => ({ latitude: lat, longitude: lon }));

    if (coords.length < 2) throw new Error('OSRM geometry empty');

    const totalDistanceKm = Math.max(0.5, Number(((first.distance ?? 0) / 1000).toFixed(2)));
    const estimatedMinutes = Math.max(5, Math.round((first.duration ?? 0) / 60));
    const points = samplePolylinePoints(coords, 20, totalDistanceKm);
    return { points, totalDistanceKm, estimatedMinutes, routingSource: 'OSRM' };
  } catch {
    const fallback = buildGeodesicPath(origin, destination, 20);
    return {
      points: fallback.points,
      totalDistanceKm: fallback.totalDistanceKm,
      estimatedMinutes: fallback.estimatedMinutes,
      routingSource: 'GEODESIC_FALLBACK',
    };
  }
}

export async function fetchCopernicusElevations(
  points: readonly SampledRoutePoint[],
  originElevM: number,
  destElevM: number,
  fetchFn: typeof fetch,
): Promise<ElevationRoutePoint[]> {
  try {
    const params = new URLSearchParams({
      latitude: points.map((p) => p.latitude.toFixed(5)).join(','),
      longitude: points.map((p) => p.longitude.toFixed(5)).join(','),
    });
    const res = await fetchFn(`https://api.open-meteo.com/v1/elevation?${params.toString()}`, {
      signal: AbortSignal.timeout(ELEVATION_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Elevation HTTP ${res.status}`);
    const payload = (await res.json()) as { elevation?: number[] };
    const elevations = payload.elevation;
    if (!Array.isArray(elevations) || elevations.length !== points.length) {
      throw new Error('Elevation array mismatch');
    }
    return points.map((p, idx) => {
      const e = elevations[idx];
      const fallback =
        originElevM + (destElevM - originElevM) * (idx / Math.max(1, points.length - 1));
      return {
        ...p,
        elevationM:
          typeof e === 'number' && Number.isFinite(e)
            ? Math.max(0, Math.round(e))
            : Math.round(fallback),
      };
    });
  } catch {
    return points.map((p, idx) => ({
      ...p,
      elevationM: Math.max(
        0,
        Math.round(
          originElevM + (destElevM - originElevM) * (idx / Math.max(1, points.length - 1)),
        ),
      ),
    }));
  }
}

export async function fetchCorridorWeather(
  corridor: CorridorDefinition,
  fetchedAtUtc: string,
  fetchFn: typeof fetch,
): Promise<CorridorWeatherSnapshot> {
  const params = new URLSearchParams({
    latitude: corridor.checkpoints.map((c) => c.latitude.toFixed(5)).join(','),
    longitude: corridor.checkpoints.map((c) => c.longitude.toFixed(5)).join(','),
    elevation: corridor.checkpoints.map((c) => String(c.elevationM)).join(','),
    hourly: OPEN_METEO_HOURLY_FIELDS.join(','),
    past_days: '2',
    forecast_days: '3',
    timezone: 'Asia/Kolkata',
  });
  const url = `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
  const res = await fetchFn(url, { signal: AbortSignal.timeout(WEATHER_TIMEOUT_MS) });
  if (!res.ok) {
    throw new Error(`Open-Meteo Forecast HTTP ${res.status}`);
  }
  const raw = (await res.json()) as unknown;
  const snapshots = parseOpenMeteoSnapshots([corridor], raw, {
    fetchedAtUtc,
    sourceModel: 'open-meteo-forecast',
    isHistoricalReplay: false,
  });
  const snapshot = snapshots[0];
  if (!snapshot) throw new Error('Failed to parse weather snapshot for custom route');
  return snapshot;
}
