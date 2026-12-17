import type { FieldReport } from '@turnback/contracts';
import { describe, expect, it } from 'vitest';
import {
  decayFieldReports,
  evaluateCorridor,
  requireCorridorById,
  summarizeCheckpointReports,
} from '../index.js';
import { buildDryClearSnapshot, buildSevereBlackIceSnapshot } from './testHelpers.js';

const NOW_UTC = '2026-12-17T06:00:00.000Z'; // 11:30 IST

function makeReport(
  reportType: FieldReport['reportType'],
  minutesAgo: number,
  checkpointId = 'atal-south-portal',
): FieldReport {
  const reportedMs = Date.parse(NOW_UTC) - minutesAgo * 60_000;
  return {
    reportId: `rep-${reportType}-${minutesAgo}`,
    corridorId: 'manali-sissu',
    checkpointId,
    reportType,
    reportedAtUtc: new Date(reportedMs).toISOString(),
  };
}

describe('reportDecay and safety invariants', () => {
  it('computes FRESH (<120m), AGING (120-360m), and STALE (>360m) weights accurately', () => {
    const decayed = decayFieldReports(
      [
        makeReport('BLACK_ICE_SKID', 30),
        makeReport('BLACK_ICE_SKID', 240),
        makeReport('BLACK_ICE_SKID', 420),
      ],
      NOW_UTC,
      'manali-sissu',
    );

    expect(decayed[0]!.freshness).toBe('FRESH');
    expect(decayed[0]!.effectiveWeight).toBe(1.0);
    expect(decayed[1]!.freshness).toBe('AGING');
    expect(decayed[1]!.effectiveWeight).toBe(0.5);
    expect(decayed[2]!.freshness).toBe('STALE');
    expect(decayed[2]!.effectiveWeight).toBe(0.0);
  });

  it('applies weighted BLACK_ICE_SKID score additions and ignores stale reports', () => {
    const freshSummary = summarizeCheckpointReports(
      decayFieldReports([makeReport('BLACK_ICE_SKID', 30)], NOW_UTC),
    );
    const agingSummary = summarizeCheckpointReports(
      decayFieldReports([makeReport('BLACK_ICE_SKID', 240)], NOW_UTC),
    );
    const staleSummary = summarizeCheckpointReports(
      decayFieldReports([makeReport('BLACK_ICE_SKID', 420)], NOW_UTC),
    );

    expect(freshSummary.riskDelta).toBe(25);
    expect(agingSummary.riskDelta).toBe(13);
    expect(staleSummary.riskDelta).toBe(0);
  });

  it('forces DO_NOT_CROSS for FRESH ROAD_BLOCKED even with snowChains=true', () => {
    const corridor = requireCorridorById('manali-sissu');
    const snapshot = buildDryClearSnapshot(corridor, '2026-12-17');
    const result = evaluateCorridor({
      corridor,
      snapshot,
      vehicle: 'AWD_4X4',
      snowChains: true,
      departHourIst: '2026-12-17T09:00',
      nowUtc: NOW_UTC,
      reports: [makeReport('ROAD_BLOCKED', 15)],
    });

    expect(result.verdict).toBe('DO_NOT_CROSS');
    expect(result.turnBackTimeIst).toBeNull();
  });

  it('elevates verdict floor to 4X4_ONLY for FRESH POLICE_4X4_ONLY', () => {
    const corridor = requireCorridorById('manali-sissu');
    const snapshot = buildDryClearSnapshot(corridor, '2026-12-17');
    const result = evaluateCorridor({
      corridor,
      snapshot,
      vehicle: '2WD_HATCH',
      snowChains: true,
      departHourIst: '2026-12-17T09:00',
      nowUtc: NOW_UTC,
      reports: [makeReport('POLICE_4X4_ONLY', 20)],
    });

    expect(result.verdict).toBe('4X4_ONLY');
    expect(result.turnBackTimeIst).toBeNull();
  });

  it('HARD INVARIANT: 5-minute-old ROAD_OPEN report NEVER clears severe weather verdict', () => {
    const corridor = requireCorridorById('manali-sissu');
    const snapshot = buildSevereBlackIceSnapshot(corridor, '2026-12-17');

    const baseline = evaluateCorridor({
      corridor,
      snapshot,
      vehicle: '2WD_HATCH',
      snowChains: false,
      departHourIst: '2026-12-17T09:00',
      nowUtc: NOW_UTC,
      reports: [],
    });

    const withRoadOpen = evaluateCorridor({
      corridor,
      snapshot,
      vehicle: '2WD_HATCH',
      snowChains: false,
      departHourIst: '2026-12-17T09:00',
      nowUtc: NOW_UTC,
      reports: [makeReport('ROAD_OPEN', 5, 'sissu')],
    });

    expect(baseline.verdict).toBe('DO_NOT_CROSS');
    expect(withRoadOpen.verdict).toBe('DO_NOT_CROSS');
    expect(withRoadOpen.peakRiskScore).toBe(baseline.peakRiskScore);
    expect(withRoadOpen.activeReports[0]!.ignoredForSafetyClearance).toBe(true);
  });
});
