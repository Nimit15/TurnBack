import { adviseCorridor } from '@turnback/advisor';
import { CustomRouteAdviseRequestSchema, CustomRoutePlanRequestSchema } from '@turnback/contracts';
import { planCustomRoute, searchPlaces } from '../services/customRoutePlanner.js';
import {
  errorResponse,
  jsonResponse,
  type ApiDependencies,
  type ApiRequest,
  type ApiResponse,
} from './types.js';

export async function handleSearchPlaces(
  req: ApiRequest,
  deps: ApiDependencies,
): Promise<ApiResponse> {
  const query = (req.query['q'] ?? '').trim();
  if (query.length < 2) {
    return jsonResponse(200, { query, results: [] });
  }

  try {
    const results = await searchPlaces(query, {
      ...(deps.fetchFn ? { fetchFn: deps.fetchFn } : {}),
      ...(deps.now ? { now: deps.now } : {}),
    });
    return jsonResponse(200, { query, results });
  } catch (err) {
    return errorResponse(
      502,
      'geocoding_unavailable',
      `Place search temporarily unavailable: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

export async function handlePlanCustomRoute(
  req: ApiRequest,
  deps: ApiDependencies,
): Promise<ApiResponse> {
  const parsed = CustomRoutePlanRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return errorResponse(
      400,
      'invalid_route_plan_request',
      'Provide valid origin, destination, vehicle, snowChains, and departHourIst (6–22).',
      parsed.error.flatten(),
    );
  }

  try {
    const result = await planCustomRoute(parsed.data, {
      ...(deps.fetchFn ? { fetchFn: deps.fetchFn } : {}),
      ...(deps.now ? { now: deps.now } : {}),
    });
    return jsonResponse(200, result);
  } catch (err) {
    return errorResponse(
      502,
      'route_planning_unavailable',
      `Could not evaluate custom mountain route: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
}

export async function handleAdviseCustomRoute(
  req: ApiRequest,
  deps: ApiDependencies,
): Promise<ApiResponse> {
  const parsed = CustomRouteAdviseRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    return errorResponse(
      400,
      'invalid_custom_advise_request',
      'Provide valid question, corridor, and evaluation for custom route advice.',
      parsed.error.flatten(),
    );
  }

  const { question, corridor, evaluation } = parsed.data;
  if (evaluation.corridorId !== corridor.id) {
    return errorResponse(
      400,
      'corridor_evaluation_mismatch',
      'The evaluation corridorId does not match the provided corridor definition.',
    );
  }

  const outcome = await adviseCorridor({
    corridor,
    evaluation,
    question,
    now: deps.now,
  });

  return outcome.ok
    ? jsonResponse(outcome.statusCode, outcome.response)
    : jsonResponse(outcome.statusCode, outcome.error);
}
