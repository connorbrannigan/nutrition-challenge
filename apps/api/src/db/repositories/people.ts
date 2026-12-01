import type { Scoped } from '../scope';

/** The signed-in person's own profile row (withPersonScope). */
export const getOwnPerson = (trx: Scoped, personId: string) =>
  trx
    .selectFrom('people')
    .select(['email', 'first_name', 'last_name', 'is_orchestrator', 'last_gym_id'])
    .where('id', '=', personId)
    .executeTakeFirstOrThrow();
