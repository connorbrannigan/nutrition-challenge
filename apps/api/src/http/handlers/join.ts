import type { FastifyRequest, RouteHandlerMethod } from 'fastify';

import type { Services } from '../services';
import { type Body, callerOf } from './types';

const tokenOf = (req: FastifyRequest) => (req.params as { token: string }).token;

/** Opening a gym's join link (FR-035 to FR-038). Rate limits come from the contract (FR-043). */
export function joinHandlers(services: Services) {
  const getJoinLink: RouteHandlerMethod = async (req) => services.joinLinks.preview(tokenOf(req));

  const signUpWithJoinLink: RouteHandlerMethod = async (req, reply) => {
    const result = await services.joinRequests.signUp(
      tokenOf(req),
      req.body as Body<'signUpWithJoinLink'>,
    );
    // Same response either way (research R11); log without the address (FR-032).
    if (result === 'email_failed') req.log.warn('join-link sign-up email could not be sent');
    return reply.code(202).send();
  };

  const requestToJoin: RouteHandlerMethod = async (req, reply) =>
    reply.code(201).send(await services.joinRequests.request(tokenOf(req), callerOf(req).personId));

  return { getJoinLink, signUpWithJoinLink, requestToJoin };
}
