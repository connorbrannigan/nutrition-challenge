import { createHash, randomBytes } from 'node:crypto';

import type { Database } from '../db/connection.ts';
import type { SuperAdmin } from '../super-admins/store.ts';

// Server-side sessions (data-model.md SuperAdminSession, research.md R2). The browser holds the
// token; the database holds only its hash, so a copy of the table opens no sessions.

export const SESSION_HOURS = 12;

const hashOf = (token: string): Buffer => createHash('sha256').update(token).digest();

export async function startSession(
  db: Database,
  superAdminId: string,
  now: Date,
): Promise<{ token: string }> {
  const token = randomBytes(32).toString('base64url');
  await db
    .insertInto('super_admin_sessions')
    .values({
      token_hash: hashOf(token),
      super_admin_id: superAdminId,
      expires_at: new Date(now.getTime() + SESSION_HOURS * 3_600_000),
    })
    .execute();
  return { token };
}

/** The signed-in super-admin, or undefined if the token is unknown or expired. */
export function findSessionSuperAdmin(
  db: Database,
  token: string,
  now: Date,
): Promise<SuperAdmin | undefined> {
  return db
    .selectFrom('super_admin_sessions as s')
    .innerJoin('super_admins as a', 'a.id', 's.super_admin_id')
    .select(['a.id', 'a.first_name as firstName', 'a.last_name as lastName', 'a.email'])
    .where('s.token_hash', '=', hashOf(token))
    .where('s.expires_at', '>', now)
    .executeTakeFirst();
}

export async function endSession(db: Database, token: string): Promise<void> {
  await db.deleteFrom('super_admin_sessions').where('token_hash', '=', hashOf(token)).execute();
}

/** Ends every session of this super-admin except the one making the request (FR-024). */
export async function endOtherSessions(
  db: Database,
  superAdminId: string,
  keepToken: string,
): Promise<void> {
  await db
    .deleteFrom('super_admin_sessions')
    .where('super_admin_id', '=', superAdminId)
    .where('token_hash', '!=', hashOf(keepToken))
    .execute();
}

export async function deleteExpiredSessions(db: Database, now: Date): Promise<void> {
  await db.deleteFrom('super_admin_sessions').where('expires_at', '<=', now).execute();
}
