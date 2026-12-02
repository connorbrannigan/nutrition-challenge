import type { FastifyRequest } from 'fastify';

import { UnauthenticatedError } from '../domain/errors';
import { deleteSessionById, findSessionByTokenHash, touchSession } from '../platform/sessions';
import { hashToken } from '../security/tokens';
import type { AppDeps } from './deps';

export const SESSION_COOKIE = 'session';

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
export const SESSION_MAX_AGE_MS = 30 * DAY; // FR-018 absolute limit
export const SESSION_IDLE_MS = 7 * DAY; // FR-018 idle limit
const TOUCH_INTERVAL_MS = MINUTE;

/**
 * Security handlers for the contract's securitySchemes (research R9). fastify-openapi-glue
 * calls them for each operation's security requirement; throwing means "not this scheme".
 */
export function createSecurityHandlers(deps: AppDeps) {
  async function authenticate(req: FastifyRequest, token: string | undefined): Promise<void> {
    if (!token) throw new UnauthenticatedError();
    const session = await findSessionByTokenHash(deps.platform, hashToken(token));
    if (!session) throw new UnauthenticatedError();

    const now = deps.now().getTime();
    const expired =
      now - session.created_at.getTime() >= SESSION_MAX_AGE_MS ||
      now - session.last_seen_at.getTime() >= SESSION_IDLE_MS;
    if (expired) {
      await deleteSessionById(deps.platform, session.id);
      throw new UnauthenticatedError();
    }
    if (now - session.last_seen_at.getTime() >= TOUCH_INTERVAL_MS) {
      await touchSession(deps.platform, session.id, deps.now());
    }
    req.caller = {
      personId: session.person_id,
      sessionId: session.id,
      isOrchestrator: session.is_orchestrator,
    };
  }

  return {
    sessionCookie: (req: FastifyRequest) => authenticate(req, req.cookies[SESSION_COOKIE]),
    bearerToken: (req: FastifyRequest) => {
      const [scheme, token] = (req.headers.authorization ?? '').split(' ');
      return authenticate(req, scheme?.toLowerCase() === 'bearer' ? token : undefined);
    },
  };
}
