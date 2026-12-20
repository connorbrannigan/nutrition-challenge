import { sql } from 'kysely';
import type { Migration } from 'kysely/migration';

import { connect, type Database } from '../../src/db/connection.ts';
import { migrateToLatest } from '../../src/db/migrate.ts';
import { runCli } from '../support/cli.ts';
import { createTestDatabase, type TestDatabase } from '../support/db.ts';

const creates = (table: string): Migration => ({
  up: (db) => db.schema.createTable(table).addColumn('id', 'integer').execute(),
});
const broken: Migration = {
  up: async (db) => {
    await sql`THIS IS NOT SQL`.execute(db);
  },
};

describe('database migrations (FR-004)', () => {
  let database: TestDatabase;
  let db: Database;

  beforeEach(async () => {
    database = await createTestDatabase();
    db = connect(database.adminUrl);
  });
  afterEach(async () => {
    await db.destroy();
    await database.drop();
  });

  const tableExists = async (name: string): Promise<boolean> => {
    const tables = await db.introspection.getTables();
    return tables.some((table) => table.name === name);
  };

  it('succeeds when there are no migrations yet', async () => {
    await expect(migrateToLatest(db, {})).resolves.toBeUndefined();
  });

  it('applies pending migrations and is safe to run again', async () => {
    await migrateToLatest(db, { '0001': creates('first') });
    await migrateToLatest(db, { '0001': creates('first') });
    await migrateToLatest(db, { '0001': creates('first'), '0002': creates('second') });
    expect(await tableExists('first')).toBe(true);
    expect(await tableExists('second')).toBe(true);
  });

  it('undoes the whole run when one migration fails, and reports it', async () => {
    await expect(migrateToLatest(db, { '0001': creates('first'), '0002': broken })).rejects.toThrow(
      'Migration 0002 failed',
    );
    expect(await tableExists('first')).toBe(false);
  });

  it('has a command that reports success', async () => {
    const result = await runCli('migrate.ts', [], { DATABASE_ADMIN_URL: database.adminUrl });
    expect(result).toEqual({ code: 0, output: 'Migrations are up to date.\n' });
  });

  it('has a command that fails without showing the password', async () => {
    const result = await runCli('migrate.ts', [], {
      DATABASE_ADMIN_URL: 'postgres://postgres:top-secret@127.0.0.1:1/nutrition',
    });
    expect(result.code).toBe(1);
    expect(result.output).toContain('ECONNREFUSED');
    expect(result.output).not.toContain('top-secret');
  });
});
