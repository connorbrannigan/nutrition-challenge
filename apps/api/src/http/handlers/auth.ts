import type { RouteHandlerMethod } from 'fastify';

import { deleteSession } from '../../db/repositories/sessions';
import { withPersonScope } from '../../db/scope';
import type { AppDeps } from '../deps';
import type { Services } from '../services';
import { clearSessionCookie, setSessionCookie } from '../session-cookie';
import { type Body, callerOf } from './types';

export function authHandlers(deps: AppDeps, services: Services) {
  const signIn: RouteHandlerMethod = async (req, reply) => {
    const { email, password } = req.body as Body<'signIn'>;
    const { personId, token } = await services.signIn.signIn(email, password);
    setSessionCookie(reply, deps, token);
    return services.me.get(personId);
  };

  const signOut: RouteHandlerMethod = async (req, reply) => {
    const caller = callerOf(req);
    await withPersonScope(deps.db, caller.personId, (trx) => deleteSession(trx, caller.sessionId));
    clearSessionCookie(reply, deps);
    return reply.code(204).send();
  };

  const confirmEmail: RouteHandlerMethod = async (req, reply) => {
    await services.emailConfirmation.confirm((req.body as Body<'confirmEmail'>).token);
    return reply.code(204).send();
  };

  const requestPasswordReset: RouteHandlerMethod = async (req, reply) => {
    const result = await services.passwordReset.request(
      (req.body as Body<'requestPasswordReset'>).email,
    );
    // Same response either way (FR-022); log without the address (FR-032).
    if (result === 'email_failed') req.log.warn('password reset email could not be sent');
    return reply.code(202).send();
  };

  const resetPassword: RouteHandlerMethod = async (req, reply) => {
    const { token, newPassword } = req.body as Body<'resetPassword'>;
    await services.passwordReset.complete(token, newPassword);
    return reply.code(204).send();
  };

  return { signIn, signOut, confirmEmail, requestPasswordReset, resetPassword };
}
