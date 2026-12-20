import type {
  CorridorDefinition,
  CorridorWeatherSnapshot,
  CustomRoutePlanRequest,
  CustomRoutePlanResponse,
  PlaceSuggestion,
  RoutingSource,
} from '@turnback/contracts';
import { buildCustomCorridorFromProfile, evaluateCorridor } from '@turnback/core';
import { toIstDateParts } from '../handlers/types.js';
import {
  fetchCopernicusElevations,
  fetchCorridorWeather,
  fetchOsrmGeometry,
} from './customRouteFetchers.js';

const GEOCODE_TTL_MS = 10 * 60_000;
const ROUTE_CACHE_TTL_MS = 15 * 60_000;
const GEOCODE_TIMEOUT_MS = 6_000;

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

interface CachedRouteBundle {
  corridor: CorridorDefinition;
  snapshot: CorridorWeatherSnapshot;
  routingSource: RoutingSource;
  totalDistanceKm: number;
  estimatedClearMinutes: number;
  sampledPointCount: number;
}

const geocodeCache = new Map<string, CacheEntry<PlaceSuggestion[]>>();
const routeCache = new Map<string, CacheEntry<CachedRouteBundle>>();

interface OpenMeteoGeocodingResult {
  id?: number;
  name?: string;
  admin1?: string;
  country?: string;
  country_code?: string;
  latitude?: number;
  longitude?: number;
  elevation?: number;
}

export interface CustomRoutePlannerOptions {
  fetchFn?: typeof fetch;
  now?: () => Date;
  bypassCache?: boolean;
}

export async function searchPlaces(
  rawQuery: string,
  options?: CustomRoutePlannerOptions,
): Promise<PlaceSuggestion[]> {
  const query = rawQuery.trim();
  if (query.length < 2) return [];

  const cacheKey = query.toLowerCase();
  const nowMs = (options?.now ?? (() => new Date()))().getTime();
  if (!options?.bypassCache) {
    const cached = geocodeCache.get(cacheKey);
    if (cached && cached.expiresAt > nowMs) return cached.value;
  }

  const fetchFn = options?.fetchFn ?? fetch;
  const params = new URLSearchParams({
    name: query,
    count: '8',
    language: 'en',
    format: 'json',
  });
  const url = `https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`;
  const response = await fetchFn(url, { signal: AbortSignal.timeout(GEOCODE_TIMEOUT_MS) });
  if (!response.ok) {
    throw new Error(`Open-Meteo Geocoding HTTP ${response.status}`);
  }

  const payload = (await response.json()) as { results?: OpenMeteoGeocodingResult[] };
  const rows = Array.isArray(payload.results) ? payload.results : [];

  const normalized: PlaceSuggestion[] = rows
    .filter(
      (r): r is OpenMeteoGeocodingResult & { name: string; latitude: number; longitude: number } =>
        typeof r.name === 'string' &&
        typeof r.latitude === 'number' &&
        Number.isFinite(r.latitude) &&
        typeof r.longitude === 'number' &&
        Number.isFinite(r.longitude),
    )
    .map((r, idx) => ({
      id: String(r.id ?? `${r.latitude.toFixed(3)}-${r.longitude.toFixed(3)}-${idx}`),
      name: r.name,
      ...(typeof r.admin1 === 'string' && r.admin1.trim() ? { admin1: r.admin1.trim() } : {}),
      country: typeof r.country === 'string' && r.country.trim() ? r.country.trim() : 'Unknown',
      countryCode:
        typeof r.country_code === 'string' && r.country_code.trim().length >= 2
          ? r.country_code.trim().toUpperCase()
          : 'XX',
      latitude: Number(r.latitude.toFixed(5)),
      longitude: Number(r.longitude.toFixed(5)),
      elevationM:
        typeof r.elevation === 'number' && Number.isFinite(r.elevation)
          ? Math.round(r.elevation)
          : 0,
    }));

  // Prioritize Indian alpine matches while keeping global winter routes accessible.
  normalized.sort((a, b) => (a.countryCode === 'IN' ? 0 : 1) - (b.countryCode === 'IN' ? 0 : 1));

  const top = normalized.slice(0, 6);
  if (!options?.bypassCache) {
    geocodeCache.set(cacheKey, { expiresAt: nowMs + GEOCODE_TTL_MS, value: top });
  }
  return top;
}

export async function planCustomRoute(
  req: CustomRoutePlanRequest,
  options?: CustomRoutePlannerOptions,
): Promise<CustomRoutePlanResponse> {
  const now = (options?.now ?? (() => new Date()))();
  const nowMs = now.getTime();
  const fetchFn = options?.fetchFn ?? fetch;
  const { origin, destination, vehicle, snowChains, departHourIst } = req;
  const { dateIst } = toIstDateParts(now);

  const cacheKey = [
    origin.latitude.toFixed(3),
    origin.longitude.toFixed(3),
    destination.latitude.toFixed(3),
    destination.longitude.toFixed(3),
    dateIst,
  ].join('|');

  let bundle = !options?.bypassCache ? routeCache.get(cacheKey)?.value : undefined;
  const cachedExpires = !options?.bypassCache ? (routeCache.get(cacheKey)?.expiresAt ?? 0) : 0;

  if (!bundle || cachedExpires <= nowMs) {
    const geometry = await fetchOsrmGeometry(origin, destination, fetchFn);
    const profile = await fetchCopernicusElevations(
      geometry.points,
      origin.elevationM,
      destination.elevationM,
      fetchFn,
    );
    const corridor = buildCustomCorridorFromProfile({
      origin,
      destination,
      samples: profile,
      totalDistanceKm: geometry.totalDistanceKm,
      estimatedClearMinutes: geometry.estimatedMinutes,
    });
    const snapshot = await fetchCorridorWeather(corridor, now.toISOString(), fetchFn);

    bundle = {
      corridor,
      snapshot,
      routingSource: geometry.routingSource,
      totalDistanceKm: geometry.totalDistanceKm,
      estimatedClearMinutes: geometry.estimatedMinutes,
      sampledPointCount: profile.length,
    };

    if (!options?.bypassCache) {
      routeCache.set(cacheKey, { expiresAt: nowMs + ROUTE_CACHE_TTL_MS, value: bundle });
    }
  }

  const departIso = `${dateIst}T${String(departHourIst).padStart(2, '0')}:00`;
  const evaluation = evaluateCorridor({
    corridor: bundle.corridor,
    snapshot: bundle.snapshot,
    vehicle,
    snowChains,
    departHourIst: departIso,
    nowUtc: now.toISOString(),
    reports: [],
  });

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
  for (const cp of bundle.corridor.checkpoints) {
    const series = bundle.snapshot.checkpoints[cp.id] ?? [];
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

  return {
    corridor: bundle.corridor,
    evaluation,
    telemetryByCheckpoint,
    routingSource: bundle.routingSource,
    totalDistanceKm: bundle.totalDistanceKm,
    estimatedClearMinutes: bundle.estimatedClearMinutes,
    sampledPointCount: bundle.sampledPointCount,
  };
}

export function clearCustomRouteCaches(): void {
  geocodeCache.clear();
  routeCache.clear();
}
