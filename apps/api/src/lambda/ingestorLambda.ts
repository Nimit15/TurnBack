import { WeatherIngestor, type IngestorOptions } from '../services/ingestor.js';
import type { StorageRepository } from '../storage/repository.js';
import { getSharedDynamoDependencies } from './runtime.js';

export interface IngestorLambdaResult {
  corridorsIngested: number;
  fetchedAtUtc: string | null;
  usedFallback: boolean;
  batchMode: 'single_batch' | 'per_corridor_fallback' | null;
  corridorIds: string[];
}

export async function ingestAllCorridors(
  repo: StorageRepository,
  options?: IngestorOptions,
): Promise<IngestorLambdaResult> {
  const ingestor = new WeatherIngestor(repo, options);
  const snapshots = await ingestor.refreshAllCorridors();
  const status = ingestor.getStatus();
  const usedFallback = status.batchMode === 'per_corridor_fallback';

  console.info(
    JSON.stringify({
      level: 'info',
      event: 'ingestor_completed',
      corridorsIngested: snapshots.length,
      fetchedAtUtc: status.lastIngestedAtUtc,
      usedFallback,
    }),
  );

  return {
    corridorsIngested: snapshots.length,
    fetchedAtUtc: status.lastIngestedAtUtc,
    usedFallback,
    batchMode: status.batchMode,
    corridorIds: snapshots.map((s) => s.corridorId),
  };
}

export const handler = async (_event?: unknown): Promise<IngestorLambdaResult> => {
  const deps = getSharedDynamoDependencies();
  return ingestAllCorridors(deps.repo);
};
