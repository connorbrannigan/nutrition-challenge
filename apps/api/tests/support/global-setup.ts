import { sql } from 'kysely';

import { createDatabase } from '../../src/db/connection';
import { migrateToLatest } from '../../src/db/migrate';
import { TEMPLATE_DB, withDatabase } from './db';

/** Builds the migrated template database that every test file copies (see db.ts). */
export default async function globalSetup(): Promise<void> {
  const adminUrl = process.env.DATABASE_ADMIN_URL;
  if (!adminUrl) throw new Error('DATABASE_ADMIN_URL is not set (copy .env.example to .env)');

  const admin = createDatabase(adminUrl);
  try {
    await sql`DROP DATABASE IF EXISTS ${sql.id(TEMPLATE_DB)} WITH (FORCE)`.execute(admin);
    await sql`CREATE DATABASE ${sql.id(TEMPLATE_DB)}`.execute(admin);
  } finally {
    await admin.destroy();
  }

  const template = createDatabase(withDatabase(adminUrl, TEMPLATE_DB));
  try {
    await migrateToLatest(template);
  } finally {
    await template.destroy();
  }
}
