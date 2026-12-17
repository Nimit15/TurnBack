import {
  CorridorWeatherSnapshotSchema,
  type CorridorWeatherSnapshot,
  type HourlyWeatherPoint,
} from '@turnback/contracts';

interface CheckpointReplayCurve {
  id: string;
  elevationM: number;
  dec5SnowCm: number;
  dec5PrecipMm: number;
  baseSnowDepthM: number;
  morningPeakTempC: number;
  morningPeakSoilC: number;
  afternoonRefreezeTempC: number;
  afternoonRefreezeSoilC: number;
  eveningSoilC: number;
}

const CHECKPOINT_CURVES: readonly CheckpointReplayCurve[] = [
  {
    id: 'manali',
    elevationM: 2050,
    dec5SnowCm: 0,
    dec5PrecipMm: 0.6,
    baseSnowDepthM: 0,
    morningPeakTempC: 8.2,
    morningPeakSoilC: 5.5,
    afternoonRefreezeTempC: 4.5,
    afternoonRefreezeSoilC: 2.8,
    eveningSoilC: 1.5,
  },
  {
    id: 'solang-valley',
    elevationM: 2560,
    dec5SnowCm: 0.3,
    dec5PrecipMm: 0.4,
    baseSnowDepthM: 0.015,
    morningPeakTempC: 4.6,
    morningPeakSoilC: 2.4,
    afternoonRefreezeTempC: 0.9,
    afternoonRefreezeSoilC: 0.8,
    eveningSoilC: -0.6,
  },
  {
    id: 'dhundi',
    elevationM: 2840,
    dec5SnowCm: 0.8,
    dec5PrecipMm: 0.8,
    baseSnowDepthM: 0.05,
    morningPeakTempC: 3.1,
    morningPeakSoilC: 1.8,
    afternoonRefreezeTempC: -1.6,
    afternoonRefreezeSoilC: -2.2,
    eveningSoilC: -4.8,
  },
  {
    id: 'atal-south-portal',
    elevationM: 3060,
    dec5SnowCm: 1.0,
    dec5PrecipMm: 1.0,
    baseSnowDepthM: 0.07,
    morningPeakTempC: 2.2,
    morningPeakSoilC: 1.2,
    afternoonRefreezeTempC: -2.8,
    afternoonRefreezeSoilC: -3.6,
    eveningSoilC: -6.2,
  },
  {
    id: 'sissu',
    elevationM: 3120,
    dec5SnowCm: 1.2,
    dec5PrecipMm: 1.2,
    baseSnowDepthM: 0.09,
    morningPeakTempC: 1.8,
    morningPeakSoilC: 0.9,
    afternoonRefreezeTempC: -3.6,
    afternoonRefreezeSoilC: -4.5,
    eveningSoilC: -7.4,
  },
];

function freezingLevelAtHour(dayOffset: number, hour: number): number {
  if (dayOffset === 0) {
    return hour >= 14 ? 2650 : 2950;
  }
  // Dec 6: Sunny morning thaw (09:00-13:00 at 3350-3450m), then sharp afternoon drop (14:00-19:00)
  if (hour >= 9 && hour <= 12) {
    return 3420;
  }
  if (hour === 13) {
    return 3320;
  }
  if (hour === 14) {
    return 2750;
  }
  if (hour === 15) {
    return 2450;
  }
  if (hour === 16) {
    return 2250;
  }
  if (hour >= 17) {
    return 2120;
  }
  return 3180;
}

function buildHourlySeries(curve: CheckpointReplayCurve): HourlyWeatherPoint[] {
  const dates = ['2026-12-05', '2026-12-06'] as const;
  const points: HourlyWeatherPoint[] = [];

  for (let dayOffset = 0; dayOffset < dates.length; dayOffset++) {
    const dateStr = dates[dayOffset]!;
    for (let hour = 0; hour < 24; hour++) {
      const hh = String(hour).padStart(2, '0');
      const timeIst = `${dateStr}T${hh}:00`;
      const isDay: 0 | 1 = hour >= 7 && hour <= 16 ? 1 : 0;
      const freezingLevelHeightM = freezingLevelAtHour(dayOffset, hour);

      let temperature2m = curve.morningPeakTempC - 2.0;
      let soilTemperature0cm = curve.morningPeakSoilC - 1.0;
      let snowfallCm = 0;
      let precipitationMm = 0;
      let visibilityM = 9500;
      let windSpeed10mKmh = 11;

      if (dayOffset === 0) {
        if (hour >= 14 && hour <= 18) {
          snowfallCm = curve.dec5SnowCm;
          precipitationMm = curve.dec5PrecipMm;
          visibilityM = curve.elevationM >= 2800 ? 1800 : 6000;
        }
        temperature2m = curve.morningPeakTempC - 1.5;
        soilTemperature0cm = curve.morningPeakSoilC - 0.8;
      } else {
        // Dec 6 narrative arc
        if (hour >= 9 && hour <= 13) {
          temperature2m = curve.morningPeakTempC;
          soilTemperature0cm = curve.morningPeakSoilC;
          visibilityM = 10000;
          windSpeed10mKmh = 9;
        } else if (hour === 14) {
          temperature2m = curve.afternoonRefreezeTempC + 1.2;
          soilTemperature0cm = curve.elevationM >= 2800 ? -0.8 : curve.afternoonRefreezeSoilC + 0.8;
          visibilityM = curve.elevationM >= 2800 ? 3500 : 8000;
          windSpeed10mKmh = 18;
        } else if (hour === 15) {
          temperature2m = curve.afternoonRefreezeTempC + 0.5;
          soilTemperature0cm =
            curve.elevationM >= 2800
              ? Math.max(-4.2, curve.afternoonRefreezeSoilC + 0.4)
              : curve.afternoonRefreezeSoilC;
          visibilityM = curve.elevationM >= 2800 ? 3200 : 7800;
          windSpeed10mKmh = 20;
        } else if (hour === 16) {
          temperature2m = curve.afternoonRefreezeTempC;
          soilTemperature0cm =
            curve.elevationM >= 2800
              ? Math.min(-5.2, curve.afternoonRefreezeSoilC - 0.8)
              : curve.afternoonRefreezeSoilC;
          visibilityM = curve.elevationM >= 2800 ? 1900 : 7500;
          windSpeed10mKmh = 22;
        } else if (hour >= 17) {
          temperature2m = curve.eveningSoilC + 1.0;
          soilTemperature0cm = curve.eveningSoilC;
          visibilityM = curve.elevationM >= 2800 ? 1400 : 7000;
          windSpeed10mKmh = 24;
        } else {
          temperature2m = curve.morningPeakTempC - 1.4;
          soilTemperature0cm = curve.morningPeakSoilC - 0.2;
        }
      }

      const dewSpread = isDay === 0 && dayOffset === 1 && hour >= 17 ? 1.1 : 3.2;
      points.push({
        timeIst,
        temperature2m,
        dewPoint2m: Number((temperature2m - dewSpread).toFixed(1)),
        soilTemperature0cm,
        snowfallCm,
        snowDepthM: curve.baseSnowDepthM,
        precipitationMm,
        freezingLevelHeightM,
        visibilityM,
        windSpeed10mKmh,
        isDay,
      });
    }
  }

  return points;
}

export function buildDec6AtalReplaySnapshot(): CorridorWeatherSnapshot {
  const checkpoints: Record<string, HourlyWeatherPoint[]> = {};
  for (const curve of CHECKPOINT_CURVES) {
    checkpoints[curve.id] = buildHourlySeries(curve);
  }

  return CorridorWeatherSnapshotSchema.parse({
    corridorId: 'manali-sissu',
    fetchedAtUtc: '2026-12-06T03:30:00.000Z',
    sourceModel: 'turnback-historical-replay-dec6',
    isHistoricalReplay: true,
    checkpoints,
  });
}

export const DEC6_ATAL_REPLAY_SNAPSHOT: CorridorWeatherSnapshot = buildDec6AtalReplaySnapshot();
export const DEC6_ATAL_REPLAY_NOW_UTC = '2026-12-06T03:30:00.000Z';
