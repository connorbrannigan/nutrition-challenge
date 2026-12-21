import type { Gym, GymList } from '@nc/contracts';
import { sql } from 'kysely';

import type { Database, GymState } from '../db/connection.ts';
import type { GymListQuery } from '../domain/gyms.ts';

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

export const PAGE_SIZE = 25;

const withStatus = (status: GymState) => (status === 'active' ? 'is' : 'is not');

/** The page holding a gym, if it has this status (R16). */
async function pageOf(db: Database, status: GymState, gymId: string): Promise<number | undefined> {
  const gym = await db
    .selectFrom('gyms')
    .select('name')
    .where('id', '=', gymId)
    .where('removed_at', withStatus(status), null)
    .executeTakeFirst();
  if (!gym) return undefined;
  // Gyms before it in the table's order: lower(name), then name, then ID.
  const { before } = await db
    .selectFrom('gyms')
    .select((eb) => eb.fn.countAll<string>().as('before'))
    .where('removed_at', withStatus(status), null)
    .where(
      sql<boolean>`(lower(name), name, id) < (lower(${gym.name}), ${gym.name}, ${gymId}::uuid)`,
    )
    .executeTakeFirstOrThrow();
  return Math.floor(Number(before) / PAGE_SIZE) + 1;
}

/** One page of active or removed gyms by name, with both counts for the header (FR-016). */
export async function listGyms(db: Database, query: GymListQuery): Promise<GymList> {
  const { active, removed } = await db
    .selectFrom('gyms')
    .select([
      sql<string>`count(*) filter (where removed_at is null)`.as('active'),
      sql<string>`count(*) filter (where removed_at is not null)`.as('removed'),
    ])
    .executeTakeFirstOrThrow();
  const counts = { active: Number(active), removed: Number(removed) };

  const wanted = (query.gymId && (await pageOf(db, query.status, query.gymId))) || query.page;
  const lastPage = Math.max(1, Math.ceil(counts[query.status] / PAGE_SIZE));
  const page = Math.min(wanted, lastPage);

  const rows = await db
    .selectFrom('gyms')
    .select(columns)
    .where('removed_at', withStatus(query.status), null)
    .orderBy(sql`lower(name)`)
    .orderBy('name')
    .orderBy('id')
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE)
    .execute();
  return { gyms: rows.map(toGym), page, pageSize: PAGE_SIZE, counts };
}
