import { CORRIDORS } from '@turnback/core';
import { jsonResponse, type ApiDependencies, type ApiResponse } from './types.js';

export async function handleHealth(deps: ApiDependencies): Promise<ApiResponse> {
  const status = deps.ingestor.getStatus();
  let latestSnapshotAt = status.lastIngestedAtUtc;

  if (!latestSnapshotAt && CORRIDORS[0]) {
    try {
      const latest = await deps.repo.getLatestSnapshot(CORRIDORS[0].id);
      latestSnapshotAt = latest?.fetchedAtUtc ?? null;
    } catch {
      latestSnapshotAt = null;
    }
  }

  return jsonResponse(200, {
    ok: true,
    storageBackend: deps.repo.backend,
    region: deps.region ?? process.env['AWS_REGION'] ?? 'ap-south-1',
    latestSnapshotAt,
    lastIngestionError: status.lastError,
    batchMode: status.batchMode,
    corridorCount: CORRIDORS.length,
  });
}
