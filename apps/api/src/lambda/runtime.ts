import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import { handleApiRequest } from '../handlers/router.js';
import { errorResponse, getHeaderIgnoreCase, type ApiDependencies } from '../handlers/types.js';
import { WeatherIngestor } from '../services/ingestor.js';
import { DynamoDbStorageRepository } from '../storage/dynamoRepository.js';

let cachedDeps: ApiDependencies | null = null;

export function getSharedDynamoDependencies(): ApiDependencies {
  if (!cachedDeps) {
    const region = process.env['AWS_REGION'] ?? 'ap-south-1';
    const tableName = process.env['TURNBACK_TABLE_NAME'] ?? 'TurnBackTable';
    const repo = new DynamoDbStorageRepository({ tableName, region });
    const ingestor = new WeatherIngestor(repo);
    cachedDeps = { repo, ingestor, region };
  }
  return cachedDeps;
}

export function buildCorsHeaders(originHeader?: string): Record<string, string> {
  const configured = (process.env['CORS_ORIGIN'] ?? 'http://localhost:3000')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  const primaryOrigin = configured[0] ?? 'http://localhost:3000';
  let allowOrigin = primaryOrigin;

  if (configured.includes('*')) {
    allowOrigin = '*';
  } else if (
    originHeader &&
    (configured.includes(originHeader) || originHeader === 'http://127.0.0.1:3000')
  ) {
    allowOrigin = originHeader;
  }

  return {
    'access-control-allow-origin': allowOrigin,
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'Content-Type, Idempotency-Key',
    vary: 'Origin',
  };
}

function parseEventBody(event: APIGatewayProxyEventV2): unknown {
  if (event.body === undefined || event.body === '') {
    return undefined;
  }
  const raw = event.isBase64Encoded
    ? Buffer.from(event.body, 'base64').toString('utf8')
    : event.body;
  const trimmed = raw.trim();
  if (!trimmed) {
    return {};
  }
  return JSON.parse(trimmed) as unknown;
}

function normalizePath(event: APIGatewayProxyEventV2): string {
  const rawPath = event.rawPath || '/';
  const stage = event.requestContext.stage;
  if (stage && stage !== '$default' && rawPath.startsWith(`/${stage}/`)) {
    return rawPath.slice(stage.length + 1) || '/';
  }
  return rawPath;
}

export async function adaptHttpApiV2Event(
  event: APIGatewayProxyEventV2,
  deps: ApiDependencies,
  pathOverride?: string,
): Promise<APIGatewayProxyStructuredResultV2> {
  const headers: Record<string, string | undefined> = { ...(event.headers ?? {}) };
  const corsHeaders = buildCorsHeaders(getHeaderIgnoreCase(headers, 'origin'));
  const method = (event.requestContext.http.method || 'GET').toUpperCase();

  if (method === 'OPTIONS') {
    return {
      statusCode: 204,
      headers: corsHeaders,
      body: '',
    };
  }

  let body: unknown;
  try {
    body = parseEventBody(event);
  } catch {
    const errRes = errorResponse(400, 'invalid_json', 'Invalid JSON request body.');
    return {
      statusCode: errRes.statusCode,
      headers: { ...corsHeaders, ...errRes.headers },
      body: JSON.stringify(errRes.body),
    };
  }

  const forwarded = getHeaderIgnoreCase(headers, 'x-forwarded-for');
  const clientIp =
    event.requestContext.http.sourceIp || forwarded?.split(',')[0]?.trim() || '0.0.0.0';

  try {
    const apiRes = await handleApiRequest(
      {
        method,
        path: pathOverride ?? normalizePath(event),
        query: { ...(event.queryStringParameters ?? {}) },
        headers,
        body,
        clientIp,
      },
      deps,
    );

    return {
      statusCode: apiRes.statusCode,
      headers: { ...corsHeaders, ...apiRes.headers },
      body: JSON.stringify(apiRes.body),
    };
  } catch (err) {
    console.error(
      JSON.stringify({
        level: 'error',
        event: 'lambda_unhandled_error',
        path: pathOverride ?? normalizePath(event),
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    const errRes = errorResponse(500, 'internal_error', 'Unexpected server error.');
    return {
      statusCode: errRes.statusCode,
      headers: { ...corsHeaders, ...errRes.headers },
      body: JSON.stringify(errRes.body),
    };
  }
}
