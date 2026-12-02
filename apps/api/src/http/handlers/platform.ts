import type { FastifyRequest, RouteHandlerMethod } from 'fastify';

import { ForbiddenError } from '../../domain/errors';
import type { Services } from '../services';
import { type Body, callerOf } from './types';

/** Platform operations are for orchestrators only (US2-5). */
function requireOrchestrator(req: FastifyRequest): void {
  if (!callerOf(req).isOrchestrator) throw new ForbiddenError();
}

const params = (req: FastifyRequest) => req.params as { gymId: string; personId: string };

export function platformHandlers(services: Services) {
  const listGyms: RouteHandlerMethod = async (req) => {
    requireOrchestrator(req);
    return services.gyms.list();
  };

  const createGym: RouteHandlerMethod = async (req, reply) => {
    requireOrchestrator(req);
    const { name, adminEmail } = req.body as Body<'createGym'>;
    return reply.code(201).send(await services.gyms.create(name, adminEmail));
  };

  const updateGym: RouteHandlerMethod = async (req) => {
    requireOrchestrator(req);
    return services.gyms.update(params(req).gymId, req.body as Body<'updateGym'>);
  };

  const inviteGymAdmin: RouteHandlerMethod = async (req, reply) => {
    requireOrchestrator(req);
    const { email } = req.body as Body<'inviteGymAdmin'>;
    await services.gyms.inviteAdmin(params(req).gymId, email);
    return reply.code(201).send();
  };

  const listOrchestrators: RouteHandlerMethod = async (req) => {
    requireOrchestrator(req);
    return services.orchestrators.list();
  };

  const addOrchestrator: RouteHandlerMethod = async (req, reply) => {
    requireOrchestrator(req);
    const { email } = req.body as Body<'addOrchestrator'>;
    return reply.code(201).send(await services.orchestrators.add(email));
  };

  const removeOrchestrator: RouteHandlerMethod = async (req, reply) => {
    requireOrchestrator(req);
    await services.orchestrators.remove(params(req).personId);
    return reply.code(204).send();
  };

  return {
    listGyms,
    createGym,
    updateGym,
    inviteGymAdmin,
    listOrchestrators,
    addOrchestrator,
    removeOrchestrator,
  };
}
