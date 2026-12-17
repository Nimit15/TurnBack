import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { pathToFileURL } from 'node:url';
import { handleApiRequest } from './handlers/router.js';
import type { ApiDependencies } from './handlers/types.js';
import { WeatherIngestor } from './services/ingestor.js';
import { LocalStorageRepository } from './storage/localRepository.js';

const MAX_BODY_BYTES = 64 * 1024;
const ALLOWED_ORIGIN = process.env['CORS_ORIGIN'] ?? 'http://localhost:3000';

function setCorsHeaders(res: ServerResponse, originHeader?: string): void {
  const allowOrigin =
    originHeader && (originHeader === ALLOWED_ORIGIN || originHeader === 'http://127.0.0.1:3000')
      ? originHeader
      : ALLOWED_ORIGIN;

  res.setHeader('access-control-allow-origin', allowOrigin);
  res.setHeader('access-control-allow-methods', 'GET, POST, OPTIONS');
  res.setHeader('access-control-allow-headers', 'Content-Type, Idempotency-Key');
  res.setHeader('vary', 'Origin');
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  const method = (req.method ?? 'GET').toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return undefined;
  }

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;

    req.on('data', (chunk: Buffer) => {
      totalBytes += chunk.length;
      if (totalBytes > MAX_BODY_BYTES) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      const rawText = Buffer.concat(chunks).toString('utf8').trim();
      if (!rawText) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(rawText) as unknown);
      } catch {
        reject(new Error('Invalid JSON request body'));
      }
    });

    req.on('error', (err) => reject(err));
  });
}

function normalizeHeaders(req: IncomingMessage): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(req.headers)) {
    out[key] = Array.isArray(value) ? value[0] : value;
  }
  return out;
}

export function createLocalDependencies(): ApiDependencies {
  const repo = new LocalStorageRepository();
  const ingestor = new WeatherIngestor(repo);
  return { repo, ingestor, region: 'ap-south-1' };
}

export function createLocalServer(deps: ApiDependencies = createLocalDependencies()): Server {
  return createServer(async (req, res) => {
    setCorsHeaders(res, req.headers.origin);

    if ((req.method ?? 'GET').toUpperCase() === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }

    const parsedUrl = new URL(req.url ?? '/', 'http://localhost');
    const query: Record<string, string | undefined> = {};
    for (const [k, v] of parsedUrl.searchParams.entries()) {
      query[k] = v;
    }

    let body: unknown;
    try {
      body = await readJsonBody(req);
    } catch (err) {
      res.writeHead(400, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ code: 'invalid_json', message: String(err) }));
      return;
    }

    const forwardedFor = req.headers['x-forwarded-for'];
    const clientIp =
      (Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor)?.split(',')[0]?.trim() ||
      req.socket.remoteAddress ||
      '127.0.0.1';

    try {
      const apiRes = await handleApiRequest(
        {
          method: req.method ?? 'GET',
          path: parsedUrl.pathname,
          query,
          headers: normalizeHeaders(req),
          body,
          clientIp,
        },
        deps,
      );

      res.writeHead(apiRes.statusCode, apiRes.headers);
      res.end(JSON.stringify(apiRes.body));
    } catch (err) {
      res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' });
      res.end(
        JSON.stringify({
          code: 'internal_error',
          message: 'Unexpected server error',
          detail: String(err),
        }),
      );
    }
  });
}

export async function startLocalServer(
  port = Number(process.env['PORT'] ?? 4000),
): Promise<Server> {
  const deps = createLocalDependencies();
  const server = createLocalServer(deps);

  // Kick off Open-Meteo batch warm-up on boot without blocking server bind.
  void deps.ingestor
    .refreshAllCorridors()
    .then((snapshots) => {
      const mode = deps.ingestor.getStatus().batchMode;
      console.info(
        `[turnback-api] Warmed ${snapshots.length} corridors from Open-Meteo (${mode ?? 'batch'}).`,
      );
    })
    .catch((err: unknown) => {
      console.warn(`[turnback-api] Initial Open-Meteo warm-up failed: ${String(err)}`);
    });

  await new Promise<void>((resolve) => {
    server.listen(port, () => resolve());
  });
  console.info(`[turnback-api] Local server listening on http://localhost:${port}`);
  return server;
}

const isEntrypoint =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint) {
  void startLocalServer();
}
