import type { Database } from '../db/connection.ts';
import type { SignInDetails } from '../domain/accounts.ts';
import { DomainError } from '../domain/errors.ts';
import { findForSignIn, type SuperAdmin } from '../super-admins/store.ts';
import { hashPassword, verifyPassword } from './passwords.ts';
import { deleteExpiredSessions, startSession } from './sessions.ts';
import {
  assertNotThrottled,
  clearEmailFailures,
  keysFor,
  recordFailure,
} from './throttle-store.ts';

// An unknown email is checked against this, so it costs the same as a wrong password (R5).
let dummyHash: Promise<string> | undefined;
const dummy = () => (dummyHash ??= hashPassword('no account has this password'));

/**
 * Signs a super-admin in (FR-008 to FR-010). Throttling is checked before the password, so a
 * blocked email stays blocked even with the right password.
 */
export async function signIn(
  db: Database,
  { email, password }: SignInDetails,
  source: string,
  now = new Date(),
): Promise<{ superAdmin: SuperAdmin; token: string }> {
  const keys = keysFor(email, source);
  await assertNotThrottled(db, keys, now);

  const account = await findForSignIn(db, email);
  const matches = await verifyPassword(password, account?.passwordHash ?? (await dummy()));
  if (!account || !matches) {
    await recordFailure(db, keys, now);
    throw new DomainError('sign_in_failed', "That email and password don't match an account.");
  }

  await clearEmailFailures(db, keys);
  await deleteExpiredSessions(db, now);
  const { id, firstName, lastName } = account;
  const { token } = await startSession(db, id, now);
  return { superAdmin: { id, firstName, lastName, email: account.email }, token };
}
