import { handleAdvise } from './adviseHandler.js';
import { handleEvaluateCorridor, handleListCorridors } from './corridorsHandler.js';
import {
  handleAdviseCustomRoute,
  handlePlanCustomRoute,
  handleSearchPlaces,
} from './customRouteHandler.js';
import { handleHealth } from './healthHandler.js';
import { handleCreateReport, handleListReports } from './reportsHandler.js';
import { errorResponse, type ApiDependencies, type ApiRequest, type ApiResponse } from './types.js';

export async function handleApiRequest(
  req: ApiRequest,
  deps: ApiDependencies,
): Promise<ApiResponse> {
  const method = req.method.toUpperCase();
  const path = req.path.replace(/\/+$/, '') || '/';

  if (method === 'GET' && path === '/health') {
    return handleHealth(deps);
  }

  if (method === 'GET' && path === '/places/search') {
    return handleSearchPlaces(req, deps);
  }

  if (method === 'POST' && path === '/routes/plan') {
    return handlePlanCustomRoute(req, deps);
  }

  if (method === 'POST' && path === '/routes/advise') {
    return handleAdviseCustomRoute(req, deps);
  }

  if (method === 'GET' && path === '/corridors') {
    return handleListCorridors(deps);
  }

  const evalMatch = /^\/corridors\/([^/]+)\/evaluate$/.exec(path);
  if (method === 'GET' && evalMatch?.[1]) {
    return handleEvaluateCorridor(decodeURIComponent(evalMatch[1]), req, deps);
  }

  const reportsMatch = /^\/corridors\/([^/]+)\/reports$/.exec(path);
  if (reportsMatch?.[1]) {
    const corridorId = decodeURIComponent(reportsMatch[1]);
    if (method === 'GET') {
      return handleListReports(corridorId, req, deps);
    }
    if (method === 'POST') {
      return handleCreateReport(corridorId, req, deps);
    }
  }

  const adviseMatch = /^\/corridors\/([^/]+)\/advise$/.exec(path);
  if (method === 'POST' && adviseMatch?.[1]) {
    return handleAdvise(decodeURIComponent(adviseMatch[1]), req, deps);
  }

  return errorResponse(404, 'route_not_found', `No route matches ${method} ${path}`);
}

export const routeApiRequest = handleApiRequest;
