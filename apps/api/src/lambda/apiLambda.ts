import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda';
import type { ApiDependencies } from '../handlers/types.js';
import { adaptHttpApiV2Event, getSharedDynamoDependencies } from './runtime.js';

export function createApiLambdaHandler(
  depsProvider: () => ApiDependencies = getSharedDynamoDependencies,
): (event: APIGatewayProxyEventV2) => Promise<APIGatewayProxyStructuredResultV2> {
  return async (event: APIGatewayProxyEventV2) => {
    return adaptHttpApiV2Event(event, depsProvider());
  };
}

export const handler = createApiLambdaHandler();
