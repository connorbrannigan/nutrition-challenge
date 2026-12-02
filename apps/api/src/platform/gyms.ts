import { sql } from 'kysely';

import { insertInvitation, revokePendingInvitations } from '../db/repositories/invitations';
import type { GymPorts, GymSummary } from '../domain/gyms/gyms';
import type { PlatformDatabase } from './connection';
import { isUniqueViolation } from './errors';

// Orchestrator gym management works across all gyms, so it uses the platform role. It returns
// gym-level information and admin contact emails only, never participants' data (FR-008).

const summaries = (platform: PlatformDatabase) =>
  platform
    .selectFrom('gyms')
    .leftJoin('memberships as m', (join) =>
      join.onRef('m.gym_id', '=', 'gyms.id').on('m.role', '=', 'admin'),
    )
    .leftJoin('people as p', 'p.id', 'm.person_id')
    .select([
      'gyms.id',
      'gyms.name',
      'gyms.status',
      sql<number>`count(m.id)::int`.as('adminCount'),
      sql<string[]>`coalesce(array_agg(p.email::text ORDER BY p.email)
                    FILTER (WHERE p.email IS NOT NULL), '{}')`.as('adminEmails'),
    ])
    .groupBy('gyms.id')
    .orderBy('gyms.name');

export function platformGymPorts(
  platform: PlatformDatabase,
): Omit<GymPorts, 'sendEmail' | 'appBaseUrl' | 'now'> {
  return {
    listGyms: () => summaries(platform).execute() as Promise<GymSummary[]>,

    getGym: (id) =>
      summaries(platform).where('gyms.id', '=', id).executeTakeFirst() as Promise<
        GymSummary | undefined
      >,

    async createGymWithAdminInvitation(input, beforeCommit) {
      try {
        return await platform.transaction().execute(async (trx) => {
          const gym = await trx
            .insertInto('gyms')
            .values({ name: input.name, created_at: input.now, updated_at: input.now })
            .returning('id')
            .executeTakeFirstOrThrow();
          await insertInvitation(trx, {
            gymId: gym.id,
            email: input.email,
            role: 'admin',
            tokenHash: input.tokenHash,
            invitedBy: null,
            now: input.now,
          });
          await beforeCommit(input.name);
          return { id: gym.id };
        });
      } catch (err) {
        if (isUniqueViolation(err, 'gyms_name_unique')) return 'name_taken';
        throw err;
      }
    },

    async updateGym(id, changes, now) {
      try {
        const result = await platform
          .updateTable('gyms')
          .set({ ...changes, updated_at: now })
          .where('id', '=', id)
          .executeTakeFirst();
        return result.numUpdatedRows === 0n ? 'not_found' : 'ok';
      } catch (err) {
        if (isUniqueViolation(err, 'gyms_name_unique')) return 'name_taken';
        throw err;
      }
    },

    inviteAdmin: (gymId, input, beforeCommit) =>
      platform.transaction().execute(async (trx) => {
        const gym = await trx
          .selectFrom('gyms')
          .select('name')
          .where('id', '=', gymId)
          .forUpdate()
          .executeTakeFirst();
        if (!gym) return 'not_found' as const;
        const admins = await trx
          .selectFrom('memberships')
          .select('id')
          .where('gym_id', '=', gymId)
          .where('role', '=', 'admin')
          .execute();
        if (admins.length > 0) return 'has_admin' as const;
        await revokePendingInvitations(trx, gymId, input.email, input.now);
        await insertInvitation(trx, {
          gymId,
          email: input.email,
          role: 'admin',
          tokenHash: input.tokenHash,
          invitedBy: null,
          now: input.now,
        });
        await beforeCommit(gym.name);
        return 'ok' as const;
      }),
  };
}
