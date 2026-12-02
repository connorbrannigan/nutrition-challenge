import type { Scoped } from '../scope';

// A gym's join link (data-model.md join_links.token_hash, join_links.disabled_at): at most one
// active link per gym. Turning it off or replacing it sets disabled_at on the old one (FR-036).

export const activeJoinLink = (trx: Scoped, gymId: string) =>
  trx
    .selectFrom('join_links')
    .select('created_at as createdAt')
    .where('gym_id', '=', gymId)
    .where('disabled_at', 'is', null)
    .executeTakeFirst();

export const disableJoinLink = (trx: Scoped, gymId: string, now: Date) =>
  trx
    .updateTable('join_links')
    .set({ disabled_at: now })
    .where('gym_id', '=', gymId)
    .where('disabled_at', 'is', null)
    .execute();

export const insertJoinLink = (
  trx: Scoped,
  input: { gymId: string; tokenHash: Buffer; createdBy: string; now: Date },
) =>
  trx
    .insertInto('join_links')
    .values({
      gym_id: input.gymId,
      token_hash: input.tokenHash,
      created_by: input.createdBy,
      created_at: input.now,
    })
    .returning('created_at as createdAt')
    .executeTakeFirstOrThrow();
