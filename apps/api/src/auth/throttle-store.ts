import { createHash } from 'node:crypto';

import type { Database } from '../db/connection.ts';
import { DomainError } from '../domain/errors.ts';
import { retryAfterSeconds, throttle } from '../domain/throttle.ts';

// Failed sign-ins (data-model.md SignInFailure, research.md R4). Keys are hashed, so the table
// holds no readable emails or addresses.

export interface ThrottleKeys {
  email: Buffer;
  source: Buffer;
}

const hashOf = (key: string): Buffer => createHash('sha256').update(key).digest();

export const keysFor = (email: string, source: string): ThrottleKeys => ({
  email: hashOf(`email:${email}`),
  source: hashOf(`source:${source}`),
});

export async function recentFailures(
  db: Database,
  keys: ThrottleKeys,
  now: Date,
): Promise<{ email: Date[]; source: Date[] }> {
  const rows = await db
    .selectFrom('sign_in_failures')
    .select(['key_hash', 'failed_at'])
    .where('key_hash', 'in', [keys.email, keys.source])
    .where('failed_at', '>', new Date(now.getTime() - throttle.lookBackMs))
    .execute();
  const times = (key: Buffer) =>
    rows.filter((row) => row.key_hash.equals(key)).map((row) => row.failed_at);
  return { email: times(keys.email), source: times(keys.source) };
}

export async function recordFailure(db: Database, keys: ThrottleKeys, now: Date): Promise<void> {
  await db
    .insertInto('sign_in_failures')
    .values([
      { key_hash: keys.email, failed_at: now },
      { key_hash: keys.source, failed_at: now },
    ])
    .execute();
}

export async function clearEmailFailures(db: Database, keys: ThrottleKeys): Promise<void> {
  await db.deleteFrom('sign_in_failures').where('key_hash', '=', keys.email).execute();
}

export async function deleteOldFailures(db: Database, now: Date): Promise<void> {
  await db
    .deleteFrom('sign_in_failures')
    .where('failed_at', '<=', new Date(now.getTime() - throttle.lookBackMs))
    .execute();
}

/** Refuses with 429 while the email or source is blocked (FR-010). Clears out old failures first. */
export async function assertNotThrottled(
  db: Database,
  keys: ThrottleKeys,
  now: Date,
): Promise<void> {
  await deleteOldFailures(db, now);
  const wait = retryAfterSeconds(await recentFailures(db, keys, now), now);
  if (wait === null) return;
  const minutes = Math.ceil(wait / 60);
  throw new DomainError(
    'too_many_attempts',
    `Too many failed attempts. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
    { retryAfterSeconds: wait },
  );
}
