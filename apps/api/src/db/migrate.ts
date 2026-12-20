import { type Migration, Migrator } from 'kysely/migration';

import type { Database } from './connection.ts';

/** Applies pending migrations in one transaction, so a failure leaves the database unchanged. */
export async function migrateToLatest(
  db: Database,
  migrations: Record<string, Migration>,
): Promise<void> {
  const migrator = new Migrator({ db, provider: { getMigrations: async () => migrations } });
  const { error, results } = await migrator.migrateToLatest();
  if (!error) return;
  const failed = results?.find((result) => result.status === 'Error');
  if (!failed) throw error;
  const reason = error instanceof Error ? error.message : String(error);
  throw new Error(`Migration ${failed.migrationName} failed: ${reason}`, { cause: error });
}
