import type {
  CorridorDefinition,
  CorridorWeatherSnapshot,
  HourlyWeatherPoint,
} from '@turnback/contracts';

export function buildDryClearSnapshot(
  corridor: CorridorDefinition,
  dateStr: string,
): CorridorWeatherSnapshot {
  const checkpoints: Record<string, HourlyWeatherPoint[]> = {};
  for (const cp of corridor.checkpoints) {
    checkpoints[cp.id] = Array.from({ length: 24 }, (_, hour) => ({
      timeIst: `${dateStr}T${String(hour).padStart(2, '0')}:00`,
      temperature2m: 5,
      dewPoint2m: -3,
      soilTemperature0cm: 3,
      snowfallCm: 0,
      snowDepthM: 0,
      precipitationMm: 0,
      freezingLevelHeightM: 3800,
      visibilityM: 10000,
      windSpeed10mKmh: 8,
      isDay: hour >= 7 && hour <= 17 ? 1 : 0,
    }));
  }
  return {
    corridorId: corridor.id,
    fetchedAtUtc: `${dateStr}T03:00:00.000Z`,
    sourceModel: 'test-dry-clear',
    isHistoricalReplay: false,
    checkpoints,
  };
}

export function buildSevereBlackIceSnapshot(
  corridor: CorridorDefinition,
  dateStr: string,
): CorridorWeatherSnapshot {
  const checkpoints: Record<string, HourlyWeatherPoint[]> = {};
  for (const cp of corridor.checkpoints) {
    checkpoints[cp.id] = Array.from({ length: 24 }, (_, hour) => {
      const isThaw = hour >= 6 && hour < 9;
      return {
        timeIst: `${dateStr}T${String(hour).padStart(2, '0')}:00`,
        temperature2m: isThaw ? 2.5 : -6.0,
        dewPoint2m: isThaw ? -1.0 : -7.0,
        soilTemperature0cm: isThaw ? 1.5 : -5.5,
        snowfallCm: isThaw ? 0.5 : 0.6,
        snowDepthM: 0.12,
        precipitationMm: 1.0,
        freezingLevelHeightM: isThaw ? 3400 : 1800,
        visibilityM: 800,
        windSpeed10mKmh: 25,
        isDay: hour >= 7 && hour <= 16 ? 1 : 0,
      };
    });
  }
  return {
    corridorId: corridor.id,
    fetchedAtUtc: `${dateStr}T03:00:00.000Z`,
    sourceModel: 'test-severe-black-ice',
    isHistoricalReplay: false,
    checkpoints,
  };
}
