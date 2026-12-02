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
