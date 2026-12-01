import type { EmailTokenPurpose } from '../db/types';
import type { PlatformDatabase } from './connection';

/**
 * Marks an unused, unexpired token as used and returns it; undefined if the link is invalid,
 * expired or already used. Done in one statement so a link can never be used twice.
 */
export const consumeEmailToken = (
  platform: PlatformDatabase,
  purpose: EmailTokenPurpose,
  tokenHash: Buffer,
  now: Date,
) =>
  platform
    .updateTable('email_tokens')
    .set({ used_at: now })
    .where('token_hash', '=', tokenHash)
    .where('purpose', '=', purpose)
    .where('used_at', 'is', null)
    .where('expires_at', '>', now)
    .returning(['id', 'person_id', 'new_email'])
    .executeTakeFirst();
