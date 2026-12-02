import type { Scoped } from '../scope';

// Sessions of the person in scope (withPersonScope). Token lookup: src/platform/sessions.ts.

export const createSession = (trx: Scoped, personId: string, tokenHash: Buffer, now: Date) =>
  trx
    .insertInto('sessions')
    .values({ person_id: personId, token_hash: tokenHash, created_at: now, last_seen_at: now })
    .returning('id')
    .executeTakeFirstOrThrow();

export const deleteSession = (trx: Scoped, id: string) =>
  trx.deleteFrom('sessions').where('id', '=', id).execute();

export const deleteAllSessions = (trx: Scoped, personId: string) =>
  trx.deleteFrom('sessions').where('person_id', '=', personId).execute();

/** Ends every session except the current one (password change, FR-024). */
export const deleteOtherSessions = (trx: Scoped, personId: string, keepId: string) =>
  trx.deleteFrom('sessions').where('person_id', '=', personId).where('id', '!=', keepId).execute();
