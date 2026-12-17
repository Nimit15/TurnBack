import type { FieldReport } from '@turnback/contracts';
import { DEC6_ATAL_REPLAY_NOW_UTC } from '@turnback/core';

export function buildBarrierDemoReports(): FieldReport[] {
  const baseMs = Date.parse(DEC6_ATAL_REPLAY_NOW_UTC);
  const fresh15mAgo = new Date(baseMs - 15 * 60_000).toISOString();
  const stale7hAgo = new Date(baseMs - 7 * 60 * 60_000).toISOString();

  return [
    {
      reportId: 'demo-barricade-solang-15m',
      corridorId: 'manali-sissu',
      checkpointId: 'solang-valley',
      reportType: 'POLICE_4X4_ONLY',
      reportedAtUtc: fresh15mAgo,
      note: 'Himachal Police barrier at Solang Nallah: 2WD vehicles held; 4x4/chains only beyond Solang.',
      clientIdHash: 'demo-police-checkpost',
    },
    {
      reportId: 'demo-stale-road-open-atal-7h',
      corridorId: 'manali-sissu',
      checkpointId: 'atal-south-portal',
      reportType: 'ROAD_OPEN',
      reportedAtUtc: stale7hAgo,
      note: 'Early morning clear-road post from 7h ago (stale; ignored against afternoon freeze).',
      clientIdHash: 'demo-traveler-stale',
    },
  ];
}
