import type { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import type { CorridorWeatherSnapshot, FieldReport } from '@turnback/contracts';
import { CORRIDORS } from '@turnback/core';
import { describe, expect, it, vi } from 'vitest';
import { DynamoDbStorageRepository } from '../storage/dynamoRepository.js';

interface RecordedCommand {
  constructorName: string;
  input: Record<string, unknown>;
}

function createMockDocClient(handler: (cmd: RecordedCommand) => Promise<unknown>): {
  docClient: DynamoDBDocumentClient;
  calls: RecordedCommand[];
} {
  const calls: RecordedCommand[] = [];
  const send = vi.fn(
    async (command: { constructor: { name: string }; input: Record<string, unknown> }) => {
      const rec: RecordedCommand = {
        constructorName: command.constructor.name,
        input: command.input,
      };
      calls.push(rec);
      return handler(rec);
    },
  );
  return { docClient: { send } as unknown as DynamoDBDocumentClient, calls };
}

function makeSnapshot(
  corridorId = 'manali-sissu',
  fetchedAtUtc = '2026-12-17T06:00:00.000Z',
): CorridorWeatherSnapshot {
  const corridor = CORRIDORS.find((c) => c.id === corridorId)!;
  const point = {
    timeIst: '2026-12-17T09:00',
    temperature2m: 4,
    dewPoint2m: -1,
    soilTemperature0cm: 3,
    snowfallCm: 0,
    snowDepthM: 0,
    precipitationMm: 0,
    freezingLevelHeightM: 3500,
    visibilityM: 10000,
    windSpeed10mKmh: 6,
    isDay: 1 as const,
  };
  const checkpoints = Object.fromEntries(corridor.checkpoints.map((cp) => [cp.id, [point]]));
  return {
    corridorId,
    fetchedAtUtc,
    sourceModel: 'open-meteo-test',
    isHistoricalReplay: false,
    checkpoints,
  };
}

function makeReport(overrides: Partial<FieldReport> = {}): FieldReport {
  return {
    reportId: 'rep-ddb-001',
    corridorId: 'manali-sissu',
    checkpointId: 'solang-valley',
    reportType: 'BLACK_ICE_SKID',
    reportedAtUtc: '2026-12-17T07:15:00.000Z',
    note: 'Glaze ice near bridge',
    clientIdHash: 'abc123def4567890',
    ...overrides,
  };
}

describe('DynamoDbStorageRepository', () => {
  it('exposes DYNAMODB storageBackend and writes LATEST + audit snapshot with 48h TTL', async () => {
    const { docClient, calls } = createMockDocClient(async () => ({}));
    const repo = new DynamoDbStorageRepository({ tableName: 'TurnBackTable', docClient });
    expect(repo.backend).toBe('DYNAMODB');

    const snapshot = makeSnapshot('manali-sissu', '2026-12-17T06:00:00.000Z');
    await repo.saveSnapshot(snapshot, undefined, 1_700_000_000);

    expect(calls).toHaveLength(2);
    expect(calls[0]?.constructorName).toBe('PutCommand');
    expect(calls[0]?.input).toMatchObject({
      TableName: 'TurnBackTable',
      Item: {
        PK: 'CORRIDOR#manali-sissu',
        SK: 'SNAPSHOT#LATEST',
        ttl: 1_700_000_000 + 48 * 3600,
        snapshot,
      },
    });
    expect(calls[1]?.input).toMatchObject({
      TableName: 'TurnBackTable',
      Item: {
        PK: 'CORRIDOR#manali-sissu',
        SK: 'SNAPSHOT#2026-12-17T06:00:00.000Z',
        ttl: 1_700_000_000 + 48 * 3600,
      },
    });
  });

  it('getLatestSnapshot fetches SNAPSHOT#LATEST and enforces TTL expiry in app layer', async () => {
    const snapshot = makeSnapshot();
    let returnedTtl = 1_700_000_500;
    const { docClient, calls } = createMockDocClient(async () => ({
      Item: { PK: 'CORRIDOR#manali-sissu', SK: 'SNAPSHOT#LATEST', snapshot, ttl: returnedTtl },
    }));
    const repo = new DynamoDbStorageRepository({ tableName: 'TurnBackTable', docClient });

    const valid = await repo.getLatestSnapshot('manali-sissu', 1_700_000_499);
    expect(valid?.corridorId).toBe('manali-sissu');
    expect(calls[0]?.input).toEqual({
      TableName: 'TurnBackTable',
      Key: { PK: 'CORRIDOR#manali-sissu', SK: 'SNAPSHOT#LATEST' },
    });

    returnedTtl = 1_700_000_400;
    expect(await repo.getLatestSnapshot('manali-sissu', 1_700_000_400)).toBeNull();
  });

  it('putReportIdempotent sends ConditionExpression attribute_not_exists(PK) AND attribute_not_exists(SK) with 24h TTL', async () => {
    const { docClient, calls } = createMockDocClient(async () => ({}));
    const repo = new DynamoDbStorageRepository({ tableName: 'TurnBackTable', docClient });
    const report = makeReport();

    const result = await repo.putReportIdempotent(
      report,
      'idem-key-0001',
      undefined,
      1_700_000_000,
    );
    expect(result).toEqual({ created: true, report });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.input).toMatchObject({
      TableName: 'TurnBackTable',
      ConditionExpression: 'attribute_not_exists(PK) AND attribute_not_exists(SK)',
      Item: {
        PK: 'CORRIDOR#manali-sissu',
        SK: 'REPORT#idem-key-0001',
        ttl: 1_700_000_000 + 24 * 3600,
        report,
      },
    });
  });

  it('putReportIdempotent catches ConditionalCheckFailedException and fetches existing report', async () => {
    const existingReport = makeReport({ reportId: 'rep-original-999' });
    const { docClient, calls } = createMockDocClient(async (cmd) => {
      if (cmd.constructorName === 'PutCommand') {
        const err = new Error('Conditional check failed');
        err.name = 'ConditionalCheckFailedException';
        throw err;
      }
      return {
        Item: {
          PK: 'CORRIDOR#manali-sissu',
          SK: 'REPORT#idem-key-0001',
          report: existingReport,
          ttl: 1_700_086_400,
        },
      };
    });

    const repo = new DynamoDbStorageRepository({ tableName: 'TurnBackTable', docClient });
    const incoming = makeReport({ reportId: 'rep-duplicate-attempt' });
    const result = await repo.putReportIdempotent(
      incoming,
      'idem-key-0001',
      undefined,
      1_700_000_000,
    );
    expect(result).toEqual({ created: false, report: existingReport });
    expect(calls.map((c) => c.constructorName)).toEqual(['PutCommand', 'GetCommand']);
  });

  it('putReportIdempotent rethrows non-conditional DynamoDB errors without swallowing', async () => {
    const { docClient } = createMockDocClient(async () => {
      const err = new Error('Access denied');
      err.name = 'AccessDeniedException';
      throw err;
    });
    const repo = new DynamoDbStorageRepository({ tableName: 'TurnBackTable', docClient });

    await expect(
      repo.putReportIdempotent(makeReport(), 'idem-key-0002', undefined, 1_700_000_000),
    ).rejects.toThrow('Access denied');
  });

  it('listReports queries PK + begins_with(SK, REPORT#), filters expired TTL, and sorts newest first', async () => {
    const older = makeReport({ reportId: 'rep-1', reportedAtUtc: '2026-12-17T06:00:00.000Z' });
    const newer = makeReport({ reportId: 'rep-2', reportedAtUtc: '2026-12-17T08:00:00.000Z' });
    const expired = makeReport({ reportId: 'rep-3', reportedAtUtc: '2026-12-17T09:00:00.000Z' });

    const { docClient, calls } = createMockDocClient(async () => ({
      Items: [
        { PK: 'CORRIDOR#manali-sissu', SK: 'REPORT#k1', report: older, ttl: 2_000 },
        { PK: 'CORRIDOR#manali-sissu', SK: 'REPORT#k3', report: expired, ttl: 1_500 },
        { PK: 'CORRIDOR#manali-sissu', SK: 'REPORT#k2', report: newer, ttl: 2_000 },
      ],
    }));

    const repo = new DynamoDbStorageRepository({ tableName: 'TurnBackTable', docClient });
    const list = await repo.listReports('manali-sissu', 1_500);

    expect(calls[0]?.constructorName).toBe('QueryCommand');
    expect(calls[0]?.input).toMatchObject({
      TableName: 'TurnBackTable',
      KeyConditionExpression: 'PK = :pk AND begins_with(SK, :skPrefix)',
      ExpressionAttributeValues: { ':pk': 'CORRIDOR#manali-sissu', ':skPrefix': 'REPORT#' },
    });
    expect(list.map((r) => r.reportId)).toEqual(['rep-2', 'rep-1']);
  });

  it('checkAndIncrementRateLimit uses atomic UpdateCommand allowing 1..5 and blocking 6', async () => {
    let counter = 0;
    const { docClient, calls } = createMockDocClient(async () => {
      counter += 1;
      return { Attributes: { count: counter } };
    });
    const repo = new DynamoDbStorageRepository({ tableName: 'TurnBackTable', docClient });

    for (let i = 1; i <= 5; i++) {
      const res = await repo.checkAndIncrementRateLimit(
        'clienthash1234',
        'manali-sissu',
        '2026-12-17T07',
        5,
        1_700_000_000,
      );
      expect(res).toEqual({ allowed: true, count: i });
    }

    const sixth = await repo.checkAndIncrementRateLimit(
      'clienthash1234',
      'manali-sissu',
      '2026-12-17T07',
      5,
      1_700_000_000,
    );
    expect(sixth).toEqual({ allowed: false, count: 6 });
    expect(calls[0]?.constructorName).toBe('UpdateCommand');
    expect(calls[0]?.input).toMatchObject({
      TableName: 'TurnBackTable',
      Key: { PK: 'RATELIMIT#clienthash1234#manali-sissu', SK: 'HOUR#2026-12-17T07' },
      UpdateExpression: 'SET #ttl = if_not_exists(#ttl, :ttl) ADD #count :one',
      ExpressionAttributeNames: { '#ttl': 'ttl', '#count': 'count' },
      ExpressionAttributeValues: { ':ttl': 1_700_000_000 + 2 * 3600, ':one': 1 },
      ReturnValues: 'UPDATED_NEW',
    });
  });
});
