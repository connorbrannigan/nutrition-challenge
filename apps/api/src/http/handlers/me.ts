import type { FastifyRequest, RouteHandlerMethod } from 'fastify';

import type { AppDeps } from '../deps';
import type { Services } from '../services';
import { clearSessionCookie } from '../session-cookie';
import { type Body, callerOf } from './types';

const params = (req: FastifyRequest) => req.params as { gymId: string; invitationId: string };

export function meHandlers(deps: AppDeps, services: Services) {
  const getMe: RouteHandlerMethod = async (req) => services.me.get(callerOf(req).personId);

  const setCurrentGym: RouteHandlerMethod = async (req, reply) => {
    const { gymId } = req.body as Body<'setCurrentGym'>;
    await services.me.setCurrentGym(callerOf(req).personId, gymId);
    return reply.code(204).send();
  };

  const updateProfile: RouteHandlerMethod = async (req) =>
    services.profile.updateNames(callerOf(req).personId, req.body as Body<'updateProfile'>);

  const requestEmailChange: RouteHandlerMethod = async (req, reply) => {
    const { newEmail, currentPassword } = req.body as Body<'requestEmailChange'>;
    await services.profile.requestEmailChange(callerOf(req).personId, newEmail, currentPassword);
    return reply.code(202).send();
  };

  const changePassword: RouteHandlerMethod = async (req, reply) => {
    const { currentPassword, newPassword } = req.body as Body<'changePassword'>;
    const { personId, sessionId } = callerOf(req);
    await services.profile.changePassword(personId, sessionId, currentPassword, newPassword);
    return reply.code(204).send();
  };

  /** FR-033: sessions go with the account; the cookie is cleared too. */
  const deleteAccount: RouteHandlerMethod = async (req, reply) => {
    const { password } = req.body as Body<'deleteAccount'>;
    await services.accountDeletion.delete(callerOf(req).personId, password);
    clearSessionCookie(reply, deps);
    return reply.code(204).send();
  };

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

  return {
    getMe,
    setCurrentGym,
    updateProfile,
    requestEmailChange,
    changePassword,
    deleteAccount,
    leaveGym,
    acceptInvitationInApp,
    declineInvitationInApp,
  };
}
