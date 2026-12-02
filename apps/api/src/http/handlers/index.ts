import type { RouteHandlerMethod } from 'fastify';

import type { AppDeps } from '../deps';
import { createServices } from '../services';
import { authHandlers } from './auth';
import { gymAdminHandlers } from './gym-admin';
import { invitationHandlers } from './invitations';
import { joinHandlers } from './join';
import { meHandlers } from './me';
import { platformHandlers } from './platform';

/**
 * Handlers by contract operationId. Operations not listed here answer 501 until their user
 * story implements them (tests/contract/endpoint-matrix.test.ts keeps this honest).
 */
export function createHandlers(deps: AppDeps): Partial<Record<string, RouteHandlerMethod>> {
  const services = createServices(deps);
  return {
    ...authHandlers(deps, services),
    ...meHandlers(deps, services),
    ...platformHandlers(services),
    ...invitationHandlers(deps, services),
    ...gymAdminHandlers(services),
    ...joinHandlers(services),
  };
}
