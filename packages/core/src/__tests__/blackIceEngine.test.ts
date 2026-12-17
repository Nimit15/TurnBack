import type { CorridorCheckpoint, HourlyWeatherPoint } from '@turnback/contracts';
import { describe, expect, it } from 'vitest';
import { evaluateCheckpointHour, scoreToVerdict } from '../index.js';

const SISSU_CHECKPOINT: CorridorCheckpoint = {
  id: 'sissu',
  name: 'Sissu North Portal',
  nameHi: 'सिस्सू नॉर्थ पोर्टल',
  elevationM: 3120,
  latitude: 32.4785,
  longitude: 77.1292,
  distanceFromStartKm: 38,
  baseDriveMinutesFromStart: 75,
  hasMobileNetwork: false,
  shelterTown: 'Sissu',
  isHighPass: true,
};

function makePoint(overrides: Partial<HourlyWeatherPoint> = {}): HourlyWeatherPoint {
  return {
    timeIst: '2026-12-17T18:00',
    temperature2m: 2,
    dewPoint2m: -2,
    soilTemperature0cm: 1,
    snowfallCm: 0,
    snowDepthM: 0,
    precipitationMm: 0,
    freezingLevelHeightM: 3400,
    visibilityM: 10000,
    windSpeed10mKmh: 10,
    isDay: 1,
    ...overrides,
  };
}

describe('blackIceEngine physics regimes', () => {
  it('triggers MELT_REFREEZE_BLACK_ICE after daytime thaw + moisture followed by freeze', () => {
    const series: HourlyWeatherPoint[] = [
      makePoint({
        timeIst: '2026-12-17T12:00',
        temperature2m: 3.5,
        soilTemperature0cm: 2.0,
        snowDepthM: 0.04,
        precipitationMm: 1.2,
        freezingLevelHeightM: 3350,
      }),
      makePoint({
        timeIst: '2026-12-17T18:00',
        temperature2m: -2.0,
        dewPoint2m: -3.0,
        soilTemperature0cm: -2.5,
        snowDepthM: 0.04,
        freezingLevelHeightM: 2650,
        isDay: 0,
      }),
    ];

    const result = evaluateCheckpointHour(SISSU_CHECKPOINT, series, 1);
    expect(result.surfaceHazard).toBe('MELT_REFREEZE_BLACK_ICE');
    expect(result.blackIceLikely).toBe(true);
    expect(result.aboveFreezingLevel).toBe(true);
    expect(result.riskScore).toBeGreaterThanOrEqual(70);
    expect(scoreToVerdict(result.riskScore, '2WD_HATCH', false)).not.toBe('GO');
  });

  it('keeps dry cold night as DRY / GO (control test preventing false alarms)', () => {
    const series: HourlyWeatherPoint[] = Array.from({ length: 12 }, (_, idx) =>
      makePoint({
        timeIst: `2026-12-17T${String(idx + 8).padStart(2, '0')}:00`,
        temperature2m: -10.0,
        dewPoint2m: -15.0,
        soilTemperature0cm: -12.0,
        snowfallCm: 0,
        snowDepthM: 0,
        precipitationMm: 0,
        freezingLevelHeightM: 2200,
        visibilityM: 10000,
        isDay: idx < 8 ? 1 : 0,
      }),
    );

    const result = evaluateCheckpointHour(SISSU_CHECKPOINT, series, series.length - 1);
    expect(result.surfaceHazard).toBe('DRY');
    expect(result.blackIceLikely).toBe(false);
    expect(result.riskScore).toBeLessThan(28);
    expect(scoreToVerdict(result.riskScore, '2WD_HATCH', false)).toBe('GO');
  });

  it('triggers HARD_SNOWPACK_ICE on persistent sub-zero Sissu snowpack (-17.5C / -22.5C soil)', () => {
    const series: HourlyWeatherPoint[] = [
      makePoint({
        timeIst: '2026-12-16T12:00',
        temperature2m: -12.0,
        soilTemperature0cm: -15.0,
        snowfallCm: 1.4,
        snowDepthM: 0.12,
        freezingLevelHeightM: 2900,
      }),
      makePoint({
        timeIst: '2026-12-17T18:00',
        temperature2m: -17.5,
        dewPoint2m: -20.0,
        soilTemperature0cm: -22.5,
        snowfallCm: 0,
        snowDepthM: 0.12,
        freezingLevelHeightM: 3060,
        isDay: 0,
      }),
    ];

    const result = evaluateCheckpointHour(SISSU_CHECKPOINT, series, 1);
    expect(result.surfaceHazard).toBe('HARD_SNOWPACK_ICE');
    expect(result.blackIceLikely).toBe(true);
    expect(result.riskScore).toBeGreaterThanOrEqual(70);
    expect(scoreToVerdict(result.riskScore, '2WD_HATCH', false)).not.toBe('GO');
  });

  it('triggers HARD_SNOWPACK_ICE when prior 36h snowfall >= 0.5cm even if snowDepth is low', () => {
    const series: HourlyWeatherPoint[] = [
      makePoint({
        timeIst: '2026-12-16T14:00',
        temperature2m: -4.0,
        soilTemperature0cm: -4.0,
        snowfallCm: 0.8,
        snowDepthM: 0.01,
        freezingLevelHeightM: 2800,
      }),
      makePoint({
        timeIst: '2026-12-17T18:00',
        temperature2m: -7.0,
        soilTemperature0cm: -5.5,
        snowfallCm: 0,
        snowDepthM: 0.01,
        freezingLevelHeightM: 2900,
        isDay: 0,
      }),
    ];

    const result = evaluateCheckpointHour(SISSU_CHECKPOINT, series, 1);
    expect(result.surfaceHazard).toBe('HARD_SNOWPACK_ICE');
    expect(result.blackIceLikely).toBe(true);
  });

  it('classifies heavy snowfall with low visibility as HEAVY_SNOW_LOW_VIS', () => {
    const series: HourlyWeatherPoint[] = [
      makePoint({
        timeIst: '2026-12-17T15:00',
        temperature2m: -3.0,
        dewPoint2m: -3.5,
        soilTemperature0cm: -2.5,
        snowfallCm: 2.4,
        snowDepthM: 0.14,
        precipitationMm: 2.4,
        freezingLevelHeightM: 2500,
        visibilityM: 400,
        windSpeed10mKmh: 40,
        isDay: 1,
      }),
    ];

    const result = evaluateCheckpointHour(SISSU_CHECKPOINT, series, 0);
    expect(result.surfaceHazard).toBe('HEAVY_SNOW_LOW_VIS');
    expect(result.riskScore).toBeGreaterThanOrEqual(75);
    expect(result.riskScore).toBeLessThanOrEqual(100);
  });

  it('detects aboveFreezingLevel within 150m margin below freezing level height', () => {
    const series = [
      makePoint({
        freezingLevelHeightM: 3250, // Sissu is 3120m -> within 150m
        soilTemperature0cm: -0.2,
        snowDepthM: 0.02,
      }),
    ];
    const result = evaluateCheckpointHour(SISSU_CHECKPOINT, series, 0);
    expect(result.aboveFreezingLevel).toBe(true);
  });

  it('adds post-sunset dew condensation risk at night when spread <= 1.5C', () => {
    const dayPoint = makePoint({
      isDay: 1,
      temperature2m: 0.2,
      dewPoint2m: -3.0,
      soilTemperature0cm: 0.2,
      snowDepthM: 0.02,
      freezingLevelHeightM: 3000,
    });
    const nightCondensing = makePoint({
      isDay: 0,
      temperature2m: 0.2,
      dewPoint2m: -0.5,
      soilTemperature0cm: 0.2,
      snowDepthM: 0.02,
      freezingLevelHeightM: 3000,
    });

    const dayScore = evaluateCheckpointHour(SISSU_CHECKPOINT, [dayPoint], 0).riskScore;
    const nightScore = evaluateCheckpointHour(SISSU_CHECKPOINT, [nightCondensing], 0).riskScore;
    expect(nightScore).toBeGreaterThan(dayScore);
  });
});
