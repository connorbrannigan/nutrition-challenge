import type { Gym } from '@nc/contracts';
import { sql } from 'kysely';

import type { Database, GymState } from '../db/connection.ts';

// Gyms and their state changes (data-model.md Gym, GymStateChange; research.md R8, R14).

const UNIQUE_VIOLATION = '23505';

const columns = ['id', 'name', 'created_at as createdAt', 'removed_at as removedAt'] as const;

const toGym = (row: {
  id: string;
  name: string;
  createdAt: Date;
  removedAt: Date | null;
}): Gym => ({
  id: row.id,
  name: row.name,
  createdAt: row.createdAt.toISOString(),
  removedAt: row.removedAt?.toISOString() ?? null,
});

/**
 * Adds a gym and records it going from no state to active, in one transaction (FR-021), with the
 * same time on both.
 */
export async function addGym(
  db: Database,
  name: string,
  changedBy: string,
): Promise<Gym | 'name_taken'> {
  try {
    return await db.transaction().execute(async (trx) => {
      const gym = await trx
        .insertInto('gyms')
        .values({ name })
        .returning(columns)
        .executeTakeFirstOrThrow();
      await trx
        .insertInto('gym_state_changes')
        .values({
          gym_id: gym.id,
          changed_by: changedBy,
          old_state: null,
          new_state: 'active',
          changed_at: gym.createdAt,
        })
        .execute();
      return toGym(gym);
    });
  } catch (err) {
    if ((err as { code?: string }).code === UNIQUE_VIOLATION) return 'name_taken';
    throw err;
  }
}

/** Active or removed gyms, by name ignoring case (FR-016). */
export async function listGyms(db: Database, status: GymState): Promise<Gym[]> {
  const rows = await db
    .selectFrom('gyms')
    .select(columns)
    .where('removed_at', status === 'active' ? 'is' : 'is not', null)
    .orderBy(sql`lower(name)`)
    .orderBy('name')
    .execute();
  return rows.map(toGym);
}
