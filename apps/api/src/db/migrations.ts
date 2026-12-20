import type { Migration } from 'kysely/migration';

/** Every schema change, applied in name order, e.g. '0001_create_gyms'. Never edit one once released. */
export const migrations: Record<string, Migration> = {};
