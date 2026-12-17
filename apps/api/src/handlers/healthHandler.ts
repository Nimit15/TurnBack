import { CORRIDORS } from '@turnback/core';
import { jsonResponse, type ApiDependencies, type ApiResponse } from './types.js';

export async function handleHealth(deps: ApiDependencies): Promise<ApiResponse> {
  const status = deps.ingestor.getStatus();
  return jsonResponse(200, {
    ok: true,
    storageBackend: deps.repo.backend,
    region: deps.region ?? process.env['AWS_REGION'] ?? 'ap-south-1',
    latestSnapshotAt: status.lastIngestedAtUtc,
    lastIngestionError: status.lastError,
    batchMode: status.batchMode,
    corridorCount: CORRIDORS.length,
  });
}
