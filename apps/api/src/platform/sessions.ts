import type { PlatformDatabase } from './connection';

// Looking a session up by its token happens before anyone is known, so it needs the platform
// role. Everything else about sessions goes through the scoped repository.

export const findSessionByTokenHash = (platform: PlatformDatabase, tokenHash: Buffer) =>
  platform
    .selectFrom('sessions')
    .innerJoin('people', 'people.id', 'sessions.person_id')
    .select([
      'sessions.id',
      'sessions.person_id',
      'sessions.created_at',
      'sessions.last_seen_at',
      'people.is_orchestrator',
    ])
    .where('sessions.token_hash', '=', tokenHash)
    .executeTakeFirst();

export const touchSession = (platform: PlatformDatabase, id: string, now: Date) =>
  platform.updateTable('sessions').set({ last_seen_at: now }).where('id', '=', id).execute();

export const deleteSessionById = (platform: PlatformDatabase, id: string) =>
  platform.deleteFrom('sessions').where('id', '=', id).execute();
