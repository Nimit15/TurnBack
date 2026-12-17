import type { CorridorDefinition, CorridorWeatherSnapshot } from '@turnback/contracts';
import { CORRIDORS, OPEN_METEO_HOURLY_FIELDS, parseOpenMeteoSnapshots } from '@turnback/core';
import type { StorageRepository } from '../storage/repository.js';

export interface IngestorStatus {
  lastIngestedAtUtc: string | null;
  lastError: string | null;
  batchMode: 'single_batch' | 'per_corridor_fallback' | null;
}

export interface IngestorOptions {
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  corridors?: readonly CorridorDefinition[];
}

const DEFAULT_TIMEOUT_MS = 10_000;
const CACHE_MAX_AGE_MINUTES = 30;

function buildOpenMeteoUrl(corridors: readonly CorridorDefinition[]): string {
  const checkpoints = corridors.flatMap((c) => c.checkpoints);
  const params = new URLSearchParams({
    latitude: checkpoints.map((c) => c.latitude).join(','),
    longitude: checkpoints.map((c) => c.longitude).join(','),
    elevation: checkpoints.map((c) => c.elevationM).join(','),
    hourly: OPEN_METEO_HOURLY_FIELDS.join(','),
    past_days: '2',
    forecast_days: '3',
    timezone: 'Asia/Kolkata',
  });
  return `https://api.open-meteo.com/v1/forecast?${params.toString()}`;
}

export class WeatherIngestor {
  private readonly repo: StorageRepository;
  private readonly fetchFn: typeof fetch;
  private readonly timeoutMs: number;
  private readonly corridors: readonly CorridorDefinition[];
  private inFlightRefresh: Promise<CorridorWeatherSnapshot[]> | null = null;
  private status: IngestorStatus = {
    lastIngestedAtUtc: null,
    lastError: null,
    batchMode: null,
  };

  constructor(repo: StorageRepository, options?: IngestorOptions) {
    this.repo = repo;
    this.fetchFn = options?.fetchFn ?? fetch;
    this.timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.corridors = options?.corridors ?? CORRIDORS;
  }

  getStatus(): IngestorStatus {
    return { ...this.status };
  }

  private async fetchChunk(corridors: readonly CorridorDefinition[]): Promise<unknown[]> {
    const url = buildOpenMeteoUrl(corridors);
    const response = await this.fetchFn(url, {
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) {
      throw new Error(`Open-Meteo HTTP ${response.status} ${response.statusText}`);
    }
    const raw = (await response.json()) as unknown;
    return Array.isArray(raw) ? raw : [raw];
  }

  async refreshAllCorridors(): Promise<CorridorWeatherSnapshot[]> {
    if (this.inFlightRefresh) {
      return this.inFlightRefresh;
    }

    const run = async (): Promise<CorridorWeatherSnapshot[]> => {
      const fetchedAtUtc = new Date().toISOString();
      let rawLocations: unknown[];
      let batchMode: IngestorStatus['batchMode'] = 'single_batch';

      try {
        rawLocations = await this.fetchChunk(this.corridors);
      } catch (batchErr) {
        batchMode = 'per_corridor_fallback';
        try {
          const perCorridor = await Promise.all(
            this.corridors.map((corridor) => this.fetchChunk([corridor])),
          );
          rawLocations = perCorridor.flat();
        } catch (fallbackErr) {
          const message = `Batch failed (${String(batchErr)}); fallback failed (${String(fallbackErr)})`;
          this.status = {
            ...this.status,
            lastError: message,
          };
          throw new Error(message);
        }
      }

      const snapshots = parseOpenMeteoSnapshots(this.corridors, rawLocations, {
        fetchedAtUtc,
      });

      await Promise.all(snapshots.map((snapshot) => this.repo.saveSnapshot(snapshot)));

      this.status = {
        lastIngestedAtUtc: fetchedAtUtc,
        lastError: null,
        batchMode,
      };

      return snapshots;
    };

    this.inFlightRefresh = run().finally(() => {
      this.inFlightRefresh = null;
    });

    return this.inFlightRefresh;
  }

  async ensureFreshSnapshot(
    corridorId: string,
    maxAgeMinutes = CACHE_MAX_AGE_MINUTES,
  ): Promise<CorridorWeatherSnapshot> {
    const cached = await this.repo.getLatestSnapshot(corridorId);
    if (cached) {
      const ageMs = Date.now() - Date.parse(cached.fetchedAtUtc);
      if (Number.isFinite(ageMs) && ageMs <= maxAgeMinutes * 60_000) {
        return cached;
      }
      // Stale snapshot exists: try refreshing, return stale snapshot if upstream fails.
      try {
        const refreshed = await this.refreshAllCorridors();
        const found = refreshed.find((item) => item.corridorId === corridorId);
        if (found) {
          return found;
        }
      } catch (err) {
        this.status = { ...this.status, lastError: String(err) };
        return cached;
      }
    }

    const snapshots = await this.refreshAllCorridors();
    const match = snapshots.find((item) => item.corridorId === corridorId);
    if (!match) {
      throw new Error(`No weather snapshot ingested for corridor ${corridorId}`);
    }
    return match;
  }
}
