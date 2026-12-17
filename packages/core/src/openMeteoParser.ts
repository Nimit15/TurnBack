import {
  CorridorWeatherSnapshotSchema,
  type CorridorDefinition,
  type CorridorWeatherSnapshot,
  type HourlyWeatherPoint,
} from '@turnback/contracts';
import { z } from 'zod';

export const OPEN_METEO_HOURLY_FIELDS = [
  'temperature_2m',
  'dew_point_2m',
  'soil_temperature_0cm',
  'snowfall',
  'snow_depth',
  'precipitation',
  'freezing_level_height',
  'visibility',
  'wind_speed_10m',
  'is_day',
] as const;

const NullableNumberArraySchema = z.array(z.number().finite().nullable()).optional();

const RawOpenMeteoHourlySchema = z.object({
  time: z.array(z.string()),
  temperature_2m: NullableNumberArraySchema,
  dew_point_2m: NullableNumberArraySchema,
  soil_temperature_0cm: NullableNumberArraySchema,
  snowfall: NullableNumberArraySchema,
  snow_depth: NullableNumberArraySchema,
  precipitation: NullableNumberArraySchema,
  freezing_level_height: NullableNumberArraySchema,
  visibility: NullableNumberArraySchema,
  wind_speed_10m: NullableNumberArraySchema,
  is_day: NullableNumberArraySchema,
});

const RawOpenMeteoLocationSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
  elevation: z.number().optional(),
  timezone: z.string().optional(),
  hourly: RawOpenMeteoHourlySchema,
});

type RawOpenMeteoLocation = z.infer<typeof RawOpenMeteoLocationSchema>;

function readNumericAt(
  series: ReadonlyArray<number | null> | undefined,
  index: number,
  fallback: number,
  minValue?: number,
): number {
  const val = series?.[index];
  if (typeof val === 'number' && Number.isFinite(val)) {
    return minValue !== undefined ? Math.max(minValue, val) : val;
  }
  for (let offset = 1; offset <= 3; offset++) {
    const prev = series?.[index - offset];
    if (typeof prev === 'number' && Number.isFinite(prev)) {
      return minValue !== undefined ? Math.max(minValue, prev) : prev;
    }
    const next = series?.[index + offset];
    if (typeof next === 'number' && Number.isFinite(next)) {
      return minValue !== undefined ? Math.max(minValue, next) : next;
    }
  }
  return minValue !== undefined ? Math.max(minValue, fallback) : fallback;
}

function normalizeIstHour(rawTime: string): string {
  // Open-Meteo with timezone=Asia/Kolkata returns YYYY-MM-DDTHH:MM
  return rawTime.length >= 16 ? `${rawTime.slice(0, 13)}:00` : rawTime;
}

function parseLocationHourly(
  loc: RawOpenMeteoLocation,
  fallbackElevationM: number,
): HourlyWeatherPoint[] {
  const { hourly } = loc;
  const points: HourlyWeatherPoint[] = [];

  for (let i = 0; i < hourly.time.length; i++) {
    const timeRaw = hourly.time[i];
    if (!timeRaw) {
      continue;
    }
    const rawIsDay = readNumericAt(hourly.is_day, i, 1);
    points.push({
      timeIst: normalizeIstHour(timeRaw),
      temperature2m: readNumericAt(hourly.temperature_2m, i, 0),
      dewPoint2m: readNumericAt(hourly.dew_point_2m, i, -2),
      soilTemperature0cm: readNumericAt(hourly.soil_temperature_0cm, i, 0),
      snowfallCm: readNumericAt(hourly.snowfall, i, 0, 0),
      snowDepthM: readNumericAt(hourly.snow_depth, i, 0, 0),
      precipitationMm: readNumericAt(hourly.precipitation, i, 0, 0),
      freezingLevelHeightM: readNumericAt(hourly.freezing_level_height, i, fallbackElevationM),
      visibilityM: readNumericAt(hourly.visibility, i, 10000, 0),
      windSpeed10mKmh: readNumericAt(hourly.wind_speed_10m, i, 0, 0),
      isDay: rawIsDay >= 0.5 ? 1 : 0,
    });
  }

  return points;
}

export interface OpenMeteoNullReport {
  totalCheckpoints: number;
  totalNullValues: number;
  totalDataPoints: number;
}

export function normalizeOpenMeteoArray(raw: unknown): RawOpenMeteoLocation[] {
  if (Array.isArray(raw)) {
    return z.array(RawOpenMeteoLocationSchema).parse(raw);
  }
  return [RawOpenMeteoLocationSchema.parse(raw)];
}

export function countNullFieldsInOpenMeteoResponse(raw: unknown): OpenMeteoNullReport {
  const locations = normalizeOpenMeteoArray(raw);
  let totalNullValues = 0;
  let totalDataPoints = 0;

  for (const loc of locations) {
    const steps = loc.hourly.time.length;
    for (const field of OPEN_METEO_HOURLY_FIELDS) {
      const series = loc.hourly[field];
      totalDataPoints += steps;
      if (!series || series.length !== steps) {
        totalNullValues += steps;
        continue;
      }
      for (const value of series) {
        if (value === null || !Number.isFinite(value)) {
          totalNullValues += 1;
        }
      }
    }
  }

  return {
    totalCheckpoints: locations.length,
    totalNullValues,
    totalDataPoints,
  };
}

export interface ParseOpenMeteoOptions {
  fetchedAtUtc: string;
  sourceModel?: string;
  isHistoricalReplay?: boolean;
}

export function parseOpenMeteoSnapshots(
  corridors: readonly CorridorDefinition[],
  raw: unknown,
  options: ParseOpenMeteoOptions,
): CorridorWeatherSnapshot[] {
  const locations = normalizeOpenMeteoArray(raw);
  const expectedCount = corridors.reduce((sum, corridor) => sum + corridor.checkpoints.length, 0);

  if (locations.length !== expectedCount) {
    throw new Error(
      `Open-Meteo location count mismatch: expected ${expectedCount} checkpoints across ${corridors.length} corridors, received ${locations.length}`,
    );
  }

  let cursor = 0;
  const snapshots: CorridorWeatherSnapshot[] = [];

  for (const corridor of corridors) {
    const checkpoints: Record<string, HourlyWeatherPoint[]> = {};
    for (const cp of corridor.checkpoints) {
      const loc = locations[cursor];
      cursor += 1;
      if (!loc) {
        throw new Error(`Missing Open-Meteo location entry for checkpoint ${cp.id}`);
      }
      checkpoints[cp.id] = parseLocationHourly(loc, cp.elevationM);
    }

    snapshots.push(
      CorridorWeatherSnapshotSchema.parse({
        corridorId: corridor.id,
        fetchedAtUtc: options.fetchedAtUtc,
        sourceModel: options.sourceModel ?? 'open-meteo-forecast',
        isHistoricalReplay: options.isHistoricalReplay ?? false,
        checkpoints,
      }),
    );
  }

  return snapshots;
}
