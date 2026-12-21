import type { Database } from '../db/connection.ts';
import { invalid, type PasswordChange } from '../domain/accounts.ts';
import { findPasswordHash, setPasswordById, type SuperAdmin } from '../super-admins/store.ts';
import { hashPassword, verifyPassword } from './passwords.ts';
import { endOtherSessions } from './sessions.ts';
import {
  assertNotThrottled,
  clearEmailFailures,
  keysFor,
  recordFailure,
} from './throttle-store.ts';

/**
 * Changes a signed-in super-admin's password (FR-024). The current password is checked through
 * the sign-in throttle, so this can't be used to guess faster than sign-in allows (R15).
 */
export async function changePassword(
  db: Database,
  superAdmin: SuperAdmin,
  { currentPassword, newPassword }: PasswordChange,
  session: { token: string; source: string },
  now = new Date(),
): Promise<void> {
  const keys = keysFor(superAdmin.email, session.source);
  await assertNotThrottled(db, keys, now);

  const stored = await findPasswordHash(db, superAdmin.id);
  if (stored === undefined || !(await verifyPassword(currentPassword, stored))) {
    await recordFailure(db, keys, now);
    throw invalid({ currentPassword: "That isn't your current password." });
  }
  await clearEmailFailures(db, keys);

  const passwordHash = await hashPassword(newPassword);
  await db.transaction().execute(async (trx) => {
    await setPasswordById(trx, superAdmin.id, passwordHash);
    await endOtherSessions(trx, superAdmin.id, session.token);
  });
}
