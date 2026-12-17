import type { CorridorWeatherSnapshot, FieldReport, StorageBackend } from '@turnback/contracts';
import type { PutReportResult, RateLimitResult, StorageRepository } from './repository.js';

interface SnapshotEntry {
  snapshot: CorridorWeatherSnapshot;
  expiresAtEpochSec: number;
}

interface ReportEntry {
  report: FieldReport;
  idempotencyKey: string;
  expiresAtEpochSec: number;
}

interface RateLimitEntry {
  count: number;
  expiresAtEpochSec: number;
}

const DEFAULT_SNAPSHOT_TTL_SEC = 6 * 60 * 60; // 6 hours
const DEFAULT_REPORT_TTL_SEC = 24 * 60 * 60; // 24 hours
const RATE_LIMIT_TTL_SEC = 2 * 60 * 60; // 2 hours

function currentEpochSec(override?: number): number {
  return override ?? Math.floor(Date.now() / 1000);
}

export class LocalStorageRepository implements StorageRepository {
  readonly backend: StorageBackend;

  private readonly snapshots = new Map<string, SnapshotEntry>();
  private readonly reportsByCorridor = new Map<string, ReportEntry[]>();
  private readonly idempotencyIndex = new Map<string, ReportEntry>();
  private readonly rateLimits = new Map<string, RateLimitEntry>();

  constructor(backend: StorageBackend = 'LOCAL_DEV') {
    this.backend = backend;
  }

  async getLatestSnapshot(
    corridorId: string,
    nowEpochSec?: number,
  ): Promise<CorridorWeatherSnapshot | null> {
    const entry = this.snapshots.get(corridorId);
    if (!entry) {
      return null;
    }
    if (currentEpochSec(nowEpochSec) >= entry.expiresAtEpochSec) {
      this.snapshots.delete(corridorId);
      return null;
    }
    return entry.snapshot;
  }

  async saveSnapshot(
    snapshot: CorridorWeatherSnapshot,
    ttlSeconds = DEFAULT_SNAPSHOT_TTL_SEC,
    nowEpochSec?: number,
  ): Promise<void> {
    const now = currentEpochSec(nowEpochSec);
    this.snapshots.set(snapshot.corridorId, {
      snapshot,
      expiresAtEpochSec: now + ttlSeconds,
    });
  }

  async listReports(corridorId: string, nowEpochSec?: number): Promise<FieldReport[]> {
    const now = currentEpochSec(nowEpochSec);
    const list = this.reportsByCorridor.get(corridorId);
    if (!list || list.length === 0) {
      return [];
    }

    const active = list.filter((entry) => entry.expiresAtEpochSec > now);
    if (active.length !== list.length) {
      this.reportsByCorridor.set(corridorId, active);
    }

    return [...active]
      .sort((a, b) => Date.parse(b.report.reportedAtUtc) - Date.parse(a.report.reportedAtUtc))
      .map((entry) => entry.report);
  }

  async findReportByIdempotencyKey(
    corridorId: string,
    idempotencyKey: string,
    nowEpochSec?: number,
  ): Promise<FieldReport | null> {
    const now = currentEpochSec(nowEpochSec);
    const compositeKey = `${corridorId}#${idempotencyKey}`;
    const existing = this.idempotencyIndex.get(compositeKey);
    if (!existing) {
      return null;
    }
    if (now >= existing.expiresAtEpochSec) {
      this.idempotencyIndex.delete(compositeKey);
      return null;
    }
    return existing.report;
  }

  async putReportIdempotent(
    report: FieldReport,
    idempotencyKey: string,
    ttlSeconds = DEFAULT_REPORT_TTL_SEC,
    nowEpochSec?: number,
  ): Promise<PutReportResult> {
    const now = currentEpochSec(nowEpochSec);
    const compositeKey = `${report.corridorId}#${idempotencyKey}`;
    const existing = this.idempotencyIndex.get(compositeKey);
    if (existing && existing.expiresAtEpochSec > now) {
      return { created: false, report: existing.report };
    }

    const entry: ReportEntry = {
      report,
      idempotencyKey,
      expiresAtEpochSec: now + ttlSeconds,
    };
    this.idempotencyIndex.set(compositeKey, entry);

    const list = this.reportsByCorridor.get(report.corridorId) ?? [];
    list.push(entry);
    this.reportsByCorridor.set(report.corridorId, list);

    return { created: true, report };
  }

  async checkAndIncrementRateLimit(
    clientHash: string,
    corridorId: string,
    hourBucket: string,
    limit: number,
    nowEpochSec?: number,
  ): Promise<RateLimitResult> {
    const now = currentEpochSec(nowEpochSec);
    const key = `${clientHash}#${corridorId}#${hourBucket}`;
    const existing = this.rateLimits.get(key);

    if (!existing || now >= existing.expiresAtEpochSec) {
      const nextCount = 1;
      this.rateLimits.set(key, {
        count: nextCount,
        expiresAtEpochSec: now + RATE_LIMIT_TTL_SEC,
      });
      return { allowed: nextCount <= limit, count: nextCount };
    }

    if (existing.count >= limit) {
      return { allowed: false, count: existing.count };
    }

    existing.count += 1;
    return { allowed: true, count: existing.count };
  }
}
