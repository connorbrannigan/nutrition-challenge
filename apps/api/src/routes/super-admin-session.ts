import type { SuperAdmin as SuperAdminBody } from '@nc/contracts';
import { parseCookie, stringifySetCookie } from 'cookie';
import type { FastifyInstance, FastifyRequest } from 'fastify';

import { SESSION_HOURS, endSession, findSessionSuperAdmin } from '../auth/sessions.ts';
import { signIn } from '../auth/sign-in.ts';
import type { Database } from '../db/connection.ts';
import { parseSignIn } from '../domain/accounts.ts';
import { DomainError } from '../domain/errors.ts';
import type { SuperAdmin } from '../super-admins/store.ts';

// Sign in, who am I, sign out (FR-008 to FR-012; research.md R2, R3).

export const SESSION_COOKIE = '__Host-nc_super_admin';

const cookieAttributes = {
  httpOnly: true,
  secure: true,
  sameSite: 'strict',
  path: '/',
} as const;

export const tokenOf = (request: FastifyRequest): string | undefined =>
  parseCookie(request.headers.cookie ?? '')[SESSION_COOKIE];

const body = ({ firstName, lastName, email }: SuperAdmin): SuperAdminBody => ({
  firstName,
  lastName,
  email,
});

/** The signed-in super-admin, for every super-admin operation (FR-012). */
export async function requireSuperAdmin(
  db: Database,
  request: FastifyRequest,
): Promise<SuperAdmin> {
  const token = tokenOf(request);
  const superAdmin = token ? await findSessionSuperAdmin(db, token, new Date()) : undefined;
  if (!superAdmin) throw new DomainError('not_signed_in', 'Sign in to continue.');
  return superAdmin;
}

export function superAdminSessionRoutes(app: FastifyInstance, db: Database): void {
  const url = '/api/v1/super-admin/session';

  app.post(url, async (request, reply) => {
    const { superAdmin, token } = await signIn(db, parseSignIn(request.body), request.ip);
    reply.header(
      'set-cookie',
      stringifySetCookie({
        name: SESSION_COOKIE,
        value: token,
        maxAge: SESSION_HOURS * 3600,
        ...cookieAttributes,
      }),
    );
    return body(superAdmin);
  });

  app.get(url, async (request) => body(await requireSuperAdmin(db, request)));

  app.delete(url, async (request, reply) => {
    const token = tokenOf(request);
    if (token) await endSession(db, token);
    reply.header(
      'set-cookie',
      stringifySetCookie({ name: SESSION_COOKIE, value: '', maxAge: 0, ...cookieAttributes }),
    );
    return reply.code(204).send();
  });
}
