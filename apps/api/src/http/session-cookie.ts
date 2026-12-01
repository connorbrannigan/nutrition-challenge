import type { FastifyReply } from 'fastify';

import { SESSION_COOKIE, SESSION_MAX_AGE_MS } from './auth';
import type { AppDeps } from './deps';

// research R9: HttpOnly so scripts cannot read it, SameSite=Lax against CSRF.
const options = (deps: AppDeps) => ({
  httpOnly: true,
  secure: deps.config.cookieSecure,
  sameSite: 'lax' as const,
  path: '/',
});

export const setSessionCookie = (reply: FastifyReply, deps: AppDeps, token: string) =>
  reply.setCookie(SESSION_COOKIE, token, {
    ...options(deps),
    maxAge: Math.floor(SESSION_MAX_AGE_MS / 1000),
  });

export const clearSessionCookie = (reply: FastifyReply, deps: AppDeps) =>
  reply.clearCookie(SESSION_COOKIE, options(deps));
