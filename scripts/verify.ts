import { spawnSync } from 'node:child_process';

interface StageResult {
  stage: string;
  label: string;
  status: 'PASS' | 'FAIL' | 'SKIP';
  durationMs: number;
  detail: string;
}

function runCommandStage(stage: string, label: string, args: string[]): StageResult {
  const started = performance.now();
  console.log(`\n=== [${stage}] ${label} ===`);
  const res = spawnSync('npm', args, {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: process.env,
  });
  const durationMs = Math.round(performance.now() - started);
  const ok = res.status === 0;
  return {
    stage,
    label,
    status: ok ? 'PASS' : 'FAIL',
    durationMs,
    detail: ok ? 'exit 0' : `exit ${res.status ?? 1}`,
  };
}

async function fetchJson<T>(url: string, init?: RequestInit): Promise<{ status: number; data: T }> {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(15_000) });
  const data = (await res.json()) as T;
  return { status: res.status, data };
}

function assert(cond: boolean, message: string): void {
  if (!cond) {
    throw new Error(message);
  }
}

async function runHttpStage(baseUrl: string): Promise<StageResult> {
  const started = performance.now();
  const base = baseUrl.replace(/\/+$/, '');
  console.log(`\n=== [Stage 8] Live HTTP Integration (${base}) ===`);
  try {
    const health = await fetchJson<{ ok: boolean; storageBackend: string; corridorCount: number }>(
      `${base}/api/health`,
    );
    assert(health.status === 200 && health.data.ok, `GET /api/health failed (${health.status})`);
    console.log(`  ✓ GET /api/health -> 200 (${health.data.storageBackend})`);

    const liveEval = await fetchJson<{
      corridorId: string;
      isHistoricalReplay: boolean;
      hourlyTimeline: unknown[];
    }>(`${base}/api/corridors/manali-sissu/evaluate?mode=live&vehicle=2WD_HATCH&departHour=9`);
    assert(
      liveEval.status === 200 &&
        liveEval.data.corridorId === 'manali-sissu' &&
        !liveEval.data.isHistoricalReplay &&
        liveEval.data.hourlyTimeline.length > 0,
      'GET /evaluate live check failed',
    );
    console.log('  ✓ GET /api/corridors/manali-sissu/evaluate?mode=live -> 200');

    const replayEval = await fetchJson<{
      isHistoricalReplay: boolean;
      turnBackTimeIst: string | null;
    }>(
      `${base}/api/corridors/manali-sissu/evaluate?mode=dec6_replay&vehicle=2WD_HATCH&departHour=9`,
    );
    assert(
      replayEval.status === 200 &&
        replayEval.data.isHistoricalReplay &&
        replayEval.data.turnBackTimeIst === '2026-12-06T12:15',
      `GET /evaluate dec6_replay check failed (turnBack=${replayEval.data.turnBackTimeIst})`,
    );
    console.log('  ✓ GET /api/corridors/manali-sissu/evaluate?mode=dec6_replay -> 12:15 IST');

    const idemKey = `verify-concurrency-${Date.now()}`;
    const postReport = () =>
      fetchJson<{ created: boolean; duplicateIgnored: boolean; report: { reportId: string } }>(
        `${base}/api/corridors/manali-sissu/reports`,
        {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'idempotency-key': idemKey,
            'x-forwarded-for': '198.51.100.99',
          },
          body: JSON.stringify({
            checkpointId: 'manali',
            reportType: 'ROAD_OPEN',
            note: 'verify:full concurrency probe',
          }),
        },
      );

    const parallel = await Promise.all([postReport(), postReport(), postReport()]);
    const createdOnes = parallel.filter((r) => r.status === 201 && r.data.created);
    const dupOnes = parallel.filter((r) => r.status === 200 && r.data.duplicateIgnored);
    const uniqueReportIds = new Set(parallel.map((r) => r.data.report?.reportId));
    assert(
      createdOnes.length === 1 && dupOnes.length === 2 && uniqueReportIds.size === 1,
      `3-way concurrency check failed: statuses=${parallel.map((r) => r.status).join(',')}`,
    );
    console.log('  ✓ 3-way parallel POST /reports idempotency -> 1×201 CREATED + 2×200 DUPLICATE');

    const advise = await fetchJson<{
      referencedVerdict: string;
      cedarAudit: Array<{ action: string; decision: string; policyId?: string }>;
    }>(`${base}/api/corridors/manali-sissu/advise`, {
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
    });
    const hasForbid = advise.data.cedarAudit.some(
      (a) => a.policyId === 'forbid-do-not-cross' && a.decision === 'DENY',
    );
    const hasPermitAlt = advise.data.cedarAudit.some(
      (a) => a.policyId === 'permit-safe-alternative' && a.decision === 'ALLOW',
    );
    assert(
      advise.status === 200 && hasForbid && hasPermitAlt,
      `Live Cedar advise check failed (status=${advise.status})`,
    );
    console.log('  ✓ POST /api/corridors/manali-sissu/advise -> Cedar FORBID + PERMIT');

    const placesSearch = await fetchJson<{
      results: Array<{
        id: string;
        name: string;
        country: string;
        countryCode: string;
        latitude: number;
        longitude: number;
        elevationM: number;
      }>;
    }>(`${base}/api/places/search?q=Gulmarg`);
    assert(
      placesSearch.status === 200 && placesSearch.data.results.length > 0,
      `GET /api/places/search?q=Gulmarg failed (${placesSearch.status})`,
    );
    console.log(
      `  ✓ GET /api/places/search?q=Gulmarg -> ${placesSearch.data.results.length} matches`,
    );

    const gulmarg =
      placesSearch.data.results.find((p) => p.countryCode === 'IN') ??
      placesSearch.data.results[0]!;
    const srinagar = {
      id: '1255634',
      name: 'Srinagar',
      admin1: 'Jammu and Kashmir',
      country: 'India',
      countryCode: 'IN',
      latitude: 34.0837,
      longitude: 74.7973,
      elevationM: 1585,
    };

    const customPlan = await fetchJson<{
      corridor: {
        id: string;
        checkpoints: Array<{ id: string; name: string; elevationM: number }>;
      };
      evaluation: {
        corridorId: string;
        verdict: string;
        turnBackTimeIst: string | null;
      };
      routingSource: string;
      totalDistanceKm: number;
    }>(`${base}/api/routes/plan`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        origin: srinagar,
        destination: gulmarg,
        vehicle: '2WD_HATCH',
        snowChains: false,
        departHourIst: 9,
      }),
    });
    const peakElev = Math.max(
      ...(customPlan.data.corridor?.checkpoints.map((c) => c.elevationM) ?? [0]),
    );
    assert(
      customPlan.status === 200 &&
        customPlan.data.corridor.checkpoints.length >= 4 &&
        customPlan.data.corridor.checkpoints.length <= 6 &&
        peakElev >= 2400 &&
        customPlan.data.evaluation.corridorId === customPlan.data.corridor.id,
      `POST /api/routes/plan Srinagar->Gulmarg failed (status=${customPlan.status}, peak=${peakElev})`,
    );
    console.log(
      `  ✓ POST /api/routes/plan (Srinagar→Gulmarg) -> ${customPlan.data.routingSource}, peak ${peakElev}m, ${customPlan.data.corridor.checkpoints.length} checkpoints`,
    );

    const customAdvise = await fetchJson<{
      corridorId: string;
      cedarAudit: Array<{ action: string; decision: string; policyId?: string }>;
    }>(`${base}/api/routes/advise`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        question: 'Can I drive my 2WD hatchback to Gulmarg at 4 PM?',
        corridor: customPlan.data.corridor,
        evaluation: customPlan.data.evaluation,
      }),
    });
    assert(
      customAdvise.status === 200 &&
        customAdvise.data.corridorId === customPlan.data.corridor.id &&
        customAdvise.data.cedarAudit.length > 0,
      `POST /api/routes/advise failed (${customAdvise.status})`,
    );
    console.log(
      `  ✓ POST /api/routes/advise -> ${customAdvise.data.cedarAudit.length} Cedar audit entries`,
    );

    return {
      stage: 'Stage 8',
      label: 'Live HTTP + Custom Route + Cedar',
      status: 'PASS',
      durationMs: Math.round(performance.now() - started),
      detail: `8/8 checks (${customPlan.data.routingSource}, peak ${peakElev}m)`,
    };
  } catch (err) {
    return {
      stage: 'Stage 8',
      label: 'Live HTTP + 3-Way Idempotency + Cedar',
      status: 'FAIL',
      durationMs: Math.round(performance.now() - started),
      detail: err instanceof Error ? err.message : String(err),
    };
  }
}

function printSummaryTable(results: readonly StageResult[]): void {
  console.log('\nTurnBack Full Verification Summary');
  console.log('Stage   | Check                                    | Status | Time    | Detail');
  console.log(
    '--------+------------------------------------------+--------+---------+----------------------------------------',
  );
  for (const r of results) {
    const timeLabel = r.status === 'SKIP' ? '—' : `${(r.durationMs / 1000).toFixed(2)}s`;
    console.log(
      `${r.stage.padEnd(7)} | ${r.label.padEnd(40)} | ${r.status.padEnd(6)} | ${timeLabel.padStart(7)} | ${r.detail}`,
    );
  }
}

async function main(): Promise<void> {
  const stages: Array<[string, string, string[]]> = [
    ['Stage 1', 'TypeScript Typecheck', ['run', 'typecheck']],
    ['Stage 2', 'ESLint Static Analysis', ['run', 'lint']],
    ['Stage 3', 'Prettier Format Check', ['run', 'format:check']],
    ['Stage 4', 'Vitest Unit & Integration Suite', ['test']],
    ['Stage 5', 'Live 5-Corridor Open-Meteo Smoke', ['run', 'smoke:weather']],
    ['Stage 6', 'Workspaces + Next.js Production Build', ['run', 'build']],
    ['Stage 7', 'AWS CDK Synth (ap-south-1)', ['run', 'synth', '--workspace=@turnback/infra']],
  ];

  const results: StageResult[] = [];
  for (const [stage, label, args] of stages) {
    const res = runCommandStage(stage, label, args);
    results.push(res);
    if (res.status === 'FAIL') {
      printSummaryTable(results);
      process.exit(1);
    }
  }

  const verifyBaseUrl = process.env['VERIFY_BASE_URL']?.trim();
  if (verifyBaseUrl) {
    results.push(await runHttpStage(verifyBaseUrl));
  } else {
    results.push({
      stage: 'Stage 8',
      label: 'Live HTTP + 3-Way Idempotency + Cedar',
      status: 'SKIP',
      durationMs: 0,
      detail: 'Set VERIFY_BASE_URL to enable',
    });
  }

  printSummaryTable(results);
  if (results.some((r) => r.status === 'FAIL')) {
    process.exit(1);
  }
}

main().catch((err: unknown) => {
  console.error('Verification runner crashed:', err);
  process.exit(1);
});
