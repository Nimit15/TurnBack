import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import type { ApiDependencies } from '../handlers/types.js';
import { adaptHttpApiV2Event, getSharedDynamoDependencies } from './runtime.js';

export function createAdvisorLambdaHandler(
  depsProvider: () => ApiDependencies = getSharedDynamoDependencies,
): (event: APIGatewayProxyEventV2) => Promise<APIGatewayProxyStructuredResultV2> {
  return async (event: APIGatewayProxyEventV2) => {
    const pathParamId = event.pathParameters?.['id'];
    const pathOverride =
      !event.rawPath?.endsWith('/advise') && pathParamId
        ? `/corridors/${encodeURIComponent(pathParamId)}/advise`
        : undefined;
    return adaptHttpApiV2Event(event, depsProvider(), pathOverride);
  };
}

export const handler = createAdvisorLambdaHandler();
