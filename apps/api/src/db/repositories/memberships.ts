import type { Scoped } from '../scope';

/** The person's active gyms with their role in each, by gym name (withPersonScope). */
export const listOwnActiveGyms = (trx: Scoped, personId: string) =>
  trx
    .selectFrom('memberships')
    .innerJoin('gyms', 'gyms.id', 'memberships.gym_id')
    .select(['gyms.id as gymId', 'gyms.name', 'memberships.role'])
    .where('memberships.person_id', '=', personId)
    .where('gyms.status', '=', 'active')
    .orderBy('gyms.name')
    .execute();
