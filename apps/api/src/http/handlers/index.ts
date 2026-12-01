import type { RouteHandlerMethod } from 'fastify';

import type { AppDeps } from '../deps';
import { createServices } from '../services';
import { authHandlers } from './auth';
import { meHandlers } from './me';

/**
 * Handlers by contract operationId. Operations not listed here answer 501 until their user
 * story implements them (tests/contract/endpoint-matrix.test.ts keeps this honest).
 */
export function createHandlers(deps: AppDeps): Partial<Record<string, RouteHandlerMethod>> {
  const services = createServices(deps);
  return {
    ...authHandlers(deps, services),
    ...meHandlers(services),
  };
}
