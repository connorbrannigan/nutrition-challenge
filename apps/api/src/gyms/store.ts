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
): Promise<Gym | 'name_taken' | 'name_taken_by_removed_gym'> {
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
    if ((err as { code?: string }).code !== UNIQUE_VIOLATION) throw err;
    const holder = await db
      .selectFrom('gyms')
      .select('removed_at')
      .where(sql<string>`lower(name)`, '=', sql<string>`lower(${name})`)
      .executeTakeFirst();
    return holder?.removed_at ? 'name_taken_by_removed_gym' : 'name_taken';
  }
}

/**
 * Removes or restores a gym, and records the change in the same transaction (FR-014, FR-021).
 * The update only matches a gym in the other state, so two at once can't both succeed (R8).
 */
export async function changeGymState(
  db: Database,
  id: string,
  to: GymState,
  changedBy: string,
): Promise<Gym | 'not_found' | 'unchanged'> {
  const from: GymState = to === 'removed' ? 'active' : 'removed';
  const changed = await db.transaction().execute(async (trx) => {
    const gym = await trx
      .updateTable('gyms')
      // now() is the transaction's time, so the removal and its record share it.
      .set({ removed_at: to === 'removed' ? sql<Date>`now()` : null })
      .where('id', '=', id)
      .where('removed_at', from === 'active' ? 'is' : 'is not', null)
      .returning(columns)
      .executeTakeFirst();
    if (gym) {
      await trx
        .insertInto('gym_state_changes')
        .values({ gym_id: id, changed_by: changedBy, old_state: from, new_state: to })
        .execute();
    }
    return gym;
  });
  if (changed) return toGym(changed);
  const exists = await db.selectFrom('gyms').select('id').where('id', '=', id).executeTakeFirst();
  return exists ? 'unchanged' : 'not_found';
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
