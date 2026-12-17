import {
  DynamoDBDocumentClient,
  GetCommand,
  PutCommand,
  QueryCommand,
  UpdateCommand,
} from '@aws-sdk/lib-dynamodb';
import {
  CorridorWeatherSnapshotSchema,
  FieldReportSchema,
  type CorridorWeatherSnapshot,
  type FieldReport,
} from '@turnback/contracts';
import {
  auditSnapshotSk,
  corridorPk,
  createDefaultDocClient,
  currentEpochSec,
  DEFAULT_REPORT_TTL_SEC,
  DEFAULT_SNAPSHOT_TTL_SEC,
  isConditionalCheckFailed,
  isExpiredItem,
  latestSnapshotSk,
  logStorageOp,
  RATE_LIMIT_TTL_SEC,
  rateLimitPk,
  rateLimitSk,
  reportSk,
} from './dynamoKeys.js';
import type { PutReportResult, RateLimitResult, StorageRepository } from './repository.js';

export interface DynamoDbStorageOptions {
  tableName?: string;
  region?: string;
  docClient?: DynamoDBDocumentClient;
}

export class DynamoDbStorageRepository implements StorageRepository {
  readonly backend = 'DYNAMODB' as const;
  private readonly tableName: string;
  private readonly docClient: DynamoDBDocumentClient;

  constructor(options: DynamoDbStorageOptions = {}) {
    this.tableName = options.tableName ?? process.env['TURNBACK_TABLE_NAME'] ?? 'TurnBackTable';
    const region = options.region ?? process.env['AWS_REGION'] ?? 'ap-south-1';
    this.docClient = options.docClient ?? createDefaultDocClient(region);
  }

  async getLatestSnapshot(
    corridorId: string,
    nowEpochSec?: number,
  ): Promise<CorridorWeatherSnapshot | null> {
    const startedMs = performance.now();
    const now = currentEpochSec(nowEpochSec);
    const result = await this.docClient.send(
      new GetCommand({
        TableName: this.tableName,
        Key: { PK: corridorPk(corridorId), SK: latestSnapshotSk() },
      }),
    );
    logStorageOp('info', 'dynamo_storage_op', corridorId, 'getLatestSnapshot', startedMs);

    const item = result.Item as Record<string, unknown> | undefined;
    if (isExpiredItem(item, now)) return null;
    return CorridorWeatherSnapshotSchema.parse(item!['snapshot']);
  }

  async saveSnapshot(
    snapshot: CorridorWeatherSnapshot,
    ttlSeconds = DEFAULT_SNAPSHOT_TTL_SEC,
    nowEpochSec?: number,
  ): Promise<void> {
    const startedMs = performance.now();
    const ttl = currentEpochSec(nowEpochSec) + ttlSeconds;
    const baseItem = {
      PK: corridorPk(snapshot.corridorId),
      entityType: 'SNAPSHOT',
      corridorId: snapshot.corridorId,
      fetchedAtUtc: snapshot.fetchedAtUtc,
      snapshot,
      ttl,
    };

    await Promise.all([
      this.docClient.send(
        new PutCommand({
          TableName: this.tableName,
          Item: { ...baseItem, SK: latestSnapshotSk() },
        }),
      ),
      this.docClient.send(
        new PutCommand({
          TableName: this.tableName,
          Item: { ...baseItem, SK: auditSnapshotSk(snapshot.fetchedAtUtc) },
        }),
      ),
    ]);
    logStorageOp('info', 'dynamo_storage_op', snapshot.corridorId, 'saveSnapshot', startedMs);
  }

  async listReports(corridorId: string, nowEpochSec?: number): Promise<FieldReport[]> {
    const startedMs = performance.now();
    const now = currentEpochSec(nowEpochSec);
    const reports: FieldReport[] = [];
    let lastKey: Record<string, unknown> | undefined;

    do {
      const result = await this.docClient.send(
        new QueryCommand({
          TableName: this.tableName,
          KeyConditionExpression: 'PK = :pk AND begins_with(SK, :skPrefix)',
          ExpressionAttributeValues: { ':pk': corridorPk(corridorId), ':skPrefix': 'REPORT#' },
          ...(lastKey ? { ExclusiveStartKey: lastKey } : {}),
        }),
      );
      for (const rawItem of result.Items ?? []) {
        const item = rawItem as Record<string, unknown>;
        if (!isExpiredItem(item, now)) {
          reports.push(FieldReportSchema.parse(item['report']));
        }
      }
      lastKey = result.LastEvaluatedKey as Record<string, unknown> | undefined;
    } while (lastKey);

    logStorageOp('info', 'dynamo_storage_op', corridorId, 'listReports', startedMs);
    return reports.sort((a, b) => Date.parse(b.reportedAtUtc) - Date.parse(a.reportedAtUtc));
  }

  async findReportByIdempotencyKey(
    corridorId: string,
    idempotencyKey: string,
    nowEpochSec?: number,
  ): Promise<FieldReport | null> {
    const startedMs = performance.now();
    const now = currentEpochSec(nowEpochSec);
    const result = await this.docClient.send(
      new GetCommand({
        TableName: this.tableName,
        Key: { PK: corridorPk(corridorId), SK: reportSk(idempotencyKey) },
      }),
    );
    logStorageOp('info', 'dynamo_storage_op', corridorId, 'findReportByIdempotencyKey', startedMs);

    const item = result.Item as Record<string, unknown> | undefined;
    if (isExpiredItem(item, now)) return null;
    return FieldReportSchema.parse(item!['report']);
  }

  async putReportIdempotent(
    report: FieldReport,
    idempotencyKey: string,
    ttlSeconds = DEFAULT_REPORT_TTL_SEC,
    nowEpochSec?: number,
  ): Promise<PutReportResult> {
    const startedMs = performance.now();
    const now = currentEpochSec(nowEpochSec);
    const ttl = now + ttlSeconds;

    try {
      await this.docClient.send(
        new PutCommand({
          TableName: this.tableName,
          Item: {
            PK: corridorPk(report.corridorId),
            SK: reportSk(idempotencyKey),
            entityType: 'REPORT',
            corridorId: report.corridorId,
            idempotencyKey,
            reportedAtUtc: report.reportedAtUtc,
            report,
            ttl,
          },
          ConditionExpression: 'attribute_not_exists(PK) AND attribute_not_exists(SK)',
        }),
      );
      logStorageOp(
        'info',
        'dynamo_storage_op',
        report.corridorId,
        'putReportIdempotent',
        startedMs,
        false,
      );
      return { created: true, report };
    } catch (err) {
      if (!isConditionalCheckFailed(err)) {
        logStorageOp(
          'error',
          'dynamo_storage_error',
          report.corridorId,
          'putReportIdempotent',
          startedMs,
        );
        throw err;
      }
      const existing = await this.findReportByIdempotencyKey(
        report.corridorId,
        idempotencyKey,
        now,
      );
      if (!existing) {
        throw new Error(
          `Idempotent conflict on ${report.corridorId}, but existing report could not be read.`,
        );
      }
      logStorageOp(
        'info',
        'dynamo_storage_op',
        report.corridorId,
        'putReportIdempotent',
        startedMs,
        true,
      );
      return { created: false, report: existing };
    }
  }

  async checkAndIncrementRateLimit(
    clientHash: string,
    corridorId: string,
    hourBucket: string,
    limit: number,
    nowEpochSec?: number,
  ): Promise<RateLimitResult> {
    const startedMs = performance.now();
    const ttl = currentEpochSec(nowEpochSec) + RATE_LIMIT_TTL_SEC;

    const result = await this.docClient.send(
      new UpdateCommand({
        TableName: this.tableName,
        Key: { PK: rateLimitPk(clientHash, corridorId), SK: rateLimitSk(hourBucket) },
        UpdateExpression: 'SET #ttl = if_not_exists(#ttl, :ttl) ADD #count :one',
        ExpressionAttributeNames: { '#ttl': 'ttl', '#count': 'count' },
        ExpressionAttributeValues: { ':ttl': ttl, ':one': 1 },
        ReturnValues: 'UPDATED_NEW',
      }),
    );

    const count = Number(result.Attributes?.['count'] ?? 0);
    logStorageOp('info', 'dynamo_storage_op', corridorId, 'checkAndIncrementRateLimit', startedMs);
    return { allowed: count <= limit, count };
  }
}
