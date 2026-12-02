import { createDatabase, type Database } from '../db/connection';

/**
 * The app_platform role bypasses row-level security. Only code in src/platform may use it
 * (enforced by ESLint); everything else goes through src/db/scope.ts.
 */
export type PlatformDatabase = Database & { readonly __platform: true };

export const createPlatformDatabase = (connectionString: string): PlatformDatabase =>
  createDatabase(connectionString) as PlatformDatabase;
