import type { PlatformDatabase } from './connection';

/**
 * Opening a join link happens before the person belongs to the gym. Only an active link of an
 * active gym matches; anything else looks the same as an unknown token (FR-042).
 */
export const findActiveJoinLink = (platform: PlatformDatabase, tokenHash: Buffer) =>
  platform
    .selectFrom('join_links')
    .innerJoin('gyms', 'gyms.id', 'join_links.gym_id')
    .select(['gyms.id as gymId', 'gyms.name as gymName'])
    .where('join_links.token_hash', '=', tokenHash)
    .where('join_links.disabled_at', 'is', null)
    .where('gyms.status', '=', 'active')
    .executeTakeFirst();
