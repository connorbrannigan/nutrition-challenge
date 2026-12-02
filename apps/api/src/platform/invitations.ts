import type { Transaction } from 'kysely';

import type { DB } from '../db/types';
import type { InvitationPorts } from '../domain/invitations/accept';
import type { PlatformDatabase } from './connection';
import { isUniqueViolation } from './errors';

// Opening an invitation link happens before the person belongs to the gym, so these use the
// platform role. Each write first "claims" the invitation with a conditional update, so a link
// can only ever be used once even if clicked twice at the same moment.

const claim = (
  trx: Transaction<DB>,
  invitationId: string,
  status: 'accepted' | 'declined',
  now: Date,
) =>
  trx
    .updateTable('invitations')
    .set({ status, responded_at: now })
    .where('id', '=', invitationId)
    .where('status', '=', 'pending')
    .where('expires_at', '>', now)
    .returning('id')
    .executeTakeFirst();

export function platformInvitationPorts(
  platform: PlatformDatabase,
): Pick<
  InvitationPorts,
  | 'findPendingInvitation'
  | 'personIdByEmail'
  | 'emailOf'
  | 'createAccountAndAccept'
  | 'acceptForExisting'
  | 'decline'
> {
  return {
    findPendingInvitation: (tokenHash, now) =>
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
        .where('invitations.token_hash', '=', tokenHash)
        .where('invitations.status', '=', 'pending')
        .where('invitations.expires_at', '>', now)
        .where('gyms.status', '=', 'active')
        .executeTakeFirst(),

    personIdByEmail: async (email) =>
      (
        await platform
          .selectFrom('people')
          .select('id')
          .where('email', '=', email)
          .executeTakeFirst()
      )?.id,

    emailOf: async (personId) =>
      (
        await platform
          .selectFrom('people')
          .select('email')
          .where('id', '=', personId)
          .executeTakeFirstOrThrow()
      ).email,

    async createAccountAndAccept(input) {
      try {
        return await platform.transaction().execute(async (trx) => {
          if (!(await claim(trx, input.invitationId, 'accepted', input.now))) return 'gone';
          const person = await trx
            .insertInto('people')
            .values({
              email: input.email,
              first_name: input.firstName,
              last_name: input.lastName,
              password_hash: input.passwordHash,
              email_confirmed_at: input.now, // the emailed link proves the address
              signup_source: 'invitation',
              last_gym_id: input.gymId,
              created_at: input.now,
              updated_at: input.now,
            })
            .returning('id')
            .executeTakeFirstOrThrow();
          await trx
            .insertInto('memberships')
            .values({ gym_id: input.gymId, person_id: person.id, role: input.role })
            .execute();
          return { personId: person.id };
        });
      } catch (err) {
        if (isUniqueViolation(err, 'people_email_key')) return 'account_exists';
        throw err;
      }
    },

    acceptForExisting: (input) =>
      platform.transaction().execute(async (trx) => {
        if (!(await claim(trx, input.invitationId, 'accepted', input.now))) return 'gone' as const;
        await trx
          .insertInto('memberships')
          .values({ gym_id: input.gymId, person_id: input.personId, role: input.role })
          .onConflict((oc) => oc.columns(['gym_id', 'person_id']).doNothing())
          .execute();
        await trx
          .updateTable('people')
          .set({ last_gym_id: input.gymId })
          .where('id', '=', input.personId)
          .execute();
        return 'ok' as const;
      }),

    decline: (invitationId, now) =>
      platform
        .transaction()
        .execute(async (trx) =>
          (await claim(trx, invitationId, 'declined', now)) ? ('ok' as const) : ('gone' as const),
        ),
  };
}
