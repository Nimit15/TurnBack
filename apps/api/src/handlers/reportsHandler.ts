import { createHash, randomUUID } from 'node:crypto';
import { FieldReportSchema, ReportTypeSchema } from '@turnback/contracts';
import { DEC6_ATAL_REPLAY_NOW_UTC, decayFieldReports, getCorridorById } from '@turnback/core';
import { z } from 'zod';
import { buildBarrierDemoReports } from '../services/demoReports.js';
import {
  errorResponse,
  getHeaderIgnoreCase,
  jsonResponse,
  type ApiDependencies,
  type ApiRequest,
  type ApiResponse,
} from './types.js';

const RATE_LIMIT_PER_HOUR = 5;

const IdempotencyKeySchema = z
  .string()
  .trim()
  .min(8, 'Idempotency-Key header must be at least 8 characters')
  .max(128, 'Idempotency-Key header must be at most 128 characters');

const PostReportBodySchema = z.object({
  checkpointId: z.string().min(1),
  reportType: ReportTypeSchema,
  note: z.string().trim().max(280).optional(),
});

function hashClientIp(clientIp: string): string {
  return createHash('sha256').update(clientIp).digest('hex').slice(0, 16);
}

export async function handleListReports(
  corridorId: string,
  req: ApiRequest,
  deps: ApiDependencies,
): Promise<ApiResponse> {
  const corridor = getCorridorById(corridorId);
  if (!corridor) {
    return errorResponse(404, 'corridor_not_found', `Unknown corridor: ${corridorId}`);
  }

  const now = (deps.now ?? (() => new Date()))();
  const mode = req.query['mode'];
  const liveReports = await deps.repo.listReports(corridorId);

  const combined =
    mode === 'barrier_demo' && corridorId === 'manali-sissu'
      ? [...buildBarrierDemoReports(), ...liveReports]
      : liveReports;

  const evalNowUtc = mode === 'barrier_demo' ? DEC6_ATAL_REPLAY_NOW_UTC : now.toISOString();
  const decayed = decayFieldReports(combined, evalNowUtc, corridorId);

  return jsonResponse(200, {
    reports: decayed,
    storageBackend: deps.repo.backend,
  });
}

export async function handleCreateReport(
  corridorId: string,
  req: ApiRequest,
  deps: ApiDependencies,
): Promise<ApiResponse> {
  const corridor = getCorridorById(corridorId);
  if (!corridor) {
    return errorResponse(404, 'corridor_not_found', `Unknown corridor: ${corridorId}`);
  }

  const rawKey = getHeaderIgnoreCase(req.headers, 'idempotency-key');
  const parsedKey = IdempotencyKeySchema.safeParse(rawKey);
  if (!parsedKey.success) {
    return errorResponse(
      400,
      'missing_idempotency_key',
      'Valid Idempotency-Key header (8–128 chars) is required.',
      parsedKey.error.flatten(),
    );
  }
  const idempotencyKey = parsedKey.data;

  const parsedBody = PostReportBodySchema.safeParse(req.body);
  if (!parsedBody.success) {
    return errorResponse(
      400,
      'invalid_report_body',
      'Invalid field report payload.',
      parsedBody.error.flatten(),
    );
  }

  const { checkpointId, reportType, note } = parsedBody.data;
  const checkpointExists = corridor.checkpoints.some((cp) => cp.id === checkpointId);
  if (!checkpointExists) {
    return errorResponse(
      400,
      'unknown_checkpoint',
      `Checkpoint "${checkpointId}" does not belong to corridor "${corridorId}".`,
    );
  }

  const existing = await deps.repo.findReportByIdempotencyKey(corridorId, idempotencyKey);
  if (existing) {
    return jsonResponse(200, {
      created: false,
      duplicateIgnored: true,
      storageBackend: deps.repo.backend,
      report: existing,
    });
  }

  const now = (deps.now ?? (() => new Date()))();
  const nowUtc = now.toISOString();
  const hourBucket = nowUtc.slice(0, 13);
  const clientHash = hashClientIp(req.clientIp);

  const rateLimit = await deps.repo.checkAndIncrementRateLimit(
    clientHash,
    corridorId,
    hourBucket,
    RATE_LIMIT_PER_HOUR,
  );

  if (!rateLimit.allowed) {
    return errorResponse(
      429,
      'rate_limit_exceeded',
      `Rate limit exceeded: max ${RATE_LIMIT_PER_HOUR} reports per hour per corridor.`,
      { limit: RATE_LIMIT_PER_HOUR, count: rateLimit.count, hourBucket },
    );
  }

  const report = FieldReportSchema.parse({
    reportId: `rep-${randomUUID()}`,
    corridorId,
    checkpointId,
    reportType,
    reportedAtUtc: nowUtc,
    ...(note !== undefined && note.length > 0 ? { note } : {}),
    clientIdHash: clientHash,
  });

  const result = await deps.repo.putReportIdempotent(report, idempotencyKey);

  return jsonResponse(result.created ? 201 : 200, {
    created: result.created,
    duplicateIgnored: !result.created,
    storageBackend: deps.repo.backend,
    report: result.report,
  });
}
