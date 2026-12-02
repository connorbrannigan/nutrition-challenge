import { SESSION_IDLE_MS, SESSION_MAX_AGE_MS } from '../http/auth';
import { purgeAttempts } from './auth-attempts';
import type { PlatformDatabase } from './connection';

const HOUR = 60 * 60 * 1000;
const UNCONFIRMED_SIGN_UP_MS = 7 * 24 * HOUR; // FR-045
const ATTEMPT_RETENTION_MS = 24 * HOUR; // longer than every lockout and rate-limit window

const ago = (now: Date, ms: number) => new Date(now.getTime() - ms);

/** The hourly cleanup (FR-045, research R12). Runs across all gyms, so platform-only. */
export async function runCleanup(platform: PlatformDatabase, now: Date): Promise<void> {
  // Their join requests and tokens go with them (ON DELETE CASCADE).
  await platform
    .deleteFrom('people')
    .where('signup_source', '=', 'join_link')
    .where('email_confirmed_at', 'is', null)
    .where('created_at', '<', ago(now, UNCONFIRMED_SIGN_UP_MS))
    .execute();
  await platform
    .deleteFrom('sessions')
    .where((eb) =>
      eb.or([
        eb('created_at', '<=', ago(now, SESSION_MAX_AGE_MS)),
        eb('last_seen_at', '<=', ago(now, SESSION_IDLE_MS)),
      ]),
    )
    .execute();
  await platform
    .deleteFrom('email_tokens')
    .where((eb) => eb.or([eb('used_at', 'is not', null), eb('expires_at', '<=', now)]))
    .execute();
  await purgeAttempts(platform, ago(now, ATTEMPT_RETENTION_MS));
}
