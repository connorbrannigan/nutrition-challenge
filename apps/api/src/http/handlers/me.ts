import type { RouteHandlerMethod } from 'fastify';

import type { Services } from '../services';
import { callerOf } from './types';

export function meHandlers(services: Services) {
  const getMe: RouteHandlerMethod = async (req) => services.me.get(callerOf(req).personId);
  return { getMe };
}
