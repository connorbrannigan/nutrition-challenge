import type { Migration } from 'kysely/migration';

import * as superAdminsAndGyms from './migrations/0001_super_admins_and_gyms.ts';

/** Every schema change, applied in name order. Never edit one once released. */
export const migrations: Record<string, Migration> = {
  '0001_super_admins_and_gyms': superAdminsAndGyms,
};
