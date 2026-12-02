import type { Kysely } from 'kysely';

import type { DB, GymRole } from '../types';

const invitationColumns = ['id', 'email', 'role', 'status', 'expires_at as expiresAt'] as const;

export const INVITATION_LIFETIME_MS = 7 * 24 * 60 * 60 * 1000; // FR-011

/**
 * Inserts a pending invitation (data-model.md invitations.email, invitations.role,
 * invitations.token_hash, invitations.expires_at). Takes any executor: a gym-scoped transaction
 * for admins (US3), or a platform transaction for orchestrators (US2).
 */
export const insertInvitation = (
  db: Kysely<DB>,
  input: {
    gymId: string;
    email: string;
    role: GymRole;
    tokenHash: Buffer;
    invitedBy: string | null;
    now: Date;
  },
) =>
  db
    .insertInto('invitations')
    .values({
      gym_id: input.gymId,
      email: input.email,
      role: input.role,
      token_hash: input.tokenHash,
      invited_by: input.invitedBy,
      created_at: input.now,
      expires_at: new Date(input.now.getTime() + INVITATION_LIFETIME_MS),
    })
    .returning(invitationColumns)
    .executeTakeFirstOrThrow();

/** Revokes pending invitations for one email in one gym (before re-inviting). */
export const revokePendingInvitations = (db: Kysely<DB>, gymId: string, email: string, now: Date) =>
  db
    .updateTable('invitations')
    .set({ status: 'revoked', responded_at: now })
    .where('gym_id', '=', gymId)
    .where('email', '=', email)
    .where('status', '=', 'pending')
    .execute();

/** A gym's invitations, newest first (withGymScope). */
export const listInvitations = (db: Kysely<DB>, gymId: string) =>
  db
    .selectFrom('invitations')
    .select(invitationColumns)
    .where('gym_id', '=', gymId)
    .orderBy('created_at', 'desc')
    .execute();

export const getInvitation = (db: Kysely<DB>, gymId: string, id: string) =>
  db
    .selectFrom('invitations')
    .select(invitationColumns)
    .where('gym_id', '=', gymId)
    .where('id', '=', id)
    .executeTakeFirst();

export const findPendingInvitation = (db: Kysely<DB>, gymId: string, email: string) =>
  db
    .selectFrom('invitations')
    .select(invitationColumns)
    .where('gym_id', '=', gymId)
    .where('email', '=', email)
    .where('status', '=', 'pending')
    .executeTakeFirst();

/** New link and expiry for a pending invitation; the old link stops working (FR-011). */
export const renewInvitation = (
  db: Kysely<DB>,
  gymId: string,
  id: string,
  tokenHash: Buffer,
  now: Date,
) =>
  db
    .updateTable('invitations')
    .set({ token_hash: tokenHash, expires_at: new Date(now.getTime() + INVITATION_LIFETIME_MS) })
    .where('gym_id', '=', gymId)
    .where('id', '=', id)
    .where('status', '=', 'pending')
    .returning(invitationColumns)
    .executeTakeFirst();

export const revokeInvitation = async (db: Kysely<DB>, gymId: string, id: string, now: Date) =>
  !!(await db
    .updateTable('invitations')
    .set({ status: 'revoked', responded_at: now })
    .where('gym_id', '=', gymId)
    .where('id', '=', id)
    .where('status', '=', 'pending')
    .returning('id')
    .executeTakeFirst());
