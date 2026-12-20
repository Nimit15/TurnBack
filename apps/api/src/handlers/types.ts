import type { StorageRepository } from '../storage/repository.js';
import type { WeatherIngestor } from '../services/ingestor.js';

export interface ApiRequest {
  method: string;
  path: string;
  query: Record<string, string | undefined>;
  headers: Record<string, string | undefined>;
  body: unknown;
  clientIp: string;
}

export interface ApiResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: unknown;
}

export interface ApiDependencies {
  repo: StorageRepository;
  ingestor: WeatherIngestor;
  region?: string;
  now?: () => Date;
  fetchFn?: typeof fetch;
}

export function jsonResponse(statusCode: number, body: unknown): ApiResponse {
  return {
    statusCode,
    headers: {
      'content-type': 'application/json; charset=utf-8',
    },
    body,
  };
}

export function errorResponse(
  statusCode: number,
  code: string,
  message: string,
  details?: unknown,
): ApiResponse {
  return jsonResponse(statusCode, {
    code,
    message,
    ...(details !== undefined ? { details } : {}),
  });
}

export function getHeaderIgnoreCase(
  headers: Record<string, string | undefined>,
  name: string,
): string | undefined {
  const lower = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lower) {
      return value;
    }
  }
  return undefined;
}

export function toIstDateParts(now: Date): { dateIst: string; hourInt: number } {
  const istMs = now.getTime() + 5.5 * 60 * 60 * 1000;
  const ist = new Date(istMs);
  const yyyy = ist.getUTCFullYear();
  const mm = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(ist.getUTCDate()).padStart(2, '0');
  return {
    dateIst: `${yyyy}-${mm}-${dd}`,
    hourInt: ist.getUTCHours(),
  };
}
