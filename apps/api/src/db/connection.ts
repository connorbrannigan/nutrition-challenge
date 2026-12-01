import { Kysely, PostgresDialect } from 'kysely';
import { Pool } from 'pg';

import type { DB } from './types';

export type Database = Kysely<DB>;

/** A connection pool for one database role (app_user, or the admin role for migrations). */
export function createDatabase(connectionString: string): Database {
  const pool = new Pool({ connectionString });
  // An idle connection closed by the server (database restart, dropped test database) emits
  // 'error' on the pool; unhandled, that crashes the process. pg has already discarded the
  // connection and the next query opens a new one, so there is nothing else to do.
  pool.on('error', () => {});
  return new Kysely<DB>({ dialect: new PostgresDialect({ pool }) });
}
