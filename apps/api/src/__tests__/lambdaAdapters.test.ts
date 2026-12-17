import type { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEventV2 } from 'aws-lambda';
import { describe, expect, it, vi } from 'vitest';
import { createAdvisorLambdaHandler } from '../lambda/advisorLambda.js';
import { createApiLambdaHandler } from '../lambda/apiLambda.js';
import { ingestAllCorridors } from '../lambda/ingestorLambda.js';
import { WeatherIngestor } from '../services/ingestor.js';
import { DynamoDbStorageRepository } from '../storage/dynamoRepository.js';
import { LocalStorageRepository } from '../storage/localRepository.js';

function makeHttpV2Event(
  method = 'GET',
  rawPath = '/health',
  overrides: Partial<APIGatewayProxyEventV2> = {},
): APIGatewayProxyEventV2 {
  return {
    version: '2.0',
    routeKey: `${method} ${rawPath}`,
    rawPath,
    rawQueryString: '',
    headers: { origin: 'http://localhost:3000' },
    queryStringParameters: undefined,
    requestContext: {
      accountId: '123456789012',
      apiId: 'api123',
      domainName: 'api123.execute-api.ap-south-1.amazonaws.com',
      domainPrefix: 'api123',
      http: {
        method,
        path: rawPath,
        protocol: 'HTTP/1.1',
        sourceIp: '203.0.113.10',
        userAgent: 'vitest',
      },
      requestId: 'req-1',
      routeKey: `${method} ${rawPath}`,
      stage: '$default',
      time: '17/Dec/2026:06:00:00 +0000',
      timeEpoch: 1797487200000,
    },
    isBase64Encoded: false,
    ...overrides,
  };
}

describe('AWS Lambda HTTP API v2 & Ingestor adapters', () => {
  it('apiLambda translates GET /health with DYNAMODB backend, snapshot timestamp, and CORS headers', async () => {
    const docClient = {
      send: vi.fn(async () => ({
        Item: {
          PK: 'CORRIDOR#manali-sissu',
          SK: 'SNAPSHOT#LATEST',
          ttl: Math.floor(Date.now() / 1000) + 3600,
          snapshot: {
            corridorId: 'manali-sissu',
            fetchedAtUtc: '2026-12-17T06:00:00.000Z',
            sourceModel: 'open-meteo',
            isHistoricalReplay: false,
            checkpoints: {},
          },
        },
      })),
    } as unknown as DynamoDBDocumentClient;

    const repo = new DynamoDbStorageRepository({ tableName: 'TurnBackTable', docClient });
    const handler = createApiLambdaHandler(() => ({
      repo,
      ingestor: new WeatherIngestor(repo),
      region: 'ap-south-1',
    }));

    const res = await handler(makeHttpV2Event('GET', '/health'));
    expect(res.statusCode).toBe(200);
    expect(res.headers?.['access-control-allow-origin']).toBe('http://localhost:3000');
    expect(res.headers?.['vary']).toBe('Origin');
    expect(JSON.parse(res.body ?? '{}')).toMatchObject({
      ok: true,
      storageBackend: 'DYNAMODB',
      region: 'ap-south-1',
      latestSnapshotAt: '2026-12-17T06:00:00.000Z',
      corridorCount: 5,
    });
  });

  it('apiLambda translates GET /evaluate queryStringParameters and POST /reports with sourceIp + Idempotency-Key', async () => {
    const store = new Map<string, Record<string, unknown>>();
    let rateCount = 0;
    const docClient = {
      send: vi.fn(
        async (cmd: { constructor: { name: string }; input: Record<string, unknown> }) => {
          const name = cmd.constructor.name;
          if (name === 'GetCommand') {
            const key = cmd.input['Key'] as { PK: string; SK: string };
            return { Item: store.get(`${key.PK}|${key.SK}`) };
          }
          if (name === 'PutCommand') {
            const item = cmd.input['Item'] as Record<string, unknown>;
            const composite = `${String(item['PK'])}|${String(item['SK'])}`;
            if (cmd.input['ConditionExpression'] && store.has(composite)) {
              const err = new Error('Conditional check failed');
              err.name = 'ConditionalCheckFailedException';
              throw err;
            }
            store.set(composite, item);
            return {};
          }
          if (name === 'UpdateCommand') {
            rateCount += 1;
            return { Attributes: { count: rateCount } };
          }
          return { Items: [] };
        },
      ),
    } as unknown as DynamoDBDocumentClient;

    const repo = new DynamoDbStorageRepository({ tableName: 'TurnBackTable', docClient });
    const handler = createApiLambdaHandler(() => ({
      repo,
      ingestor: new WeatherIngestor(repo),
      region: 'ap-south-1',
      now: () => new Date('2026-12-17T06:00:00.000Z'),
    }));

    const evalRes = await handler(
      makeHttpV2Event('GET', '/corridors/manali-sissu/evaluate', {
        queryStringParameters: { vehicle: '2WD_HATCH', chains: 'false', mode: 'dec6_replay' },
      }),
    );
    expect(evalRes.statusCode).toBe(200);
    expect(JSON.parse(evalRes.body ?? '{}')).toMatchObject({
      isHistoricalReplay: true,
      turnBackTimeIst: '2026-12-06T12:15',
      meta: { storageBackend: 'DYNAMODB' },
    });

    const postEvent = makeHttpV2Event('POST', '/corridors/manali-sissu/reports', {
      headers: { origin: 'http://localhost:3000', 'Idempotency-Key': 'lambda-idem-key-001' },
      body: JSON.stringify({
        checkpointId: 'solang-valley',
        reportType: 'BLACK_ICE_SKID',
        note: 'Sheet ice on bend',
      }),
    });

    const post1 = await handler(postEvent);
    expect(post1.statusCode).toBe(201);
    expect(JSON.parse(post1.body ?? '{}')).toMatchObject({
      created: true,
      duplicateIgnored: false,
      storageBackend: 'DYNAMODB',
    });

    const post2 = await handler(postEvent);
    expect(post2.statusCode).toBe(200);
    expect(JSON.parse(post2.body ?? '{}')).toMatchObject({
      created: false,
      duplicateIgnored: true,
      storageBackend: 'DYNAMODB',
    });
  });

  it('apiLambda handles OPTIONS preflight and invalid JSON cleanly with CORS headers', async () => {
    const repo = new LocalStorageRepository();
    const handler = createApiLambdaHandler(() => ({
      repo,
      ingestor: new WeatherIngestor(repo),
      region: 'ap-south-1',
    }));

    const optRes = await handler(makeHttpV2Event('OPTIONS', '/health'));
    expect(optRes.statusCode).toBe(204);
    expect(optRes.headers?.['access-control-allow-methods']).toBe('GET, POST, OPTIONS');

    const badJsonRes = await handler(
      makeHttpV2Event('POST', '/corridors/manali-sissu/reports', { body: '{not-valid-json' }),
    );
    expect(badJsonRes.statusCode).toBe(400);
    expect(JSON.parse(badJsonRes.body ?? '{}')).toMatchObject({ code: 'invalid_json' });
  });

  it('advisorLambda returns 200 CEDAR_POLICY_ONLY with live Cedar trace and CORS headers when no LLM key is configured', async () => {
    const repo = new LocalStorageRepository();
    const handler = createAdvisorLambdaHandler(() => ({
      repo,
      ingestor: new WeatherIngestor(repo),
      region: 'ap-south-1',
    }));

    const res = await handler(
      makeHttpV2Event('POST', '/corridors/manali-sissu/advise', {
        pathParameters: { id: 'manali-sissu' },
        body: JSON.stringify({
          vehicle: '2WD_HATCH',
          snowChains: false,
          departHourIst: '2026-12-06T16:00',
          question: 'Can I cross Atal Tunnel at 4 PM?',
          mode: 'DEC6_REPLAY',
        }),
      }),
    );

    expect(res.statusCode).toBe(200);
    expect(res.headers?.['access-control-allow-origin']).toBe('http://localhost:3000');
    expect(JSON.parse(res.body ?? '{}')).toMatchObject({
      corridorId: 'manali-sissu',
      advisorMode: 'CEDAR_POLICY_ONLY',
      referencedVerdict: 'DO_NOT_CROSS',
      cedarAudit: expect.arrayContaining([
        expect.objectContaining({
          action: 'recommend_crossing',
          decision: 'DENY',
          policyId: 'forbid-do-not-cross',
        }),
      ]),
    });
  });

  it('ingestAllCorridors ingests 5 corridors and reports fallback status cleanly', async () => {
    const repo = new LocalStorageRepository();
    const fakeLocation = {
      latitude: 32.24,
      longitude: 77.18,
      elevation: 2050,
      timezone: 'Asia/Kolkata',
      hourly: {
        time: ['2026-12-17T06:00'],
        temperature_2m: [2.0],
        dew_point_2m: [-1.0],
        soil_temperature_0cm: [1.0],
        snowfall: [0],
        snow_depth: [0],
        precipitation: [0],
        freezing_level_height: [3200],
        visibility: [10000],
        wind_speed_10m: [8],
        is_day: [1],
      },
    };

    const result = await ingestAllCorridors(repo, {
      fetchFn: async (input) => {
        const latParam = new URL(String(input)).searchParams.get('latitude') ?? '';
        const count = latParam.split(',').length;
        return new Response(JSON.stringify(Array.from({ length: count }, () => fakeLocation)), {
          status: 200,
        });
      },
    });

    expect(result.corridorsIngested).toBe(5);
    expect(result.usedFallback).toBe(false);
    expect(result.fetchedAtUtc).toBeTruthy();
    expect(await repo.getLatestSnapshot('manali-sissu')).not.toBeNull();
  });
});
