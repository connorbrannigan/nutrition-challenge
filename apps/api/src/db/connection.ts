import { setTimeout } from 'node:timers/promises';

import { type ColumnType, type Generated, Kysely, PostgresDialect, sql } from 'kysely';
import pg from 'pg';

/** Set by the database when a row is added; read as a Date. */
type CreatedAt = ColumnType<Date, never, never>;
export type GymState = 'active' | 'removed';

// The tables from specs/002-super-admin/data-model.md.
export interface Schema {
  super_admins: {
    id: Generated<string>;
    first_name: string;
    last_name: string;
    email: string;
    password_hash: string;
    created_at: CreatedAt;
  };
  super_admin_sessions: {
    token_hash: Buffer;
    super_admin_id: string;
    created_at: CreatedAt;
    expires_at: Date;
  };
  sign_in_failures: {
    key_hash: Buffer;
    failed_at: ColumnType<Date, Date | undefined, never>;
  };
  gyms: {
    id: Generated<string>;
    name: string;
    created_at: ColumnType<Date, Date | undefined, never>;
    removed_at: Date | null;
  };
  gym_state_changes: {
    id: ColumnType<string, never, never>;
    gym_id: string;
    changed_by: string;
    old_state: GymState | null;
    new_state: GymState;
    changed_at: ColumnType<Date, Date | undefined, never>;
  };
}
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
