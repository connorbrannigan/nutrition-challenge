import type { FastifyRequest, RouteHandlerMethod } from 'fastify';

import type { AppDeps } from '../deps';
import type { Services } from '../services';
import { setSessionCookie } from '../session-cookie';
import type { Body } from './types';

const tokenOf = (req: FastifyRequest) => (req.params as { token: string }).token;

type AcceptBody = Body<'acceptInvitation'>;
type NewPersonBody = Extract<AcceptBody, { password: string }>;
const isNewPerson = (body: AcceptBody): body is NewPersonBody => 'password' in body;

export function invitationHandlers(deps: AppDeps, services: Services) {
  const getInvitation: RouteHandlerMethod = async (req) =>
    services.invitations.preview(tokenOf(req));

  /** New person: body has names and a password. Existing account: empty body, signed in. */
  const acceptInvitation: RouteHandlerMethod = async (req, reply) => {
    const body = req.body as AcceptBody;
    if (isNewPerson(body)) {
      const { personId, token } = await services.invitations.acceptAsNewPerson(tokenOf(req), body);
      setSessionCookie(reply, deps, token);
      return services.me.get(personId);
    }
    const personId = req.caller?.personId ?? null;
    await services.invitations.acceptAsSignedInPerson(tokenOf(req), personId);
    return services.me.get(personId as string);
  };

  const declineInvitation: RouteHandlerMethod = async (req, reply) => {
    await services.invitations.decline(tokenOf(req));
    return reply.code(204).send();
  };

  return { getInvitation, acceptInvitation, declineInvitation };
}
