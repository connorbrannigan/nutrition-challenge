import { sql, type Transaction } from 'kysely';

import { NotFoundError } from '../domain/errors';
import type { Database } from './connection';
import type { DB, GymRole } from './types';

// The one tenant-scoping layer (research R7, constitution Principle III). All app_user access
// to data runs inside one of these transactions, so row-level security always has the
// settings it needs. Repositories receive the transaction, never the pool.

export type Scoped = Transaction<DB>;

const setScope = (trx: Scoped, personId: string, gymId = '') =>
  sql`SELECT set_config('app.person_id', ${personId}, true),
             set_config('app.gym_id', ${gymId}, true)`.execute(trx);

/** The signed-in person's own data (profile, sessions, their memberships across gyms). */
export function withPersonScope<T>(
  db: Database,
  personId: string,
  fn: (trx: Scoped) => Promise<T>,
): Promise<T> {
  return db.transaction().execute(async (trx) => {
    await setScope(trx, personId);
    return fn(trx);
  });
}

/**
 * One gym's data. Checks on every call that the person is a member of an active gym, with the
 * required role (FR-005, FR-021); otherwise NotFoundError, so a gym the caller cannot access
 * looks the same as one that does not exist (FR-002).
 */
export function withGymScope<T>(
  db: Database,
  scope: { gymId: string; personId: string; requiredRole?: 'admin' },
  fn: (trx: Scoped, role: GymRole) => Promise<T>,
): Promise<T> {
  return db.transaction().execute(async (trx) => {
    await setScope(trx, scope.personId, scope.gymId);
    const membership = await trx
      .selectFrom('memberships')
      .innerJoin('gyms', 'gyms.id', 'memberships.gym_id')
      .select('memberships.role')
      .where('memberships.gym_id', '=', scope.gymId)
      .where('memberships.person_id', '=', scope.personId)
      .where('gyms.status', '=', 'active')
      .executeTakeFirst();
    if (!membership || (scope.requiredRole === 'admin' && membership.role !== 'admin')) {
      throw new NotFoundError();
    }
    return fn(trx, membership.role);
  });
}
