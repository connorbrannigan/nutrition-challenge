import type { PlatformDatabase } from './connection';

// The signed-in person's invitations and join requests concern gyms they do not belong to yet,
// so row-level security hides those gyms (and invitations, which are gym-owned). Each query
// filters on the person's own email or id.

/** Pending invitations to this email for active gyms (expiry is checked by MeService). */
export const pendingInvitationsFor = (platform: PlatformDatabase, email: string) =>
  platform
    .selectFrom('invitations')
    .innerJoin('gyms', 'gyms.id', 'invitations.gym_id')
    .select([
      'invitations.id',
      'gyms.name as gymName',
      'invitations.role',
      'invitations.expires_at as expiresAt',
    ])
    .where('invitations.email', '=', email)
    .where('invitations.status', '=', 'pending')
    .where('gyms.status', '=', 'active')
    .orderBy('invitations.created_at')
    .execute();

/** The person's pending and rejected join requests (MeService keeps recent rejections). */
export const joinRequestsOf = (platform: PlatformDatabase, personId: string) =>
  platform
    .selectFrom('join_requests')
    .innerJoin('gyms', 'gyms.id', 'join_requests.gym_id')
    .select([
      'join_requests.id',
      'gyms.name as gymName',
      'join_requests.status',
      'join_requests.created_at as createdAt',
      'join_requests.decided_at as decidedAt',
    ])
    .where('join_requests.person_id', '=', personId)
    .where('join_requests.status', 'in', ['pending', 'rejected'])
    .orderBy('join_requests.created_at', 'desc')
    .execute();

/** A pending, unexpired invitation to an active gym, by id (accepting in the app, FR-010). */
export const findPendingInvitationById = (platform: PlatformDatabase, id: string, now: Date) =>
  platform
    .selectFrom('invitations')
    .innerJoin('gyms', 'gyms.id', 'invitations.gym_id')
    .select([
      'invitations.id',
      'invitations.gym_id as gymId',
      'gyms.name as gymName',
      'invitations.email',
      'invitations.role',
    ])
    .where('invitations.id', '=', id)
    .where('invitations.status', '=', 'pending')
    .where('invitations.expires_at', '>', now)
    .where('gyms.status', '=', 'active')
    .executeTakeFirst();
