import { randomBytes } from 'node:crypto';

import pg from 'pg';

import { loadApiConfig, loadMigrationConfig } from '../../src/config.ts';
import { connect } from '../../src/db/connection.ts';
import { migrateToLatest } from '../../src/db/migrate.ts';
import { migrations } from '../../src/db/migrations.ts';

const TEST_DATABASE = /^nutrition_test_[0-9a-f]{12}$/;

/** Runs SQL as the admin role, connected to the development database (research R8). */
async function asAdmin<T>(work: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client(loadMigrationConfig(process.env).databaseAdminUrl);
  await client.connect();
  try {
    return await work(client);
  } finally {
    await client.end();
  }
}

function withDatabase(url: string, database: string): string {
  const result = new URL(url);
  result.pathname = `/${database}`;
  return result.toString();
}

export interface TestDatabase {
  /** The same restricted role as the running API. */
  url: string;
  adminUrl: string;
  /** Ends every open connection, as a PostgreSQL restart would. */
  cutConnections(): Promise<void>;
  drop(): Promise<void>;
}

/** Creates an empty database for one test file. Call drop() in afterAll. */
export async function createTestDatabase(): Promise<TestDatabase> {
  const name = `nutrition_test_${randomBytes(6).toString('hex')}`;
  await asAdmin((client) => client.query(`CREATE DATABASE ${name}`));
  return {
    url: withDatabase(loadApiConfig(process.env).databaseUrl, name),
    adminUrl: withDatabase(loadMigrationConfig(process.env).databaseAdminUrl, name),
    cutConnections: () =>
      asAdmin(async (client) => {
        await client.query(
          'SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1',
          [name],
        );
      }),
    drop: () =>
      asAdmin(async (client) => {
        await client.query(`DROP DATABASE ${name} WITH (FORCE)`);
      }),
  };
}

/** Removes databases left behind by an interrupted run. Never matches the development database. */
export async function dropLeftoverTestDatabases(): Promise<void> {
  await asAdmin(async (client) => {
    const { rows } = await client.query<{ datname: string }>('SELECT datname FROM pg_database');
    for (const { datname } of rows.filter((row) => TEST_DATABASE.test(row.datname))) {
      await client.query(`DROP DATABASE ${datname} WITH (FORCE)`);
    }
  });
}

/** Applies every migration to a test database, as the admin role. */
export async function migrateDatabase(database: TestDatabase): Promise<void> {
  const admin = connect(database.adminUrl);
  try {
    await migrateToLatest(admin, migrations);
  } finally {
    await admin.destroy();
  }
}
