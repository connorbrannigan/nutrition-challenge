import { randomBytes } from 'node:crypto';

import type { FastifyInstance } from 'fastify';

import { hashPassword } from '../../src/auth/passwords.ts';
import type { Database } from '../../src/db/connection.ts';
import { createSuperAdmin } from '../../src/super-admins/store.ts';

export const PASSWORD = 'correct horse battery';

/** Adds a super-admin straight to the database, with a unique email. */
export async function addSuperAdmin(
  db: Database,
  overrides: { firstName?: string; lastName?: string; email?: string } = {},
): Promise<{ firstName: string; lastName: string; email: string }> {
  const account = {
    firstName: 'Ada',
    lastName: 'Lovelace',
    email: `ada-${randomBytes(4).toString('hex')}@example.com`,
    ...overrides,
  };
  const result = await createSuperAdmin(db, {
    ...account,
    passwordHash: await hashPassword(PASSWORD),
  });
  if (result !== 'created') throw new Error(`Could not add ${account.email}: ${result}`);
  return account;
}

/** A source address of its own, so tests don't share sign-in failure counts. */
export const newSource = (): string =>
  `10.${randomBytes(1)[0]}.${randomBytes(1)[0]}.${randomBytes(1)[0]}`;

export function signIn(
  app: FastifyInstance,
  email: string,
  password = PASSWORD,
  source = newSource(),
) {
  return app.inject({
    method: 'POST',
    url: '/api/v1/super-admin/session',
    headers: { 'x-forwarded-for': source },
    payload: { email, password },
  });
}

/** Signs in and returns the Cookie header for later requests. */
export async function sessionCookie(app: FastifyInstance, email: string): Promise<string> {
  const response = await signIn(app, email);
  if (response.statusCode !== 200) throw new Error(`Sign-in failed: ${response.statusCode}`);
  const setCookie = String(response.headers['set-cookie']);
  return setCookie.split(';')[0] ?? '';
}
