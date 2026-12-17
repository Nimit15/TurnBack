import type {
  CorridorDefinition,
  CorridorWeatherSnapshot,
  HourlyWeatherPoint,
} from '@turnback/contracts';
import { CORRIDORS } from '@turnback/core';
import { describe, expect, it } from 'vitest';
import {
  LocalStorageRepository,
  WeatherIngestor,
  handleApiRequest,
  type ApiDependencies,
} from '../index.js';

function makeDrySnapshot(corridor: CorridorDefinition, dateIst: string): CorridorWeatherSnapshot {
  const checkpoints: Record<string, HourlyWeatherPoint[]> = {};
  for (const cp of corridor.checkpoints) {
    checkpoints[cp.id] = Array.from({ length: 17 }, (_, idx) => {
      const hh = String(6 + idx).padStart(2, '0');
      return {
        timeIst: `${dateIst}T${hh}:00`,
        temperature2m: 6,
        dewPoint2m: 0,
        soilTemperature0cm: 5,
        snowfallCm: 0,
        snowDepthM: 0,
        precipitationMm: 0,
        freezingLevelHeightM: 3600,
        visibilityM: 10000,
        windSpeed10mKmh: 8,
        isDay: idx >= 1 && idx <= 11 ? 1 : 0,
      };
    });
  }
  return {
    corridorId: corridor.id,
    fetchedAtUtc: `${dateIst}T03:00:00.000Z`,
    sourceModel: 'test-dry-clear',
    isHistoricalReplay: false,
    checkpoints,
  };
}

function buildDeps(fixedNowIso = '2026-12-17T03:30:00.000Z'): {
  deps: ApiDependencies;
  repo: LocalStorageRepository;
} {
  const repo = new LocalStorageRepository();
  const ingestor = new WeatherIngestor(repo, {
    fetchFn: async () => {
      throw new Error('Network disabled in unit test');
    },
  });
  const deps: ApiDependencies = {
    repo,
    ingestor,
    region: 'ap-south-1',
    now: () => new Date(fixedNowIso),
  };
  return { deps, repo };
}

describe('@turnback/api handlers & LocalStorageRepository', () => {
  it('GET /health returns ok, LOCAL_DEV storageBackend, region, and 5 corridors', async () => {
    const { deps } = buildDeps();
    const res = await handleApiRequest(
      {
        method: 'GET',
        path: '/health',
        query: {},
        headers: {},
        body: undefined,
        clientIp: '127.0.0.1',
      },
      deps,
    );

    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({
      ok: true,
      storageBackend: 'LOCAL_DEV',
      region: 'ap-south-1',
      corridorCount: 5,
    });
  });

  it('GET /corridors returns all 5 corridors with live summary when cached', async () => {
    const { deps, repo } = buildDeps();
    const firstCorridor = CORRIDORS[0]!;
    await repo.saveSnapshot(makeDrySnapshot(firstCorridor, '2026-12-17'));

    const res = await handleApiRequest(
      {
        method: 'GET',
        path: '/corridors',
        query: {},
        headers: {},
        body: undefined,
        clientIp: '127.0.0.1',
      },
      deps,
    );

    expect(res.statusCode).toBe(200);
    const body = res.body as {
      corridors: Array<{ id: string; liveSummary: { verdict: string } | null }>;
    };
    expect(body.corridors).toHaveLength(5);
    expect(body.corridors[0]?.liveSummary?.verdict).toBe('GO');
    expect(body.corridors[1]?.liveSummary).toBeNull();
  });

  it('GET /corridors/:id/evaluate works in mode=live from cached snapshot', async () => {
    const { deps, repo } = buildDeps();
    const shimla = CORRIDORS.find((c) => c.id === 'shimla-narkanda')!;
    await repo.saveSnapshot(makeDrySnapshot(shimla, '2026-12-17'));

    const res = await handleApiRequest(
      {
        method: 'GET',
        path: '/corridors/shimla-narkanda/evaluate',
        query: { vehicle: '2WD_HATCH', chains: 'false', departHour: '09:00', mode: 'live' },
        headers: {},
        body: undefined,
        clientIp: '127.0.0.1',
      },
      deps,
    );

    expect(res.statusCode).toBe(200);
    const body = res.body as {
      verdict: string;
      isHistoricalReplay: boolean;
      meta: { storageBackend: string; mode: string };
    };
    expect(body.verdict).toBe('GO');
    expect(body.isHistoricalReplay).toBe(false);
    expect(body.meta.storageBackend).toBe('LOCAL_DEV');
    expect(body.meta.mode).toBe('live');
  });

  it('GET /corridors/manali-sissu/evaluate supports mode=dec6_replay', async () => {
    const { deps } = buildDeps();
    const res = await handleApiRequest(
      {
        method: 'GET',
        path: '/corridors/manali-sissu/evaluate',
        query: { vehicle: '2WD_HATCH', chains: 'false', departHour: '09:00', mode: 'dec6_replay' },
        headers: {},
        body: undefined,
        clientIp: '127.0.0.1',
      },
      deps,
    );

    expect(res.statusCode).toBe(200);
    const body = res.body as {
      isHistoricalReplay: boolean;
      turnBackTimeIst: string | null;
      activeReports: unknown[];
    };
    expect(body.isHistoricalReplay).toBe(true);
    expect(body.turnBackTimeIst).toBe('2026-12-06T12:15');
    expect(body.activeReports).toHaveLength(0);
  });

  it('GET /corridors/manali-sissu/evaluate supports mode=barrier_demo with FRESH barricade & STALE ignored ROAD_OPEN', async () => {
    const { deps } = buildDeps();
    const res = await handleApiRequest(
      {
        method: 'GET',
        path: '/corridors/manali-sissu/evaluate',
        query: { vehicle: '2WD_HATCH', chains: 'false', departHour: '09:00', mode: 'barrier_demo' },
        headers: {},
        body: undefined,
        clientIp: '127.0.0.1',
      },
      deps,
    );

    expect(res.statusCode).toBe(200);
    const body = res.body as {
      verdict: string;
      activeReports: Array<{
        reportType: string;
        freshness: string;
        ignoredForSafetyClearance: boolean;
      }>;
    };

    expect(body.verdict).toBe('4X4_ONLY');
    const freshBarrier = body.activeReports.find((r) => r.reportType === 'POLICE_4X4_ONLY');
    const staleOpen = body.activeReports.find((r) => r.reportType === 'ROAD_OPEN');
    expect(freshBarrier?.freshness).toBe('FRESH');
    expect(staleOpen?.freshness).toBe('STALE');
    expect(staleOpen?.ignoredForSafetyClearance).toBe(true);
  });

  it('POST /corridors/:id/reports enforces 201 on first write and 200 duplicateIgnored on same Idempotency-Key', async () => {
    const { deps } = buildDeps();
    const headers = { 'Idempotency-Key': 'key-demo-idempotent-001' };
    const payload = {
      checkpointId: 'solang-valley',
      reportType: 'BLACK_ICE_SKID',
      note: 'Sheet ice near Solang bridge',
    };

    const first = await handleApiRequest(
      {
        method: 'POST',
        path: '/corridors/manali-sissu/reports',
        query: {},
        headers,
        body: payload,
        clientIp: '10.0.0.5',
      },
      deps,
    );

    expect(first.statusCode).toBe(201);
    expect(first.body).toMatchObject({
      created: true,
      duplicateIgnored: false,
      storageBackend: 'LOCAL_DEV',
    });

    const second = await handleApiRequest(
      {
        method: 'POST',
        path: '/corridors/manali-sissu/reports',
        query: {},
        headers,
        body: payload,
        clientIp: '10.0.0.5',
      },
      deps,
    );

    expect(second.statusCode).toBe(200);
    expect(second.body).toMatchObject({
      created: false,
      duplicateIgnored: true,
      storageBackend: 'LOCAL_DEV',
    });
    expect((second.body as { report: { reportId: string } }).report.reportId).toBe(
      (first.body as { report: { reportId: string } }).report.reportId,
    );
  });

  it('POST /corridors/:id/reports returns 429 on 6th distinct report in same hour', async () => {
    const { deps } = buildDeps();

    for (let i = 1; i <= 5; i++) {
      const res = await handleApiRequest(
        {
          method: 'POST',
          path: '/corridors/manali-sissu/reports',
          query: {},
          headers: { 'Idempotency-Key': `rate-limit-key-000${i}` },
          body: { checkpointId: 'manali', reportType: 'BLACK_ICE_SKID' },
          clientIp: '203.0.113.42',
        },
        deps,
      );
      expect(res.statusCode).toBe(201);
    }

    const sixth = await handleApiRequest(
      {
        method: 'POST',
        path: '/corridors/manali-sissu/reports',
        query: {},
        headers: { 'Idempotency-Key': 'rate-limit-key-0006' },
        body: { checkpointId: 'manali', reportType: 'BLACK_ICE_SKID' },
        clientIp: '203.0.113.42',
      },
      deps,
    );
    expect(sixth.statusCode).toBe(429);
    expect(sixth.body).toMatchObject({ code: 'rate_limit_exceeded' });
  });

  it('returns 400 Zod validation errors for missing Idempotency-Key, bad body, unknown checkpoint, and bad query', async () => {
    const { deps } = buildDeps();

    const missingKey = await handleApiRequest(
      {
        method: 'POST',
        path: '/corridors/manali-sissu/reports',
        query: {},
        headers: {},
        body: { checkpointId: 'manali', reportType: 'BLACK_ICE_SKID' },
        clientIp: '127.0.0.1',
      },
      deps,
    );
    expect(missingKey.statusCode).toBe(400);

    const invalidType = await handleApiRequest(
      {
        method: 'POST',
        path: '/corridors/manali-sissu/reports',
        query: {},
        headers: { 'Idempotency-Key': 'valid-key-123456' },
        body: { checkpointId: 'manali', reportType: 'NOT_A_VALID_TYPE' },
        clientIp: '127.0.0.1',
      },
      deps,
    );
    expect(invalidType.statusCode).toBe(400);

    const unknownCheckpoint = await handleApiRequest(
      {
        method: 'POST',
        path: '/corridors/manali-sissu/reports',
        query: {},
        headers: { 'Idempotency-Key': 'valid-key-123457' },
        body: { checkpointId: 'kufri', reportType: 'BLACK_ICE_SKID' },
        clientIp: '127.0.0.1',
      },
      deps,
    );
    expect(unknownCheckpoint.statusCode).toBe(400);

    const badEvalQuery = await handleApiRequest(
      {
        method: 'GET',
        path: '/corridors/manali-sissu/evaluate',
        query: { vehicle: 'MOTORBIKE' },
        headers: {},
        body: undefined,
        clientIp: '127.0.0.1',
      },
      deps,
    );
    expect(badEvalQuery.statusCode).toBe(400);
  });

  it('POST /corridors/:id/advise returns 200 CEDAR_POLICY_ONLY with live Cedar PERMIT/FORBID trace when no LLM key is set', async () => {
    const { deps } = buildDeps();
    const morningRes = await handleApiRequest(
      {
        method: 'POST',
        path: '/corridors/manali-sissu/advise',
        query: {},
        headers: {},
        body: {
          vehicle: '2WD_HATCH',
          snowChains: false,
          departHourIst: '2026-12-06T09:00',
          question: 'Where is the safest snow stop for my car?',
          mode: 'DEC6_REPLAY',
        },
        clientIp: '127.0.0.1',
      },
      deps,
    );

    expect(morningRes.statusCode).toBe(200);
    expect(morningRes.body).toMatchObject({
      corridorId: 'manali-sissu',
      advisorMode: 'CEDAR_POLICY_ONLY',
      referencedTurnBackTimeIst: '2026-12-06T12:15',
      cedarAudit: expect.arrayContaining([
        expect.objectContaining({
          action: 'recommend_crossing',
          decision: 'ALLOW',
          policyId: 'permit-safe-crossing',
        }),
      ]),
    });

    const afternoonRes = await handleApiRequest(
      {
        method: 'POST',
        path: '/corridors/manali-sissu/advise',
        query: {},
        headers: {},
        body: {
          vehicle: '2WD_HATCH',
          snowChains: false,
          departHourIst: '2026-12-06T09:00',
          question: 'Can I drive my 2WD hatchback to Sissu at 4 PM?',
          mode: 'DEC6_REPLAY',
        },
        clientIp: '127.0.0.1',
      },
      deps,
    );

    expect(afternoonRes.statusCode).toBe(200);
    expect(afternoonRes.body).toMatchObject({
      corridorId: 'manali-sissu',
      advisorMode: 'CEDAR_POLICY_ONLY',
      referencedVerdict: 'DO_NOT_CROSS',
      cedarAudit: expect.arrayContaining([
        expect.objectContaining({
          action: 'recommend_crossing',
          decision: 'DENY',
          policyId: 'forbid-do-not-cross',
        }),
        expect.objectContaining({
          action: 'recommend_safe_alternative',
          decision: 'ALLOW',
          policyId: 'permit-safe-alternative',
        }),
      ]),
    });
  });

  it('LocalStorageRepository honors exact TTL expiry on snapshots and reports', async () => {
    const repo = new LocalStorageRepository();
    const snapshot = makeDrySnapshot(CORRIDORS[0]!, '2026-12-17');

    await repo.saveSnapshot(snapshot, 60, 1_000);
    expect(await repo.getLatestSnapshot(CORRIDORS[0]!.id, 1_059)).not.toBeNull();
    expect(await repo.getLatestSnapshot(CORRIDORS[0]!.id, 1_060)).toBeNull();

    const report = {
      reportId: 'rep-ttl-1',
      corridorId: 'manali-sissu',
      checkpointId: 'manali',
      reportType: 'BLACK_ICE_SKID' as const,
      reportedAtUtc: '2026-12-17T03:00:00.000Z',
    };
    const put1 = await repo.putReportIdempotent(report, 'ttl-key-0001', 120, 2_000);
    expect(put1.created).toBe(true);
    expect(await repo.listReports('manali-sissu', 2_119)).toHaveLength(1);
    expect(await repo.listReports('manali-sissu', 2_120)).toHaveLength(0);
  });

  it('WeatherIngestor falls back to per-corridor requests if single batched fetch fails', async () => {
    const repo = new LocalStorageRepository();
    let callCount = 0;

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

    const ingestor = new WeatherIngestor(repo, {
      fetchFn: async (input) => {
        callCount += 1;
        const url = String(input);
        // Fail on the multi-corridor batch (22 commas), succeed on individual corridor calls.
        const latParam = new URL(url).searchParams.get('latitude') ?? '';
        if (latParam.split(',').length > 5) {
          return new Response('Too many locations', { status: 500 });
        }
        const count = latParam.split(',').length;
        const payload = Array.from({ length: count }, () => fakeLocation);
        return new Response(JSON.stringify(payload), { status: 200 });
      },
    });

    const snapshots = await ingestor.refreshAllCorridors();
    expect(snapshots).toHaveLength(5);
    expect(ingestor.getStatus().batchMode).toBe('per_corridor_fallback');
    expect(callCount).toBe(6); // 1 failed batch + 5 per-corridor fallback calls
  });
});
