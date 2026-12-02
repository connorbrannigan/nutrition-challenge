import type { FastifyRequest, RouteHandlerMethod } from 'fastify';

import type { GymCaller } from '../../domain/gym-scope';
import type { Services } from '../services';
import { type Body, callerOf } from './types';

type Params = { gymId: string; personId: string; invitationId: string; requestId: string };
const params = (req: FastifyRequest) => req.params as Params;

/** The caller acting in the gym from the path; the services check they are its admin. */
const admin = (req: FastifyRequest): GymCaller => ({
  gymId: params(req).gymId,
  personId: callerOf(req).personId,
});

/** Gym admin operations (US3). Every one runs through withGymScope with requiredRole admin. */
export function gymAdminHandlers(services: Services): Record<string, RouteHandlerMethod> {
  const { memberships, gymInvitations, joinLinks, joinRequests } = services;
  const noContent: (fn: (req: FastifyRequest) => Promise<void>) => RouteHandlerMethod =
    (fn) => async (req, reply) => {
      await fn(req);
      return reply.code(204).send();
    };

  return {
    listMembers: async (req) => memberships.list(admin(req)),
    getMember: async (req) => memberships.get(admin(req), params(req).personId),
    changeMemberRole: async (req) =>
      memberships.changeRole(
        admin(req),
        params(req).personId,
        (req.body as Body<'changeMemberRole'>).role,
      ),
    removeMember: noContent((req) => memberships.remove(admin(req), params(req).personId)),

    listInvitations: async (req) => gymInvitations.list(admin(req)),
    createInvitation: async (req, reply) => {
      const { email, role } = req.body as Body<'createInvitation'>;
      return reply.code(201).send(await gymInvitations.create(admin(req), email, role));
    },
    resendInvitation: async (req) => gymInvitations.resend(admin(req), params(req).invitationId),
    revokeInvitation: noContent((req) =>
      gymInvitations.revoke(admin(req), params(req).invitationId),
    ),

    getGymJoinLink: async (req) => joinLinks.status(admin(req)),
    createGymJoinLink: async (req, reply) =>
      reply.code(201).send(await joinLinks.create(admin(req))),
    disableGymJoinLink: noContent((req) => joinLinks.disable(admin(req))),

    listJoinRequests: async (req) => joinRequests.listPending(admin(req)),
    approveJoinRequest: noContent((req) => joinRequests.approve(admin(req), params(req).requestId)),
    rejectJoinRequest: noContent((req) => joinRequests.reject(admin(req), params(req).requestId)),
  };
}
