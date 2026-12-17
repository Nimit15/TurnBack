import type {
  DecayedFieldReport,
  FieldReport,
  ReportFreshness,
  Verdict,
} from '@turnback/contracts';

const VERDICT_RANK: Record<Verdict, number> = {
  GO: 0,
  CAUTION: 1,
  '4X4_ONLY': 2,
  DO_NOT_CROSS: 3,
};

export function compareVerdicts(a: Verdict, b: Verdict): number {
  return VERDICT_RANK[a] - VERDICT_RANK[b];
}

export function maxVerdict(a: Verdict, b: Verdict): Verdict {
  return VERDICT_RANK[a] >= VERDICT_RANK[b] ? a : b;
}

export function computeReportFreshness(ageMinutes: number): {
  freshness: ReportFreshness;
  effectiveWeight: number;
} {
  if (ageMinutes < 120) {
    return { freshness: 'FRESH', effectiveWeight: 1.0 };
  }
  if (ageMinutes <= 360) {
    return { freshness: 'AGING', effectiveWeight: 0.5 };
  }
  return { freshness: 'STALE', effectiveWeight: 0.0 };
}

export function decayFieldReports(
  reports: readonly FieldReport[],
  nowUtc: string,
  corridorId?: string,
): DecayedFieldReport[] {
  const nowMs = Date.parse(nowUtc);
  if (!Number.isFinite(nowMs)) {
    throw new Error(`Invalid nowUtc timestamp: ${nowUtc}`);
  }

  return reports
    .filter((report) => (corridorId ? report.corridorId === corridorId : true))
    .map((report) => {
      const reportedMs = Date.parse(report.reportedAtUtc);
      const ageMinutes = Number.isFinite(reportedMs)
        ? Math.max(0, Math.round((nowMs - reportedMs) / 60_000))
        : 9999;
      const { freshness, effectiveWeight } = computeReportFreshness(ageMinutes);

      return {
        ...report,
        ageMinutes,
        freshness,
        effectiveWeight,
        ignoredForSafetyClearance: false,
      };
    });
}

export interface CheckpointReportAdjustment {
  riskDelta: number;
  forcedFloorVerdict: Verdict | null;
  blockedByReport: boolean;
  reasons: string[];
  blackIceReported: boolean;
}

export function summarizeCheckpointReports(
  reportsForCheckpoint: readonly DecayedFieldReport[],
): CheckpointReportAdjustment {
  let riskDelta = 0;
  let forcedFloorVerdict: Verdict | null = null;
  let blockedByReport = false;
  let blackIceReported = false;
  const reasons: string[] = [];

  for (const report of reportsForCheckpoint) {
    if (report.effectiveWeight === 0) {
      continue;
    }

    switch (report.reportType) {
      case 'ROAD_BLOCKED': {
        if (report.freshness === 'FRESH') {
          forcedFloorVerdict = maxVerdict(forcedFloorVerdict ?? 'DO_NOT_CROSS', 'DO_NOT_CROSS');
          blockedByReport = true;
          reasons.push(`Active road closure reported (${report.ageMinutes}m ago)`);
        } else {
          riskDelta += Math.round(15 * report.effectiveWeight);
          reasons.push(`Aging road blockage report (${report.ageMinutes}m ago)`);
        }
        break;
      }
      case 'POLICE_4X4_ONLY': {
        if (report.freshness === 'FRESH') {
          forcedFloorVerdict = maxVerdict(forcedFloorVerdict ?? '4X4_ONLY', '4X4_ONLY');
          reasons.push(`Police 4x4-only checkpoint active (${report.ageMinutes}m ago)`);
        } else {
          riskDelta += Math.round(12 * report.effectiveWeight);
          reasons.push(`Earlier police 4x4 advisory (${report.ageMinutes}m ago)`);
        }
        break;
      }
      case 'BLACK_ICE_SKID': {
        const delta = Math.round(25 * report.effectiveWeight);
        riskDelta += delta;
        blackIceReported = true;
        reasons.push(
          `Field black-ice/skid report (+${delta} risk, ${report.ageMinutes}m ago, ${report.freshness})`,
        );
        break;
      }
      case 'ROAD_OPEN': {
        // HARD SAFETY INVARIANT: ROAD_OPEN never lowers meteorological risk or clears 4X4_ONLY / DO_NOT_CROSS.
        break;
      }
    }
  }

  return {
    riskDelta,
    forcedFloorVerdict,
    blockedByReport,
    reasons,
    blackIceReported,
  };
}
