import { randomBytes } from 'node:crypto';

import { sql } from 'kysely';

import { createDatabase, type Database } from '../../src/db/connection';
import { createPlatformDatabase, type PlatformDatabase } from '../../src/platform/connection';

export const TEMPLATE_DB = 'nutrition_test_template';

const required = (name: string): string => {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set (copy .env.example to .env)`);
  return value;
};

/** The same connection string pointing at another database. */
export function withDatabase(url: string, database: string): string {
  const u = new URL(url);
  u.pathname = `/${database}`;
  return u.toString();
}

export interface TestDatabase {
  /** app_user: row-level security applies, exactly as in production. */
  db: Database;
  /** app_platform: bypasses row-level security. */
  platform: PlatformDatabase;
  destroy(): Promise<void>;
}

/**
 * A fresh database for one test file, copied from the migrated template that
 * global-setup.ts builds once per run. Call destroy() in afterAll.
 */
export async function createTestDatabase(): Promise<TestDatabase> {
  const adminUrl = required('DATABASE_ADMIN_URL');
  const name = `nutrition_test_${randomBytes(6).toString('hex')}`;
  const admin = createDatabase(adminUrl);
  await sql`CREATE DATABASE ${sql.id(name)} TEMPLATE ${sql.id(TEMPLATE_DB)}`.execute(admin);

  const db = createDatabase(withDatabase(required('DATABASE_URL'), name));
  const platform = createPlatformDatabase(withDatabase(required('DATABASE_PLATFORM_URL'), name));

  return {
    db,
    platform,
    async destroy() {
      await db.destroy();
      await platform.destroy();
      await sql`DROP DATABASE IF EXISTS ${sql.id(name)} WITH (FORCE)`.execute(admin);
      await admin.destroy();
    },
  };
}
