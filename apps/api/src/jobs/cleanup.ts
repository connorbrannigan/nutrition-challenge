const HOUR = 60 * 60 * 1000;

/**
 * Runs the cleanup now and then hourly (FR-045). Returns a function that stops it.
 * shortcut: runs in every API process (research R12); with more than one instance, move it to
 * a single scheduled job (cron, or a PostgreSQL advisory lock).
 */
export function startCleanupJob(
  run: () => Promise<void>,
  onError: (err: unknown) => void,
): () => void {
  const tick = () => void run().catch(onError);
  tick();
  const timer = setInterval(tick, HOUR);
  timer.unref();
  return () => clearInterval(timer);
}
