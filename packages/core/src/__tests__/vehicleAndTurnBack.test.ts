import type { VehicleClass } from '@turnback/contracts';
import { describe, expect, it } from 'vitest';
import {
  compareVerdicts,
  computeTurnBackClock,
  evaluateCorridor,
  findSafeAlternative,
  requireCorridorById,
  scoreToVerdict,
} from '../index.js';
import { buildDryClearSnapshot } from './testHelpers.js';

const VEHICLES: readonly VehicleClass[] = ['2WD_HATCH', '2WD_SUV', 'AWD_4X4'];

describe('vehicle monotonicity and turnBackClock', () => {
  it('enforces monotonic risk ordering AWD_4X4 <= 2WD_SUV <= 2WD_HATCH across 25+ risk scores', () => {
    const sampleScores = [
      0, 10, 20, 27, 28, 33, 34, 39, 40, 49, 50, 54, 57, 58, 62, 66, 67, 68, 72, 74, 76, 78, 80, 82,
      85, 92, 100,
    ];

    for (const score of sampleScores) {
      for (const chains of [false, true]) {
        const v4x4 = scoreToVerdict(score, 'AWD_4X4', chains);
        const vSuv = scoreToVerdict(score, '2WD_SUV', chains);
        const vHatch = scoreToVerdict(score, '2WD_HATCH', chains);

        expect(compareVerdicts(v4x4, vSuv)).toBeLessThanOrEqual(0);
        expect(compareVerdicts(vSuv, vHatch)).toBeLessThanOrEqual(0);
      }

      for (const vehicle of VEHICLES) {
        const withChains = scoreToVerdict(score, vehicle, true);
        const noChains = scoreToVerdict(score, vehicle, false);
        expect(compareVerdicts(withChains, noChains)).toBeLessThanOrEqual(0);
      }
    }
  });

  it('gives +8 snowChains tolerance on 4X4_ONLY but never overrides riskScore >= 82 or ROAD_BLOCKED', () => {
    expect(scoreToVerdict(54, '2WD_HATCH', false)).toBe('4X4_ONLY');
    expect(scoreToVerdict(54, '2WD_HATCH', true)).toBe('CAUTION');

    expect(scoreToVerdict(82, '2WD_HATCH', true)).toBe('DO_NOT_CROSS');
    expect(scoreToVerdict(82, '2WD_SUV', true)).toBe('DO_NOT_CROSS');
    expect(scoreToVerdict(82, 'AWD_4X4', true)).toBe('DO_NOT_CROSS');

    expect(scoreToVerdict(20, 'AWD_4X4', true, { blockedByReport: true })).toBe('DO_NOT_CROSS');
  });

  it('calculates exact IST Turn-Back cutoff rounded down to 15-min intervals', () => {
    const corridor = requireCorridorById('manali-sissu');
    // Sissu has baseDriveMinutesFromStart = 75 -> ceil(1.4 * 75) = 105 min buffer.
    // Unsafe at 14:00 -> 14:00 - 105m = 12:15 IST.
    const timeline = ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00'].map(
      (hhmm) => ({
        timeIst: `2026-12-17T${hhmm}`,
        corridorFreezingLevelM: hhmm >= '14:00' ? 2500 : 3400,
        worstVerdict: (hhmm >= '14:00' ? '4X4_ONLY' : 'CAUTION') as '4X4_ONLY' | 'CAUTION',
        peakRiskScore: hhmm >= '14:00' ? 60 : 35,
        checkpoints: corridor.checkpoints.map((cp) => ({
          checkpointId: cp.id,
          timeIst: `2026-12-17T${hhmm}`,
          riskScore: cp.id === 'sissu' && hhmm >= '14:00' ? 60 : 20,
          surfaceHazard: 'WET_SLIPPERY' as const,
          blackIceLikely: hhmm >= '14:00',
          aboveFreezingLevel: cp.elevationM > 2800 && hhmm >= '14:00',
          verdict: (cp.id === 'sissu' && hhmm >= '14:00' ? '4X4_ONLY' : 'GO') as '4X4_ONLY' | 'GO',
          reasons: ['test'],
        })),
      }),
    );

    const hatchResult = computeTurnBackClock(corridor, timeline, '2WD_HATCH', '2026-12-17T09:00');
    expect(hatchResult.turnBackTimeIst).toBe('2026-12-17T12:15');

    // AWD_4X4 considers 4X4_ONLY passable, so it gets a wider window than 2WD_HATCH
    const awdResult = computeTurnBackClock(corridor, timeline, 'AWD_4X4', '2026-12-17T09:00');
    expect(awdResult.turnBackTimeIst).not.toBeNull();
    expect(awdResult.turnBackTimeIst! > hatchResult.turnBackTimeIst!).toBe(true);

    // Departing at 14:00 when Sissu is already unsafe returns null
    const lateResult = computeTurnBackClock(corridor, timeline, '2WD_HATCH', '2026-12-17T14:00');
    expect(lateResult.turnBackTimeIst).toBeNull();
  });

  it('findSafeAlternative returns highest lower-elevation GO/CAUTION checkpoint and null when none safe', () => {
    const corridor = requireCorridorById('manali-sissu');
    const timeline = ['09:00', '10:00'].map((hhmm) => ({
      timeIst: `2026-12-17T${hhmm}`,
      corridorFreezingLevelM: 2600,
      worstVerdict: 'DO_NOT_CROSS' as const,
      peakRiskScore: 85,
      checkpoints: corridor.checkpoints.map((cp) => ({
        checkpointId: cp.id,
        timeIst: `2026-12-17T${hhmm}`,
        riskScore: cp.elevationM >= 2800 ? 85 : 22,
        surfaceHazard: 'DRY' as const,
        blackIceLikely: cp.elevationM >= 2800,
        aboveFreezingLevel: cp.elevationM >= 2800,
        verdict: (cp.elevationM >= 2800 ? 'DO_NOT_CROSS' : 'GO') as 'DO_NOT_CROSS' | 'GO',
        reasons: ['test'],
      })),
    }));

    const alt = findSafeAlternative(corridor, timeline, '2WD_HATCH', '2026-12-17T09:00');
    expect(alt).not.toBeNull();
    expect(alt!.checkpointId).toBe('solang-valley');
    expect(alt!.elevationM).toBe(2560);
    expect(alt!.safeUntilIst).toBe('2026-12-17T10:00');

    const allBlockedTimeline = timeline.map((slot) => ({
      ...slot,
      checkpoints: slot.checkpoints.map((cp) => ({ ...cp, verdict: 'DO_NOT_CROSS' as const })),
    }));
    expect(
      findSafeAlternative(corridor, allBlockedTimeline, '2WD_HATCH', '2026-12-17T09:00'),
    ).toBeNull();
  });

  it('keeps clear dry corridor safe with null safeAlternative', () => {
    const corridor = requireCorridorById('shimla-narkanda');
    const snapshot = buildDryClearSnapshot(corridor, '2026-12-17');
    const result = evaluateCorridor({
      corridor,
      snapshot,
      vehicle: '2WD_HATCH',
      snowChains: false,
      departHourIst: '2026-12-17T09:00',
      nowUtc: '2026-12-17T03:30:00.000Z',
    });

    expect(result.verdict).toBe('GO');
    expect(result.safeAlternative).toBeNull();
    expect(result.turnBackTimeIst).not.toBeNull();
  });
});
