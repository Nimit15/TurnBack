import { describe, expect, it } from 'vitest';
import {
  createServerRuntime,
  dispatchNextApiRequest,
  resolveRuntimeBackend,
} from '../lib/serverRuntime';

function makeOfflineRuntime(backend?: 'LOCAL_DEV' | 'SERVERLESS_MEMORY') {
  return createServerRuntime({
    backend,
    now: () => new Date('2026-12-17T06:00:00.000Z'),
    fetchFn: async () => {
      throw new Error('Network disabled in unit test');
    },
  });
}

describe('Unified Next.js API Bridge (/api/[...path])', () => {
  it('handles GET /api/health with honest LOCAL_DEV and SERVERLESS_MEMORY backend labels', async () => {
    expect(resolveRuntimeBackend({ VERCEL: '1' })).toBe('SERVERLESS_MEMORY');
    expect(resolveRuntimeBackend({})).toBe('LOCAL_DEV');

    const localRes = await dispatchNextApiRequest(
      new Request('http://localhost:3000/api/health'),
      makeOfflineRuntime('LOCAL_DEV'),
    );
    expect(localRes.status).toBe(200);
    expect(await localRes.json()).toMatchObject({
      ok: true,
      storageBackend: 'LOCAL_DEV',
      corridorCount: 5,
    });

    const vercelRes = await dispatchNextApiRequest(
      new Request('http://localhost:3000/api/health'),
      makeOfflineRuntime('SERVERLESS_MEMORY'),
    );
    expect(vercelRes.status).toBe(200);
    expect(await vercelRes.json()).toMatchObject({
      ok: true,
      storageBackend: 'SERVERLESS_MEMORY',
      corridorCount: 5,
    });
  });

  it('routes GET /api/corridors/manali-sissu/evaluate?mode=dec6_replay&departHour=9', async () => {
    const res = await dispatchNextApiRequest(
      new Request(
        'http://localhost:3000/api/corridors/manali-sissu/evaluate?mode=dec6_replay&vehicle=2WD_HATCH&departHour=9',
      ),
      makeOfflineRuntime('LOCAL_DEV'),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      corridorId: 'manali-sissu',
      isHistoricalReplay: true,
      turnBackTimeIst: '2026-12-06T12:15',
      meta: {
        storageBackend: 'LOCAL_DEV',
        mode: 'dec6_replay',
      },
    });
  });

  it('enforces concurrent duplicate POST /api/corridors/manali-sissu/reports idempotency (1x201 + 2x200)', async () => {
    const rt = makeOfflineRuntime('SERVERLESS_MEMORY');
    const makePost = () =>
      dispatchNextApiRequest(
        new Request('http://localhost:3000/api/corridors/manali-sissu/reports', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'idempotency-key': 'bridge-concurrent-key-001',
            'x-forwarded-for': '198.51.100.10',
          },
          body: JSON.stringify({
            checkpointId: 'solang-valley',
            reportType: 'BLACK_ICE_SKID',
            note: 'Concurrent retry check',
          }),
        }),
        rt,
      );

    const responses = await Promise.all([makePost(), makePost(), makePost()]);
    const statuses = responses.map((r) => r.status).sort();
    expect(statuses).toEqual([200, 200, 201]);

    const bodies = await Promise.all(
      responses.map(
        (r) =>
          r.json() as Promise<{
            created: boolean;
            duplicateIgnored: boolean;
            report: { reportId: string };
          }>,
      ),
    );
    expect(bodies.filter((b) => b.created)).toHaveLength(1);
    expect(bodies.filter((b) => b.duplicateIgnored)).toHaveLength(2);
    expect(new Set(bodies.map((b) => b.report.reportId)).size).toBe(1);
  });

  it('evaluates real AWS Cedar FORBID + PERMIT on POST /api/corridors/manali-sissu/advise', async () => {
    const res = await dispatchNextApiRequest(
      new Request('http://localhost:3000/api/corridors/manali-sissu/advise', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          corridorId: 'manali-sissu',
          vehicle: '2WD_HATCH',
          snowChains: false,
          departHourIst: '2026-12-06T15:00',
          question: 'Can I drive my 2WD hatchback to Sissu at 3 PM?',
          mode: 'DEC6_REPLAY',
        }),
      }),
      makeOfflineRuntime('LOCAL_DEV'),
    );

    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      corridorId: 'manali-sissu',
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

  it('handles OPTIONS preflight and invalid JSON cleanly', async () => {
    const rt = makeOfflineRuntime('LOCAL_DEV');
    const optRes = await dispatchNextApiRequest(
      new Request('http://localhost:3000/api/health', { method: 'OPTIONS' }),
      rt,
    );
    expect(optRes.status).toBe(204);

    const badJsonRes = await dispatchNextApiRequest(
      new Request('http://localhost:3000/api/corridors/manali-sissu/reports', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{invalid-json',
      }),
      rt,
    );
    expect(badJsonRes.status).toBe(400);
    expect(await badJsonRes.json()).toMatchObject({ code: 'invalid_json' });
  });
});
