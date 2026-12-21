// Sign-in throttling rules (FR-010, research.md R4).

const WINDOW_MS = 15 * 60_000;

export const throttle = {
  emailLimit: 5,
  sourceLimit: 20,
  windowMs: WINDOW_MS,
  /** A block can start up to 15 minutes ago and lasts 15 minutes, so older failures never matter. */
  lookBackMs: 2 * WINDOW_MS,
};

/**
 * When `limit` failures fall within 15 minutes, sign-in is blocked until 15 minutes after the
 * last of them. Returns when that block ends, or null if there is none.
 */
function blockedUntil(failures: Date[], limit: number): number | null {
  const times = failures.map((failure) => failure.getTime()).sort((a, b) => a - b);
  let until: number | null = null;
  for (let last = limit - 1; last < times.length; last++) {
    const first = times[last - limit + 1] as number;
    const end = times[last] as number;
    if (end - first < WINDOW_MS) until = end + WINDOW_MS;
  }
  return until;
}

/** Seconds until sign-in may be tried again, or null if it isn't blocked. */
export function retryAfterSeconds(
  failures: { email: Date[]; source: Date[] },
  now: Date,
): number | null {
  const until = Math.max(
    blockedUntil(failures.email, throttle.emailLimit) ?? 0,
    blockedUntil(failures.source, throttle.sourceLimit) ?? 0,
  );
  const wait = until - now.getTime();
  return wait > 0 ? Math.ceil(wait / 1000) : null;
}
