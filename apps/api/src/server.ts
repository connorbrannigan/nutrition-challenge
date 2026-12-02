import { createDatabase } from './db/connection';
import { SmtpEmailSender } from './email/sender';
import { buildApp } from './http/app';
import { startCleanupJob } from './jobs/cleanup';
import { runCleanup } from './platform/cleanup';
import { createPlatformDatabase } from './platform/connection';

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set (see .env.example)`);
  return value;
}

async function main() {
  const platform = createPlatformDatabase(env('DATABASE_PLATFORM_URL'));
  const app = await buildApp({
    db: createDatabase(env('DATABASE_URL')),
    platform,
    email: new SmtpEmailSender(env('SMTP_URL'), env('EMAIL_FROM')),
    config: {
      appBaseUrl: env('APP_BASE_URL'),
      cookieSecure: process.env.COOKIE_SECURE !== 'false',
    },
    now: () => new Date(),
    logger: { level: process.env.LOG_LEVEL ?? 'info' },
  });
  startCleanupJob(
    () => runCleanup(platform, new Date()),
    (err) => app.log.error({ err }, 'cleanup job failed'),
  );
  await app.listen({ host: '0.0.0.0', port: Number(process.env.PORT ?? 3000) });
}

main().catch((err: unknown) => {
  console.error(err);
  process.exit(1);
});
