import type { Scoped } from '../scope';

/** The signed-in person's own profile row (withPersonScope). */
export const getOwnPerson = (trx: Scoped, personId: string) =>
  trx
    .selectFrom('people')
    .select(['email', 'first_name', 'last_name', 'is_orchestrator', 'last_gym_id'])
    .where('id', '=', personId)
    .executeTakeFirstOrThrow();

/** The person's own last-used gym (data-model.md people.last_gym_id). */
export const setOwnLastGym = (trx: Scoped, personId: string, gymId: string) =>
  trx.updateTable('people').set({ last_gym_id: gymId }).where('id', '=', personId).execute();

/** Updates the person's own names and returns the profile (FR-027, FR-029). */
export const updateOwnNames = (
  trx: Scoped,
  personId: string,
  names: { firstName?: string; lastName?: string },
  now: Date,
) =>
  trx
    .updateTable('people')
    .set({
      ...(names.firstName !== undefined && { first_name: names.firstName }),
      ...(names.lastName !== undefined && { last_name: names.lastName }),
      updated_at: now,
    })
    .where('id', '=', personId)
    .returning(['first_name as firstName', 'last_name as lastName', 'email'])
    .executeTakeFirstOrThrow();

export const setOwnPasswordHash = (trx: Scoped, personId: string, hash: string, now: Date) =>
  trx
    .updateTable('people')
    .set({ password_hash: hash, updated_at: now })
    .where('id', '=', personId)
    .execute();
