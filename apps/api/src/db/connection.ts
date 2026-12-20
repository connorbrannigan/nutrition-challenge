import { setTimeout } from 'node:timers/promises';

import { Kysely, PostgresDialect, sql } from 'kysely';
import pg from 'pg';

// No tables yet; the first migration adds their types here.
export type Schema = Record<never, never>;
export type Database = Kysely<Schema>;

const TIMEOUT_MS = 2000;

export function connect(url: string): Database {
  const pool = new pg.Pool({ connectionString: url, connectionTimeoutMillis: TIMEOUT_MS });
  // Without a listener, losing an idle connection would crash the process. The pool replaces it.
  pool.on('error', () => undefined);
  return new Kysely<Schema>({ dialect: new PostgresDialect({ pool }) });
}

export async function isReachable(db: Database): Promise<boolean> {
  const query = sql`SELECT 1`.execute(db).then(
    () => true,
    () => false,
  );
  return Promise.race([query, setTimeout(TIMEOUT_MS, false, { ref: false })]);
}
