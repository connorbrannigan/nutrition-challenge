import type { AuthAttemptKind } from '../db/types';
import type { PlatformDatabase } from './connection';

// Per-account counters for sign-in lockout (FR-017) and reset requests (FR-025)
// (data-model.md auth_attempts.kind, auth_attempts.email). Written before anyone is signed in,
// so platform-only; app_user has no access to this table.

export const recordAttempt = (
  platform: PlatformDatabase,
  kind: AuthAttemptKind,
  email: string,
  at: Date,
) => platform.insertInto('auth_attempts').values({ kind, email, created_at: at }).execute();

/** Attempt times after `since`, oldest first. */
export async function attemptsSince(
  platform: PlatformDatabase,
  kind: AuthAttemptKind,
  email: string,
  since: Date,
): Promise<Date[]> {
  const rows = await platform
    .selectFrom('auth_attempts')
    .select('created_at')
    .where('kind', '=', kind)
    .where('email', '=', email)
    .where('created_at', '>', since)
    .orderBy('created_at')
    .execute();
  return rows.map((r) => r.created_at);
}

/** Deletes attempts older than `before` (hourly cleanup). */
export const purgeAttempts = (platform: PlatformDatabase, before: Date) =>
  platform.deleteFrom('auth_attempts').where('created_at', '<', before).execute();
