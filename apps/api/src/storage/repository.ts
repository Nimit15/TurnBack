import type { CorridorWeatherSnapshot, FieldReport } from '@turnback/contracts';

export type StorageBackend = 'LOCAL_DEV' | 'DYNAMODB';

export interface PutReportResult {
  created: boolean;
  report: FieldReport;
}

export interface RateLimitResult {
  allowed: boolean;
  count: number;
}

export interface StorageRepository {
  readonly backend: StorageBackend;
  getLatestSnapshot(
    corridorId: string,
    nowEpochSec?: number,
  ): Promise<CorridorWeatherSnapshot | null>;
  saveSnapshot(snapshot: CorridorWeatherSnapshot, ttlSeconds?: number): Promise<void>;
  listReports(corridorId: string, nowEpochSec?: number): Promise<FieldReport[]>;
  findReportByIdempotencyKey(
    corridorId: string,
    idempotencyKey: string,
    nowEpochSec?: number,
  ): Promise<FieldReport | null>;
  putReportIdempotent(
    report: FieldReport,
    idempotencyKey: string,
    ttlSeconds?: number,
    nowEpochSec?: number,
  ): Promise<PutReportResult>;
  checkAndIncrementRateLimit(
    clientHash: string,
    corridorId: string,
    hourBucket: string,
    limit: number,
    nowEpochSec?: number,
  ): Promise<RateLimitResult>;
}
