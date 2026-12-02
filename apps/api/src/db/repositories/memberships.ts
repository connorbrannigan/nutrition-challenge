import type { Scoped } from '../scope';
import type { GymRole } from '../types';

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

// ---------------------------------------------------------------- one gym (withGymScope)

const memberColumns = [
  'people.id as personId',
  'people.first_name as firstName',
  'people.last_name as lastName',
  'people.email',
  'memberships.role',
  'memberships.created_at as joinedAt',
] as const;

const membersOf = (trx: Scoped, gymId: string) =>
  trx
    .selectFrom('memberships')
    .innerJoin('people', 'people.id', 'memberships.person_id')
    .select(memberColumns)
    .where('memberships.gym_id', '=', gymId);

/** Members with their profile (data-model.md memberships.role), by name. */
export const listMembers = (trx: Scoped, gymId: string) =>
  membersOf(trx, gymId).orderBy('people.first_name').orderBy('people.last_name').execute();

export const getMember = (trx: Scoped, gymId: string, personId: string) =>
  membersOf(trx, gymId).where('people.id', '=', personId).executeTakeFirst();

/** Admin ids, locked to the end of the transaction so concurrent demotions cannot race. */
export const lockAdminIds = async (trx: Scoped, gymId: string) =>
  (
    await trx
      .selectFrom('memberships')
      .select('person_id')
      .where('gym_id', '=', gymId)
      .where('role', '=', 'admin')
      .forUpdate()
      .execute()
  ).map((r) => r.person_id);

export const setMemberRole = (
  trx: Scoped,
  gymId: string,
  personId: string,
  role: GymRole,
  now: Date,
) =>
  trx
    .updateTable('memberships')
    .set({ role, updated_at: now })
    .where('gym_id', '=', gymId)
    .where('person_id', '=', personId)
    .execute();

export const deleteMembership = (trx: Scoped, gymId: string, personId: string) =>
  trx
    .deleteFrom('memberships')
    .where('gym_id', '=', gymId)
    .where('person_id', '=', personId)
    .execute();

/** Adds a participant; does nothing if they are already a member. */
export const addParticipant = (trx: Scoped, gymId: string, personId: string) =>
  trx
    .insertInto('memberships')
    .values({ gym_id: gymId, person_id: personId, role: 'participant' })
    .onConflict((oc) => oc.columns(['gym_id', 'person_id']).doNothing())
    .execute();

export const isMemberEmail = async (trx: Scoped, gymId: string, email: string) =>
  !!(await membersOf(trx, gymId).where('people.email', '=', email).executeTakeFirst());

/** Clears the person's own last-used gym if it is this one (data-model.md people.last_gym_id). */
export const clearOwnLastGym = (trx: Scoped, personId: string, gymId: string) =>
  trx
    .updateTable('people')
    .set({ last_gym_id: null })
    .where('id', '=', personId)
    .where('last_gym_id', '=', gymId)
    .execute();

export const gymName = async (trx: Scoped, gymId: string) =>
  (await trx.selectFrom('gyms').select('name').where('id', '=', gymId).executeTakeFirstOrThrow())
    .name;
