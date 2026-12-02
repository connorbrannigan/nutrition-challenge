import type { Migration } from 'kysely/migration';

import * as m0001 from './0001_core';
import * as m0002 from './0002_rls';

// Listed statically (not read from disk) so the same list works under tsx, Jest and the build.
export const migrations: Record<string, Migration> = {
  '0001_core': m0001,
  '0002_rls': m0002,
};
