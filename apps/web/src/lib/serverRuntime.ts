import {
  LocalStorageRepository,
  WeatherIngestor,
  routeApiRequest,
  type ApiDependencies,
} from '@turnback/api';
import type { StorageBackend } from '@turnback/contracts';
import { NextResponse } from 'next/server';

const COLD_START_WARM_TIMEOUT_MS = 6_000;

export interface ServerApiRuntime {
  deps: ApiDependencies;
  warmUpIfNeeded: (apiPath: string, query: Record<string, string | undefined>) => Promise<void>;
}

export function resolveRuntimeBackend(
  env: Record<string, string | undefined> = process.env,
): StorageBackend {
  return env['VERCEL'] === '1' ? 'SERVERLESS_MEMORY' : 'LOCAL_DEV';
}

export function createServerRuntime(options?: {
  fetchFn?: typeof fetch;
  backend?: StorageBackend;
  now?: () => Date;
}): ServerApiRuntime {
  const repo = new LocalStorageRepository(options?.backend ?? resolveRuntimeBackend());
  const ingestor = new WeatherIngestor(repo, options?.fetchFn ? { fetchFn: options.fetchFn } : {});
  const deps: ApiDependencies = {
    repo,
    ingestor,
    region: process.env['AWS_REGION'] ?? 'ap-south-1',
    ...(options?.now ? { now: options.now } : {}),
  };

  const warmUpIfNeeded = async (apiPath: string, query: Record<string, string | undefined>) => {
    if (ingestor.getStatus().lastIngestedAtUtc !== null) return;
    const isLiveEval = apiPath.endsWith('/evaluate') && (query['mode'] ?? 'live') === 'live';
    if (apiPath !== '/health' && apiPath !== '/corridors' && !isLiveEval) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        ingestor.refreshAllCorridors().catch(() => undefined),
        new Promise<void>((r) => {
          timer = setTimeout(r, COLD_START_WARM_TIMEOUT_MS);
        }),
      ]);
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }
  };

  return { deps, warmUpIfNeeded };
}

const g = globalThis as typeof globalThis & { __turnbackServerRuntime?: ServerApiRuntime };

export function getSharedServerRuntime(): ServerApiRuntime {
  return (g.__turnbackServerRuntime ??= createServerRuntime());
}

export async function dispatchNextApiRequest(
  request: Request,
  runtime: ServerApiRuntime = getSharedServerRuntime(),
): Promise<NextResponse> {
  const method = request.method.toUpperCase();
  if (method === 'OPTIONS') {
    return new NextResponse(null, {
      status: 204,
      headers: {
        'access-control-allow-methods': 'GET, POST, OPTIONS',
        'access-control-allow-headers': 'Content-Type, Idempotency-Key',
      },
    });
  }

  const url = new URL(request.url);
  const apiPath = url.pathname.replace(/^\/api(?=\/|$)/, '') || '/';
  const query = Object.fromEntries(url.searchParams.entries());
  const headers: Record<string, string | undefined> = Object.fromEntries(request.headers.entries());

  let body: unknown;
  if (method !== 'GET' && method !== 'HEAD') {
    const raw = (await request.text()).trim();
    try {
      body = raw ? (JSON.parse(raw) as unknown) : {};
    } catch {
      return NextResponse.json(
        { code: 'invalid_json', message: 'Invalid JSON request body.' },
        { status: 400 },
      );
    }
  }

  const clientIp =
    headers['x-forwarded-for']?.split(',')[0]?.trim() ||
    headers['x-real-ip']?.trim() ||
    '127.0.0.1';
  await runtime.warmUpIfNeeded(apiPath, query);
  const res = await routeApiRequest(
    { method, path: apiPath, query, headers, body, clientIp },
    runtime.deps,
  );
  return NextResponse.json(res.body, { status: res.statusCode, headers: res.headers });
}
