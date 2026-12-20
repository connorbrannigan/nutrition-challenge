import { loadMigrationConfig } from '../config.ts';
import { connect } from '../db/connection.ts';
import { migrateToLatest } from '../db/migrate.ts';
import { migrations } from '../db/migrations.ts';
import { run } from './run.ts';

await run(async () => {
  const db = connect(loadMigrationConfig(process.env).databaseAdminUrl);
  try {
    await migrateToLatest(db, migrations);
  } finally {
    await db.destroy();
  }
  return 'Migrations are up to date.';
});
