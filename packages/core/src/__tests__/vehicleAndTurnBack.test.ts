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

  it('prefers highest lower-elevation snow-point staying safe >= 2h over dropping to valley floor', () => {
    const corridor = requireCorridorById('manali-sissu');
    // Sissu/Dhundi/Atal freeze at 13:00; Solang (2560m) stays CAUTION for 09:00..15:00 then turns 4X4_ONLY at 16:00.
    // Manali (2050m) stays GO all day. Must pick Solang (2560m) with safeUntilIst = 15:00, not Manali!
    const timeline = ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00'].map(
      (hhmm) => ({
        timeIst: `2026-12-17T${hhmm}`,
        corridorFreezingLevelM: hhmm >= '13:00' ? 2400 : 3300,
        worstVerdict: (hhmm >= '13:00' ? 'DO_NOT_CROSS' : 'CAUTION') as 'DO_NOT_CROSS' | 'CAUTION',
        peakRiskScore: hhmm >= '13:00' ? 85 : 35,
        checkpoints: corridor.checkpoints.map((cp) => {
          let verdict: 'GO' | 'CAUTION' | '4X4_ONLY' | 'DO_NOT_CROSS' = 'GO';
          if (cp.isHighPass && hhmm >= '13:00') {
            verdict = 'DO_NOT_CROSS';
          } else if (cp.id === 'solang-valley') {
            verdict = hhmm >= '16:00' ? '4X4_ONLY' : 'CAUTION';
          }
          return {
            checkpointId: cp.id,
            timeIst: `2026-12-17T${hhmm}`,
            riskScore: verdict === 'DO_NOT_CROSS' ? 85 : verdict === '4X4_ONLY' ? 58 : 35,
            surfaceHazard: 'WET_SLIPPERY' as const,
            blackIceLikely: verdict === 'DO_NOT_CROSS',
            aboveFreezingLevel: cp.elevationM >= 2800 && hhmm >= '13:00',
            verdict,
            reasons: ['test'],
          };
        }),
      }),
    );

    const alt = findSafeAlternative(corridor, timeline, '2WD_HATCH', '2026-12-17T09:00');
    expect(alt).not.toBeNull();
    expect(alt!.checkpointId).toBe('solang-valley');
    expect(alt!.elevationM).toBe(2560);
    expect(alt!.safeUntilIst).toBe('2026-12-17T15:00');
  });

  it('explains insufficient descent buffer when turnBackTimeIst is null while departure is still CAUTION/4X4_ONLY', () => {
    const corridor = requireCorridorById('manali-sissu');
    // Depart 15:00 (pass is 4X4_ONLY, passable for AWD_4X4), pass turns DO_NOT_CROSS at 16:00.
    // Sissu requires 105m buffer -> 16:00 - 105m = 14:15 < 15:00 -> null turnBackTimeIst.
    const timeline = ['15:00', '16:00', '17:00'].map((hhmm) => ({
      timeIst: `2026-12-06T${hhmm}`,
      corridorFreezingLevelM: hhmm === '15:00' ? 2450 : 2250,
      worstVerdict: (hhmm === '15:00' ? '4X4_ONLY' : 'DO_NOT_CROSS') as '4X4_ONLY' | 'DO_NOT_CROSS',
      peakRiskScore: hhmm === '15:00' ? 70 : 86,
      checkpoints: corridor.checkpoints.map((cp) => ({
        checkpointId: cp.id,
        timeIst: `2026-12-06T${hhmm}`,
        riskScore: cp.id === 'sissu' ? (hhmm === '15:00' ? 70 : 86) : 25,
        surfaceHazard: 'MELT_REFREEZE_BLACK_ICE' as const,
        blackIceLikely: true,
        aboveFreezingLevel: cp.elevationM >= 2500,
        verdict: (cp.id === 'sissu' ? (hhmm === '15:00' ? '4X4_ONLY' : 'DO_NOT_CROSS') : 'GO') as
          '4X4_ONLY' | 'DO_NOT_CROSS' | 'GO',
        reasons: ['test'],
      })),
    }));

    const result = computeTurnBackClock(corridor, timeline, 'AWD_4X4', '2026-12-06T15:00');
    expect(result.turnBackTimeIst).toBeNull();
    expect(result.turnBackSummaryEn.toLowerCase()).toContain('insufficient descent buffer');
    expect(result.turnBackSummaryEn).toContain('16:00 IST');
    expect(result.turnBackSummaryHi).toContain('16:00 IST');
    expect(result.turnBackSummaryHi).toContain('पर्याप्त');
  });
});
