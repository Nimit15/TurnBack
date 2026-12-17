import {
  AdviseRequestSchema,
  AdvisorResponseSchema,
  CreateReportRequestSchema,
  EvaluationResultSchema,
  HourlyWeatherPointSchema,
  VehicleClassSchema,
} from '@turnback/contracts';
import { describe, expect, it } from 'vitest';
import {
  CORRIDORS,
  DEC6_ATAL_REPLAY_NOW_UTC,
  DEC6_ATAL_REPLAY_SNAPSHOT,
  computeReportFreshness,
  decayFieldReports,
  evaluateCheckpointHour,
  evaluateCorridor,
  requireCorridorById,
  scoreToVerdict,
} from '../index.js';
import { buildDryClearSnapshot } from './testHelpers.js';

describe('contracts validation and domain invariants', () => {
  it.each([
    'manali-sissu',
    'shimla-narkanda',
    'joshimath-auli',
    'mussoorie-dhanaulti',
    'gangtok-tsomgo',
  ])(
    'evaluates %s into a strict EvaluationResultSchema output with 17 hourly slots (06:00-22:00 IST)',
    (corridorId) => {
      const corridor = requireCorridorById(corridorId);
      const snapshot = buildDryClearSnapshot(corridor, '2026-12-17');
      const result = evaluateCorridor({
        corridor,
        snapshot,
        vehicle: '2WD_HATCH',
        snowChains: false,
        departHourIst: '2026-12-17T09:00',
        nowUtc: '2026-12-17T03:30:00.000Z',
      });

      expect(EvaluationResultSchema.safeParse(result).success).toBe(true);
      expect(result.hourlyTimeline).toHaveLength(17);
      expect(result.hourlyTimeline[0]!.timeIst).toBe('2026-12-17T06:00');
      expect(result.hourlyTimeline[16]!.timeIst).toBe('2026-12-17T22:00');
      expect(result.dataFreshness.attribution).toContain('CC BY 4.0');
    },
  );

  it('validates emergency helpline 112 and bilingual names on every corridor', () => {
    for (const corridor of CORRIDORS) {
      expect(corridor.emergencyHelplines.national).toBe('112');
      expect(corridor.nameHi.length).toBeGreaterThan(0);
      for (const cp of corridor.checkpoints) {
        expect(cp.nameHi.length).toBeGreaterThan(0);
        expect(cp.elevationM).toBeGreaterThan(500);
      }
    }
  });

  it('rejects invalid hourly weather timestamps and negative snowfall in contracts', () => {
    expect(
      HourlyWeatherPointSchema.safeParse({
        timeIst: '17-12-2026 09:00',
        temperature2m: 0,
        dewPoint2m: -1,
        soilTemperature0cm: 0,
        snowfallCm: 0,
        snowDepthM: 0,
        precipitationMm: 0,
        freezingLevelHeightM: 2500,
        visibilityM: 10000,
        windSpeed10mKmh: 5,
        isDay: 1,
      }).success,
    ).toBe(false);

    expect(
      HourlyWeatherPointSchema.safeParse({
        timeIst: '2026-12-17T09:00',
        temperature2m: 0,
        dewPoint2m: -1,
        soilTemperature0cm: 0,
        snowfallCm: -0.5,
        snowDepthM: 0,
        precipitationMm: 0,
        freezingLevelHeightM: 2500,
        visibilityM: 10000,
        windSpeed10mKmh: 5,
        isDay: 1,
      }).success,
    ).toBe(false);
  });

  it('validates API request and advisor response schemas', () => {
    expect(VehicleClassSchema.safeParse('4WD_TANK').success).toBe(false);
    expect(
      CreateReportRequestSchema.safeParse({
        corridorId: 'manali-sissu',
        checkpointId: 'dhundi',
        reportType: 'BLACK_ICE_SKID',
        idempotencyKey: 'idem-12345678',
      }).success,
    ).toBe(true);

    expect(
      AdviseRequestSchema.safeParse({
        corridorId: 'manali-sissu',
        vehicle: '2WD_SUV',
        snowChains: true,
        departHourIst: '2026-12-17T09:00',
        question: 'Can I cross Atal Tunnel at 14:00?',
      }).success,
    ).toBe(true);

    expect(
      AdvisorResponseSchema.safeParse({
        corridorId: 'manali-sissu',
        advice: 'Turn back before 12:15 IST.',
        referencedTurnBackTimeIst: '2026-12-17T12:15',
        referencedVerdict: 'CAUTION',
        cedarAudit: [
          {
            action: 'ReadCorridorRisk',
            decision: 'ALLOW',
            reason: 'Read-only deterministic ground truth permitted',
            evaluatedAtUtc: '2026-12-17T04:00:00.000Z',
          },
        ],
        modelId: 'apac.amazon.nova-lite-v1:0',
        generatedAtUtc: '2026-12-17T04:00:01.000Z',
      }).success,
    ).toBe(true);
  });

  it.each([
    { age: 0, expectedFreshness: 'FRESH', expectedWeight: 1.0 },
    { age: 119, expectedFreshness: 'FRESH', expectedWeight: 1.0 },
    { age: 120, expectedFreshness: 'AGING', expectedWeight: 0.5 },
    { age: 360, expectedFreshness: 'AGING', expectedWeight: 0.5 },
    { age: 361, expectedFreshness: 'STALE', expectedWeight: 0.0 },
  ])(
    'decays report age $age min cleanly to $expectedFreshness ($expectedWeight)',
    ({ age, expectedFreshness, expectedWeight }) => {
      const res = computeReportFreshness(age);
      expect(res.freshness).toBe(expectedFreshness);
      expect(res.effectiveWeight).toBe(expectedWeight);
    },
  );

  it('marks dataFreshness.isStale true when snapshot is older than 90 minutes (non-replay)', () => {
    const corridor = requireCorridorById('joshimath-auli');
    const snapshot = buildDryClearSnapshot(corridor, '2026-12-17');
    const result = evaluateCorridor({
      corridor,
      snapshot,
      vehicle: '2WD_SUV',
      snowChains: false,
      departHourIst: '2026-12-17T09:00',
      nowUtc: '2026-12-17T05:30:00.000Z', // 150 min after 03:00Z fetch
    });

    expect(result.dataFreshness.ageMinutes).toBe(150);
    expect(result.dataFreshness.isStale).toBe(true);
  });

  it('clamps scoreToVerdict inputs strictly below 0 and above 100', () => {
    expect(scoreToVerdict(-15, '2WD_HATCH', false)).toBe('GO');
    expect(scoreToVerdict(150, 'AWD_4X4', true)).toBe('DO_NOT_CROSS');
  });

  it('handles 0.0C wet-freeze boundary accurately in blackIceEngine', () => {
    const cp = requireCorridorById('shimla-narkanda').checkpoints[4]!; // Narkanda 2708m
    const wetFreeze = evaluateCheckpointHour(
      cp,
      [
        {
          timeIst: '2026-12-17T13:00',
          temperature2m: 2.0,
          dewPoint2m: 0.0,
          soilTemperature0cm: 1.0,
          snowfallCm: 0,
          snowDepthM: 0.01,
          precipitationMm: 1.5,
          freezingLevelHeightM: 3100,
          visibilityM: 8000,
          windSpeed10mKmh: 10,
          isDay: 1,
        },
        {
          timeIst: '2026-12-17T18:00',
          temperature2m: 0.0,
          dewPoint2m: -0.5,
          soilTemperature0cm: 0.0,
          snowfallCm: 0,
          snowDepthM: 0.01,
          precipitationMm: 0.2,
          freezingLevelHeightM: 2700,
          visibilityM: 6000,
          windSpeed10mKmh: 12,
          isDay: 0,
        },
      ],
      1,
    );

    expect(wetFreeze.surfaceHazard).toBe('MELT_REFREEZE_BLACK_ICE');
    expect(wetFreeze.blackIceLikely).toBe(true);
    expect(wetFreeze.riskScore).toBeGreaterThanOrEqual(50);
  });

  it('preserves ROAD_OPEN non-downgrade when weather is 4X4_ONLY (not only DO_NOT_CROSS)', () => {
    const corridor = requireCorridorById('manali-sissu');
    const result = evaluateCorridor({
      corridor,
      snapshot: DEC6_ATAL_REPLAY_SNAPSHOT,
      vehicle: 'AWD_4X4',
      snowChains: false,
      departHourIst: '2026-12-06T15:00',
      nowUtc: '2026-12-06T09:30:00.000Z',
      reports: [
        {
          reportId: 'open-1',
          corridorId: 'manali-sissu',
          checkpointId: 'sissu',
          reportType: 'ROAD_OPEN',
          reportedAtUtc: '2026-12-06T09:20:00.000Z',
        },
      ],
    });

    expect(result.verdict).toBe('4X4_ONLY');
    expect(result.activeReports[0]!.ignoredForSafetyClearance).toBe(true);
  });

  it('filters field reports strictly by corridorId in decayFieldReports', () => {
    const filtered = decayFieldReports(
      [
        {
          reportId: 'r1',
          corridorId: 'manali-sissu',
          checkpointId: 'sissu',
          reportType: 'BLACK_ICE_SKID',
          reportedAtUtc: '2026-12-17T03:00:00.000Z',
        },
        {
          reportId: 'r2',
          corridorId: 'gangtok-tsomgo',
          checkpointId: 'tsomgo-lake',
          reportType: 'ROAD_BLOCKED',
          reportedAtUtc: '2026-12-17T03:00:00.000Z',
        },
      ],
      '2026-12-17T03:15:00.000Z',
      'manali-sissu',
    );
    expect(filtered).toHaveLength(1);
    expect(filtered[0]!.reportId).toBe('r1');
  });

  it('provides non-empty bilingual English and Hindi labels and summaries', () => {
    const corridor = requireCorridorById('manali-sissu');
    const result = evaluateCorridor({
      corridor,
      snapshot: DEC6_ATAL_REPLAY_SNAPSHOT,
      vehicle: '2WD_HATCH',
      snowChains: false,
      departHourIst: '2026-12-06T09:00',
      nowUtc: DEC6_ATAL_REPLAY_NOW_UTC,
    });

    expect(result.verdictLabelEn.length).toBeGreaterThan(5);
    expect(result.verdictLabelHi.length).toBeGreaterThan(5);
    expect(result.turnBackSummaryEn).toContain('IST');
    expect(result.turnBackSummaryHi).toContain('IST');
  });

  it('throws cleanly on unknown corridorId or mismatched snapshot corridorId', () => {
    expect(() => requireCorridorById('does-not-exist')).toThrow(/Unknown corridorId/);
    const manali = requireCorridorById('manali-sissu');
    const shimla = requireCorridorById('shimla-narkanda');
    const shimlaSnap = buildDryClearSnapshot(shimla, '2026-12-17');
    expect(() =>
      evaluateCorridor({
        corridor: manali,
        snapshot: shimlaSnap,
        vehicle: '2WD_HATCH',
        snowChains: false,
        departHourIst: '2026-12-17T09:00',
        nowUtc: '2026-12-17T03:30:00.000Z',
      }),
    ).toThrow(/Corridor mismatch/);
  });

  it('does not elevate floor for STALE (>360m) ROAD_BLOCKED or POLICE_4X4_ONLY reports', () => {
    const corridor = requireCorridorById('manali-sissu');
    const snapshot = buildDryClearSnapshot(corridor, '2026-12-17');
    const result = evaluateCorridor({
      corridor,
      snapshot,
      vehicle: '2WD_HATCH',
      snowChains: false,
      departHourIst: '2026-12-17T09:00',
      nowUtc: '2026-12-17T10:00:00.000Z',
      reports: [
        {
          reportId: 'stale-block',
          corridorId: 'manali-sissu',
          checkpointId: 'sissu',
          reportType: 'ROAD_BLOCKED',
          reportedAtUtc: '2026-12-17T02:00:00.000Z', // 480m ago -> STALE
        },
      ],
    });
    expect(result.verdict).toBe('GO');
    expect(result.activeReports[0]!.freshness).toBe('STALE');
    expect(result.activeReports[0]!.effectiveWeight).toBe(0);
  });
});
