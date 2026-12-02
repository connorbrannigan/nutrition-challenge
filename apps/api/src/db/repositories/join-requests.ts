import type { Scoped } from '../scope';

// Join requests (data-model.md join_requests.status): one pending request per gym and person.
// Admins only ever see requests from confirmed accounts (FR-037).

const pendingWithProfile = (trx: Scoped, gymId: string) =>
  trx
    .selectFrom('join_requests')
    .innerJoin('people', 'people.id', 'join_requests.person_id')
    .select([
      'join_requests.id',
      'people.id as personId',
      'people.first_name as firstName',
      'people.last_name as lastName',
      'people.email',
      'join_requests.created_at as createdAt',
    ])
    .where('join_requests.gym_id', '=', gymId)
    .where('join_requests.status', '=', 'pending')
    .where('people.email_confirmed_at', 'is not', null);

/** withGymScope, admins. */
export const listPendingJoinRequests = (trx: Scoped, gymId: string) =>
  pendingWithProfile(trx, gymId).orderBy('join_requests.created_at').execute();

export const getPendingJoinRequest = (trx: Scoped, gymId: string, id: string) =>
  pendingWithProfile(trx, gymId).where('join_requests.id', '=', id).executeTakeFirst();

export const decideJoinRequest = async (
  trx: Scoped,
  input: {
    gymId: string;
    id: string;
    status: 'approved' | 'rejected';
    decidedBy: string;
    now: Date;
  },
) =>
  !!(await trx
    .updateTable('join_requests')
    .set({ status: input.status, decided_by: input.decidedBy, decided_at: input.now })
    .where('gym_id', '=', input.gymId)
    .where('id', '=', input.id)
    .where('status', '=', 'pending')
    .returning('id')
    .executeTakeFirst());

/** withPersonScope: a signed-in person asks to join (FR-038, FR-041). */
export async function insertOwnJoinRequest(
  trx: Scoped,
  personId: string,
  gymId: string,
  now: Date,
): Promise<{ id: string; createdAt: Date } | 'member' | 'pending'> {
  const member = await trx
    .selectFrom('memberships')
    .select('id')
    .where('person_id', '=', personId)
    .where('gym_id', '=', gymId)
    .executeTakeFirst();
  if (member) return 'member';
  const row = await trx
    .insertInto('join_requests')
    .values({ gym_id: gymId, person_id: personId, created_at: now })
    .onConflict((oc) =>
      oc.columns(['gym_id', 'person_id']).where('status', '=', 'pending').doNothing(),
    )
    .returning(['id', 'created_at as createdAt'])
    .executeTakeFirst();
  return row ?? 'pending';
}
