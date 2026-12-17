import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

export const DEFAULT_SNAPSHOT_TTL_SEC = 48 * 60 * 60; // 48 hours
export const DEFAULT_REPORT_TTL_SEC = 24 * 60 * 60; // 24 hours
export const RATE_LIMIT_TTL_SEC = 2 * 60 * 60; // 2 hours

export function createDefaultDocClient(region: string): DynamoDBDocumentClient {
  return DynamoDBDocumentClient.from(new DynamoDBClient({ region }), {
    marshallOptions: { removeUndefinedValues: true },
  });
}

export function currentEpochSec(override?: number): number {
  return override ?? Math.floor(Date.now() / 1000);
}

export function isExpiredItem(
  item: Record<string, unknown> | undefined,
  nowEpochSec: number,
): boolean {
  return !item || (typeof item['ttl'] === 'number' && item['ttl'] <= nowEpochSec);
}

export function corridorPk(corridorId: string): string {
  return `CORRIDOR#${corridorId}`;
}

export function latestSnapshotSk(): string {
  return 'SNAPSHOT#LATEST';
}

export function auditSnapshotSk(fetchedAtUtc: string): string {
  return `SNAPSHOT#${fetchedAtUtc}`;
}

export function reportSk(idempotencyKey: string): string {
  return `REPORT#${idempotencyKey}`;
}

export function rateLimitPk(clientHash: string, corridorId: string): string {
  return `RATELIMIT#${clientHash}#${corridorId}`;
}

export function rateLimitSk(hourBucket: string): string {
  return `HOUR#${hourBucket}`;
}

export function isConditionalCheckFailed(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    (err as { name?: unknown }).name === 'ConditionalCheckFailedException'
  );
}

export function logStorageOp(
  level: 'info' | 'error',
  event: string,
  corridorId: string,
  storageOp: string,
  startedMs: number,
  idempotentReplay?: boolean,
): void {
  const line = JSON.stringify({
    level,
    event,
    corridorId,
    storageOp,
    ...(idempotentReplay !== undefined ? { idempotentReplay } : {}),
    durationMs: Math.max(0, Math.round(performance.now() - startedMs)),
  });
  if (level === 'error') {
    console.error(line);
  } else {
    console.info(line);
  }
}
