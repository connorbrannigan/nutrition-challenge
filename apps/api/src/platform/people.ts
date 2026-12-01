import type { PlatformDatabase } from './connection';

/** Sign-in lookup by email, before anyone is known. Returns only what sign-in needs. */
export const findPersonForSignIn = (platform: PlatformDatabase, email: string) =>
  platform
    .selectFrom('people')
    .select(['id', 'password_hash', 'email_confirmed_at'])
    .where('email', '=', email)
    .executeTakeFirst();
