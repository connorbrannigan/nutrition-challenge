import { Migrator } from 'kysely/migration';

import { createDatabase, type Database } from './connection';
import { migrations } from './migrations';

/** Runs all pending migrations. Must connect as the admin role (DATABASE_ADMIN_URL). */
export async function migrateToLatest(db: Database): Promise<void> {
  const migrator = new Migrator({ db, provider: { getMigrations: async () => migrations } });
  const { error, results } = await migrator.migrateToLatest();
  for (const r of results ?? []) {
    if (r.status === 'Error') console.error(`Migration ${r.migrationName} failed`);
  }
  if (error) throw error;
}

if (require.main === module) {
  const url = process.env.DATABASE_ADMIN_URL;
  if (!url) throw new Error('DATABASE_ADMIN_URL is not set');
  const db = createDatabase(url);
  migrateToLatest(db)
    .then(() => console.log('Migrations are up to date.'))
    .finally(() => db.destroy())
    .catch((err: unknown) => {
      console.error(err);
      process.exitCode = 1;
    });
}
