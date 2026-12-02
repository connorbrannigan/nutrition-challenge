import type { FastifyRequest, RouteHandlerMethod } from 'fastify';

import type { Services } from '../services';
import { callerOf } from './types';

const params = (req: FastifyRequest) => req.params as { gymId: string; invitationId: string };

export function meHandlers(services: Services) {
  const getMe: RouteHandlerMethod = async (req) => services.me.get(callerOf(req).personId);

  const leaveGym: RouteHandlerMethod = async (req, reply) => {
    await services.memberships.leave({
      gymId: params(req).gymId,
      personId: callerOf(req).personId,
    });
    return reply.code(204).send();
  };

  const acceptInvitationInApp: RouteHandlerMethod = async (req, reply) => {
    await services.invitations.acceptInApp(params(req).invitationId, callerOf(req).personId);
    return reply.code(204).send();
  };

  const declineInvitationInApp: RouteHandlerMethod = async (req, reply) => {
    await services.invitations.declineInApp(params(req).invitationId, callerOf(req).personId);
    return reply.code(204).send();
  };

  return { getMe, leaveGym, acceptInvitationInApp, declineInvitationInApp };
}
